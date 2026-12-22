import { create } from 'zustand';
import { Question, QuestionAnswerSubmission } from '@/domain/entities/Question';
import type { AssessmentResult, PlacementSession } from '@/domain/entities/Assessment';
import { supabaseCourseRepository } from '@/data/repositories/SupabaseCourseRepository';
import { useLearnerStore } from '@/app/store/useLearnerStore';
import { supabaseLearnerRepository } from '@/data/repositories/SupabaseLearnerRepository';
import { SubmitPlacementTestUseCase } from '@/domain/usecases/SubmitPlacementTestUseCase';
import {
  AdaptiveQuestionSelector,
  AnswerHistoryItem,
  getPlacementQuestionsPerSkill,
} from '@/domain/personalization/AdaptiveQuestionSelector';
import { SkillScoringEngine } from '@/domain/personalization/SkillScoringEngine';
import {
  computeEnglishPlacementCefr,
  getEnglishPlacementEntryNodeId,
} from '@/domain/personalization/EnglishCefrPlacement';

/** Minimum interval between answer submissions (ms) to prevent rapid-fire abuse. */
const MIN_SUBMIT_INTERVAL_MS = 800;

interface PlacementState {
  allQuestions: Question[];
  currentQuestion: Question | null;
  questionNumber: number;
  totalQuestionsToAsk: number;
  history: AnswerHistoryItem[];
  submissions: QuestionAnswerSubmission[];
  assessmentResult: AssessmentResult | null;
  isSubmitting: boolean;
  isLoading: boolean;
  error: string | null;
  hasFinished: boolean;
  sessionId: string | null;
  canRetake: boolean;
  /** Timestamp when the current question was first displayed (ms). */
  _questionStartedAt: number;
  /** Timestamp of the last successful submission (ms) — for rate limiting. */
  _lastSubmittedAt: number;

  initPlacement: (courseId: string, restart?: boolean) => Promise<void>;
  submitAnswer: (selectedIndex: number) => Promise<boolean>;
  resetPlacement: () => void;
}

/**
 * Placement targets every skill that actually has bank questions for the
 * course — derived from the loaded question set, not a hardcoded course map.
 * That keeps IT / logic / newly-added courses on the same targeted coverage
 * instead of silently falling back to "all questions".
 */
export const getTargetSkillsForCourse = (allQuestions: Question[]): string[] =>
  Array.from(new Set(allQuestions.map((q) => q.skillId).filter(Boolean)));

const QUESTIONS_PER_SKILL = 2;
let placementRequestToken: object = {};

function inferLegacyEnglishPlacementQuestion(sub: QuestionAnswerSubmission & {
  skillId?: string;
  cefrLevel?: Question['cefrLevel'];
  difficulty?: Question['difficulty'];
}): Question {
  const id = sub.questionId.toLowerCase();
  const inferredSkill = sub.skillId
    ?? (id.includes('vocab') ? 'skill_eng_vocab'
      : id.includes('gram') ? 'skill_eng_grammar'
      : id.includes('listen') ? 'skill_eng_listening'
      : id.includes('read') ? 'skill_eng_reading'
      : 'skill_eng_vocab');
  const inferredCefr: Question['cefrLevel'] = sub.cefrLevel
    ?? (id.includes('_c2') ? 'C2'
      : id.includes('_c1') ? 'C1'
      : id.includes('_b2') ? 'B2'
      : id.includes('_b1') || id.includes('hard') || id.includes('scarce') || id.includes('past_condition') || id.includes('inference') || id.includes('change')
      ? 'B1'
      : id.includes('_a2') || id.includes('medium') || id.includes('place')
      ? 'A2'
      : 'A1');
  const inferredDifficulty: Question['difficulty'] = sub.difficulty
    ?? (inferredCefr === 'A1' ? 'easy' : inferredCefr === 'A2' ? 'medium' : 'hard');
  return {
    id: sub.questionId,
    courseId: 'course_eng_01',
    skillId: inferredSkill,
    cefrLevel: inferredCefr,
    difficulty: inferredDifficulty,
    text: '',
    options: [],
    explanation: '',
  };
}

async function hydrateServerPlacementQuestion(question: Question | null): Promise<Question | null> {
  if (!question) return null;
  const { PLACEMENT_QUESTIONS } = await import('@/data/datasources/questions');
  const bank = PLACEMENT_QUESTIONS[question.courseId] ?? [];
  const match = bank.find((item) => item.id === question.id);
  if (!match) return question;
  // Hydrate ONLY non-spoiler display/metadata fields (never correctIndex or explanation).
  return {
    ...question,
    media: question.media ?? match.media,
    cefrLevel: question.cefrLevel ?? match.cefrLevel,
    difficulty: question.difficulty || match.difficulty,
    textRu: question.textRu ?? match.textRu,
    contextSnippet: question.contextSnippet ?? match.contextSnippet,
    formulaLatex: question.formulaLatex ?? match.formulaLatex,
    audioSimText: question.audioSimText ?? match.audioSimText,
    audioSimSpeaker: question.audioSimSpeaker ?? match.audioSimSpeaker,
  };
}

async function sessionState(session: PlacementSession, isCurrent: () => boolean): Promise<Partial<PlacementState>> {
  const result = session.result;
  const hydratedQuestion = await hydrateServerPlacementQuestion(session.question);
  if (!isCurrent()) return {};
  if (result && isCurrent()) await useLearnerStore.getState().loadProfile().catch(() => undefined);
  let learner = useLearnerStore.getState().profile;
  if (result && result.courseId === 'course_eng_01' && isCurrent()) {
    const { PLACEMENT_QUESTIONS } = await import('@/data/datasources/questions');
    if (!isCurrent()) return {};
    const engBank = PLACEMENT_QUESTIONS['course_eng_01'] ?? [];
    const knownIds = new Set(engBank.map((q) => q.id));
    const reviewById = new Map((result.review ?? []).map((item) => [item.questionId, item]));
    const extraQuestions: Question[] = [];
    for (const sub of result.submissions) {
      if (!knownIds.has(sub.questionId)) {
        knownIds.add(sub.questionId);
        const rev = reviewById.get(sub.questionId) as (QuestionAnswerSubmission & {
          skillId?: string;
          cefrLevel?: Question['cefrLevel'];
          difficulty?: Question['difficulty'];
        }) | undefined;
        extraQuestions.push(inferLegacyEnglishPlacementQuestion({ ...sub, ...rev }));
      }
    }
    const effectiveBank = extraQuestions.length > 0 ? [...engBank, ...extraQuestions] : engBank;
    const computedScores = SkillScoringEngine.computePlacementScores(result.courseId, effectiveBank, result.submissions);
    const placementScores = Object.keys(computedScores).length > 0
      ? computedScores
      : (learner?.scoresByCourse[result.courseId] ?? {});
    const overallScore = Object.keys(placementScores).length > 0
      ? SkillScoringEngine.computeOverallScore(placementScores)
      : (result.submissions.length > 0
        ? Math.round((result.submissions.filter((s) => s.isCorrect).length / result.submissions.length) * 100)
        : 0);
    const placementCefr =
      result.submissions.length > 0
        ? computeEnglishPlacementCefr(effectiveBank, result.submissions, learner?.completedNodeIds ?? [])
        : (learner?.placementCefrByCourse?.[result.courseId] ??
           computeEnglishPlacementCefr(effectiveBank, result.submissions, learner?.completedNodeIds ?? []));
    const recommendedNodeId = getEnglishPlacementEntryNodeId(placementCefr);
    await supabaseLearnerRepository.updateProfile({
      placementScoreByCourse: { ...(learner?.placementScoreByCourse ?? {}), [result.courseId]: overallScore },
      placementCefrByCourse: { ...(learner?.placementCefrByCourse ?? {}), [result.courseId]: placementCefr },
      placementSkillScoresByCourse: { ...(learner?.placementSkillScoresByCourse ?? {}), [result.courseId]: placementScores },
    }).catch(() => undefined);
    if (isCurrent()) await useLearnerStore.getState().loadProfile().catch(() => undefined);
    learner = useLearnerStore.getState().profile;
    return {
      allQuestions: [], currentQuestion: hydratedQuestion, questionNumber: session.number,
      totalQuestionsToAsk: session.total, sessionId: session.id, canRetake: session.canRetake,
      submissions: result.submissions, history: [], hasFinished: true,
      assessmentResult: {
        ...result,
        computedScores: placementScores,
        overallScore,
        placementCefr,
        recommendedNodeId,
      },
      isLoading: false, isSubmitting: false,
      error: session.wasReset ? 'Savollar yangilandi yoki sessiya muddati tugadi. Diagnostika boşidan boşlandi.' : null,
    };
  }
  return {
    allQuestions: [], currentQuestion: hydratedQuestion, questionNumber: session.number,
    totalQuestionsToAsk: session.total, sessionId: session.id, canRetake: session.canRetake,
    submissions: result?.submissions ?? [], history: [], hasFinished: result !== null,
    assessmentResult: result ? { ...result, computedScores: learner?.scoresByCourse[result.courseId] ?? {} } : null,
    isLoading: false, isSubmitting: false,
    error: session.wasReset ? 'Savollar yangilandi yoki sessiya muddati tugadi. Diagnostika boşidan boşlandi.' : null,
  };
}

/** The displayed total is derived from the configured target coverage and bank. */
export const getPlacementQuestionCount = (
  allQuestions: Question[],
  targetSkills: string[],
  questionsPerSkill = QUESTIONS_PER_SKILL
): number => {
  const configuredCount = targetSkills.reduce(
    (count, skillId) => count + Math.min(
      questionsPerSkill,
      allQuestions.filter((question) => question.skillId === skillId).length
    ),
    0
  );

  return Math.min(configuredCount, allQuestions.length);
};

export const usePlacementStore = create<PlacementState>((set, get) => ({
  allQuestions: [],
  currentQuestion: null,
  questionNumber: 1,
  totalQuestionsToAsk: 8, // 2 questions per skill (8 total adaptive questions)
  history: [],
  submissions: [],
  assessmentResult: null,
  isSubmitting: false,
  isLoading: false,
  error: null,
  hasFinished: false,
  sessionId: null,
  canRetake: false,
  _questionStartedAt: 0,
  _lastSubmittedAt: 0,

  initPlacement: async (courseId: string, restart = false) => {
    const requestToken = placementRequestToken = {};
    const isCurrent = () => placementRequestToken === requestToken;
    set({ isLoading: true, error: null, currentQuestion: null, assessmentResult: null,
      sessionId: null, canRetake: false, hasFinished: false, isSubmitting: false });

    try {
      if (supabaseLearnerRepository.supportsServerPlacementPersistence) {
        const session = await supabaseLearnerRepository.advancePlacement(courseId, undefined, restart);
        if (!isCurrent()) return;
        const next = await sessionState(session, isCurrent);
        if (isCurrent()) set(next);
        return;
      }
      const allQuestions = await supabaseCourseRepository.getPlacementQuestions(courseId);
      if (!isCurrent()) return;
      const targetSkills = getTargetSkillsForCourse(allQuestions);
      const perSkill = getPlacementQuestionsPerSkill(courseId);
      const totalQuestionsToAsk = getPlacementQuestionCount(allQuestions, targetSkills, perSkill);
      const firstQ = AdaptiveQuestionSelector.getNextQuestion(
        allQuestions,
        targetSkills,
        [],
        perSkill
      );
      if (!isCurrent()) return;

      set({
        allQuestions,
        currentQuestion: firstQ,
        questionNumber: firstQ ? 1 : 0,
        totalQuestionsToAsk,
        history: [],
        submissions: [],
        assessmentResult: null,
        isSubmitting: false,
        isLoading: false,
        error: firstQ ? null : 'Uşbu fan uçun diagnostika savollari topilmadi.',
        hasFinished: false,
        _questionStartedAt: firstQ ? Date.now() : 0,
        _lastSubmittedAt: 0,
      });
    } catch (err) {
      if (!isCurrent()) return;
      set({
        allQuestions: [],
        currentQuestion: null,
        questionNumber: 0,
        totalQuestionsToAsk: 0,
        isLoading: false,
        isSubmitting: false,
        hasFinished: false,
        error: err instanceof Error ? err.message : 'Diagnostika savollarini yuklaşda xatolik yuz berdi.',
      });
    }
  },

  submitAnswer: async (selectedIndex: number) => {
    const token = placementRequestToken;
    const isCurrent = () => token === placementRequestToken;
    const {
      allQuestions,
      currentQuestion,
      questionNumber,
      totalQuestionsToAsk,
      history,
      submissions,
      isSubmitting,
      sessionId,
      _questionStartedAt,
      _lastSubmittedAt,
    } = get();

    if (isSubmitting || !currentQuestion || totalQuestionsToAsk === 0) return false;

    // Rate limiting: prevent rapid-fire submission abuse
    const now = Date.now();
    if (!sessionId && _lastSubmittedAt && now - _lastSubmittedAt < MIN_SUBMIT_INTERVAL_MS) {
      return false;
    }

    // Input validation: selectedIndex must be an integer within valid option bounds
    if (
      typeof selectedIndex !== 'number' ||
      !Number.isInteger(selectedIndex) ||
      selectedIndex < 0 ||
      (currentQuestion.options && selectedIndex >= currentQuestion.options.length)
    ) {
      return false;
    }

    set({ isSubmitting: true, error: null });
    if (sessionId) {
      try {
        const session = await supabaseLearnerRepository.advancePlacement(currentQuestion.courseId, {
          sessionId, questionId: currentQuestion.id, selectedIndex,
        });
        if (!isCurrent()) return false;
        const next = await sessionState(session, isCurrent);
        if (!isCurrent()) return false;
        set(next);
        return session.result !== null;
      } catch (error) {
        if (isCurrent()) set({ isSubmitting: false,
          error: error instanceof Error ? error.message : 'Javobni yuborib bölmadi. Qayta urinib köring.' });
        return false;
      }
    }

    let isCorrect: boolean;
    try {
      const evaluation = await supabaseLearnerRepository.evaluatePlacementAnswer(
        currentQuestion.courseId,
        currentQuestion.id,
        selectedIndex
      );
      if (!isCurrent()) return false;
      isCorrect = Boolean(evaluation?.isCorrect);
    } catch (err) {
      if (!isCurrent()) return false;
      set({
        isSubmitting: false,
        error: err instanceof Error
          ? err.message
          : 'Javobni serverda tekşirib bölmadi. Internetni tekşirib qayta urinib köring.',
      });
      return false;
    }

    const newHistoryItem: AnswerHistoryItem = {
      questionId: currentQuestion.id,
      skillId: currentQuestion.skillId,
      difficulty: currentQuestion.difficulty,
      isCorrect,
    };

    const updatedHistory = [...history, newHistoryItem];

    // Compute real elapsed time; clamp to a sane range [1, 600] seconds.
    const elapsedMs = _questionStartedAt > 0 ? now - _questionStartedAt : 0;
    const timeSpentSeconds = Math.max(1, Math.min(600, Math.round(elapsedMs / 1000)));

    const newSubmission: QuestionAnswerSubmission = {
      questionId: currentQuestion.id,
      selectedIndex,
      isCorrect,
      timeSpentSeconds,
    };

    const updatedSubmissions = [...submissions, newSubmission];

    // Find next adaptive question
    const targetSkills = getTargetSkillsForCourse(allQuestions);
    const nextQ = AdaptiveQuestionSelector.getNextQuestion(
      allQuestions,
      targetSkills,
      updatedHistory,
      getPlacementQuestionsPerSkill(currentQuestion.courseId)
    );

    const isDone = !nextQ || questionNumber >= totalQuestionsToAsk;

    if (isDone) {
      // Evaluate full placement test using UseCase
      const useCase = new SubmitPlacementTestUseCase(supabaseCourseRepository, supabaseLearnerRepository);

      try {
        const result = await useCase.execute(currentQuestion.courseId, updatedSubmissions, isCurrent);
        if (!isCurrent()) return false;
        await useLearnerStore.getState().loadProfile().catch(() => undefined);
        if (!isCurrent()) return false;

        set({
          history: updatedHistory,
          submissions: updatedSubmissions,
          currentQuestion: null,
          assessmentResult: result,
          hasFinished: true,
          canRetake: true,
          isSubmitting: false,
          error: null,
          _questionStartedAt: 0,
          _lastSubmittedAt: now,
        });
        return true;
      } catch (err) {
        if (!isCurrent()) return false;
        set({
          isSubmitting: false,
          error: err instanceof Error
            ? err.message
            : 'Diagnostika natijasini serverga saqlab bölmadi. Qayta urinib köring.',
        });
        return false;
      }
    } else {
      set({
        history: updatedHistory,
        submissions: updatedSubmissions,
        currentQuestion: nextQ,
        questionNumber: questionNumber + 1,
        isSubmitting: false,
        _questionStartedAt: Date.now(),
        _lastSubmittedAt: Date.now(),
      });
      return false;
    }
  },

  resetPlacement: () => {
    placementRequestToken = {};
    set({
      allQuestions: [],
      currentQuestion: null,
      questionNumber: 1,
      totalQuestionsToAsk: 0,
      history: [],
      submissions: [],
      assessmentResult: null,
      isSubmitting: false,
      isLoading: false,
      error: null,
      hasFinished: false,
      sessionId: null,
      canRetake: false,
      _questionStartedAt: 0,
      _lastSubmittedAt: 0,
    });
  },
}));
