import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { toCsv } from '@/core/utils/csv';
import { AdminApiError, adminPlatformService } from '@/features/admin-platform/adminPlatformService';
import { adminErrorMessage } from '@/features/admin-platform/i18n';
import SettingsPage from '@/features/admin-platform/pages/SettingsPage';
import UsersPage from '@/features/admin-platform/pages/UsersPage';
import {
  AUDIT_ACTION_LABELS,
  auditActionLabel,
  auditTargetLabel,
  formatAuditDetails,
  shortTargetId,
} from '@/features/admin-platform/pages/settings/auditModel';
import {
  MATRIX_ROLES,
  PERMISSIONS,
  permissionsForRole,
  roleHasPermission,
} from '@/features/admin-platform/pages/settings/permissionMatrix';
import {
  activeFilterCount,
  answerAccuracy,
  assignableRoles,
  buildUserListQuery,
  clampPercent,
  courseChips,
  courseCompletion,
  CSV_HEADER,
  EMPTY_FILTERS,
  normalizeUserSearch,
  patchUserRow,
  roleChangeBlock,
  statusChangeBlock,
  toggleSort,
  USERS_PAGE_SIZE,
  usersCsvRows,
} from '@/features/admin-platform/pages/users/usersModel';
import type { AdminPermission, AdminSessionContext, AdminUserRow, AppRole } from '@/features/admin-platform/types';

const rpcMock = vi.hoisted(() => vi.fn());

vi.mock('@/core/config/supabase', () => ({
  isSupabaseConfigured: true,
  supabase: { rpc: rpcMock },
}));
vi.mock('@/core/runtime/demoRuntime', () => ({
  isDemoRuntimeActive: () => false,
}));

const sqlPath = resolve(process.cwd(), 'supabase/migrations/20261215000100_admin_platform.sql');
const migrationSql = readFileSync(sqlPath, 'utf8');

beforeEach(() => {
  rpcMock.mockReset();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('UsersPage view-model helpers (usersModel)', () => {
  it('normalizes search queries and @username prefix cleanly', () => {
    expect(normalizeUserSearch('  Ali Vali  ')).toBe('Ali Vali');
    expect(normalizeUserSearch(' @Aziz_01 ')).toBe('@aziz_01');
    expect(normalizeUserSearch('  @  Aziz ')).toBe('@aziz');
    expect(normalizeUserSearch('@')).toBe('');
    expect(normalizeUserSearch('   @   ')).toBe('');
  });

  it('builds RPC query with swapped date bounds, valid page offset, and omitted empty filters', () => {
    const q = buildUserListQuery(
      {
        search: ' @Ali ',
        role: 'student',
        status: 'active',
        course: 'course_math_01',
        activity: 'active_7d',
        joinedFrom: '2026-12-20',
        joinedTo: '2026-12-01',
      },
      { key: 'last_active', desc: false },
      2,
    );

    expect(q).toEqual({
      search: '@ali',
      role: 'student',
      status: 'active',
      course: 'course_math_01',
      activity: 'active_7d',
      joinedFrom: '2026-12-01',
      joinedTo: '2026-12-20',
      sort: 'last_active',
      desc: false,
      limit: USERS_PAGE_SIZE,
      offset: 50,
    });

    const minimal = buildUserListQuery(EMPTY_FILTERS, { key: 'created_at', desc: true }, -3);
    expect(minimal).toEqual({ sort: 'created_at', desc: true, limit: 25, offset: 0 });
  });

  it('toggles sort direction on active column and uses natural defaults on new columns', () => {
    expect(toggleSort({ key: 'created_at', desc: true }, 'created_at')).toEqual({ key: 'created_at', desc: false });
    expect(toggleSort({ key: 'created_at', desc: true }, 'name')).toEqual({ key: 'name', desc: false });
    expect(toggleSort({ key: 'created_at', desc: true }, 'username')).toEqual({ key: 'username', desc: false });
    expect(toggleSort({ key: 'name', desc: false }, 'progress')).toEqual({ key: 'progress', desc: true });
    expect(toggleSort({ key: 'name', desc: false }, 'last_active')).toEqual({ key: 'last_active', desc: true });
  });

  it('computes active filter count, course chips, accuracy, completion, and row patching', () => {
    expect(activeFilterCount(EMPTY_FILTERS)).toBe(0);
    expect(activeFilterCount({ ...EMPTY_FILTERS, role: 'teacher', search: 'ali' })).toBe(2);

    const chips = courseChips([
      { id: 'c1', title: 'Matematika' },
      { id: 'c2', title: 'Fizika' },
      { id: 'c3', title: 'Ingliz tili' },
    ], 2);
    expect(chips.visible).toHaveLength(2);
    expect(chips.extra).toBe(1);

    expect(clampPercent(-5)).toBe(0);
    expect(clampPercent(140)).toBe(100);
    expect(clampPercent(Number.NaN)).toBe(0);

    expect(answerAccuracy({ questions_answered: 0, correct_answers: 0 })).toBeNull();
    expect(answerAccuracy({ questions_answered: 20, correct_answers: 15 })).toBe(75);
    expect(courseCompletion(3, 12)).toBe(25);
    expect(courseCompletion(3, 0)).toBe(0);

    const baseRow: AdminUserRow = {
      id: 'u1', first_name: 'Ali', last_name: 'Vali', display_name: 'Ali Vali', username: 'ali_01',
      email: 'ali@example.com', avatar_url: null, role: 'student', account_status: 'active',
      created_at: '2026-12-01T10:00:00Z', last_active_at: null, lessons_completed: 2, avg_progress: 40,
      active_seconds_30d: 3600, courses: [],
    };
    const patched = patchUserRow([baseRow], 'u1', { role: 'teacher', account_status: 'suspended', username: 'ustoz_ali' });
    expect(patched[0]).toMatchObject({ role: 'teacher', account_status: 'suspended', username: 'ustoz_ali' });
  });

  it('guards CSV export against formula injection', () => {
    const dangerousRow: AdminUserRow = {
      id: 'u-csv',
      first_name: '=CMD()',
      last_name: '',
      display_name: '=HYPERLINK("http://evil")',
      username: 'ali_01',
      email: '+evil@example.com',
      avatar_url: null,
      role: 'student',
      account_status: 'active',
      created_at: '2026-12-10T05:00:00Z',
      last_active_at: null,
      lessons_completed: 4,
      avg_progress: 120,
      active_seconds_30d: 1800,
      courses: [{ id: 'c1', title: '-Matematika' }],
    };

    const rows = usersCsvRows([dangerousRow]);
    expect(rows[0]).toEqual(CSV_HEADER);
    expect(rows[1][0]).toBe('\'=HYPERLINK("http://evil")');
    expect(rows[1][1]).toBe("'@ali_01");
    expect(rows[1][2]).toBe("'+evil@example.com");
    expect(rows[1][7]).toBe("'-Matematika");
    expect(rows[1][9]).toBe('100');
    expect(rows[1][10]).toBe('30');

    const serialized = toCsv(rows);
    expect(serialized).toContain('"\'=HYPERLINK(""http://evil"")"');
  });

  it('enforces UI action gating matching server super_admin & self boundaries', () => {
    const canFor = (role: AppRole) => (p: AdminPermission) => roleHasPermission(role, p);

    expect(assignableRoles(canFor('super_admin'))).toEqual(['student', 'teacher', 'moderator', 'admin', 'super_admin']);
    expect(assignableRoles(canFor('admin'))).toEqual(['student', 'teacher', 'moderator']);
    expect(assignableRoles(canFor('moderator'))).toEqual([]);

    expect(roleChangeBlock(canFor('super_admin'), 'self', { id: 'self', role: 'super_admin' })).toBe('self');
    expect(roleChangeBlock(canFor('admin'), 'me', { id: 'boss', role: 'super_admin' })).toBe('admin_target');
    expect(roleChangeBlock(canFor('admin'), 'me', { id: 'peer', role: 'admin' })).toBe('admin_target');
    expect(roleChangeBlock(canFor('admin'), 'me', { id: 'kid', role: 'student' })).toBeNull();
    expect(roleChangeBlock(canFor('moderator'), 'me', { id: 'kid', role: 'student' })).toBe('no_permission');

    expect(statusChangeBlock(canFor('super_admin'), 'self', { id: 'self', role: 'super_admin' })).toBe('self');
    expect(statusChangeBlock(canFor('admin'), 'me', { id: 'boss', role: 'admin' })).toBe('admin_target');
    expect(statusChangeBlock(canFor('super_admin'), 'me', { id: 'boss', role: 'admin' })).toBeNull();
    expect(statusChangeBlock(canFor('moderator'), 'me', { id: 'kid', role: 'student' })).toBe('no_permission');
  });
});

describe('Permission matrix parity with SQL admin_has_permission', () => {
  it('matches every permission in SQL admin_session_context and CASE logic in admin_has_permission', () => {
    const ctxMatch = migrationSql.match(
      /CREATE OR REPLACE FUNCTION public\.admin_session_context[\s\S]*?v_perms text\[\] := ARRAY\[([\s\S]*?)\];/,
    );
    expect(ctxMatch).not.toBeNull();
    const sqlPerms = [...ctxMatch![1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
    expect(PERMISSIONS.map((p) => p.id).sort()).toEqual(sqlPerms.sort());

    const hasPermMatch = migrationSql.match(
      /CREATE OR REPLACE FUNCTION public\.admin_has_permission[\s\S]*?WHEN 'moderator' THEN p_permission IN \(([\s\S]*?)\)/,
    );
    expect(hasPermMatch).not.toBeNull();
    const sqlModPerms = [...hasPermMatch![1].matchAll(/'([^']+)'/g)].map((m) => m[1]);

    expect(permissionsForRole('super_admin').sort()).toEqual(sqlPerms.sort());
    expect(permissionsForRole('admin').sort()).toEqual(sqlPerms.filter((p) => p !== 'roles.assign_admin').sort());
    expect(permissionsForRole('moderator').sort()).toEqual(sqlModPerms.sort());
    expect(permissionsForRole('teacher')).toEqual([]);
    expect(permissionsForRole('student')).toEqual([]);
    expect(roleHasPermission(null, 'dashboard.view')).toBe(false);
    expect(MATRIX_ROLES).toEqual(['super_admin', 'admin', 'moderator', 'teacher', 'student']);
  });
});

describe('Audit log labels and compact details formatting', () => {
  it('covers every literal audit action emitted in SQL migration', () => {
    const literalActions = [...migrationSql.matchAll(/bilimyol_private\.log_admin\('([a-z0-9_.]+)',/g)]
      .map((m) => m[1]);
    expect(literalActions.length).toBeGreaterThan(10);
    for (const action of literalActions) {
      expect(AUDIT_ACTION_LABELS[action], `Missing Uzbek label for SQL audit action "${action}"`).toBeTruthy();
      expect(auditActionLabel(action)).not.toBe(action);
    }
    for (const op of ['content.insert', 'content.update', 'content.delete']) {
      expect(AUDIT_ACTION_LABELS[op]).toBeTruthy();
    }
    expect(auditActionLabel('custom.unknown')).toBe('custom.unknown');
  });

  it('formats compact details and targets cleanly', () => {
    expect(auditTargetLabel('user')).toBe('Foydalanuvçi');
    expect(auditTargetLabel(null)).toBe('—');
    expect(shortTargetId('12345678-1234-1234-1234-1234567890ab')).toBe('12345678…');
    expect(shortTargetId('course_1')).toBe('course_1');

    expect(formatAuditDetails('user.role', { from: 'student', to: 'teacher' })).toBe('Öquvçi → Ustoz');
    expect(formatAuditDetails('user.username', { from: 'old_u', to: 'new_u' })).toBe('@old_u → @new_u');
    expect(formatAuditDetails('user.status', { status: 'suspended', reason: 'Spam' })).toBe('Bloklangan · Spam');
    expect(formatAuditDetails('group.students_add', { added: 5, requested: 6 })).toBe('Qöşildi: 5 / 6');
    expect(formatAuditDetails('notification.send', { audience_type: 'all', recipients: 120 }))
      .toBe('Barça foydalanuvçilar · 120 ta qabul qiluvçi');
    expect(formatAuditDetails('content.update', { changed: ['a', 'b', 'c', 'd', 'e'] }))
      .toBe('Özgargan: a, b, c, d +1');
    expect(formatAuditDetails('teacher.permissions', { can_create_groups: true, can_add_students: true }))
      .toBe('guruh yaratiş, öquvçi qöşiş');
    expect(formatAuditDetails('org.create', { name: '1-maktab' })).toBe('1-maktab');
    expect(formatAuditDetails('content.delete', {})).toBe('—');
  });
});

describe('adminPlatformService user & audit RPC contracts', () => {
  it('maps listUsers filters to admin_list_users RPC parameters', async () => {
    rpcMock.mockResolvedValueOnce({ data: { total: 1, limit: 25, offset: 0, rows: [] }, error: null });

    await adminPlatformService.listUsers({
      search: ' @ali ',
      role: 'student',
      status: 'active',
      course: 'course_math_01',
      activity: 'active_today',
      joinedFrom: '2026-12-01',
      joinedTo: '2026-12-15',
      sort: 'progress',
      desc: false,
      limit: 25,
      offset: 25,
    });

    expect(rpcMock).toHaveBeenCalledWith('admin_list_users', {
      p_search: '@ali',
      p_role: 'student',
      p_status: 'active',
      p_course: 'course_math_01',
      p_activity: 'active_today',
      p_joined_from: '2026-12-01',
      p_joined_to: '2026-12-15',
      p_sort: 'progress',
      p_desc: false,
      p_limit: 25,
      p_offset: 25,
    });
  });

  it('calls setUserRole, setUserStatus, setUsername, checkUsername, and auditLog with exact RPC params', async () => {
    rpcMock.mockResolvedValueOnce({ data: { success: true, role: 'teacher' }, error: null });
    await expect(adminPlatformService.setUserRole('u1', 'teacher')).resolves.toMatchObject({ success: true, role: 'teacher' });
    expect(rpcMock).toHaveBeenLastCalledWith('admin_update_user_role', { p_user_id: 'u1', p_new_role: 'teacher' });

    rpcMock.mockResolvedValueOnce({ data: { success: true }, error: null });
    await adminPlatformService.setUserStatus('u1', 'suspended', 'Qoida buziş');
    expect(rpcMock).toHaveBeenLastCalledWith('admin_set_user_status', {
      p_user_id: 'u1', p_status: 'suspended', p_reason: 'Qoida buziş',
    });

    rpcMock.mockResolvedValueOnce({ data: { success: true, username: 'new_name' }, error: null });
    await expect(adminPlatformService.setUsername('u1', 'new_name')).resolves.toMatchObject({ username: 'new_name' });
    expect(rpcMock).toHaveBeenLastCalledWith('admin_set_username', { p_user_id: 'u1', p_username: 'new_name' });

    rpcMock.mockResolvedValueOnce({ data: { available: true, normalized: 'aziz_01', reason: null }, error: null });
    await expect(adminPlatformService.checkUsername('aziz_01')).resolves.toEqual({
      available: true, normalized: 'aziz_01', reason: null,
    });
    expect(rpcMock).toHaveBeenLastCalledWith('check_username_available', { p_username: 'aziz_01' });

    rpcMock.mockResolvedValueOnce({ data: { total: 0, rows: [] }, error: null });
    await adminPlatformService.auditLog(25, 50, 'user.');
    expect(rpcMock).toHaveBeenLastCalledWith('admin_list_audit_log', { p_limit: 25, p_offset: 50, p_action: 'user.' });
  });

  it('throws typed AdminApiError when setUserRole returns success:false or RPC rejects', async () => {
    rpcMock.mockResolvedValueOnce({ data: { success: false, code: 'last_super_admin', message: 'Last' }, error: null });
    const roleErr = await adminPlatformService.setUserRole('u1', 'admin').catch((e: unknown) => e);
    expect(roleErr).toBeInstanceOf(AdminApiError);
    expect((roleErr as AdminApiError).code).toBe('last_super_admin');
    expect(adminErrorMessage(roleErr)).toContain('Super Admin');

    rpcMock.mockResolvedValueOnce({ data: null, error: { message: 'username_taken', code: '23505' } });
    const usernameErr = await adminPlatformService.setUsername('u1', 'taken_one').catch((e: unknown) => e);
    expect(usernameErr).toBeInstanceOf(AdminApiError);
    expect((usernameErr as AdminApiError).code).toBe('username_taken');
    expect(adminErrorMessage(usernameErr)).toContain('band');
  });
});

describe('SettingsPage SSR visibility and role highlighting', () => {
  const makeCtx = (role: AppRole): AdminSessionContext => ({
    user_id: 'admin-1',
    role,
    is_staff: true,
    permissions: permissionsForRole(role),
    teacher: null,
  });

  it('hides Audit jurnali tab for moderators and shows it for admins', () => {
    const modCtx = makeCtx('moderator');
    const modHtml = renderToStaticMarkup(
      React.createElement(SettingsPage, {
        ctx: modCtx,
        can: (p) => modCtx.permissions.includes(p),
        navigate: vi.fn(),
        params: new URLSearchParams(),
      }),
    );
    expect(modHtml).toContain('>Rollar va ruxsatlar</button>');
    expect(modHtml).toContain('>Username siyosati</button>');
    expect(modHtml).not.toContain('>Audit jurnali</button>');
    expect(modHtml).toContain('PostgreSQL Row Level Security');

    const adminCtx = makeCtx('admin');
    const adminHtml = renderToStaticMarkup(
      React.createElement(SettingsPage, {
        ctx: adminCtx,
        can: (p) => adminCtx.permissions.includes(p),
        navigate: vi.fn(),
        params: new URLSearchParams(),
      }),
    );
    expect(adminHtml).toContain('>Audit jurnali</button>');
  });

  it('renders Username siyosati, Tizim tabs and UsersPage filter bar cleanly via SSR', () => {
    const adminCtx = makeCtx('super_admin');
    const can = (p: AdminPermission) => adminCtx.permissions.includes(p);

    const usernamesHtml = renderToStaticMarkup(
      React.createElement(SettingsPage, {
        ctx: adminCtx,
        can,
        navigate: vi.fn(),
        params: new URLSearchParams({ tab: 'usernames' }),
      }),
    );
    expect(usernamesHtml).toContain('profiles_username_lower_unique');
    expect(usernamesHtml).toContain('bilimyol*');

    const systemHtml = renderToStaticMarkup(
      React.createElement(SettingsPage, {
        ctx: adminCtx,
        can,
        navigate: vi.fn(),
        params: new URLSearchParams({ tab: 'system' }),
      }),
    );
    expect(systemHtml).toContain('Asia/Tashkent');
    expect(systemHtml).toContain('5 daqiqalik heartbeat');

    const usersHtml = renderToStaticMarkup(
      React.createElement(UsersPage, {
        ctx: adminCtx,
        can,
        navigate: vi.fn(),
        params: new URLSearchParams({ q: '@ali' }),
      }),
    );
    expect(usersHtml).toContain('Foydalanuvçilar');
    expect(usersHtml).toContain('Faqat @username böyiça qidirilmoqda');
    expect(usersHtml).toContain('Filtrlarni tozalaş');
  });
});
