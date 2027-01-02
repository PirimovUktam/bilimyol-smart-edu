import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('zustand', async (importOriginal) => {
  const actual = await importOriginal<typeof import('zustand')>();
  const React = await import('react');
  return {
    ...actual,
    create: ((createState: Parameters<typeof actual.create>[0]) => {
      if (!createState) return actual.create;
      const api = actual.create(createState);
      return Object.assign(
        (selector: (state: unknown) => unknown = (state) => state) =>
          React.useSyncExternalStore(
            api.subscribe,
            () => selector(api.getState()),
            () => selector(api.getState()),
          ),
        api,
      );
    }) as typeof actual.create,
  };
});

vi.mock('@/core/context/useAuth', () => ({
  useAuth: () => ({
    profile: { id: 'learner_w11', firstName: 'Sardor', lastName: 'Alimov', role: 'student' },
    isDemoMode: true,
    setDemoUser: vi.fn(),
  }),
  isStaffRole: () => false,
}));

import { useCourseStore } from '@/app/store/useCourseStore';
import { useLearnerStore } from '@/app/store/useLearnerStore';
import { usePreferences } from '@/core/preferences/preferences';
import { loadEnglish, loadRussian } from '@/core/locales/messages';
import { WelcomeView } from '@/features/auth/WelcomeView';
import { CourseSelectionView } from '@/features/course-selection/CourseSelectionView';
import { LessonCompletionModal } from '@/features/lesson/LessonCompletionModal';
import { TutorConversation } from '@/features/ai-tutor/YolchiAIChatView';
import { Navbar } from '@/presentation/components/Navbar';
import type { Course } from '@/domain/entities/Course';

const sampleCourses: Course[] = [
  {
    id: 'course_math_01',
    title: 'Matematika',
    description: 'Algebra va geometriya',
    subject: 'mathematics',
    lessons: ['m1', 'm2'],
    skills: [],
    isActive: true,
  },
  {
    id: 'course_eng_01',
    title: 'Ingliz tili',
    description: 'CEFR A1-C2',
    subject: 'english',
    lessons: ['e1', 'e2'],
    skills: [],
    isActive: true,
  },
  {
    id: 'course_physics_01',
    title: 'Fizika',
    description: 'Milliy sertifikat A+',
    subject: 'physics',
    lessons: ['p1'],
    skills: [],
    isActive: true,
  },
  {
    id: 'course_computer_literacy_01',
    title: 'Kompyuter savodxonligi',
    description: 'Amaliy raqamli savodxonlik',
    subject: 'it',
    lessons: ['c1'],
    skills: [],
    isActive: true,
  },
];

describe('Wave 11 EdTech Benchmark Elevation', () => {
  beforeEach(async () => {
    await Promise.all([loadRussian(), loadEnglish()]);
    usePreferences.setState({ language: 'uz', theme: 'light' });
    useCourseStore.setState({
      courses: sampleCourses,
      activeCourse: sampleCourses[3],
      isLoading: false,
      error: null,
    });
    useLearnerStore.setState({
      profile: {
        id: 'learner_w11',
        firstName: 'Sardor',
        lastName: 'Alimov',
        email: 'sardor@example.com',
        role: 'student',
        dailyMinutes: 15,
        streakDays: 3,
        totalXp: 120,
        completedLessonIds: ['m1'],
        scoresByCourse: {},
        flashcardSrsByCourse: {},
      } as never,
    });
  });

  it('WelcomeView renders interactive 6-subject live micro-quiz preview across uz, ru, and en', () => {
    for (const [lang, expectedHeading] of [
      ['uz', 'Röyxatdan ötmasdan bir savolni sinab köring'],
      ['ru', 'Попробуйте один вопрос без регистрации'],
      ['en', 'Try one live question before signing up'],
    ] as const) {
      usePreferences.setState({ language: lang, theme: 'light' });
      const html = renderToStaticMarkup(
        <WelcomeView onRegister={vi.fn()} onLogin={vi.fn()} onGame={vi.fn()} />,
      );
      expect(html).toContain('data-testid="welcome-interactive-preview"');
      expect(html).toContain(expectedHeading);
      expect(html).toContain('welcome-preview-tab-mathematics');
      expect(html).toContain('welcome-preview-tab-english');
      expect(html).toContain('welcome-preview-tab-physics');
      expect(html).toContain('welcome-preview-tab-turkish');
      expect(html).toContain('welcome-preview-tab-it');
      expect(html).toContain('welcome-preview-tab-logic');
      expect(html).toContain('2x + 6 = 18');
    }
  });

  it('CourseSelectionView renders Darsli-style multi-facet filter bar and tactile EdTech course cards', () => {
    const html = renderToStaticMarkup(<CourseSelectionView onSelectCourse={vi.fn()} />);
    expect(html).toContain('id="course-selection-search"');
    expect(html).toContain('Aniq fanlar');
    expect(html).toContain('Tillar');
    expect(html).toContain('Raqamli va mantiq');
    expect(html).toContain('4 ta fan körsatilmoqda');
    expect(html).toContain('edtech-card-hover');
    expect(html).toContain('CEFR A1–C2 · Ingliz tili');
  });

  it('LessonCompletionModal renders accuracy ring, XP badge, and conditional Yölçi AI review CTA', () => {
    const withMistakes = renderToStaticMarkup(
      <LessonCompletionModal
        isOpen={true}
        correctCount={2}
        totalCount={4}
        lessonTitle="Tenglamalar"
        onProceedToNext={vi.fn()}
        onReviewWithTutor={vi.fn()}
      />,
    );
    expect(withMistakes).toContain('50%');
    expect(withMistakes).toContain('+20 XP ball');
    expect(withMistakes).toContain('Qiyin joylarni Yölçi AI bilan mustahkamlaş');

    const perfect = renderToStaticMarkup(
      <LessonCompletionModal
        isOpen={true}
        correctCount={4}
        totalCount={4}
        lessonTitle="Tenglamalar"
        onProceedToNext={vi.fn()}
        onReviewWithTutor={vi.fn()}
      />,
    );
    expect(perfect).toContain('100%');
    expect(perfect).not.toContain('Qiyin joylarni Yölçi AI bilan mustahkamlaş');
  });

  it('TutorConversation renders subject-aware chips, Socratic mode toggle, and AI Mini-Test studio tabs', () => {
    const mathHtml = renderToStaticMarkup(
      <TutorConversation
        conversation="learner_w11/course_math_01"
        courseId="course_math_01"
        courseTitle="Matematika"
        skillId="skill_math_01"
        topic="Tenglamalar"
        isDemoMode={true}
      />,
    );
    expect(mathHtml).toContain('data-testid="socratic-mode-toggle"');
    expect(mathHtml).toContain('data-testid="ai-studio-tabs"');
    expect(mathHtml).toContain('Bu tenglamani qadamma-qadam tuşuntir');
    expect(mathHtml).toContain('AI mini-test');

    const physicsHtml = renderToStaticMarkup(
      <TutorConversation
        conversation="learner_w11/course_physics_01"
        courseId="course_physics_01"
        courseTitle="Fizika"
        skillId="skill_phys_01"
        topic="Kinematika"
        isDemoMode={true}
      />,
    );
    expect(physicsHtml).toContain('Milliy Sertifikat uslubida bitta masala ber');
  });

  it('Navbar 360px polish & theme.css Modern Web Guidance scroll/motion guards are present', () => {
    const navHtml = renderToStaticMarkup(<Navbar currentView="dashboard" onNavigate={vi.fn()} />);
    expect(navHtml).toContain('max-w-22');
    expect(navHtml).toContain('min-[400px]:max-w-28');

    const css = readFileSync(resolve(process.cwd(), 'src/theme.css'), 'utf8');
    expect(css).toContain('@media (hover: hover) and (pointer: fine)');
    expect(css).toContain('@media (prefers-reduced-motion: no-preference)');
    expect(css).toContain('@supports (animation-timeline: scroll())');
    expect(css).toContain('@supports ((animation-timeline: view()) and (animation-range: entry))');
    expect(css).toContain('.lesson-scroll-progress');
    expect(css).toContain('.scroll-reveal-card');
    expect(css).toContain('.flashcard-3d-inner');
  });
});
