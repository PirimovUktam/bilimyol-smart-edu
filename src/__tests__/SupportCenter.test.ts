import { describe, expect, it } from 'vitest';
import { FAQ_CATEGORIES, FAQ_ITEMS, filterFaqItems } from '@/features/help/faqCatalog';
import {
  SUPPORT_CATEGORIES,
  SUPPORT_CATEGORY_META,
  SUPPORT_STATUSES,
  SUPPORT_STATUS_META,
  supportErrorMessage,
  validateSupportTicketDraft,
} from '@/features/help/supportService';
import { ALL_SECTIONS, canOpen, findItem } from '@/features/admin-platform/navigation';
import { NOTIFICATION_KIND_LABELS } from '@/features/admin-platform/i18n';
import { NOTIFICATION_KIND_TONES } from '@/features/admin-platform/pages/notifications/notificationsModel';
import type { AdminSessionContext } from '@/features/admin-platform/types';

describe('Support Center (FAQ, Validation, Notifications & Admin Inbox Navigation)', () => {
  it('covers all 6 subjects in FAQ with Uzbek new-alphabet + Russian parity', () => {
    expect(FAQ_ITEMS.length).toBeGreaterThanOrEqual(12);
    const subjectsFaq = FAQ_ITEMS.find((item) => item.id === 'subjects')!;
    expect(subjectsFaq).toBeDefined();
    for (const kw of ['Matematika', 'Fizika', 'Ingliz', 'Turk', 'Kompyuter', 'Mantiq']) {
      expect(subjectsFaq.aUz).toContain(kw);
    }
    for (const item of FAQ_ITEMS) {
      expect(item.qUz.trim().length).toBeGreaterThan(8);
      expect(item.qRu.trim().length).toBeGreaterThan(8);
      expect(item.aUz.trim().length).toBeGreaterThan(20);
      expect(item.aRu.trim().length).toBeGreaterThan(20);
      // Enforce new Uzbek alphabet (no o'/g' legacy apostrophes or sh/ch typos)
      expect(item.qUz).not.toMatch(/[oOgG]['‘’`ʻ]/);
      expect(item.aUz).not.toMatch(/[oOgG]['‘’`ʻ]/);
      expect(item.aUz).not.toMatch(/\b(boshqa|bosishda|yozish)\b/i);
    }
    expect(FAQ_CATEGORIES.map((c) => c.id)).toContain('technical');
  });

  it('filters FAQ accurately by category and multi-word query in both languages', () => {
    const labMatchesUz = filterFaqItems('fizika laboratoriya', 'all', 'uz');
    expect(labMatchesUz.some((item) => item.id === 'virtual_labs')).toBe(true);

    const passwordMatchesRu = filterFaqItems('забыл пароль', 'account', 'ru');
    expect(passwordMatchesRu.some((item) => item.id === 'password_reset')).toBe(true);

    const noMatches = filterFaqItems('xyz_no_such_topic_999', 'all', 'uz');
    expect(noMatches).toHaveLength(0);
  });

  it('validates support ticket drafts and maps server error codes cleanly', () => {
    expect(validateSupportTicketDraft('ab', '1234', 'uz')).toEqual({
      subject: expect.stringContaining('3'),
      body: expect.stringContaining('5'),
    });
    expect(validateSupportTicketDraft('Fizika lab muammo', '7-qadamdagi laboratoriya yuklanmadi.', 'uz')).toEqual({});
    expect(validateSupportTicketDraft('ab', '1234', 'ru').subject).toContain('3');

    expect(supportErrorMessage(new Error('rate_limited'), 'uz')).toContain('juda köp');
    expect(supportErrorMessage(new Error('invalid_input:ticket_closed'), 'uz')).toContain('yopilgan');
    expect(supportErrorMessage(new Error('invalid_input:app_context_too_large'), 'uz')).toContain('4 KB');
    expect(supportErrorMessage(new Error('invalid_input:course_id'), 'ru')).toContain('идентификатор');
    expect(supportErrorMessage(new Error('forbidden'), 'ru')).toContain('активный аккаунт');
    expect(supportErrorMessage(new Error('unavailable'), 'uz')).toContain('Telegram');

    for (const cat of SUPPORT_CATEGORIES) {
      expect(SUPPORT_CATEGORY_META[cat].uz.length).toBeGreaterThan(2);
      expect(SUPPORT_CATEGORY_META[cat].ru.length).toBeGreaterThan(2);
    }
    for (const st of SUPPORT_STATUSES) {
      expect(SUPPORT_STATUS_META[st].uz.length).toBeGreaterThan(2);
      expect(SUPPORT_STATUS_META[st].ru.length).toBeGreaterThan(2);
    }
  });

  it('registers support_reply notification metadata cleanly without altering broadcast composer', () => {
    expect(NOTIFICATION_KIND_LABELS.support_reply).toBe('Yordam javobi');
    expect(NOTIFICATION_KIND_TONES.support_reply).toBe('green');
  });

  it('exposes the support inbox in Admin navigation for staff roles only', () => {
    expect(ALL_SECTIONS).toContain('support');
    const navItem = findItem('support')!;
    expect(navItem).toBeDefined();

    const adminCtx: AdminSessionContext = {
      user_id: 'u-admin',
      role: 'super_admin',
      is_staff: true,
      permissions: ['dashboard.view', 'notifications.view', 'notifications.send'],
      teacher: null,
    };
    const modCtx: AdminSessionContext = {
      user_id: 'u-mod',
      role: 'moderator',
      is_staff: true,
      permissions: ['dashboard.view', 'notifications.view'],
      teacher: null,
    };
    const teacherCtx: AdminSessionContext = {
      user_id: 'u-teacher',
      role: 'teacher',
      is_staff: false,
      permissions: [],
      teacher: { can_create_groups: true, can_add_students: true, can_manage_assignments: true, organization_id: null },
    };

    expect(canOpen(navItem, adminCtx)).toBe(true);
    expect(canOpen(navItem, modCtx)).toBe(true);
    expect(canOpen(navItem, teacherCtx)).toBe(false);
  });
});
