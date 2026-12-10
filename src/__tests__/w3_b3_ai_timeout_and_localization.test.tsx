// @vitest-environment jsdom
import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const backend = vi.hoisted(() => ({
  configured: true,
  getUser: vi.fn(),
  from: vi.fn(),
  rpc: vi.fn(),
  invoke: vi.fn(),
}));

const authMock = vi.hoisted(() => ({
  isDemoMode: false,
  profile: {
    id: 'user-w3b3-test',
    firstName: 'Ali',
    lastName: 'Valiyev',
    email: 'ali@example.com',
    role: 'student' as const,
  },
}));

const repoMock = vi.hoisted(() => ({
  getLessonById: vi.fn(),
  saveLesson: vi.fn(),
  getCachedDemoLessonSync: vi.fn(),
  getDailyActivity: vi.fn(),
  getLearningReminders: vi.fn(),
}));

vi.mock('@/core/config/supabase', () => ({
  get isSupabaseConfigured() {
    return backend.configured;
  },
  supabase: {
    auth: { getUser: backend.getUser },
    from: backend.from,
    rpc: backend.rpc,
    functions: { invoke: backend.invoke },
  },
}));

vi.mock('@/core/context/useAuth', () => ({
  useAuth: () => ({
    user: null,
    session: null,
    profile: authMock.profile,
    isLoading: false,
    isDemoMode: authMock.isDemoMode,
    isPasswordRecovery: false,
    signIn: vi.fn(),
    signUp: vi.fn(),
    signOut: vi.fn(),
    resetPassword: vi.fn(),
    resendConfirmation: vi.fn(),
    updatePassword: vi.fn(),
    updateProfile: vi.fn(),
    refreshProfile: vi.fn(),
    setDemoUser: vi.fn(),
  }),
}));

vi.mock('@/data/repositories/SupabaseLessonRepository', () => ({
  supabaseLessonRepository: {
    getLessonById: repoMock.getLessonById,
    saveLesson: repoMock.saveLesson,
    getCachedDemoLessonSync: repoMock.getCachedDemoLessonSync,
  },
}));

vi.mock('@/data/repositories/SupabaseLearnerRepository', () => ({
  supabaseLearnerRepository: {
    getProfile: vi.fn(),
    markLessonCompleted: vi.fn(),
    submitAnswerAttempt: vi.fn(),
    submitAIPracticeAttempt: vi.fn(),
    getDailyActivity: repoMock.getDailyActivity,
    getLearningReminders: repoMock.getLearningReminders,
  },
}));

vi.mock('zustand', async (importOriginal) => {
  const actual = await importOriginal<typeof import('zustand')>();
  const ReactMod = await import('react');
  return {
    ...actual,
    create: ((createState?: import('zustand').StateCreator<unknown>) => {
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
    }) as unknown as typeof actual.create,
  };
});

import { setDemoRuntimeActive } from '@/core/runtime/demoRuntime';
import { clearTutorHistory } from '@/core/runtime/tutorHistory';
import { usePreferences } from '@/core/preferences/preferences';
import { useCourseStore } from '@/app/store/useCourseStore';
import { useLearnerStore } from '@/app/store/useLearnerStore';
import { useLessonStore } from '@/app/store/useLessonStore';
import { useRoadmapStore } from '@/app/store/useRoadmapStore';
import {
  DEFAULT_TUTOR_TIMEOUT_MS,
  GeminiAIServiceError,
  GeminiAITutorService,
} from '@/data/services/GeminiAITutorService';
import { AILessonGeneratingCard } from '@/features/lesson/AILessonGeneratingCard';
import { InteractiveLessonView } from '@/features/lesson/InteractiveLessonView';
import { DashboardView } from '@/features/dashboard/DashboardView';
import { TutorConversation } from '@/features/ai-tutor/YolchiAIChatView';
import { YolchiAIPanel } from '@/features/ai-tutor/YolchiAIPanel';

describe('W3-B3 Web AI Timeouts, AbortController Cancellation & RU Localization', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    backend.invoke.mockReset();
    backend.getUser.mockReset();
    backend.from.mockReset();
    backend.rpc.mockReset();
    backend.configured = true;
    authMock.isDemoMode = false;
    setDemoRuntimeActive(false);
    clearTutorHistory();
    await usePreferences.getState().setLanguage('uz', false);
    useLessonStore.getState().clearSession();
    useRoadmapStore.getState().clearSession();
    useCourseStore.getState().clearSession();
    useLearnerStore.getState().clearSession();
    repoMock.getCachedDemoLessonSync.mockReturnValue(null);
    repoMock.getLessonById.mockResolvedValue(null);
    repoMock.saveLesson.mockResolvedValue(undefined);
    repoMock.getDailyActivity.mockResolvedValue([]);
    repoMock.getLearningReminders.mockResolvedValue(false);
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(async () => {
    vi.useRealTimers();
    cleanup();
    setDemoRuntimeActive(false);
    clearTutorHistory();
    await usePreferences.getState().setLanguage('uz', false);
    useLessonStore.getState().clearSession();
    useRoadmapStore.getState().clearSession();
    useCourseStore.getState().clearSession();
    useLearnerStore.getState().clearSession();
    vi.restoreAllMocks();
  });

  describe('FIX-P1-27: GeminiAITutorService 25,000ms defaults, AbortSignal & HTTP error parsing', () => {
    it('exports DEFAULT_TUTOR_TIMEOUT_MS = 25000 and enforces it across all 5 methods', async () => {
      expect(DEFAULT_TUTOR_TIMEOUT_MS).toBe(25000);
      vi.useFakeTimers();
      const service = new GeminiAITutorService();

      const invokeCases: Array<{
        name: string;
        run: () => Promise<unknown>;
      }> = [
        {
          name: 'explainMistake',
          run: () =>
            service.explainMistake({
              courseId: 'course_math_01',
              skillId: 'skill_math_functions',
              questionId: 'q1',
              questionText: '2+2?',
              selectedOption: '3',
              correctOption: '4',
              language: 'uz',
            }),
        },
        {
          name: 'generateQuestion',
          run: () =>
            service.generateQuestion({
              courseId: 'course_math_01',
              skillId: 'skill_math_functions',
              difficulty: 'medium',
              language: 'uz',
            }),
        },
        {
          name: 'generateReinforcement',
          run: () =>
            service.generateReinforcement({
              courseId: 'course_math_01',
              skillId: 'skill_math_functions',
              language: 'uz',
            }),
        },
        {
          name: 'generateLesson',
          run: () =>
            service.generateLesson({
              courseId: 'course_math_01',
              skillId: 'skill_math_functions',
              topic: 'Funksiyalar',
              language: 'uz',
            }),
        },
        {
          name: 'askTutor',
          run: () =>
            service.askTutor({
              message: 'Funksiya nima?',
              language: 'uz',
            }),
        },
      ];

      for (const testCase of invokeCases) {
        let passedSignal: AbortSignal | undefined;
        let passedTimeout: number | undefined;
        backend.invoke.mockImplementationOnce((_fn: string, opts?: { signal?: AbortSignal; timeout?: number }) => {
          passedSignal = opts?.signal;
          passedTimeout = opts?.timeout;
          return new Promise(() => {});
        });

        let settled = false;
        let caughtErr: unknown;
        const promise = testCase.run().catch((err) => {
          settled = true;
          caughtErr = err;
        });

        await vi.advanceTimersByTimeAsync(24999);
        expect(settled, `${testCase.name} should not time out before 25,000ms`).toBe(false);
        expect(passedSignal).toBeInstanceOf(AbortSignal);
        expect(passedSignal?.aborted).toBe(false);
        expect(passedTimeout).toBe(25000);

        await vi.advanceTimersByTimeAsync(2);
        await promise;
        expect(settled, `${testCase.name} should reject at 25,000ms`).toBe(true);
        expect(caughtErr).toMatchObject({
          name: 'AbortError',
          messageKey: 'tutor.unavailable',
        });
        expect(passedSignal?.aborted).toBe(true);
      }
    });

    it('propagates external AbortSignal cancellation across all 5 methods (pre-aborted and mid-flight)', async () => {
      const service = new GeminiAITutorService();
      const preAborted = new AbortController();
      preAborted.abort();

      await expect(
        service.explainMistake(
          {
            courseId: 'course_math_01',
            skillId: 'skill_math_functions',
            questionId: 'q1',
            questionText: '2+2?',
            selectedOption: '3',
          },
          { signal: preAborted.signal },
        ),
      ).rejects.toMatchObject({ name: 'AbortError' });
      await expect(
        service.generateQuestion(
          { courseId: 'course_math_01', skillId: 'skill_math_functions', difficulty: 'easy' },
          { signal: preAborted.signal },
        ),
      ).rejects.toMatchObject({ name: 'AbortError' });
      await expect(
        service.generateReinforcement(
          { courseId: 'course_math_01', skillId: 'skill_math_functions' },
          { signal: preAborted.signal },
        ),
      ).rejects.toMatchObject({ name: 'AbortError' });
      await expect(
        service.generateLesson(
          { courseId: 'course_math_01', skillId: 'skill_math_functions' },
          { signal: preAborted.signal },
        ),
      ).rejects.toMatchObject({ name: 'AbortError' });
      await expect(
        service.askTutor({ message: 'Salom' }, { signal: preAborted.signal }),
      ).rejects.toMatchObject({ name: 'AbortError' });
      expect(backend.invoke).not.toHaveBeenCalled();

      const controller = new AbortController();
      let capturedSignal: AbortSignal | undefined;
      backend.invoke.mockImplementationOnce((_fn: string, opts?: { signal?: AbortSignal }) => {
        capturedSignal = opts?.signal;
        return new Promise(() => {});
      });

      const pending = service.generateLesson(
        { courseId: 'course_math_01', skillId: 'skill_math_functions' },
        { signal: controller.signal },
      );
      controller.abort();
      await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
      expect(capturedSignal?.aborted).toBe(true);
    });

    it('honors explicit timeoutMs: 15000 (preserving /pitch ASK_TIMEOUT_MS)', async () => {
      vi.useFakeTimers();
      const service = new GeminiAITutorService();
      const controller = new AbortController();
      let passedTimeout: number | undefined;
      backend.invoke.mockImplementationOnce((_fn: string, opts?: { timeout?: number }) => {
        passedTimeout = opts?.timeout;
        return new Promise(() => {});
      });

      let settled = false;
      let caughtErr: unknown;
      const promise = service
        .askTutor({ message: 'Salom', signal: controller.signal, timeoutMs: 15000 })
        .catch((err) => {
          settled = true;
          caughtErr = err;
        });

      expect(passedTimeout).toBe(15000);
      await vi.advanceTimersByTimeAsync(14999);
      expect(settled).toBe(false);
      await vi.advanceTimersByTimeAsync(2);
      await promise;
      expect(settled).toBe(true);
      expect(caughtErr).toMatchObject({ name: 'AbortError' });
    });

    it('propagates 429 retryAfterSeconds and 401/403/503 statuses cleanly without masking', async () => {
      const service = new GeminiAITutorService();

      const rateLimitResponse = new Response(
        JSON.stringify({
          error: 'Лимит запросов достигнут',
          status: 429,
          retryAfterSeconds: 42,
          quotaType: 'daily_user_request_limit',
        }),
        {
          status: 429,
          headers: { 'Content-Type': 'application/json', 'Retry-After': '42' },
        },
      );
      backend.invoke.mockResolvedValueOnce({ data: null, error: { context: rateLimitResponse } });

      await expect(
        service.generateLesson({ courseId: 'course_math_01', skillId: 'skill_math_functions', language: 'ru' }),
      ).rejects.toMatchObject({
        messageKey: 'tutor.rateLimit',
        status: 429,
        retryAfterSeconds: 42,
      });

      backend.invoke.mockResolvedValueOnce({ data: null, error: { context: { status: 401 } } });
      await expect(
        service.explainMistake({
          courseId: 'course_math_01',
          skillId: 'skill_math_functions',
          questionId: 'q1',
          questionText: '2+2?',
          selectedOption: '3',
          language: 'ru',
        }),
      ).rejects.toMatchObject({ messageKey: 'tutor.unauthorized', status: 401 });

      backend.invoke.mockResolvedValueOnce({ data: null, error: { context: { status: 403 } } });
      await expect(
        service.generateQuestion({
          courseId: 'course_math_01',
          skillId: 'skill_math_functions',
          difficulty: 'easy',
          language: 'ru',
        }),
      ).rejects.toMatchObject({ messageKey: 'tutor.forbidden', status: 403 });

      backend.invoke.mockResolvedValueOnce({ data: null, error: { context: { status: 503 } } });
      await expect(
        service.generateReinforcement({
          courseId: 'course_math_01',
          skillId: 'skill_math_functions',
          language: 'ru',
        }),
      ).rejects.toMatchObject({ messageKey: 'tutor.unavailable', status: 503 });
    });
  });

  describe('FIX-P1-27: AILessonGeneratingCard, useLessonStore, InteractiveLessonView, DashboardView, YolchiAIChatView & YolchiAIPanel', () => {
    it('AILessonGeneratingCard defaults timeoutMs to 25,000ms and invokes onTimeout when reached', () => {
      vi.useFakeTimers();
      const onTimeout = vi.fn();

      render(<AILessonGeneratingCard topic="Funksiyalar" courseTitle="Matematika" onTimeout={onTimeout} />);

      act(() => {
        vi.advanceTimersByTime(15000);
      });
      expect(onTimeout).not.toHaveBeenCalled();
      expect(screen.queryByText(/vaqti tugadi|Timeout/i)).toBeNull();

      act(() => {
        vi.advanceTimersByTime(10000);
      });
      expect(onTimeout).toHaveBeenCalledTimes(1);
      expect(screen.getByText(/vaqti tugadi|Timeout/i)).toBeTruthy();
    });

    it('useLessonStore.generateAILesson wires AbortController so cancelAILessonGeneration and resetLessonState abort in-flight requests', async () => {
      let capturedSignal: AbortSignal | undefined;
      let capturedTimeout: number | undefined;
      backend.invoke.mockImplementationOnce((_fn: string, opts?: { signal?: AbortSignal; timeout?: number }) => {
        capturedSignal = opts?.signal;
        capturedTimeout = opts?.timeout;
        return new Promise(() => {});
      });

      const pending = useLessonStore
        .getState()
        .generateAILesson('course_math_01', 'skill_math_functions', 'Funksiyalar');

      await waitFor(() => {
        expect(backend.invoke).toHaveBeenCalledTimes(1);
      });
      expect(capturedTimeout).toBe(25000);
      expect(capturedSignal).toBeInstanceOf(AbortSignal);
      expect(capturedSignal?.aborted).toBe(false);
      expect(useLessonStore.getState().isLoading).toBe(true);

      useLessonStore.getState().cancelAILessonGeneration('timeout');
      expect(capturedSignal?.aborted).toBe(true);
      expect(useLessonStore.getState().isLoading).toBe(false);
      expect(useLessonStore.getState().error).toBeTruthy();

      const res = await pending;
      expect(res).toBeNull();

      let secondSignal: AbortSignal | undefined;
      backend.invoke.mockImplementationOnce((_fn: string, opts?: { signal?: AbortSignal }) => {
        secondSignal = opts?.signal;
        return new Promise(() => {});
      });
      const pending2 = useLessonStore
        .getState()
        .generateAILesson('course_math_01', 'skill_math_functions', 'Funksiyalar');
      await waitFor(() => {
        expect(backend.invoke).toHaveBeenCalledTimes(2);
      });
      useLessonStore.getState().resetLessonState();
      expect(secondSignal?.aborted).toBe(true);
      expect(await pending2).toBeNull();
    });

    it('InteractiveLessonView AILessonGeneratingCard timeout at 25s aborts active generateAILesson request', async () => {
      vi.useFakeTimers();
      let capturedSignal: AbortSignal | undefined;
      backend.invoke.mockImplementationOnce((_fn: string, opts?: { signal?: AbortSignal }) => {
        capturedSignal = opts?.signal;
        return new Promise(() => {});
      });

      render(
        <InteractiveLessonView
          lessonId="ai_pending_lesson"
          onFinish={() => {}}
          onBackToRoadmap={() => {}}
        />,
      );

      let genPromise!: Promise<unknown>;
      await act(async () => {
        genPromise = useLessonStore
          .getState()
          .generateAILesson('course_math_01', 'skill_math_functions', 'Funksiyalar');
      });

      expect(capturedSignal).toBeInstanceOf(AbortSignal);
      expect(capturedSignal?.aborted).toBe(false);

      await act(async () => {
        await vi.advanceTimersByTimeAsync(15000);
      });
      expect(capturedSignal?.aborted).toBe(false);

      await act(async () => {
        await vi.advanceTimersByTimeAsync(10005);
      });
      expect(capturedSignal?.aborted).toBe(true);
      await genPromise;
    });

    it('DashboardView aborts in-flight generateAILesson on unmount', async () => {
      let capturedSignal: AbortSignal | undefined;
      backend.invoke.mockImplementationOnce((_fn: string, opts?: { signal?: AbortSignal }) => {
        capturedSignal = opts?.signal;
        return new Promise(() => {});
      });

      useCourseStore.setState({
        activeCourse: {
          id: 'course_eng_01',
          title: 'Ingliz tili',
          titleRu: 'Английский язык',
          description: 'English',
          subject: 'english',
          primaryColor: '#2563EB',
          secondaryColor: '#3B82F6',
          iconName: 'BookOpen',
          skills: ['skill_eng_vocab'],
          lessons: ['lesson_eng_starter'],
        },
        courses: [],
        activeCourseSkills: [
          {
            id: 'skill_eng_vocab',
            courseId: 'course_eng_01',
            name: 'Vocabulary',
            nameRu: 'Словарный запас',
            code: 'ENG_VOCAB',
            description: 'Vocabulary',
            order: 1,
            iconName: 'BookOpen',
          },
        ],
      });
      useLearnerStore.setState({
        profile: {
          id: 'user-w3b3-test',
          name: 'Ali',
          selectedCourseId: 'course_eng_01',
          goal: 'mastery',
          dailyMinutes: 15,
          initialLevel: 'beginner',
          xp: 10,
          streakDays: 1,
          lastActiveDate: '',
          scoresByCourse: {},
          completedLessonIds: ['lesson_eng_starter'],
          completedNodeIds: [],
          completedReinforcementIds: [],
          createdAt: 0,
        },
      });
      vi.spyOn(useRoadmapStore.getState(), 'loadRoadmap').mockResolvedValue();
      useRoadmapStore.setState({
        roadmap: {
          id: 'roadmap_eng',
          courseId: 'course_eng_01',
          title: 'English',
          activeNodeId: 'node_1',
          updatedAt: Date.now(),
          nodes: [
            {
              id: 'node_1',
              courseId: 'course_eng_01',
              skillId: 'skill_eng_vocab',
              title: 'Vocab',
              prerequisites: [],
              requiredScore: 70,
              status: 'locked',
              isReinforcement: false,
              targetLessonId: 'lesson_eng_starter',
              estimatedMinutes: 10,
              order: 1,
            },
          ],
        },
      });

      const { unmount } = render(
        <DashboardView
          onContinueLesson={() => {}}
          onOpenRoadmap={() => {}}
          onOpenCourses={() => {}}
          onOpenOnboarding={() => {}}
          onStartPlacement={() => {}}
          onOpenAITutor={() => {}}
          onOpenProgress={() => {}}
          onOpenProfile={() => {}}
        />,
      );

      const genBtn = await screen.findByRole('button', { name: /Yölçi bilan dars tayyorlaş/i });
      fireEvent.click(genBtn);

      await waitFor(() => {
        expect(backend.invoke).toHaveBeenCalledTimes(1);
      });
      expect(capturedSignal?.aborted).toBe(false);

      unmount();
      expect(capturedSignal?.aborted).toBe(true);
    });

    it('YolchiAIChatView passes 25,000ms timeout and AbortSignal to askTutor & generateQuestion and aborts on unmount', async () => {
      let askSignal: AbortSignal | undefined;
      let askTimeout: number | undefined;
      backend.invoke.mockImplementationOnce((_fn: string, opts?: { signal?: AbortSignal; timeout?: number }) => {
        askSignal = opts?.signal;
        askTimeout = opts?.timeout;
        return new Promise(() => {});
      });

      const { unmount } = render(
        <TutorConversation
          conversation="u1/course_math_01"
          courseId="course_math_01"
          skillId="skill_math_functions"
          courseTitle="Matematika"
          isDemoMode={false}
        />,
      );

      const textarea = screen.getByRole('textbox');
      fireEvent.change(textarea, { target: { value: 'Tenglama nima?' } });
      fireEvent.submit(textarea.closest('form')!);

      await waitFor(() => {
        expect(backend.invoke).toHaveBeenCalledTimes(1);
      });
      expect(askTimeout).toBe(25000);
      expect(askSignal).toBeInstanceOf(AbortSignal);
      expect(askSignal?.aborted).toBe(false);

      unmount();
      expect(askSignal?.aborted).toBe(true);

      let qSignal: AbortSignal | undefined;
      let qTimeout: number | undefined;
      backend.invoke.mockImplementationOnce((_fn: string, opts?: { signal?: AbortSignal; timeout?: number }) => {
        qSignal = opts?.signal;
        qTimeout = opts?.timeout;
        return new Promise(() => {});
      });

      const view2 = render(
        <TutorConversation
          conversation="u2/course_math_01"
          courseId="course_math_01"
          skillId="skill_math_functions"
          courseTitle="Matematika"
          isDemoMode={false}
        />,
      );

      const quizButtons = screen.getAllByRole('button', { name: 'Mavzuni test qilib kör' });
      fireEvent.click(quizButtons[0]);

      await waitFor(() => {
        expect(backend.invoke).toHaveBeenCalledTimes(2);
      });
      expect(qTimeout).toBe(25000);
      expect(qSignal).toBeInstanceOf(AbortSignal);
      expect(qSignal?.aborted).toBe(false);

      view2.unmount();
      expect(qSignal?.aborted).toBe(true);
    });

    it('YolchiAIPanel passes 25,000ms timeout and AbortSignal to explainMistake and aborts on unmount', async () => {
      let panelSignal: AbortSignal | undefined;
      let panelTimeout: number | undefined;
      backend.invoke.mockImplementationOnce((_fn: string, opts?: { signal?: AbortSignal; timeout?: number }) => {
        panelSignal = opts?.signal;
        panelTimeout = opts?.timeout;
        return new Promise(() => {});
      });

      const { unmount } = render(
        <YolchiAIPanel
          question={{
            id: 'q_panel_1',
            courseId: 'course_math_01',
            skillId: 'skill_math_functions',
            text: '2+2?',
            options: ['3', '4'],
            difficulty: 'easy',
            explanation: '',
          }}
          answer={{
            isCorrect: false,
            selectedOption: '3',
            correctOption: '4',
          }}
          onProceedToReinforcement={() => {}}
          onClose={() => {}}
        />,
      );

      await waitFor(() => {
        expect(backend.invoke).toHaveBeenCalledTimes(1);
      });
      expect(panelTimeout).toBe(25000);
      expect(panelSignal).toBeInstanceOf(AbortSignal);
      expect(panelSignal?.aborted).toBe(false);

      unmount();
      expect(panelSignal?.aborted).toBe(true);
    });
  });

  describe('FIX-P1-26: Web RU Localization parity (no Uzbek leakage when language === "ru")', () => {
    it('GeminiAITutorService.explainMistake uses Russian defaults (never Uzbek) when partial response arrives in ru', async () => {
      const service = new GeminiAITutorService();
      backend.invoke.mockResolvedValueOnce({
        data: {
          tutorName: 'Yo‘lchi AI',
          isAiGenerated: true,
          isDeterministicFallback: false,
          provider: 'gemini',
          model: 'gemini-3.6-flash',
        },
        error: null,
      });

      const res = await service.explainMistake({
        courseId: 'course_math_01',
        skillId: 'skill_math_functions',
        questionId: 'q1',
        questionText: '2+2?',
        selectedOption: '3',
        correctOption: '4',
        language: 'ru',
      });

      const combined = `${res.title} ${res.explanation} ${res.remediationStep} ${res.suggestedAction}`;
      expect(combined).not.toMatch(/Xatoni tahlil qili[sş]h?|tanladingiz|qadamma-qadam|mustahkamlaymiz/i);
      expect(combined).toMatch(/[А-Яа-яЁё]/);
      expect(backend.invoke).toHaveBeenCalledWith(
        'yolchi-tutor',
        expect.objectContaining({
          headers: expect.objectContaining({ 'X-Tutor-Language': 'ru' }),
          body: expect.objectContaining({ action: 'diagnose_mistake', language: 'ru' }),
        }),
      );
    });

    it('GeminiAITutorService rejects with Russian error message when request.language === "ru" even if preferences stayed "uz"', async () => {
      await usePreferences.getState().setLanguage('uz', false);
      const service = new GeminiAITutorService();
      const rateLimitResponse = new Response(
        JSON.stringify({ error: 'Лимит запросов достигнут', status: 429, retryAfterSeconds: 30 }),
        { status: 429, headers: { 'Retry-After': '30' } },
      );
      backend.invoke.mockResolvedValueOnce({ data: null, error: { context: rateLimitResponse } });

      let caught: unknown;
      try {
        await service.generateLesson({
          courseId: 'course_math_01',
          skillId: 'skill_math_functions',
          language: 'ru',
        });
      } catch (err) {
        caught = err;
      }
      expect(caught).toBeInstanceOf(GeminiAIServiceError);
      const err = caught as GeminiAIServiceError;
      expect(err.messageKey).toBe('tutor.rateLimit');
      expect(err.retryAfterSeconds).toBe(30);
      expect(err.message).toMatch(/[А-Яа-яЁё]/);
      expect(err.message).toContain('30');
      expect(err.message).not.toMatch(/[cç]h?egarasiga|qayta urinib/i);
    });

    it('useLessonStore.generateAILesson surfaces Russian error messages (not Uzbek) when language === "ru"', async () => {
      await usePreferences.getState().setLanguage('ru', false);

      await useLessonStore.getState().generateAILesson('', '', 'Тема');
      const validationErr = useLessonStore.getState().error ?? '';
      expect(validationErr).toMatch(/[А-Яа-яЁё]/);
      expect(validationErr).not.toMatch(/Dars u[cç]h?un|xatolik yuz berdi|qayta urinib/i);

      backend.invoke.mockResolvedValueOnce({
        data: null,
        error: { context: { status: 429, retryAfterSeconds: 25 } },
      });
      await useLessonStore.getState().generateAILesson('course_math_01', 'skill_math_functions', 'Функции');
      const rateLimitErr = useLessonStore.getState().error ?? '';
      expect(rateLimitErr).toMatch(/[А-Яа-яЁё]/);
      expect(rateLimitErr).toContain('25');
      expect(rateLimitErr).not.toMatch(/AI dars yarati[sş]h?da|Iltimos|qayta urinib/i);
    });

    it('YolchiAIChatView and YolchiAIPanel render Russian 429 & timeout banners when language === "ru"', async () => {
      await usePreferences.getState().setLanguage('ru', false);

      const rateLimitResponse = new Response(
        JSON.stringify({ error: 'Лимит запросов достигнут', status: 429, retryAfterSeconds: 18 }),
        { status: 429, headers: { 'Retry-After': '18' } },
      );
      backend.invoke.mockResolvedValueOnce({ data: null, error: { context: rateLimitResponse } });

      render(
        <TutorConversation
          conversation="ru1/course_math_01"
          courseId="course_math_01"
          skillId="skill_math_functions"
          courseTitle="Математика"
          isDemoMode={false}
        />,
      );

      const textarea = screen.getByRole('textbox');
      fireEvent.change(textarea, { target: { value: 'Что такое функция?' } });
      fireEvent.submit(textarea.closest('form')!);

      const chatAlert = await screen.findByRole('alert');
      expect(chatAlert.textContent).toMatch(/Лимит запросов/);
      expect(chatAlert.textContent).toContain('18');
      expect(chatAlert.textContent).not.toMatch(/chegarasiga|qayta urinib/i);

      cleanup();

      backend.invoke.mockResolvedValueOnce({ data: null, error: { context: { status: 503 } } });
      render(
        <YolchiAIPanel
          question={{
            id: 'q_ru_1',
            courseId: 'course_math_01',
            skillId: 'skill_math_functions',
            text: '2+2?',
            options: ['3', '4'],
            difficulty: 'easy',
            explanation: '',
          }}
          answer={{
            isCorrect: false,
            selectedOption: '3',
            correctOption: '4',
          }}
          onProceedToReinforcement={() => {}}
          onClose={() => {}}
        />,
      );

      const panelAlert = await screen.findByRole('alert');
      expect(panelAlert.textContent).toMatch(/временно недоступен/i);
      expect(panelAlert.textContent).not.toMatch(/vaqtincha ishlamayapti|qayta urinib/i);
    });
  });
});
