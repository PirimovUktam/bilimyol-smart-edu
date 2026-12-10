import { ILearnerRepository } from '../repositories/ILearnerRepository';
import { isLiveServerRuntimeExpected } from '../personalization/learningRuntime';
import { generateAttemptUuid } from '@/core/utils/attemptUuid';
import {
  Question,
  evaluateSentenceOrder,
  evaluateWordMatch,
  getLocalizedMistakeFeedback,
  getLocalizedQuestionExplanation,
  matchesAcceptedAnswer,
} from '../entities/Question';

export interface LessonAnswerResult {
  isCorrect: boolean;
  selectedOption: string;
  correctOption: string;
  explanation?: string;
  newSkillScore?: number;
  overallScore?: number;
  xpAwarded?: number;
  totalXp?: number;
  totalAttempts?: number;
  effectiveAttemptCount?: number;
  streakDays?: number;
  lastActiveDate?: string;
  alreadyProcessed?: boolean;
}

export class SubmitLessonAnswerUseCase {
  constructor(private learnerRepo?: ILearnerRepository) {}

  async execute(
    question: Question,
    selectedIndex: number,
    lessonId?: string,
    idempotencyKey?: string,
    language: 'uz' | 'ru' = 'uz',
  ): Promise<LessonAnswerResult> {
    const selectedOption = question.options[selectedIndex] || '';

    let isCorrect = false;
    let correctOption = '';
    let explanation = '';
    let newSkillScore: number | undefined;
    let overallScore: number | undefined;
    let xpAwarded: number | undefined;
    let totalXp: number | undefined;
    let totalAttempts: number | undefined;
    let effectiveAttemptCount: number | undefined;
    let streakDays: number | undefined;
    let lastActiveDate: string | undefined;
    let alreadyProcessed: boolean | undefined;

    if (this.learnerRepo) {
      if (typeof this.learnerRepo.submitAnswerAttempt === 'function') {
        const effectiveKey = idempotencyKey ?? generateAttemptUuid();
        const serverResult = await this.learnerRepo.submitAnswerAttempt({
          courseId: question.courseId,
          skillId: question.skillId,
          lessonId: lessonId || 'lesson_general',
          questionId: question.id,
          selectedIndex,
          selectedAnswer: selectedOption,
          questionType: question.questionType,
          evaluationMode: question.evaluationMode,
          language,
          idempotencyKey: effectiveKey,
        });

        isCorrect = serverResult.isCorrect;
        correctOption =
          serverResult.correctOption ||
          (serverResult.correctIndex !== undefined ? question.options[serverResult.correctIndex] || '' : '');
        explanation = serverResult.explanation;
        newSkillScore = serverResult.newSkillScore;
        overallScore = serverResult.overallScore;
        xpAwarded = serverResult.xpAwarded;
        totalXp = serverResult.totalXp;
        totalAttempts = serverResult.totalAttempts;
        effectiveAttemptCount = serverResult.effectiveAttemptCount;
        streakDays = serverResult.streakDays;
        lastActiveDate = serverResult.lastActiveDate;
        alreadyProcessed = serverResult.alreadyProcessed;
      } else {
        const isLiveExpected =
          isLiveServerRuntimeExpected() ||
          this.learnerRepo.supportsServerPlacementPersistence === true ||
          this.learnerRepo.supportsServerReinforcementPersistence === true;
        if (
          isLiveExpected ||
          typeof question.correctIndex !== 'number' ||
          typeof this.learnerRepo.recordAnswerAttempt !== 'function'
        ) {
          throw new Error('Server baholash shartnomasi (submitAnswerAttempt) mavjud emas.');
        }
        const knownIndex = question.correctIndex;
        isCorrect = selectedIndex === knownIndex;
        correctOption = question.options[knownIndex] || '';
        explanation = isCorrect
          ? getLocalizedQuestionExplanation(question, language)
          : getLocalizedMistakeFeedback(question, selectedOption, language);
        await this.learnerRepo.recordAnswerAttempt({
          courseId: question.courseId,
          skillId: question.skillId,
          lessonId: lessonId || 'lesson_general',
          questionId: question.id,
          selectedIndex,
          selectedAnswer: selectedOption,
          isCorrect,
          idempotencyKey: idempotencyKey ?? generateAttemptUuid(),
        });
      }
    } else {
      const isLiveExpected = isLiveServerRuntimeExpected();
      if (isLiveExpected || typeof question.correctIndex !== 'number') {
        throw new Error('Server baholash shartnomasi mavjud emas.');
      }
      const knownIndex = question.correctIndex;
      isCorrect = selectedIndex === knownIndex;
      correctOption = question.options[knownIndex] || '';
      explanation = isCorrect
        ? getLocalizedQuestionExplanation(question, language)
        : getLocalizedMistakeFeedback(question, selectedOption, language);
    }

    return {
      isCorrect,
      selectedOption,
      correctOption,
      explanation,
      newSkillScore,
      overallScore,
      xpAwarded,
      totalXp,
      totalAttempts,
      effectiveAttemptCount,
      streakDays,
      lastActiveDate,
      alreadyProcessed,
    };
  }

  async executeAIPractice(
    question: Question,
    selectedIndex: number,
    lessonId?: string,
    language: 'uz' | 'ru' = 'uz',
  ): Promise<LessonAnswerResult> {
    const selectedOption = question.options[selectedIndex] || '';
    if (!this.learnerRepo || typeof this.learnerRepo.submitAIPracticeAttempt !== 'function') {
      throw new Error('Amaliy mashq baholash shartnomasi (submitAIPracticeAttempt) mavjud emas.');
    }
    const practiceResult = await this.learnerRepo.submitAIPracticeAttempt({
      itemId: question.practiceItemId ?? question.id,
      selectedIndex,
      courseId: question.courseId,
      skillId: question.skillId,
      lessonId,
      selectedAnswer: selectedOption,
      language,
    });
    const correctOption =
      practiceResult.correctOption ||
      (practiceResult.correctIndex !== undefined
        ? question.options[practiceResult.correctIndex] || ''
        : practiceResult.isCorrect
          ? selectedOption
          : '');
    return {
      isCorrect: practiceResult.isCorrect,
      selectedOption,
      correctOption,
      explanation: practiceResult.explanation,
      newSkillScore: practiceResult.newSkillScore,
      overallScore: practiceResult.overallScore,
      xpAwarded: 0,
    };
  }

  async executeText(
    question: Question,
    answerText: string,
    lessonId?: string,
    idempotencyKey?: string,
    language: 'uz' | 'ru' = 'uz',
  ): Promise<LessonAnswerResult> {
    const trimmed = answerText.trim();
    const qType = question.questionType === 'fill_blank' ? 'fill_blank' : 'text_input';

    let isCorrect = false;
    let explanation = '';
    let newSkillScore: number | undefined;
    let overallScore: number | undefined;
    let xpAwarded: number | undefined;
    let totalXp: number | undefined;
    let totalAttempts: number | undefined;
    let effectiveAttemptCount: number | undefined;
    let streakDays: number | undefined;
    let lastActiveDate: string | undefined;
    let alreadyProcessed: boolean | undefined;

    if (this.learnerRepo && typeof this.learnerRepo.submitAnswerAttempt === 'function') {
      const serverResult = await this.learnerRepo.submitAnswerAttempt({
        courseId: question.courseId,
        skillId: question.skillId,
        lessonId: lessonId || 'lesson_general',
        questionId: question.id,
        selectedIndex: 0,
        selectedAnswer: trimmed,
        questionType: qType,
        evaluationMode: question.evaluationMode ?? 'deterministic',
        language,
        idempotencyKey: idempotencyKey ?? generateAttemptUuid(),
      });

      isCorrect = serverResult.isCorrect;
      explanation = serverResult.explanation;
      newSkillScore = serverResult.newSkillScore;
      overallScore = serverResult.overallScore;
      xpAwarded = serverResult.xpAwarded;
      totalXp = serverResult.totalXp;
      totalAttempts = serverResult.totalAttempts;
      effectiveAttemptCount = serverResult.effectiveAttemptCount;
      streakDays = serverResult.streakDays;
      lastActiveDate = serverResult.lastActiveDate;
      alreadyProcessed = serverResult.alreadyProcessed;
    } else {
      const answerLanguage = question.courseId === 'course_eng_01' ? undefined : 'uz';
      isCorrect = matchesAcceptedAnswer(trimmed, question.acceptedAnswers ?? [], question.evaluationMode, answerLanguage);
      explanation = isCorrect
        ? getLocalizedQuestionExplanation(question, language)
        : getLocalizedMistakeFeedback(question, trimmed, language);
    }

    return {
      isCorrect,
      selectedOption: trimmed,
      correctOption: '',
      explanation,
      newSkillScore,
      overallScore,
      xpAwarded,
      totalXp,
      totalAttempts,
      effectiveAttemptCount,
      streakDays,
      lastActiveDate,
      alreadyProcessed,
    };
  }

  async executeStructured(
    question: Question,
    payload: {
      serializedAnswer: string;
      displayAnswer: string;
      matchPairs?: Record<string, string>;
      orderedTokens?: string[];
    },
    lessonId?: string,
    idempotencyKey?: string,
    language: 'uz' | 'ru' = 'uz',
  ): Promise<LessonAnswerResult> {
    const qType = question.questionType ?? 'word_match';
    let isCorrect = false;
    let explanation = '';
    let newSkillScore: number | undefined;
    let overallScore: number | undefined;
    let xpAwarded: number | undefined;
    let totalXp: number | undefined;
    let totalAttempts: number | undefined;
    let effectiveAttemptCount: number | undefined;
    let streakDays: number | undefined;
    let lastActiveDate: string | undefined;
    let alreadyProcessed: boolean | undefined;

    if (this.learnerRepo && typeof this.learnerRepo.submitAnswerAttempt === 'function') {
      const serverResult = await this.learnerRepo.submitAnswerAttempt({
        courseId: question.courseId,
        skillId: question.skillId,
        lessonId: lessonId || 'lesson_general',
        questionId: question.id,
        selectedIndex: 0,
        selectedAnswer: payload.serializedAnswer,
        questionType: qType,
        evaluationMode: question.evaluationMode ?? 'deterministic',
        language,
        idempotencyKey: idempotencyKey ?? generateAttemptUuid(),
      });
      isCorrect = serverResult.isCorrect;
      explanation = serverResult.explanation;
      newSkillScore = serverResult.newSkillScore;
      overallScore = serverResult.overallScore;
      xpAwarded = serverResult.xpAwarded;
      totalXp = serverResult.totalXp;
      totalAttempts = serverResult.totalAttempts;
      effectiveAttemptCount = serverResult.effectiveAttemptCount;
      streakDays = serverResult.streakDays;
      lastActiveDate = serverResult.lastActiveDate;
      alreadyProcessed = serverResult.alreadyProcessed;
    } else {
      if (qType === 'word_match') {
        isCorrect = evaluateWordMatch(payload.matchPairs ?? {}, question.matchPairs ?? []);
      } else if (qType === 'sentence_order') {
        isCorrect = evaluateSentenceOrder(
          payload.orderedTokens ?? [],
          question.orderedTokens ?? [],
          question.acceptedAnswers ?? [],
        );
      }
      explanation = isCorrect
        ? getLocalizedQuestionExplanation(question, language)
        : getLocalizedMistakeFeedback(question, payload.displayAnswer, language);
    }

    return {
      isCorrect,
      selectedOption: payload.displayAnswer,
      correctOption: '',
      explanation,
      newSkillScore,
      overallScore,
      xpAwarded,
      totalXp,
      totalAttempts,
      effectiveAttemptCount,
      streakDays,
      lastActiveDate,
      alreadyProcessed,
    };
  }

  async executeSelfAssessed(
    question: Question,
    responseText: string,
    checkedCriteriaIds: string[],
    lessonId?: string,
    idempotencyKey?: string,
    language: 'uz' | 'ru' = 'uz',
  ): Promise<LessonAnswerResult> {
    const trimmed = responseText.trim();
    const qType = question.questionType === 'speaking_prompt' ? 'speaking_prompt' : 'writing_prompt';
    const serialized = JSON.stringify({ response: trimmed, criteria: [...checkedCriteriaIds].sort() });

    let isCorrect = false;
    let explanation = '';
    let newSkillScore: number | undefined;
    let overallScore: number | undefined;
    let xpAwarded: number | undefined;
    let totalXp: number | undefined;
    let totalAttempts: number | undefined;
    let effectiveAttemptCount: number | undefined;
    let streakDays: number | undefined;
    let lastActiveDate: string | undefined;
    let alreadyProcessed: boolean | undefined;

    if (this.learnerRepo && typeof this.learnerRepo.submitAnswerAttempt === 'function') {
      const serverResult = await this.learnerRepo.submitAnswerAttempt({
        courseId: question.courseId,
        skillId: question.skillId,
        lessonId: lessonId || 'lesson_general',
        questionId: question.id,
        selectedIndex: 0,
        selectedAnswer: serialized,
        questionType: qType,
        evaluationMode: 'self_assessed',
        language,
        idempotencyKey: idempotencyKey ?? generateAttemptUuid(),
      });
      isCorrect = serverResult.isCorrect;
      explanation = serverResult.explanation;
      newSkillScore = serverResult.newSkillScore;
      overallScore = serverResult.overallScore;
      xpAwarded = serverResult.xpAwarded;
      totalXp = serverResult.totalXp;
      totalAttempts = serverResult.totalAttempts;
      effectiveAttemptCount = serverResult.effectiveAttemptCount;
      streakDays = serverResult.streakDays;
      lastActiveDate = serverResult.lastActiveDate;
      alreadyProcessed = serverResult.alreadyProcessed;
    } else {
      isCorrect = trimmed.length > 0;
      explanation = isCorrect
        ? getLocalizedQuestionExplanation(question, language)
        : getLocalizedMistakeFeedback(question, '', language);
    }

    return {
      isCorrect,
      selectedOption: trimmed,
      correctOption: '',
      explanation,
      newSkillScore,
      overallScore,
      xpAwarded,
      totalXp,
      totalAttempts,
      effectiveAttemptCount,
      streakDays,
      lastActiveDate,
      alreadyProcessed,
    };
  }
}
