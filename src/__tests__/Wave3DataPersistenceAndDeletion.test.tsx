import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('zustand', async (importOriginal) => {
  const actual = await importOriginal<typeof import('zustand')>();
  const ReactMod = await import('react');
  return {
    ...actual,
    create: ((createState: Parameters<typeof actual.create>[0]) => {
      if (!createState) return actual.create;
      const api = actual.create(createState);
      return Object.assign(
        (selector: (state: unknown) => unknown = (state) => state) =>
          ReactMod.useSyncExternalStore(
            api.subscribe,
            () => selector(api.getState()),
            () => selector(api.getState()),
          ),
        api,
      );
    }) as typeof actual.create,
  };
});

vi.mock('@/core/config/supabase', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/core/config/supabase')>();
  return {
    ...actual,
    isSupabaseConfigured: true,
  };
});

const mockAuthState = {
  user: { id: 'user_wave3_01', email: 'wave3@bilimyol.uz', app_metadata: { provider: 'email' }, identities: [] },
  session: { user: { id: 'user_wave3_01' }, access_token: 'tok' },
  profile: {
    id: 'user_wave3_01',
    firstName: 'Ali',
    lastName: 'Karimov',
    username: 'ali_karimov',
    email: 'wave3@bilimyol.uz',
    role: 'student' as const,
    accountStatus: 'active' as const,
  },
  isLoading: false,
  isDemoMode: false,
  isPasswordRecovery: false,
  suspendedMessage: null,
  clearSuspendedMessage: vi.fn(),
  authLinkError: null,
  clearAuthLinkError: vi.fn(),
  authLinkStatus: null,
  clearAuthLinkStatus: vi.fn(),
  signIn: vi.fn(),
  signUp: vi.fn(),
  sendPhoneOtp: vi.fn(),
  verifyPhoneOtp: vi.fn(),
  signInWithGoogle: vi.fn(),
  signOut: vi.fn().mockResolvedValue(undefined),
  deleteAccount: vi.fn().mockResolvedValue({ error: null }),
  resetPassword: vi.fn().mockResolvedValue({ error: null }),
  resendConfirmation: vi.fn().mockResolvedValue({ error: null }),
  updatePassword: vi.fn().mockResolvedValue({ error: null }),
  updateProfile: vi.fn().mockResolvedValue({ error: null }),
  refreshProfile: vi.fn().mockResolvedValue(null),
  setDemoUser: vi.fn(),
};

vi.mock('@/core/context/AuthContext', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/core/context/AuthContext')>();
  return {
    ...actual,
    useAuth: () => mockAuthState,
  };
});

import { supabase } from '@/core/config/supabase';
import { loadEnglish, loadRussian } from '@/core/locales/messages';
import { usePreferences } from '@/core/preferences/preferences';
import { setDemoRuntimeActive } from '@/core/runtime/demoRuntime';
import {
  clearLocalLearnerCaches,
  mergeFlashcardSrsMaps,
  normalizeFlashcardSrsEntry,
  SupabaseLearnerRepository,
} from '@/data/repositories/SupabaseLearnerRepository';
import { LegalPageView } from '@/features/legal/LegalPageView';
import { ProfileView } from '@/features/profile/ProfileView';
import type { LearnerProfile } from '@/domain/entities/LearnerProfile';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (key: string) => map.get(key) ?? null,
    key: (index: number) => Array.from(map.keys())[index] ?? null,
    removeItem: (key: string) => {
      map.delete(key);
    },
    setItem: (key: string, value: string) => {
      map.set(key, value);
    },
  };
}

function makeQueryChain(result: { data: unknown; error: unknown }) {
  const chain: Record<string, unknown> = {};
  const self = () => chain;
  chain.select = vi.fn(self);
  chain.eq = vi.fn(self);
  chain.in = vi.fn(self);
  chain.maybeSingle = vi.fn(() => Promise.resolve(result));
  chain.single = vi.fn(() => Promise.resolve(result));
  chain.then = (resolve: (val: unknown) => unknown, reject?: (err: unknown) => unknown) =>
    Promise.resolve(result).then(resolve, reject);
  return chain;
}

describe('Wave 3 — Flashcard SRS Supabase Persistence & Offline Fallback', () => {
  beforeEach(async () => {
    await Promise.all([loadRussian(), loadEnglish()]);
    await usePreferences.getState().setLanguage('uz', false);
    setDemoRuntimeActive(false);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    setDemoRuntimeActive(false);
    mockAuthState.isDemoMode = false;
  });

  it('normalizes both Web and Flutter SRS JSON payloads consistently', () => {
    const webEntry = normalizeFlashcardSrsEntry('fc_web_1', {
      cardId: 'fc_web_1',
      status: 'remembered',
      bucket: 'review',
      reviewCount: 2,
      intervalDays: 3,
      lastReviewedAt: '2026-12-29T10:00:00.000Z',
      nextReviewAt: '2027-01-01T10:00:00.000Z',
    });
    expect(webEntry).toEqual({
      cardId: 'fc_web_1',
      status: 'remembered',
      bucket: 'review',
      reviewCount: 2,
      intervalDays: 3,
      lastReviewedAt: '2026-12-29T10:00:00.000Z',
      nextReviewAt: '2027-01-01T10:00:00.000Z',
    });

    // Flutter-written payload uses intervalBucket & nextReviewBucket instead of intervalDays & bucket
    const flutterEntry = normalizeFlashcardSrsEntry('fc_mob_1', {
      status: 'remembered',
      reviewCount: 3,
      intervalBucket: 3,
      lastReviewedAt: '2026-12-29T10:00:00.000Z',
      nextReviewBucket: 'mastered',
      nextReviewAt: '2027-01-05T10:00:00.000Z',
    });
    expect(flutterEntry).toEqual({
      cardId: 'fc_mob_1',
      status: 'remembered',
      bucket: 'mastered',
      reviewCount: 3,
      intervalDays: 7,
      lastReviewedAt: '2026-12-29T10:00:00.000Z',
      nextReviewAt: '2027-01-05T10:00:00.000Z',
    });

    expect(normalizeFlashcardSrsEntry('bad', null)).toBeNull();
    expect(normalizeFlashcardSrsEntry('bad', [])).toBeNull();
  });

  it('loads SRS from Supabase learner_flashcard_srs when online and updates offline localStorage cache', async () => {
    const localStorageMock = createMemoryStorage();
    vi.stubGlobal('window', { localStorage: localStorageMock });

    vi.spyOn(supabase.auth, 'getUser').mockResolvedValue({
      data: { user: { id: 'online_srs_user', email: 'srs@bilimyol.uz', user_metadata: {} } as never },
      error: null,
    });

    const fromSpy = vi.spyOn(supabase, 'from').mockImplementation((table: string) => {
      if (table === 'profiles') {
        return makeQueryChain({
          data: {
            id: 'online_srs_user',
            first_name: 'Sardor',
            last_name: '',
            email: 'srs@bilimyol.uz',
            role: 'student',
            account_status: 'active',
          },
          error: null,
        }) as never;
      }
      if (table === 'learner_profiles') {
        return makeQueryChain({ data: { selected_course_id: 'course_eng_01', goal: 'mastery', daily_minutes: 15 }, error: null }) as never;
      }
      if (table === 'gamification_profiles') {
        return makeQueryChain({ data: { xp: 40, streak_days: 2, last_activity_date: '2026-12-29' }, error: null }) as never;
      }
      if (table === 'learner_flashcard_srs') {
        return makeQueryChain({
          data: [
            {
              course_id: 'course_eng_01',
              card_id: 'fc_remote_1',
              state: {
                cardId: 'fc_remote_1',
                status: 'remembered',
                bucket: 'review',
                reviewCount: 2,
                intervalDays: 3,
                lastReviewedAt: '2026-12-29T09:00:00.000Z',
                nextReviewAt: '2027-01-01T09:00:00.000Z',
              },
            },
          ],
          error: null,
        }) as never;
      }
      return makeQueryChain({ data: [], error: null }) as never;
    });

    const repo = new SupabaseLearnerRepository();
    const profile = await repo.getProfile();

    expect(fromSpy).toHaveBeenCalledWith('learner_flashcard_srs');
    expect(profile.flashcardSrsByCourse?.['course_eng_01']?.['fc_remote_1']).toMatchObject({
      cardId: 'fc_remote_1',
      status: 'remembered',
      bucket: 'review',
      intervalDays: 3,
    });

    const cached = JSON.parse(localStorageMock.getItem('bilimyol_srs:online_srs_user') ?? '{}') as Record<
      string,
      Record<string, { status?: string }>
    >;
    expect(cached['course_eng_01']?.['fc_remote_1']?.status).toBe('remembered');
  });

  it('upserts flashcard SRS to Supabase learner_flashcard_srs when online and falls back to offline cache on error', async () => {
    const localStorageMock = createMemoryStorage();
    vi.stubGlobal('window', { localStorage: localStorageMock });

    const repo = new SupabaseLearnerRepository();
    const baseProfile: LearnerProfile = {
      id: 'online_srs_write_01',
      name: 'Learner',
      selectedCourseId: 'course_eng_01',
      goal: 'mastery',
      dailyMinutes: 15,
      initialLevel: 'beginner',
      xp: 0,
      streakDays: 0,
      lastActiveDate: '',
      scoresByCourse: {},
      completedLessonIds: [],
      completedNodeIds: [],
      completedReinforcementIds: [],
      flashcardSrsByCourse: {},
      createdAt: 1000,
    };
    vi.spyOn(repo, 'getProfile').mockResolvedValue(baseProfile);

    const upsertMock = vi.fn().mockResolvedValue({ error: null });
    vi.spyOn(supabase, 'from').mockImplementation((table: string) => {
      if (table === 'learner_flashcard_srs') {
        return { upsert: upsertMock } as never;
      }
      return makeQueryChain({ data: [], error: null }) as never;
    });

    const updated = await repo.recordFlashcardSrs('course_eng_01', 'fc_sync_1', 'remembered');
    expect(upsertMock).toHaveBeenCalledTimes(1);
    const [rowPayload, options] = upsertMock.mock.calls[0] as [Record<string, unknown>, Record<string, unknown>];
    expect(rowPayload.user_id).toBe('online_srs_write_01');
    expect(rowPayload.course_id).toBe('course_eng_01');
    expect(rowPayload.card_id).toBe('fc_sync_1');
    expect(rowPayload.state).toMatchObject({ cardId: 'fc_sync_1', status: 'remembered', intervalDays: 1 });
    expect(options).toEqual({ onConflict: 'user_id,course_id,card_id' });
    expect(updated.flashcardSrsByCourse?.['course_eng_01']?.['fc_sync_1']?.status).toBe('remembered');

    // Simulate offline failure: upsert throws, offline cache still persists cleanly
    upsertMock.mockRejectedValueOnce(new Error('network offline'));
    const offlineUpdated = await repo.recordFlashcardSrs('course_eng_01', 'fc_offline_2', 'need_practice');
    expect(offlineUpdated.flashcardSrsByCourse?.['course_eng_01']?.['fc_offline_2']?.status).toBe('need_practice');
    const cached = JSON.parse(localStorageMock.getItem('bilimyol_srs:online_srs_write_01') ?? '{}') as Record<
      string,
      Record<string, { status?: string }>
    >;
    expect(cached['course_eng_01']?.['fc_offline_2']?.status).toBe('need_practice');

    clearLocalLearnerCaches('online_srs_write_01');
    expect(localStorageMock.getItem('bilimyol_srs:online_srs_write_01')).toBeNull();
  });

  it('falls back to localStorage SRS cache when remote learner_flashcard_srs SELECT errors', async () => {
    const localStorageMock = createMemoryStorage();
    localStorageMock.setItem(
      'bilimyol_srs:offline_fallback_user',
      JSON.stringify({
        course_eng_01: {
          fc_cached_only: {
            cardId: 'fc_cached_only',
            status: 'need_practice',
            bucket: 'need_practice',
            reviewCount: 1,
            intervalDays: 0,
            lastReviewedAt: '2026-12-28T10:00:00.000Z',
            nextReviewAt: '2026-12-28T10:00:00.000Z',
          },
        },
      }),
    );
    vi.stubGlobal('window', { localStorage: localStorageMock });

    vi.spyOn(supabase.auth, 'getUser').mockResolvedValue({
      data: { user: { id: 'offline_fallback_user', email: 'off@bilimyol.uz', user_metadata: {} } as never },
      error: null,
    });
    vi.spyOn(supabase, 'from').mockImplementation((table: string) => {
      if (table === 'profiles') {
        return makeQueryChain({
          data: { id: 'offline_fallback_user', first_name: 'Olim', last_name: '', email: 'off@bilimyol.uz', role: 'student', account_status: 'active' },
          error: null,
        }) as never;
      }
      if (table === 'learner_profiles') return makeQueryChain({ data: { selected_course_id: 'course_eng_01' }, error: null }) as never;
      if (table === 'gamification_profiles') return makeQueryChain({ data: { xp: 0, streak_days: 0 }, error: null }) as never;
      if (table === 'learner_flashcard_srs') return makeQueryChain({ data: null, error: { message: 'offline' } }) as never;
      return makeQueryChain({ data: [], error: null }) as never;
    });

    const repo = new SupabaseLearnerRepository();
    const profile = await repo.getProfile();
    expect(profile.flashcardSrsByCourse?.['course_eng_01']?.['fc_cached_only']?.status).toBe('need_practice');
  });

  it('records flashcard SRS completely offline after initial getProfile() without re-fetching remote tables', async () => {
    const localStorageMock = createMemoryStorage();
    vi.stubGlobal('window', { localStorage: localStorageMock });

    const getUserSpy = vi.spyOn(supabase.auth, 'getUser').mockResolvedValue({
      data: { user: { id: 'real_offline_user', email: 'realoff@bilimyol.uz', user_metadata: {} } as never },
      error: null,
    });
    vi.spyOn(supabase.auth, 'getSession').mockResolvedValue({
      data: { session: { user: { id: 'real_offline_user' } } as never },
      error: null,
    });
    const fromSpy = vi.spyOn(supabase, 'from').mockImplementation((table: string) => {
      if (table === 'profiles') {
        return makeQueryChain({
          data: { id: 'real_offline_user', first_name: 'Aziza', last_name: '', email: 'realoff@bilimyol.uz', role: 'student', account_status: 'active' },
          error: null,
        }) as never;
      }
      if (table === 'learner_profiles') return makeQueryChain({ data: { selected_course_id: 'course_eng_01' }, error: null }) as never;
      if (table === 'gamification_profiles') return makeQueryChain({ data: { xp: 0, streak_days: 0 }, error: null }) as never;
      return makeQueryChain({ data: [], error: null }) as never;
    });

    const repo = new SupabaseLearnerRepository();
    await repo.getProfile();

    // Now simulate COMPLETE network outage on every Supabase call (no getProfile mock!)
    getUserSpy.mockRejectedValue(new Error('network offline'));
    const failingUpsert = vi.fn().mockRejectedValue(new Error('network offline'));
    fromSpy.mockImplementation((table: string) => {
      if (table === 'learner_flashcard_srs') {
        return { upsert: failingUpsert } as never;
      }
      throw new Error(`network offline: ${table}`);
    });

    const updated = await repo.recordFlashcardSrs('course_eng_01', 'fc_true_offline_1', 'remembered');
    expect(failingUpsert).toHaveBeenCalledTimes(1);
    expect(updated.flashcardSrsByCourse?.['course_eng_01']?.['fc_true_offline_1']?.status).toBe('remembered');

    const second = await repo.recordFlashcardSrs('course_eng_01', 'fc_true_offline_2', 'need_practice');
    expect(second.flashcardSrsByCourse?.['course_eng_01']?.['fc_true_offline_1']?.status).toBe('remembered');
    expect(second.flashcardSrsByCourse?.['course_eng_01']?.['fc_true_offline_2']?.status).toBe('need_practice');

    const cached = JSON.parse(localStorageMock.getItem('bilimyol_srs:real_offline_user') ?? '{}') as Record<
      string,
      Record<string, { status?: string }>
    >;
    expect(cached['course_eng_01']?.['fc_true_offline_1']?.status).toBe('remembered');
    expect(cached['course_eng_01']?.['fc_true_offline_2']?.status).toBe('need_practice');
  });

  it('merges remote and local SRS by lastReviewedAt on reconnect and replays newer offline reviews', async () => {
    const localStorageMock = createMemoryStorage();
    localStorageMock.setItem(
      'bilimyol_srs:merge_user_01',
      JSON.stringify({
        course_eng_01: {
          // Offline review is NEWER than remote -> must be preserved and replayed
          fc_offline_newer: {
            cardId: 'fc_offline_newer',
            status: 'remembered',
            bucket: 'review',
            reviewCount: 2,
            intervalDays: 3,
            lastReviewedAt: '2026-12-29T12:00:00.000Z',
            nextReviewAt: '2027-01-01T12:00:00.000Z',
          },
          // Local copy is OLDER than remote -> remote must win
          fc_remote_newer: {
            cardId: 'fc_remote_newer',
            status: 'need_practice',
            bucket: 'need_practice',
            reviewCount: 1,
            intervalDays: 0,
            lastReviewedAt: '2026-12-28T08:00:00.000Z',
            nextReviewAt: '2026-12-28T08:00:00.000Z',
          },
        },
      }),
    );
    vi.stubGlobal('window', { localStorage: localStorageMock });

    const { merged, pendingSync } = mergeFlashcardSrsMaps(
      {
        course_eng_01: {
          fc_offline_newer: {
            cardId: 'fc_offline_newer',
            status: 'need_practice',
            bucket: 'need_practice',
            reviewCount: 1,
            intervalDays: 0,
            lastReviewedAt: '2026-12-29T10:00:00.000Z',
            nextReviewAt: '2026-12-29T10:00:00.000Z',
          },
          fc_remote_newer: {
            cardId: 'fc_remote_newer',
            status: 'remembered',
            bucket: 'mastered',
            reviewCount: 4,
            intervalDays: 7,
            lastReviewedAt: '2026-12-29T11:00:00.000Z',
            nextReviewAt: '2027-01-05T11:00:00.000Z',
          },
        },
      },
      JSON.parse(localStorageMock.getItem('bilimyol_srs:merge_user_01') ?? '{}'),
    );
    expect(merged['course_eng_01']?.['fc_offline_newer']?.status).toBe('remembered');
    expect(merged['course_eng_01']?.['fc_remote_newer']?.bucket).toBe('mastered');
    expect(pendingSync.map((item) => item.cardId)).toEqual(['fc_offline_newer']);

    vi.spyOn(supabase.auth, 'getUser').mockResolvedValue({
      data: { user: { id: 'merge_user_01', email: 'merge@bilimyol.uz', user_metadata: {} } as never },
      error: null,
    });
    const replayUpsert = vi.fn().mockResolvedValue({ error: null });
    vi.spyOn(supabase, 'from').mockImplementation((table: string) => {
      if (table === 'profiles') {
        return makeQueryChain({
          data: { id: 'merge_user_01', first_name: 'Merge', last_name: '', email: 'merge@bilimyol.uz', role: 'student', account_status: 'active' },
          error: null,
        }) as never;
      }
      if (table === 'learner_profiles') return makeQueryChain({ data: { selected_course_id: 'course_eng_01' }, error: null }) as never;
      if (table === 'gamification_profiles') return makeQueryChain({ data: { xp: 0, streak_days: 0 }, error: null }) as never;
      if (table === 'learner_flashcard_srs') {
        const chain = makeQueryChain({
          data: [
            {
              course_id: 'course_eng_01',
              card_id: 'fc_remote_newer',
              state: {
                cardId: 'fc_remote_newer',
                status: 'remembered',
                bucket: 'mastered',
                reviewCount: 4,
                intervalDays: 7,
                lastReviewedAt: '2026-12-29T11:00:00.000Z',
                nextReviewAt: '2027-01-05T11:00:00.000Z',
              },
            },
          ],
          error: null,
        });
        chain.upsert = replayUpsert;
        return chain as never;
      }
      return makeQueryChain({ data: [], error: null }) as never;
    });

    const repo = new SupabaseLearnerRepository();
    const profile = await repo.getProfile();
    expect(profile.flashcardSrsByCourse?.['course_eng_01']?.['fc_offline_newer']?.status).toBe('remembered');
    expect(profile.flashcardSrsByCourse?.['course_eng_01']?.['fc_remote_newer']?.bucket).toBe('mastered');
    expect(replayUpsert).toHaveBeenCalledTimes(1);
    const [replayedRows] = replayUpsert.mock.calls[0] as [Array<{ card_id: string }>];
    expect(replayedRows.map((row) => row.card_id)).toEqual(['fc_offline_newer']);
  });
});

describe('Wave 3 — Self-Service Account Deletion UI & Privacy Policy', () => {
  beforeEach(async () => {
    await Promise.all([loadRussian(), loadEnglish()]);
    await usePreferences.getState().setLanguage('uz', false);
  });

  afterEach(() => {
    mockAuthState.isDemoMode = false;
  });

  it('shows Delete Account button in ProfileView when signed in across uz/ru/en and hides it in demo mode', async () => {
    const expectedByLang = {
      uz: 'Hisobni öçiriş',
      ru: 'Удалить аккаунт',
      en: 'Delete account',
    } as const;

    for (const [lang, expectedLabel] of Object.entries(expectedByLang) as Array<['uz' | 'ru' | 'en', string]>) {
      await usePreferences.getState().setLanguage(lang, false);
      mockAuthState.isDemoMode = false;
      const signedInHtml = renderToStaticMarkup(
        <ProfileView
          onSignOut={() => {}}
          onChooseSubject={() => {}}
          onOpenLearningPlan={() => {}}
        />,
      );
      expect(signedInHtml).toContain(expectedLabel);

      mockAuthState.isDemoMode = true;
      const demoHtml = renderToStaticMarkup(
        <ProfileView
          onSignOut={() => {}}
          onChooseSubject={() => {}}
          onOpenLearningPlan={() => {}}
        />,
      );
      expect(demoHtml).not.toContain(expectedLabel);
    }
  });

  it('documents self-service account deletion steps and full honest subprocessor list in /privacy across uz, ru, en', async () => {
    const selfDeleteMarkers = {
      uz: 'Profil → Hisob sozlamalari → Hisobni öçiriş',
      ru: '«Профиль» → «Настройки аккаунта» → «Удалить аккаунт»',
      en: 'Profile → Account settings → Delete account',
    } as const;

    for (const lang of ['uz', 'ru', 'en'] as const) {
      await usePreferences.getState().setLanguage(lang, false);
      const html = renderToStaticMarkup(
        <LegalPageView
          kind="privacy"
          isSignedIn={false}
          onBack={() => {}}
          onNavigateLogin={() => {}}
          onNavigateHelp={() => {}}
          onNavigateOther={() => {}}
        />,
      );
      expect(html).toContain(selfDeleteMarkers[lang]);
      expect(html).toContain('Supabase');
      expect(html).toContain('Vercel');
      expect(html).toContain('Google OAuth');
      expect(html).toContain('Google Gemini API');
      expect(html).toContain('OpenCode Zen');
      expect(html).toContain('api.dictionaryapi.dev');
      expect(html).toContain('oktamtatu@gmail.com');
    }
  });

  it('keeps the Wave 3 SQL migration strictly non-destructive (zero DROP statements)', () => {
    const sql = readFileSync(
      resolve(__dirname, '../../supabase/migrations/20261229000300_flashcard_srs_and_view_hardening.sql'),
      'utf8',
    );
    expect(sql).not.toMatch(/\bDROP\b/i);
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS public.learner_flashcard_srs');
    expect(sql).toContain('REFERENCES auth.users(id) ON DELETE CASCADE');
    expect(sql).toContain('(select auth.uid()) = user_id');
    expect(sql).toContain('ALTER VIEW public.learner_lessons SET (security_barrier = true)');
    expect(sql).toContain('ALTER VIEW public.learner_generated_lessons SET (security_barrier = true)');
    expect(sql).toContain('ALTER VIEW public.admin_questions SET (security_barrier = true)');
    expect(sql).toContain('ALTER VIEW public.admin_lessons SET (security_barrier = true)');
  });
});
