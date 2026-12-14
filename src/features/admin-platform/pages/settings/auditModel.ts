// Pure audit log formatting and filtering helpers (no React, unit-tested).
import { AUDIENCE_LABELS, ROLE_LABELS } from '../../i18n';
import { STATUS_LABELS } from '../users/usersModel';
import type { AccountStatus, AppRole, AudienceType } from '../../types';

export const AUDIT_PAGE_SIZE = 25;

export interface AuditPrefixOption {
  value: string;
  label: string;
}

export const AUDIT_PREFIX_OPTIONS: readonly AuditPrefixOption[] = [
  { value: '', label: 'Barça amallar' },
  { value: 'user.', label: 'Foydalanuvçilar' },
  { value: 'teacher.', label: 'Ustozlar' },
  { value: 'org.', label: 'Taşkilotlar' },
  { value: 'group.', label: 'Guruhlar' },
  { value: 'assignment.', label: 'Topşiriqlar' },
  { value: 'notification.', label: 'Bildirişnomalar' },
  { value: 'content.', label: 'Kontent' },
];

export const AUDIT_ACTION_LABELS: Record<string, string> = {
  'user.status': 'Hisob holati özgartirildi',
  'user.username': 'Username özgartirildi',
  'user.role': 'Rol özgartirildi',
  'teacher.permissions': 'Ustoz huquqlari yangilandi',
  'org.create': 'Taşkilot yaratildi',
  'org.update': 'Taşkilot yangilandi',
  'group.create': 'Guruh yaratildi',
  'group.update': 'Guruh yangilandi',
  'group.teacher_assign': 'Guruhga ustoz biriktirildi',
  'group.teacher_unassign': 'Guruhdan ustoz ajratildi',
  'group.students_add': 'Guruhga öquvçilar qöşildi',
  'group.student_remove': 'Guruhdan öquvçi çiqarildi',
  'assignment.create': 'Topşiriq yaratildi',
  'assignment.update': 'Topşiriq yangilandi',
  'notification.send': 'Bildirişnoma yuborildi',
  'content.insert': 'Kontent qöşildi',
  'content.update': 'Kontent tahrirlandi',
  'content.delete': 'Kontent öçirildi',
};

export const AUDIT_TARGET_LABELS: Record<string, string> = {
  user: 'Foydalanuvçi',
  organization: 'Taşkilot',
  group: 'Guruh',
  assignment: 'Topşiriq',
  broadcast: 'Bildirişnoma',
  courses: 'Kurs',
  skills: 'Könikma',
  lessons: 'Dars',
  questions: 'Savol',
};

export function auditActionLabel(action: string): string {
  return AUDIT_ACTION_LABELS[action] ?? action;
}

export function auditTargetLabel(targetType: string | null | undefined): string {
  if (!targetType) return '—';
  return AUDIT_TARGET_LABELS[targetType] ?? targetType;
}

export function shortTargetId(id: string | null | undefined): string {
  if (!id) return '';
  return id.length > 14 ? `${id.slice(0, 8)}…` : id;
}

function asString(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function asNumber(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/** Compact one-line Uzbek summary of an audit log entry's JSON details. */
export function formatAuditDetails(action: string, details: Record<string, unknown> | null | undefined): string {
  if (!details || typeof details !== 'object') return '—';

  if (action === 'user.role') {
    const from = asString(details.from) as AppRole;
    const to = asString(details.to) as AppRole;
    if (from || to) {
      return `${(ROLE_LABELS[from] ?? from) || '—'} → ${(ROLE_LABELS[to] ?? to) || '—'}`;
    }
  }

  if (action === 'user.username') {
    const from = asString(details.from);
    const to = asString(details.to);
    if (from || to) {
      return `${from ? `@${from}` : '—'} → ${to ? `@${to}` : '—'}`;
    }
  }

  if (action === 'user.status') {
    const status = asString(details.status) as AccountStatus;
    const reason = asString(details.reason).trim();
    const label = STATUS_LABELS[status] ?? status;
    if (label) return reason ? `${label} · ${reason}` : label;
  }

  if (action === 'group.students_add') {
    const added = asNumber(details.added);
    const requested = asNumber(details.requested);
    if (added !== null && requested !== null) return `Qöşildi: ${added} / ${requested}`;
  }

  if (action === 'notification.send') {
    const aud = asString(details.audience_type) as AudienceType;
    const recipients = asNumber(details.recipients);
    const parts: string[] = [];
    if (aud) parts.push(AUDIENCE_LABELS[aud] ?? aud);
    if (recipients !== null) parts.push(`${recipients} ta qabul qiluvçi`);
    if (parts.length) return parts.join(' · ');
  }

  if (action === 'content.update' && Array.isArray(details.changed)) {
    const fields = details.changed.filter((v): v is string => typeof v === 'string' && v.length > 0);
    if (fields.length) {
      const shown = fields.slice(0, 4).join(', ');
      return fields.length > 4 ? `Özgargan: ${shown} +${fields.length - 4}` : `Özgargan: ${shown}`;
    }
  }

  if (action === 'teacher.permissions') {
    const caps: string[] = [];
    if (details.can_create_groups === true) caps.push('guruh yaratiş');
    if (details.can_add_students === true) caps.push('öquvçi qöşiş');
    if (details.can_manage_assignments === true) caps.push('topşiriqlar');
    return caps.length ? caps.join(', ') : 'Ruxsatlar öçirilgan';
  }

  const name = asString(details.name) || asString(details.title);
  const status = asString(details.status);
  if (name) {
    return status ? `${name} (${status})` : name;
  }

  const entries = Object.entries(details)
    .filter(([, value]) => value !== null && value !== undefined && value !== '')
    .slice(0, 3)
    .map(([key, value]) => {
      const text = typeof value === 'string' ? shortTargetId(value) : String(value);
      return `${key}: ${text}`;
    });

  return entries.length ? entries.join(' · ') : '—';
}
