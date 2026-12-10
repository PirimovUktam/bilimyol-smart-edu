// @vitest-environment jsdom
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { act, render, waitFor } from '@testing-library/react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('zustand', async (importOriginal) => {
  const actual = await importOriginal<typeof import('zustand')>();
  const react = await import('react');
  return {
    ...actual,
    create: ((createState?: import('zustand').StateCreator<unknown>) => {
      if (!createState) return actual.create;
      const api = actual.create(createState);
      return Object.assign(
        (selector: (state: unknown) => unknown = (state) => state) =>
          react.useSyncExternalStore(
            api.subscribe,
            () => selector(api.getState()),
            () => selector(api.getState()),
          ),
        api,
      );
      // Runtime stand-in for the overloaded generic create(); the double cast is confined to this mock boundary.
    }) as unknown as typeof actual.create,
  };
});

const backend = vi.hoisted(() => ({
  configured: true,
  queryLog: [] as string[],
  user: {
    id: 'user-w4b2-1',
    email: 'learner@bilimyol.uz',
    user_metadata: { first_name: 'Ali', last_name: 'Vali' },
  },
  profileRow: {
    id: 'user-w4b2-1',
    first_name: 'Ali',
    last_name: 'Vali',
    display_name: 'Ali Vali',
    email: 'learner@bilimyol.uz',
    avatar_url: '',
    role: 'student',
  },
  learnerRow: {
    user_id: 'user-w4b2-1',
    selected_course_id: 'course_math_01',
    goal: 'mastery',
    daily_minutes: 15,
    initial_level: 'intermediate',
    course_levels: { course_math_01: 'intermediate' },
    placement_score_by_course: {},
    placement_cefr_by_course: {},
    placement_skill_scores_by_course: {},
    flashcard_srs_by_course: {},
    course_learning_plans: {},
    created_at: '2026-11-01T00:00:00.000Z',
    updated_at: '2026-11-01T00:00:00.000Z',
  } as Record<string, unknown>,
  skillsByCourse: {
    course_math_01: [
      { id: 'skill_math_functions', course_id: 'course_math_01', name: 'Funksiyalar', code: 'MATH-FUNC', description: '', order_index: 1, icon_name: 'Target' },
    ],
    course_it: [
      { id: 'skill_it_algo', course_id: 'course_it', name: 'Algoritmlar', code: 'IT-ALGO', description: '', order_index: 1, icon_name: 'Cpu' },
    ],
    course_eng_01: [
      { id: 'skill_eng_grammar', course_id: 'course_eng_01', name: 'Grammar', code: 'ENG-GRAM', description: '', order_index: 1, icon_name: 'BookOpen' },
    ],
  } as Record<string, unknown[]>,
  roadmapByCourse: {
    course_math_01: [
      {
        id: 'node_math_func',
        course_id: 'course_math_01',
        skill_id: 'skill_math_functions',
        title: 'Funksiyalar',
        description: '',
        prerequisites: [],
        required_score: 70,
        target_lesson_id: 'lesson_math_functions_01',
        estimated_minutes: 10,
        order_index: 1,
        is_active: true,
      },
    ],
    course_it: [
      {
        id: 'node_it_algo',
        course_id: 'course_it',
        skill_id: 'skill_it_algo',
        title: 'Algoritmlar',
        description: '',
        prerequisites: [],
        required_score: 70,
        target_lesson_id: 'lesson_it_algo_01',
        estimated_minutes: 10,
        order_index: 1,
        is_active: true,
      },
    ],
  } as Record<string, unknown[]>,
  upsertCalls: [] as Array<{ table: string; payload: Record<string, unknown> }>,
  profileUpdateCalls: [] as Array<Record<string, unknown>>,
  upsertHandler: null as null | ((table: string, payload: Record<string, unknown>) => Promise<{ error: unknown }>),
  getUser: vi.fn(),
  getSession: vi.fn(),
  signInWithPassword: vi.fn(),
  signUp: vi.fn(),
  signOut: vi.fn(),
  resend: vi.fn(),
  exchangeCodeForSession: vi.fn(),
  verifyOtp: vi.fn(),
  setSession: vi.fn(),
  onAuthStateChange: vi.fn(),
  rpc: vi.fn(),
}));

function makeQueryBuilder(table: string) {
  let eqCol: string | null = null;
  let eqVal: unknown = null;
  let rangeEnd: number | null = null;

  const resolveRows = async () => {
    backend.queryLog.push(`select:${table}`);
    if (table === 'courses') {
      return {
        data: [
          { id: 'course_math_01', title: 'Matematika', subject: 'mathematics', description: '', icon_name: 'Calculator', primary_color: '#4F46E5', secondary_color: '#EEF2FF', is_active: true },
          { id: 'course_it', title: 'IT va dasturlash', subject: 'it', description: '', icon_name: 'Cpu', primary_color: '#0EA5E9', secondary_color: '#E0F2FE', is_active: true },
          { id: 'course_eng_01', title: 'Ingliz tili', subject: 'english', description: '', icon_name: 'BookOpen', primary_color: '#10B981', secondary_color: '#ECFDF5', is_active: true },
        ],
        error: null,
      };
    }
    if (table === 'lessons') {
      return { data: [{ id: 'lesson_math_functions_01', course_id: 'course_math_01' }, { id: 'lesson_it_algo_01', course_id: 'course_it' }], error: null };
    }
    if (table === 'skills') {
      const rows = eqCol === 'course_id' && typeof eqVal === 'string' ? (backend.skillsByCourse[eqVal] ?? []) : [];
      return { data: rangeEnd !== null ? rows.slice(0, rangeEnd + 1) : rows, error: null };
    }
    if (table === 'roadmap_nodes') {
      const rows = eqCol === 'course_id' && typeof eqVal === 'string' ? (backend.roadmapByCourse[eqVal] ?? []) : [];
      return { data: rangeEnd !== null ? rows.slice(0, rangeEnd + 1) : rows, error: null };
    }
    if (table === 'learner_skill_scores' || table === 'lesson_progress' || table === 'reinforcement_attempts') {
      return { data: [], error: null };
    }
    if (table === 'profiles') {
      return { data: backend.profileRow, error: null };
    }
    if (table === 'learner_profiles') {
      return { data: backend.learnerRow, error: null };
    }
    if (table === 'gamification_profiles') {
      return { data: { user_id: backend.user.id, xp: 40, streak_days: 2, last_activity_date: '2026-11-30' }, error: null };
    }
    return { data: [], error: null };
  };

  const builder: Record<string, unknown> = {
    select: () => builder,
    eq: (col: string, val: unknown) => {
      eqCol = col;
      eqVal = val;
      return builder;
    },
    in: () => builder,
    order: () => builder,
    range: (_start: number, end: number) => {
      rangeEnd = end;
      return resolveRows();
    },
    limit: () => resolveRows(),
    maybeSingle: () => resolveRows(),
    single: () => resolveRows(),
    then: (onFulfilled: (v: unknown) => unknown, onRejected?: (e: unknown) => unknown) =>
      resolveRows().then(onFulfilled, onRejected),
    update: (payload: Record<string, unknown>) => ({
      eq: () => {
        backend.queryLog.push(`update:${table}`);
        backend.profileUpdateCalls.push(payload);
        if (table === 'profiles') {
          backend.profileRow = { ...backend.profileRow, ...payload } as typeof backend.profileRow;
        }
        const rowResult = {
          data: table === 'profiles' ? backend.profileRow : null,
          error: null,
        };
        const chain = {
          select: () => chain,
          maybeSingle: async () => rowResult,
          single: async () => rowResult,
          then: (onFulfilled: (v: unknown) => unknown, onRejected?: (e: unknown) => unknown) =>
            Promise.resolve({ error: null }).then(onFulfilled, onRejected),
        };
        return chain;
      },
    }),
    insert: async (payload: Record<string, unknown>) => {
      backend.queryLog.push(`insert:${table}`);
      return { error: null, data: payload };
    },
    upsert: async (payload: Record<string, unknown>) => {
      backend.queryLog.push(`upsert:${table}`);
      backend.upsertCalls.push({ table, payload });
      if (backend.upsertHandler) {
        return backend.upsertHandler(table, payload);
      }
      if (table === 'learner_profiles') {
        backend.learnerRow = { ...backend.learnerRow, ...payload };
      }
      return { error: null };
    },
  };
  return builder;
}

vi.mock('../core/config/supabase', () => ({
  get isSupabaseConfigured() {
    return backend.configured;
  },
  supabase: {
    from: (table: string) => makeQueryBuilder(table),
    rpc: (...args: unknown[]) => {
      backend.queryLog.push(`rpc:${String(args[0])}`);
      return backend.rpc(...args);
    },
    auth: {
      getUser: (...args: unknown[]) => {
        backend.queryLog.push('auth:getUser');
        return backend.getUser(...args);
      },
      getSession: (...args: unknown[]) => backend.getSession(...args),
      signInWithPassword: (...args: unknown[]) => backend.signInWithPassword(...args),
      signUp: (...args: unknown[]) => backend.signUp(...args),
      signOut: (...args: unknown[]) => backend.signOut(...args),
      resend: (...args: unknown[]) => backend.resend(...args),
      exchangeCodeForSession: (...args: unknown[]) => backend.exchangeCodeForSession(...args),
      verifyOtp: (...args: unknown[]) => backend.verifyOtp(...args),
      setSession: (...args: unknown[]) => backend.setSession(...args),
      onAuthStateChange: (...args: unknown[]) => backend.onAuthStateChange(...args),
    },
  },
}));

import { AuthProvider } from '../core/context/AuthContext';
import { useAuth } from '../core/context/useAuth';
import { parseAuthCallbackLocation } from '../core/utils/authCallback';
import { AppRouter } from '../app/router/AppRouter';
import { SupabaseLearnerRepository, supabaseLearnerRepository } from '../data/repositories/SupabaseLearnerRepository';
import { supabaseCourseRepository } from '../data/repositories/SupabaseCourseRepository';
import { useLearnerStore } from '../app/store/useLearnerStore';
import { useCourseStore } from '../app/store/useCourseStore';
import { useRoadmapStore } from '../app/store/useRoadmapStore';
import { useLessonStore } from '../app/store/useLessonStore';
import { usePlacementStore } from '../app/store/usePlacementStore';
import { GetRoadmapUseCase } from '../domain/usecases/GetRoadmapUseCase';
import { SelectCourseUseCase } from '../domain/usecases/SelectCourseUseCase';
import type { ICourseRepository } from '../domain/repositories/ICourseRepository';
import type { ILearnerRepository } from '../domain/repositories/ILearnerRepository';
import { PlacementTestView } from '../features/placement/PlacementTestView';
import { setDemoRuntimeActive } from '../core/runtime/demoRuntime';
import { usePreferences } from '../core/preferences/preferences';
import { loadRussian, uz } from '../core/locales/messages';
import { ru } from '../core/locales/messages.ru';
import type { LearnerProfile } from '../domain/entities/LearnerProfile';

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (err: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

describe('W4-B2 Web Auth, Data Integrity, State Consistency & Placement Tests', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    setDemoRuntimeActive(false);
    backend.configured = true;
    backend.queryLog = [];
    backend.upsertCalls = [];
    backend.profileUpdateCalls = [];
    backend.upsertHandler = null;
    backend.profileRow = {
      id: 'user-w4b2-1',
      first_name: 'Ali',
      last_name: 'Vali',
      display_name: 'Ali Vali',
      email: 'learner@bilimyol.uz',
      avatar_url: '',
      role: 'student',
    };
    backend.learnerRow = {
      user_id: 'user-w4b2-1',
      selected_course_id: 'course_math_01',
      goal: 'mastery',
      daily_minutes: 15,
      initial_level: 'intermediate',
      course_levels: { course_math_01: 'intermediate' },
      placement_score_by_course: {},
      placement_cefr_by_course: {},
      placement_skill_scores_by_course: {},
      flashcard_srs_by_course: {},
      course_learning_plans: {},
      created_at: '2026-11-01T00:00:00.000Z',
      updated_at: '2026-11-01T00:00:00.000Z',
    };
    backend.getUser.mockResolvedValue({ data: { user: backend.user }, error: null });
    backend.getSession.mockResolvedValue({ data: { session: { user: backend.user, access_token: 'tok' } }, error: null });
    backend.signUp.mockResolvedValue({ data: { user: backend.user, session: null }, error: null });
    backend.signOut.mockResolvedValue({ error: null });
    backend.resend.mockResolvedValue({ error: null });
    backend.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } });
    backend.rpc.mockResolvedValue({ data: [], error: null });

    localStorage.clear();
    sessionStorage.clear();
    window.history.replaceState(null, '', '/');
    window.scrollTo = vi.fn();

    useLearnerStore.getState().clearSession();
    useCourseStore.getState().clearSession();
    useRoadmapStore.getState().clearSession();
    useLessonStore.getState().clearSession();
    usePlacementStore.getState().resetPlacement();
    await usePreferences.getState().setLanguage('uz', false);
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.restoreAllMocks();
    setDemoRuntimeActive(false);
  });

  // =========================================================================
  // FIX-P1-38: Course Switching & Mutation Concurrency Races
  // =========================================================================
  describe('FIX-P1-38: course switching race, <=3 DB queries, separated revisions, store sync', () => {
    it('prevents a slow stale course write from overwriting a fast second selection pre-upsert and keeps course switch <= 3 DB queries', async () => {
      await useLearnerStore.getState().loadProfile();
      await useCourseStore.getState().loadCourses();

      // 1. Direct pre-upsert cancellation guard on SupabaseLearnerRepository.updateProfile
      const repo = new SupabaseLearnerRepository();
      let currentFlag = true;
      const slowPreRead = deferred<LearnerProfile>();
      vi.spyOn(repo, 'getProfile').mockReturnValueOnce(slowPreRead.promise);
      const staleUpdatePromise = repo.updateProfile(
        { selectedCourseId: 'course_math_01' },
        { isCurrent: () => currentFlag },
      );
      currentFlag = false;
      slowPreRead.resolve(useLearnerStore.getState().profile!);
      await expect(staleUpdatePromise).rejects.toMatchObject({ name: 'AbortError' });
      expect(backend.upsertCalls).toHaveLength(0);

      // 2. Out-of-order rapid selectCourseById: slow first click (course_math_01) must NOT overwrite fast second click (course_it)
      const origGetSkills = supabaseCourseRepository.getSkillsByCourseId.bind(supabaseCourseRepository);
      const slowSkills = deferred<Awaited<ReturnType<typeof origGetSkills>>>();
      vi.spyOn(supabaseCourseRepository, 'getSkillsByCourseId').mockImplementation(async (cid) => {
        if (cid === 'course_math_01') return slowSkills.promise;
        return origGetSkills(cid);
      });

      backend.upsertCalls = [];
      const slowMathClick = useCourseStore.getState().selectCourseById('course_math_01');
      const fastItClick = useCourseStore.getState().selectCourseById('course_it');
      await fastItClick;
      slowSkills.resolve(await origGetSkills('course_math_01'));
      await slowMathClick;

      expect(useCourseStore.getState().activeCourse?.id).toBe('course_it');
      expect(useLearnerStore.getState().profile?.selectedCourseId).toBe('course_it');
      expect(backend.upsertCalls.map((c) => c.payload.selected_course_id)).toEqual(['course_it']);

      // 3. 28-request waterfall regression: single course switch + roadmap load must execute <= 3 DB queries
      vi.restoreAllMocks();
      vi.spyOn(console, 'warn').mockImplementation(() => {});
      backend.queryLog = [];
      backend.upsertCalls = [];
      await useCourseStore.getState().selectCourseById('course_eng_01');
      await useRoadmapStore.getState().loadRoadmap('course_eng_01');

      const dbQueries = backend.queryLog.filter((entry) => !entry.startsWith('auth:'));
      expect(dbQueries.length).toBeLessThanOrEqual(3);
      expect(useCourseStore.getState().activeCourse?.id).toBe('course_eng_01');
      expect(useLearnerStore.getState().profile?.selectedCourseId).toBe('course_eng_01');
      expect(useRoadmapStore.getState().roadmap?.courseId).toBe('course_eng_01');
    });

    it('propagates rejected saveStudyPreferences even when loadProfile runs concurrently (separated readRevision/writeRevision)', async () => {
      const profileDeferred = deferred<LearnerProfile>();
      vi.spyOn(supabaseLearnerRepository, 'getProfile').mockReturnValueOnce(profileDeferred.promise);
      vi.spyOn(supabaseLearnerRepository, 'updateProfile').mockRejectedValueOnce(new Error('DB write rejected'));

      const writePromise = useLearnerStore.getState().saveStudyPreferences('exam_prep', 30);
      const concurrentRead = useLearnerStore.getState().loadProfile();

      await expect(writePromise).rejects.toThrow('DB write rejected');

      profileDeferred.resolve({
        id: 'user-w4b2-1',
        name: 'Ali',
        selectedCourseId: 'course_math_01',
        goal: 'mastery',
        dailyMinutes: 15,
        initialLevel: 'intermediate',
        xp: 40,
        streakDays: 2,
        lastActiveDate: '2026-11-30',
        scoresByCourse: {},
        completedLessonIds: [],
        completedNodeIds: [],
        completedReinforcementIds: [],
        createdAt: 1000,
      });
      await concurrentRead;
    });

    it('syncs AuthContext.updateProfile changes into useLearnerStore.profile', async () => {
      let latestAuth!: ReturnType<typeof useAuth>;
      function Harness() {
        latestAuth = useAuth();
        return null;
      }
      render(
        <AuthProvider>
          <Harness />
        </AuthProvider>,
      );

      await waitFor(() => expect(latestAuth.isLoading).toBe(false));
      await useLearnerStore.getState().loadProfile();

      let res!: { error: Error | null };
      await act(async () => {
        res = await latestAuth.updateProfile({
          firstName: 'Sardor',
          lastName: 'Karimov',
          avatarUrl: 'https://bilimyol.uz/avatar.png',
        });
      });

      expect(res.error).toBeNull();
      expect(useLearnerStore.getState().profile).toMatchObject({
        firstName: 'Sardor',
        lastName: 'Karimov',
        name: 'Sardor',
        avatarUrl: 'https://bilimyol.uz/avatar.png',
      });
    });

    it('refreshes useRoadmapStore after lesson completion and placement completion', async () => {
      setDemoRuntimeActive(true);
      backend.configured = false;
      await useLearnerStore.getState().loadProfile();
      await useRoadmapStore.getState().loadRoadmap('course_math_01');
      const loadRoadmapSpy = vi.spyOn(useRoadmapStore.getState(), 'loadRoadmap');

      await useLessonStore.getState().loadLesson('lesson_math_functions_01');
      const lesson = useLessonStore.getState().currentLesson!;
      const lastStepIdx = lesson.steps.length - 1;
      useLessonStore.getState().goToStep(lastStepIdx);
      const q = lesson.steps[lastStepIdx]?.interactiveQuestion;
      if (q) {
        await useLessonStore.getState().submitAnswer(q.correctIndex ?? 0);
      } else {
        await useLessonStore.getState().nextStep();
      }
      expect(loadRoadmapSpy).toHaveBeenCalledWith('course_math_01');

      loadRoadmapSpy.mockClear();
      await usePlacementStore.getState().initPlacement('course_math_01');
      const total = usePlacementStore.getState().totalQuestionsToAsk;
      usePlacementStore.setState({ questionNumber: total, _lastSubmittedAt: 0 });
      await usePlacementStore.getState().submitAnswer(0);
      expect(loadRoadmapSpy).toHaveBeenCalledWith('course_math_01');
    });

    it('preserves prototype methods on repository adapters in useRoadmapStore.loadRoadmap and useCourseStore.selectCourseById', async () => {
      await useLearnerStore.getState().loadProfile();
      await useCourseStore.getState().loadCourses();

      let capturedLearnerRepo: ILearnerRepository | null = null;
      const origRoadmapExecute = GetRoadmapUseCase.prototype.execute;
      vi.spyOn(GetRoadmapUseCase.prototype, 'execute').mockImplementation(function (
        this: { learnerRepo: ILearnerRepository },
        courseId: string,
      ) {
        capturedLearnerRepo = this.learnerRepo;
        return origRoadmapExecute.call(this, courseId);
      });

      await useRoadmapStore.getState().loadRoadmap('course_math_01');
      expect(capturedLearnerRepo).not.toBeNull();
      expect(Object.getPrototypeOf(capturedLearnerRepo)).toBe(Object.getPrototypeOf(supabaseLearnerRepository));
      expect(typeof capturedLearnerRepo!.updateProfile).toBe('function');
      expect(typeof capturedLearnerRepo!.recordFlashcardSrs).toBe('function');

      let capturedCourseRepoAdapter: ICourseRepository | null = null;
      let capturedLearnerRepoAdapter: ILearnerRepository | null = null;
      const origSelectExecute = SelectCourseUseCase.prototype.execute;
      vi.spyOn(SelectCourseUseCase.prototype, 'execute').mockImplementation(function (
        this: { courseRepo: ICourseRepository; learnerRepo: ILearnerRepository },
        courseId: string,
      ) {
        capturedCourseRepoAdapter = this.courseRepo;
        capturedLearnerRepoAdapter = this.learnerRepo;
        return origSelectExecute.call(this, courseId);
      });

      await useCourseStore.getState().selectCourseById('course_it');
      expect(capturedCourseRepoAdapter).not.toBeNull();
      expect(Object.getPrototypeOf(capturedCourseRepoAdapter)).toBe(Object.getPrototypeOf(supabaseCourseRepository));
      expect(typeof capturedCourseRepoAdapter!.getAllCourses).toBe('function');
      expect(capturedLearnerRepoAdapter).not.toBeNull();
      expect(Object.getPrototypeOf(capturedLearnerRepoAdapter)).toBe(Object.getPrototypeOf(supabaseLearnerRepository));
      expect(typeof capturedLearnerRepoAdapter!.getProfile).toBe('function');
    });
  });

  // =========================================================================
  // FIX-P1-39: /callback Signup, OAuth/PKCE, Reload Restoration, courseLearningPlans
  // =========================================================================
  describe('FIX-P1-39: /callback lifecycle, error/duplicate/reload guards, and courseLearningPlans hydration', () => {
    it('signUp configures emailRedirectTo with /callback', async () => {
      let latestAuth!: ReturnType<typeof useAuth>;
      function Harness() {
        latestAuth = useAuth();
        return null;
      }
      render(
        <AuthProvider>
          <Harness />
        </AuthProvider>,
      );
      await waitFor(() => expect(latestAuth.isLoading).toBe(false));

      await act(async () => {
        await latestAuth.signUp('new@bilimyol.uz', 'secret123', 'Dilshod', 'Tursunov');
      });

      expect(backend.signUp).toHaveBeenCalledWith(
        expect.objectContaining({
          email: 'new@bilimyol.uz',
          options: expect.objectContaining({
            emailRedirectTo: `${window.location.origin}/callback`,
          }),
        }),
      );
    });

    it('resendConfirmation configures emailRedirectTo with /callback', async () => {
      let latestAuth!: ReturnType<typeof useAuth>;
      function Harness() {
        latestAuth = useAuth();
        return null;
      }
      render(
        <AuthProvider>
          <Harness />
        </AuthProvider>,
      );
      await waitFor(() => expect(latestAuth.isLoading).toBe(false));

      await act(async () => {
        await latestAuth.resendConfirmation('new@bilimyol.uz');
      });

      expect(backend.resend).toHaveBeenCalledWith(
        expect.objectContaining({
          type: 'signup',
          email: 'new@bilimyol.uz',
          options: expect.objectContaining({
            emailRedirectTo: `${window.location.origin}/callback`,
          }),
        }),
      );
    });

    it('completeAuthCallback with ?token_hash=new_hash&type=recovery invokes verifyOtp even when getSession already returns an active session', async () => {
      backend.getSession.mockResolvedValue({
        data: { session: { user: backend.user, access_token: 'existing-sess' } },
        error: null,
      });
      backend.verifyOtp.mockResolvedValue({
        data: { session: { user: backend.user, access_token: 'recovery-sess' } },
        error: null,
      });

      let latestAuth!: ReturnType<typeof useAuth>;
      function Harness() {
        latestAuth = useAuth();
        return null;
      }
      render(
        <AuthProvider>
          <Harness />
        </AuthProvider>,
      );
      await waitFor(() => expect(latestAuth.isLoading).toBe(false));

      let result!: Awaited<ReturnType<typeof latestAuth.completeAuthCallback>>;
      await act(async () => {
        result = await latestAuth.completeAuthCallback({
          pathname: '/callback',
          search: '?token_hash=new_hash&type=recovery',
          hash: '',
        });
      });

      expect(backend.verifyOtp).toHaveBeenCalledTimes(1);
      expect(backend.verifyOtp).toHaveBeenCalledWith({
        token_hash: 'new_hash',
        type: 'recovery',
      });
      expect(result).toMatchObject({ status: 'authenticated', isPasswordRecovery: true });

      // Duplicate invocation of the already-processed callback does not re-verify
      let dupResult!: Awaited<ReturnType<typeof latestAuth.completeAuthCallback>>;
      await act(async () => {
        dupResult = await latestAuth.completeAuthCallback({
          pathname: '/callback',
          search: '?token_hash=new_hash&type=recovery',
          hash: '',
        });
      });
      expect(backend.verifyOtp).toHaveBeenCalledTimes(1);
      expect(dupResult).toMatchObject({ status: 'authenticated', duplicate: true });
    });

    it('handles PKCE ?code=, #access_token=, token_hash+type idempotently without duplicate exchange and safely rejects expired/malformed/missing params', async () => {
      expect(parseAuthCallbackLocation({ search: '?code=pkce_abc_123', hash: '' })).toMatchObject({
        kind: 'pkce_code',
        code: 'pkce_abc_123',
      });
      expect(
        parseAuthCallbackLocation({ search: '?error=access_denied&error_code=otp_expired&error_description=Link+expired', hash: '' }),
      ).toMatchObject({ kind: 'error' });
      expect(parseAuthCallbackLocation({ search: '?token_hash=abc', hash: '' })).toMatchObject({
        kind: 'malformed',
      });
      expect(parseAuthCallbackLocation({ search: '', hash: '#access_token=abc' })).toMatchObject({
        kind: 'malformed',
      });
      expect(parseAuthCallbackLocation({ search: '', hash: '' })).toMatchObject({
        kind: 'empty',
      });

      backend.getSession.mockResolvedValue({ data: { session: null }, error: null });
      let latestAuth!: ReturnType<typeof useAuth>;
      function Harness() {
        latestAuth = useAuth();
        return null;
      }
      render(
        <AuthProvider>
          <Harness />
        </AuthProvider>,
      );
      await waitFor(() => expect(latestAuth.isLoading).toBe(false));

      backend.exchangeCodeForSession.mockResolvedValue({
        data: { session: { user: backend.user, access_token: 'pkce-tok' } },
        error: null,
      });

      let first!: Awaited<ReturnType<typeof latestAuth.completeAuthCallback>>;
      let second!: Awaited<ReturnType<typeof latestAuth.completeAuthCallback>>;
      await act(async () => {
        [first, second] = await Promise.all([
          latestAuth.completeAuthCallback({ pathname: '/callback', search: '?code=pkce_once_999', hash: '' }),
          latestAuth.completeAuthCallback({ pathname: '/callback', search: '?code=pkce_once_999', hash: '' }),
        ]);
      });
      expect(first.status).toBe('authenticated');
      expect(second.status).toBe('authenticated');
      expect(backend.exchangeCodeForSession).toHaveBeenCalledTimes(1);

      // Token hash + type verification
      backend.getSession.mockResolvedValue({ data: { session: null }, error: null });
      backend.verifyOtp.mockResolvedValue({
        data: { session: { user: backend.user, access_token: 'otp-tok' } },
        error: null,
      });
      let otpRes!: Awaited<ReturnType<typeof latestAuth.completeAuthCallback>>;
      await act(async () => {
        otpRes = await latestAuth.completeAuthCallback({
          pathname: '/callback',
          search: '?token_hash=hash_123&type=signup',
          hash: '',
        });
      });
      expect(otpRes.status).toBe('authenticated');
      expect(backend.verifyOtp).toHaveBeenCalledWith({ token_hash: 'hash_123', type: 'signup' });

      // Implicit hash tokens
      backend.setSession.mockResolvedValue({
        data: { session: { user: backend.user, access_token: 'imp-acc' } },
        error: null,
      });
      let implicitRes!: Awaited<ReturnType<typeof latestAuth.completeAuthCallback>>;
      await act(async () => {
        implicitRes = await latestAuth.completeAuthCallback({
          pathname: '/callback',
          search: '',
          hash: '#access_token=imp-acc&refresh_token=imp-ref',
        });
      });
      expect(implicitRes.status).toBe('authenticated');
      expect(backend.setSession).toHaveBeenCalledWith({ access_token: 'imp-acc', refresh_token: 'imp-ref' });

      // Reload restoration on /callback after params were cleaned while session is active
      backend.getSession.mockResolvedValue({
        data: { session: { user: backend.user, access_token: 'imp-acc' } },
        error: null,
      });
      let reloadRes!: Awaited<ReturnType<typeof latestAuth.completeAuthCallback>>;
      await act(async () => {
        reloadRes = await latestAuth.completeAuthCallback({ pathname: '/callback', search: '', hash: '' });
      });
      expect(reloadRes.status).toBe('authenticated');

      // Expired link returns safe error without authenticating
      let expired!: Awaited<ReturnType<typeof latestAuth.completeAuthCallback>>;
      await act(async () => {
        expired = await latestAuth.completeAuthCallback({
          pathname: '/callback',
          search: '?error=access_denied&error_code=otp_expired',
          hash: '',
        });
      });
      expect(expired).toMatchObject({ status: 'error', reason: 'expired' });

      // Missing params with no active session returns missing error
      backend.getSession.mockResolvedValue({ data: { session: null }, error: null });
      let missing!: Awaited<ReturnType<typeof latestAuth.completeAuthCallback>>;
      await act(async () => {
        missing = await latestAuth.completeAuthCallback({ pathname: '/callback', search: '', hash: '' });
      });
      expect(missing).toMatchObject({ status: 'error', reason: 'missing' });
    });

    it('renders /callback in AppRouter and waits for session + profile hydration before redirecting to protected workspace', async () => {
      const profileDeferred = deferred<{ data: typeof backend.profileRow; error: null }>();
      let profileCalls = 0;
      const origGetUser = backend.getUser.getMockImplementation();
      void origGetUser;

      backend.getSession.mockResolvedValue({ data: { session: null }, error: null });
      backend.exchangeCodeForSession.mockResolvedValue({
        data: { session: { user: backend.user, access_token: 'pkce-tok' } },
        error: null,
      });

      // Slow down learner profile hydration to prove AppRouter waits on /callback until hydrated
      const origLoadProfile = useLearnerStore.getState().loadProfile;
      const learnerLoadDeferred = deferred<void>();
      vi.spyOn(useLearnerStore.getState(), 'loadProfile').mockImplementation(async () => {
        await learnerLoadDeferred.promise;
        return origLoadProfile();
      });
      profileCalls += 1;
      void profileCalls;
      void profileDeferred;

      window.history.replaceState(null, '', '/callback?code=pkce_router_test');
      const { container } = render(
        <AuthProvider>
          <AppRouter />
        </AuthProvider>,
      );

      // Must stay on /callback while learner hydration is pending
      await waitFor(() => expect(backend.exchangeCodeForSession).toHaveBeenCalledTimes(1));
      expect(container.querySelector('[data-view="callback"]')).not.toBeNull();
      expect(window.location.pathname).toBe('/callback');

      // Now finish learner profile hydration -> AppRouter transitions cleanly to dashboard
      await act(async () => {
        learnerLoadDeferred.resolve();
      });

      await waitFor(() => {
        const viewAttr = container.querySelector('[data-view]')?.getAttribute('data-view');
        expect(viewAttr).toBe('dashboard');
      });
    });

    it('hydrates courseLearningPlans from learner_profiles.course_learning_plans', async () => {
      backend.learnerRow = {
        ...backend.learnerRow,
        course_learning_plans: {
          course_it: { goal: 'exam_prep', daily_minutes: 30, initial_level: 'beginner' },
          course_eng_01: { goal: 'skills_boost', daily_minutes: 60, initial_level: 'advanced' },
        },
      };
      const profile = await new SupabaseLearnerRepository().getProfile();
      expect(profile.courseLearningPlans).toEqual({
        course_it: { goal: 'exam_prep', dailyMinutes: 30, initialLevel: 'beginner' },
        course_eng_01: { goal: 'skills_boost', dailyMinutes: 60, initialLevel: 'advanced' },
      });
    });

    it('renders localized expired-link error on /callback without redirecting and preserves W4-B1 Clean Architecture boundaries', async () => {
      backend.getSession.mockResolvedValue({ data: { session: null }, error: null });
      window.history.replaceState(null, '', '/callback?error=access_denied&error_code=otp_expired');
      const { container } = render(
        <AuthProvider>
          <AppRouter />
        </AuthProvider>,
      );

      await waitFor(() => {
        expect(container.textContent).toContain(uz.auth.callbackExpired);
      });
      expect(container.querySelector('[data-view="callback"]')).not.toBeNull();

      // W4-B1 Clean Architecture boundary check on AuthCallbackView and domain entities/SRS
      const callbackSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/features/auth/AuthCallbackView.tsx'), 'utf8');
      expect(callbackSrc).not.toMatch(/src\/data|@\/data|core\/config\/supabase/);

      const srsSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/domain/personalization/FlashcardSrsEngine.ts'), 'utf8');
      expect(srsSrc).not.toMatch(/src\/data|@\/data|core\/config/);
    });
  });

  // =========================================================================
  // FIX-P1-12: Flashcard SRS Persistence & Hydration in Supabase
  // =========================================================================
  describe('FIX-P1-12: flashcardSrsByCourse Supabase persistence and newest-timestamp merge', () => {
    it('persists recordFlashcardSrs to learner_profiles.flashcard_srs_by_course and merges server + local by newest lastReviewedAt without wiping local SRS', async () => {
      const repo = new SupabaseLearnerRepository();
      const olderServerTs = '2026-11-28T10:00:00.000Z';
      const newerLocalTs = '2026-11-30T10:00:00.000Z';
      const newerServerTs = '2026-11-30T12:00:00.000Z';

      backend.learnerRow = {
        ...backend.learnerRow,
        flashcard_srs_by_course: {
          course_eng_01: {
            card_local_newer: {
              cardId: 'card_local_newer',
              status: 'need_practice',
              bucket: 'need_practice',
              reviewCount: 1,
              intervalDays: 0,
              lastReviewedAt: olderServerTs,
              nextReviewAt: olderServerTs,
            },
            card_server_newer: {
              cardId: 'card_server_newer',
              status: 'remembered',
              bucket: 'review',
              reviewCount: 2,
              intervalDays: 3,
              lastReviewedAt: newerServerTs,
              nextReviewAt: '2026-12-03T12:00:00.000Z',
            },
          },
          course_it: {
            card_it_1: {
              cardId: 'card_it_1',
              status: 'remembered',
              bucket: 'learning',
              reviewCount: 1,
              intervalDays: 1,
              lastReviewedAt: newerServerTs,
              nextReviewAt: '2026-12-01T12:00:00.000Z',
            },
          },
        },
      };

      localStorage.setItem(
        `bilimyol_srs:${backend.user.id}`,
        JSON.stringify({
          course_eng_01: {
            card_local_newer: {
              cardId: 'card_local_newer',
              status: 'remembered',
              bucket: 'learning',
              reviewCount: 2,
              intervalDays: 1,
              lastReviewedAt: newerLocalTs,
              nextReviewAt: '2026-12-01T10:00:00.000Z',
            },
            card_server_newer: {
              cardId: 'card_server_newer',
              status: 'need_practice',
              bucket: 'need_practice',
              reviewCount: 1,
              intervalDays: 0,
              lastReviewedAt: olderServerTs,
              nextReviewAt: olderServerTs,
            },
          },
        }),
      );

      const hydrated = await repo.getProfile();
      expect(hydrated.flashcardSrsByCourse?.['course_eng_01']?.['card_local_newer']?.status).toBe('remembered');
      expect(hydrated.flashcardSrsByCourse?.['course_eng_01']?.['card_server_newer']?.status).toBe('remembered');
      expect(hydrated.flashcardSrsByCourse?.['course_it']?.['card_it_1']?.status).toBe('remembered');

      backend.upsertCalls = [];
      const updated = await repo.recordFlashcardSrs('course_eng_01', 'card_new_1', 'remembered');
      expect(updated.flashcardSrsByCourse?.['course_eng_01']?.['card_new_1']?.intervalDays).toBe(1);
      expect(backend.upsertCalls).toHaveLength(1);
      expect(backend.upsertCalls[0].table).toBe('learner_profiles');
      expect(backend.upsertCalls[0].payload).toMatchObject({
        user_id: backend.user.id,
        flashcard_srs_by_course: expect.objectContaining({
          course_eng_01: expect.objectContaining({
            card_new_1: expect.objectContaining({ status: 'remembered', intervalDays: 1 }),
          }),
        }),
      });
    });
  });

  // =========================================================================
  // FIX-P2-08: Online savePlacementAttempt & evaluatePlacementAnswer Retired
  // =========================================================================
  describe('FIX-P2-08: online savePlacementAttempt and evaluatePlacementAnswer reject enforcing advance_placement', () => {
    it('throws explicit unsupported error in online mode while demo mode still works', async () => {
      const repo = new SupabaseLearnerRepository();
      await expect(
        repo.savePlacementAttempt({ courseId: 'course_math_01', score: 80, submissions: [] }),
      ).rejects.toThrow(/advance_placement|unsupported/i);

      await expect(repo.evaluatePlacementAnswer('course_math_01', 'q_1', 0)).rejects.toThrow(
        /advance_placement|unsupported/i,
      );
      expect(backend.rpc).not.toHaveBeenCalled();

      setDemoRuntimeActive(true);
      const demoAttemptId = await repo.savePlacementAttempt({ courseId: 'course_math_01', score: 80, submissions: [] });
      expect(demoAttemptId).toMatch(/^plc_att_/);
    });
  });

  // =========================================================================
  // FIX-P2-10: Final-Step <800ms Exemption & Localized Fast-Tap Notice
  // =========================================================================
  describe('FIX-P2-10: final-step <800ms exemption and localized placementFastTapNotice', () => {
    it('completes Q7 -> Q8 submitted 150ms apart with hasFinished === true and exposes localized fast-tap notice on intermediate taps', async () => {
      setDemoRuntimeActive(true);
      backend.configured = false;

      expect(uz.assessment.fastTapNotice).toBeTruthy();
      expect(ru.assessment.fastTapNotice).toBeTruthy();
      expect(uz.assessment.retakeCooldownNote).toBeTruthy();
      expect(ru.assessment.retakeCooldownNote).toBeTruthy();

      await useCourseStore.getState().loadCourses();
      await useCourseStore.getState().selectCourseById('course_math_01');

      await usePlacementStore.getState().initPlacement('course_math_01');
      const total = usePlacementStore.getState().totalQuestionsToAsk;
      expect(total).toBe(8);

      await usePlacementStore.getState().submitAnswer(0);
      expect(usePlacementStore.getState().questionNumber).toBe(2);
      const throttled = await usePlacementStore.getState().submitAnswer(0);
      expect(throttled).toBe(false);
      expect(usePlacementStore.getState().notice).toBe(uz.assessment.fastTapNotice);

      await loadRussian();
      await usePreferences.getState().setLanguage('ru', false);
      const throttledRu = await usePlacementStore.getState().submitAnswer(0);
      expect(throttledRu).toBe(false);
      expect(usePlacementStore.getState().notice).toBe(ru.assessment.fastTapNotice);

      const viewHtml = renderToStaticMarkup(
        <AuthProvider>
          <PlacementTestView onComplete={() => {}} onChooseCourse={() => {}} onStartLearning={() => {}} />
        </AuthProvider>,
      );
      expect(viewHtml).toContain(ru.assessment.fastTapNotice);

      vi.useFakeTimers();
      try {
        usePlacementStore.getState().resetPlacement();
        await usePlacementStore.getState().initPlacement('course_math_01');
        const questions = usePlacementStore.getState().allQuestions;
        usePlacementStore.setState({
          questionNumber: 7,
          currentQuestion: questions[6] ?? usePlacementStore.getState().currentQuestion,
          _lastSubmittedAt: 0,
        });

        await usePlacementStore.getState().submitAnswer(0);
        expect(usePlacementStore.getState().questionNumber).toBe(8);
        expect(usePlacementStore.getState().hasFinished).toBe(false);

        vi.advanceTimersByTime(150);
        const finalRes = await usePlacementStore.getState().submitAnswer(0);
        expect(finalRes).toBe(true);
        expect(usePlacementStore.getState().hasFinished).toBe(true);
        expect(usePlacementStore.getState().error).toBeNull();
      } finally {
        vi.useRealTimers();
      }
    });
  });
});
