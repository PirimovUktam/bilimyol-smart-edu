import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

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

vi.mock('@/core/config/supabase', () => ({
  isSupabaseConfigured: true,
  supabase: {
    auth: {
      getUser: vi.fn().mockResolvedValue({ data: { user: null }, error: null }),
      getSession: vi.fn().mockResolvedValue({ data: { session: null }, error: null }),
      onAuthStateChange: vi.fn(() => ({ data: { subscription: { unsubscribe: vi.fn() } } })),
    },
    from: vi.fn(),
    rpc: vi.fn(),
  },
}));

import { AuthProvider } from '@/core/context/AuthContext';
import { usePreferences } from '@/core/preferences/preferences';
import { setDemoRuntimeActive } from '@/core/runtime/demoRuntime';
import { useCourseStore } from '@/app/store/useCourseStore';
import { useLearnerStore } from '@/app/store/useLearnerStore';
import { useLessonStore } from '@/app/store/useLessonStore';
import { useRoadmapStore } from '@/app/store/useRoadmapStore';
import { SEED_COURSES } from '@/data/datasources/courses';
import { estimatePhysicsCertificateGrade } from '@/data/datasources/physicsCatalog';
import type { LearnerProfile } from '@/domain/entities/LearnerProfile';
import type { LearningPathNode } from '@/domain/entities/LearningPathNode';
import { YolchiAIChatView } from '@/features/ai-tutor/YolchiAIChatView';
import { DashboardView } from '@/features/dashboard/DashboardView';
import { LearningText } from '@/presentation/components/LearningText';

describe('Wave 8A audit caveat fixes', () => {
  beforeEach(() => {
    setDemoRuntimeActive(false);
    usePreferences.setState({ language: 'uz', theme: 'light' });
    useLessonStore.getState().clearSession();
    useRoadmapStore.getState().clearSession();
    useLearnerStore.getState().clearSession();
    useCourseStore.getState().clearSession();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    setDemoRuntimeActive(false);
    usePreferences.setState({ language: 'uz', theme: 'light' });
  });

  it('localizes YolchiAIChatView active topic in EN for skill_math_functions', async () => {
    await usePreferences.getState().setLanguage('en', false);
    const mathCourse = SEED_COURSES.find((c) => c.id === 'course_math_01')!;
    useCourseStore.setState({ courses: SEED_COURSES, activeCourse: mathCourse, activeCourseSkills: [] });
    useRoadmapStore.setState({
      roadmap: {
        id: 'roadmap_course_math_01',
        courseId: 'course_math_01',
        title: 'Roadmap',
        activeNodeId: 'node_math_func',
        updatedAt: 1700000000000,
        nodes: [
          {
            id: 'node_math_func',
            courseId: 'course_math_01',
            skillId: 'skill_math_functions',
            title: 'Funksiyalar',
            description: 'Funksiya tuşunçasi',
            prerequisites: [],
            requiredScore: 50,
            status: 'available',
            isReinforcement: false,
            targetLessonId: 'lesson_math_functions_01',
            estimatedMinutes: 10,
            order: 3,
          },
        ],
      },
    });

    const html = renderToStaticMarkup(
      <AuthProvider>
        <YolchiAIChatView onStartLesson={() => {}} />
      </AuthProvider>,
    );

    expect(html).toContain('>Functions<');
    expect(html).not.toContain('Funksiyalar');
  });

  it('renders **bold** and heading lines in LearningText without touching formulas or code blocks', () => {
    const sample = [
      '## Key Rule',
      'Always check **both sides** of $x ** 2 + #1$ carefully.',
      '```python',
      '# comment stays literal',
      'y = **not_bold**',
      '```',
      'Inline `**code**` and #1 stay plain.',
      '### Final **Step**',
    ].join('\n');

    const html = renderToStaticMarkup(<LearningText text={sample} />);

    expect(html).toContain('<p class="font-bold text-ink mt-3">Key Rule</p>');
    expect(html).toContain('<strong>both sides</strong>');
    expect(html).toContain('<p class="font-bold text-ink mt-3">Final <strong>Step</strong></p>');
    expect(html).toContain('# comment stays literal');
    expect(html).toContain('y = **not_bold**');
    expect(html).toContain('<code class="rounded bg-sand px-1.5 py-0.5 text-brand-dark">**code**</code>');
    expect(html).toContain('and #1 stay plain.');
    expect(html).not.toContain('<strong>not_bold</strong>');
    expect(html).not.toContain('<strong>code</strong>');
  });

  it('unifies DashboardView math mastery counts (4/78) across Hero, Today Goal, and My Courses card', () => {
    const mathCourse = SEED_COURSES.find((c) => c.id === 'course_math_01')!;
    expect(mathCourse.lessons).toHaveLength(79);

    const nodes: LearningPathNode[] = mathCourse.lessons.map((lessonId, idx) => ({
      id: idx === 0 ? 'node_math_alg' : `node_math_${idx}`,
      courseId: 'course_math_01',
      skillId: 'skill_math_algebra',
      title: `Topic ${idx + 1}`,
      description: 'Desc',
      prerequisites: [],
      requiredScore: 80,
      status: idx >= 1 && idx <= 4 ? 'completed' : 'available',
      isReinforcement: false,
      isOptional: idx === 0,
      targetLessonId: lessonId,
      estimatedMinutes: 10,
      order: idx + 1,
      mastery: {
        state: idx >= 1 && idx <= 4 ? 'mastered' : 'not_started',
        answered: idx >= 1 && idx <= 4 ? 5 : 0,
        correct: idx >= 1 && idx <= 4 ? 5 : 0,
        requiredItems: 5,
        passedCheckpoints: idx >= 1 && idx <= 4 ? 2 : 0,
        requiredCheckpoints: 2,
        reviewDue: false,
      },
    }));

    const completedIds = mathCourse.lessons.slice(1, 5);
    const learner: LearnerProfile = {
      id: 'learner_math_test',
      firstName: 'Ali',
      email: 'ali@example.com',
      role: 'student',
      xp: 120,
      streakDays: 3,
      dailyMinutes: 15,
      completedLessonIds: completedIds,
      scoresByCourse: {},
      courseLevels: { course_math_01: 'beginner' },
      placementScoreByCourse: {},
      placementCefrByCourse: {},
    };

    useCourseStore.setState({ courses: SEED_COURSES, activeCourse: mathCourse, activeCourseSkills: [] });
    useLearnerStore.setState({ profile: learner });
    useRoadmapStore.setState({
      roadmap: {
        id: 'roadmap_course_math_01',
        courseId: 'course_math_01',
        title: 'Roadmap',
        activeNodeId: 'node_math_5',
        updatedAt: 1700000000000,
        nodes,
      },
    });

    const html = renderToStaticMarkup(
      <AuthProvider>
        <DashboardView
          onOpenGame={() => {}}
          onContinueLesson={() => {}}
          onOpenRoadmap={() => {}}
          onOpenCourses={() => {}}
          onOpenOnboarding={() => {}}
          onStartPlacement={() => {}}
          onOpenAITutor={() => {}}
          onOpenProgress={() => {}}
          onOpenProfile={() => {}}
        />
      </AuthProvider>,
    );

    expect(html).toContain('4/78');
    expect(html).not.toContain('4/79');
  });

  it('uses consistent şkala orthography in physics certificate grades', () => {
    for (const score of [95, 85, 76, 68, 58, 48]) {
      const estimate = estimatePhysicsCertificateGrade(score);
      expect(estimate.labelUz).toContain('şkala');
      expect(estimate.labelUz).not.toContain('shkala');
    }
  });
});
