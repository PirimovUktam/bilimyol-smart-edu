// @vitest-environment jsdom
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { usePreferences } from '@/core/preferences/preferences';
import { loadRussian } from '@/core/locales/messages';
import { Navbar } from '@/presentation/components/Navbar';
import { RoadmapView } from '@/features/roadmap/RoadmapView';
import { YolchiAIChatView } from '@/features/ai-tutor/YolchiAIChatView';
import { FlashcardDeck } from '@/features/lesson/FlashcardDeck';
import { AuthProvider } from '@/core/context/AuthContext';
import { AuthCallbackView } from '@/features/auth/AuthCallbackView';
import { AppErrorBoundary } from '@/presentation/components/AppErrorBoundary';
import { RouteErrorBoundary } from '@/presentation/components/RouteErrorBoundary';
import { installGlobalErrorHandlers } from '@/core/runtime/globalErrorHandlers';
import { AdaptiveCycleEngine } from '@/domain/personalization/AdaptiveCycleEngine';
import { useCourseStore } from '@/app/store/useCourseStore';
import { useRoadmapStore } from '@/app/store/useRoadmapStore';
import { useLessonStore } from '@/app/store/useLessonStore';
import { useLearnerStore } from '@/app/store/useLearnerStore';
import { aiTutorClient } from '@/app/services/aiTutorClient';
import { setDemoRuntimeActive } from '@/core/runtime/demoRuntime';
import type { Course } from '@/domain/entities/Course';
import type { LearningPath } from '@/domain/entities/LearningPathNode';
import type { Lesson, LessonFlashcard } from '@/domain/entities/Lesson';

const ROOT = path.resolve(import.meta.dirname, '..', '..');

const mathCourse: Course = {
  id: 'course_math_01',
  title: 'Matematika',
  titleRu: 'Математика',
  subject: 'mathematics',
  description: 'Matematika kursi',
  descriptionRu: 'Курс математики',
  iconName: 'Calculator',
  primaryColor: 'indigo-600',
  secondaryColor: 'sky-500',
  isActive: true,
  skills: ['skill_math_algebra'],
  lessons: ['lesson_math_alg_01'],
  starterLessonId: 'lesson_math_alg_01',
  foundationLessonIds: ['lesson_math_alg_01'],
};

describe('Wave 6 Domain Jury Closure Remediation (CLOSURE-JURY-01..07)', () => {
  beforeEach(async () => {
    window.localStorage.clear();
    window.sessionStorage.clear();
    window.history.replaceState({}, '', '/');
    setDemoRuntimeActive(true);
    await loadRussian();
  });

  afterEach(async () => {
    cleanup();
    vi.restoreAllMocks();
    await usePreferences.getState().setLanguage('uz');
    setDemoRuntimeActive(false);
    useLessonStore.getState().clearSession();
  });

  it('CLOSURE-JURY-01 (RES-MAJ-01): Navbar, RoadmapView, and YolchiAIChatView render Russian titles and forward Russian topic/questionPrompt in ru mode', async () => {
    await usePreferences.getState().setLanguage('ru');

    useCourseStore.setState({
      courses: [mathCourse],
      activeCourse: mathCourse,
      activeCourseSkills: [
        {
          id: 'skill_math_algebra',
          courseId: 'course_math_01',
          name: 'Algebra asoslari',
          nameRu: 'Основы алгебры',
          code: 'MATH-ALG',
          description: 'Algebra tavsifi',
          descriptionRu: 'Описание алгебры',
          order: 1,
          iconName: 'percent',
        },
      ],
      isLoading: false,
      error: null,
    });

    const sampleRoadmap: LearningPath = {
      id: 'path_math_01',
      title: 'Matematika yo‘li',
      updatedAt: 0,
      courseId: 'course_math_01',
      activeNodeId: 'node_math_alg',
      nodes: [
        {
          id: 'node_math_alg',
          courseId: 'course_math_01',
          skillId: 'skill_math_algebra',
          title: 'Algebraik ifodalar',
          titleRu: 'Алгебраические выражения',
          description: 'Ifodalar',
          descriptionRu: 'Выражения',
          order: 1,
          requiredScore: 70,
          status: 'available',
          prerequisites: [],
          targetLessonId: 'lesson_math_alg_01',
          isReinforcement: false,
          estimatedMinutes: 10,
        },
      ],
    };
    useRoadmapStore.setState({
      roadmap: sampleRoadmap,
      isLoading: false,
      error: null,
      loadRoadmap: vi.fn(async () => {}),
    } as never);

    const sampleLesson: Lesson = {
      id: 'lesson_math_alg_01',
      courseId: 'course_math_01',
      skillId: 'skill_math_algebra',
      title: 'Algebra kirish darsi',
      titleRu: 'Вводный урок алгебры',
      summary: 'Qisqacha',
      summaryRu: 'Кратко',
      estimatedMinutes: 10,
      steps: [
        {
          id: 'step_1',
          stepNumber: 1,
          type: 'interactive_question',
          title: 'Savol',
          titleRu: 'Вопрос',
          content: 'Hisoblang',
          contentRu: 'Вычислите',
          interactiveQuestion: {
            id: 'q_alg_1',
            courseId: 'course_math_01',
            skillId: 'skill_math_algebra',
            text: '2x + 3 ifodani soddalashtiring',
            textRu: 'Упростите выражение 2x + 3',
            options: ['2x + 3', '5x'],
            explanation: 'Izoh',
            difficulty: 'easy',
          },
        },
      ],
      reinforcementExercise: {
        id: 'q_alg_reinf',
        courseId: 'course_math_01',
        skillId: 'skill_math_algebra',
        text: 'Mashq',
        textRu: 'Упражнение',
        options: ['1', '2'],
        explanation: 'Izoh',
        difficulty: 'easy',
      },
    };
    useLessonStore.setState({
      currentLesson: sampleLesson,
      currentStepIndex: 0,
    } as never);
    useLearnerStore.setState({
      profile: {
        id: 'demo-user',
        name: 'Ali',
        xp: 0,
        streakDays: 0,
        completedLessonIds: [],
        completedNodeIds: [],
        completedReinforcementIds: [],
        scoresByCourse: {},
        placementScoreByCourse: {},
        placementCefrByCourse: {},
        courseLevels: { course_math_01: 'beginner' },
      } as never,
    });

    const askSpy = vi.spyOn(aiTutorClient, 'askTutor').mockResolvedValue({
      reply: 'Подсказка по шагу',
      followUpPrompts: [],
      provider: 'deterministic-fallback',
      model: 'deterministic-fallback',
      isDeterministicFallback: true,
    } as never);

    render(
      <AuthProvider>
        <Navbar currentView="dashboard" onNavigate={() => {}} />
        <RoadmapView
          onStartLesson={() => {}}
          onOpenKnowledgeMap={() => {}}
          onChooseCourse={() => {}}
          onConfigure={() => {}}
        />
        <YolchiAIChatView onStartLesson={() => {}} />
      </AuthProvider>,
    );

    await act(async () => {
      await Promise.resolve();
      useCourseStore.setState({
        courses: [mathCourse],
        activeCourse: mathCourse,
        activeCourseSkills: [
          {
            id: 'skill_math_algebra',
            courseId: 'course_math_01',
            name: 'Algebra asoslari',
            nameRu: 'Основы алгебры',
            code: 'MATH-ALG',
            description: 'Algebra tavsifi',
            descriptionRu: 'Описание алгебры',
            order: 1,
            iconName: 'percent',
          },
        ],
        isLoading: false,
        error: null,
      });
      useRoadmapStore.setState({
        roadmap: sampleRoadmap,
        isLoading: false,
        error: null,
        loadRoadmap: vi.fn(async () => {}),
      } as never);
      useLessonStore.setState({
        currentLesson: sampleLesson,
        currentStepIndex: 0,
      } as never);
    });

    expect((await screen.findAllByText('Математика')).length).toBeGreaterThanOrEqual(2);
    expect(screen.queryByText('Matematika')).toBeNull();
    expect(screen.getAllByText('Вводный урок алгебры').length).toBeGreaterThanOrEqual(1);
    expect(screen.queryByText('Algebra kirish darsi')).toBeNull();

    const chatInput = screen.getByRole('textbox');
    fireEvent.change(chatInput, { target: { value: 'Помогите понять шаг' } });
    fireEvent.submit(chatInput.closest('form')!);

    await waitFor(() => expect(askSpy).toHaveBeenCalledTimes(1));
    expect(askSpy.mock.calls[0]?.[0]).toMatchObject({
      topic: 'Вводный урок алгебры',
      questionPrompt: 'Упростите выражение 2x + 3',
    });
  });

  it('CLOSURE-JURY-02 (MAJ-01): FlashcardDeck hides imageSrc before reveal in audio_to_word mode and reveals it after flip', () => {
    const cards: LessonFlashcard[] = [
      {
        id: 'fc_1',
        front: 'Good morning',
        backUz: 'Xayrli tong',
        backRu: 'Доброе утро',
        example: 'Good morning, class!',
        exampleUz: 'Xayrli tong, sinf!',
        exampleRu: 'Доброе утро, класс!',
        audioSrc: '/lesson-media/english/a1/a1-m1-good-morning.m4a',
        imageSrc: '/lesson-media/english/a1-starter-greeting.png',
        alt: 'Greeting illustration',
      },
    ];

    const { container } = render(<FlashcardDeck cards={cards} initialMode="audio_to_word" />);

    expect(container.querySelector('img[src*="a1-starter-greeting.png"]')).toBeNull();

    const revealBtn = screen.getByRole('button', { name: /Javobni ko‘rish|Показать ответ|Ochish|Aylantirish/i });
    fireEvent.click(revealBtn);

    expect(container.querySelector('img[src*="a1-starter-greeting.png"]')).not.toBeNull();
  });

  it('CLOSURE-JURY-04 (MIN-02 & MIN-03): DashboardView separates count from kun/daqiqa units and KnowledgeMapView uses border-hairline instead of border-slate-100', () => {
    const dashSrc = fs.readFileSync(path.join(ROOT, 'src/features/dashboard/DashboardView.tsx'), 'utf8');
    expect(dashSrc).not.toContain("{profile?.dailyMinutes ?? 15}{t('courses.minutes')}");
    expect(dashSrc).not.toContain("{profile?.streakDays ?? 0}{t('courses.day')}");

    const kmSrc = fs.readFileSync(path.join(ROOT, 'src/features/knowledge-map/KnowledgeMapView.tsx'), 'utf8');
    expect(kmSrc).not.toContain('border-slate-100');
    expect(kmSrc).toContain('border-hairline');
  });

  it('CLOSURE-JURY-05 (Roadmap Jury #3): AdaptiveCycleEngine selects highest-order completed node instead of Grade 1 nodes[0] when all nodes are completed', () => {
    const completedRoadmap: LearningPath = {
      id: 'path_math_completed',
      title: 'Matematika yo‘li',
      updatedAt: 0,
      courseId: 'course_math_01',
      activeNodeId: '',
      nodes: [
        {
          id: 'node_math_addition',
          courseId: 'course_math_01',
          skillId: 'skill_math_addition',
          title: 'Qo‘shish',
          titleRu: 'Сложение',
          description: '1-sinf',
          order: 1,
          requiredScore: 70,
          status: 'completed',
          prerequisites: [],
          targetLessonId: 'lesson_math_addition',
          isReinforcement: false,
          estimatedMinutes: 8,
        },
        {
          id: 'node_math_equations',
          courseId: 'course_math_01',
          skillId: 'skill_math_equations',
          title: 'Chiziqli tenglamalar',
          titleRu: 'Линейные уравнения',
          description: '7-sinf',
          order: 7,
          requiredScore: 70,
          status: 'completed',
          prerequisites: ['node_math_addition'],
          targetLessonId: 'lesson_math_equations',
          isReinforcement: false,
          estimatedMinutes: 12,
        },
      ],
    };

    const snapshot = AdaptiveCycleEngine.evaluateCycle({
      course: mathCourse,
      skills: [],
      skillScores: {},
      roadmap: completedRoadmap,
      language: 'uz',
    });

    expect(snapshot.activeNodeTitle).toBe('Chiziqli tenglamalar');
  });

  it('CLOSURE-JURY-06 (RES-SEC-MIN-01 & ENG-RES-03): AuthCallbackView never echoes untrusted error_description phishing text and global error boundaries redact secrets via AppLogger', async () => {
    window.history.replaceState(
      {},
      '',
      '/callback?error=access_denied&error_description=Call+fake+support+at+evil.example',
    );

    render(
      <AuthProvider>
        <AuthCallbackView onNavigateLogin={() => {}} />
      </AuthProvider>,
    );

    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Kirish sahifasiga qaytish/i })).toBeInTheDocument();
    });
    expect(screen.queryByText(/evil\.example/i)).toBeNull();
    expect(window.location.search).toBe('');

    const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const secretJwt = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ1c2VyLTEifQ.superSecretSig';

    function CrashWithSecret(): React.ReactElement {
      throw new Error(`Crash Bearer ${secretJwt} on https://app.test/callback?code=pkce_crash_77`);
    }

    render(
      <AppErrorBoundary>
        <CrashWithSecret />
      </AppErrorBoundary>,
    );
    cleanup();
    render(
      <RouteErrorBoundary>
        <CrashWithSecret />
      </RouteErrorBoundary>,
    );

    const dispose = installGlobalErrorHandlers();
    try {
      window.dispatchEvent(
        new ErrorEvent('error', {
          message: `Window crash Bearer ${secretJwt} ?code=pkce_win_88`,
        }),
      );
    } finally {
      dispose();
    }

    const combinedErrorOutput = JSON.stringify(errorSpy.mock.calls);
    expect(combinedErrorOutput).not.toContain(secretJwt);
    expect(combinedErrorOutput).not.toContain('pkce_crash_77');
    expect(combinedErrorOutput).not.toContain('pkce_win_88');
  });

  it('CLOSURE-JURY-07 (RES-MIN-02): root README.md removes stale 232/69 test counts and aligns CC BY / CC BY 4.0 wording', () => {
    const rootReadme = fs.readFileSync(path.join(ROOT, 'README.md'), 'utf8');
    expect(rootReadme).not.toContain('232 test');
    expect(rootReadme).not.toContain('69 test');
    expect(rootReadme).toContain('CC BY / CC BY 4.0');
  });
});
