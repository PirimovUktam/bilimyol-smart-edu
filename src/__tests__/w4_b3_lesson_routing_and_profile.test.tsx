// @vitest-environment jsdom
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('canvas-confetti', () => ({
  default: vi.fn(),
}));

const mockBackend = vi.hoisted(() => ({
  configured: true,
  session: null as {
    access_token: string;
    token_type: string;
    user: { id: string; email: string; user_metadata?: Record<string, unknown> };
  } | null,
  profileRow: null as Record<string, unknown> | null,
  learnerProfileRow: null as Record<string, unknown> | null,
  courseRows: [] as Array<Record<string, unknown>>,
  skillRows: [] as Array<Record<string, unknown>>,
  authChangeCallback: null as ((event: string, session: unknown) => void) | null,
}));

vi.mock('@/core/config/supabase', async () => {
  const { createClient } = await vi.importActual<typeof import('@supabase/supabase-js')>('@supabase/supabase-js');
  const client = createClient('http://127.0.0.1:54321', 'w4b3-test-anon-key', {
    global: {
      fetch: async (input) => {
        const urlStr = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
        const url = new URL(urlStr);
        if (url.pathname === '/rest/v1/profiles') {
          return Response.json(mockBackend.profileRow);
        }
        if (url.pathname === '/rest/v1/learner_profiles') {
          return Response.json(mockBackend.learnerProfileRow);
        }
        if (url.pathname === '/rest/v1/gamification_profiles') {
          return Response.json({
            user_id: mockBackend.session?.user.id ?? 'u-1',
            xp: 100,
            streak_days: 2,
            last_activity_date: '2026-11-30',
          });
        }
        if (url.pathname === '/rest/v1/courses') {
          return Response.json(mockBackend.courseRows);
        }
        if (url.pathname === '/rest/v1/skills') {
          return Response.json(mockBackend.skillRows);
        }
        return Response.json([]);
      },
    },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  return {
    get isSupabaseConfigured() {
      return mockBackend.configured;
    },
    supabase: client,
  };
});

import { supabase } from '@/core/config/supabase';
import { AppRouter } from '@/app/router/AppRouter';
import { activeLearningTracker } from '@/core/services/ActiveLearningTracker';
import { useCourseStore } from '@/app/store/useCourseStore';
import { useLearnerStore } from '@/app/store/useLearnerStore';
import { useLessonStore } from '@/app/store/useLessonStore';
import { useRoadmapStore } from '@/app/store/useRoadmapStore';
import * as AuthContextModule from '@/core/context/AuthContext';
import * as UseAuthModule from '@/core/context/useAuth';
import { usePreferences } from '@/core/preferences/preferences';
import { setDemoRuntimeActive } from '@/core/runtime/demoRuntime';
import { resetAllSessionStores } from '@/core/runtime/sessionReset';
import { supabaseLessonRepository } from '@/data/repositories/SupabaseLessonRepository';
import type { Course } from '@/domain/entities/Course';
import type { LearnerProfile } from '@/domain/entities/LearnerProfile';
import type { LearningPath } from '@/domain/entities/LearningPathNode';
import type { Lesson } from '@/domain/entities/Lesson';
import { InteractiveLessonView } from '@/features/lesson/InteractiveLessonView';
import { saveLessonPosition } from '@/features/lesson/readingPosition';
import { ProfileView } from '@/features/profile/ProfileView';

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

function vercelSourceToRegExp(source: string): RegExp {
  // Vercel source strings use path-to-regexp style `/(.*)` and negative lookaheads `/((?!...).*)`
  return new RegExp(`^${source}$`);
}

const makeCourse = (id: string, title: string, subject: Course['subject']): Course => ({
  id,
  title,
  subject,
  description: `${title} description`,
  iconName: 'BookOpen',
  primaryColor: '#4F46E5',
  secondaryColor: '#818CF8',
  skills: [],
  lessons: [],
  isActive: true,
});

const makeProfile = (courseId = 'course_math_01'): LearnerProfile => ({
  id: 'learner-w4b3-1',
  name: 'Aziza',
  firstName: 'Aziza',
  lastName: 'Karimova',
  selectedCourseId: courseId,
  goal: 'mastery',
  dailyMinutes: 15,
  initialLevel: 'intermediate',
  courseLevels: { [courseId]: 'intermediate' },
  xp: 120,
  streakDays: 3,
  lastActiveDate: '2026-11-30',
  scoresByCourse: {},
  completedLessonIds: [],
  completedNodeIds: [],
  completedReinforcementIds: [],
  createdAt: 1000,
});

const makeMathLesson = (): Lesson => ({
  id: 'lesson_math_functions_01',
  courseId: 'course_math_01',
  skillId: 'skill_math_functions',
  title: 'Chiziqli funksiyalar',
  estimatedMinutes: 12,
  summary: 'Summary',
  requiresMastery: true,
  steps: [
    {
      id: 'step_concept',
      stepNumber: 1,
      type: 'concept',
      title: 'Tushuncha',
      content: 'Asosiy nazariya',
    },
    {
      id: 'step_visual',
      stepNumber: 2,
      type: 'visual_example',
      title: 'Vizual misol',
      content: 'Grafik misoli',
    },
    {
      id: 'step_quiz',
      stepNumber: 3,
      type: 'interactive_question',
      title: 'Mashq',
      content: 'Savolga javob bering',
      interactiveQuestion: {
        id: 'q_math_func_1',
        courseId: 'course_math_01',
        skillId: 'skill_math_functions',
        text: 'f(x) = 2x + 1 uchun f(2) nechiga teng?',
        options: ['3', '4', '5', '6'],
        difficulty: 'easy',
        explanation: '',
      },
    },
  ],
  reinforcementExercise: {
    id: 'q_math_func_reinf_1',
    courseId: 'course_math_01',
    skillId: 'skill_math_functions',
    text: 'f(x) = 2x + 1 uchun f(3) nechiga teng?',
    options: ['5', '6', '7', '8'],
    difficulty: 'easy',
    explanation: '',
  },
});

describe('W4-B3 FIX-P2-20 Web Lesson Routing, Vercel Config, and Profile Parity', () => {
  const initialLessonStoreActions = {
    loadLesson: useLessonStore.getState().loadLesson,
    clearSession: useLessonStore.getState().clearSession,
  };
  const initialRoadmapStoreActions = {
    loadRoadmap: useRoadmapStore.getState().loadRoadmap,
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    useLessonStore.setState(initialLessonStoreActions);
    useRoadmapStore.setState(initialRoadmapStoreActions);
    vi.spyOn(supabase.auth, 'getSession').mockImplementation(async () => ({
      data: { session: mockBackend.session as never },
      error: null,
    }));
    vi.spyOn(supabase.auth, 'getUser').mockImplementation(async () => ({
      data: { user: (mockBackend.session?.user ?? null) as never },
      error: null,
    }));
    vi.spyOn(supabase.auth, 'onAuthStateChange').mockImplementation((cb) => {
      mockBackend.authChangeCallback = cb as (event: string, session: unknown) => void;
      return {
        data: {
          subscription: {
            id: 'sub-w4b3',
            callback: cb,
            unsubscribe: vi.fn(),
          },
        },
      };
    });
    vi.spyOn(supabase.auth, 'signInWithPassword').mockImplementation(async () => ({
      data: {
        user: mockBackend.session?.user as never,
        session: mockBackend.session as never,
      },
      error: null,
    }));
    setDemoRuntimeActive(false);
    mockBackend.configured = true;
    mockBackend.session = null;
    mockBackend.profileRow = null;
    mockBackend.learnerProfileRow = null;
    mockBackend.courseRows = [];
    mockBackend.skillRows = [];
    mockBackend.authChangeCallback = null;
    localStorage.clear();
    sessionStorage.clear();
    window.history.replaceState({}, '', '/');
    window.scrollTo = vi.fn();
    useLessonStore.getState().clearSession();
    useRoadmapStore.getState().clearSession();
    useCourseStore.getState().clearSession();
    useLearnerStore.getState().clearSession();
    await usePreferences.getState().setLanguage('uz', false);
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    setDemoRuntimeActive(false);
    useLessonStore.getState().clearSession();
    useRoadmapStore.getState().clearSession();
  });

  // =========================================================================
  // 1. Web Lesson Double-Fetch Deduplication (useLessonStore.ts)
  // =========================================================================
  it('deduplicates concurrent loadLesson(lessonId) calls while currentLesson is still null and invalidates cleanly on clearSession', async () => {
    const lessonDeferred = deferred<Lesson | null>();
    const engLesson: Lesson = {
      id: 'lesson_eng_starter',
      courseId: 'course_eng_01',
      skillId: 'skill_eng_vocab',
      title: 'Salomlashish',
      estimatedMinutes: 8,
      summary: 'Starter',
      steps: [
        {
          id: 's1',
          stepNumber: 1,
          type: 'concept',
          title: 'Hello',
          content: 'Salom',
        },
      ],
      reinforcementExercise: {
        id: 'q_reinf_eng_starter',
        courseId: 'course_eng_01',
        skillId: 'skill_eng_vocab',
        text: 'Choose the greeting',
        options: ['Hello', 'Goodbye'],
        difficulty: 'easy',
        explanation: '',
      },
    };

    const getLessonSpy = vi
      .spyOn(supabaseLessonRepository, 'getLessonById')
      .mockReturnValue(lessonDeferred.promise);

    const p1 = useLessonStore.getState().loadLesson('lesson_eng_starter');
    const p2 = useLessonStore.getState().loadLesson('lesson_eng_starter');

    expect(getLessonSpy).toHaveBeenCalledTimes(1);
    expect(useLessonStore.getState().isLoading).toBe(true);

    lessonDeferred.resolve(engLesson);
    await Promise.all([p1, p2]);

    expect(useLessonStore.getState().currentLesson?.id).toBe('lesson_eng_starter');
    expect(useLessonStore.getState().isLoading).toBe(false);

    // clearSession while another load is in flight prevents stale overwrite
    const staleDeferred = deferred<Lesson | null>();
    getLessonSpy.mockReturnValueOnce(staleDeferred.promise);
    useLessonStore.getState().clearSession();
    const p3 = useLessonStore.getState().loadLesson('lesson_eng_other');
    expect(getLessonSpy).toHaveBeenCalledTimes(2);
    useLessonStore.getState().clearSession();
    staleDeferred.resolve({ ...engLesson, id: 'lesson_eng_other' });
    await p3;
    expect(useLessonStore.getState().currentLesson).toBeNull();
  });

  // =========================================================================
  // 2. Unauthenticated Deep-Link returnTo (AppRouter.tsx)
  // =========================================================================
  it('saves valid relative returnTo on unauthenticated deep-link redirect to /login, restores it after auth, and clears on reset', async () => {
    const userId = '00000000-0000-4000-8000-000000000410';
    mockBackend.courseRows = [
      {
        id: 'course_eng_01',
        title: 'Ingliz tili',
        subject: 'english',
        description: 'CEFR English',
        is_active: true,
        is_archived: false,
      },
    ];
    mockBackend.skillRows = [
      {
        id: 'skill_eng_vocab',
        course_id: 'course_eng_01',
        name: 'Lug‘at',
        code: 'ENG_VOCAB',
        description: 'Vocab',
        order_index: 1,
        icon_name: 'BookOpen',
        is_archived: false,
      },
    ];
    vi.spyOn(supabaseLessonRepository, 'getLessonById').mockResolvedValue({
      id: 'lesson_eng_starter',
      courseId: 'course_eng_01',
      skillId: 'skill_eng_vocab',
      title: 'Starter Lesson',
      estimatedMinutes: 8,
      summary: 'Summary',
      steps: [{ id: 's1', stepNumber: 1, type: 'concept', title: 'Step 1', content: 'Content' }],
      reinforcementExercise: {
        id: 'q_reinf_eng_starter',
        courseId: 'course_eng_01',
        skillId: 'skill_eng_vocab',
        text: 'Choose the greeting',
        options: ['Hello', 'Goodbye'],
        difficulty: 'easy',
        explanation: '',
      },
    });

    // Unauthenticated user visits deep-linked lesson URL
    window.history.replaceState({}, '', '/?view=lesson&lessonId=lesson_eng_starter');

    render(
      <AuthContextModule.AuthProvider>
        <AppRouter />
      </AuthContextModule.AuthProvider>,
    );

    await waitFor(() => {
      expect(window.location.pathname).toBe('/login');
    });
    expect(sessionStorage.getItem('bilimyol_return_to')).toBe('/?view=lesson&lessonId=lesson_eng_starter');

    // User authenticates and has an active started course
    mockBackend.session = {
      access_token: 'tok-w4b3',
      token_type: 'bearer',
      user: { id: userId, email: 'ali@bilimyol.uz', user_metadata: { first_name: 'Ali' } },
    };
    mockBackend.profileRow = {
      id: userId,
      first_name: 'Ali',
      last_name: 'Valiyev',
      display_name: 'Ali Valiyev',
      email: 'ali@bilimyol.uz',
      avatar_url: '',
      role: 'student',
    };
    mockBackend.learnerProfileRow = {
      user_id: userId,
      selected_course_id: 'course_eng_01',
      goal: 'mastery',
      daily_minutes: 15,
      initial_level: 'beginner',
      course_levels: { course_eng_01: 'beginner' },
    };

    const emailInput = await screen.findByLabelText(/Email/i);
    const passwordInput = screen.getByLabelText(/Parol/i, { selector: 'input' });
    fireEvent.change(emailInput, { target: { value: 'ali@bilimyol.uz' } });
    fireEvent.change(passwordInput, { target: { value: 'Secret123!' } });
    fireEvent.click(screen.getByRole('button', { name: /^Kirish$/i }));

    await waitFor(() => {
      expect(window.location.search).toContain('view=lesson');
      expect(window.location.search).toContain('lessonId=lesson_eng_starter');
    });
    expect(sessionStorage.getItem('bilimyol_return_to')).toBeNull();

    // Cross-account isolation: registerSessionResetHandler clears bilimyol_return_to
    sessionStorage.setItem('bilimyol_return_to', '/?view=knowledge-map');
    resetAllSessionStores();
    expect(sessionStorage.getItem('bilimyol_return_to')).toBeNull();
  });

  it('rejects open-redirect and auth-loop returnTo values in sessionStorage', async () => {
    const userId = '00000000-0000-4000-8000-000000000411';
    mockBackend.courseRows = [
      {
        id: 'course_eng_01',
        title: 'Ingliz tili',
        subject: 'english',
        description: 'CEFR English',
        is_active: true,
        is_archived: false,
      },
    ];
    mockBackend.session = {
      access_token: 'tok-w4b3-sec',
      token_type: 'bearer',
      user: { id: userId, email: 'sec@bilimyol.uz' },
    };
    mockBackend.profileRow = {
      id: userId,
      first_name: 'Sec',
      last_name: 'Test',
      display_name: 'Sec Test',
      email: 'sec@bilimyol.uz',
      avatar_url: '',
      role: 'student',
    };
    mockBackend.learnerProfileRow = {
      user_id: userId,
      selected_course_id: 'course_eng_01',
      goal: 'mastery',
      daily_minutes: 15,
      initial_level: 'beginner',
      course_levels: { course_eng_01: 'beginner' },
    };

    for (const unsafeTarget of ['//evil.com', 'https://evil.com', '/login', '/register', '/callback', '/reset-password']) {
      sessionStorage.setItem('bilimyol_return_to', unsafeTarget);
      window.history.replaceState({}, '', '/login');

      const { unmount } = render(
        <AuthContextModule.AuthProvider>
          <AppRouter />
        </AuthContextModule.AuthProvider>,
      );

      await waitFor(() => {
        expect(window.location.search).toContain('view=dashboard');
      });
      expect(sessionStorage.getItem('bilimyol_return_to')).toBeNull();
      unmount();
      useLearnerStore.getState().clearSession();
      useCourseStore.getState().clearSession();
    }
  });

  // =========================================================================
  // 3. Math F5 Reload visual_example Review (InteractiveLessonView.tsx)
  // =========================================================================
  it('loads roadmap on Math F5 reload when roadmap is null and restores to visual_example step if node is in reinforcement', async () => {
    setDemoRuntimeActive(true);
    mockBackend.configured = false;

    const mathCourse = makeCourse('course_math_01', 'Matematika', 'mathematics');
    const mathLesson = makeMathLesson();
    const accountId = 'learner-w4b3-1';

    // Simulate user previously reaching step 2 (quiz) before F5 reload
    saveLessonPosition(accountId, mathLesson, 2, []);

    const reinforcementRoadmap: LearningPath = {
      id: 'roadmap_course_math_01',
      courseId: 'course_math_01',
      title: 'Matematika',
      activeNodeId: 'node_math_func_1',
      updatedAt: 1000,
      nodes: [
        {
          id: 'node_math_func_1',
          courseId: 'course_math_01',
          skillId: 'skill_math_functions',
          title: 'Chiziqli funksiyalar',
          description: 'Functions',
          prerequisites: [],
          requiredScore: 70,
          status: 'reinforcement',
          isReinforcement: false,
          targetLessonId: 'lesson_math_functions_01',
          estimatedMinutes: 12,
          order: 1,
        },
      ],
    };

    const loadRoadmapSpy = vi.fn().mockImplementation(async () => {
      useRoadmapStore.setState({ roadmap: reinforcementRoadmap, isLoading: false, error: null });
    });

    useCourseStore.setState({ activeCourse: mathCourse, activeCourseSkills: [] });
    useLearnerStore.setState({ profile: makeProfile('course_math_01') });
    useRoadmapStore.setState({ roadmap: null, error: null, loadRoadmap: loadRoadmapSpy });
    useLessonStore.setState({
      currentLesson: mathLesson,
      lessonSessionId: 1,
      currentStepIndex: 0,
      isLoading: false,
      answeredQuestionIds: [],
      loadLesson: vi.fn().mockResolvedValue(undefined),
      clearSession: vi.fn(),
    });

    vi.spyOn(UseAuthModule, 'useAuth').mockReturnValue({
      user: null,
      session: null,
      profile: {
        id: accountId,
        firstName: 'Aziza',
        lastName: 'Karimova',
        email: 'aziza@bilimyol.uz',
        role: 'student',
      },
      isLoading: false,
      isDemoMode: true,
      isPasswordRecovery: false,
      signIn: vi.fn(),
      signUp: vi.fn(),
      signOut: vi.fn(),
      resetPassword: vi.fn(),
      resendConfirmation: vi.fn(),
      updatePassword: vi.fn(),
      updateProfile: vi.fn(),
      refreshProfile: vi.fn(),
      completeAuthCallback: vi.fn(),
      setDemoUser: vi.fn(),
    });

    render(
      <InteractiveLessonView
        lessonId="lesson_math_functions_01"
        onFinish={vi.fn()}
        onBackToRoadmap={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(loadRoadmapSpy).toHaveBeenCalledWith('course_math_01');
      expect(useLessonStore.getState().currentStepIndex).toBe(1);
    });
    expect(screen.getByRole('heading', { name: 'Vizual misol' })).toBeInTheDocument();
  });

  it('falls back to saved local position if roadmap load fails on Math F5 reload', async () => {
    setDemoRuntimeActive(true);
    mockBackend.configured = false;

    const mathCourse = makeCourse('course_math_01', 'Matematika', 'mathematics');
    const mathLesson = makeMathLesson();
    const accountId = 'learner-w4b3-1';
    saveLessonPosition(accountId, mathLesson, 2, []);

    const loadRoadmapSpy = vi.fn().mockImplementation(async () => {
      useRoadmapStore.setState({ roadmap: null, isLoading: false, error: 'Network error' });
    });

    useCourseStore.setState({ activeCourse: mathCourse, activeCourseSkills: [] });
    useLearnerStore.setState({ profile: makeProfile('course_math_01') });
    useRoadmapStore.setState({ roadmap: null, error: null, loadRoadmap: loadRoadmapSpy });
    useLessonStore.setState({
      currentLesson: mathLesson,
      lessonSessionId: 2,
      currentStepIndex: 0,
      isLoading: false,
      answeredQuestionIds: [],
      loadLesson: vi.fn().mockResolvedValue(undefined),
      clearSession: vi.fn(),
    });

    vi.spyOn(UseAuthModule, 'useAuth').mockReturnValue({
      user: null,
      session: null,
      profile: {
        id: accountId,
        firstName: 'Aziza',
        lastName: 'Karimova',
        email: 'aziza@bilimyol.uz',
        role: 'student',
      },
      isLoading: false,
      isDemoMode: true,
      isPasswordRecovery: false,
      signIn: vi.fn(),
      signUp: vi.fn(),
      signOut: vi.fn(),
      resetPassword: vi.fn(),
      resendConfirmation: vi.fn(),
      updatePassword: vi.fn(),
      updateProfile: vi.fn(),
      refreshProfile: vi.fn(),
      completeAuthCallback: vi.fn(),
      setDemoUser: vi.fn(),
    });

    render(
      <InteractiveLessonView
        lessonId="lesson_math_functions_01"
        onFinish={vi.fn()}
        onBackToRoadmap={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(loadRoadmapSpy).toHaveBeenCalledWith('course_math_01');
      expect(useLessonStore.getState().currentStepIndex).toBe(2);
    });
    expect(screen.getByRole('heading', { name: 'Mashq' })).toBeInTheDocument();
  });

  it('still awaits loadRoadmap and restores to visual_example on Math F5 reload when a pre-existing stale roadmapError is present', async () => {
    setDemoRuntimeActive(true);
    mockBackend.configured = false;

    const mathCourse = makeCourse('course_math_01', 'Matematika', 'mathematics');
    const mathLesson = makeMathLesson();
    const accountId = 'learner-w4b3-1';
    saveLessonPosition(accountId, mathLesson, 2, []);

    const reinforcementRoadmap: LearningPath = {
      id: 'roadmap_course_math_01',
      courseId: 'course_math_01',
      title: 'Matematika',
      activeNodeId: 'node_math_func_1',
      updatedAt: 1000,
      nodes: [
        {
          id: 'node_math_func_1',
          courseId: 'course_math_01',
          skillId: 'skill_math_functions',
          title: 'Chiziqli funksiyalar',
          description: 'Functions',
          prerequisites: [],
          requiredScore: 70,
          status: 'reinforcement',
          isReinforcement: false,
          targetLessonId: 'lesson_math_functions_01',
          estimatedMinutes: 12,
          order: 1,
        },
      ],
    };

    const roadmapLoadDeferred = deferred<void>();
    const loadRoadmapSpy = vi.fn().mockImplementation(async () => {
      await roadmapLoadDeferred.promise;
      useRoadmapStore.setState({ roadmap: reinforcementRoadmap, isLoading: false, error: null });
    });

    useCourseStore.setState({ activeCourse: mathCourse, activeCourseSkills: [] });
    useLearnerStore.setState({ profile: makeProfile('course_math_01') });
    // Pre-existing stale error in roadmap store before F5 reload finishes loading
    useRoadmapStore.setState({ roadmap: null, error: 'Stale roadmap error', loadRoadmap: loadRoadmapSpy });
    useLessonStore.setState({
      currentLesson: mathLesson,
      lessonSessionId: 3,
      currentStepIndex: 0,
      isLoading: false,
      answeredQuestionIds: [],
      loadLesson: vi.fn().mockResolvedValue(undefined),
      clearSession: vi.fn(),
    });

    vi.spyOn(UseAuthModule, 'useAuth').mockReturnValue({
      user: null,
      session: null,
      profile: {
        id: accountId,
        firstName: 'Aziza',
        lastName: 'Karimova',
        email: 'aziza@bilimyol.uz',
        role: 'student',
      },
      isLoading: false,
      isDemoMode: true,
      isPasswordRecovery: false,
      signIn: vi.fn(),
      signUp: vi.fn(),
      signOut: vi.fn(),
      resetPassword: vi.fn(),
      resendConfirmation: vi.fn(),
      updatePassword: vi.fn(),
      updateProfile: vi.fn(),
      refreshProfile: vi.fn(),
      completeAuthCallback: vi.fn(),
      setDemoUser: vi.fn(),
    });

    render(
      <InteractiveLessonView
        lessonId="lesson_math_functions_01"
        onFinish={vi.fn()}
        onBackToRoadmap={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(loadRoadmapSpy).toHaveBeenCalledWith('course_math_01');
    });
    // Must not jump to saved step 2 while loadRoadmap is still pending
    expect(useLessonStore.getState().currentStepIndex).toBe(0);

    await act(async () => {
      roadmapLoadDeferred.resolve();
      await Promise.resolve();
    });

    await waitFor(() => {
      expect(useLessonStore.getState().currentStepIndex).toBe(1);
    });
    expect(screen.getByRole('heading', { name: 'Vizual misol' })).toBeInTheDocument();
  });

  it('passes null to activeLearningTracker.setLesson for deterministic fallback lessons while still starting course tracking', async () => {
    const userId = '00000000-0000-4000-8000-000000000412';
    mockBackend.courseRows = [
      {
        id: 'course_eng_01',
        title: 'Ingliz tili',
        subject: 'english',
        description: 'CEFR English',
        is_active: true,
        is_archived: false,
      },
    ];
    mockBackend.skillRows = [
      {
        id: 'skill_eng_vocab',
        course_id: 'course_eng_01',
        name: 'Lug‘at',
        code: 'ENG_VOCAB',
        description: 'Vocab',
        order_index: 1,
        icon_name: 'BookOpen',
        is_archived: false,
      },
    ];
    mockBackend.session = {
      access_token: 'tok-w4b3-hb',
      token_type: 'bearer',
      user: { id: userId, email: 'hb@bilimyol.uz', user_metadata: { first_name: 'HB' } },
    };
    mockBackend.profileRow = {
      id: userId,
      first_name: 'HB',
      last_name: 'Test',
      display_name: 'HB Test',
      email: 'hb@bilimyol.uz',
      avatar_url: '',
      role: 'student',
    };
    mockBackend.learnerProfileRow = {
      user_id: userId,
      selected_course_id: 'course_eng_01',
      goal: 'mastery',
      daily_minutes: 15,
      initial_level: 'beginner',
      course_levels: { course_eng_01: 'beginner' },
    };

    const fallbackLesson: Lesson = {
      id: 'lesson_fallback_skill_eng_vocab',
      courseId: 'course_eng_01',
      skillId: 'skill_eng_vocab',
      title: 'Fallback Vocab',
      estimatedMinutes: 10,
      summary: 'Fallback summary',
      isDeterministicFallback: true,
      isFormativeOnly: true,
      steps: [{ id: 's1', stepNumber: 1, type: 'concept', title: 'Step 1', content: 'Content' }],
      reinforcementExercise: {
        id: 'q_fb_1',
        courseId: 'course_eng_01',
        skillId: 'skill_eng_vocab',
        text: 'Pick A',
        options: ['A', 'B'],
        difficulty: 'easy',
        explanation: '',
      },
    };

    vi.spyOn(supabaseLessonRepository, 'getLessonById').mockResolvedValue(fallbackLesson);
    const startSpy = vi.spyOn(activeLearningTracker, 'start').mockImplementation(() => {});
    const setLessonSpy = vi.spyOn(activeLearningTracker, 'setLesson').mockImplementation(() => {});
    const stopSpy = vi.spyOn(activeLearningTracker, 'stop').mockImplementation(() => {});

    window.history.replaceState({}, '', '/?view=lesson&lessonId=lesson_fallback_skill_eng_vocab');

    render(
      <AuthContextModule.AuthProvider>
        <AppRouter />
      </AuthContextModule.AuthProvider>,
    );

    await waitFor(() => {
      expect(startSpy).toHaveBeenCalledWith('course_eng_01');
      expect(useLessonStore.getState().currentLesson?.id).toBe('lesson_fallback_skill_eng_vocab');
    });

    expect(setLessonSpy).not.toHaveBeenCalledWith('lesson_fallback_skill_eng_vocab');
    expect(setLessonSpy).toHaveBeenCalledWith(null);
    stopSpy.mockClear();
  });

  // =========================================================================
  // 4. vercel.json Media Cache & Rewrite Rules (vercel.json)
  // =========================================================================
  it('configures static Cache-Control for /lesson-media/ and /videos/ and excludes them from max-age=0 and SPA index.html rewrite', () => {
    const vercel = JSON.parse(fs.readFileSync(path.resolve(process.cwd(), 'vercel.json'), 'utf8')) as {
      headers: Array<{ source: string; headers: Array<{ key: string; value: string }> }>;
      rewrites: Array<{ source: string; destination: string }>;
    };

    const lessonMediaHeaderRule = vercel.headers.find((h) => h.source === '/lesson-media/(.*)');
    const videosHeaderRule = vercel.headers.find((h) => h.source === '/videos/(.*)');
    expect(lessonMediaHeaderRule).toBeTruthy();
    expect(videosHeaderRule).toBeTruthy();
    expect(
      lessonMediaHeaderRule!.headers.find((h) => h.key === 'Cache-Control')?.value,
    ).toBe('public, max-age=86400, stale-while-revalidate=604800');
    expect(
      videosHeaderRule!.headers.find((h) => h.key === 'Cache-Control')?.value,
    ).toBe('public, max-age=86400, stale-while-revalidate=604800');

    const noCacheRule = vercel.headers.find((h) =>
      h.headers.some((hdr) => hdr.key === 'Cache-Control' && hdr.value.includes('max-age=0')),
    );
    expect(noCacheRule).toBeTruthy();
    const noCacheRegex = vercelSourceToRegExp(noCacheRule!.source);
    expect(noCacheRegex.test('/lesson-media/audio/test.wav')).toBe(false);
    expect(noCacheRegex.test('/videos/intro.mp4')).toBe(false);
    expect(noCacheRegex.test('/index.html')).toBe(true);

    const spaRewrite = vercel.rewrites.find((r) => r.destination === '/index.html');
    expect(spaRewrite).toBeTruthy();
    const spaRegex = vercelSourceToRegExp(spaRewrite!.source);
    expect(spaRegex.test('/lesson-media/audio/test.wav')).toBe(false);
    expect(spaRegex.test('/videos/intro.mp4')).toBe(false);
    expect(spaRegex.test('/dashboard')).toBe(true);
  });

  // =========================================================================
  // 5. Profile Settings Parity (AppRouter.tsx + ProfileView.tsx)
  // =========================================================================
  it('syncs ProfileView name inputs across profile switches, wires key={profile?.id} in AppRouter, and exposes Demo Reset when isDemoMode is true', async () => {
    const routerSrc = fs.readFileSync(
      path.resolve(process.cwd(), 'src/app/router/AppRouter.tsx'),
      'utf8',
    );
    expect(routerSrc).toMatch(/<LazyProfileView[^>]*key=\{profile\?\.id/);

    const resetAllSpy = vi.fn().mockResolvedValue(undefined);
    useCourseStore.setState({ activeCourse: makeCourse('course_eng_01', 'Ingliz tili', 'english') });
    useLearnerStore.setState({
      profile: makeProfile('course_eng_01'),
      getLearningReminders: vi.fn().mockResolvedValue(true),
      resetAll: resetAllSpy,
    });

    const authStub = {
      user: null,
      session: null,
      profile: {
        id: 'user-a',
        firstName: 'Ali',
        lastName: 'Valiyev',
        email: 'ali@bilimyol.uz',
        role: 'student' as const,
      },
      isLoading: false,
      isDemoMode: true,
      isPasswordRecovery: false,
      signIn: vi.fn(),
      signUp: vi.fn(),
      signOut: vi.fn(),
      resetPassword: vi.fn(),
      resendConfirmation: vi.fn(),
      updatePassword: vi.fn(),
      updateProfile: vi.fn().mockResolvedValue({ error: null }),
      refreshProfile: vi.fn(),
      completeAuthCallback: vi.fn(),
      setDemoUser: vi.fn(),
    };

    const useAuthSpy = vi.spyOn(UseAuthModule, 'useAuth').mockReturnValue(authStub);

    const { rerender } = render(
      <ProfileView
        onSignOut={vi.fn()}
        onChooseSubject={vi.fn()}
        onOpenLearningPlan={vi.fn()}
      />,
    );

    expect(screen.getByLabelText(/^Ism$/i)).toHaveValue('Ali');
    expect(screen.getByLabelText(/^Familiya$/i)).toHaveValue('Valiyev');

    // Switch profile without unmounting standalone ProfileView
    useAuthSpy.mockReturnValue({
      ...authStub,
      profile: {
        id: 'user-b',
        firstName: 'Madina',
        lastName: 'Karimova',
        email: 'madina@bilimyol.uz',
        role: 'student',
      },
    });
    rerender(
      <ProfileView
        onSignOut={vi.fn()}
        onChooseSubject={vi.fn()}
        onOpenLearningPlan={vi.fn()}
      />,
    );

    await waitFor(() => {
      expect(screen.getByLabelText(/^Ism$/i)).toHaveValue('Madina');
      expect(screen.getByLabelText(/^Familiya$/i)).toHaveValue('Karimova');
    });

    // Demo Reset button calls resetAll() and displays status feedback
    const resetBtn = screen.getByRole('button', { name: /Demo holatni tozalash/i });
    await act(async () => {
      fireEvent.click(resetBtn);
    });
    expect(resetAllSpy).toHaveBeenCalledTimes(1);
    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('Demo maʼlumotlar boshlang‘ich holatga qaytarildi');
    });

    // Non-demo mode hides Demo Reset button
    useAuthSpy.mockReturnValue({ ...authStub, isDemoMode: false });
    rerender(
      <ProfileView
        onSignOut={vi.fn()}
        onChooseSubject={vi.fn()}
        onOpenLearningPlan={vi.fn()}
      />,
    );
    expect(screen.queryByRole('button', { name: /Demo holatni tozalash/i })).not.toBeInTheDocument();

    // Demo Reset error path displays role="alert"
    useLearnerStore.setState({
      resetAll: vi.fn().mockRejectedValue(new Error('Reset failed')),
    });
    useAuthSpy.mockReturnValue({ ...authStub, isDemoMode: true });
    rerender(
      <ProfileView
        onSignOut={vi.fn()}
        onChooseSubject={vi.fn()}
        onOpenLearningPlan={vi.fn()}
      />,
    );
    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: /Demo holatni tozalash/i }));
    });
    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Demo maʼlumotlarni qaytarishda xatolik yuz berdi');
    });
  });
});
