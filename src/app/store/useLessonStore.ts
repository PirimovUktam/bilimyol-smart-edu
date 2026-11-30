import { create } from 'zustand';
import { Lesson, LessonStep, isFormativeAILesson } from '@/domain/entities/Lesson';
import { readApprovedLessonMedia, sanitizeFlashcards } from '@/domain/entities/LessonMedia';
import { Question, normalizeFreeTextAnswer } from '@/domain/entities/Question';
import { supabaseLessonRepository } from '@/data/repositories/SupabaseLessonRepository';
import { supabaseLearnerRepository } from '@/data/repositories/SupabaseLearnerRepository';
import { GeminiAITutorService } from '@/data/services/GeminiAITutorService';
import { SubmitLessonAnswerUseCase, LessonAnswerResult } from '@/domain/usecases/SubmitLessonAnswerUseCase';
import { usePreferences } from '@/core/preferences/preferences';
import { getLocalizedSkillName, type Skill } from '@/domain/entities/Skill';

import { useCourseStore } from '@/app/store/useCourseStore';
import { useLearnerStore } from '@/app/store/useLearnerStore';
import {
  clearNodeTestRecoveryMemoryIfHeadless,
  clearPendingAttempt,
  clearPersistedLessonProgress,
  getOrCreatePendingAttempt,
  markPendingAttemptGraded,
  readPendingAttempt,
  readPersistedAnsweredQuestionIds,
  resolveRecoveryAccountScope,
  writePersistedAnsweredQuestionIds,
} from '@/features/lesson/lessonRecoveryStorage';
import { clearLessonPosition } from '@/features/lesson/readingPosition';
import { registerCourseInvalidationHandler, registerSessionResetHandler } from '@/core/runtime/sessionReset';

const aiService = new GeminiAITutorService();
const AI_LESSON_TIMEOUT_MS = 25000;

// Identity tokens stay bounded and invalidate work even when the same lesson or
// step is reopened before an earlier request settles.
let sessionToken = {};
let evaluationToken = {};
let nextLessonSessionId = 0;
let activeLessonGenerationController: AbortController | null = null;

function abortActiveLessonGeneration(): void {
  if (activeLessonGenerationController) {
    activeLessonGenerationController.abort();
    activeLessonGenerationController = null;
  }
}
// Keep one persistence receipt for the active lesson session. Navigation can
// discard UI work, but must not start a second RPC or repeat a confirmed write
// when only the profile read-back needs retrying.
let completionRequest: { session: object; lesson: Lesson; promise: Promise<void> } | null = null;

function collectLessonQuestionIds(lesson: Lesson): Set<string> {
  const ids = new Set<string>();
  for (const step of lesson.steps ?? []) {
    if (step?.interactiveQuestion?.id) {
      ids.add(step.interactiveQuestion.id);
    }
  }
  if (lesson.alternateExercise?.id) {
    ids.add(lesson.alternateExercise.id);
  }
  if (lesson.reinforcementExercise?.id) {
    ids.add(lesson.reinforcementExercise.id);
  }
  return ids;
}

function hydrateInitialLessonRecovery(lesson: Lesson): {
  answeredQuestionIds: string[];
  selectedAnswerIndex: number | null;
} {
  const profile = useLearnerStore.getState().profile;
  const accountScope = resolveRecoveryAccountScope(profile?.id);
  const questionIds = collectLessonQuestionIds(lesson);
  if (profile?.completedLessonIds?.includes(lesson.id)) {
    clearPersistedLessonProgress(accountScope, lesson.courseId, lesson.id, [...questionIds]);
    return { answeredQuestionIds: [], selectedAnswerIndex: null };
  }
  const answeredQuestionIds = readPersistedAnsweredQuestionIds(
    accountScope,
    lesson.courseId,
    lesson.id,
    questionIds,
  );
  const firstStepQuestionId = lesson.steps[0]?.interactiveQuestion?.id;
  const pending = firstStepQuestionId
    ? readPendingAttempt(accountScope, lesson.courseId, lesson.id, firstStepQuestionId)
    : null;
  return {
    answeredQuestionIds,
    selectedAnswerIndex: typeof pending?.selectedIndex === 'number' ? pending.selectedIndex : null,
  };
}

function resolveStepPendingSelection(lesson: Lesson | null, stepIndex: number): number | null {
  if (!lesson || !Number.isInteger(stepIndex) || stepIndex < 0) return null;
  const qId = lesson.steps[stepIndex]?.interactiveQuestion?.id;
  if (!qId) return null;
  const accountScope = resolveRecoveryAccountScope(useLearnerStore.getState().profile?.id);
  const pending = readPendingAttempt(accountScope, lesson.courseId, lesson.id, qId);
  return typeof pending?.selectedIndex === 'number' ? pending.selectedIndex : null;
}

const persistCompletion = (lesson: Lesson, session: object): Promise<void> => {
  if (completionRequest?.session === session && completionRequest.lesson === lesson) {
    return completionRequest.promise;
  }
  const request = {
    session,
    lesson,
    promise: supabaseLearnerRepository.markLessonCompleted(lesson.id, lesson.courseId).catch((error) => {
      if (completionRequest === request) completionRequest = null;
      throw error;
    }),
  };
  completionRequest = request;
  return request.promise;
};

const hasText = (value: unknown): value is string => typeof value === 'string' && value.trim().length > 0;

function formatLocalizedSkillLabel(
  skillId: string,
  skills: Array<Pick<Skill, 'id' | 'name' | 'nameRu'>>,
  language: 'uz' | 'ru',
): string {
  const found = skills.find((skill) => skill.id === skillId);
  if (found) return getLocalizedSkillName(found, language);
  return (
    skillId
      .replace(/^skill_[a-z]+_/i, '')
      .replace(/_/g, ' ')
      .trim() || skillId
  );
}

export const isValidAssessment = (
  question: unknown,
  courseId: string,
  skillId: string,
  allowIntegratedEnglishSkills = false,
): question is Question => {
  if (!question || typeof question !== 'object') return false;
  const candidate = question as Question;
  const skillMatches = candidate.skillId === skillId || (
    allowIntegratedEnglishSkills &&
    courseId === 'course_eng_01' &&
    typeof candidate.skillId === 'string' &&
    candidate.skillId.startsWith('skill_eng_')
  );
  if (!hasText(candidate.id) || candidate.courseId !== courseId || !skillMatches ||
    !hasText(candidate.text)) {
    return false;
  }
  const qType = candidate.questionType ?? 'multiple_choice';
  if (qType === 'text_input' || qType === 'fill_blank') {
    return true;
  }
  if (qType === 'word_match') {
    return Array.isArray(candidate.matchPairs) && candidate.matchPairs.length >= 2 &&
      candidate.matchPairs.every((p) => hasText(p?.id) && hasText(p?.left) && hasText(p?.right));
  }
  if (qType === 'sentence_order') {
    return Array.isArray(candidate.orderedTokens) && candidate.orderedTokens.length >= 2 &&
      candidate.orderedTokens.every(hasText);
  }
  if (qType === 'speaking_prompt' || qType === 'writing_prompt') {
    return candidate.evaluationMode === 'self_assessed' &&
      hasText(candidate.sampleResponse) &&
      Array.isArray(candidate.rubricCriteria) &&
      candidate.rubricCriteria.length >= 1;
  }
  return Array.isArray(candidate.options) && candidate.options.length >= 2 &&
    candidate.options.every(hasText);
};

export const isIntegratedEnglishLesson = (lesson: Lesson): boolean =>
  lesson.courseId === 'course_eng_01' &&
  (lesson.skillDomain === 'integrated' ||
    lesson.id.includes('_checkpoint') ||
    lesson.id.includes('_exit') ||
    ['A2', 'B1', 'B2', 'C1', 'C2'].includes(lesson.cefrLevel ?? ''));

const hasPassedRequiredQuestions = (lesson: Lesson, answeredQuestionIds: string[]): boolean => {
  const allowMultiSkill = isIntegratedEnglishLesson(lesson);
  if (!Array.isArray(lesson.steps) || lesson.steps.length === 0 || lesson.steps.some((step) =>
    !step || ((step.type === 'interactive_question' || step.interactiveQuestion != null) &&
      !isValidAssessment(step.interactiveQuestion, lesson.courseId, lesson.skillId, allowMultiSkill)))) return false;
  const requiredIds = new Set(lesson.steps.flatMap((step) => step.interactiveQuestion ? [step.interactiveQuestion.id] : []));
  // complete_lesson currently rejects an empty required-assessment set too.
  return requiredIds.size > 0 && [...requiredIds].every((id) => hasText(id) && answeredQuestionIds.includes(id));
};

export const shouldCompleteLesson = (currentStepIndex: number, totalSteps: number): boolean =>
  totalSteps > 0 && currentStepIndex >= totalSteps - 1;

interface LessonState {
  currentLesson: Lesson | null;
  lessonSessionId: number;
  currentStepIndex: number;
  isLoading: boolean;
  error: string | null;
  isEvaluatingAnswer: boolean;
  isCompletingLesson: boolean;
  selectedAnswerIndex: number | null;
  lastAnswerResult: LessonAnswerResult | null;
  showAIPanel: boolean;
  showReinforcementModal: boolean;
  isCompleted: boolean;
  answeredQuestionIds: string[];
  correctAnswerCount: number;
  consecutiveMistakes: number;
  consecutiveMistakeSkillId: string | null;

  loadLesson: (lessonId: string) => Promise<void>;
  generateAILesson: (
    courseId: string,
    skillId: string,
    topic: string,
    difficulty?: 'easy' | 'medium' | 'hard' | number
  ) => Promise<Lesson | null>;
  cancelAILessonGeneration: (reason?: 'cancelled' | 'timeout') => void;
  clearError: () => void;
  nextStep: () => Promise<void>;
  prevStep: () => void;
  goToStep: (index: number) => void;
  submitAnswer: (selectedIndex: number) => Promise<LessonAnswerResult | null>;
  submitTextAnswer: (answerText: string) => Promise<LessonAnswerResult | null>;
  submitStructuredAnswer: (payload: {
    matchPairs?: Record<string, string>;
    orderedTokens?: string[];
  }) => Promise<LessonAnswerResult | null>;
  submitSelfAssessment: (
    responseText: string,
    checkedCriteriaIds: string[],
  ) => Promise<LessonAnswerResult | null>;
  switchToAlternateExercise: () => boolean;
  clearAnswerResult: () => void;
  openAIPanel: () => void;
  openReinforcement: () => void;
  closeReinforcement: () => void;
  closeAIPanel: () => void;
  resetLessonState: () => void;
  clearSession: () => void;
}

export const useLessonStore = create<LessonState>((set, get) => ({
  currentLesson: null,
  lessonSessionId: 0,
  currentStepIndex: 0,
  isLoading: false,
  error: null,
  isEvaluatingAnswer: false,
  isCompletingLesson: false,
  selectedAnswerIndex: null,
  lastAnswerResult: null,
  showAIPanel: false,
  showReinforcementModal: false,
  isCompleted: false,
  answeredQuestionIds: [],
  correctAnswerCount: 0,
  consecutiveMistakes: 0,
  consecutiveMistakeSkillId: null,

  clearError: () => set({ error: null }),

  loadLesson: async (lessonId: string) => {
    // If the requested lesson is already loaded and active, don't overwrite it
    if (get().currentLesson && get().currentLesson?.id === lessonId) {
      set({ isLoading: false, error: null });
      return;
    }

    const requestToken = sessionToken = {};
    evaluationToken = {};
    completionRequest = null;
    abortActiveLessonGeneration();
    const isCurrent = () => sessionToken === requestToken;
    const syncDemoLesson = hasText(lessonId)
      ? supabaseLessonRepository.getCachedDemoLessonSync?.(lessonId) ?? null
      : null;
    if (syncDemoLesson && syncDemoLesson.id === lessonId) {
      const recovered = hydrateInitialLessonRecovery(syncDemoLesson);
      set({
        isLoading: false,
        error: null,
        currentLesson: syncDemoLesson,
        lessonSessionId: ++nextLessonSessionId,
        currentStepIndex: 0,
        isEvaluatingAnswer: false,
        isCompletingLesson: false,
        selectedAnswerIndex: recovered.selectedAnswerIndex,
        lastAnswerResult: null,
        showAIPanel: false,
        showReinforcementModal: false,
        isCompleted: false,
        answeredQuestionIds: recovered.answeredQuestionIds,
        correctAnswerCount: recovered.answeredQuestionIds.length,
        consecutiveMistakes: 0,
        consecutiveMistakeSkillId: null,
      });
      return;
    }
    set({
      isLoading: true,
      error: null,
      currentLesson: null,
      lessonSessionId: 0,
      currentStepIndex: 0,
      isEvaluatingAnswer: false,
      isCompletingLesson: false,
      selectedAnswerIndex: null,
      lastAnswerResult: null,
      showAIPanel: false,
      showReinforcementModal: false,
      isCompleted: false,
      answeredQuestionIds: [],
      correctAnswerCount: 0,
      consecutiveMistakes: 0,
      consecutiveMistakeSkillId: null,
    });

    try {
      if (!hasText(lessonId)) throw new Error('Dars identifikatori noto‘g‘ri.');
      if (!isCurrent()) return;
      const lesson = await supabaseLessonRepository.getLessonById(lessonId);
      if (!isCurrent()) return;
      if (!lesson) {
        set({
          currentLesson: null,
          lessonSessionId: 0,
          isLoading: false,
          error: `Dars topilmadi ("${lessonId}"). Iltimos, boshqa darsni tanlang yoki yangi dars yarating.`,
        });
        return;
      }
      if (lesson.id !== lessonId) throw new Error('So‘ralgan dars o‘rniga boshqa dars qaytdi.');
      const recovered = hydrateInitialLessonRecovery(lesson);
      set({
        currentLesson: lesson,
        lessonSessionId: ++nextLessonSessionId,
        isLoading: false,
        error: null,
        selectedAnswerIndex: recovered.selectedAnswerIndex,
        answeredQuestionIds: recovered.answeredQuestionIds,
        correctAnswerCount: recovered.answeredQuestionIds.length,
      });
    } catch (err: any) {
      if (!isCurrent()) return;
      set({
        currentLesson: null,
        isLoading: false,
        error: `Darsni yuklashda xatolik yuz berdi: ${err?.message || 'Server javob bermadi'}. Qayta urinib ko‘ring.`,
      });
    }
  },

  generateAILesson: async (
    courseId: string,
    skillId: string,
    topic: string,
    difficulty?: 'easy' | 'medium' | 'hard' | number
  ): Promise<Lesson | null> => {
    const requestToken = sessionToken = {};
    evaluationToken = {};
    completionRequest = null;
    abortActiveLessonGeneration();
    const generationController = new AbortController();
    activeLessonGenerationController = generationController;
    const isCurrent = () => sessionToken === requestToken;
    const language = usePreferences.getState().language;
    const isRu = language === 'ru';
    set({
      isLoading: true,
      error: null,
      currentLesson: null,
      currentStepIndex: 0,
      isEvaluatingAnswer: false,
      isCompletingLesson: false,
      selectedAnswerIndex: null,
      lastAnswerResult: null,
      showAIPanel: false,
      showReinforcementModal: false,
      isCompleted: false,
      answeredQuestionIds: [],
      correctAnswerCount: 0,
      consecutiveMistakes: 0,
      consecutiveMistakeSkillId: null,
    });

    try {
      if (!hasText(courseId) || !hasText(skillId)) {
        throw new Error(
          isRu
            ? 'Для создания урока выберите предмет и навык.'
            : 'Dars uchun fan va ko‘nikma tanlanishi kerak.',
        );
      }
      if (!isCurrent()) return null;
      const learnerProfile = useLearnerStore.getState().profile;
      const courseSkills = useCourseStore.getState().activeCourseSkills;
      const courseScores = learnerProfile?.scoresByCourse?.[courseId] ?? {};
      const learnerScore = courseScores[skillId]?.score;
      const recentMistakes = Object.values(courseScores)
        .filter((item) => item.score < 70 || item.isWeakestFocus)
        .map((item) => `${formatLocalizedSkillLabel(item.skillId, courseSkills, language)} (${item.score}%)`);

      const response = await aiService.generateLesson(
        {
          courseId,
          skillId,
          topic,
          difficulty,
          language,
          questionCount: 3,
          ...(typeof learnerScore === 'number' ? { learnerScore } : {}),
          ...(recentMistakes.length > 0 ? { recentMistakes } : {}),
        },
        {
          signal: generationController.signal,
          timeoutMs: AI_LESSON_TIMEOUT_MS,
        },
      );
      if (!isCurrent()) return null;

      if (!response || !hasText(response.lessonId) || !hasText(response.title) ||
          !Array.isArray(response.steps) || response.steps.length === 0) {
        throw new Error(
          isRu
            ? 'Сервис ИИ вернул некорректные данные урока.'
            : 'AI xizmatidan yaroqli dars ma’lumotlari kelmadi.',
        );
      }
      if (response.courseId !== courseId || response.skillId !== skillId) {
        throw new Error(
          isRu
            ? 'Созданный урок не соответствует выбранному предмету или навыку.'
            : 'Yaratilgan dars tanlangan fan yoki ko‘nikmaga mos kelmadi.',
        );
      }
      // Only assessment ids returned by the service can be submitted for scoring.
      if (!Array.isArray(response.questions) || response.questions.length === 0 ||
          response.questions.some((question) => !isValidAssessment(question, courseId, skillId)) ||
          new Set(response.questions.map((question) => question.id)).size !== response.questions.length) {
        throw new Error(
          isRu
            ? 'В уроке не найдены проверяемые сервером вопросы.'
            : 'Darsning serverda baholanadigan savoli topilmadi.',
        );
      }
      const questions = response.questions.map((question): Question => {
        const safeMedia = readApprovedLessonMedia(question.media);
        return {
          id: question.id,
          practiceItemId: question.practiceItemId ?? question.id,
          courseId,
          skillId,
          text: question.text,
          ...(typeof question.textRu === 'string' && question.textRu ? { textRu: question.textRu } : {}),
          ...(question.questionType ? { questionType: question.questionType } : {}),
          ...(question.evaluationMode ? { evaluationMode: question.evaluationMode } : {}),
          ...(Array.isArray(question.acceptedAnswers) ? { acceptedAnswers: question.acceptedAnswers } : {}),
          formulaLatex: question.formulaLatex || undefined,
          options: Array.isArray(question.options) ? question.options : [],
          difficulty: ['easy', 'medium', 'hard'].includes(question.difficulty) ? question.difficulty : 'medium',
          explanation: '',
          ...(typeof question.wrongFeedback === 'string' && question.wrongFeedback ? { wrongFeedback: question.wrongFeedback } : {}),
          ...(typeof question.wrongFeedbackRu === 'string' && question.wrongFeedbackRu ? { wrongFeedbackRu: question.wrongFeedbackRu } : {}),
          ...(safeMedia ? { media: safeMedia } : {}),
        };
      });
      const mappedInteractiveQuestion = questions[0];
      const mappedReinforcementQuestion = questions.length > 1 ? questions[1] : questions[0];

      const UNSAFE_STEP_MEDIA_KEYS = [
        'mediaUrl',
        'media_url',
        'imageUrl',
        'image_url',
        'audioUrl',
        'audio_url',
        'videoUrl',
        'video_url',
        'posterImage',
        'poster_image',
        'audioSrc',
        'audio_src',
        'imageSrc',
        'image_src',
        'videoSrc',
        'video_src',
      ];

      const sanitizeAIStep = (rawStep: LessonStep): LessonStep => {
        const copy = { ...(rawStep as unknown as Record<string, unknown>) };
        for (const key of UNSAFE_STEP_MEDIA_KEYS) {
          delete copy[key];
        }
        copy.title = typeof copy.title === 'string' ? copy.title : '';
        copy.content = typeof copy.content === 'string' ? copy.content : '';
        if (copy.titleRu !== undefined && typeof copy.titleRu !== 'string') delete copy.titleRu;
        if (copy.contentRu !== undefined && typeof copy.contentRu !== 'string') delete copy.contentRu;
        if (copy.formulaData !== undefined) {
          if (copy.formulaData && typeof copy.formulaData === 'object' && !Array.isArray(copy.formulaData)) {
            const fd = copy.formulaData as Record<string, unknown>;
            copy.formulaData = {
              latex: typeof fd.latex === 'string' ? fd.latex : '',
              description: typeof fd.description === 'string' ? fd.description : '',
              ...(typeof fd.descriptionRu === 'string' ? { descriptionRu: fd.descriptionRu } : {}),
              variables: Array.isArray(fd.variables) ? fd.variables : [],
            };
          } else {
            delete copy.formulaData;
          }
        }
        const safeMedia = readApprovedLessonMedia(rawStep.media);
        if (safeMedia) {
          copy.media = safeMedia;
        } else {
          delete copy.media;
        }
        const safeFlashcards = sanitizeFlashcards(rawStep.flashcards);
        if (safeFlashcards) {
          copy.flashcards = safeFlashcards;
        } else {
          delete copy.flashcards;
        }
        return copy as unknown as LessonStep;
      };

      let interactiveSlot = 0;
      const lessonSteps = response.steps.map((s, idx) => {
        const sanitizedStep = sanitizeAIStep(s);
        if (sanitizedStep.interactiveQuestion || sanitizedStep.type === 'interactive_question' || idx === response.steps.length - 1) {
          const inlineQuestion = sanitizedStep.interactiveQuestion;
          if (
            inlineQuestion &&
            ((inlineQuestion.courseId !== undefined && inlineQuestion.courseId !== courseId) ||
              (inlineQuestion.skillId !== undefined && inlineQuestion.skillId !== skillId))
          ) {
            throw new Error(
              isRu
                ? 'Вопрос урока не соответствует выбранному предмету или серверной оценке.'
                : 'Dars savoli tanlangan fan yoki server baholashiga mos kelmadi.',
            );
          }
          const byId = inlineQuestion?.id
            ? questions.find((candidate) => candidate.id === inlineQuestion.id)
            : undefined;
          const byText =
            !byId && inlineQuestion?.text
              ? questions.find((candidate) => candidate.text.trim() === inlineQuestion.text.trim())
              : undefined;
          const positional = questions[interactiveSlot] ?? mappedInteractiveQuestion;
          const question = byId ?? byText ?? positional;
          interactiveSlot += 1;
          if (!question) {
            throw new Error(
              isRu
                ? 'Вопрос урока не соответствует выбранному предмету или серверной оценке.'
                : 'Dars savoli tanlangan fan yoki server baholashiga mos kelmadi.',
            );
          }
          return { ...sanitizedStep, interactiveQuestion: question };
        }
        return sanitizedStep;
      });

      const isDeterministicFallback = response.isDeterministicFallback === true;
      const lessonEntity: Lesson = {
        id: response.lessonId,
        courseId: response.courseId,
        skillId: response.skillId,
        title: response.title,
        estimatedMinutes: response.estimatedMinutes || 15,
        summary: response.summary,
        steps: lessonSteps,
        reinforcementExercise: mappedReinforcementQuestion,
        isAiGenerated: response.isAiGenerated === true,
        isDeterministicFallback,
        isFormativeOnly: true,
      };

      // Persist non-fallback AI lessons to runtime cache; never cache deterministic
      // fallbacks so recovery retries live generation cleanly.
      if (!isCurrent()) return null;
      if (!isDeterministicFallback && !lessonEntity.id.startsWith('lesson_fallback_')) {
        await supabaseLessonRepository.saveLesson(lessonEntity);
        if (!isCurrent()) return null;
      }

      set({ currentLesson: lessonEntity, lessonSessionId: ++nextLessonSessionId, isLoading: false, error: null });
      return isCurrent() ? lessonEntity : null;
    } catch (err: any) {
      if (!isCurrent()) return null;
      console.warn('[useLessonStore] generateAILesson error:', err);
      const isTimeoutOrAbort = Boolean(err?.isTimeout) || err?.name === 'AbortError';
      if (isTimeoutOrAbort) {
        set({
          isLoading: false,
          error: isRu
            ? 'Время ожидания урока истекло. Повторите попытку.'
            : 'Darsni shakllantirish uchun serverdan javob kutish vaqti tugadi (Timeout). Iltimos, qayta urinib ko‘ring.',
        });
        return null;
      }
      const fallbackReason = isRu
        ? 'Сервер не ответил или превышен лимит запросов'
        : 'Server javob bermadi yoki cheklovdan oshildi';
      const errorMessage = err?.message || fallbackReason;
      set({
        isLoading: false,
        error: isRu
          ? `Не удалось создать ИИ-урок: ${errorMessage}. Пожалуйста, повторите попытку.`
          : `AI dars yaratishda xatolik yuz berdi: ${errorMessage}. Iltimos, qayta urinib ko‘ring.`,
      });
      return null;
    } finally {
      if (activeLessonGenerationController === generationController) {
        activeLessonGenerationController = null;
      }
    }
  },

  cancelAILessonGeneration: (reason = 'cancelled') => {
    sessionToken = {};
    evaluationToken = {};
    completionRequest = null;
    abortActiveLessonGeneration();
    if (reason === 'timeout') {
      const isRu = usePreferences.getState().language === 'ru';
      set({
        isLoading: false,
        error: isRu
          ? 'Время ожидания урока истекло. Повторите попытку.'
          : 'Darsni shakllantirish uchun serverdan javob kutish vaqti tugadi (Timeout). Iltimos, qayta urinib ko‘ring.',
      });
      return;
    }
    set({ isLoading: false });
  },

  nextStep: async () => {
    const { currentLesson, currentStepIndex, isLoading, isCompletingLesson, isCompleted } = get();
    if (!currentLesson || isLoading || isCompletingLesson || isCompleted) return;
    if (!Number.isInteger(currentStepIndex) || currentStepIndex < 0 || !currentLesson.steps[currentStepIndex]) return;
    if (currentStepIndex < currentLesson.steps.length - 1) {
      const nextIdx = currentStepIndex + 1;
      evaluationToken = {};
      set({
        currentStepIndex: nextIdx,
        isEvaluatingAnswer: false,
        selectedAnswerIndex: resolveStepPendingSelection(currentLesson, nextIdx),
        lastAnswerResult: null,
        showAIPanel: false,
        error: null,
      });
      return;
    }
    if (get().isEvaluatingAnswer) return;
    if (!currentLesson.requiresMastery && !hasPassedRequiredQuestions(currentLesson, get().answeredQuestionIds)) {
      set({ error: 'Darsni yakunlash uchun barcha yaroqli sinov savollariga to‘g‘ri javob bering. Savol yetishmasa, darsni qayta oching.' });
      return;
    }
    const activeQuestion = currentLesson.steps[currentStepIndex].interactiveQuestion;
    const isAnsweredSelfAssessed = Boolean(
      activeQuestion &&
      (activeQuestion.questionType === 'speaking_prompt' || activeQuestion.questionType === 'writing_prompt') &&
      get().answeredQuestionIds.includes(activeQuestion.id)
    );
    // Final quizzes keep their existing submitAnswer completion flow; answered
    // self-assessed prompts allow reviewing the model/rubric before completing.
    if (activeQuestion && !isAnsweredSelfAssessed) return;

    const requestSession = sessionToken;
    const requestEvaluation = evaluationToken = {};
    const learnerId = useLearnerStore.getState().profile?.id;
    const isFormative = isFormativeAILesson(currentLesson);
    const isCurrent = () => sessionToken === requestSession && evaluationToken === requestEvaluation &&
      get().currentLesson === currentLesson && get().currentStepIndex === currentStepIndex;
    set({ isCompletingLesson: true, error: null });
    try {
      if (!isCurrent()) return;
      if (!isFormative) {
        await persistCompletion(currentLesson, requestSession);
        if (!isCurrent()) return;
        const profile = await supabaseLearnerRepository.getProfile();
        if (!isCurrent()) return;
        if ((learnerId && profile.id !== learnerId) || !profile.completedLessonIds.includes(currentLesson.id)) {
          throw new Error('Dars yakuni profilda tasdiqlanmadi. Qayta urinib ko‘ring.');
        }
        useLearnerStore.setState({ profile, isLoading: false });
        if (!isCurrent()) return;
      }
      const accountScope = resolveRecoveryAccountScope(useLearnerStore.getState().profile?.id || learnerId);
      clearPersistedLessonProgress(accountScope, currentLesson.courseId, currentLesson.id, [
        ...collectLessonQuestionIds(currentLesson),
      ]);
      clearLessonPosition(useLearnerStore.getState().profile?.id || learnerId, currentLesson);
      set({ isCompleted: true, isCompletingLesson: false, error: null });
    } catch (err: any) {
      if (!isCurrent()) return;
      set({
        isCompletingLesson: false,
        isCompleted: false,
        error: `Dars yakunini tasdiqlab bo‘lmadi: ${err?.message || 'Server javob bermadi'}. Qayta urinib ko‘ring.`,
      });
    }
  },

  prevStep: () => {
    const { currentLesson, currentStepIndex } = get();
    if (currentStepIndex > 0) {
      const prevIdx = currentStepIndex - 1;
      evaluationToken = {};
      set({
        currentStepIndex: prevIdx,
        isEvaluatingAnswer: false,
        isCompletingLesson: false,
        selectedAnswerIndex: resolveStepPendingSelection(currentLesson, prevIdx),
        lastAnswerResult: null,
        showAIPanel: false,
        error: null,
      });
    }
  },

  goToStep: (index: number) => {
    const { currentLesson, currentStepIndex } = get();
    if (!currentLesson) return;
    if (Number.isInteger(index) && index >= 0 && index < currentLesson.steps.length && index !== currentStepIndex) {
      evaluationToken = {};
      set({
        currentStepIndex: index,
        isEvaluatingAnswer: false,
        isCompletingLesson: false,
        selectedAnswerIndex: resolveStepPendingSelection(currentLesson, index),
        lastAnswerResult: null,
        showAIPanel: false,
        error: null,
      });
    }
  },

  submitAnswer: async (selectedIndex: number) => {
    const { currentLesson, currentStepIndex, isEvaluatingAnswer, isCompletingLesson, isLoading, isCompleted } = get();
    if (!currentLesson || isLoading || isEvaluatingAnswer || isCompletingLesson || isCompleted) return null;

    const question = currentLesson.steps[currentStepIndex]?.interactiveQuestion;
    const qType = question?.questionType ?? 'multiple_choice';
    const isChoiceMode =
      qType === 'multiple_choice' || qType === 'error_correction' || qType === 'conversation_completion';
    if (!isValidAssessment(question, currentLesson.courseId, currentLesson.skillId, isIntegratedEnglishLesson(currentLesson)) ||
        !isChoiceMode ||
        !Number.isInteger(selectedIndex) || selectedIndex < 0 || selectedIndex >= question.options.length) return null;

    const requestSession = sessionToken;
    const requestEvaluation = evaluationToken = {};
    const learnerId = useLearnerStore.getState().profile?.id;
    const accountScope = resolveRecoveryAccountScope(learnerId);
    const isFormative = isFormativeAILesson(currentLesson);
    const isCurrent = () => sessionToken === requestSession && evaluationToken === requestEvaluation &&
      get().currentLesson === currentLesson && get().currentStepIndex === currentStepIndex;
    // loadProfile publishes after its own await without a session guard. Fetch
    // here so even the learner profile cannot be repopulated after navigation.
    const refreshProfile = async (expectCompletion = false) => {
      if (!isCurrent() || isFormative) return;
      const profile = await supabaseLearnerRepository.getProfile();
      if (!isCurrent()) return;
      if ((learnerId && profile.id !== learnerId) ||
          (expectCompletion && !profile.completedLessonIds.includes(currentLesson.id))) {
        throw new Error('Dars yakuni profilda tasdiqlanmadi. Qayta urinib ko‘ring.');
      }
      useLearnerStore.setState({ profile, isLoading: false });
    };
    set({
      isEvaluatingAnswer: true,
      selectedAnswerIndex: selectedIndex,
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
        payloadSignature: `idx:${selectedIndex}`,
        selectedIndex,
      });
      const language = usePreferences.getState().language;
      let result: LessonAnswerResult;
      if (pending.status === 'graded' && pending.cachedLessonResult) {
        result = pending.cachedLessonResult;
      } else {
        result = isFormative
          ? await useCase.executeAIPractice(question, selectedIndex, currentLesson.id, language)
          : await useCase.execute(question, selectedIndex, currentLesson.id, pending.attemptId, language);
        if (!isCurrent()) {
          if (resolveRecoveryAccountScope(useLearnerStore.getState().profile?.id) === accountScope) {
            if (result.isCorrect) {
              const persistedAnswered = [
                ...new Set([
                  ...readPersistedAnsweredQuestionIds(accountScope, currentLesson.courseId, currentLesson.id),
                  question.id,
                ]),
              ];
              writePersistedAnsweredQuestionIds(accountScope, currentLesson.courseId, currentLesson.id, persistedAnswered);
              if (
                shouldCompleteLesson(currentStepIndex, currentLesson.steps.length) &&
                hasPassedRequiredQuestions(currentLesson, persistedAnswered)
              ) {
                markPendingAttemptGraded(pending, { lessonResult: result });
                return null;
              }
            }
            clearPendingAttempt(accountScope, currentLesson.courseId, currentLesson.id, question.id);
          }
          return null;
        }
        markPendingAttemptGraded(pending, { lessonResult: result });
      }

      if (result.isCorrect) {
        const answeredQuestionIds = get().answeredQuestionIds.includes(question.id)
          ? get().answeredQuestionIds
          : [...get().answeredQuestionIds, question.id];
        writePersistedAnsweredQuestionIds(accountScope, currentLesson.courseId, currentLesson.id, answeredQuestionIds);
        const isCompleted = shouldCompleteLesson(currentStepIndex, currentLesson.steps.length) &&
          hasPassedRequiredQuestions(currentLesson, answeredQuestionIds);
        if (isCompleted && !get().isCompleted && !isFormative) {
          if (!isCurrent()) return null;
          await persistCompletion(currentLesson, requestSession);
          if (!isCurrent()) return null;
        }
        await refreshProfile(!isFormative && isCompleted);
        if (!isCurrent()) return null;
        clearPendingAttempt(accountScope, currentLesson.courseId, currentLesson.id, question.id);
        if (isCompleted) {
          clearPersistedLessonProgress(accountScope, currentLesson.courseId, currentLesson.id, [
            ...collectLessonQuestionIds(currentLesson),
          ]);
          clearLessonPosition(learnerId, currentLesson);
        }
        set({
          lastAnswerResult: result,
          isEvaluatingAnswer: false,
          isCompleted,
          showAIPanel: false,
          answeredQuestionIds,
          correctAnswerCount: answeredQuestionIds.length,
          consecutiveMistakes: 0,
          consecutiveMistakeSkillId: null,
          error: null,
        });
      } else {
        await refreshProfile();
        clearPendingAttempt(accountScope, currentLesson.courseId, currentLesson.id, question.id);
        if (!isCurrent()) return null;
        const nextMistakeCount =
          get().consecutiveMistakeSkillId === question.skillId ? get().consecutiveMistakes + 1 : 1;
        // Wrong answer -> the inline feedback card already reveals the correct
        // answer + explanation. The detailed AI panel is opt-in so a blocking
        // modal never hides the answer from the learner.
        set({
          lastAnswerResult: result,
          isEvaluatingAnswer: false,
          showAIPanel: false,
          consecutiveMistakes: nextMistakeCount,
          consecutiveMistakeSkillId: question.skillId,
          error: null,
        });
      }

      return isCurrent() ? result : null;
    } catch (err: any) {
      if (!isCurrent()) return null;
      const message = err?.message || 'Javob yoki dars progressini serverda saqlab bo‘lmadi.';
      set({
        isEvaluatingAnswer: false,
        isCompleted: false,
        error: `Dars progressi saqlanmadi: ${message}. Qayta urinib ko‘ring.`,
      });
      return null;
    }
  },

  submitTextAnswer: async (answerText: string) => {
    const { currentLesson, currentStepIndex, isEvaluatingAnswer, isCompletingLesson, isLoading, isCompleted } = get();
    if (!currentLesson || isLoading || isEvaluatingAnswer || isCompletingLesson || isCompleted) return null;

    const question = currentLesson.steps[currentStepIndex]?.interactiveQuestion;
    const trimmed = typeof answerText === 'string' ? answerText.trim() : '';
    const normalized = normalizeFreeTextAnswer(trimmed);
    const isTextMode = question?.questionType === 'text_input' || question?.questionType === 'fill_blank';
    if (!isValidAssessment(question, currentLesson.courseId, currentLesson.skillId, isIntegratedEnglishLesson(currentLesson)) ||
        !isTextMode || !normalized) {
      return null;
    }

    const requestSession = sessionToken;
    const requestEvaluation = evaluationToken = {};
    const learnerId = useLearnerStore.getState().profile?.id;
    const accountScope = resolveRecoveryAccountScope(learnerId);
    const isFormative = isFormativeAILesson(currentLesson);
    const isCurrent = () => sessionToken === requestSession && evaluationToken === requestEvaluation &&
      get().currentLesson === currentLesson && get().currentStepIndex === currentStepIndex;
    const refreshProfile = async (expectCompletion = false) => {
      if (!isCurrent() || isFormative) return;
      const profile = await supabaseLearnerRepository.getProfile();
      if (!isCurrent()) return;
      if ((learnerId && profile.id !== learnerId) ||
          (expectCompletion && !profile.completedLessonIds.includes(currentLesson.id))) {
        throw new Error('Dars yakuni profilda tasdiqlanmadi. Qayta urinib ko‘ring.');
      }
      useLearnerStore.setState({ profile, isLoading: false });
    };
    set({
      isEvaluatingAnswer: true,
      selectedAnswerIndex: 0,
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
        payloadSignature: `text:${normalized}`,
        selectedIndex: 0,
        selectedText: trimmed,
      });
      const language = usePreferences.getState().language;
      let result: LessonAnswerResult;
      if (pending.status === 'graded' && pending.cachedLessonResult) {
        result = pending.cachedLessonResult;
      } else {
        if (isFormative) {
          const formativeUseCase = new SubmitLessonAnswerUseCase();
          const formativeResult = await formativeUseCase.executeText(
            question,
            trimmed,
            currentLesson.id,
            pending.attemptId,
            language,
          );
          result = { ...formativeResult, xpAwarded: 0 };
        } else {
          result = await useCase.executeText(question, trimmed, currentLesson.id, pending.attemptId, language);
        }
        if (!isCurrent()) {
          if (resolveRecoveryAccountScope(useLearnerStore.getState().profile?.id) === accountScope) {
            if (result.isCorrect) {
              const persistedAnswered = [
                ...new Set([
                  ...readPersistedAnsweredQuestionIds(accountScope, currentLesson.courseId, currentLesson.id),
                  question.id,
                ]),
              ];
              writePersistedAnsweredQuestionIds(accountScope, currentLesson.courseId, currentLesson.id, persistedAnswered);
              if (
                shouldCompleteLesson(currentStepIndex, currentLesson.steps.length) &&
                hasPassedRequiredQuestions(currentLesson, persistedAnswered)
              ) {
                markPendingAttemptGraded(pending, { lessonResult: result });
                return null;
              }
            }
            clearPendingAttempt(accountScope, currentLesson.courseId, currentLesson.id, question.id);
          }
          return null;
        }
        markPendingAttemptGraded(pending, { lessonResult: result });
      }

      if (result.isCorrect) {
        const answeredQuestionIds = get().answeredQuestionIds.includes(question.id)
          ? get().answeredQuestionIds
          : [...get().answeredQuestionIds, question.id];
        writePersistedAnsweredQuestionIds(accountScope, currentLesson.courseId, currentLesson.id, answeredQuestionIds);
        const isCompleted = shouldCompleteLesson(currentStepIndex, currentLesson.steps.length) &&
          hasPassedRequiredQuestions(currentLesson, answeredQuestionIds);
        if (isCompleted && !get().isCompleted && !isFormative) {
          if (!isCurrent()) return null;
          await persistCompletion(currentLesson, requestSession);
          if (!isCurrent()) return null;
        }
        await refreshProfile(!isFormative && isCompleted);
        if (!isCurrent()) return null;
        clearPendingAttempt(accountScope, currentLesson.courseId, currentLesson.id, question.id);
        if (isCompleted) {
          clearPersistedLessonProgress(accountScope, currentLesson.courseId, currentLesson.id, [
            ...collectLessonQuestionIds(currentLesson),
          ]);
          clearLessonPosition(learnerId, currentLesson);
        }
        set({
          lastAnswerResult: result,
          isEvaluatingAnswer: false,
          isCompleted,
          showAIPanel: false,
          answeredQuestionIds,
          correctAnswerCount: answeredQuestionIds.length,
          consecutiveMistakes: 0,
          consecutiveMistakeSkillId: null,
          error: null,
        });
      } else {
        await refreshProfile();
        clearPendingAttempt(accountScope, currentLesson.courseId, currentLesson.id, question.id);
        if (!isCurrent()) return null;
        const nextMistakeCount =
          get().consecutiveMistakeSkillId === question.skillId ? get().consecutiveMistakes + 1 : 1;
        set({
          lastAnswerResult: result,
          isEvaluatingAnswer: false,
          showAIPanel: false,
          consecutiveMistakes: nextMistakeCount,
          consecutiveMistakeSkillId: question.skillId,
          error: null,
        });
      }

      return isCurrent() ? result : null;
    } catch (err: any) {
      if (!isCurrent()) return null;
      const message = err?.message || 'Javob yoki dars progressini serverda saqlab bo‘lmadi.';
      set({
        isEvaluatingAnswer: false,
        isCompleted: false,
        error: `Dars progressi saqlanmadi: ${message}. Qayta urinib ko‘ring.`,
      });
      return null;
    }
  },

  submitStructuredAnswer: async (payload: {
    matchPairs?: Record<string, string>;
    orderedTokens?: string[];
  }) => {
    const { currentLesson, currentStepIndex, isEvaluatingAnswer, isCompletingLesson, isLoading, isCompleted } = get();
    if (!currentLesson || isLoading || isEvaluatingAnswer || isCompletingLesson || isCompleted) return null;

    const question = currentLesson.steps[currentStepIndex]?.interactiveQuestion;
    const qType = question?.questionType;
    if (!isValidAssessment(question, currentLesson.courseId, currentLesson.skillId, isIntegratedEnglishLesson(currentLesson)) ||
        (qType !== 'word_match' && qType !== 'sentence_order')) {
      return null;
    }
    if (qType === 'word_match' && Object.keys(payload.matchPairs ?? {}).length === 0) {
      return null;
    }
    if (
      qType === 'sentence_order' &&
      (payload.orderedTokens ?? []).filter((token) => typeof token === 'string' && token.trim().length > 0).length === 0
    ) {
      return null;
    }

    const resolvedMatchPairs = qType === 'word_match'
      ? Object.fromEntries(
          Object.entries(payload.matchPairs ?? {})
            .map(([leftId, rightVal]) => {
              const rightPair = question.matchPairs?.find((p) => p.id === rightVal);
              return [leftId, rightPair ? rightPair.right : rightVal] as const;
            })
            .sort(([a], [b]) => a.localeCompare(b)),
        )
      : undefined;
    const serializedAnswer = qType === 'word_match'
      ? JSON.stringify(resolvedMatchPairs ?? {})
      : JSON.stringify(payload.orderedTokens ?? []);
    const language = usePreferences.getState().language;
    const displayAnswer = qType === 'word_match'
      ? Object.entries(payload.matchPairs ?? {})
          .map(([leftId, rightVal]) => {
            const pair = question.matchPairs?.find((p) => p.id === leftId);
            const rightPair = question.matchPairs?.find((p) => p.id === rightVal);
            const localizedRight =
              language === 'ru' && rightPair?.rightRu
                ? rightPair.rightRu
                : (rightPair?.right ?? rightVal);
            return `${pair?.left ?? leftId} -> ${localizedRight}`;
          })
          .join(', ')
      : (payload.orderedTokens ?? []).join(' ');

    const requestSession = sessionToken;
    const requestEvaluation = evaluationToken = {};
    const learnerId = useLearnerStore.getState().profile?.id;
    const accountScope = resolveRecoveryAccountScope(learnerId);
    const isFormative = isFormativeAILesson(currentLesson);
    const isCurrent = () => sessionToken === requestSession && evaluationToken === requestEvaluation &&
      get().currentLesson === currentLesson && get().currentStepIndex === currentStepIndex;
    const refreshProfile = async (expectCompletion = false) => {
      if (!isCurrent() || isFormative) return;
      const profile = await supabaseLearnerRepository.getProfile();
      if (!isCurrent()) return;
      if ((learnerId && profile.id !== learnerId) ||
          (expectCompletion && !profile.completedLessonIds.includes(currentLesson.id))) {
        throw new Error('Dars yakuni profilda tasdiqlanmadi. Qayta urinib ko‘ring.');
      }
      useLearnerStore.setState({ profile, isLoading: false });
    };

    set({
      isEvaluatingAnswer: true,
      selectedAnswerIndex: 0,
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
        payloadSignature: `struct:${qType}:${serializedAnswer}`,
        selectedIndex: 0,
        selectedText: serializedAnswer,
        matchedPairs: payload.matchPairs,
        orderedTokens: payload.orderedTokens,
      });
      let result: LessonAnswerResult;
      if (pending.status === 'graded' && pending.cachedLessonResult) {
        result = pending.cachedLessonResult;
      } else {
        const structuredPayload = {
          serializedAnswer,
          displayAnswer,
          matchPairs: resolvedMatchPairs ?? payload.matchPairs,
          orderedTokens: payload.orderedTokens,
        };
        if (isFormative) {
          const formativeUseCase = new SubmitLessonAnswerUseCase();
          const formativeResult = await formativeUseCase.executeStructured(
            question,
            structuredPayload,
            currentLesson.id,
            pending.attemptId,
            language,
          );
          result = { ...formativeResult, xpAwarded: 0 };
        } else {
          result = await useCase.executeStructured(
            question,
            structuredPayload,
            currentLesson.id,
            pending.attemptId,
            language,
          );
        }
        if (!isCurrent()) {
          if (resolveRecoveryAccountScope(useLearnerStore.getState().profile?.id) === accountScope) {
            if (result.isCorrect) {
              const persistedAnswered = [
                ...new Set([
                  ...readPersistedAnsweredQuestionIds(accountScope, currentLesson.courseId, currentLesson.id),
                  question.id,
                ]),
              ];
              writePersistedAnsweredQuestionIds(accountScope, currentLesson.courseId, currentLesson.id, persistedAnswered);
              if (
                shouldCompleteLesson(currentStepIndex, currentLesson.steps.length) &&
                hasPassedRequiredQuestions(currentLesson, persistedAnswered)
              ) {
                markPendingAttemptGraded(pending, { lessonResult: result });
                return null;
              }
            }
            clearPendingAttempt(accountScope, currentLesson.courseId, currentLesson.id, question.id);
          }
          return null;
        }
        markPendingAttemptGraded(pending, { lessonResult: result });
      }

      if (result.isCorrect) {
        const answeredQuestionIds = get().answeredQuestionIds.includes(question.id)
          ? get().answeredQuestionIds
          : [...get().answeredQuestionIds, question.id];
        writePersistedAnsweredQuestionIds(accountScope, currentLesson.courseId, currentLesson.id, answeredQuestionIds);
        const completed = shouldCompleteLesson(currentStepIndex, currentLesson.steps.length) &&
          hasPassedRequiredQuestions(currentLesson, answeredQuestionIds);
        if (completed && !get().isCompleted && !isFormative) {
          if (!isCurrent()) return null;
          await persistCompletion(currentLesson, requestSession);
          if (!isCurrent()) return null;
        }
        await refreshProfile(!isFormative && completed);
        if (!isCurrent()) return null;
        clearPendingAttempt(accountScope, currentLesson.courseId, currentLesson.id, question.id);
        if (completed) {
          clearPersistedLessonProgress(accountScope, currentLesson.courseId, currentLesson.id, [
            ...collectLessonQuestionIds(currentLesson),
          ]);
          clearLessonPosition(learnerId, currentLesson);
        }
        set({
          lastAnswerResult: result,
          isEvaluatingAnswer: false,
          isCompleted: completed,
          showAIPanel: false,
          answeredQuestionIds,
          correctAnswerCount: answeredQuestionIds.length,
          consecutiveMistakes: 0,
          consecutiveMistakeSkillId: null,
          error: null,
        });
      } else {
        await refreshProfile();
        clearPendingAttempt(accountScope, currentLesson.courseId, currentLesson.id, question.id);
        if (!isCurrent()) return null;
        const nextMistakeCount =
          get().consecutiveMistakeSkillId === question.skillId ? get().consecutiveMistakes + 1 : 1;
        set({
          lastAnswerResult: result,
          isEvaluatingAnswer: false,
          showAIPanel: false,
          consecutiveMistakes: nextMistakeCount,
          consecutiveMistakeSkillId: question.skillId,
          error: null,
        });
      }

      return isCurrent() ? result : null;
    } catch (err: any) {
      if (!isCurrent()) return null;
      const message = err?.message || 'Javob yoki dars progressini serverda saqlab bo‘lmadi.';
      set({
        isEvaluatingAnswer: false,
        isCompleted: false,
        error: `Dars progressi saqlanmadi: ${message}. Qayta urinib ko‘ring.`,
      });
      return null;
    }
  },

  submitSelfAssessment: async (responseText: string, checkedCriteriaIds: string[]) => {
    const { currentLesson, currentStepIndex, isEvaluatingAnswer, isCompletingLesson, isLoading, isCompleted } = get();
    if (!currentLesson || isLoading || isEvaluatingAnswer || isCompletingLesson || isCompleted) return null;

    const question = currentLesson.steps[currentStepIndex]?.interactiveQuestion;
    const trimmed = typeof responseText === 'string' ? responseText.trim() : '';
    if (!isValidAssessment(question, currentLesson.courseId, currentLesson.skillId, isIntegratedEnglishLesson(currentLesson)) ||
        (question.questionType !== 'speaking_prompt' && question.questionType !== 'writing_prompt') ||
        !trimmed) {
      return null;
    }

    const requestSession = sessionToken;
    const requestEvaluation = evaluationToken = {};
    const learnerId = useLearnerStore.getState().profile?.id;
    const accountScope = resolveRecoveryAccountScope(learnerId);
    const isFormative = isFormativeAILesson(currentLesson);
    const isCurrent = () => sessionToken === requestSession && evaluationToken === requestEvaluation &&
      get().currentLesson === currentLesson && get().currentStepIndex === currentStepIndex;
    const refreshProfile = async (expectCompletion = false) => {
      if (!isCurrent() || isFormative) return;
      const profile = await supabaseLearnerRepository.getProfile();
      if (!isCurrent()) return;
      if ((learnerId && profile.id !== learnerId) ||
          (expectCompletion && !profile.completedLessonIds.includes(currentLesson.id))) {
        throw new Error('Dars yakuni profilda tasdiqlanmadi. Qayta urinib ko‘ring.');
      }
      useLearnerStore.setState({ profile, isLoading: false });
    };

    set({
      isEvaluatingAnswer: true,
      selectedAnswerIndex: 0,
      lastAnswerResult: null,
      showAIPanel: false,
      error: null,
    });

    try {
      const useCase = new SubmitLessonAnswerUseCase(supabaseLearnerRepository);
      if (!isCurrent()) return null;
      const payloadSignature = `self:${question.questionType}:${JSON.stringify({
        response: trimmed,
        criteria: [...checkedCriteriaIds].sort(),
      })}`;
      const pending = getOrCreatePendingAttempt({
        accountId: accountScope,
        courseId: currentLesson.courseId,
        lessonId: currentLesson.id,
        questionId: question.id,
        payloadSignature,
        selectedIndex: 0,
        selectedText: trimmed,
        checkedCriteriaIds,
      });
      const language = usePreferences.getState().language;
      let result: LessonAnswerResult;
      if (pending.status === 'graded' && pending.cachedLessonResult) {
        result = pending.cachedLessonResult;
      } else {
        if (isFormative) {
          const formativeUseCase = new SubmitLessonAnswerUseCase();
          const formativeResult = await formativeUseCase.executeSelfAssessed(
            question,
            trimmed,
            checkedCriteriaIds,
            currentLesson.id,
            pending.attemptId,
            language,
          );
          result = { ...formativeResult, xpAwarded: 0 };
        } else {
          result = await useCase.executeSelfAssessed(
            question,
            trimmed,
            checkedCriteriaIds,
            currentLesson.id,
            pending.attemptId,
            language,
          );
        }
        if (!isCurrent()) {
          if (resolveRecoveryAccountScope(useLearnerStore.getState().profile?.id) === accountScope) {
            if (result.isCorrect) {
              const persistedAnswered = [
                ...new Set([
                  ...readPersistedAnsweredQuestionIds(accountScope, currentLesson.courseId, currentLesson.id),
                  question.id,
                ]),
              ];
              writePersistedAnsweredQuestionIds(accountScope, currentLesson.courseId, currentLesson.id, persistedAnswered);
            }
            clearPendingAttempt(accountScope, currentLesson.courseId, currentLesson.id, question.id);
          }
          return null;
        }
        markPendingAttemptGraded(pending, { lessonResult: result });
      }

      if (result.isCorrect) {
        const answeredQuestionIds = get().answeredQuestionIds.includes(question.id)
          ? get().answeredQuestionIds
          : [...get().answeredQuestionIds, question.id];
        writePersistedAnsweredQuestionIds(accountScope, currentLesson.courseId, currentLesson.id, answeredQuestionIds);
        // Do NOT complete immediately: allow reviewing model answer & rubric checkboxes,
        // then complete via nextStep() when the learner clicks "Darsni yakunlash".
        await refreshProfile(false);
        if (!isCurrent()) return null;
        clearPendingAttempt(accountScope, currentLesson.courseId, currentLesson.id, question.id);
        set({
          lastAnswerResult: result,
          isEvaluatingAnswer: false,
          showAIPanel: false,
          answeredQuestionIds,
          correctAnswerCount: answeredQuestionIds.length,
          error: null,
        });
      } else {
        await refreshProfile();
        clearPendingAttempt(accountScope, currentLesson.courseId, currentLesson.id, question.id);
        if (!isCurrent()) return null;
        set({
          lastAnswerResult: result,
          isEvaluatingAnswer: false,
          showAIPanel: false,
          error: null,
        });
      }
      return isCurrent() ? result : null;
    } catch (err: any) {
      if (!isCurrent()) return null;
      const message = err?.message || 'Javob yoki dars progressini serverda saqlab bo‘lmadi.';
      set({
        isEvaluatingAnswer: false,
        isCompleted: false,
        error: `Dars progressi saqlanmadi: ${message}. Qayta urinib ko‘ring.`,
      });
      return null;
    }
  },

  switchToAlternateExercise: () => {
    const { currentLesson, currentStepIndex } = get();
    if (!currentLesson?.alternateExercise) return false;
    const alt = currentLesson.alternateExercise;
    if (!isValidAssessment(alt, currentLesson.courseId, currentLesson.skillId, isIntegratedEnglishLesson(currentLesson))) return false;
    const step = currentLesson.steps[currentStepIndex];
    if (!step) return false;
    if (currentLesson.steps.some((item) => item.interactiveQuestion?.id === alt.id)) {
      return false;
    }
    if (step.interactiveQuestion?.id) {
      const accountScope = resolveRecoveryAccountScope(useLearnerStore.getState().profile?.id);
      clearPendingAttempt(accountScope, currentLesson.courseId, currentLesson.id, step.interactiveQuestion.id);
    }
    const updatedSteps = currentLesson.steps.map((item, idx) =>
      idx === currentStepIndex ? { ...item, interactiveQuestion: alt } : item
    );
    evaluationToken = {};
    set({
      currentLesson: { ...currentLesson, steps: updatedSteps },
      selectedAnswerIndex: null,
      lastAnswerResult: null,
      showAIPanel: false,
      consecutiveMistakes: 0,
      consecutiveMistakeSkillId: null,
      error: null,
    });
    return true;
  },

  clearAnswerResult: () => {
    set({ lastAnswerResult: null, showAIPanel: false, error: null });
  },

  openAIPanel: () => {
    set({ showAIPanel: true });
  },

  openReinforcement: () => {
    if (isFormativeAILesson(get().currentLesson)) return;
    set({ showAIPanel: false, showReinforcementModal: true });
  },

  closeReinforcement: () => {
    set({ showReinforcementModal: false });
  },

  closeAIPanel: () => {
    set({ showAIPanel: false });
  },

  clearSession: () => {
    sessionToken = {};
    evaluationToken = {};
    completionRequest = null;
    abortActiveLessonGeneration();
    clearNodeTestRecoveryMemoryIfHeadless();
    set({
      currentLesson: null,
      lessonSessionId: 0,
      currentStepIndex: 0,
      isLoading: false,
      error: null,
      isEvaluatingAnswer: false,
      isCompletingLesson: false,
      selectedAnswerIndex: null,
      lastAnswerResult: null,
      showAIPanel: false,
      showReinforcementModal: false,
      isCompleted: false,
      answeredQuestionIds: [],
      correctAnswerCount: 0,
      consecutiveMistakes: 0,
      consecutiveMistakeSkillId: null,
    });
  },

  resetLessonState: () => {
    sessionToken = {};
    evaluationToken = {};
    completionRequest = null;
    abortActiveLessonGeneration();
    clearNodeTestRecoveryMemoryIfHeadless();
    set({
      currentStepIndex: 0,
      isLoading: false,
      error: null,
      isEvaluatingAnswer: false,
      isCompletingLesson: false,
      selectedAnswerIndex: null,
      lastAnswerResult: null,
      showAIPanel: false,
      showReinforcementModal: false,
      isCompleted: false,
      answeredQuestionIds: [],
      correctAnswerCount: 0,
      consecutiveMistakes: 0,
      consecutiveMistakeSkillId: null,
    });
  },
}));

registerSessionResetHandler(() => useLessonStore.getState().clearSession());
registerCourseInvalidationHandler(() => useLessonStore.getState().clearSession());
