import { supabase, isSupabaseConfigured } from '@/core/config/supabase';
import { isDemoRuntimeActive } from '@/core/runtime/demoRuntime';

export type SupportCategory =
  | 'technical'
  | 'lesson_content'
  | 'account_access'
  | 'billing'
  | 'suggestion'
  | 'other';

export type SupportPriority = 'low' | 'normal' | 'high' | 'urgent';

export type SupportStatus = 'open' | 'in_progress' | 'answered' | 'resolved' | 'closed';

export type SupportPlatform = 'web' | 'android' | 'ios' | 'desktop' | 'other';

export interface SupportTicketUserRef {
  id: string;
  name: string;
  username: string | null;
  email: string | null;
  role: string | null;
  avatar_url: string | null;
}

export interface SupportTicketSummary {
  id: string;
  ticket_code: string;
  category: SupportCategory;
  priority: SupportPriority;
  status: SupportStatus;
  subject: string;
  course_id: string | null;
  lesson_id: string | null;
  platform: SupportPlatform;
  user_has_unread: boolean;
  admin_has_unread?: boolean;
  last_message_at: string;
  created_at: string;
  resolved_at: string | null;
  message_count: number;
  last_message_preview: string | null;
  last_sender_role: 'user' | 'staff' | null;
  user?: SupportTicketUserRef;
}

export interface SupportTicketMessage {
  id: number;
  ticket_id: string;
  sender_id: string;
  sender_role: 'user' | 'staff';
  sender_name: string;
  body: string;
  created_at: string;
}

export interface SupportTicketThread {
  ticket: SupportTicketSummary & {
    app_context?: Record<string, unknown>;
  };
  messages: SupportTicketMessage[];
}

export interface MySupportTicketsResponse {
  total: number;
  unread: number;
  rows: SupportTicketSummary[];
}

export interface CreateSupportTicketInput {
  category: SupportCategory;
  priority: SupportPriority;
  subject: string;
  body: string;
  courseId?: string | null;
  lessonId?: string | null;
  platform?: SupportPlatform;
  appContext?: Record<string, unknown>;
}

export interface CreateSupportTicketResult {
  success: boolean;
  id: string;
  ticket_code: string;
  status: SupportStatus;
  category: SupportCategory;
  priority: SupportPriority;
  subject: string;
  created_at: string;
}

export interface SupportDraftValidation {
  subject?: string;
  body?: string;
}

export const SUPPORT_CATEGORIES: readonly SupportCategory[] = [
  'technical',
  'lesson_content',
  'account_access',
  'billing',
  'suggestion',
  'other',
] as const;

export const SUPPORT_PRIORITIES: readonly SupportPriority[] = [
  'low',
  'normal',
  'high',
  'urgent',
] as const;

export const SUPPORT_STATUSES: readonly SupportStatus[] = [
  'open',
  'in_progress',
  'answered',
  'resolved',
  'closed',
] as const;

export const SUPPORT_SUBJECT_MIN = 3;
export const SUPPORT_SUBJECT_MAX = 160;
export const SUPPORT_BODY_MIN = 5;
export const SUPPORT_BODY_MAX = 4000;
export const SUPPORT_REPLY_MIN = 2;

export const SUPPORT_CATEGORY_META: Record<
  SupportCategory,
  { uz: string; ru: string; hintUz: string; hintRu: string }
> = {
  technical: {
    uz: 'Texnik muammo',
    ru: 'Техническая проблема',
    hintUz: 'Yuklaniş, audio, mikrofon yoki laboratoriya xatosi',
    hintRu: 'Ошибка загрузки, аудио, микрофона или лаборатории',
  },
  lesson_content: {
    uz: 'Dars va testlar',
    ru: 'Уроки и тесты',
    hintUz: 'Savol, javob, tarjima yoki mavzu böyiça aniqlik',
    hintRu: 'Уточнение по вопросу, ответу, переводу или теме',
  },
  account_access: {
    uz: 'Hisob va kiriş',
    ru: 'Аккаунт и вход',
    hintUz: 'Parol, username, profil yoki qurilma sessiyalari',
    hintRu: 'Пароль, username, профиль или сессии устройств',
  },
  billing: {
    uz: 'Obuna va B2B',
    ru: 'Подписка и B2B',
    hintUz: 'Tariflar, maktab va öquv markazlari ulanişi',
    hintRu: 'Тарифы, подключение школ и учебных центров',
  },
  suggestion: {
    uz: 'Taklif va ğoya',
    ru: 'Идея и предложение',
    hintUz: 'Yangi fan, funksiya yoki qulaylik böyiça taklif',
    hintRu: 'Предложение по новому предмету или функции',
  },
  other: {
    uz: 'Boşqa savol',
    ru: 'Другой вопрос',
    hintUz: 'Umumiy savol yoki hamkorlik murojaati',
    hintRu: 'Общий вопрос или запрос о сотрудничестве',
  },
};

export const SUPPORT_STATUS_META: Record<
  SupportStatus,
  { uz: string; ru: string; badgeVariant: 'indigo' | 'amber' | 'emerald' | 'teal' | 'slate' }
> = {
  open: { uz: 'Yangi', ru: 'Новый', badgeVariant: 'indigo' },
  in_progress: { uz: 'Körib çiqilmoqda', ru: 'В работе', badgeVariant: 'amber' },
  answered: { uz: 'Javob berildi', ru: 'Есть ответ', badgeVariant: 'teal' },
  resolved: { uz: 'Hal qilindi', ru: 'Решено', badgeVariant: 'emerald' },
  closed: { uz: 'Yopildi', ru: 'Закрыто', badgeVariant: 'slate' },
};

export const SUPPORT_PRIORITY_META: Record<SupportPriority, { uz: string; ru: string }> = {
  low: { uz: 'Past', ru: 'Низкий' },
  normal: { uz: 'Oddiy', ru: 'Обычный' },
  high: { uz: 'Yuqori', ru: 'Высокий' },
  urgent: { uz: 'Şoşilinç', ru: 'Срочный' },
};

export function validateSupportTicketDraft(
  subject: string,
  body: string,
  lang: 'uz' | 'ru',
): SupportDraftValidation {
  const errors: SupportDraftValidation = {};
  const cleanSubject = subject.trim();
  const cleanBody = body.trim();
  if (cleanSubject.length < SUPPORT_SUBJECT_MIN) {
    errors.subject =
      lang === 'ru'
        ? `Тема должна содержать минимум ${SUPPORT_SUBJECT_MIN} символа.`
        : `Mavzu kamida ${SUPPORT_SUBJECT_MIN} ta belgidan iborat bölişi kerak.`;
  } else if (cleanSubject.length > SUPPORT_SUBJECT_MAX) {
    errors.subject =
      lang === 'ru'
        ? `Тема не должна превышать ${SUPPORT_SUBJECT_MAX} символов.`
        : `Mavzu ${SUPPORT_SUBJECT_MAX} ta belgidan oşmasligi kerak.`;
  }

  if (cleanBody.length < SUPPORT_BODY_MIN) {
    errors.body =
      lang === 'ru'
        ? `Опишите проблему подробнее (минимум ${SUPPORT_BODY_MIN} символов).`
        : `Muammoni batafsilroq yozing (kamida ${SUPPORT_BODY_MIN} ta belgi).`;
  } else if (cleanBody.length > SUPPORT_BODY_MAX) {
    errors.body =
      lang === 'ru'
        ? `Текст не должен превышать ${SUPPORT_BODY_MAX} символов.`
        : `Matn ${SUPPORT_BODY_MAX} ta belgidan oşmasligi kerak.`;
  }
  return errors;
}

export function supportErrorMessage(err: unknown, lang: 'uz' | 'ru'): string {
  const raw = err instanceof Error ? err.message : String(err ?? '');
  if (raw.includes('rate_limited')) {
    return lang === 'ru'
      ? 'Слишком много обращений за короткое время. Попробуйте позже.'
      : 'Qisqa vaqt içida juda köp murojaat yuborildi. Birozdan söng qayta urinib köring.';
  }
  if (raw.includes('invalid_input:ticket_closed')) {
    return lang === 'ru'
      ? 'Обращение закрыто. Создайте новое обращение.'
      : 'Bu murojaat yopilgan. Yangi murojaat yuboring.';
  }
  if (raw.includes('invalid_input:subject')) {
    return lang === 'ru'
      ? 'Проверьте длину темы (от 3 до 160 символов).'
      : 'Mavzu uzunligini tekşiring (3–160 belgi).';
  }
  if (raw.includes('invalid_input:app_context_too_large')) {
    return lang === 'ru'
      ? 'Технический контекст слишком велик (максимум 4 КБ).'
      : 'Texnik kontekst hajmi juda katta (maksimal 4 KB).';
  }
  if (raw.includes('invalid_input:course_id') || raw.includes('invalid_input:lesson_id')) {
    return lang === 'ru'
      ? 'Некорректный идентификатор курса или урока.'
      : 'Kurs yoki dars identifikatori notöğri formatda.';
  }
  if (raw.includes('invalid_input:body')) {
    return lang === 'ru'
      ? 'Проверьте текст сообщения.'
      : 'Xabar matnini töliqroq kiriting.';
  }
  if (raw.includes('forbidden')) {
    return lang === 'ru'
      ? 'Для отправки обращения войдите в активный аккаунт.'
      : 'Murojaat yuboriş uçun faol hisobingizga kiring.';
  }
  if (raw.includes('unavailable')) {
    return lang === 'ru'
      ? 'В демо-режиме отправка обращений недоступна. Войдите в аккаунт или напишите в Telegram.'
      : 'Demo rejimda murojaat yuborib bölmaydi. Hisobingizga kiring yoki Telegram orqali yozing.';
  }
  return lang === 'ru'
    ? 'Не удалось выполнить запрос. Проверьте соединение и повторите попытку.'
    : 'Sörov bajarilmadi. Internet aloqasini tekşirib qayta urinib köring.';
}

export function isSupportBackendAvailable(): boolean {
  return isSupabaseConfigured && !isDemoRuntimeActive();
}

export const supportService = {
  async createTicket(input: CreateSupportTicketInput): Promise<CreateSupportTicketResult> {
    if (!isSupportBackendAvailable()) throw new Error('unavailable');
    const { data, error } = await supabase.rpc('create_support_ticket', {
      p_category: input.category,
      p_subject: input.subject.trim(),
      p_body: input.body.trim(),
      p_priority: input.priority,
      p_course_id: input.courseId ?? null,
      p_lesson_id: input.lessonId ?? null,
      p_platform: input.platform ?? 'web',
      p_app_context: input.appContext ?? {},
    });
    if (error) throw new Error(error.message);
    return data as CreateSupportTicketResult;
  },

  async listMyTickets(limit = 25, offset = 0): Promise<MySupportTicketsResponse> {
    if (!isSupportBackendAvailable()) throw new Error('unavailable');
    const { data, error } = await supabase.rpc('list_my_support_tickets', {
      p_limit: limit,
      p_offset: offset,
    });
    if (error) throw new Error(error.message);
    return data as MySupportTicketsResponse;
  },

  async getThread(ticketId: string): Promise<SupportTicketThread> {
    if (!isSupportBackendAvailable()) throw new Error('unavailable');
    const { data, error } = await supabase.rpc('get_support_ticket_thread', {
      p_ticket_id: ticketId,
    });
    if (error) throw new Error(error.message);
    return data as SupportTicketThread;
  },

  async replyMyTicket(
    ticketId: string,
    body: string,
  ): Promise<{ success: boolean; message_id: number; status: SupportStatus; created_at: string }> {
    if (!isSupportBackendAvailable()) throw new Error('unavailable');
    const { data, error } = await supabase.rpc('reply_my_support_ticket', {
      p_ticket_id: ticketId,
      p_body: body.trim(),
    });
    if (error) throw new Error(error.message);
    return data as { success: boolean; message_id: number; status: SupportStatus; created_at: string };
  },
};
