import {
  BarChart3, BookOpen, Bot, Building2, ClipboardCheck, FileQuestion, FolderKanban, GraduationCap,
  LayoutDashboard, Library, LifeBuoy, Bell, Settings, UserCog, Users, Wallet, type LucideIcon,
} from 'lucide-react';
import type { AdminPermission, AdminSessionContext } from './types';

export type AdminSection =
  | 'dashboard' | 'users' | 'groups' | 'teachers' | 'organizations' | 'courses' | 'lessons' | 'tests'
  | 'assignments' | 'ai' | 'analytics' | 'notifications' | 'support' | 'finance' | 'content' | 'settings';

export interface NavItem {
  id: AdminSection;
  label: string;
  icon: LucideIcon;
  /** Any one of these permissions grants access. */
  anyOf: AdminPermission[];
  /** Teachers (role `teacher`) may open this section for their own groups. */
  teacher?: boolean;
}

export interface NavGroup { id: string; label: string; collapsible?: boolean; items: NavItem[] }

export const NAV_GROUPS: NavGroup[] = [
  {
    id: 'main', label: 'Asosiy', items: [
      { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, anyOf: ['dashboard.view'] },
      { id: 'users', label: 'Foydalanuvçilar', icon: Users, anyOf: ['users.view'] },
      { id: 'groups', label: 'Guruhlar va sinflar', icon: FolderKanban, anyOf: ['groups.view'], teacher: true },
      { id: 'teachers', label: 'Ustozlar', icon: GraduationCap, anyOf: ['groups.view'] },
      { id: 'organizations', label: 'Taşkilotlar (B2B)', icon: Building2, anyOf: ['groups.view'] },
    ],
  },
  {
    id: 'learning', label: 'Ta’lim', collapsible: true, items: [
      { id: 'courses', label: 'Kurslar', icon: Library, anyOf: ['content.manage'] },
      { id: 'lessons', label: 'Darslar', icon: BookOpen, anyOf: ['content.manage'] },
      { id: 'tests', label: 'Testlar', icon: FileQuestion, anyOf: ['content.manage'] },
      { id: 'assignments', label: 'Topşiriqlar', icon: ClipboardCheck, anyOf: ['groups.view'], teacher: true },
      { id: 'ai', label: 'AI Ustoz', icon: Bot, anyOf: ['ai.view'] },
    ],
  },
  {
    id: 'insights', label: 'Tahlil va aloqa', collapsible: true, items: [
      { id: 'analytics', label: 'Analitika', icon: BarChart3, anyOf: ['analytics.view'] },
      { id: 'notifications', label: 'Bildirişnomalar', icon: Bell, anyOf: ['notifications.view'] },
      { id: 'support', label: 'Yordam / Murojaatlar', icon: LifeBuoy, anyOf: ['notifications.view', 'dashboard.view'] },
      { id: 'finance', label: 'Moliya / Obunalar', icon: Wallet, anyOf: ['dashboard.view'] },
    ],
  },
  {
    id: 'system', label: 'Tizim', collapsible: true, items: [
      { id: 'content', label: 'Kontent boşqaruvi', icon: UserCog, anyOf: ['content.manage'] },
      { id: 'settings', label: 'Sozlamalar', icon: Settings, anyOf: ['dashboard.view'] },
    ],
  },
];

export const ALL_SECTIONS: AdminSection[] = NAV_GROUPS.flatMap((g) => g.items.map((i) => i.id));

export function canOpen(item: NavItem, ctx: AdminSessionContext): boolean {
  if (item.anyOf.some((p) => ctx.permissions.includes(p))) return true;
  return Boolean(item.teacher && ctx.role === 'teacher');
}

export function visibleGroups(ctx: AdminSessionContext): NavGroup[] {
  return NAV_GROUPS
    .map((g) => ({ ...g, items: g.items.filter((i) => canOpen(i, ctx)) }))
    .filter((g) => g.items.length > 0);
}

export function homeSection(ctx: AdminSessionContext): AdminSection | null {
  const first = visibleGroups(ctx)[0]?.items[0];
  return first?.id ?? null;
}

export function findItem(section: AdminSection): NavItem | undefined {
  return NAV_GROUPS.flatMap((g) => g.items).find((i) => i.id === section);
}

export function readSection(search: string = window.location.search): AdminSection | null {
  const value = new URLSearchParams(search).get('section');
  return value && (ALL_SECTIONS as string[]).includes(value) ? (value as AdminSection) : null;
}
