// Pure view-model helpers for the Users page (no React, unit-tested).
import { formatDateTime, displayName, safeCsvCell } from '../../format';
import { ROLE_LABELS } from '../../i18n';
import type {
  AccountStatus, ActivityFilter, AdminPermission, AdminUserDetail, AdminUserRow, AppRole, CourseRef,
  UserListQuery, UserSort,
} from '../../types';

export const USERS_PAGE_SIZE = 25;

export const ROLE_ORDER: AppRole[] = ['student', 'teacher', 'moderator', 'admin', 'super_admin'];

export const STATUS_LABELS: Record<AccountStatus, string> = {
  active: 'Faol',
  suspended: 'Bloklangan',
};

export const ACTIVITY_LABELS: Record<ActivityFilter, string> = {
  active_today: 'Bugun faol',
  active_7d: '7 kunda faol',
  inactive_30d: '30 kundan beri nofaol',
  never: 'Hali boşlamagan',
};

export const SORT_LABELS: Record<UserSort, string> = {
  created_at: 'Röyxatdan ötgan sana',
  last_active: 'Oxirgi faollik',
  name: 'Ism familiya',
  username: 'Username',
  progress: 'Progress',
};

export interface UsersFilters {
  search: string;
  role: AppRole | '';
  status: AccountStatus | '';
  course: string;
  activity: ActivityFilter | '';
  joinedFrom: string;
  joinedTo: string;
}

export interface UsersSortState { key: UserSort; desc: boolean }

export const EMPTY_FILTERS: UsersFilters = {
  search: '', role: '', status: '', course: '', activity: '', joinedFrom: '', joinedTo: '',
};

export const DEFAULT_SORT: UsersSortState = { key: 'created_at', desc: true };

const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Normalises the search box: `@ Aziz ` → `@aziz` (username-only search on the
 * server), a lone `@` means no search.
 */
export function normalizeUserSearch(raw: string): string {
  const text = raw.trim();
  if (!text.startsWith('@')) return text;
  const handle = text.slice(1).trim().toLowerCase();
  return handle ? `@${handle}` : '';
}

/** Filters + sort + page → `adminPlatformService.listUsers` query. */
export function buildUserListQuery(filters: UsersFilters, sort: UsersSortState, page: number, pageSize = USERS_PAGE_SIZE): UserListQuery {
  let from = ISO_DAY.test(filters.joinedFrom) ? filters.joinedFrom : '';
  let to = ISO_DAY.test(filters.joinedTo) ? filters.joinedTo : '';
  if (from && to && from > to) [from, to] = [to, from];
  const query: UserListQuery = {
    sort: sort.key,
    desc: sort.desc,
    limit: pageSize,
    offset: Math.max(0, Math.floor(page)) * pageSize,
  };
  const search = normalizeUserSearch(filters.search);
  if (search) query.search = search;
  if (filters.role) query.role = filters.role;
  if (filters.status) query.status = filters.status;
  if (filters.course) query.course = filters.course;
  if (filters.activity) query.activity = filters.activity;
  if (from) query.joinedFrom = from;
  if (to) query.joinedTo = to;
  return query;
}

/** Clicking the active column flips direction; a new column starts with a sensible default. */
export function toggleSort(current: UsersSortState, key: UserSort): UsersSortState {
  if (current.key === key) return { key, desc: !current.desc };
  return { key, desc: !(key === 'name' || key === 'username') };
}

export function activeFilterCount(filters: UsersFilters): number {
  return (Object.keys(filters) as (keyof UsersFilters)[]).filter((k) => filters[k] !== '').length;
}

export function courseChips(courses: CourseRef[] | null | undefined, max = 2): { visible: CourseRef[]; extra: number } {
  const list = courses ?? [];
  return { visible: list.slice(0, max), extra: Math.max(0, list.length - max) };
}

export function clampPercent(value: number | null | undefined): number {
  if (value === null || value === undefined || !Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, Math.round(value)));
}

/** Correct / answered as a whole percent; `null` when nothing was answered. */
export function answerAccuracy(totals: Pick<AdminUserDetail['totals'], 'questions_answered' | 'correct_answers'>): number | null {
  if (!totals.questions_answered) return null;
  return clampPercent((totals.correct_answers / totals.questions_answered) * 100);
}

export function courseCompletion(completed: number, published: number): number {
  if (!published) return 0;
  return clampPercent((completed / published) * 100);
}

export const CSV_HEADER = [
  'Ism familiya', 'Username', 'Email', 'Rol', 'Holat', 'Röyxatdan ötgan', 'Oxirgi faollik',
  'Fanlar', 'Yakunlangan darslar', 'Örtaça progress (%)', 'Faol vaqt 30 kun (daq)',
];

/** Current result page → CSV rows, guarded against formula injection. */
export function usersCsvRows(rows: AdminUserRow[]): string[][] {
  return [
    CSV_HEADER,
    ...rows.map((r) => [
      displayName(r), `@${r.username}`, r.email ?? '', ROLE_LABELS[r.role] ?? r.role, STATUS_LABELS[r.account_status] ?? r.account_status,
      formatDateTime(r.created_at), r.last_active_at ? formatDateTime(r.last_active_at) : '',
      (r.courses ?? []).map((c) => c.title).join('; '), String(r.lessons_completed ?? 0),
      String(clampPercent(r.avg_progress)), String(Math.round((r.active_seconds_30d ?? 0) / 60)),
    ].map(safeCsvCell)),
  ];
}

// ---------------------------------------------------------------------------
// Action gating (UI mirror; the RPCs re-check everything)
// ---------------------------------------------------------------------------

type Can = (p: AdminPermission) => boolean;
const ADMIN_ROLES: AppRole[] = ['admin', 'super_admin'];

/** Roles the caller may pick in the role select. */
export function assignableRoles(can: Can): AppRole[] {
  if (!can('roles.assign')) return [];
  return can('roles.assign_admin') ? ROLE_ORDER : ROLE_ORDER.filter((r) => !ADMIN_ROLES.includes(r));
}

export type ActionBlock = 'no_permission' | 'self' | 'admin_target' | null;

export function roleChangeBlock(can: Can, selfId: string, target: { id: string; role: AppRole }): ActionBlock {
  if (!can('roles.assign')) return 'no_permission';
  if (target.id === selfId) return 'self';
  if (ADMIN_ROLES.includes(target.role) && !can('roles.assign_admin')) return 'admin_target';
  return null;
}

export function statusChangeBlock(can: Can, selfId: string, target: { id: string; role: AppRole }): ActionBlock {
  if (!can('users.manage')) return 'no_permission';
  if (target.id === selfId) return 'self';
  if (ADMIN_ROLES.includes(target.role) && !can('roles.assign_admin')) return 'admin_target';
  return null;
}

export const BLOCK_REASON: Record<Exclude<ActionBlock, null>, string> = {
  no_permission: 'Bu amal uçun ruxsatingiz yöq.',
  self: 'Öz hisobingizga bu amalni qöllab bölmaydi.',
  admin_target: 'Administrator hisoblarini faqat Super Admin boşqaradi.',
};

export const REASON_MAX = 300;

/** Applies a successful drawer action to the cached list row without refetching the page. */
export function patchUserRow(rows: AdminUserRow[], id: string, patch: Partial<Pick<AdminUserRow, 'role' | 'account_status' | 'username'>>): AdminUserRow[] {
  return rows.map((r) => (r.id === id ? { ...r, ...patch } : r));
}
