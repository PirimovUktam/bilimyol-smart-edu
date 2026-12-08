// @vitest-environment jsdom
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import * as supabaseModule from '@/core/config/supabase';
import { AuthProvider } from '@/core/context/AuthContext';
import { usePreferences } from '@/core/preferences/preferences';
import { setDemoRuntimeActive } from '@/core/runtime/demoRuntime';
import { activeLearningTracker } from '@/core/services/ActiveLearningTracker';
import { learningDate } from '@/core/utils/learningDate';
import { InMemoryLearnerRepository } from '@/data/repositories/InMemoryLearnerRepository';
import { SupabaseLessonRepository } from '@/data/repositories/SupabaseLessonRepository';
import { useCourseStore } from '@/app/store/useCourseStore';
import { useLearnerStore } from '@/app/store/useLearnerStore';
import { useRoadmapStore } from '@/app/store/useRoadmapStore';
import type { Course } from '@/domain/entities/Course';
import type { DailyTimeCommitment } from '@/core/types/common';
import type { LearnerProfile } from '@/domain/entities/LearnerProfile';
import type { Lesson } from '@/domain/entities/Lesson';
import { DashboardView } from '@/features/dashboard/DashboardView';

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const makeCourse = (): Course => ({
  id: 'course_eng_01',
  title: 'Ingliz tili',
  subject: 'english',
  description: 'CEFR English',
  iconName: 'Languages',
  primaryColor: '#4F46E5',
  secondaryColor: '#818CF8',
  skills: ['skill_eng_vocab'],
  lessons: ['l1', 'l2', 'l3', 'l4'],
  isActive: true,
});

const makeProfile = (overrides: Partial<LearnerProfile> = {}): LearnerProfile => ({
  id: 'learner_w4b3_1',
  name: 'Madina',
  firstName: 'Madina',
  lastName: 'Karimova',
  selectedCourseId: 'course_eng_01',
  goal: 'mastery',
  dailyMinutes: 30,
  initialLevel: 'beginner',
  courseLevels: { course_eng_01: 'beginner' },
  xp: 20,
  streakDays: 0,
  lastActiveDate: '2026-11-30',
  scoresByCourse: {},
  completedLessonIds: ['l1', 'l2'],
  completedNodeIds: [],
  completedReinforcementIds: [],
  createdAt: 1000,
  ...overrides,
});

describe('W4-B3 Retention & Analytics (FIX-P1-03 & FIX-P1-41)', () => {
  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    usePreferences.setState({ language: 'uz', theme: 'light' });
    setDemoRuntimeActive(true);
    vi.spyOn(useLearnerStore.getState(), 'getLearningReminders').mockResolvedValue(false);
    vi.spyOn(useRoadmapStore.getState(), 'loadRoadmap').mockResolvedValue();
  });

  afterEach(() => {
    activeLearningTracker.stop();
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
    setDemoRuntimeActive(false);
    useCourseStore.getState().clearSession();
    useLearnerStore.getState().clearSession();
    useRoadmapStore.getState().clearSession();
  });

  describe('FIX-P1-03: Dashboard daily goal & Asia/Tashkent demo date', () => {
    it('binds "Bugungi maqsad" card to todayActiveMinutes / dailyMinutes (capped at 100%), refreshes on XP change, and handles error/retry', async () => {
      const course = makeCourse();
      const today = learningDate(0);

      useCourseStore.setState({
        courses: [course],
        activeCourse: course,
        activeCourseSkills: [],
        isLoading: false,
      });
      useLearnerStore.setState({
        profile: makeProfile({ dailyMinutes: 30, completedLessonIds: ['l1', 'l2'], xp: 20 }),
        isLoading: false,
      });

      const getDailyActivitySpy = vi
        .spyOn(useLearnerStore.getState(), 'getDailyActivity')
        .mockResolvedValueOnce([
          { date: today, activeMinutes: 0, xpEarned: 0, lessonsCompleted: 0 },
        ])
        .mockRejectedValueOnce(new Error('Network error'))
        .mockResolvedValueOnce([
          { date: today, activeMinutes: 15, xpEarned: 10, lessonsCompleted: 0 },
        ])
        .mockResolvedValueOnce([
          { date: today, activeMinutes: 45, xpEarned: 20, lessonsCompleted: 1 },
        ]);

      render(
        <AuthProvider>
          <DashboardView
            onContinueLesson={vi.fn()}
            onOpenRoadmap={vi.fn()}
            onOpenCourses={vi.fn()}
            onOpenOnboarding={vi.fn()}
            onStartPlacement={vi.fn()}
            onOpenAITutor={vi.fn()}
            onOpenProgress={vi.fn()}
            onOpenProfile={vi.fn()}
          />
        </AuthProvider>,
      );

      const dailyCard = screen.getByRole('region', { name: /Bugungi maqsad/i });
      // Even though lifetime course progress is 2/4 = 50%, daily goal starts at 0 / 30 daq (0%)
      await waitFor(() => {
        expect(within(dailyCard).getByText('0 / 30 daq')).toBeInTheDocument();
      });
      expect(within(dailyCard).getByText('0%')).toBeInTheDocument();
      expect(within(dailyCard).queryByText(/dars tugallangan/i)).not.toBeInTheDocument();

      // Simulate XP change returning from study -> triggers error on 2nd fetch, then retry succeeds with 15/30 -> 50%
      act(() => {
        useLearnerStore.setState({
          profile: makeProfile({ dailyMinutes: 30, completedLessonIds: ['l1', 'l2'], xp: 40 }),
        });
      });

      await waitFor(() => {
        expect(within(dailyCard).getByRole('alert')).toBeInTheDocument();
      });

      fireEvent.click(within(dailyCard).getByRole('button', { name: /Qayta urinish/i }));

      await waitFor(() => {
        expect(within(dailyCard).getByText('15 / 30 daq')).toBeInTheDocument();
      });
      expect(within(dailyCard).getByText('50%')).toBeInTheDocument();

      // Exceeding target (45 / 30) caps percentage at 100%
      act(() => {
        useLearnerStore.setState({
          profile: makeProfile({
            dailyMinutes: 30,
            completedLessonIds: ['l1', 'l2'],
            xp: 60,
            lastActiveDate: today,
          }),
        });
      });

      await waitFor(() => {
        expect(within(dailyCard).getByText('45 / 30 daq')).toBeInTheDocument();
      });
      expect(within(dailyCard).getByText('100%')).toBeInTheDocument();
      expect(getDailyActivitySpy).toHaveBeenCalledTimes(4);
    });

    it('renders 0 / 30 daq (0%) for "Bugungi maqsad" when activity only contains yesterday and no row for today, and guards dailyMinutes <= 0 to 15', async () => {
      const course = makeCourse();
      const yesterday = learningDate(-1);

      useCourseStore.setState({
        courses: [course],
        activeCourse: course,
        activeCourseSkills: [],
        isLoading: false,
      });
      useLearnerStore.setState({
        profile: makeProfile({ dailyMinutes: 30, completedLessonIds: ['l1'], xp: 20 }),
        isLoading: false,
      });

      vi.spyOn(useLearnerStore.getState(), 'getDailyActivity').mockResolvedValueOnce([
        { date: yesterday, activeMinutes: 25, xpEarned: 30, lessonsCompleted: 1 },
      ]);

      const { unmount } = render(
        <AuthProvider>
          <DashboardView
            onContinueLesson={vi.fn()}
            onOpenRoadmap={vi.fn()}
            onOpenCourses={vi.fn()}
            onOpenOnboarding={vi.fn()}
            onStartPlacement={vi.fn()}
            onOpenAITutor={vi.fn()}
            onOpenProgress={vi.fn()}
            onOpenProfile={vi.fn()}
          />
        </AuthProvider>,
      );

      const dailyCard = screen.getByRole('region', { name: /Bugungi maqsad/i });
      await waitFor(() => {
        expect(within(dailyCard).getByText('0 / 30 daq')).toBeInTheDocument();
      });
      expect(within(dailyCard).getByText('0%')).toBeInTheDocument();
      expect(within(dailyCard).queryByText('25 / 30 daq')).not.toBeInTheDocument();
      unmount();

      // Guard non-positive dailyMinutes (0 -> 15)
      useLearnerStore.setState({
        // A legacy/corrupted persisted value outside the DailyTimeCommitment union; the UI must clamp it.
        profile: makeProfile({ dailyMinutes: 0 as unknown as DailyTimeCommitment, completedLessonIds: ['l1'], xp: 20 }),
        isLoading: false,
      });
      vi.spyOn(useLearnerStore.getState(), 'getDailyActivity').mockResolvedValueOnce([
        { date: yesterday, activeMinutes: 25, xpEarned: 30, lessonsCompleted: 1 },
      ]);

      render(
        <AuthProvider>
          <DashboardView
            onContinueLesson={vi.fn()}
            onOpenRoadmap={vi.fn()}
            onOpenCourses={vi.fn()}
            onOpenOnboarding={vi.fn()}
            onStartPlacement={vi.fn()}
            onOpenAITutor={vi.fn()}
            onOpenProgress={vi.fn()}
            onOpenProfile={vi.fn()}
          />
        </AuthProvider>,
      );

      const guardedCard = screen.getByRole('region', { name: /Bugungi maqsad/i });
      await waitFor(() => {
        expect(within(guardedCard).getByText('0 / 15 daq')).toBeInTheDocument();
      });
      expect(within(guardedCard).getByText('0%')).toBeInTheDocument();
    });

    it('uses Asia/Tashkent UTC+5 date in InMemoryLearnerRepository.recordDailyActivity and tracks activeMinutes', async () => {
      vi.useFakeTimers();
      // 22:30 UTC on 2026-11-30 is 03:30 on 2026-12-01 in Asia/Tashkent (UTC+5)
      vi.setSystemTime(new Date('2026-11-30T22:30:00Z'));

      const repo = new InMemoryLearnerRepository();
      await repo.recordDailyActivity(undefined, 300);

      const profile = await repo.getProfile();
      expect(profile.lastActiveDate).toBe('2026-12-01');

      const [todayStats] = await repo.getDailyActivity(1);
      expect(todayStats.date).toBe('2026-12-01');
      expect(todayStats.activeMinutes).toBe(5);
    });
  });

  describe('FIX-P1-41: getLessonByCourseAndSkill cache & <25s ActiveLearningTracker flush', () => {
    it('queries learner_generated_lessons (non-Math, non-expired) and liveRuntimeLessons in getLessonByCourseAndSkill', async () => {
      setDemoRuntimeActive(false);
      vi.spyOn(supabaseModule, 'isSupabaseConfigured', 'get').mockReturnValue(true);
      vi.spyOn(supabaseModule.supabase.auth, 'getUser').mockResolvedValue({
        data: { user: { id: 'user-cache-1' } as never },
        error: null,
      });

      const queries: Array<{ table: string; eqs: Array<[string, unknown]>; ors: string[] }> = [];
      let generatedRow: Record<string, unknown> | null = {
        id: 'lesson_ai_vocab_cached',
        course_id: 'course_eng_01',
        skill_id: 'skill_eng_vocab',
        title: 'AI Cached Vocab',
        summary: 'Generated summary',
        estimated_minutes: 12,
        is_ai_generated: true,
        is_fallback: false,
        steps: [
          {
            id: 's1',
            stepNumber: 1,
            type: 'theory',
            title: 'Intro',
            content: 'Vocab intro',
          },
        ],
        reinforcement_exercise: {
          id: 'q_ai_vocab_1',
          text: 'Choose greeting',
          options: ['Hello', 'Bye'],
          difficulty: 'easy',
        },
      };

      vi.spyOn(supabaseModule.supabase, 'from').mockImplementation(((table: string) => {
        const entry = { table, eqs: [] as Array<[string, unknown]>, ors: [] as string[] };
        queries.push(entry);
        const builder = {
          select: () => builder,
          eq: (col: string, val: unknown) => {
            entry.eqs.push([col, val]);
            return builder;
          },
          or: (expr: string) => {
            entry.ors.push(expr);
            return builder;
          },
          order: () => builder,
          limit: () => builder,
          maybeSingle: async () => ({
            data: table === 'learner_generated_lessons' ? generatedRow : null,
            error: null,
          }),
        };
        return builder as never;
      }) as never);

      const repo = new SupabaseLessonRepository();
      const cached = await repo.getLessonByCourseAndSkill('course_eng_01', 'skill_eng_vocab');
      expect(cached?.id).toBe('lesson_ai_vocab_cached');

      const genQuery = queries.find((q) => q.table === 'learner_generated_lessons');
      expect(genQuery).toBeDefined();
      expect(genQuery?.eqs).not.toContainEqual(['is_locked', false]);
      expect(genQuery?.ors.some((o) => o.includes('expires_at'))).toBe(true);

      // When learner_generated_lessons returns null, liveRuntimeLessons is checked (excluding fallbacks)
      generatedRow = null;
      const fallbackLesson: Lesson = {
        id: 'lesson_fallback_vocab',
        courseId: 'course_eng_01',
        skillId: 'skill_eng_vocab',
        title: 'Fallback',
        estimatedMinutes: 10,
        summary: 'Fallback',
        isDeterministicFallback: true,
        steps: [],
        reinforcementExercise: {
          id: 'q_fb',
          courseId: 'course_eng_01',
          skillId: 'skill_eng_vocab',
          text: 'Q',
          options: ['A', 'B'],
          difficulty: 'easy',
          explanation: '',
        },
      };
      await repo.saveLesson(fallbackLesson);
      expect(await repo.getLessonByCourseAndSkill('course_eng_01', 'skill_eng_vocab')).toBeNull();

      const runtimeLesson: Lesson = {
        ...fallbackLesson,
        id: 'lesson_ai_runtime_vocab',
        title: 'Runtime Lesson',
        isDeterministicFallback: false,
      };
      await repo.saveLesson(runtimeLesson);
      const fromRuntime = await repo.getLessonByCourseAndSkill('course_eng_01', 'skill_eng_vocab');
      expect(fromRuntime?.id).toBe('lesson_ai_runtime_vocab');

      // Math Mastery never queries learner_generated_lessons
      queries.length = 0;
      await repo.getLessonByCourseAndSkill('course_math_01', 'skill_math_functions');
      expect(queries.some((q) => q.table === 'learner_generated_lessons')).toBe(false);
    });

    it('awaits in-flight initial heartbeat and flushes <25s study sessions on stop() and exit events even when hidden', async () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-11-30T10:00:00Z'));

      vi.spyOn(document, 'hasFocus').mockReturnValue(true);
      Object.defineProperty(document, 'hidden', { configurable: true, value: false });
      Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });

      vi.spyOn(supabaseModule.supabase.auth, 'getSession').mockResolvedValue({
        data: { session: { access_token: 'tok', user: { id: 'u1' } } as never },
        error: null,
      });

      const firstRpc = deferred<{ data: unknown; error: null }>();
      const rpcOrder: string[] = [];
      let rpcCount = 0;
      const rpcSpy = vi.spyOn(supabaseModule.supabase, 'rpc').mockImplementation((fnName: string) => {
        const callIndex = ++rpcCount;
        rpcOrder.push(`start:${fnName}:${callIndex}`);
        if (callIndex === 1) {
          return firstRpc.promise.then((res) => {
            rpcOrder.push(`end:${fnName}:${callIndex}`);
            return res;
          }) as never;
        }
        rpcOrder.push(`end:${fnName}:${callIndex}`);
        return Promise.resolve({ data: { active_seconds: 10 }, error: null }) as never;
      });

      activeLearningTracker.start('course_math_01');
      activeLearningTracker.setLesson('lesson_math_functions_01');

      // Advance 10s (<25s interval) and stop while initial RPC is still in-flight and tab becomes hidden
      await vi.advanceTimersByTimeAsync(10_000);
      Object.defineProperty(document, 'hidden', { configurable: true, value: true });
      vi.spyOn(document, 'hasFocus').mockReturnValue(false);

      activeLearningTracker.stop();
      expect(rpcSpy).toHaveBeenCalledTimes(1);

      firstRpc.resolve({ data: { active_seconds: 0 }, error: null });
      await vi.waitFor(() => {
        expect(rpcSpy).toHaveBeenCalledTimes(2);
      });

      expect(rpcOrder).toEqual([
        'start:record_session_heartbeat:1',
        'end:record_session_heartbeat:1',
        'start:record_session_heartbeat:2',
        'end:record_session_heartbeat:2',
      ]);

      // Also verify visibilitychange -> hidden flushes active session
      rpcSpy.mockClear();
      Object.defineProperty(document, 'hidden', { configurable: true, value: false });
      vi.spyOn(document, 'hasFocus').mockReturnValue(true);

      const secondStartRpc = Promise.resolve({ data: { active_seconds: 0 }, error: null });
      rpcSpy.mockImplementation(() => secondStartRpc as never);

      activeLearningTracker.start('course_eng_01');
      await vi.waitFor(() => {
        expect(rpcSpy).toHaveBeenCalledTimes(1);
      });

      await vi.advanceTimersByTimeAsync(8_000);
      Object.defineProperty(document, 'hidden', { configurable: true, value: true });
      Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
      document.dispatchEvent(new Event('visibilitychange'));

      await vi.waitFor(() => {
        expect(rpcSpy).toHaveBeenCalledTimes(2);
      });

      // Idle guard (>120s since last interaction) prevents stale flush on pagehide/stop
      rpcSpy.mockClear();
      await vi.advanceTimersByTimeAsync(130_000);
      window.dispatchEvent(new Event('pagehide'));
      activeLearningTracker.stop();
      await Promise.resolve();
      expect(rpcSpy).not.toHaveBeenCalled();

      // Active session flushes on pagehide even when hidden
      Object.defineProperty(document, 'hidden', { configurable: true, value: false });
      vi.spyOn(document, 'hasFocus').mockReturnValue(true);
      activeLearningTracker.start('course_eng_01');
      await vi.waitFor(() => {
        expect(rpcSpy).toHaveBeenCalledTimes(1);
      });
      await vi.advanceTimersByTimeAsync(5_000);
      Object.defineProperty(document, 'hidden', { configurable: true, value: true });
      window.dispatchEvent(new Event('pagehide'));
      await vi.waitFor(() => {
        expect(rpcSpy).toHaveBeenCalledTimes(2);
      });
    });
  });
});
