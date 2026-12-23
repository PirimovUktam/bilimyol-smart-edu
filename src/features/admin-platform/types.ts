// Shapes returned by the admin RPCs in
// supabase/migrations/20261215000100_admin_platform.sql. Keep in sync.

export type AppRole = 'student' | 'teacher' | 'moderator' | 'admin' | 'super_admin';
export type AccountStatus = 'active' | 'suspended';

export type AdminPermission =
  | 'dashboard.view' | 'analytics.view' | 'users.view' | 'users.view_email' | 'users.manage'
  | 'roles.assign' | 'roles.assign_admin' | 'orgs.manage' | 'groups.view' | 'groups.manage'
  | 'notifications.view' | 'notifications.send' | 'audit.view' | 'ai.view' | 'content.manage'
  | 'settings.manage';

export interface TeacherCapabilities {
  can_create_groups: boolean;
  can_add_students: boolean;
  can_manage_assignments: boolean;
  organization_id: string | null;
}

export interface AdminSessionContext {
  user_id: string;
  role: AppRole | null;
  is_staff: boolean;
  permissions: AdminPermission[];
  teacher: TeacherCapabilities | null;
}

export interface SparkPoint { date: string; dau: number; seconds: number; signups: number }

export interface DashboardOverview {
  generated_at: string;
  timezone: string;
  today: string;
  period: { days: number; from: string; to: string; prev_from: string; prev_to: string };
  students: { total: number; new_period: number; new_prev: number };
  dau: { today: number; yesterday: number };
  mau: { current: number; previous: number };
  usage: {
    today_seconds: number; yesterday_seconds: number; total_seconds: number;
    period_seconds: number; prev_period_seconds: number;
  };
  sessions: { avg_seconds: number; prev_avg_seconds: number; count: number; prev_count: number };
  content: {
    courses_active: number; courses_total: number; lessons_published: number; lessons_total: number;
    lessons_new_period: number; lessons_new_prev: number;
  };
  b2b: {
    groups_active: number; classes_active: number; groups_new_period: number; groups_new_prev: number;
    organizations: number; teachers: number;
  };
  spark: SparkPoint[];
}

export type Bucket = 'day' | 'week' | 'month';

export interface ActivityPoint {
  start: string; active_users: number; active_seconds: number; lessons_completed: number; new_users: number;
}

export interface ActivitySeries {
  bucket: Bucket; from: string; to: string; timezone: string;
  points: ActivityPoint[];
  totals: {
    active_users: number; prev_active_users: number; active_seconds: number; prev_active_seconds: number;
    lessons_completed: number; prev_lessons_completed: number; new_users: number; prev_new_users: number;
  };
}

export interface SubjectStat {
  course_id: string; title: string; subject: string; is_active: boolean;
  learners: number; active_seconds: number; lessons_completed: number; enrolled: number;
  prev_learners: number; prev_active_seconds: number; prev_lessons_completed: number;
}

export interface SubjectPopularity {
  from: string; to: string; prev_from: string; prev_to: string; subjects: SubjectStat[];
}

export interface UserRef { id: string; username: string; name: string; avatar_url: string | null }

export type ActivityEventType =
  | 'signup' | 'lesson_started' | 'lesson_completed' | 'group_created' | 'assignment_created' | 'broadcast_sent';

export interface TodayActivity {
  date: string; timezone: string; generated_at: string;
  counts: {
    signups: number; lessons_started: number; lessons_completed: number; groups_created: number;
    assignments_created: number; broadcasts_sent: number; subscriptions: number | null;
  };
  subscriptions_available: boolean;
  events: { type: ActivityEventType; at: string; title: string | null; user: UserRef | null }[];
}

export interface CourseRef { id: string; title: string; subject?: string }

export interface AdminUserRow {
  id: string; first_name: string | null; last_name: string | null; display_name: string | null;
  username: string; email: string | null; avatar_url: string | null; role: AppRole;
  account_status: AccountStatus; created_at: string; last_active_at: string | null;
  lessons_completed: number; avg_progress: number; active_seconds_30d: number; courses: CourseRef[];
}

export interface Paged<T> { total: number; limit?: number; offset?: number; rows: T[] }

export type UserSort = 'created_at' | 'last_active' | 'name' | 'username' | 'progress';
export type ActivityFilter = 'active_today' | 'active_7d' | 'inactive_30d' | 'never';

export interface UserListQuery {
  search?: string; role?: AppRole; status?: AccountStatus; course?: string; activity?: ActivityFilter;
  joinedFrom?: string; joinedTo?: string; sort?: UserSort; desc?: boolean; limit?: number; offset?: number;
}

export interface AdminUserDetail {
  profile: {
    id: string; first_name: string | null; last_name: string | null; display_name: string | null;
    username: string; email: string | null; avatar_url: string | null; role: AppRole;
    account_status: AccountStatus; status_reason: string | null; status_changed_at: string | null;
    created_at: string; last_sign_in_at: string | null; last_heartbeat_at: string | null;
  };
  learner: { selected_course_id: string | null; goal: string; daily_minutes: number; initial_level: string } | null;
  gamification: { xp: number; streak_days: number; last_activity_date: string | null } | null;
  courses: {
    course_id: string; title: string; subject: string; lessons_completed: number; lessons_started: number;
    lessons_published: number; active_seconds: number; last_activity_at: string | null;
  }[];
  activity_14d: { date: string; active_seconds: number; questions_answered: number; lessons_completed: number }[];
  totals: { active_seconds: number; active_days: number; questions_answered: number; correct_answers: number; sessions: number };
  groups: { id: string; name: string; kind: GroupKind; organization: string | null; joined_at: string }[];
  recent_sessions: {
    id: string; course_id: string; lesson_id: string | null; started_at: string; last_heartbeat_at: string;
    active_seconds: number; platform: string;
  }[];
  audit: { action: string; at: string; details: Record<string, unknown>; actor: string | null }[] | null;
}

export interface AuditRow {
  id: number; action: string; target_type: string | null; target_id: string | null;
  details: Record<string, unknown>; created_at: string; actor_role: string | null;
  actor: { id: string; username: string; name: string } | null;
}

export type OrganizationKind = 'school' | 'learning_center' | 'university' | 'company' | 'other';
export type RecordStatus = 'active' | 'archived';

export interface Organization {
  id: string; name: string; kind: OrganizationKind; region: string | null; address: string | null;
  contact_name: string | null; contact_phone: string | null; contact_email: string | null;
  status: RecordStatus; created_at: string; groups: number; students: number; teachers: number;
}

export type OrganizationInput = Partial<Omit<Organization, 'created_at' | 'groups' | 'students' | 'teachers'>> & { name: string };

export type GroupKind = 'class' | 'group';

export interface GroupRow {
  id: string; name: string; kind: GroupKind; grade: string | null; description: string | null;
  status: RecordStatus; created_at: string;
  organization: { id: string; name: string } | null;
  course: { id: string; title: string } | null;
  students: number; active_students_7d: number; assignments: number;
  teachers: UserRef[];
}

export interface GroupInput {
  id?: string; name: string; kind: GroupKind; grade?: string | null; course_id?: string | null;
  organization_id?: string | null; description?: string | null; status?: RecordStatus;
}

export interface GroupMember extends UserRef {
  account_status: AccountStatus; joined_at: string; last_active_at: string | null;
  lessons_completed: number; active_seconds_7d: number; active_seconds_30d: number; accuracy: number | null;
}

export interface GroupAssignmentSummary {
  id: string; title: string; description: string | null; due_at: string | null; status: RecordStatus;
  created_at: string; lesson_id: string | null; course_id: string | null; lesson_title: string | null;
  completed: number | null;
}

export interface GroupDetail {
  group: Omit<GroupRow, 'students' | 'active_students_7d' | 'assignments' | 'teachers'>;
  permissions: { edit: boolean; students: boolean; assignments: boolean; teachers: boolean };
  teachers: UserRef[];
  members: GroupMember[];
  assignments: GroupAssignmentSummary[];
  activity_14d: { date: string; active_users: number; active_seconds: number }[];
}

export interface TeacherRow {
  id: string; username: string; name: string; first_name: string | null; last_name: string | null;
  email: string | null; avatar_url: string | null; account_status: AccountStatus; created_at: string;
  permissions: TeacherCapabilities & { organization: string | null };
  groups: number; students: number; last_active_at: string | null;
}

export interface TeacherPermissionInput {
  can_create_groups: boolean; can_add_students: boolean; can_manage_assignments: boolean;
  organization_id: string | null;
}

export interface AssignmentRow {
  id: string; title: string; description: string | null; due_at: string | null; status: RecordStatus;
  created_at: string; lesson_id: string | null; group: { id: string; name: string };
  course: { id: string; title: string } | null; lesson_title: string | null;
  students: number; completed: number | null; created_by: string | null;
}

export interface AssignmentInput {
  id?: string; group_id: string; title: string; description?: string | null;
  lesson_id?: string | null; course_id?: string | null; due_at?: string | null; status?: RecordStatus;
}

export type BroadcastKind = 'news' | 'announcement' | 'course_update' | 'system' | 'warning';
export type NotificationKind = BroadcastKind | 'support_reply';
export type AudienceType = 'all' | 'students' | 'teachers' | 'organization' | 'group';

export interface BroadcastInput {
  title: string; body: string; kind: BroadcastKind; audience_type: AudienceType; audience_id?: string | null;
}

export interface BroadcastRow {
  id: string; title: string; body: string; kind: BroadcastKind; audience_type: AudienceType;
  audience_id: string | null; audience_name: string | null; recipients: number; read: number;
  created_at: string; sender: { username: string; name: string } | null;
}

export interface MyNotification {
  id: number;
  title: string;
  body: string;
  kind: NotificationKind;
  created_at: string;
  read_at: string | null;
  support_ticket_id?: string | null;
}

export interface AiUsage {
  from: string; to: string; tracking_since: string | null;
  totals: {
    requests: number; chat_requests: number; lesson_requests: number; learners: number;
    generated_lessons: number; generated_lessons_total: number;
  };
  series: { date: string; requests: number; learners: number; generated_lessons: number }[];
  by_model: { model: string; count: number }[];
  top_learners: { id: string; username: string; name: string; requests: number }[];
}

export interface UsernameCheck {
  available: boolean; normalized: string; reason: 'invalid' | 'reserved' | 'taken' | 'current' | null;
}
