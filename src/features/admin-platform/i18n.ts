// Uzbek (updated Latin alphabet) copy for the admin platform.
import type { ActivityEventType, AppRole, AudienceType, BroadcastKind, NotificationKind, OrganizationKind } from './types';

export const ROLE_LABELS: Record<AppRole, string> = {
  super_admin: 'Super Admin',
  admin: 'Admin',
  moderator: 'Moderator',
  teacher: 'Ustoz',
  student: 'Öquvçi',
};

export const ROLE_DESCRIPTIONS: Record<AppRole, string> = {
  super_admin: 'Barça huquqlar, administratorlarni tayinlaş va oxirgi qaror.',
  admin: 'Platformani boşqariş: foydalanuvçilar, B2B, kontent, bildirişnomalar.',
  moderator: 'Faqat köriş: statistika, foydalanuvçilar va guruhlar (emailsiz).',
  teacher: 'Faqat öziga biriktirilgan guruhlar va ularning natijalari.',
  student: 'Platformada öqiydi; admin paneliga kirmaydi.',
};

export const ORG_KIND_LABELS: Record<OrganizationKind, string> = {
  school: 'Maktab',
  learning_center: 'Öquv markazi',
  university: 'OTM',
  company: 'Kompaniya',
  other: 'Boşqa',
};

export const BROADCAST_KIND_LABELS: Record<BroadcastKind, string> = {
  news: 'Yangilik',
  announcement: 'Muhim e’lon',
  course_update: 'Dars va kurs yangilanişi',
  system: 'Tizim xabari',
  warning: 'Ogohlantiriş',
};

export const NOTIFICATION_KIND_LABELS: Record<NotificationKind, string> = {
  ...BROADCAST_KIND_LABELS,
  support_reply: 'Yordam javobi',
};

export const AUDIENCE_LABELS: Record<AudienceType, string> = {
  all: 'Barça foydalanuvçilar',
  students: 'Faqat öquvçilar',
  teachers: 'Faqat ustozlar',
  organization: 'Muayyan taşkilot',
  group: 'Muayyan guruh yoki sinf',
};

export const EVENT_LABELS: Record<ActivityEventType, string> = {
  signup: 'Röyxatdan ötdi',
  lesson_started: 'Darsni boşladi',
  lesson_completed: 'Darsni yakunladi',
  group_created: 'Guruh yaratildi',
  assignment_created: 'Topşiriq berildi',
  broadcast_sent: 'Xabar yuborildi',
};

const ERROR_MESSAGES: Record<string, string> = {
  forbidden: 'Bu amal uçun sizda ruxsat yöq.',
  not_found: 'Ma’lumot topilmadi yoki öçirilgan.',
  self_change: 'Öz hisobingizga bu amalni qöllab bölmaydi.',
  super_admin_only: 'Bu amalni faqat Super Admin bajara oladi.',
  last_super_admin: 'Oxirgi Super Admin rolini olib bölmaydi.',
  invalid_role: 'Notöğri rol tanlandi.',
  username_taken: 'Bu username band. Boşqasini tanlang.',
  username_reserved: 'Bu username tizim uçun band qilingan.',
  username_invalid: 'Username 3–24 ta kiçik lotin harfi, raqam yoki _ belgisidan iborat bölişi kerak.',
  duplicate_name: 'Bu nomdagi taşkilot allaqaçon mavjud.',
  rate_limited: 'Juda köp xabar yuborildi. Bir soatdan keyin qayta urinib köring.',
  empty_audience: 'Tanlangan auditoriyada faol foydalanuvçi yöq.',
  group_archived: 'Arxivlangan guruhga öquvçi qöşib bölmaydi.',
  unavailable: 'Server ulanmagan. Real ma’lumotlarni köriş uçun Supabase ulanişi kerak.',
  not_deployed: 'Server funksiyasi hali işga tuşirilmagan (migratsiya qöllanmagan).',
  unknown: 'Kutilmagan xatolik yuz berdi. Qayta urinib köring.',
};

const FIELD_LABELS: Record<string, string> = {
  name: 'nom', title: 'sarlavha', body: 'xabar matni', kind: 'tur', status: 'holat', grade: 'sinf',
  description: 'tavsif', course_id: 'kurs', lesson_id: 'dars', organization_id: 'taşkilot',
  contact_email: 'email', audience: 'auditoriya', teacher: 'ustoz', user_ids: 'öquvçilar röyxati',
  range: 'sana oraliği', range_too_long: 'sana oraliği (2 yildan oşmasin)', reason: 'sabab',
  app_context: 'texnik kontekst', app_context_too_large: 'texnik kontekst (4 KB dan oşmasin)',
};

export function adminErrorMessage(error: unknown): string {
  const code = typeof error === 'object' && error && 'code' in error ? String((error as { code: unknown }).code) : 'unknown';
  if (code.startsWith('invalid_input')) {
    const field = code.split(':')[1] ?? '';
    return `Maydon notöğri töldirilgan: ${FIELD_LABELS[field] ?? field}.`;
  }
  return ERROR_MESSAGES[code] ?? ERROR_MESSAGES.unknown;
}
