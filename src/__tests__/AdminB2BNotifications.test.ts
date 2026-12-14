import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MyNotification } from '@/features/admin-platform/types';
import {
  activeShare, b2bAccess, cleanAssignment, cleanGroup, cleanOrganization, completionLabel,
  completionPercent, groupActivityPoints, hasErrors, isoToLocalInput, isOverdue, localInputToIso,
  parseUsernames, validateAssignment, validateGroup, validateOrganization,
} from '@/features/admin-platform/pages/b2b/b2bModel';
import {
  audienceNeedsTarget, audienceQueryKey, BODY_MAX, BODY_MIN, charCounter, cleanBroadcast,
  confirmWordFor, readRate, SEND_ALL_CONFIRM, TITLE_MAX, TITLE_MIN, validateBroadcast,
} from '@/features/admin-platform/pages/notifications/notificationsModel';
import {
  badgeLabel, createFeedStore, FEED_LIMIT, feedReducer, initialFeed, POLL_INTERVAL_MS,
  shouldPoll, unreadIds, type FeedApi,
} from '@/features/notifications/notificationFeed';
import { adminErrorMessage } from '@/features/admin-platform/i18n';

const backend = vi.hoisted(() => ({
  configured: true,
  demo: false,
  rpc: vi.fn(),
}));

vi.mock('@/core/config/supabase', () => ({
  get isSupabaseConfigured() { return backend.configured; },
  supabase: { rpc: backend.rpc },
}));

vi.mock('@/core/runtime/demoRuntime', () => ({
  isDemoRuntimeActive: () => backend.demo,
}));

import { AdminApiError, adminPlatformService, isBackendAvailable } from '@/features/admin-platform/adminPlatformService';

beforeEach(() => {
  vi.resetAllMocks();
  backend.configured = true;
  backend.demo = false;
});

afterEach(() => {
  vi.restoreAllMocks();
});

// ---------------------------------------------------------------------------
// 1. b2bModel.ts
// ---------------------------------------------------------------------------

describe('b2bModel', () => {
  it('validates and cleans organizations', () => {
    expect(hasErrors(validateOrganization({ name: 'A' }))).toBe(true);
    expect(validateOrganization({ name: 'X'.repeat(121) }).name).toBeTruthy();
    expect(validateOrganization({ name: '15-maktab', contact_email: 'not-an-email' }).contact_email).toBeTruthy();
    expect(hasErrors(validateOrganization({ name: '15-maktab', contact_email: 'info@maktab.uz' }))).toBe(false);

    expect(cleanOrganization({
      name: '  15-maktab  ',
      kind: 'school',
      region: '  Toşkent  ',
      address: '   ',
      contact_name: '',
      contact_phone: ' +998901234567 ',
      contact_email: ' info@maktab.uz ',
    })).toEqual({
      name: '15-maktab',
      kind: 'school',
      region: 'Toşkent',
      address: null,
      contact_name: null,
      contact_phone: '+998901234567',
      contact_email: 'info@maktab.uz',
      status: 'active',
    });
  });

  it('validates groups and strips organization_id for teachers', () => {
    expect(validateGroup({ name: 'A', kind: 'class' }).name).toBeTruthy();
    expect(validateGroup({ name: '11-A', kind: 'class', grade: 'x'.repeat(21) }).grade).toBeTruthy();
    expect(validateGroup({ name: '11-A', kind: 'class', description: 'd'.repeat(501) }).description).toBeTruthy();
    expect(hasErrors(validateGroup({ name: '11-A sinf', kind: 'class', grade: '11-A' }))).toBe(false);

    const raw = {
      name: ' 11-A sinf ',
      kind: 'class' as const,
      grade: ' 11-A ',
      organization_id: 'org-1',
      course_id: 'course_physics_01',
      description: '  ',
    };
    expect(cleanGroup(raw, { staff: true })).toEqual({
      name: '11-A sinf',
      kind: 'class',
      grade: '11-A',
      organization_id: 'org-1',
      course_id: 'course_physics_01',
      description: null,
      status: 'active',
    });
    const teacherPayload = cleanGroup(raw, { staff: false });
    expect(teacherPayload).not.toHaveProperty('organization_id');
  });

  it('validates and cleans assignments + Tashkent datetime conversion', () => {
    const emptyErrs = validateAssignment({ group_id: '', title: 'A', due_at: 'bad-date', description: 'd'.repeat(2001) });
    expect(emptyErrs.group_id).toBeTruthy();
    expect(emptyErrs.title).toBeTruthy();
    expect(emptyErrs.due_at).toBeTruthy();
    expect(emptyErrs.description).toBeTruthy();

    const iso = localInputToIso('2026-12-20T18:00');
    expect(iso).toBe('2026-12-20T13:00:00.000Z');
    expect(isoToLocalInput(iso)).toBe('2026-12-20T18:00');
    expect(localInputToIso('')).toBeNull();
    expect(localInputToIso('not-a-date')).toBeNull();
    expect(isoToLocalInput('not-a-date')).toBe('');

    expect(isOverdue('2026-12-19T12:00:00.000Z', new Date('2026-12-20T00:00:00.000Z'))).toBe(true);
    expect(isOverdue('2026-12-21T12:00:00.000Z', new Date('2026-12-20T00:00:00.000Z'))).toBe(false);
    expect(isOverdue(null)).toBe(false);

    expect(cleanAssignment({
      id: 'asg-1',
      group_id: 'grp-1',
      title: '  3-bob darsi  ',
      description: '  ',
      course_id: 'course_math_01',
      lesson_id: '',
      due_at: iso,
    })).toEqual({
      id: 'asg-1',
      group_id: 'grp-1',
      title: '3-bob darsi',
      description: null,
      course_id: 'course_math_01',
      lesson_id: null,
      due_at: '2026-12-20T13:00:00.000Z',
      status: 'active',
    });
  });

  it('computes completion metrics, active shares, and activity chart points', () => {
    expect(completionPercent(null, 20)).toBeNull();
    expect(completionPercent(5, 0)).toBeNull();
    expect(completionPercent(15, 20)).toBe(75);
    expect(completionPercent(25, 20)).toBe(100);

    expect(completionLabel(null, 20)).toBe('—');
    expect(completionLabel(4, 20)).toBe('4/20');

    expect(activeShare(0, 0)).toBe(0);
    expect(activeShare(7, 10)).toBe(70);
    expect(activeShare(12, 10)).toBe(100);

    const points = groupActivityPoints({
      activity_14d: [{ date: '2026-12-15', active_users: 8, active_seconds: 3600 }],
    });
    expect(points).toEqual([{
      label: '15-dek',
      fullLabel: '15-dek, 2026',
      values: { active_users: 8, active_seconds: 3600 },
    }]);
  });

  it('parses, normalizes, deduplicates, and filters bulk usernames', () => {
    const parsed = parseUsernames(' @Ali_01, madina_k\n@ali_01; ab; bad-handle; VALID_USER_99 ');
    expect(parsed).toEqual({
      valid: ['ali_01', 'madina_k', 'valid_user_99'],
      invalid: ['ab', 'bad-handle'],
      duplicates: 1,
    });

    const capped = parseUsernames('user_1 user_2 user_3', 2);
    expect(capped.valid).toEqual(['user_1', 'user_2']);
    expect(capped.invalid).toEqual(['user_3']);
  });

  it('derives B2B UI access flags accurately by role and teacher capabilities', () => {
    const admin = b2bAccess(
      { role: 'admin', teacher: null },
      (p) => ['groups.view', 'groups.manage', 'orgs.manage', 'roles.assign', 'users.view'].includes(p),
    );
    expect(admin).toMatchObject({
      staff: true,
      teacher: false,
      canManageGroups: true,
      canCreateGroup: true,
      canAddStudents: true,
      canManageAssignments: true,
      canManageOrgs: true,
      canManageTeachers: true,
      canAssignRoles: true,
    });

    const moderator = b2bAccess(
      { role: 'moderator', teacher: null },
      (p) => ['groups.view', 'users.view'].includes(p),
    );
    expect(moderator).toMatchObject({
      staff: true,
      canView: true,
      canManageGroups: false,
      canCreateGroup: false,
      canManageOrgs: false,
      canAssignRoles: false,
    });

    const teacher = b2bAccess(
      {
        role: 'teacher',
        teacher: {
          can_create_groups: true,
          can_add_students: true,
          can_manage_assignments: false,
          organization_id: 'org-1',
        },
      },
      () => false,
    );
    expect(teacher).toMatchObject({
      staff: false,
      teacher: true,
      canView: true,
      canManageGroups: false,
      canCreateGroup: true,
      canAddStudents: true,
      canManageAssignments: false,
      canManageOrgs: false,
      canManageTeachers: false,
      canFindUsers: true,
    });
  });
});

// ---------------------------------------------------------------------------
// 2. notificationsModel.ts
// ---------------------------------------------------------------------------

describe('notificationsModel', () => {
  it('calculates trimmed character counters', () => {
    const c = charCounter('  Salom  ', TITLE_MIN, TITLE_MAX);
    expect(c).toEqual({
      length: 5,
      max: TITLE_MAX,
      remaining: TITLE_MAX - 5,
      over: false,
      under: false,
      label: `5/${TITLE_MAX}`,
    });
    expect(charCounter('  ab  ', TITLE_MIN, TITLE_MAX).under).toBe(true);
    expect(charCounter('x'.repeat(BODY_MAX + 1), BODY_MIN, BODY_MAX).over).toBe(true);
  });

  it('validates broadcast inputs and cleans audience_id', () => {
    const errs = validateBroadcast({
      title: 'Hi',
      body: '   ',
      kind: 'news',
      audience_type: 'organization',
      audience_id: null,
    });
    expect(errs.title).toBeTruthy();
    expect(errs.body).toBeTruthy();
    expect(errs.audience).toContain('Taşkilotni');

    const groupErrs = validateBroadcast({
      title: 'Yangi dars',
      body: 'Batafsil profil sahifasida.',
      kind: 'course_update',
      audience_type: 'group',
      audience_id: '',
    });
    expect(groupErrs.audience).toContain('Guruhni');

    expect(cleanBroadcast({
      title: '  Yangilik  ',
      body: '  Matn  ',
      kind: 'news',
      audience_type: 'students',
      audience_id: 'stale-org-id',
    })).toEqual({
      title: 'Yangilik',
      body: 'Matn',
      kind: 'news',
      audience_type: 'students',
      audience_id: null,
    });

    expect(cleanBroadcast({
      title: 'Guruh e’loni',
      body: 'Ertaga dars bor',
      kind: 'announcement',
      audience_type: 'group',
      audience_id: 'grp-42',
    }).audience_id).toBe('grp-42');
  });

  it('handles confirmation word, audience keys, and read rate', () => {
    expect(audienceNeedsTarget('organization')).toBe(true);
    expect(audienceNeedsTarget('group')).toBe(true);
    expect(audienceNeedsTarget('all')).toBe(false);

    expect(confirmWordFor('all')).toBe(SEND_ALL_CONFIRM);
    expect(confirmWordFor('students')).toBeUndefined();
    expect(confirmWordFor('group')).toBeUndefined();

    expect(audienceQueryKey('all', null)).toBe('all');
    expect(audienceQueryKey('organization', '')).toBeNull();
    expect(audienceQueryKey('organization', 'org-1')).toBe('organization:org-1');
    expect(audienceQueryKey('group', 'grp-9')).toBe('group:grp-9');

    expect(readRate(0, 0)).toBe(0);
    expect(readRate(3, 4)).toBe(75);
    expect(readRate(15, 10)).toBe(100);
  });
});

// ---------------------------------------------------------------------------
// 3. notificationFeed.ts
// ---------------------------------------------------------------------------

const sampleRows: MyNotification[] = [
  { id: 101, title: 'Yangilik', body: 'Matn 1', kind: 'news', created_at: '2026-12-14T10:00:00Z', read_at: null },
  { id: 102, title: 'E’lon', body: 'Matn 2', kind: 'announcement', created_at: '2026-12-14T09:00:00Z', read_at: null },
  { id: 103, title: 'Tizim', body: 'Matn 3', kind: 'system', created_at: '2026-12-13T09:00:00Z', read_at: '2026-12-13T10:00:00Z' },
];

describe('notificationFeed', () => {
  it('reduces loaded, failed, single markRead, and markAll states accurately', () => {
    let state = feedReducer(initialFeed, { type: 'reset', userId: 'u-1' });
    state = feedReducer(state, { type: 'failed' });
    expect(state.status).toBe('hidden');

    state = feedReducer(state, { type: 'loaded', unread: 5, rows: sampleRows });
    expect(state.status).toBe('ready');
    expect(state.unread).toBe(5);
    expect(unreadIds(state)).toEqual([101, 102]);

    // Transient poll failure preserves already-loaded state
    expect(feedReducer(state, { type: 'failed' })).toBe(state);

    // Single markRead decrements by 1; repeating on already-read item does not decrement again
    const afterOne = feedReducer(state, { type: 'markRead', ids: [101], at: '2026-12-14T11:00:00Z' });
    expect(afterOne.unread).toBe(4);
    expect(afterOne.rows[0].read_at).toBe('2026-12-14T11:00:00Z');
    const afterRepeat = feedReducer(afterOne, { type: 'markRead', ids: [101], at: '2026-12-14T11:01:00Z' });
    expect(afterRepeat.unread).toBe(4);

    // Mark-all clears unread even beyond the loaded page
    const afterAll = feedReducer(afterOne, { type: 'markRead', at: '2026-12-14T11:05:00Z' });
    expect(afterAll.unread).toBe(0);
    expect(afterAll.rows.every((r) => Boolean(r.read_at))).toBe(true);
  });

  it('formats badge labels and guards polling strictly on visibility + backend + user', () => {
    expect(POLL_INTERVAL_MS).toBe(120_000);
    expect(badgeLabel(0)).toBeNull();
    expect(badgeLabel(1)).toBe('1');
    expect(badgeLabel(9)).toBe('9');
    expect(badgeLabel(10)).toBe('9+');

    expect(shouldPoll({ visible: true, backend: true, userId: 'u-1' })).toBe(true);
    expect(shouldPoll({ visible: false, backend: true, userId: 'u-1' })).toBe(false);
    expect(shouldPoll({ visible: true, backend: false, userId: 'u-1' })).toBe(false);
    expect(shouldPoll({ visible: true, backend: true, userId: null })).toBe(false);
  });

  it('manages store refresh, optimistic markRead, rollback on error, and user switch race safety', async () => {
    let available = true;
    const api: FeedApi = {
      myNotifications: vi.fn().mockResolvedValue({ unread: 2, rows: sampleRows }),
      markNotificationsRead: vi.fn().mockResolvedValue({ updated: 1 }),
      isBackendAvailable: () => available,
    };
    const store = createFeedStore(api);
    const listener = vi.fn();
    const unsub = store.subscribe(listener);

    // No-op before user is set
    await store.refresh();
    expect(api.myNotifications).not.toHaveBeenCalled();

    store.setUser('u-1');
    await store.refresh();
    expect(api.myNotifications).toHaveBeenCalledWith(FEED_LIMIT);
    expect(store.getState()).toMatchObject({ status: 'ready', unread: 2, userId: 'u-1' });

    // Optimistic mark single read + rollback on server error
    vi.mocked(api.markNotificationsRead).mockRejectedValueOnce(new Error('network'));
    await store.markRead([101]);
    expect(store.getState().unread).toBe(2);
    expect(store.getState().rows[0].read_at).toBeNull();

    // Successful mark all read
    await store.markRead();
    expect(api.markNotificationsRead).toHaveBeenLastCalledWith(undefined);
    expect(store.getState().unread).toBe(0);

    // No-op mark all when unread is already 0
    const callsBefore = vi.mocked(api.markNotificationsRead).mock.calls.length;
    await store.markRead();
    expect(vi.mocked(api.markNotificationsRead).mock.calls.length).toBe(callsBefore);

    // Stale refresh discarded after user switches
    let resolveStale!: (v: { unread: number; rows: MyNotification[] }) => void;
    vi.mocked(api.myNotifications).mockReturnValueOnce(new Promise((r) => { resolveStale = r; }));
    const pending = store.refresh();
    store.setUser('u-2');
    resolveStale({ unread: 9, rows: sampleRows });
    await pending;
    expect(store.getState()).toMatchObject({ status: 'hidden', unread: 0, userId: 'u-2' });

    // Backend unavailable skips calls
    available = false;
    await store.refresh();
    expect(store.getState().status).toBe('hidden');
    unsub();
  });
});

// ---------------------------------------------------------------------------
// 4. Mocked adminPlatformService RPC contract tests
// ---------------------------------------------------------------------------

describe('adminPlatformService B2B & Notifications RPCs', () => {
  it('calls saveOrganization and maps duplicate_name error', async () => {
    backend.rpc.mockResolvedValueOnce({ data: { success: true, id: 'org-1' }, error: null });
    const saved = await adminPlatformService.saveOrganization(cleanOrganization({ name: '  15-maktab  ', kind: 'school' }));
    expect(backend.rpc).toHaveBeenCalledWith('admin_save_organization', {
      p_payload: {
        name: '15-maktab',
        kind: 'school',
        region: null,
        address: null,
        contact_name: null,
        contact_phone: null,
        contact_email: null,
        status: 'active',
      },
    });
    expect(saved).toEqual({ success: true, id: 'org-1' });

    backend.rpc.mockResolvedValueOnce({ data: null, error: { message: 'duplicate_name' } });
    await expect(adminPlatformService.saveOrganization({ name: '15-maktab' }))
      .rejects.toMatchObject({ name: 'AdminApiError', code: 'duplicate_name' });
  });

  it('calls saveGroup with cleaned payload', async () => {
    backend.rpc.mockResolvedValueOnce({ data: { success: true, id: 'grp-1' }, error: null });
    const res = await adminPlatformService.saveGroup(cleanGroup(
      { name: '11-A', kind: 'class', grade: '11-A', organization_id: 'org-1', course_id: 'course_physics_01' },
      { staff: true },
    ));
    expect(backend.rpc).toHaveBeenCalledWith('admin_save_group', {
      p_payload: {
        name: '11-A',
        kind: 'class',
        grade: '11-A',
        organization_id: 'org-1',
        course_id: 'course_physics_01',
        description: null,
        status: 'active',
      },
    });
    expect(res.id).toBe('grp-1');
  });

  it('calls addGroupStudents in a single RPC and maps group_archived', async () => {
    backend.rpc.mockResolvedValueOnce({ data: { success: true, added: 2, skipped: 1 }, error: null });
    const res = await adminPlatformService.addGroupStudents('grp-1', ['u-1', 'u-2', 'u-3']);
    expect(backend.rpc).toHaveBeenCalledTimes(1);
    expect(backend.rpc).toHaveBeenCalledWith('admin_add_group_students', {
      p_group: 'grp-1',
      p_user_ids: ['u-1', 'u-2', 'u-3'],
    });
    expect(res).toEqual({ success: true, added: 2, skipped: 1 });

    backend.rpc.mockResolvedValueOnce({ data: null, error: { message: 'group_archived' } });
    await expect(adminPlatformService.addGroupStudents('grp-1', ['u-1']))
      .rejects.toMatchObject({ code: 'group_archived' });
  });

  it('calls sendBroadcast as a single RPC and handles rate_limited & empty_audience', async () => {
    const payload = cleanBroadcast({
      title: '  Yangi kurs  ',
      body: '  Fizika kursi yangilandi.  ',
      kind: 'course_update',
      audience_type: 'all',
      audience_id: 'ignored',
    });
    backend.rpc.mockResolvedValueOnce({ data: { success: true, id: 'bc-1', recipients: 120 }, error: null });
    const sent = await adminPlatformService.sendBroadcast(payload);
    expect(backend.rpc).toHaveBeenCalledTimes(1);
    expect(backend.rpc).toHaveBeenCalledWith('admin_send_broadcast', {
      p_payload: {
        title: 'Yangi kurs',
        body: 'Fizika kursi yangilandi.',
        kind: 'course_update',
        audience_type: 'all',
        audience_id: null,
      },
    });
    expect(sent).toEqual({ success: true, id: 'bc-1', recipients: 120 });

    backend.rpc.mockResolvedValueOnce({ data: null, error: { message: 'rate_limited' } });
    const rateErr = await adminPlatformService.sendBroadcast(payload).catch((e) => e);
    expect(rateErr).toBeInstanceOf(AdminApiError);
    expect(rateErr.code).toBe('rate_limited');
    expect(adminErrorMessage(rateErr)).toContain('Bir soatdan keyin');

    backend.rpc.mockResolvedValueOnce({ data: null, error: { message: 'empty_audience' } });
    const emptyErr = await adminPlatformService.sendBroadcast(payload).catch((e) => e);
    expect(emptyErr).toBeInstanceOf(AdminApiError);
    expect(emptyErr.code).toBe('empty_audience');
    expect(adminErrorMessage(emptyErr)).toContain('faol foydalanuvçi yöq');
  });

  it('calls myNotifications and markNotificationsRead with ids or null', async () => {
    backend.rpc.mockResolvedValueOnce({ data: { unread: 2, rows: sampleRows }, error: null });
    const feed = await adminPlatformService.myNotifications(20);
    expect(backend.rpc).toHaveBeenCalledWith('my_notifications', { p_limit: 20 });
    expect(feed.unread).toBe(2);
    expect(feed.rows).toHaveLength(3);

    backend.rpc.mockResolvedValueOnce({ data: { updated: 1 }, error: null });
    await adminPlatformService.markNotificationsRead([101]);
    expect(backend.rpc).toHaveBeenCalledWith('mark_notifications_read', { p_ids: [101] });

    backend.rpc.mockResolvedValueOnce({ data: { updated: 2 }, error: null });
    await adminPlatformService.markNotificationsRead();
    expect(backend.rpc).toHaveBeenCalledWith('mark_notifications_read', { p_ids: null });

    backend.rpc.mockResolvedValueOnce({ data: { updated: 2 }, error: null });
    await adminPlatformService.markNotificationsRead([]);
    expect(backend.rpc).toHaveBeenCalledWith('mark_notifications_read', { p_ids: null });
  });

  it('reports unavailable when demo mode is active or supabase is unconfigured', async () => {
    backend.demo = true;
    expect(isBackendAvailable()).toBe(false);
    await expect(adminPlatformService.myNotifications(20))
      .rejects.toMatchObject({ name: 'AdminApiError', code: 'unavailable' });

    backend.demo = false;
    backend.configured = false;
    expect(isBackendAvailable()).toBe(false);
    await expect(adminPlatformService.saveOrganization({ name: 'Test' }))
      .rejects.toMatchObject({ name: 'AdminApiError', code: 'unavailable' });
    expect(backend.rpc).not.toHaveBeenCalled();
  });
});
