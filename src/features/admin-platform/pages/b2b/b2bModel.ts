// Pure view-model helpers for the B2B pages (organizations, groups, teachers,
// assignments). No React here so everything is unit-testable in node.
import type {
  AdminPermission, AdminSessionContext, AssignmentInput, GroupDetail, GroupInput, GroupKind, OrganizationInput,
  OrganizationKind, RecordStatus,
} from '../../types';
import { formatDay } from '../../format';

export const RECORD_STATUS_LABELS: Record<RecordStatus, string> = { active: 'Faol', archived: 'Arxiv' };
export const GROUP_KIND_LABELS: Record<GroupKind, string> = { class: 'Sinf', group: 'Guruh' };
export const ORG_KINDS: OrganizationKind[] = ['school', 'learning_center', 'university', 'company', 'other'];

export type FieldErrors<K extends string> = Partial<Record<K, string>>;

export function hasErrors(errors: Record<string, string | undefined>): boolean {
  return Object.values(errors).some(Boolean);
}

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** Mirrors `admin_save_organization` validation so users see errors before the round-trip. */
export function validateOrganization(input: OrganizationInput): FieldErrors<'name' | 'contact_email'> {
  const errors: FieldErrors<'name' | 'contact_email'> = {};
  const name = input.name.trim();
  if (name.length < 2 || name.length > 120) errors.name = 'Nom 2–120 belgidan iborat bölişi kerak.';
  const email = input.contact_email?.trim();
  if (email && !EMAIL_RE.test(email)) errors.contact_email = 'Email manzili notöğri.';
  return errors;
}

export function cleanOrganization(input: OrganizationInput): OrganizationInput {
  const trim = (v: string | null | undefined) => (v ?? '').trim() || null;
  return {
    ...(input.id ? { id: input.id } : {}),
    name: input.name.trim(),
    kind: input.kind ?? 'school',
    region: trim(input.region),
    address: trim(input.address),
    contact_name: trim(input.contact_name),
    contact_phone: trim(input.contact_phone),
    contact_email: trim(input.contact_email),
    status: input.status ?? 'active',
  };
}

/** Mirrors `admin_save_group` validation (name 2–80, grade ≤ 20, description ≤ 500). */
export function validateGroup(input: GroupInput): FieldErrors<'name' | 'grade' | 'description'> {
  const errors: FieldErrors<'name' | 'grade' | 'description'> = {};
  const name = input.name.trim();
  if (name.length < 2 || name.length > 80) errors.name = 'Nom 2–80 belgidan iborat bölişi kerak.';
  if ((input.grade ?? '').trim().length > 20) errors.grade = 'Sinf 20 belgidan oşmasin.';
  if ((input.description ?? '').trim().length > 500) errors.description = 'Tavsif 500 belgidan oşmasin.';
  return errors;
}

/** Payload for `saveGroup`. Teachers cannot choose the organization (server pins it). */
export function cleanGroup(input: GroupInput, opts: { staff: boolean }): GroupInput {
  const payload: GroupInput = {
    name: input.name.trim(),
    kind: input.kind,
    grade: (input.grade ?? '').trim() || null,
    course_id: input.course_id || null,
    description: (input.description ?? '').trim() || null,
    status: input.status ?? 'active',
  };
  if (input.id) payload.id = input.id;
  if (opts.staff) payload.organization_id = input.organization_id || null;
  return payload;
}

/** Mirrors `admin_save_assignment` validation (title 2–160, description ≤ 2000). */
export function validateAssignment(input: AssignmentInput): FieldErrors<'group_id' | 'title' | 'description' | 'due_at'> {
  const errors: FieldErrors<'group_id' | 'title' | 'description' | 'due_at'> = {};
  if (!input.group_id) errors.group_id = 'Guruhni tanlang.';
  const title = input.title.trim();
  if (title.length < 2 || title.length > 160) errors.title = 'Sarlavha 2–160 belgidan iborat bölişi kerak.';
  if ((input.description ?? '').trim().length > 2000) errors.description = 'Tavsif 2000 belgidan oşmasin.';
  if (input.due_at && Number.isNaN(Date.parse(input.due_at))) errors.due_at = 'Muddat notöğri.';
  return errors;
}

export function cleanAssignment(input: AssignmentInput): AssignmentInput {
  const payload: AssignmentInput = {
    group_id: input.group_id,
    title: input.title.trim(),
    description: (input.description ?? '').trim() || null,
    lesson_id: input.lesson_id || null,
    course_id: input.course_id || null,
    due_at: input.due_at || null,
    status: input.status ?? 'active',
  };
  if (input.id) payload.id = input.id;
  return payload;
}

// ---------------------------------------------------------------------------
// Dates: the platform day is Asia/Tashkent (UTC+5, no DST since 1992), so a
// `datetime-local` value is interpreted as Tashkent wall-clock time regardless
// of the admin's browser timezone.
// ---------------------------------------------------------------------------

const TASHKENT_OFFSET_MS = 5 * 60 * 60 * 1000;

/** `2026-12-20T18:00` (Tashkent) → `2026-12-20T13:00:00.000Z`; empty → null. */
export function localInputToIso(value: string | null | undefined): string | null {
  if (!value) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value.trim());
  if (!m) return null;
  const [, y, mo, d, h, mi] = m.map(Number);
  const utc = Date.UTC(y, mo - 1, d, h, mi) - TASHKENT_OFFSET_MS;
  return new Date(utc).toISOString();
}

/** ISO instant → `datetime-local` value in Tashkent wall-clock time. */
export function isoToLocalInput(iso: string | null | undefined): string {
  if (!iso) return '';
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return '';
  return new Date(t + TASHKENT_OFFSET_MS).toISOString().slice(0, 16);
}

export function isOverdue(dueAt: string | null | undefined, now: Date = new Date()): boolean {
  if (!dueAt) return false;
  const t = Date.parse(dueAt);
  return !Number.isNaN(t) && t < now.getTime();
}

// ---------------------------------------------------------------------------
// Completion & metrics
// ---------------------------------------------------------------------------

/** Completion percent (0–100, integer) or null when not measurable (no lesson / no students). */
export function completionPercent(completed: number | null | undefined, students: number | null | undefined): number | null {
  if (completed === null || completed === undefined) return null;
  if (!students || students <= 0) return null;
  return Math.max(0, Math.min(100, Math.round((completed / students) * 100)));
}

export function completionLabel(completed: number | null | undefined, students: number | null | undefined): string {
  if (completed === null || completed === undefined) return '—';
  return `${completed}/${students ?? 0}`;
}

/** Share of members active in the last 7 days, as an integer percent. */
export function activeShare(active: number, total: number): number {
  if (!total) return 0;
  return Math.round((Math.min(active, total) / total) * 100);
}

export function groupActivityPoints(detail: Pick<GroupDetail, 'activity_14d'>) {
  return (detail.activity_14d ?? []).map((p) => ({
    label: formatDay(p.date),
    fullLabel: formatDay(p.date, true),
    values: { active_users: p.active_users, active_seconds: p.active_seconds },
  }));
}

// ---------------------------------------------------------------------------
// Bulk username input
// ---------------------------------------------------------------------------

export interface ParsedUsernames { valid: string[]; invalid: string[]; duplicates: number }

const USERNAME_RE = /^[a-z0-9_]{3,24}$/;

/**
 * Splits pasted text (commas, semicolons, whitespace, newlines) into usernames,
 * strips a leading `@`, lower-cases, de-duplicates and separates entries that
 * can never match the server rule (`^[a-z0-9_]{3,24}$`).
 */
export function parseUsernames(text: string, limit = 100): ParsedUsernames {
  const seen = new Set<string>();
  const valid: string[] = [];
  const invalid: string[] = [];
  let duplicates = 0;
  for (const raw of text.split(/[\s,;]+/)) {
    const token = raw.trim().replace(/^@/, '').toLowerCase();
    if (!token) continue;
    if (seen.has(token)) { duplicates += 1; continue; }
    seen.add(token);
    if (USERNAME_RE.test(token)) {
      if (valid.length < limit) valid.push(token);
      else invalid.push(token);
    } else {
      invalid.push(token);
    }
  }
  return { valid, invalid, duplicates };
}

// ---------------------------------------------------------------------------
// Permission gating (UI only; the server is always the final word)
// ---------------------------------------------------------------------------

export interface B2BAccess {
  staff: boolean;
  teacher: boolean;
  canView: boolean;
  canManageGroups: boolean;
  canCreateGroup: boolean;
  canAddStudents: boolean;
  canManageAssignments: boolean;
  canManageOrgs: boolean;
  canManageTeachers: boolean;
  canAssignRoles: boolean;
  canFindUsers: boolean;
}

export function b2bAccess(ctx: Pick<AdminSessionContext, 'role' | 'teacher'>, can: (p: AdminPermission) => boolean): B2BAccess {
  const teacher = ctx.role === 'teacher';
  const caps = teacher ? ctx.teacher : null;
  const manage = can('groups.manage');
  return {
    staff: can('groups.view'),
    teacher,
    canView: can('groups.view') || teacher,
    canManageGroups: manage,
    canCreateGroup: manage || Boolean(caps?.can_create_groups),
    canAddStudents: manage || Boolean(caps?.can_add_students),
    canManageAssignments: manage || Boolean(caps?.can_manage_assignments),
    canManageOrgs: can('orgs.manage'),
    canManageTeachers: manage,
    canAssignRoles: can('roles.assign'),
    canFindUsers: can('users.view') || Boolean(caps?.can_add_students),
  };
}
