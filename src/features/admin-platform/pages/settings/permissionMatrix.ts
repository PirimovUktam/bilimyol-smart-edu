// Read-only mirror of `public.admin_has_permission` (SQL is the single source
// of truth; RLS + RPC checks enforce it). Used to render the matrix only.
import type { AdminPermission, AppRole } from '../../types';

export interface PermissionInfo { id: AdminPermission; label: string; group: string }

export const PERMISSIONS: PermissionInfo[] = [
  { id: 'dashboard.view', label: 'Dashboardni köriş', group: 'Tahlil' },
  { id: 'analytics.view', label: 'Analitikani köriş', group: 'Tahlil' },
  { id: 'ai.view', label: 'AI Ustoz statistikasi', group: 'Tahlil' },
  { id: 'users.view', label: 'Foydalanuvçilarni köriş', group: 'Foydalanuvçilar' },
  { id: 'users.view_email', label: 'Email manzillarni köriş', group: 'Foydalanuvçilar' },
  { id: 'users.manage', label: 'Bloklaş, username özgartiriş', group: 'Foydalanuvçilar' },
  { id: 'roles.assign', label: 'Rol tayinlaş (öquvçi, ustoz, moderator)', group: 'Rollar' },
  { id: 'roles.assign_admin', label: 'Admin va Super Admin tayinlaş', group: 'Rollar' },
  { id: 'groups.view', label: 'Guruh, ustoz va taşkilotlarni köriş', group: 'B2B' },
  { id: 'groups.manage', label: 'Guruhlarni boşqariş', group: 'B2B' },
  { id: 'orgs.manage', label: 'Taşkilotlarni boşqariş', group: 'B2B' },
  { id: 'notifications.view', label: 'Bildirişnomalarni köriş', group: 'Aloqa' },
  { id: 'notifications.send', label: 'Bildirişnoma yuboriş', group: 'Aloqa' },
  { id: 'content.manage', label: 'Kurs, dars va testlarni tahrirlaş', group: 'Kontent' },
  { id: 'audit.view', label: 'Audit jurnalini köriş', group: 'Tizim' },
  { id: 'settings.manage', label: 'Tizim sozlamalari', group: 'Tizim' },
];

export const MATRIX_ROLES: AppRole[] = ['super_admin', 'admin', 'moderator', 'teacher', 'student'];

const MODERATOR_PERMISSIONS: AdminPermission[] = [
  'dashboard.view', 'analytics.view', 'users.view', 'groups.view', 'notifications.view', 'ai.view',
];

/** Exact port of the SQL CASE expression in `admin_has_permission`. */
export function roleHasPermission(role: AppRole | null | undefined, permission: AdminPermission): boolean {
  switch (role) {
    case 'super_admin': return true;
    case 'admin': return permission !== 'roles.assign_admin';
    case 'moderator': return MODERATOR_PERMISSIONS.includes(permission);
    default: return false;
  }
}

export function permissionsForRole(role: AppRole): AdminPermission[] {
  return PERMISSIONS.filter((p) => roleHasPermission(role, p.id)).map((p) => p.id);
}

/** Extra notes per role shown under the matrix (teacher scope is per-group, not a global permission). */
export const ROLE_SCOPE_NOTES: Partial<Record<AppRole, string>> = {
  teacher: 'Global admin ruxsatlari yöq. Faqat öziga biriktirilgan guruhlar va ularning topşiriqlari; '
    + 'guruh yaratiş, öquvçi qöşiş va topşiriq boşqariş huquqlari har bir ustoz uçun alohida beriladi (teacher_permissions).',
  student: 'Admin paneliga kirmaydi; faqat öz ma’lumotlarini köradi.',
};
