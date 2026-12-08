import { Lesson, isFormativeAILesson } from '@/domain/entities/Lesson';
import { Question } from '@/domain/entities/Question';
import { SubmitLessonAnswerUseCase, type LessonAnswerResult } from '@/domain/usecases/SubmitLessonAnswerUseCase';
import { SkillScore } from '@/domain/entities/SkillScore';
import { SkillScoringEngine } from '@/domain/personalization/SkillScoringEngine';
import { learningDate } from '@/core/utils/learningDate';
import { usePreferences } from '@/core/preferences/preferences';
import { supabaseLearnerRepository } from '@/data/repositories/SupabaseLearnerRepository';
import { useLearnerStore } from '@/app/store/useLearnerStore';
import {
  clearPendingAttempt,
  clearPersistedLessonProgress,
  getOrCreatePendingAttempt,
  markPendingAttemptGraded,
  readPersistedAnsweredQuestionIds,
  readPersistedAttemptedQuestionIds,
  resolveRecoveryAccountScope,
  type DurablePendingAttempt,
  writePersistedAnsweredQuestionIds,
  writePersistedAttemptedQuestionIds,
} from '@/features/lesson/lessonRecoveryStorage';
import { clearLessonPosition } from '@/features/lesson/readingPosition';

export interface LessonSubmissionStoreSnapshot {
  currentLesson: Lesson | null;
  currentStepIndex: number;
  isCompleted: boolean;
  answeredQuestionIds: string[];
  attemptedQuestionIds: string[];
  consecutiveMistakes: number;
  consecutiveMistakeSkillId: string | null;
}

export interface LessonSubmissionPatch {
  isEvaluatingAnswer?: boolean;
  selectedAnswerIndex?: number | null;
  lastAnswerResult?: LessonAnswerResult | null;
  showAIPanel?: boolean;
  isCompleted?: boolean;
  answeredQuestionIds?: string[];
  attemptedQuestionIds?: string[];
  correctAnswerCount?: number;
  consecutiveMistakes?: number;
  consecutiveMistakeSkillId?: string | null;
  error?: string | null;
}

export interface ExecuteLessonSubmissionParams {
  currentLesson: Lesson;
  currentStepIndex: number;
  question: Question;
  selectedAnswerIndex: number;
  allowImmediateCompletion: boolean;
  requestSession: object;
  isCurrent: () => boolean;
  isSameSession?: () => boolean;
  getState: () => LessonSubmissionStoreSnapshot;
  setState: (patch: LessonSubmissionPatch) => void;
  persistCompletion: (lesson: Lesson, session: object) => Promise<void>;
  shouldCompleteLesson: (stepIndex: number, totalSteps: number) => boolean;
  hasPassedRequiredQuestions: (lesson: Lesson, answeredIds: string[]) => boolean;
  collectLessonQuestionIds: (lesson: Lesson) => Set<string>;
  formatSaveError: (message: string) => string;
  pendingParams: {
    payloadSignature: string;
    selectedIndex: number;
    selectedText?: string;
    matchedPairs?: Record<string, string>;
    orderedTokens?: string[];
    checkedCriteriaIds?: string[];
  };
  evaluate: (args: {
    useCase: SubmitLessonAnswerUseCase;
    isFormative: boolean;
    pending: DurablePendingAttempt;
    language: 'uz' | 'ru';
  }) => Promise<LessonAnswerResult>;
}

function readErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message.trim().length > 0) {
    return err.message;
  }
  if (typeof err === 'object' && err !== null && 'message' in err) {
    const candidate = (err as { message?: unknown }).message;
    if (typeof candidate === 'string' && candidate.trim().length > 0) {
      return candidate;
    }
  }
  return fallback;
}

export async function executeLessonSubmission(
  params: ExecuteLessonSubmissionParams,
): Promise<LessonAnswerResult | null> {
  const {
    currentLesson,
    currentStepIndex,
    question,
    selectedAnswerIndex,
    allowImmediateCompletion,
    requestSession,
    isCurrent,
    isSameSession,
    getState,
    setState,
    persistCompletion,
    shouldCompleteLesson,
    hasPassedRequiredQuestions,
    collectLessonQuestionIds,
    formatSaveError,
    pendingParams,
    evaluate,
  } = params;

  const learnerId = useLearnerStore.getState().profile?.id;
  const accountScope = resolveRecoveryAccountScope(learnerId);
  const isFormative = isFormativeAILesson(currentLesson);

  const applyLocalAttemptDelta = (res: LessonAnswerResult): boolean => {
    if (!isCurrent() || isFormative) return true;
    if (
      supabaseLearnerRepository.supportsServerReinforcementPersistence !== true ||
      typeof res.newSkillScore !== 'number'
    ) {
      return false;
    }
    const existingProfile = useLearnerStore.getState().profile;
    if (!existingProfile || (learnerId && existingProfile.id !== learnerId)) {
      return false;
    }
    const repoPatched = supabaseLearnerRepository.getCachedProfile();
    if (repoPatched && repoPatched.id === existingProfile.id) {
      useLearnerStore.getState().syncProfileSnapshot(repoPatched);
      return true;
    }
    const clampedScore = SkillScoringEngine.clampScore(res.newSkillScore);
    const prevCourseScores = existingProfile.scoresByCourse[currentLesson.courseId] ?? {};
    const prevSkill = prevCourseScores[question.skillId];
    const isReplay = res.alreadyProcessed === true;
    const nextAttemptCount =
      typeof res.effectiveAttemptCount === 'number' &&
      Number.isFinite(res.effectiveAttemptCount) &&
      res.effectiveAttemptCount > 0
        ? Math.max(1, Math.trunc(res.effectiveAttemptCount))
        : typeof res.totalAttempts === 'number' &&
            Number.isFinite(res.totalAttempts) &&
            res.totalAttempts > 0
          ? Math.max(1, prevSkill?.attemptCount ?? 0, Math.trunc(res.totalAttempts))
          : isReplay
            ? Math.max(1, prevSkill?.attemptCount ?? 1)
            : (prevSkill?.attemptCount ?? 0) + 1;
    const nextXp =
      typeof res.totalXp === 'number' && Number.isFinite(res.totalXp)
        ? res.totalXp
        : isReplay
          ? existingProfile.xp
          : existingProfile.xp + (typeof res.xpAwarded === 'number' ? res.xpAwarded : 0);
    const today = learningDate(0);
    const yesterday = learningDate(1);
    const prevLast = (existingProfile.lastActiveDate || '').slice(0, 10);
    const nextStreakDays =
      typeof res.streakDays === 'number' && Number.isFinite(res.streakDays) && res.streakDays >= 0
        ? Math.trunc(res.streakDays)
        : isReplay
          ? existingProfile.streakDays
          : prevLast === today
            ? Math.max(existingProfile.streakDays, 1)
            : prevLast === yesterday
              ? existingProfile.streakDays + 1
              : 1;
    const nextLastActiveDate =
      typeof res.lastActiveDate === 'string' && res.lastActiveDate.trim()
        ? res.lastActiveDate.trim().slice(0, 10)
        : isReplay
          ? existingProfile.lastActiveDate
          : today;
    const rawCourseScores: Record<string, SkillScore> = {
      ...prevCourseScores,
      [question.skillId]: {
        skillId: question.skillId,
        courseId: currentLesson.courseId,
        score: clampedScore,
        lastUpdated: Date.now(),
        masteryLevel: SkillScoringEngine.getMasteryLevel(clampedScore, nextAttemptCount),
        isWeakestFocus: false,
        attemptCount: nextAttemptCount,
        confidence: SkillScoringEngine.computeConfidence(nextAttemptCount),
      },
    };
    const sortedSkillIds = Object.keys(rawCourseScores).sort();
    let minScore = 101;
    let weakestSkillId: string | null = null;
    for (const sid of sortedSkillIds) {
      if (rawCourseScores[sid].score < minScore) {
        minScore = rawCourseScores[sid].score;
        weakestSkillId = sid;
      }
    }
    const nextCourseScores: Record<string, SkillScore> = {};
    for (const [sid, entry] of Object.entries(rawCourseScores)) {
      nextCourseScores[sid] = {
        ...entry,
        isWeakestFocus: minScore < 80 && sid === weakestSkillId,
      };
    }
    const patchedProfile = {
      ...existingProfile,
      xp: nextXp,
      streakDays: nextStreakDays,
      lastActiveDate: nextLastActiveDate,
      scoresByCourse: {
        ...existingProfile.scoresByCourse,
        [currentLesson.courseId]: nextCourseScores,
      },
    };
    useLearnerStore.getState().syncProfileSnapshot(patchedProfile);
    return true;
  };

  const refreshProfile = async (expectCompletion = false) => {
    if (!isCurrent() || isFormative) return;
    const profile = await supabaseLearnerRepository.getProfile();
    if (!isCurrent()) return;
    if (
      (learnerId && profile.id !== learnerId) ||
      (expectCompletion && !profile.completedLessonIds.includes(currentLesson.id))
    ) {
      throw new Error('Dars yakuni profilda tasdiqlanmadi. Qayta urinib ko‘ring.');
    }
    useLearnerStore.getState().syncProfileSnapshot(profile);
    if (expectCompletion && isCurrent()) {
      const { useRoadmapStore } = await import('@/app/store/useRoadmapStore');
      await useRoadmapStore.getState().loadRoadmap(currentLesson.courseId).catch(() => undefined);
    }
  };

  setState({
    isEvaluatingAnswer: true,
    selectedAnswerIndex,
    lastAnswerResult: null,
    showAIPanel: false,
    error: null,
  });

  try {
    const useCase = new SubmitLessonAnswerUseCase(supabaseLearnerRepository);
    if (!isCurrent()) return null;
    const pending = getOrCreatePendingAttempt({
      accountId: accountScope,
      courseId: currentLesson.courseId,
      lessonId: currentLesson.id,
      questionId: question.id,
      ...pendingParams,
    });
    const language = usePreferences.getState().language;
    let result: LessonAnswerResult;
    const validQuestionIds = collectLessonQuestionIds(currentLesson);
    const mergeAnsweredQuestionIds = (extraIds: readonly string[]): string[] => {
      const persistedAnswered = readPersistedAnsweredQuestionIds(
        accountScope,
        currentLesson.courseId,
        currentLesson.id,
        validQuestionIds,
      );
      return [...new Set([...getState().answeredQuestionIds, ...persistedAnswered, ...extraIds])];
    };
    const mergeAttemptedQuestionIds = (extraIds: readonly string[]): string[] => {
      const persistedAttempted = readPersistedAttemptedQuestionIds(
        accountScope,
        currentLesson.courseId,
        currentLesson.id,
        validQuestionIds,
      );
      return [...new Set([...getState().attemptedQuestionIds, ...persistedAttempted, ...extraIds])];
    };

    if (pending.status === 'graded' && pending.cachedLessonResult) {
      result = pending.cachedLessonResult;
    } else {
      result = await evaluate({ useCase, isFormative, pending, language });
      if (!isCurrent()) {
        if (resolveRecoveryAccountScope(useLearnerStore.getState().profile?.id) === accountScope) {
          const canSyncSameSession = Boolean(isSameSession?.()) && !getState().isCompleted;
          if (result.isCorrect) {
            const persistedAnswered = [
              ...new Set([
                ...readPersistedAnsweredQuestionIds(
                  accountScope,
                  currentLesson.courseId,
                  currentLesson.id,
                  validQuestionIds,
                ),
                question.id,
              ]),
            ];
            writePersistedAnsweredQuestionIds(
              accountScope,
              currentLesson.courseId,
              currentLesson.id,
              persistedAnswered,
            );
            if (canSyncSameSession) {
              const syncedAnswered = mergeAnsweredQuestionIds(persistedAnswered);
              const syncedAttempted = mergeAttemptedQuestionIds(syncedAnswered);
              setState({
                answeredQuestionIds: syncedAnswered,
                attemptedQuestionIds: syncedAttempted,
                correctAnswerCount: syncedAnswered.length,
              });
            }
            if (
              allowImmediateCompletion &&
              shouldCompleteLesson(currentStepIndex, currentLesson.steps.length) &&
              hasPassedRequiredQuestions(currentLesson, persistedAnswered)
            ) {
              markPendingAttemptGraded(pending, { lessonResult: result });
              return null;
            }
          } else {
            const persistedAttempted = [
              ...new Set([
                ...readPersistedAttemptedQuestionIds(
                  accountScope,
                  currentLesson.courseId,
                  currentLesson.id,
                  validQuestionIds,
                ),
                question.id,
              ]),
            ];
            writePersistedAttemptedQuestionIds(
              accountScope,
              currentLesson.courseId,
              currentLesson.id,
              persistedAttempted,
            );
            if (canSyncSameSession) {
              setState({
                attemptedQuestionIds: mergeAttemptedQuestionIds(persistedAttempted),
              });
            }
          }
          clearPendingAttempt(accountScope, currentLesson.courseId, currentLesson.id, question.id);
        }
        return null;
      }
      markPendingAttemptGraded(pending, { lessonResult: result });
    }

    if (result.isCorrect) {
      const nextAnsweredQuestionIds = mergeAnsweredQuestionIds([question.id]);
      writePersistedAnsweredQuestionIds(
        accountScope,
        currentLesson.courseId,
        currentLesson.id,
        nextAnsweredQuestionIds,
      );
      const completed =
        allowImmediateCompletion &&
        shouldCompleteLesson(currentStepIndex, currentLesson.steps.length) &&
        hasPassedRequiredQuestions(currentLesson, nextAnsweredQuestionIds);
      if (completed && !getState().isCompleted && !isFormative) {
        if (!isCurrent()) return null;
        await persistCompletion(currentLesson, requestSession);
        if (!isCurrent()) return null;
      }
      if (completed || !applyLocalAttemptDelta(result)) {
        await refreshProfile(!isFormative && completed);
      }
      if (!isCurrent()) return null;
      const answeredQuestionIds = mergeAnsweredQuestionIds(nextAnsweredQuestionIds);
      const attemptedQuestionIds = mergeAttemptedQuestionIds(answeredQuestionIds);
      clearPendingAttempt(accountScope, currentLesson.courseId, currentLesson.id, question.id);
      if (completed) {
        clearPersistedLessonProgress(accountScope, currentLesson.courseId, currentLesson.id, [
          ...validQuestionIds,
        ]);
        clearLessonPosition(learnerId, currentLesson);
      }
      setState({
        lastAnswerResult: result,
        isEvaluatingAnswer: false,
        ...(allowImmediateCompletion ? { isCompleted: completed } : {}),
        showAIPanel: false,
        answeredQuestionIds,
        attemptedQuestionIds,
        correctAnswerCount: answeredQuestionIds.length,
        consecutiveMistakes: 0,
        consecutiveMistakeSkillId: null,
        error: null,
      });
    } else {
      const nextAttemptedQuestionIds = mergeAttemptedQuestionIds([question.id]);
      writePersistedAttemptedQuestionIds(
        accountScope,
        currentLesson.courseId,
        currentLesson.id,
        nextAttemptedQuestionIds,
      );
      if (!applyLocalAttemptDelta(result)) {
        await refreshProfile();
      }
      clearPendingAttempt(accountScope, currentLesson.courseId, currentLesson.id, question.id);
      if (!isCurrent()) return null;
      const snapshot = getState();
      const attemptedQuestionIds = mergeAttemptedQuestionIds(nextAttemptedQuestionIds);
      const nextMistakeCount =
        snapshot.consecutiveMistakeSkillId === question.skillId
          ? snapshot.consecutiveMistakes + 1
          : 1;
      setState({
        lastAnswerResult: result,
        isEvaluatingAnswer: false,
        showAIPanel: false,
        attemptedQuestionIds,
        consecutiveMistakes: nextMistakeCount,
        consecutiveMistakeSkillId: question.skillId,
        error: null,
      });
    }

    return isCurrent() ? result : null;
  } catch (err: unknown) {
    if (!isCurrent()) return null;
    const message = readErrorMessage(
      err,
      'Javob yoki dars progressini serverda saqlab bo‘lmadi.',
    );
    setState({
      isEvaluatingAnswer: false,
      isCompleted: false,
      error: formatSaveError(message),
    });
    return null;
  }
}
