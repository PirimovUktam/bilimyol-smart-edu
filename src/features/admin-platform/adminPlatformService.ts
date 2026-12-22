import { supabase, isSupabaseConfigured } from '@/core/config/supabase';
import { isDemoRuntimeActive } from '@/core/runtime/demoRuntime';
import type {
  ActivitySeries, AdminSessionContext, AdminUserDetail, AdminUserRow, AiUsage, AssignmentInput,
  AssignmentRow, AuditRow, AudienceType, BroadcastInput, BroadcastRow, Bucket, DashboardOverview,
  GroupDetail, GroupInput, GroupRow, MyNotification, Organization, OrganizationInput, Paged, RecordStatus,
  SubjectPopularity, TeacherPermissionInput, TeacherRow, TodayActivity, UserListQuery, UserRef, UsernameCheck,
  AppRole, AccountStatus,
} from './types';
import type {
  SupportCategory,
  SupportPriority,
  SupportStatus,
  SupportTicketSummary,
  SupportTicketThread,
} from '@/features/help/supportService';

export interface AdminSupportTicketsResponse extends Paged<SupportTicketSummary> {
  counts: {
    all: number;
    open: number;
    in_progress: number;
    answered: number;
    resolved: number;
    closed: number;
    unread: number;
  };
}

/**
 * Error raised by admin RPCs. `code` is the machine code the database raised
 * (`forbidden`, `not_found`, `invalid_input:<field>`, `username_taken`, ...)
 * so the UI can show a precise message. Never shows demo numbers: when the
 * backend is unavailable the caller gets `unavailable` and renders an empty state.
 */
export class AdminApiError extends Error {
  readonly code: string;
  constructor(code: string, message?: string) {
    super(message ?? code);
    this.name = 'AdminApiError';
    this.code = code;
  }
}

const KNOWN_CODES = [
  'forbidden', 'not_found', 'self_change', 'super_admin_only', 'last_super_admin', 'invalid_role',
  'username_taken', 'username_reserved', 'username_invalid', 'duplicate_name', 'rate_limited',
  'empty_audience', 'group_archived',
];

export function toAdminError(error: { message?: string; code?: string } | null | undefined): AdminApiError {
  const raw = (error?.message ?? '').trim();
  if (raw.startsWith('invalid_input')) return new AdminApiError(raw, raw);
  const known = KNOWN_CODES.find((code) => raw === code || raw.startsWith(`${code}:`));
  if (known) return new AdminApiError(known, raw);
  if (error?.code === '42501') return new AdminApiError('forbidden', raw);
  if (error?.code === '23505') return new AdminApiError('username_taken', raw);
  if (error?.code === 'PGRST202') return new AdminApiError('not_deployed', raw);
  return new AdminApiError('unknown', raw || 'unknown');
}

export function isBackendAvailable(): boolean {
  return isSupabaseConfigured && !isDemoRuntimeActive();
}

async function rpc<T>(fn: string, params?: Record<string, unknown>): Promise<T> {
  if (!isBackendAvailable()) throw new AdminApiError('unavailable');
  const { data, error } = await supabase.rpc(fn, params ?? {});
  if (error) throw toAdminError(error);
  return data as T;
}

type RpcResult = { success?: boolean; code?: string; message?: string };
function ensureSuccess<T extends RpcResult>(result: T): T {
  if (result && result.success === false) throw new AdminApiError(result.code ?? 'unknown', result.message);
  return result;
}

export const adminPlatformService = {
  sessionContext: () => rpc<AdminSessionContext>('admin_session_context'),

  // Dashboard & analytics
  dashboardOverview: (days = 30) => rpc<DashboardOverview>('admin_dashboard_overview', { p_days: days }),
  activitySeries: (from: string, to: string, bucket: Bucket) =>
    rpc<ActivitySeries>('admin_activity_series', { p_from: from, p_to: to, p_bucket: bucket }),
  subjectPopularity: (from: string, to: string) =>
    rpc<SubjectPopularity>('admin_subject_popularity', { p_from: from, p_to: to }),
  todayActivity: () => rpc<TodayActivity>('admin_today_activity'),
  aiUsage: (from: string, to: string) => rpc<AiUsage>('admin_ai_usage', { p_from: from, p_to: to }),

  // Users
  listUsers: (q: UserListQuery = {}) => rpc<Paged<AdminUserRow>>('admin_list_users', {
    p_search: q.search?.trim() || null,
    p_role: q.role ?? null,
    p_status: q.status ?? null,
    p_course: q.course ?? null,
    p_activity: q.activity ?? null,
    p_joined_from: q.joinedFrom || null,
    p_joined_to: q.joinedTo || null,
    p_sort: q.sort ?? 'created_at',
    p_desc: q.desc ?? true,
    p_limit: q.limit ?? 25,
    p_offset: q.offset ?? 0,
  }),
  userDetail: (userId: string) => rpc<AdminUserDetail>('admin_user_detail', { p_user_id: userId }),
  setUserStatus: (userId: string, status: AccountStatus, reason?: string) =>
    rpc<RpcResult>('admin_set_user_status', { p_user_id: userId, p_status: status, p_reason: reason ?? null }),
  setUsername: (userId: string, username: string) =>
    rpc<RpcResult & { username: string }>('admin_set_username', { p_user_id: userId, p_username: username }),
  setUserRole: async (userId: string, role: AppRole) =>
    ensureSuccess(await rpc<RpcResult & { role?: AppRole }>('admin_update_user_role', { p_user_id: userId, p_new_role: role })),
  auditLog: (limit = 50, offset = 0, action?: string) =>
    rpc<Paged<AuditRow>>('admin_list_audit_log', { p_limit: limit, p_offset: offset, p_action: action ?? null }),

  // Usernames (any signed-in user)
  checkUsername: (username: string) => rpc<UsernameCheck>('check_username_available', { p_username: username }),

  // B2B
  listOrganizations: (search?: string, status: RecordStatus | null = 'active') =>
    rpc<Organization[]>('admin_list_organizations', { p_search: search?.trim() || null, p_status: status }),
  saveOrganization: (input: OrganizationInput) => rpc<RpcResult & { id: string }>('admin_save_organization', { p_payload: input }),
  listGroups: (opts: { organizationId?: string; search?: string; status?: RecordStatus | null } = {}) =>
    rpc<GroupRow[]>('admin_list_groups', {
      p_org: opts.organizationId ?? null,
      p_search: opts.search?.trim() || null,
      p_status: opts.status === undefined ? 'active' : opts.status,
    }),
  saveGroup: (input: GroupInput) => rpc<RpcResult & { id: string }>('admin_save_group', { p_payload: input }),
  groupDetail: (groupId: string) => rpc<GroupDetail>('admin_group_detail', { p_group: groupId }),
  assignTeacher: (groupId: string, teacherId: string, assign = true) =>
    rpc<RpcResult>('admin_assign_teacher', { p_group: groupId, p_teacher: teacherId, p_assign: assign }),
  findStudent: (username: string) => rpc<UserRef | null>('teacher_find_student', { p_username: username }),
  addGroupStudents: (groupId: string, userIds: string[]) =>
    rpc<RpcResult & { added: number; skipped: number }>('admin_add_group_students', { p_group: groupId, p_user_ids: userIds }),
  removeGroupStudent: (groupId: string, userId: string) =>
    rpc<RpcResult>('admin_remove_group_student', { p_group: groupId, p_user_id: userId }),
  listTeachers: (search?: string) => rpc<TeacherRow[]>('admin_list_teachers', { p_search: search?.trim() || null }),
  setTeacherPermissions: (teacherId: string, input: TeacherPermissionInput) =>
    rpc<RpcResult>('admin_set_teacher_permissions', { p_teacher: teacherId, p_payload: input }),
  listAssignments: (groupId?: string, status: RecordStatus | null = 'active') =>
    rpc<AssignmentRow[]>('admin_list_assignments', { p_group: groupId ?? null, p_status: status }),
  saveAssignment: (input: AssignmentInput) => rpc<RpcResult & { id: string }>('admin_save_assignment', { p_payload: input }),

  // Notifications
  audienceSize: (type: AudienceType, id?: string | null) =>
    rpc<{ recipients: number }>('admin_audience_size', { p_audience_type: type, p_audience_id: id ?? null }),
  sendBroadcast: (input: BroadcastInput) =>
    rpc<RpcResult & { id: string; recipients: number }>('admin_send_broadcast', { p_payload: input }),
  listBroadcasts: (limit = 20, offset = 0) =>
    rpc<Paged<BroadcastRow>>('admin_list_broadcasts', { p_limit: limit, p_offset: offset }),
  myNotifications: (limit = 20) => rpc<{ unread: number; rows: MyNotification[] }>('my_notifications', { p_limit: limit }),
  markNotificationsRead: (ids?: number[]) =>
    rpc<{ updated: number }>('mark_notifications_read', { p_ids: ids && ids.length ? ids : null }),

  // Support Center Inbox
  listSupportTickets: (opts: {
    status?: SupportStatus | null;
    category?: SupportCategory | null;
    search?: string;
    limit?: number;
    offset?: number;
  } = {}) =>
    rpc<AdminSupportTicketsResponse>('admin_list_support_tickets', {
      p_status: opts.status ?? null,
      p_category: opts.category ?? null,
      p_search: opts.search?.trim() || null,
      p_limit: opts.limit ?? 25,
      p_offset: opts.offset ?? 0,
    }),
  supportTicketThread: (ticketId: string) =>
    rpc<SupportTicketThread>('get_support_ticket_thread', { p_ticket_id: ticketId }),
  replySupportTicket: (ticketId: string, body: string, status: Exclude<SupportStatus, 'open'> = 'answered') =>
    rpc<RpcResult & { message_id: number; status: SupportStatus }>('admin_reply_support_ticket', {
      p_ticket_id: ticketId,
      p_body: body.trim(),
      p_status: status,
    }),
  updateSupportTicketStatus: (ticketId: string, status: SupportStatus, priority?: SupportPriority) =>
    rpc<RpcResult & { status: SupportStatus; priority: SupportPriority }>('admin_update_support_ticket_status', {
      p_ticket_id: ticketId,
      p_status: status,
      p_priority: priority ?? null,
    }),
};

export type AdminPlatformService = typeof adminPlatformService;
