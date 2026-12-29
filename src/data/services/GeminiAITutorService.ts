import {
  IAITutorService,
  AIExplanationRequest,
  AIExplanationResponse,
  GenerateQuestionRequest,
  GeneratedQuestionResponse,
  GenerateReinforcementRequest,
  GenerateLessonRequest,
  GeneratedLessonResponse,
  AskTutorRequest,
  AskTutorResponse,
} from './IAITutorService';
import { isDemoRuntimeActive } from '@/core/runtime/demoRuntime';
import { LocalizedError } from '@/core/locales/LocalizedError';
import { normalizeUzbekData, updatedCourseText, updatedUzbekSpelling } from '@/core/locales/uzbekAlphabet';
import type { MessageKey } from '@/core/locales/messages';
import { supabase, isSupabaseConfigured } from '../../core/config/supabase';

/**
 * Thrown when the AI edge function is reachable but refuses the request
 * (auth / rate-limit / server errors). The UI translates safe message keys.
 */
export class GeminiAIServiceError extends LocalizedError {}

const extractStatus = (err: unknown): number | null => {
  if (!err || typeof err !== 'object') return null;
  const e = err as { context?: { status?: unknown } | Response; status?: unknown };
  const fromContext =
    e.context && typeof e.context === 'object' ? (e.context as { status?: unknown }).status : undefined;
  const raw = fromContext ?? e.status;
  return typeof raw === 'number' ? raw : null;
};

const describeEdgeError = (status: number | null): MessageKey => {
  if (status === null) return 'tutor.networkError';
  if (status === 401) return 'tutor.unauthorized';
  if (status === 403) return 'tutor.forbidden';
  if (status === 429) return 'tutor.rateLimit';
  if (status >= 500) return 'tutor.unavailable';
  return 'tutor.invalidRequest';
};

const resolveTutorLanguage = (language?: string): 'uz' | 'ru' | 'en' =>
  language === 'ru' || language === 'en' ? language : 'uz';

export class GeminiAITutorService implements IAITutorService {
  async explainMistake(request: AIExplanationRequest): Promise<AIExplanationResponse> {
    const language = resolveTutorLanguage(request.language);
    const questionId = request.questionId?.trim() || undefined;
    if (isDemoRuntimeActive() || !isSupabaseConfigured) {
      const { demoAITutorService } = await import('./DemoAITutorService');
      const fb = await demoAITutorService.explainMistake({
        ...request,
        language,
        questionId: questionId ?? '',
      });
      return { ...fb, isFallback: true };
    }

    try {
      // Invoke Supabase Edge Function: yolchi-tutor
      const { data, error } = await supabase.functions.invoke('yolchi-tutor', {
        body: {
          action: 'diagnose_mistake',
          ...request,
          language,
          questionId,
        },
      });

      if (error || !data) {
        throw new GeminiAIServiceError(
          error ? describeEdgeError(extractStatus(error)) : 'tutor.noResponse'
        );
      }

      const isUz = language === 'uz';
      const norm = (val: string) => (isUz ? updatedCourseText(val, request.courseId) : val);
      const fallbackTitle =
        language === 'en'
          ? 'Mistake review'
          : language === 'ru'
            ? 'Разбор ошибки'
            : 'Xatoni tahlil qiliş';
      const fallbackExplanation =
        language === 'en'
          ? `Your selected answer (${request.selectedOption}) is not correct.`
          : language === 'ru'
            ? `Выбранный ответ (${request.selectedOption}) неверен.`
            : `Siz ${request.selectedOption} ni tanladingiz.`;
      const fallbackRemediation =
        language === 'en'
          ? 'We recommend reviewing the topic step by step.'
          : language === 'ru'
            ? 'Рекомендуется повторить тему шаг за шагом.'
            : 'Mavzuni qadamma-qadam takrorlaş tavsiya etiladi.';
      const fallbackAction =
        language === 'en'
          ? 'Let’s reinforce this topic with a short practice exercise.'
          : language === 'ru'
            ? 'Давайте закрепим эту тему коротким упражнением.'
            : 'Keling, uşbu mavzuni qisqa maşq bilan mustahkamlaymiz.';

      const rawTutorName = data.tutorName || 'Yölçi AI';
      return {
        tutorName: isUz ? updatedUzbekSpelling(rawTutorName) : rawTutorName,
        title: norm(data.title || fallbackTitle),
        explanation: norm(data.explanation || fallbackExplanation),
        remediationStep: norm(data.remediationStep || fallbackRemediation),
        suggestedAction: norm(data.suggestedAction || fallbackAction),
        motivation: typeof data.motivation === 'string' ? norm(data.motivation) : data.motivation,
        reinforcementNeeded: data.reinforcementNeeded ?? true,
        isDeterministicFallback: Boolean(data.isDeterministicFallback),
        isFallback: Boolean(data.isDeterministicFallback),
      };
    } catch (err) {
      if (err instanceof GeminiAIServiceError) throw err;
      throw new GeminiAIServiceError('tutor.networkError');
    }
  }

  async generateQuestion(request: GenerateQuestionRequest): Promise<GeneratedQuestionResponse> {
    const language = resolveTutorLanguage(request.language);
    if (isDemoRuntimeActive() || !isSupabaseConfigured) {
      const { demoAITutorService } = await import('./DemoAITutorService');
      return demoAITutorService.getFallbackQuestion(request, request.difficulty);
    }

    try {
      const { data, error } = await supabase.functions.invoke('yolchi-tutor', {
        body: {
          action: 'generate_question',
          ...request,
          language,
        },
      });

      if (error || !data || !data.text) {
        throw new GeminiAIServiceError(
          error ? describeEdgeError(extractStatus(error)) : 'tutor.noResponse'
        );
      }

      const rawQuestion: GeneratedQuestionResponse = {
        id: data.id,
        courseId: request.courseId,
        skillId: request.skillId,
        text: data.text,
        formulaLatex: data.formulaLatex,
        options: data.options,
        difficulty: request.difficulty,
        isAiGenerated: Boolean(data.isAiGenerated),
      };
      return language === 'uz' ? normalizeUzbekData(rawQuestion, request.courseId) : rawQuestion;
    } catch (err) {
      if (err instanceof GeminiAIServiceError) throw err;
      throw new GeminiAIServiceError('tutor.networkError');
    }
  }

  async generateReinforcement(request: GenerateReinforcementRequest): Promise<GeneratedQuestionResponse> {
    const language = resolveTutorLanguage(request.language);
    if (isDemoRuntimeActive() || !isSupabaseConfigured) {
      const { demoAITutorService } = await import('./DemoAITutorService');
      return demoAITutorService.getFallbackQuestion(request, 'easy');
    }

    try {
      const { data, error } = await supabase.functions.invoke('yolchi-tutor', {
        body: {
          action: 'generate_reinforcement',
          ...request,
          language,
        },
      });

      if (error || !data || !data.text) {
        throw new GeminiAIServiceError(
          error ? describeEdgeError(extractStatus(error)) : 'tutor.noResponse'
        );
      }

      const rawReinforcement: GeneratedQuestionResponse = {
        id: data.id,
        courseId: request.courseId,
        skillId: request.skillId,
        text: data.text,
        formulaLatex: data.formulaLatex,
        options: data.options,
        difficulty: 'easy',
        isAiGenerated: Boolean(data.isAiGenerated),
      };
      return language === 'uz'
        ? normalizeUzbekData(rawReinforcement, request.courseId)
        : rawReinforcement;
    } catch (err) {
      if (err instanceof GeminiAIServiceError) throw err;
      throw new GeminiAIServiceError('tutor.networkError');
    }
  }

  async generateLesson(request: GenerateLessonRequest): Promise<GeneratedLessonResponse> {
    const language = resolveTutorLanguage(request.language);
    if (isDemoRuntimeActive() || !isSupabaseConfigured) {
      const { demoAITutorService } = await import('./DemoAITutorService');
      return demoAITutorService.generateLesson({ ...request, language });
    }

    try {
      const { data, error } = await supabase.functions.invoke('yolchi-tutor', {
        body: {
          action: 'generate_lesson',
          ...request,
          language,
        },
      });

      if (error) {
        const status = extractStatus(error);
        if (status !== null && status >= 400) {
          // Auth / rate-limit / server failures: surface a clear localized error
          // so the UI can offer retry instead of showing fake AI success.
          throw new GeminiAIServiceError(describeEdgeError(status));
        }
        throw new GeminiAIServiceError(describeEdgeError(status ?? (error ? null : 503)));
      }

      if (!data || !data.title || !Array.isArray(data.steps)) {
        throw new GeminiAIServiceError('tutor.noResponse');
      }

      // Edge returns a deterministic fallback (isDeterministicFallback: true,
      // isAiGenerated: false) when GEMINI_API_KEY is missing or Gemini output
      // fails validation — never mislabel it as a real AI result.
      const rawLesson: GeneratedLessonResponse = {
        lessonId: data.lessonId,
        courseId: data.courseId,
        skillId: data.skillId,
        topic: data.topic,
        level: data.level,
        difficulty: data.difficulty,
        title: data.title,
        summary: data.summary,
        objective: data.objective,
        estimatedMinutes: data.estimatedMinutes || 15,
        steps: data.steps,
        questions: data.questions || [],
        isAiGenerated: Boolean(data.isAiGenerated),
        model: data.model || 'gemini-3.6-flash',
        isDeterministicFallback: Boolean(data.isDeterministicFallback),
      };
      return language === 'uz'
        ? normalizeUzbekData(rawLesson, data.courseId || request.courseId)
        : rawLesson;
    } catch (err) {
      if (err instanceof GeminiAIServiceError) throw err;
      throw new GeminiAIServiceError('tutor.networkError');
    }
  }

  async askTutor(request: AskTutorRequest): Promise<AskTutorResponse> {
    const language = resolveTutorLanguage(request.language);
    const message = request.message.trim();
    const questionId = request.questionId?.trim() || undefined;
    if (!message) {
      return {
        tutorName: 'Yölçi AI',
        answer:
          language === 'ru'
            ? 'Пожалуйста, напишите ваш вопрос.'
            : language === 'en'
              ? 'Please enter your question.'
              : 'Iltimos, savolingizni yozing.',
        isAiGenerated: false,
        isDeterministicFallback: true,
      };
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      throw new GeminiAIServiceError('tutor.networkError');
    }

    if (isDemoRuntimeActive() || !isSupabaseConfigured) {
      const { demoAITutorService } = await import('./DemoAITutorService');
      return demoAITutorService.askTutor({ ...request, language, questionId });
    }

    try {
      const { data, error } = await supabase.functions.invoke('yolchi-tutor', {
        body: {
          action: 'askTutor',
          ...request,
          language,
          questionId,
          message,
        },
      });

      if (error || !data || typeof data.answer !== 'string' || !data.answer.trim()) {
        throw new GeminiAIServiceError(
          error ? describeEdgeError(extractStatus(error)) : 'tutor.noResponse'
        );
      }

      const isUz = language === 'uz';
      const rawAnswer = data.answer;
      const answer = isUz
        ? request.courseId
          ? updatedCourseText(rawAnswer, request.courseId)
          : updatedUzbekSpelling(rawAnswer)
        : rawAnswer;
      const rawTutorName = data.tutorName || 'Yölçi AI';
      return {
        tutorName: isUz ? updatedUzbekSpelling(rawTutorName) : rawTutorName,
        answer,
        isAiGenerated: Boolean(data.isAiGenerated),
        isDeterministicFallback: Boolean(data.isDeterministicFallback),
      };
    } catch (err) {
      if (err instanceof GeminiAIServiceError) throw err;
      throw new GeminiAIServiceError(describeEdgeError(extractStatus(err)));
    }
  }
}
