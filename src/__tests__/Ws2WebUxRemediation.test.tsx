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

import { AuthProvider } from '@/core/context/AuthContext';
import { loadRussian, uz as messages } from '@/core/locales/messages';
import { ru } from '@/core/locales/messages.ru';
import { usePreferences } from '@/core/preferences/preferences';
import { setDemoRuntimeActive } from '@/core/runtime/demoRuntime';
import { SEED_COURSES } from '@/data/datasources/courses';
import { PHYSICS_COURSE } from '@/data/datasources/physicsCatalog';
import { InMemoryLessonRepository } from '@/data/repositories/InMemoryLessonRepository';
import { mapCourseSubject } from '@/data/repositories/SupabaseCourseRepository';
import { adminContentService } from '@/data/services/AdminContentService';
import { useCourseStore } from '@/app/store/useCourseStore';
import { hasPassedRequiredQuestions, useLessonStore } from '@/app/store/useLessonStore';
import { InteractiveLessonView } from '@/features/lesson/InteractiveLessonView';
import { LessonMediaPlayer } from '@/features/lesson/LessonMediaPlayer';
import { MathFunctionGraph } from '@/features/lesson/MathFunctionGraph';
import { TurkishCarouselDeck } from '@/features/lesson/TurkishExperienceWidgets';
import { WeeklyActivity } from '@/presentation/components/WeeklyActivity';
import type { Lesson, TurkishCarouselSlide } from '@/domain/entities/Lesson';
import type { LessonMedia } from '@/domain/entities/LessonMedia';

const root = resolve(__dirname, '../..');
const readSrc = (rel: string) => readFileSync(resolve(root, rel), 'utf8');

describe('WS2 Web UX & Audit Remediation', () => {
  beforeEach(() => {
    vi.unstubAllGlobals();
    setDemoRuntimeActive(true);
  });

  afterEach(async () => {
    useLessonStore.getState().clearSession();
    await usePreferences.getState().setLanguage('uz', false);
    vi.unstubAllGlobals();
  });

  describe('#3 Turkish Speaking Studio crash, media cleanup & Dr. Feruza typo', () => {
    it('does not call detectTurkishSpeechSupport eagerly inside mount useEffect in TurkishSpeakingStudio', () => {
      const src = readSrc('src/features/lesson/TurkishExperienceWidgets.tsx');
      // Mount useEffect must not invoke detectTurkishSpeechSupport() eagerly
      expect(src).not.toMatch(/useEffect\s*\(\s*\(\)\s*=>\s*\{[\s\S]{0,220}detectTurkishSpeechSupport\s*\(/);
      // Lazy probe inside toggleMic on user gesture must be present
      expect(src).toMatch(/toggleMic[\s\S]{0,600}detectTurkishSpeechSupport\s*\(/);
    });

    it('fixes Dr. Feruza typo from Özbekçadan köçadigan xato to Özbek tilidan köçadigan xato', () => {
      const slide: TurkishCarouselSlide = {
        kind: 'uzbek_contrast',
        badgeUz: 'Qiyos',
        badgeRu: 'Сравнение',
        title: 'Salomlaşuv',
        turkishText: 'Nasılsınız?',
        uzExplanation: 'Rasmiy holatda.',
        ruExplanation: 'В официальной речи.',
        wrongUzbekTransfer: 'Qandaysiz?',
        naturalTurkish: 'Nasılsınız?',
      };
      const html = renderToStaticMarkup(<TurkishCarouselDeck slides={[slide]} language="uz" />);
      expect(html).toContain('Özbek tilidan köçadigan xato');
      expect(html).not.toContain('Özbekçadan köçadigan xato');
    });

    it('cleans up video/audio on unmount and does not duplicate poster <img> above <video> in LessonMediaPlayer', () => {
      const videoWithPoster: LessonMedia = {
        kind: 'video',
        title: 'Istanbul paromi',
        language: 'tr',
        reviewStatus: 'approved',
        transcript: 'Merhaba!',
        durationSeconds: 18,
        source: '/lesson-media/turkish/video_tr_a1.mp4',
        captions: '/lesson-media/turkish/video_tr_a1.vtt',
        posterImage: '/lesson-media/turkish/scene_istanbul_ferry.png',
        posterAlt: 'Istanbul paromi',
      };
      const html = renderToStaticMarkup(
        <LessonMediaPlayer media={videoWithPoster} lessonId="lesson_tr_a1_01" />,
      );
      expect(html).toContain('<video');
      expect(html).toContain('poster="/lesson-media/turkish/scene_istanbul_ferry.png"');
      // Poster must not be duplicated as a separate <img> above <video>
      expect(html).not.toContain('<img');

      const src = readSrc('src/features/lesson/LessonMediaPlayer.tsx');
      expect(src).toMatch(/\.pause\s*\(\)/);
      expect(src).toMatch(/removeAttribute\s*\(\s*['"]src['"]\s*\)|\.src\s*=\s*['"]['"]/);
      expect(src).toMatch(/\.load\?\.\(\)|\.load\(\)/);
    });
  });

  describe('#4 Demo lock per course + Back button', () => {
    it('tracks demo free trial lesson per courseId so switching Physics -> Mantiq -> CL never traps the learner', async () => {
      vi.resetModules();
      const values = new Map<string, string>();
      vi.stubGlobal('localStorage', {
        getItem: (key: string) => values.get(key) ?? null,
        setItem: (key: string, value: string) => values.set(key, value),
        removeItem: (key: string) => values.delete(key),
      });

      const access = await import('@/core/runtime/demoLessonAccess');
      expect(access.markDemoLessonStarted('lesson_phys_01_01', 'course_physics_01')).toBe(true);
      // Same course second lesson is blocked
      expect(access.canStartDemoLesson('lesson_phys_01_02', 'course_physics_01')).toBe(false);
      // Switching to Mantiq & Computer Literacy opens their first lessons cleanly
      expect(access.canStartDemoLesson('lesson_logic_starter', 'course_logic')).toBe(true);
      expect(access.markDemoLessonStarted('lesson_logic_starter', 'course_logic')).toBe(true);
      expect(access.canStartDemoLesson('lesson_computer_01_01', 'course_computer_literacy_01')).toBe(true);
      expect(access.markDemoLessonStarted('lesson_computer_01_01', 'course_computer_literacy_01')).toBe(true);
      // Second lesson in Mantiq is still blocked
      expect(access.canStartDemoLesson('lesson_logic_02', 'course_logic')).toBe(false);
    });

    it('shows a clear Back to Learning Path button on the demo lock screen in AppRouter', () => {
      const routerSrc = readSrc('src/app/router/AppRouter.tsx');
      expect(routerSrc).toMatch(/demo-lesson-gate-title[\s\S]{0,1200}openRoadmap/);
      expect(messages.auth.demoLessonGateBack).toBe('Ta’lim yöliga qaytiş');
      expect(ru.auth.demoLessonGateBack).toBe('Назад к пути обучения');
    });
  });

  describe('#12 UI defects (notification z-index, onboarding padding, Obuna toast, weekdays, </> IT, step tags)', () => {
    it('raises notification popover and header stacking context above Home hero banner', () => {
      const dashSrc = readSrc('src/features/dashboard/DashboardView.tsx');
      expect(dashSrc).toMatch(/fade-up relative z-(?:40|50|\[)/);
      expect(dashSrc).toMatch(/showNotifications &&[\s\S]{0,200}z-(?:\[90\]|\[95\]|\[100\]|50)/);
      const bellSrc = readSrc('src/features/notifications/NotificationBell.tsx');
      expect(bellSrc).toMatch(/z-\[(?:9[05]|100)\]/);
    });

    it('gives OnboardingView bottom padding so helper text never clips', () => {
      const src = readSrc('src/features/onboarding/OnboardingView.tsx');
      expect(src).toMatch(/pb-(?:8|10|12)/);
      expect(src).toContain('sharedPreferences');
    });

    it('positions Obuna böliş toast away from top-right Dark Mode toggle on desktop', () => {
      const navSrc = readSrc('src/presentation/components/Navbar.tsx');
      expect(navSrc).not.toContain('lg:top-6 lg:right-6');
      expect(navSrc).toMatch(/lg:bottom-6/);
    });

    it('localizes WeeklyActivity weekday labels for uz and ru without English Tue/Wed or truncate', async () => {
      const weekDays = [
        { date: '2026-12-21', activeMinutes: 10 }, // Mon
        { date: '2026-12-22', activeMinutes: 15 }, // Tue
        { date: '2026-12-23', activeMinutes: 20 }, // Wed
        { date: '2026-12-24', activeMinutes: 5 },  // Thu
        { date: '2026-12-25', activeMinutes: 25 }, // Fri
        { date: '2026-12-26', activeMinutes: 30 }, // Sat
        { date: '2026-12-27', activeMinutes: 12 }, // Sun
      ];

      await usePreferences.getState().setLanguage('uz', false);
      const uzHtml = renderToStaticMarkup(<WeeklyActivity days={weekDays} />);
      for (const label of ['Du', 'Se', 'Çor', 'Pay', 'Jum', 'Şan', 'Yak']) {
        expect(uzHtml).toContain(`>${label}<`);
      }
      expect(uzHtml).not.toMatch(/\b(Mon|Tue|Wed|Thu|Fri|Sat|Sun)\b/);
      expect(uzHtml).not.toContain('truncate');

      await loadRussian();
      await usePreferences.getState().setLanguage('ru', false);
      const ruHtml = renderToStaticMarkup(<WeeklyActivity days={weekDays} />);
      for (const label of ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс']) {
        expect(ruHtml).toContain(`>${label}<`);
      }
      expect(ruHtml).not.toMatch(/\b(Mon|Tue|Wed|Thu|Fri|Sat|Sun)\b/);
    });

    it('removes legacy </> IT chip from DashboardView and removes old IT copy from onboarding locales', () => {
      const dashSrc = readSrc('src/features/dashboard/DashboardView.tsx');
      expect(dashSrc).not.toContain("id: 'sub_it'");
      expect(dashSrc).not.toContain("symbol: '</>'");
      expect(messages.entryPlan.it).not.toMatch(/Kod misollarini/i);
      expect(ru.entryPlan.it).not.toMatch(/примеры кода/i);
    });

    it('hides stray // comment prefixes and raw 1. SEE · / 2. LISTEN · stage tags in learner step headings', async () => {
      await useCourseStore.getState().loadCourses();
      await useCourseStore.getState().selectCourseById('course_turkish_01');
      const sampleLesson: Lesson = {
        id: 'lesson_tr_heading_test',
        courseId: 'course_turkish_01',
        skillId: 'skill_tr_speaking',
        title: 'Turk alifbosi',
        estimatedMinutes: 10,
        summary: 'Test',
        steps: [
          {
            id: 'step_1',
            stepNumber: 1,
            type: 'concept',
            title: '1. SEE · Istanbul paromida ilk tanishuv',
            subtitle: 'CEFR A1 · Maqsad',
            content: 'Salom!',
          },
          {
            id: 'step_2',
            stepNumber: 2,
            type: 'audio_simulation',
            title: '2. LISTEN · Jonli turkcha dialog',
            content: 'Tinglang.',
          },
        ],
        reinforcementExercise: {
          id: 'q_tr_h1',
          courseId: 'course_turkish_01',
          skillId: 'skill_tr_speaking',
          text: 'Merhaba?',
          options: ['Salom', 'Xayr'],
          correctIndex: 0,
          difficulty: 'easy',
          explanation: 'Salom',
        },
      };
      useLessonStore.setState({
        currentLesson: sampleLesson,
        currentStepIndex: 0,
        isLoading: false,
        error: null,
      });

      const html1 = renderToStaticMarkup(
        <AuthProvider>
          <InteractiveLessonView
            lessonId="lesson_tr_heading_test"
            onFinish={() => {}}
            onBackToRoadmap={() => {}}
          />
        </AuthProvider>,
      );
      expect(html1).toContain('Istanbul paromida ilk tanishuv');
      expect(html1).not.toContain('1. SEE ·');
      expect(html1).not.toContain('// CEFR A1');

      useLessonStore.setState({ currentStepIndex: 1 });
      const html2 = renderToStaticMarkup(
        <AuthProvider>
          <InteractiveLessonView
            lessonId="lesson_tr_heading_test"
            onFinish={() => {}}
            onBackToRoadmap={() => {}}
          />
        </AuthProvider>,
      );
      expect(html2).toContain('Jonli turkcha dialog');
      expect(html2).not.toContain('2. LISTEN ·');
    });
  });

  describe('#16 Math 79-lesson Demo wiring & CL requiredScore threshold', () => {
    it('exposes all 79 Math lessons in Demo mode and lazy-loads module lessons', async () => {
      const mathCourse = SEED_COURSES.find((c) => c.id === 'course_math_01');
      expect(mathCourse).toBeDefined();
      expect(mathCourse!.lessons).toHaveLength(79);
      expect(new Set(mathCourse!.lessons).size).toBe(79);

      const repo = new InMemoryLessonRepository();
      const m1Lesson = await repo.getLessonById('lesson_math_counting_01');
      const m2Lesson = await repo.getLessonById('lesson_math_percent_01');
      expect(m1Lesson?.id).toBe('lesson_math_counting_01');
      expect(m1Lesson?.steps.length).toBeGreaterThan(0);
      expect(m1Lesson?.reinforcementExercise?.id).toBeTruthy();
      expect(m2Lesson?.id).toBe('lesson_math_percent_01');
    });

    it('reads node.requiredScore in hasPassedRequiredQuestions so CL 70% checkpoint passes at 7/10 while 80% requires 8/10', () => {
      const clSteps = Array.from({ length: 10 }, (_, idx) => ({
        id: `cl_step_${idx + 1}`,
        stepNumber: idx + 1,
        type: 'interactive_question' as const,
        title: `Savol ${idx + 1}`,
        content: 'Tanlang',
        interactiveQuestion: {
          id: `q_cl_${idx + 1}`,
          courseId: 'course_computer_literacy_01',
          skillId: 'skill_cl_files',
          text: `Savol ${idx + 1}?`,
          options: ['A', 'B', 'C', 'D'],
          correctIndex: 0,
          difficulty: 'easy' as const,
          explanation: 'Izoh',
        },
      }));
      const clLesson: Lesson = {
        id: 'lesson_computer_checkpoint_01',
        courseId: 'course_computer_literacy_01',
        skillId: 'skill_cl_files',
        title: 'Nazorat',
        estimatedMinutes: 10,
        summary: 'Nazorat',
        steps: clSteps,
        reinforcementExercise: clSteps[0].interactiveQuestion!,
      };
      const sevenCorrect = clSteps.slice(0, 7).map((s) => s.interactiveQuestion!.id);
      const eightCorrect = clSteps.slice(0, 8).map((s) => s.interactiveQuestion!.id);

      expect(hasPassedRequiredQuestions(clLesson, sevenCorrect, sevenCorrect, {}, 70)).toBe(true);
      expect(hasPassedRequiredQuestions(clLesson, sevenCorrect, sevenCorrect, {}, 80)).toBe(false);
      expect(hasPassedRequiredQuestions(clLesson, eightCorrect, eightCorrect, {}, 80)).toBe(true);
    });
  });

  describe('#8 Web MathFunctionGraph dynamic plotting', () => {
    it('plots y = 2x - 4 dynamically from visualModelData instead of hardcoded 2x + 3', () => {
      const html = renderToStaticMarkup(
        <MathFunctionGraph
          visualModelData={{
            type: 'function_graph',
            functionExpr: 'y = 2x - 4',
            points: [
              { x: 0, y: -4, label: '(0, -4)' },
              { x: 2, y: 0, label: '(2, 0)' },
              { x: 3, y: 2, label: '(3, 2)' },
            ],
          }}
        />,
      );
      expect(html).toContain('y = 2x - 4');
      expect(html).toContain('(0, -4)');
      expect(html).toContain('(2, 0)');
      expect(html).not.toContain('f(x) = 2x + 3');

      const lessonViewSrc = readSrc('src/features/lesson/InteractiveLessonView.tsx');
      expect(lessonViewSrc).toMatch(/<MathFunctionGraph\s+visualModelData=\{currentStep\.visualModelData\}/);
    });
  });

  describe('#10 Admin CMS correctIndex default/validation & step editor', () => {
    it('defaults correctIndex to 0 on newly created lessons and rejects out-of-bounds correctIndex', async () => {
      const id = `lesson_ws2_cms_${Date.now()}`;
      const saved = await adminContentService.saveLesson({
        id,
        courseId: 'course_math_01',
        skillId: 'skill_math_functions',
        title: 'CMS Test Lesson',
        summary: 'Summary',
        estimatedMinutes: 10,
      });
      expect(saved.reinforcementExercise?.correctIndex).toBe(0);
      await adminContentService.deleteLesson(id);

      await expect(
        adminContentService.saveLesson({
          id: `${id}_bad`,
          courseId: 'course_math_01',
          skillId: 'skill_math_functions',
          title: 'Bad Lesson',
          reinforcementExercise: {
            id: 'q_bad',
            courseId: 'course_math_01',
            skillId: 'skill_math_functions',
            text: 'Savol?',
            options: ['A', 'B'],
            correctIndex: 5,
            difficulty: 'easy',
            explanation: 'Izoh',
          },
        }),
      ).rejects.toThrow();

      await expect(
        adminContentService.saveQuestion({
          id: 'q_bad_bounds',
          courseId: 'course_math_01',
          skillId: 'skill_math_functions',
          text: 'Savol?',
          options: ['A', 'B', 'C', 'D'],
          correctIndex: 4,
          difficulty: 'easy',
          explanation: 'Izoh',
        }),
      ).rejects.toThrow();
    });

    it('includes a step and question editor inside AdminDashboardView lesson modal', () => {
      const adminSrc = readSrc('src/features/admin/AdminDashboardView.tsx');
      expect(adminSrc).toContain('admin-lesson-steps-editor');
      expect(adminSrc).toMatch(/correctIndex/);
    });
  });

  describe('#14 Student group_assignments UI', () => {
    it('renders StudentGroupAssignments on Dashboard and Roadmap and stays gracefully hidden when empty/demo', async () => {
      const mod = await import('@/features/assignments/StudentGroupAssignments');
      const { StudentGroupAssignmentsCard } = mod;

      const emptyHtml = renderToStaticMarkup(
        <StudentGroupAssignmentsCard assignments={[]} completedLessonIds={[]} language="uz" />,
      );
      expect(emptyHtml).toBe('');

      const activeAssignments = [
        {
          id: 'asg-1',
          groupId: 'grp-1',
          groupName: '9-A Sinf',
          title: 'Funksiyalar uy vazifasi',
          description: '1-darsni tugating',
          courseId: 'course_math_01',
          lessonId: 'lesson_math_functions_01',
          dueAt: '2026-12-30T18:00:00Z',
          status: 'active' as const,
        },
      ];
      const uzHtml = renderToStaticMarkup(
        <StudentGroupAssignmentsCard assignments={activeAssignments} completedLessonIds={[]} language="uz" />,
      );
      expect(uzHtml).toContain('Guruh topşiriqlari');
      expect(uzHtml).toContain('Funksiyalar uy vazifasi');

      const ruHtml = renderToStaticMarkup(
        <StudentGroupAssignmentsCard assignments={activeAssignments} completedLessonIds={[]} language="ru" />,
      );
      expect(ruHtml).toContain('Задания группы');

      expect(readSrc('src/features/dashboard/DashboardView.tsx')).toContain('StudentGroupAssignments');
      expect(readSrc('src/features/roadmap/RoadmapView.tsx')).toContain('StudentGroupAssignments');
    });
  });

  describe('#19 Web cleanups (isStaffRole, CosmicRunner, SubjectType physics)', () => {
    it('uses isStaffRole in ProfileView instead of role === admin', () => {
      const src = readSrc('src/features/profile/ProfileView.tsx');
      expect(src).toContain('isStaffRole');
      expect(src).not.toMatch(/role\s*===\s*['"]admin['"]/);
    });

    it('uses SPA navigation and silent audio suspend on visibilityState hidden in CosmicRunnerView', () => {
      const src = readSrc('src/features/game/CosmicRunnerView.tsx');
      expect(src).not.toContain('href="/"');
      expect(src).toContain('visibilityState');
      expect(src).toContain('suspendRunnerAudio');
    });

    it('adds physics to Web SubjectType and assigns physics subject to PHYSICS_COURSE', () => {
      expect(PHYSICS_COURSE.subject).toBe('physics');
      expect(mapCourseSubject({ id: 'course_physics_01', subject: 'physics' })).toBe('physics');
      expect(mapCourseSubject({ id: 'course_physics_01', subject: null })).toBe('physics');
    });
  });

  describe('RU AI-перевод pill badge & cross-workstream contracts', () => {
    it('shows AI-перевод pill badge in RU mode when translationSource === ai and hides in UZ or human mode', async () => {
      await loadRussian();
      await useCourseStore.getState().loadCourses();
      await useCourseStore.getState().selectCourseById('course_math_01');

      const aiLesson: Lesson = {
        id: 'lesson_math_ai_ru_test',
        courseId: 'course_math_01',
        skillId: 'skill_math_functions',
        title: 'Funksiya',
        titleRu: 'Функция',
        estimatedMinutes: 10,
        summary: 'Test',
        summaryRu: 'Тест',
        translationSource: 'ai',
        steps: [
          {
            id: 's1',
            stepNumber: 1,
            type: 'concept',
            title: 'Kirish',
            titleRu: 'Введение',
            content: 'Matn',
            contentRu: 'Текст',
          },
        ],
        reinforcementExercise: {
          id: 'q_ai_ru_1',
          courseId: 'course_math_01',
          skillId: 'skill_math_functions',
          text: '2+2?',
          options: ['4', '5'],
          correctIndex: 0,
          difficulty: 'easy',
          explanation: '4',
        },
      };

      useLessonStore.setState({ currentLesson: aiLesson, currentStepIndex: 0, isLoading: false, error: null });
      await usePreferences.getState().setLanguage('ru', false);
      const ruHtml = renderToStaticMarkup(
        <AuthProvider>
          <InteractiveLessonView lessonId="lesson_math_ai_ru_test" onFinish={() => {}} onBackToRoadmap={() => {}} />
        </AuthProvider>,
      );
      expect(ruHtml).toContain('data-testid="ai-translation-badge"');
      expect(ruHtml).toContain('AI-перевод');

      await usePreferences.getState().setLanguage('uz', false);
      const uzHtml = renderToStaticMarkup(
        <AuthProvider>
          <InteractiveLessonView lessonId="lesson_math_ai_ru_test" onFinish={() => {}} onBackToRoadmap={() => {}} />
        </AuthProvider>,
      );
      expect(uzHtml).not.toContain('data-testid="ai-translation-badge"');
    });

    it('submits pair.right text for word_match in InteractiveLessonView & ReinforcementModal and renders suspendedMessage in LoginView', () => {
      const lessonSrc = readSrc('src/features/lesson/InteractiveLessonView.tsx');
      const reinfSrc = readSrc('src/features/reinforcement/ReinforcementModal.tsx');
      const loginSrc = readSrc('src/features/auth/LoginView.tsx');

      expect(lessonSrc).toContain('handleSelectMatchRight(pair.right)');
      expect(reinfSrc).toContain('handleSelectMatchRight(pair.right)');
      expect(loginSrc).toContain('suspendedMessage');
    });
  });
});
