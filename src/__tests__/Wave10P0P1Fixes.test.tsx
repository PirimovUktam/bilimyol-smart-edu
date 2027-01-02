import { readFileSync } from 'node:fs';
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
import { MATH_REQUIRED_MASTERY_TOPIC_COUNT } from '@/data/datasources/mathCatalog';
import type { LearnerProfile } from '@/domain/entities/LearnerProfile';
import { BilimYolLogo } from '@/presentation/components/BilimYolLogo';
import { Navbar } from '@/presentation/components/Navbar';

describe('Wave 10 P0 and P1 fixes', () => {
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
  });

  it('reloads the lesson after cross-subject switching without flashing lesson.missing', () => {
    const src = readFileSync('src/features/lesson/InteractiveLessonView.tsx', 'utf8');
    expect(src).toContain('if (isLoading || switchingCourse)');
    expect(src).toMatch(
      /await selectCourseById\(targetCourse\.id\);\s*if \(useCourseStore\.getState\(\)\.activeCourse\?\.id === targetCourse\.id\) \{\s*await loadLesson\(lessonId\);\s*\}/,
    );
  });

  it('uses enrichedCourses total (78 for Math) in DashboardView Ctrl+K search results', () => {
    expect(MATH_REQUIRED_MASTERY_TOPIC_COUNT).toBe(78);
    const src = readFileSync('src/features/dashboard/DashboardView.tsx', 'utf8');
    expect(src).toMatch(
      /const courseTotal\s*=\s*enrichedCourses\.find\(\(item\)\s*=>\s*item\.course\.id\s*===\s*c\.id\)\?\.total\s*\?\?\s*c\.lessons\.length;/,
    );
    expect(src).toContain("subtitle: t('dynamic.courseSummary', { count: courseTotal }),");
  });

  it('hides Smart Edu badge in narrow mobile header while preserving it in desktop sidebar', () => {
    const mathCourse = SEED_COURSES.find((c) => c.id === 'course_math_01')!;
    const learner: LearnerProfile = {
      id: 'learner_360',
      firstName: 'Azizbek',
      email: 'azizbek@example.test',
      role: 'student',
      xp: 120,
      streakDays: 3,
      dailyMinutes: 15,
      completedLessonIds: [],
      scoresByCourse: {},
      courseLevels: { course_math_01: 'beginner' },
      placementScoreByCourse: {},
      placementCefrByCourse: {},
    };
    useCourseStore.setState({ courses: SEED_COURSES, activeCourse: mathCourse, activeCourseSkills: [] });
    useLearnerStore.setState({ profile: learner });

    const withoutBadge = renderToStaticMarkup(
      <BilimYolLogo size="sm" showSubtitle={false} showBadge={false} />,
    );
    expect(withoutBadge).not.toContain('Smart Edu');

    const withBadge = renderToStaticMarkup(
      <BilimYolLogo size="sm" showSubtitle={false} />,
    );
    expect(withBadge).toContain('Smart Edu');

    const navHtml = renderToStaticMarkup(
      <AuthProvider>
        <Navbar currentView="dashboard" onNavigate={() => {}} />
      </AuthProvider>,
    );
    const mobileHeaderMatch = navHtml.match(/<header class="workspace-mobile-header">[\s\S]*?<\/header>/);
    const sidebarMatch = navHtml.match(/<aside class="workspace-sidebar">[\s\S]*?<\/aside>/);
    expect(mobileHeaderMatch).not.toBeNull();
    expect(sidebarMatch).not.toBeNull();
    expect(mobileHeaderMatch![0]).not.toContain('Smart Edu');
    expect(sidebarMatch![0]).toContain('Smart Edu');
  });
});
