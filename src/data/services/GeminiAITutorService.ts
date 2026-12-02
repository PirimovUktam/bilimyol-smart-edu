import {
  AITutorTelemetry,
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
import type { DemoAITutorService } from './DemoAITutorService';
import { isDemoRuntimeActive } from '@/core/runtime/demoRuntime';
import { LocalizedError } from '@/core/locales/LocalizedError';
import type { MessageKey } from '@/core/locales/messages';
import * as supabaseConfig from '../../core/config/supabase';
import { isSupabaseConfigured } from '../../core/config/supabase';

export const DEFAULT_TUTOR_TIMEOUT_MS = 25000;

export interface AITutorRequestOptions {
  signal?: AbortSignal;
  timeoutMs?: number;
}

export interface GeminiServiceErrorMeta {
  status?: number | null;
  retryAfterSeconds?: number;
  resetAt?: string;
  quotaType?: string;
  isTimeout?: boolean;
  isAborted?: boolean;
  serverMessage?: string;
  language?: 'uz' | 'ru';
}

const UZ_TUTOR_ERROR_TEXT: Partial<Record<MessageKey, string>> = {
  'tutor.unauthorized': 'Sessiya tugagan. Yo‘lchi AI uchun qayta kiring.',
  'tutor.forbidden': 'Bu amal uchun ruxsat yo‘q. Xato tahlili uchun avval javob topshiring.',
  'tutor.rateLimit': 'So‘rovlar chegarasiga yetdingiz. Biroz kutib, qayta urinib ko‘ring.',
  'tutor.unavailable': 'Yo‘lchi AI vaqtincha ishlamayapti. Qayta urinib ko‘ring.',
  'tutor.invalidRequest': 'Yo‘lchi AI so‘rovni qabul qilmadi. Savolni tekshirib, qayta yuboring.',
  'tutor.networkError': 'Yo‘lchi AI bilan ulanish uzildi. Internet aloqasini tekshiring.',
  'tutor.noResponse': 'Javob olinmadi. Qayta urinib ko‘ring.',
};

const RU_TUTOR_ERROR_TEXT: Partial<Record<MessageKey, string>> = {
  'tutor.unauthorized': 'Сеанс завершён. Войдите снова, чтобы использовать Yo‘lchi AI.',
  'tutor.forbidden': 'Действие недоступно. Чтобы разобрать ошибку, сначала отправьте ответ.',
  'tutor.rateLimit': 'Лимит запросов достигнут. Подождите и повторите попытку.',
  'tutor.unavailable': 'Yo‘lchi AI временно недоступен. Повторите попытку.',
  'tutor.invalidRequest': 'Yo‘lchi AI не принял запрос. Проверьте вопрос и отправьте снова.',
  'tutor.networkError': 'Связь с Yo‘lchi AI прервана. Проверьте подключение к интернету.',
  'tutor.noResponse': 'Ответ не получен. Повторите попытку.',
};

function formatTutorErrorMessage(
  messageKey: MessageKey,
  meta?: GeminiServiceErrorMeta,
): string | undefined {
  const lang = meta?.language;
  if (messageKey === 'tutor.rateLimit' && typeof meta?.retryAfterSeconds === 'number' && meta.retryAfterSeconds > 0) {
    return lang === 'ru'
      ? `Лимит запросов достигнут. Повторите попытку через ${meta.retryAfterSeconds} сек.`
      : `So‘rovlar chegarasiga yetdingiz. ${meta.retryAfterSeconds} soniyadan keyin qayta urinib ko‘ring.`;
  }
  if (lang === 'ru') {
    return RU_TUTOR_ERROR_TEXT[messageKey];
  }
  if (lang === 'uz') {
    return UZ_TUTOR_ERROR_TEXT[messageKey];
  }
  return undefined;
}

/**
 * Thrown when the AI edge function is reachable but refuses the request
 * (auth / rate-limit / server errors). The UI translates safe message keys.
 */
export class GeminiAIServiceError extends LocalizedError {
  readonly status?: number | null;
  readonly retryAfterSeconds?: number;
  readonly resetAt?: string;
  readonly quotaType?: string;
  readonly isTimeout?: boolean;
  readonly isAborted?: boolean;
  readonly serverMessage?: string;

  constructor(messageKey: MessageKey, code?: string, meta?: GeminiServiceErrorMeta) {
    super(messageKey, code);
    this.status = meta?.status;
    this.retryAfterSeconds = meta?.retryAfterSeconds;
    this.resetAt = meta?.resetAt;
    this.quotaType = meta?.quotaType;
    this.isTimeout = meta?.isTimeout;
    this.isAborted = meta?.isAborted;
    this.serverMessage = meta?.serverMessage;
    const explicitMessage = formatTutorErrorMessage(messageKey, meta);
    if (explicitMessage) {
      this.message = explicitMessage;
    }
    if (meta?.isAborted || meta?.isTimeout) {
      this.name = 'AbortError';
    }
  }
}

const extractStatus = (err: unknown): number | null => {
  if (!err || typeof err !== 'object') return null;
  const e = err as { context?: { status?: unknown } | Response; status?: unknown };
  const fromContext =
    e.context && typeof e.context === 'object' ? (e.context as { status?: unknown }).status : undefined;
  const raw = fromContext ?? e.status;
  return typeof raw === 'number' ? raw : null;
};

const parsePositiveInt = (value: unknown): number | undefined => {
  if (typeof value === 'number' && Number.isFinite(value) && value > 0) {
    return Math.ceil(value);
  }
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value.trim());
    if (Number.isFinite(parsed) && parsed > 0) {
      return Math.ceil(parsed);
    }
  }
  return undefined;
};

const extractEdgeErrorMeta = async (
  err: unknown,
  data: unknown,
): Promise<{
  status: number | null;
  retryAfterSeconds?: number;
  resetAt?: string;
  quotaType?: string;
  serverMessage?: string;
}> => {
  let status = extractStatus(err);
  let retryAfterSeconds: number | undefined;
  let resetAt: string | undefined;
  let quotaType: string | undefined;
  let serverMessage: string | undefined;

  const inspectRecord = (rec: unknown) => {
    if (!rec || typeof rec !== 'object') return;
    const obj = rec as Record<string, unknown>;
    if (status === null && typeof obj.status === 'number') {
      status = obj.status;
    }
    retryAfterSeconds ??= parsePositiveInt(obj.retryAfterSeconds ?? obj.retry_after_seconds);
    if (!resetAt && typeof obj.resetAt === 'string' && obj.resetAt) {
      resetAt = obj.resetAt;
    }
    if (!quotaType && typeof obj.quotaType === 'string' && obj.quotaType) {
      quotaType = obj.quotaType;
    }
    if (!serverMessage && typeof obj.error === 'string' && obj.error) {
      serverMessage = obj.error;
    }
  };

  inspectRecord(data);

  if (err && typeof err === 'object') {
    const e = err as { context?: unknown };
    inspectRecord(e.context);
    if (e.context && typeof e.context === 'object') {
      const ctx = e.context as { headers?: { get?: (name: string) => string | null }; clone?: () => Response };
      if (ctx.headers && typeof ctx.headers.get === 'function') {
        retryAfterSeconds ??= parsePositiveInt(ctx.headers.get('Retry-After'));
      }
      if (typeof ctx.clone === 'function') {
        try {
          const parsedBody = await ctx.clone().json();
          inspectRecord(parsedBody);
        } catch {
          // Ignore non-JSON or already-consumed error bodies.
        }
      }
    }
  }

  return { status, retryAfterSeconds, resetAt, quotaType, serverMessage };
};

const describeEdgeError = (status: number | null): MessageKey => {
  if (status === null) return 'tutor.networkError';
  if (status === 401) return 'tutor.unauthorized';
  if (status === 403) return 'tutor.forbidden';
  if (status === 429) return 'tutor.rateLimit';
  if (status >= 500) return 'tutor.unavailable';
  return 'tutor.invalidRequest';
};

const extractTelemetry = (data: Record<string, unknown>): AITutorTelemetry & {
  isFallback: boolean;
  isDeterministicFallback: boolean;
} => {
  const isDetFallback = Boolean(data.isDeterministicFallback);
  const isFallback = Boolean(data.isFallback ?? isDetFallback);
  const provider =
    typeof data.provider === 'string' && data.provider.trim()
      ? data.provider.trim()
      : isDetFallback
        ? 'deterministic-fallback'
        : 'unknown';
  const model =
    typeof data.model === 'string' && data.model.trim()
      ? data.model.trim()
      : isDetFallback
        ? 'deterministic-fallback'
        : 'unknown';
  return {
    provider,
    model,
    isFallback,
    isDeterministicFallback: Boolean(data.isDeterministicFallback),
    status: typeof data.status === 'number' ? data.status : 200,
    ...(typeof data.latencyMs === 'number' ? { latencyMs: data.latencyMs } : {}),
    ...(typeof data.errorCategory === 'string' ? { errorCategory: data.errorCategory } : {}),
  };
};

export class GeminiAITutorService implements IAITutorService {
  private fallbackServicePromise?: Promise<DemoAITutorService>;

  private getFallbackService(): Promise<DemoAITutorService> {
    this.fallbackServicePromise ??= import('./DemoAITutorService')
      .then((m) => new m.DemoAITutorService())
      .catch((err) => {
        this.fallbackServicePromise = undefined;
        throw err;
      });
    return this.fallbackServicePromise;
  }

  private async invokeEdgeTutor(
    body: Record<string, unknown>,
    language: 'uz' | 'ru',
    options?: AITutorRequestOptions,
  ): Promise<Record<string, unknown>> {
    const externalSignal = options?.signal;
    if (externalSignal?.aborted) {
      throw new GeminiAIServiceError('tutor.unavailable', 'aborted', {
        isAborted: true,
        isTimeout: false,
        language,
      });
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      throw new GeminiAIServiceError('tutor.networkError', 'offline', { language });
    }

    const effectiveTimeoutMs =
      typeof options?.timeoutMs === 'number' && options.timeoutMs > 0
        ? options.timeoutMs
        : DEFAULT_TUTOR_TIMEOUT_MS;

    const internalController = new AbortController();
    let detachSignalListener: (() => void) | undefined;
    let timedOut = false;
    let abortedExternally = false;

    if (externalSignal) {
      const onAbort = () => {
        abortedExternally = true;
        internalController.abort();
      };
      externalSignal.addEventListener('abort', onAbort, { once: true });
      detachSignalListener = () => externalSignal.removeEventListener('abort', onAbort);
    }

    const timeoutId = setTimeout(() => {
      timedOut = true;
      internalController.abort();
    }, effectiveTimeoutMs);

    try {
      const supabase = supabaseConfig.supabase ?? (await supabaseConfig.getSupabaseClient());
      const invokePromise = supabase.functions.invoke('yolchi-tutor', {
        body,
        headers: { 'X-Tutor-Language': language },
        signal: internalController.signal,
        timeout: effectiveTimeoutMs,
      });
      void invokePromise.catch(() => undefined);

      const { data, error } = await Promise.race([
        invokePromise,
        new Promise<never>((_, reject) => {
          const rejectAbort = () => {
            reject(
              new GeminiAIServiceError('tutor.unavailable', timedOut ? 'timeout' : 'aborted', {
                isAborted: true,
                isTimeout: timedOut,
                language,
              }),
            );
          };
          if (internalController.signal.aborted) {
            rejectAbort();
            return;
          }
          internalController.signal.addEventListener('abort', rejectAbort, { once: true });
        }),
      ]);

      if (error) {
        const meta = await extractEdgeErrorMeta(error, data);
        throw new GeminiAIServiceError(
          describeEdgeError(meta.status),
          meta.status !== null ? String(meta.status) : undefined,
          { ...meta, language },
        );
      }

      if (!data || typeof data !== 'object') {
        throw new GeminiAIServiceError('tutor.noResponse', 'no_response', { language });
      }

      return data as Record<string, unknown>;
    } catch (err) {
      if (err instanceof GeminiAIServiceError) throw err;
      if (
        timedOut ||
        abortedExternally ||
        internalController.signal.aborted ||
        (err instanceof Error && err.name === 'AbortError')
      ) {
        throw new GeminiAIServiceError('tutor.unavailable', timedOut ? 'timeout' : 'aborted', {
          isAborted: true,
          isTimeout: timedOut,
          language,
        });
      }
      const meta = await extractEdgeErrorMeta(err, null);
      throw new GeminiAIServiceError(
        describeEdgeError(meta.status),
        meta.status !== null ? String(meta.status) : undefined,
        { ...meta, language },
      );
    } finally {
      if (timeoutId !== undefined) clearTimeout(timeoutId);
      detachSignalListener?.();
    }
  }

  async explainMistake(
    request: AIExplanationRequest,
    options?: AITutorRequestOptions,
  ): Promise<AIExplanationResponse> {
    const lang: 'uz' | 'ru' = request.language === 'ru' ? 'ru' : 'uz';
    if (options?.signal?.aborted) {
      throw new GeminiAIServiceError('tutor.unavailable', 'aborted', {
        isAborted: true,
        isTimeout: false,
        language: lang,
      });
    }

    const questionId = request.questionId?.trim() || undefined;
    if (isDemoRuntimeActive() || !isSupabaseConfigured) {
      const fb = await (await this.getFallbackService()).explainMistake({
        ...request,
        questionId: questionId ?? '',
      });
      return { ...fb, isFallback: true };
    }

    const data = await this.invokeEdgeTutor(
      {
        action: 'diagnose_mistake',
        ...request,
        questionId,
      },
      lang,
      options,
    );

    const isRu = lang === 'ru';
    const telemetry = extractTelemetry(data);
    return {
      tutorName: typeof data.tutorName === 'string' && data.tutorName ? data.tutorName : 'Yo‘lchi AI',
      title:
        typeof data.title === 'string' && data.title
          ? data.title
          : isRu
            ? 'Разбор ошибки'
            : 'Xatoni tahlil qilish',
      explanation:
        typeof data.explanation === 'string' && data.explanation
          ? data.explanation
          : isRu
            ? `Вы выбрали вариант «${request.selectedOption}».`
            : `Siz ${request.selectedOption} ni tanladingiz.`,
      remediationStep:
        typeof data.remediationStep === 'string' && data.remediationStep
          ? data.remediationStep
          : isRu
            ? 'Рекомендуется повторить тему шаг за шагом.'
            : 'Mavzuni qadamma-qadam takrorlash tavsiya etiladi.',
      suggestedAction:
        typeof data.suggestedAction === 'string' && data.suggestedAction
          ? data.suggestedAction
          : isRu
            ? 'Давайте закрепим эту тему коротким упражнением.'
            : 'Keling, ushbu mavzuni qisqa mashq bilan mustahkamlaymiz.',
      motivation: typeof data.motivation === 'string' ? data.motivation : undefined,
      reinforcementNeeded: typeof data.reinforcementNeeded === 'boolean' ? data.reinforcementNeeded : true,
      ...telemetry,
    };
  }

  async generateQuestion(
    request: GenerateQuestionRequest,
    options?: AITutorRequestOptions,
  ): Promise<GeneratedQuestionResponse> {
    const lang: 'uz' | 'ru' = request.language === 'ru' ? 'ru' : 'uz';
    if (options?.signal?.aborted) {
      throw new GeminiAIServiceError('tutor.unavailable', 'aborted', {
        isAborted: true,
        isTimeout: false,
        language: lang,
      });
    }

    if (isDemoRuntimeActive() || !isSupabaseConfigured) {
      return (await this.getFallbackService()).generateQuestion(request);
    }

    const data = await this.invokeEdgeTutor(
      {
        action: 'generate_question',
        ...request,
      },
      lang,
      options,
    );

    if (typeof data.text !== 'string' || !data.text) {
      throw new GeminiAIServiceError('tutor.noResponse', 'no_response', { language: lang });
    }

    const telemetry = extractTelemetry(data);
    return {
      id: String(data.id),
      practiceItemId: typeof data.practiceItemId === 'string' ? data.practiceItemId : String(data.id),
      courseId: request.courseId,
      skillId: request.skillId,
      text: data.text,
      formulaLatex: typeof data.formulaLatex === 'string' || data.formulaLatex === null ? data.formulaLatex : undefined,
      options: Array.isArray(data.options) ? (data.options as string[]) : [],
      difficulty: request.difficulty,
      isAiGenerated: Boolean(data.isAiGenerated),
      isFormativeOnly: data.isFormativeOnly !== false,
      ...telemetry,
    };
  }

  async generateReinforcement(
    request: GenerateReinforcementRequest,
    options?: AITutorRequestOptions,
  ): Promise<GeneratedQuestionResponse> {
    const lang: 'uz' | 'ru' = request.language === 'ru' ? 'ru' : 'uz';
    if (options?.signal?.aborted) {
      throw new GeminiAIServiceError('tutor.unavailable', 'aborted', {
        isAborted: true,
        isTimeout: false,
        language: lang,
      });
    }

    if (isDemoRuntimeActive() || !isSupabaseConfigured) {
      return (await this.getFallbackService()).generateReinforcement(request);
    }

    const data = await this.invokeEdgeTutor(
      {
        action: 'generate_reinforcement',
        ...request,
      },
      lang,
      options,
    );

    if (typeof data.text !== 'string' || !data.text) {
      throw new GeminiAIServiceError('tutor.noResponse', 'no_response', { language: lang });
    }

    const telemetry = extractTelemetry(data);
    return {
      id: String(data.id),
      practiceItemId: typeof data.practiceItemId === 'string' ? data.practiceItemId : String(data.id),
      courseId: request.courseId,
      skillId: request.skillId,
      text: data.text,
      formulaLatex: typeof data.formulaLatex === 'string' || data.formulaLatex === null ? data.formulaLatex : undefined,
      options: Array.isArray(data.options) ? (data.options as string[]) : [],
      difficulty: 'easy',
      isAiGenerated: Boolean(data.isAiGenerated),
      isFormativeOnly: data.isFormativeOnly !== false,
      ...telemetry,
    };
  }

  async generateLesson(
    request: GenerateLessonRequest,
    options?: AITutorRequestOptions,
  ): Promise<GeneratedLessonResponse> {
    const lang: 'uz' | 'ru' = request.language === 'ru' ? 'ru' : 'uz';
    if (options?.signal?.aborted) {
      throw new GeminiAIServiceError('tutor.unavailable', 'aborted', {
        isAborted: true,
        isTimeout: false,
        language: lang,
      });
    }

    if (isDemoRuntimeActive() || !isSupabaseConfigured) {
      return (await this.getFallbackService()).generateLesson(request);
    }

    const data = await this.invokeEdgeTutor(
      {
        action: 'generate_lesson',
        ...request,
      },
      lang,
      options,
    );

    if (typeof data.title !== 'string' || !data.title || !Array.isArray(data.steps)) {
      throw new GeminiAIServiceError('tutor.noResponse', 'no_response', { language: lang });
    }

    // Edge returns a deterministic fallback (isDeterministicFallback: true,
    // isAiGenerated: false) when GEMINI_API_KEY is missing or Gemini output
    // fails validation — never mislabel it as a real AI result.
    const telemetry = extractTelemetry(data);
    return {
      lessonId: String(data.lessonId),
      courseId: String(data.courseId),
      skillId: String(data.skillId),
      topic: String(data.topic ?? ''),
      level: String(data.level ?? ''),
      difficulty: String(data.difficulty ?? 'medium'),
      title: data.title,
      summary: String(data.summary ?? ''),
      objective: String(data.objective ?? ''),
      estimatedMinutes: typeof data.estimatedMinutes === 'number' && data.estimatedMinutes > 0 ? data.estimatedMinutes : 15,
      steps: data.steps as GeneratedLessonResponse['steps'],
      questions: Array.isArray(data.questions)
        ? (data.questions as GeneratedQuestionResponse[]).map((q) => ({
            ...q,
            practiceItemId: q.practiceItemId ?? q.id,
            isFormativeOnly: q.isFormativeOnly !== false,
          }))
        : [],
      isAiGenerated: Boolean(data.isAiGenerated),
      isFormativeOnly: data.isFormativeOnly !== false,
      ...telemetry,
    };
  }

  async askTutor(
    request: AskTutorRequest,
    options?: AITutorRequestOptions,
  ): Promise<AskTutorResponse> {
    const { signal: reqSignal, timeoutMs: reqTimeoutMs, ...payload } = request;
    const effectiveSignal = options?.signal ?? reqSignal;
    const effectiveTimeoutMs = options?.timeoutMs ?? reqTimeoutMs ?? DEFAULT_TUTOR_TIMEOUT_MS;
    const lang: 'uz' | 'ru' = payload.language === 'ru' ? 'ru' : 'uz';
    const message = payload.message.trim();
    const questionId = payload.questionId?.trim() || undefined;

    if (effectiveSignal?.aborted) {
      throw new GeminiAIServiceError('tutor.unavailable', 'aborted', {
        isAborted: true,
        isTimeout: false,
        language: lang,
      });
    }

    if (!message) {
      return {
        tutorName: 'Yo‘lchi AI',
        answer: lang === 'ru' ? 'Пожалуйста, напишите ваш вопрос.' : 'Iltimos, savolingizni yozing.',
        isAiGenerated: false,
        isFallback: true,
        isDeterministicFallback: true,
        provider: 'deterministic-fallback',
        model: 'deterministic-fallback',
        status: 200,
        latencyMs: 0,
        errorCategory: 'bad_request',
      };
    }

    if (typeof navigator !== 'undefined' && navigator.onLine === false) {
      throw new GeminiAIServiceError('tutor.networkError', 'offline', { language: lang });
    }

    if (isDemoRuntimeActive() || !isSupabaseConfigured) {
      return (await this.getFallbackService()).askTutor({ ...payload, questionId });
    }

    const data = await this.invokeEdgeTutor(
      {
        action: 'askTutor',
        ...payload,
        questionId,
        message,
      },
      lang,
      { signal: effectiveSignal, timeoutMs: effectiveTimeoutMs },
    );

    if (typeof data.answer !== 'string' || !data.answer.trim()) {
      throw new GeminiAIServiceError('tutor.noResponse', 'no_response', { language: lang });
    }

    const telemetry = extractTelemetry(data);
    return {
      tutorName: typeof data.tutorName === 'string' && data.tutorName ? data.tutorName : 'Yo‘lchi AI',
      answer: data.answer,
      isAiGenerated: Boolean(data.isAiGenerated),
      ...telemetry,
    };
  }
}
