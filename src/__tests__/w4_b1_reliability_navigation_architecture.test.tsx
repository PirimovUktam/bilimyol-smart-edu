// @vitest-environment jsdom
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { RouteErrorBoundary } from '@/presentation/components/RouteErrorBoundary';
import { AppErrorBoundary } from '@/presentation/components/AppErrorBoundary';
import { installGlobalErrorHandlers } from '@/core/runtime/globalErrorHandlers';
import { AuthProvider } from '@/core/context/AuthContext';
import { PlacementTestView } from '@/features/placement/PlacementTestView';
import { usePlacementStore } from '@/app/store/usePlacementStore';
import { useCourseStore } from '@/app/store/useCourseStore';
import { useLessonStore } from '@/app/store/useLessonStore';
import { useLearnerStore } from '@/app/store/useLearnerStore';
import { setDemoRuntimeActive } from '@/core/runtime/demoRuntime';
import { SupabaseLearnerRepository } from '@/data/repositories/SupabaseLearnerRepository';
import { SupabaseCourseRepository } from '@/data/repositories/SupabaseCourseRepository';
import { AdminContentService } from '@/data/services/AdminContentService';
import { GetKnowledgeMapUseCase } from '@/domain/usecases/GetKnowledgeMapUseCase';
import { KnowledgeMapView } from '@/features/knowledge-map/KnowledgeMapView';
import * as supabaseModule from '@/core/config/supabase';

const REPO_ROOT = path.resolve(import.meta.dirname, '../..');

function collectFilesRecursively(dir: string, exts: string[]): string[] {
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectFilesRecursively(full, exts));
    } else if (exts.some((ext) => entry.name.endsWith(ext))) {
      files.push(full);
    }
  }
  return files;
}

describe('W4-B1 Canonical Regression Suite (FIX-P1-36, FIX-P1-37, FIX-P1-42, FIX-P2-19)', () => {
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    window.history.replaceState({}, '', '/');
    setDemoRuntimeActive(false);
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
    globalThis.fetch = originalFetch;
    setDemoRuntimeActive(false);
    usePlacementStore.getState().resetPlacement();
    useLessonStore.getState().clearSession();
  });

  describe('FIX-P1-36: Global & Route Error Boundaries + vite:preloadError recovery', () => {
    it('logs diagnostic details in componentDidCatch and provides a home-escape CTA that resets broken deep links without infinite reload', () => {
      window.history.replaceState({}, '', '/?view=lesson&lessonId=bad_missing_chunk');
      const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      let throwCount = 0;

      function UrlSensitiveRouteView(): React.ReactElement {
        if (window.location.search.includes('lessonId=bad_missing_chunk')) {
          throwCount += 1;
          throw new Error('Chunk render failure on broken lesson link');
        }
        return <div>Home Route Recovered</div>;
      }

      render(
        <RouteErrorBoundary>
          <UrlSensitiveRouteView />
        </RouteErrorBoundary>,
      );

      expect(screen.getByText(/Sahifani ochib bo‘lmadi/i)).toBeInTheDocument();
      const backHomeBtn = screen.getByRole('button', { name: /Bosh sahifaga qaytish/i });
      expect(backHomeBtn).toBeInTheDocument();

      const loggedByBoundary = errorSpy.mock.calls.some((args) =>
        args.some((arg) => typeof arg === 'string' && arg.includes('[RouteErrorBoundary]')),
      );
      expect(loggedByBoundary).toBe(true);
      const throwsBeforeEscape = throwCount;

      fireEvent.click(backHomeBtn);
      expect(window.location.pathname).toBe('/');
      expect(window.location.search).toBe('');
      expect(throwCount).toBe(throwsBeforeEscape);
      expect(screen.getByText('Home Route Recovered')).toBeInTheDocument();
    });

    it('catches root shell crashes in AppErrorBoundary (recovering on first home click) and performs 15s cooldown recovery on vite:preloadError', () => {
      vi.useFakeTimers();
      vi.setSystemTime(new Date('2026-11-30T10:00:00Z'));
      const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
      let reloadCount = 0;
      const disposeHandlers = installGlobalErrorHandlers({
        reloadPage: () => {
          reloadCount += 1;
        },
      });

      try {
        const preloadEvent1 = new Event('vite:preloadError', { cancelable: true });
        window.dispatchEvent(preloadEvent1);
        expect(preloadEvent1.defaultPrevented).toBe(true);
        expect(reloadCount).toBe(1);

        // Second consecutive preload failure within the 15s cooldown window must NOT trigger infinite reload loop
        vi.advanceTimersByTime(5_000);
        const preloadEvent2 = new Event('vite:preloadError', { cancelable: true });
        window.dispatchEvent(preloadEvent2);
        expect(preloadEvent2.defaultPrevented).toBe(true);
        expect(reloadCount).toBe(1);

        // After >15s in a long-lived study tab, a subsequent deployment skew CAN recover once again
        vi.advanceTimersByTime(16_000);
        const preloadEvent3 = new Event('vite:preloadError', { cancelable: true });
        window.dispatchEvent(preloadEvent3);
        expect(preloadEvent3.defaultPrevented).toBe(true);
        expect(reloadCount).toBe(2);

        window.history.replaceState({}, '', '/?view=roadmap&brokenShell=1');
        function UrlSensitiveShell(): React.ReactElement {
          if (window.location.search.includes('brokenShell=1')) {
            throw new Error('AuthProvider shell boot crash');
          }
          return <div>Root Shell Recovered</div>;
        }

        render(
          <AppErrorBoundary>
            <UrlSensitiveShell />
          </AppErrorBoundary>,
        );

        expect(screen.getByRole('alert')).toBeInTheDocument();
        const goHomeButton = screen.getByRole('button', { name: /Bosh sahifaga qaytish/i });
        expect(
          errorSpy.mock.calls.some((args) =>
            args.some((arg) => typeof arg === 'string' && arg.includes('[AppErrorBoundary]')),
          ),
        ).toBe(true);

        fireEvent.click(goHomeButton);
        expect(window.location.pathname).toBe('/');
        expect(window.location.search).toBe('');
        expect(screen.getByText('Root Shell Recovered')).toBeInTheDocument();
      } finally {
        disposeHandlers();
      }
    });
  });

  describe('FIX-P1-37: Web PlacementTestView preserves in-progress exam across accidental unmount', () => {
    it('retains active placement question and submission count when PlacementTestView unmounts before completion', async () => {
      setDemoRuntimeActive(true);
      useCourseStore.setState({
        activeCourse: {
          id: 'course_eng_01',
          title: 'Ingliz tili',
          subject: 'english',
          description: 'CEFR English',
          iconName: 'Globe',
          primaryColor: '#4F46E5',
          secondaryColor: '#818CF8',
          skills: ['skill_eng_vocab', 'skill_eng_grammar', 'skill_eng_listening', 'skill_eng_reading'],
          lessons: ['lesson_eng_starter'],
        },
        activeCourseSkills: [],
      });

      await usePlacementStore.getState().initPlacement('course_eng_01');
      expect(usePlacementStore.getState().questionNumber).toBe(1);

      // Advance to Q2 in store (submitAnswer returns false until final Q8, while advancing questionNumber to 2)
      usePlacementStore.setState({ _lastSubmittedAt: 0 });
      const submitted = await usePlacementStore.getState().submitAnswer(0);
      expect(submitted).toBe(false);
      expect(usePlacementStore.getState().questionNumber).toBe(2);
      expect(usePlacementStore.getState().submissions).toHaveLength(1);

      const { unmount } = render(
        <AuthProvider>
          <PlacementTestView
            onComplete={() => {}}
            onChooseCourse={() => {}}
            onStartLearning={() => {}}
          />
        </AuthProvider>,
      );

      // Simulate accidental navigation unmount mid-placement
      unmount();

      expect(usePlacementStore.getState().questionNumber).toBe(2);
      expect(usePlacementStore.getState().submissions).toHaveLength(1);
      expect(usePlacementStore.getState().currentQuestion).not.toBeNull();

      // Re-mounting PlacementTestView for the same active course resumes at Q2 instead of wiping progress
      const remounted = render(
        <AuthProvider>
          <PlacementTestView
            onComplete={() => {}}
            onChooseCourse={() => {}}
            onStartLearning={() => {}}
          />
        </AuthProvider>,
      );
      expect(usePlacementStore.getState().questionNumber).toBe(2);
      expect(usePlacementStore.getState().submissions).toHaveLength(1);
      remounted.unmount();
    });
  });

  describe('FIX-P1-42: Bounded 15s HTTP/RPC timeouts & PostgREST pagination past max_rows = 1000', () => {
    it('aborts a stalled Supabase RPC request within 15s and resets useLessonStore.isEvaluatingAnswer to false', async () => {
      vi.useFakeTimers();
      setDemoRuntimeActive(false);
      vi.spyOn(supabaseModule, 'isSupabaseConfigured', 'get').mockReturnValue(true);

      let capturedSignal: AbortSignal | undefined;
      globalThis.fetch = vi.fn((_input: RequestInfo | URL, init?: RequestInit) => {
        capturedSignal = init?.signal ?? undefined;
        return new Promise<Response>((_resolve, reject) => {
          if (init?.signal?.aborted) {
            reject(init.signal.reason ?? new DOMException('Aborted', 'AbortError'));
            return;
          }
          init?.signal?.addEventListener(
            'abort',
            () => {
              reject(init.signal?.reason ?? new DOMException('Aborted', 'AbortError'));
            },
            { once: true },
          );
        });
      }) as typeof fetch;

      vi.spyOn(supabaseModule.supabase.auth, 'getUser').mockResolvedValue({
        data: { user: { id: '00000000-0000-4000-8000-000000000099' } as never },
        error: null,
      });

      // Seed an active Supabase session token in storage or invoke rpc directly through LessonStore
      useLearnerStore.setState({
        profile: {
          id: '00000000-0000-4000-8000-000000000099',
          name: 'Timeout Tester',
          selectedCourseId: 'course_it',
          goal: 'mastery',
          dailyMinutes: 15,
          initialLevel: 'beginner',
          scoresByCourse: {},
          xp: 0,
          streakDays: 0,
          lastActiveDate: '2026-11-30',
          completedLessonIds: [],
          completedNodeIds: [],
          completedReinforcementIds: [],
          createdAt: Date.now(),
        },
        isLoading: false,
      });

      useLessonStore.setState({
        currentLesson: {
          id: 'lesson_it_python_01',
          courseId: 'course_it',
          skillId: 'skill_it_python',
          title: 'Python kirish',
          estimatedMinutes: 10,
          summary: 'Summary',
          steps: [
            {
              id: 'step_1',
              stepNumber: 1,
              type: 'interactive_question',
              title: 'Savol',
              content: 'Python savoli',
              interactiveQuestion: {
                id: 'q_it_timeout_01',
                courseId: 'course_it',
                skillId: 'skill_it_python',
                text: '2 + 2 nechiga teng?',
                options: ['3', '4', '5', '6'],
                difficulty: 'easy',
                explanation: '',
              },
            },
          ],
          reinforcementExercise: {
            id: 'q_it_timeout_01',
            courseId: 'course_it',
            skillId: 'skill_it_python',
            text: '2 + 2 nechiga teng?',
            options: ['3', '4', '5', '6'],
            difficulty: 'easy',
            explanation: '',
          },
        },
        currentStepIndex: 0,
        isEvaluatingAnswer: false,
        isCompletingLesson: false,
        isLoading: false,
        isCompleted: false,
        error: null,
      });

      const pendingSubmit = useLessonStore.getState().submitAnswer(1);
      await vi.advanceTimersByTimeAsync(15_100);
      const outcome = await pendingSubmit;

      expect(outcome).toBeNull();
      expect(capturedSignal).toBeDefined();
      expect(capturedSignal?.aborted).toBe(true);
      expect(useLessonStore.getState().isEvaluatingAnswer).toBe(false);
      expect(useLessonStore.getState().error).toBeTruthy();
    });

    it('paginates AdminContentService.getCourses() via .range(from, to) across >1,000 rows without truncation', async () => {
      setDemoRuntimeActive(false);
      vi.spyOn(supabaseModule, 'isSupabaseConfigured', 'get').mockReturnValue(true);

      const allCourseRows = Array.from({ length: 1250 }, (_, idx) => ({
        id: `course_scale_${String(idx).padStart(4, '0')}`,
        title: `Scale Course ${idx}`,
        subject: 'it',
        description: 'Scale test',
        icon_name: 'Code',
        primary_color_hex: '#4F46E5',
        secondary_color_hex: '#818CF8',
        is_active: true,
      }));

      const rangeCalls: Array<[number, number]> = [];
      vi.spyOn(supabaseModule.supabase.auth, 'getUser').mockResolvedValue({
        data: { user: { id: 'admin-1' } as never },
        error: null,
      });
      vi.spyOn(supabaseModule.supabase, 'from').mockImplementation(((table: string) => {
        expect(table).toBe('courses');
        const builder = {
          select: () => builder,
          order: () => builder,
          range: (from: number, to: number) => {
            rangeCalls.push([from, to]);
            const cappedEnd = Math.min(to, from + 999);
            return Promise.resolve({
              data: allCourseRows.slice(from, cappedEnd + 1),
              error: null,
            });
          },
          then: (onFulfilled: (val: unknown) => unknown) =>
            Promise.resolve({
              // Simulate PostgREST max_rows = 1000 silent cap when .range() is omitted
              data: allCourseRows.slice(0, 1000),
              error: null,
            }).then(onFulfilled),
        };
        return builder as never;
      }) as never);

      const service = new AdminContentService();
      const courses = await service.getCourses();

      expect(rangeCalls.length).toBeGreaterThanOrEqual(2);
      expect(courses).toHaveLength(1250);
    });

    it('paginates SupabaseLearnerRepository.getProfile() across >1,000 lesson_progress rows without truncation', async () => {
      setDemoRuntimeActive(false);
      vi.spyOn(supabaseModule, 'isSupabaseConfigured', 'get').mockReturnValue(true);

      const userId = '00000000-0000-4000-8000-000000000088';
      const allProgressRows = Array.from({ length: 1250 }, (_, idx) => ({
        lesson_id: `lesson_scale_${String(idx).padStart(4, '0')}`,
        status: 'completed',
      }));
      const progressRanges: Array<[number, number]> = [];

      vi.spyOn(supabaseModule.supabase.auth, 'getUser').mockResolvedValue({
        data: { user: { id: userId, email: 'scale@test.uz', user_metadata: { first_name: 'Scale' } } as never },
        error: null,
      });

      vi.spyOn(supabaseModule.supabase, 'from').mockImplementation(((table: string) => {
        const singleRow =
          table === 'profiles'
            ? { id: userId, first_name: 'Scale', last_name: '', display_name: 'Scale', email: 'scale@test.uz' }
            : table === 'learner_profiles'
              ? { user_id: userId, selected_course_id: 'course_eng_01', daily_minutes: 15, goal: 'mastery' }
              : table === 'gamification_profiles'
                ? { user_id: userId, xp: 500, streak_days: 5, last_activity_date: '2026-11-30' }
                : null;
        const rows = table === 'lesson_progress' ? allProgressRows : [];
        const builder = {
          select: () => builder,
          eq: () => builder,
          in: () => builder,
          order: () => builder,
          range: (from: number, to: number) => {
            if (table === 'lesson_progress') {
              progressRanges.push([from, to]);
            }
            const cappedEnd = Math.min(to, from + 999);
            return Promise.resolve({
              data: rows.slice(from, cappedEnd + 1),
              error: null,
            });
          },
          maybeSingle: () => Promise.resolve({ data: singleRow, error: null }),
          single: () => Promise.resolve({ data: singleRow, error: null }),
          then: (onFulfilled: (val: unknown) => unknown) =>
            Promise.resolve({ data: rows.slice(0, 1000), error: null }).then(onFulfilled),
        };
        return builder as never;
      }) as never);

      const repo = new SupabaseLearnerRepository();
      const profile = await repo.getProfile();

      expect(progressRanges.length).toBeGreaterThanOrEqual(3);
      expect(profile.completedLessonIds).toHaveLength(1250);
    });

    it('aborts a response whose HTTP 200 headers arrive immediately but whose body stream stalls past 15s', async () => {
      vi.useFakeTimers();
      const stalledBodyFetch = supabaseModule.createTimeoutFetch({
        defaultTimeoutMs: 15_000,
        baseFetch: vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
          const stalledStream = new ReadableStream<Uint8Array>({
            start(controller) {
              init?.signal?.addEventListener(
                'abort',
                () => {
                  controller.error(init.signal?.reason ?? new DOMException('Aborted', 'AbortError'));
                },
                { once: true },
              );
            },
          });
          return new Response(stalledStream, {
            status: 200,
            headers: { 'content-type': 'application/json' },
          });
        }) as typeof fetch,
      });

      const response = await stalledBodyFetch('https://proj.supabase.co/rest/v1/rpc/submit_answer_attempt');
      let bodyRejection: unknown = null;
      const bodyPromise = response.text().catch((err) => {
        bodyRejection = err;
      });
      await vi.advanceTimersByTimeAsync(15_100);
      await bodyPromise;
      expect(bodyRejection).toBeTruthy();
    });

    it('detaches callerSignal abort listener on timeout even when response.body is non-null and body methods are never called', async () => {
      vi.useFakeTimers();
      const callerController = new AbortController();
      const addListenerSpy = vi.spyOn(callerController.signal, 'addEventListener');
      const removeListenerSpy = vi.spyOn(callerController.signal, 'removeEventListener');

      const timeoutFetch = supabaseModule.createTimeoutFetch({
        defaultTimeoutMs: 15_000,
        baseFetch: vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
          const unreadStream = new ReadableStream<Uint8Array>({
            start(controller) {
              init?.signal?.addEventListener(
                'abort',
                () => {
                  try {
                    controller.error(init.signal?.reason ?? new DOMException('Aborted', 'AbortError'));
                  } catch {
                    // Stream may already be closed
                  }
                },
                { once: true },
              );
            },
          });
          return new Response(unreadStream, {
            status: 200,
            headers: { 'content-type': 'application/json' },
          });
        }) as typeof fetch,
      });

      const response = await timeoutFetch('https://proj.supabase.co/rest/v1/profiles', {
        signal: callerController.signal,
      });
      expect(response.status).toBe(200);
      expect(addListenerSpy).toHaveBeenCalledTimes(1);
      const registeredHandler = addListenerSpy.mock.calls[0]?.[1];

      // Caller inspects response.status only and never calls .text() / .json()
      await vi.advanceTimersByTimeAsync(15_100);

      expect(removeListenerSpy).toHaveBeenCalledWith('abort', registeredHandler);

      // Symmetric check: caller aborting after headers arrive clears the pending timer immediately
      const clearTimeoutSpy = vi.spyOn(globalThis, 'clearTimeout');
      const secondCaller = new AbortController();
      const secondResponse = await timeoutFetch('https://proj.supabase.co/rest/v1/profiles', {
        signal: secondCaller.signal,
      });
      expect(secondResponse.status).toBe(200);
      secondCaller.abort();
      expect(clearTimeoutSpy).toHaveBeenCalledTimes(1);
    });

    it('enforces the transport deadline on response.clone().json() (GeminiAITutorService error path) and cleans up on response.body.cancel()', async () => {
      vi.useFakeTimers();
      const timeoutFetch = supabaseModule.createTimeoutFetch({
        defaultTimeoutMs: 15_000,
        aiFunctionTimeoutMs: 25_000,
        baseFetch: vi.fn(async () => {
          // Simulates a stalled error-body stream that ignores AbortSignal
          const stalledStream = new ReadableStream<Uint8Array>({
            start() {
              // Never enqueues EOF and ignores signal
            },
          });
          return new Response(stalledStream, {
            status: 429,
            headers: { 'content-type': 'application/json' },
          });
        }) as typeof fetch,
      });

      const errorResponse = await timeoutFetch('https://proj.supabase.co/functions/v1/yolchi-tutor');
      expect(errorResponse.status).toBe(429);

      let cloneRejection: unknown = null;
      const cloneJsonPromise = errorResponse
        .clone()
        .json()
        .catch((err: unknown) => {
          cloneRejection = err;
        });

      await vi.advanceTimersByTimeAsync(25_100);
      await cloneJsonPromise;

      expect(cloneRejection).toBeInstanceOf(Error);
      expect((cloneRejection as Error).message).toContain('25s timeout');

      // Also verify response.body.cancel() on an uncloned response detaches callerSignal immediately
      const callerController = new AbortController();
      const removeListenerSpy = vi.spyOn(callerController.signal, 'removeEventListener');
      const cancelableFetch = supabaseModule.createTimeoutFetch({
        defaultTimeoutMs: 15_000,
        baseFetch: vi.fn(async () => {
          return new Response(new ReadableStream<Uint8Array>({ start() {} }), {
            status: 200,
            headers: { 'content-type': 'application/json' },
          });
        }) as typeof fetch,
      });
      const cancelRes = await cancelableFetch('https://proj.supabase.co/rest/v1/profiles', {
        signal: callerController.signal,
      });
      await cancelRes.body?.cancel();
      expect(removeListenerSpy).toHaveBeenCalledTimes(1);
    });

    it('orders paginated getProfile() tables deterministically before .range() and deduplicates concurrent usePlacementStore.initPlacement calls', async () => {
      setDemoRuntimeActive(false);
      vi.spyOn(supabaseModule, 'isSupabaseConfigured', 'get').mockReturnValue(true);
      const userId = '00000000-0000-4000-8000-000000000089';
      vi.spyOn(supabaseModule.supabase.auth, 'getUser').mockResolvedValue({
        data: { user: { id: userId, email: 'order@test.uz', user_metadata: { first_name: 'Ali' } } as never },
        error: null,
      });

      const orderedTables = new Map<string, string[]>();
      vi.spyOn(supabaseModule.supabase, 'from').mockImplementation(((table: string) => {
        const singleRow =
          table === 'profiles'
            ? { id: userId, first_name: 'Ali', last_name: '', display_name: 'Ali', email: 'order@test.uz' }
            : table === 'learner_profiles'
              ? { user_id: userId, selected_course_id: 'course_math_01', daily_minutes: 15, goal: 'mastery' }
              : table === 'gamification_profiles'
                ? { user_id: userId, xp: 50, streak_days: 2, last_activity_date: '2026-11-30' }
                : null;
        const rows = table === 'lesson_progress' ? [{ lesson_id: 'lesson_math_starter', status: 'completed' }] : [];
        const builder = {
          select: () => builder,
          eq: () => builder,
          in: () => builder,
          order: (col: string) => {
            const cols = orderedTables.get(table) ?? [];
            cols.push(col);
            orderedTables.set(table, cols);
            return builder;
          },
          range: () => Promise.resolve({ data: rows, error: null }),
          maybeSingle: () => Promise.resolve({ data: singleRow, error: null }),
          single: () => Promise.resolve({ data: singleRow, error: null }),
          then: (onFulfilled: (val: unknown) => unknown) =>
            Promise.resolve({ data: rows, error: null }).then(onFulfilled),
        };
        return builder as never;
      }) as never);

      const repo = new SupabaseLearnerRepository();
      await repo.getProfile();

      expect(orderedTables.get('learner_skill_scores')?.length).toBeGreaterThanOrEqual(1);
      expect(orderedTables.get('lesson_progress')?.length).toBeGreaterThanOrEqual(1);
      expect(orderedTables.get('reinforcement_attempts')?.length).toBeGreaterThanOrEqual(1);
      expect(orderedTables.get('roadmap_nodes')?.length).toBeGreaterThanOrEqual(1);

      // Deduplicate concurrent non-restart initPlacement calls (e.g. React StrictMode double-mount)
      setDemoRuntimeActive(true);
      usePlacementStore.getState().resetPlacement();
      let getQuestionsCalls = 0;
      const origGetQuestions = SupabaseCourseRepository.prototype.getPlacementQuestions;
      vi.spyOn(SupabaseCourseRepository.prototype, 'getPlacementQuestions').mockImplementation(async function (
        this: SupabaseCourseRepository,
        courseId: string,
      ) {
        getQuestionsCalls += 1;
        await new Promise((r) => setTimeout(r, 15));
        return origGetQuestions.call(this, courseId);
      });

      await Promise.all([
        usePlacementStore.getState().initPlacement('course_math_01'),
        usePlacementStore.getState().initPlacement('course_math_01'),
      ]);
      expect(getQuestionsCalls).toBe(1);
      expect(usePlacementStore.getState().currentQuestion?.courseId).toBe('course_math_01');
    });

    it('paginates SupabaseCourseRepository.getPlacementQuestions() across >1,000 rows without truncation', async () => {
      setDemoRuntimeActive(false);
      vi.spyOn(supabaseModule, 'isSupabaseConfigured', 'get').mockReturnValue(true);
      vi.spyOn(supabaseModule.supabase.auth, 'getUser').mockResolvedValue({
        data: { user: { id: 'student-scale-1' } as never },
        error: null,
      });

      const allPlacementRows = Array.from({ length: 1250 }, (_, idx) => ({
        id: `q_place_${String(idx).padStart(4, '0')}`,
        course_id: 'course_eng_01',
        skill_id: 'skill_eng_vocab',
        text: `Question ${idx}`,
        options: ['A', 'B', 'C', 'D'],
        difficulty: 'easy',
        is_placement: true,
      }));
      const rangeCalls: Array<[number, number]> = [];

      vi.spyOn(supabaseModule.supabase, 'from').mockImplementation(((table: string) => {
        expect(table).toBe('learner_questions');
        const builder = {
          select: () => builder,
          eq: () => builder,
          order: () => builder,
          range: (from: number, to: number) => {
            rangeCalls.push([from, to]);
            const cappedEnd = Math.min(to, from + 999);
            return Promise.resolve({
              data: allPlacementRows.slice(from, cappedEnd + 1),
              error: null,
            });
          },
          then: (onFulfilled: (val: unknown) => unknown) =>
            Promise.resolve({ data: allPlacementRows.slice(0, 1000), error: null }).then(onFulfilled),
        };
        return builder as never;
      }) as never);

      const repo = new SupabaseCourseRepository();
      const questions = await repo.getPlacementQuestions('course_eng_01');
      expect(rangeCalls.length).toBeGreaterThanOrEqual(3);
      expect(questions).toHaveLength(1250);
    });
  });

  describe('FIX-P2-19: Clean Architecture boundaries, isPlainRecord JSON guards & unified lesson submission', () => {
    it('enforces zero domain -> config/data imports and zero features -> data/supabase-config imports across Web & Mobile', () => {
      const violations: string[] = [];

      const webDomainFiles = collectFilesRecursively(path.join(REPO_ROOT, 'src/domain'), ['.ts', '.tsx']);
      for (const file of webDomainFiles) {
        const src = fs.readFileSync(file, 'utf8');
        if (/from\s+['"](?:@\/|\.\.\/)+core\/config\/supabase/.test(src) ||
            /from\s+['"](?:@\/|\.\.\/)+core\/runtime\/demoRuntime/.test(src) ||
            /from\s+['"](?:@\/|\.\.\/)+data\//.test(src)) {
          violations.push(path.relative(REPO_ROOT, file));
        }
      }

      const dartDomainFiles = collectFilesRecursively(path.join(REPO_ROOT, 'mobile/lib/domain'), ['.dart']);
      for (const file of dartDomainFiles) {
        const src = fs.readFileSync(file, 'utf8');
        if (/import\s+['"][^'"]*(?:core\/config\/|core\/auth\/|data\/)/.test(src)) {
          violations.push(path.relative(REPO_ROOT, file));
        }
      }

      const webFeatureFiles = collectFilesRecursively(path.join(REPO_ROOT, 'src/features'), ['.ts', '.tsx']);
      for (const file of webFeatureFiles) {
        const src = fs.readFileSync(file, 'utf8');
        if (/from\s+['"](?:@\/|\.\.\/)+(?:data\/|core\/config\/supabase)/.test(src)) {
          violations.push(path.relative(REPO_ROOT, file));
        }
      }

      const dartFeatureFiles = collectFilesRecursively(path.join(REPO_ROOT, 'mobile/lib/features'), ['.dart']);
      for (const file of dartFeatureFiles) {
        const src = fs.readFileSync(file, 'utf8');
        if (/import\s+['"](?:package:supabase_flutter\/|[^'"]*(?:data\/|core\/config\/supabase_config\.dart))/.test(src)) {
          violations.push(path.relative(REPO_ROOT, file));
        }
      }

      expect(violations).toEqual([]);
    });

    it('rejects malformed array/primitive JSON in localStorage bilimyol_srs via isPlainRecord without corrupting flashcardSrsByCourse', async () => {
      setDemoRuntimeActive(false);
      vi.spyOn(supabaseModule, 'isSupabaseConfigured', 'get').mockReturnValue(true);

      const userId = '00000000-0000-4000-8000-000000000077';
      window.localStorage.setItem(`bilimyol_srs:${userId}`, '[]');
      window.localStorage.setItem(`bilimyol_placement:${userId}`, '[]');

      vi.spyOn(supabaseModule.supabase.auth, 'getUser').mockResolvedValue({
        data: { user: { id: userId, email: 'srs@test.uz', user_metadata: { first_name: 'Ali' } } as never },
        error: null,
      });

      vi.spyOn(supabaseModule.supabase, 'from').mockImplementation(((table: string) => {
        const singleRow =
          table === 'profiles'
            ? { id: userId, first_name: 'Ali', last_name: '', display_name: 'Ali', email: 'srs@test.uz' }
            : table === 'learner_profiles'
              ? { user_id: userId, selected_course_id: 'course_eng_01', daily_minutes: 15, goal: 'mastery' }
              : table === 'gamification_profiles'
                ? { user_id: userId, xp: 10, streak_days: 1, last_activity_date: '2026-11-30' }
                : null;
        const builder = {
          select: () => builder,
          eq: () => builder,
          in: () => builder,
          order: () => builder,
          range: () => Promise.resolve({ data: [], error: null }),
          maybeSingle: () => Promise.resolve({ data: singleRow, error: null }),
          single: () => Promise.resolve({ data: singleRow, error: null }),
          then: (onFulfilled: (val: unknown) => unknown) =>
            Promise.resolve({ data: [], error: null }).then(onFulfilled),
        };
        return builder as never;
      }) as never);

      const repo = new SupabaseLearnerRepository();
      const updated = await repo.recordFlashcardSrs('course_eng_01', 'fc_eng_starter_1', 'remembered');

      expect(Array.isArray(updated.flashcardSrsByCourse)).toBe(false);
      expect(updated.flashcardSrsByCourse?.course_eng_01?.fc_eng_starter_1?.cardId).toBe('fc_eng_starter_1');
      const storedRaw = JSON.parse(window.localStorage.getItem(`bilimyol_srs:${userId}`) ?? 'null');
      expect(Array.isArray(storedRaw)).toBe(false);
      expect(storedRaw?.course_eng_01?.fc_eng_starter_1?.reviewCount).toBeGreaterThanOrEqual(1);
      expect(storedRaw?.course_eng_01?.fc_eng_starter_1?.status).toBe('remembered');
    });

    it('resets consecutiveMistakes and consecutiveMistakeSkillId in submitSelfAssessment after prior mistakes', async () => {
      setDemoRuntimeActive(true);
      useLessonStore.setState({
        currentLesson: {
          id: 'lesson_eng_speaking_test',
          courseId: 'course_eng_01',
          skillId: 'skill_eng_vocab',
          title: 'Speaking Self-Assessment',
          estimatedMinutes: 10,
          summary: 'Summary',
          isFormativeOnly: true,
          steps: [
            {
              id: 'step_speak_1',
              stepNumber: 1,
              type: 'interactive_question',
              title: 'Speak',
              content: 'Introduce yourself',
              interactiveQuestion: {
                id: 'q_speak_self_1',
                courseId: 'course_eng_01',
                skillId: 'skill_eng_vocab',
                questionType: 'speaking_prompt',
                evaluationMode: 'self_assessed',
                text: 'Say hello and state your name.',
                options: [],
                sampleResponse: 'Hello, my name is Ali.',
                rubricCriteria: [
                  { id: 'c1', labelUz: 'Salomlashdi', labelRu: 'Поздоровался' },
                ],
                difficulty: 'easy',
                explanation: 'Good job!',
              },
            },
          ],
          reinforcementExercise: {
            id: 'q_speak_reinf_1',
            courseId: 'course_eng_01',
            skillId: 'skill_eng_vocab',
            text: 'Fallback question',
            options: ['A', 'B'],
            correctIndex: 0,
            difficulty: 'easy',
            explanation: '',
          },
        },
        currentStepIndex: 0,
        consecutiveMistakes: 2,
        consecutiveMistakeSkillId: 'skill_eng_vocab',
        answeredQuestionIds: [],
        isEvaluatingAnswer: false,
        isCompletingLesson: false,
        isLoading: false,
        isCompleted: false,
      });

      const res = await useLessonStore.getState().submitSelfAssessment('Hello, my name is Ali.', ['c1']);
      expect(res?.isCorrect).toBe(true);
      expect(useLessonStore.getState().consecutiveMistakes).toBe(0);
      expect(useLessonStore.getState().consecutiveMistakeSkillId).toBeNull();
    });

    it('wires GetKnowledgeMapUseCase onto the live KnowledgeMapView render path and leaves zero explicit any casts in production src/', () => {
      const prodTsFiles = collectFilesRecursively(path.join(REPO_ROOT, 'src'), ['.ts', '.tsx']).filter(
        (f) => !f.includes(`${path.sep}__tests__${path.sep}`),
      );
      const anyUsages: string[] = [];
      for (const file of prodTsFiles) {
        const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
        lines.forEach((line, index) => {
          const trimmed = line.trim();
          if (trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('/*')) return;
          if (/(?::\s*any\b|\bas\s+any\b|<\s*any\s*>)/.test(line)) {
            anyUsages.push(`${path.relative(REPO_ROOT, file)}:${index + 1}`);
          }
        });
      }
      expect(anyUsages).toEqual([]);

      setDemoRuntimeActive(true);
      useCourseStore.setState({
        activeCourse: {
          id: 'course_it',
          title: 'IT va Kodlash',
          subject: 'it',
          description: 'IT course',
          iconName: 'Code',
          primaryColor: '#4F46E5',
          secondaryColor: '#818CF8',
          skills: ['skill_it_python'],
          lessons: ['lesson_it_python_01'],
        },
        activeCourseSkills: [
          {
            id: 'skill_it_python',
            courseId: 'course_it',
            name: 'Python asoslari',
            code: 'IT_PY',
            description: 'Python',
            order: 1,
            orderIndex: 1,
            iconName: 'Code',
          },
        ],
      });
      useLearnerStore.setState({
        profile: {
          id: 'demo-km-1',
          name: 'Student',
          selectedCourseId: 'course_it',
          goal: 'mastery',
          dailyMinutes: 15,
          initialLevel: 'beginner',
          scoresByCourse: {
            course_it: {
              skill_it_python: {
                skillId: 'skill_it_python',
                courseId: 'course_it',
                score: 42,
                masteryLevel: 'developing',
                isWeakestFocus: true,
                lastUpdated: 1000,
              },
            },
          },
          xp: 30,
          streakDays: 1,
          lastActiveDate: '2026-11-30',
          completedLessonIds: [],
          completedNodeIds: [],
          completedReinforcementIds: [],
          createdAt: 1000,
        },
        isLoading: false,
      });

      const buildMapSpy = vi.spyOn(
        GetKnowledgeMapUseCase as unknown as { buildKnowledgeMap: (...args: unknown[]) => unknown },
        'buildKnowledgeMap' as never,
      );

      render(
        <KnowledgeMapView
          onProceedToRoadmap={() => {}}
          onStartPlacement={() => {}}
          onChooseCourse={() => {}}
        />,
      );

      expect(buildMapSpy).toHaveBeenCalled();
    });
  });
});
