import { create } from 'zustand';
import { translate } from '@/core/locales/useTranslation';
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
import {
  parsePlacementDifficulty,
  resolvePlacementDifficulty,
} from '@/domain/placement/placementDifficulty';

const UNKNOWN_DIFFICULTY_ERROR = 'Savol qiyinlik darajasi aniqlanmadi. Sessiyani qayta yuklang.';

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

function resolveEnglishPlacementQuestion(
  questionId: string,
  review: {
    skillId?: string;
    cefrLevel?: Question['cefrLevel'];
    difficulty?: Question['difficulty'];
  } | undefined,
  localQuestion: Question | undefined,
): Question | null {
  const skillId = review?.skillId || localQuestion?.skillId;
  if (!skillId) return null;
  if (localQuestion) {
    return {
      ...localQuestion,
      skillId,
      cefrLevel: review?.cefrLevel ?? localQuestion.cefrLevel,
      difficulty: review?.difficulty ?? localQuestion.difficulty,
    };
  }
  return {
    id: questionId,
    courseId: 'course_eng_01',
    skillId,
    cefrLevel: review?.cefrLevel,
    difficulty: review?.difficulty,
    text: '',
    options: [],
    explanation: '',
  };
}

async function hydrateServerPlacementQuestion(question: Question | null): Promise<Question | null> {
  if (!question) return null;
  const { loadPlacementMetadataByCourse } = await import('@/data/datasources/placementMetadata');
  const bank = (await loadPlacementMetadataByCourse())[question.courseId] ?? [];
  const match = bank.find((item) => item.id === question.id);
  const difficulty = resolvePlacementDifficulty(question.difficulty, match?.difficulty) ?? undefined;
  if (!match) return { ...question, difficulty };
  // Hydrate ONLY non-spoiler display/metadata fields (never correctIndex or explanation).
  return {
    ...question,
    media: question.media ?? match.media,
    cefrLevel: question.cefrLevel ?? match.cefrLevel,
    difficulty,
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
  if (hydratedQuestion && !result && !parsePlacementDifficulty(hydratedQuestion.difficulty)) {
    return {
      allQuestions: [],
      currentQuestion: null,
      questionNumber: session.number,
      totalQuestionsToAsk: session.total,
      sessionId: session.id,
      canRetake: session.canRetake,
      submissions: [],
      history: [],
      hasFinished: false,
      assessmentResult: null,
      isLoading: false,
      isSubmitting: false,
      error: UNKNOWN_DIFFICULTY_ERROR,
    };
  }
  if (result && isCurrent()) await useLearnerStore.getState().loadProfile().catch(() => undefined);
  let learner = useLearnerStore.getState().profile;
  if (result && result.courseId === 'course_eng_01' && isCurrent()) {
    const { loadPlacementMetadataByCourse } = await import('@/data/datasources/placementMetadata');
    const engBank = (await loadPlacementMetadataByCourse())['course_eng_01'] ?? [];
    if (!isCurrent()) return {};
    const localById = new Map(
      engBank.map((meta) => [
        meta.id,
        {
          id: meta.id,
          courseId: meta.courseId,
          skillId: meta.skillId,
          ...(meta.cefrLevel ? { cefrLevel: meta.cefrLevel } : {}),
          ...(meta.difficulty ? { difficulty: meta.difficulty } : {}),
          text: '',
          options: [],
          explanation: '',
        } as Question,
      ]),
    );
    const reviewById = new Map((result.review ?? []).map((item) => [item.questionId, item]));
    const effectiveBank: Question[] = [];
    const seenQuestionIds = new Set<string>();
    for (const sub of result.submissions) {
      if (seenQuestionIds.has(sub.questionId)) continue;
      seenQuestionIds.add(sub.questionId);
      const review = reviewById.get(sub.questionId) as (QuestionAnswerSubmission & {
        skillId?: string;
        cefrLevel?: Question['cefrLevel'];
        difficulty?: Question['difficulty'];
      }) | undefined;
      const resolved = resolveEnglishPlacementQuestion(sub.questionId, review, localById.get(sub.questionId));
      if (resolved) effectiveBank.push(resolved);
    }
    const computedScores = SkillScoringEngine.computePlacementScores(result.courseId, effectiveBank, result.submissions);
    const overallScore = SkillScoringEngine.computeOverallAccuracy(
      result.submissions.filter((submission) => submission.isCorrect).length,
      result.submissions.length,
    );
    const cefrBank = effectiveBank.filter((question) => Boolean(question.cefrLevel));
    const placementCefr = cefrBank.length > 0
      ? computeEnglishPlacementCefr(cefrBank, result.submissions, learner?.completedNodeIds ?? [])
      : undefined;
    const recommendedNodeId = placementCefr ? getEnglishPlacementEntryNodeId(placementCefr) : undefined;
    await supabaseLearnerRepository.updateProfile({
      placementScoreByCourse: { ...(learner?.placementScoreByCourse ?? {}), [result.courseId]: overallScore },
      ...(placementCefr
        ? { placementCefrByCourse: { ...(learner?.placementCefrByCourse ?? {}), [result.courseId]: placementCefr } }
        : {}),
      ...(Object.keys(computedScores).length > 0
        ? { placementSkillScoresByCourse: { ...(learner?.placementSkillScoresByCourse ?? {}), [result.courseId]: computedScores } }
        : {}),
    }).catch(() => undefined);
    if (isCurrent()) await useLearnerStore.getState().loadProfile().catch(() => undefined);
    learner = useLearnerStore.getState().profile;
    return {
      allQuestions: [], currentQuestion: hydratedQuestion, questionNumber: session.number,
      totalQuestionsToAsk: session.total, sessionId: session.id, canRetake: session.canRetake,
      submissions: result.submissions, history: [], hasFinished: true,
      assessmentResult: {
        ...result,
        computedScores,
        overallScore,
        placementCefr,
        recommendedNodeId,
      },
      isLoading: false, isSubmitting: false,
      error: session.wasReset ? translate('errors.placementSessionReset') : null,
    };
  }
  if (result && isCurrent()) {
    const attemptQuestions = attemptQuestionsFromReview(result.courseId, result.review ?? []);
    const computedScores = SkillScoringEngine.computePlacementScores(result.courseId, attemptQuestions, result.submissions);
    const overallScore = SkillScoringEngine.computeOverallAccuracy(
      result.submissions.filter((submission) => submission.isCorrect).length,
      result.submissions.length,
    );
    let placementCefr: AssessmentResult['placementCefr'];
    let recommendedNodeId: string | undefined;
    if (result.courseId === 'course_turkish_01') {
      const { loadPlacementMetadataByCourse } = await import('@/data/datasources/placementMetadata');
      const trBank = (await loadPlacementMetadataByCourse()).course_turkish_01 ?? [];
      if (!isCurrent()) return {};
      const localById = new Map(trBank.map((meta) => [meta.id, meta]));
      const cefrQuestions = (result.review ?? []).flatMap((answer) => {
        const review = answer as typeof answer & { skillId?: string; cefrLevel?: Question['cefrLevel']; difficulty?: Question['difficulty'] };
        const cefrLevel = review.cefrLevel ?? localById.get(answer.questionId)?.cefrLevel;
        if (!cefrLevel) return [];
        return [{
          id: answer.questionId,
          courseId: result.courseId,
          skillId: review.skillId ?? localById.get(answer.questionId)?.skillId ?? '',
          cefrLevel,
          difficulty: review.difficulty ?? localById.get(answer.questionId)?.difficulty,
          text: '',
          options: [],
          explanation: '',
        }];
      });
      if (cefrQuestions.length > 0) {
        const { computeTurkishPlacementCefr, getTurkishPlacementEntryNodeId } = await import('@/domain/personalization/TurkishCefrPlacement');
        if (!isCurrent()) return {};
        placementCefr = computeTurkishPlacementCefr(cefrQuestions, result.submissions, learner?.completedNodeIds ?? []);
        recommendedNodeId = getTurkishPlacementEntryNodeId(placementCefr);
      }
    }
    await supabaseLearnerRepository.updateProfile({
      placementScoreByCourse: { ...(learner?.placementScoreByCourse ?? {}), [result.courseId]: overallScore },
      ...(placementCefr
        ? { placementCefrByCourse: { ...(learner?.placementCefrByCourse ?? {}), [result.courseId]: placementCefr } }
        : {}),
      ...(Object.keys(computedScores).length > 0
        ? { placementSkillScoresByCourse: { ...(learner?.placementSkillScoresByCourse ?? {}), [result.courseId]: computedScores } }
        : {}),
    }).catch(() => undefined);
    if (isCurrent()) await useLearnerStore.getState().loadProfile().catch(() => undefined);
    return {
      allQuestions: [], currentQuestion: hydratedQuestion, questionNumber: session.number,
      totalQuestionsToAsk: session.total, sessionId: session.id, canRetake: session.canRetake,
      submissions: result.submissions, history: [], hasFinished: true,
      assessmentResult: { ...result, computedScores, overallScore, placementCefr, recommendedNodeId },
      isLoading: false, isSubmitting: false,
      error: session.wasReset ? translate('errors.placementSessionReset') : null,
    };
  }
  return {
    allQuestions: [], currentQuestion: hydratedQuestion, questionNumber: session.number,
    totalQuestionsToAsk: session.total, sessionId: session.id, canRetake: session.canRetake,
    submissions: result?.submissions ?? [], history: [], hasFinished: result !== null,
    assessmentResult: null,
    isLoading: false, isSubmitting: false,
    error: session.wasReset ? 'Savollar yangilandi yoki sessiya muddati tugadi. Diagnostika boşidan boşlandi.' : null,
  };
}

function attemptQuestionsFromReview(courseId: string, review: NonNullable<AssessmentResult['review']>): Question[] {
  return review.flatMap((answer) => {
    const skillId = answer.skillId;
    if (!skillId) return [];
    return [{
      id: answer.questionId,
      courseId,
      skillId,
      cefrLevel: answer.cefrLevel,
      difficulty: answer.difficulty,
      text: '',
      options: [],
      explanation: '',
    }];
  });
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
      if (allQuestions.some((question) => !parsePlacementDifficulty(question.difficulty))) {
        throw new Error(UNKNOWN_DIFFICULTY_ERROR);
      }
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
        error: firstQ ? null : translate('errors.placementNoQuestions'),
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
        error: err instanceof Error ? err.message : translate('errors.placementLoadFailed'),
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
    if (!parsePlacementDifficulty(currentQuestion.difficulty)) {
      set({ error: UNKNOWN_DIFFICULTY_ERROR, isSubmitting: false });
      return false;
    }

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
          error: error instanceof Error ? error.message : translate('errors.placementSubmitFailed') });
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
          : translate('errors.placementVerifyOffline'),
      });
      return false;
    }

    const newHistoryItem: AnswerHistoryItem = {
      questionId: currentQuestion.id,
      skillId: currentQuestion.skillId,
      difficulty: parsePlacementDifficulty(currentQuestion.difficulty)!,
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
            : translate('errors.placementSaveFailed'),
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
