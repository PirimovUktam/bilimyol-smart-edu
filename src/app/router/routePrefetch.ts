import { isSupabaseConfigured } from '@/core/config/supabase';
import { isWebDemoModeAllowed, setDemoRuntimeActive } from '@/core/runtime/demoRuntime';
import { loadDemoLessonShard } from 'virtual:bilimyol-lesson-shards';
import {
  ACTIVE_COURSE_STORAGE_KEY,
  registerSessionResetHandler,
} from '@/core/runtime/sessionReset';
import { useCourseStore } from '@/app/store/useCourseStore';
import { useLearnerStore } from '@/app/store/useLearnerStore';

type NavbarComponent = typeof import('@/presentation/components/Navbar')['Navbar'];
type DashboardComponent = typeof import('@/features/dashboard/DashboardView')['DashboardView'];
type RoadmapComponent = typeof import('@/features/roadmap/RoadmapView')['RoadmapView'];
type InteractiveLessonComponent = typeof import('@/features/lesson/InteractiveLessonView')['InteractiveLessonView'];

let preloadedNavbar: NavbarComponent | null = null;
let navbarLoadPromise: Promise<{ default: NavbarComponent }> | null = null;
let preloadedDashboardView: DashboardComponent | null = null;
let dashboardLoadPromise: Promise<{ default: DashboardComponent }> | null = null;
let preloadedRoadmapView: RoadmapComponent | null = null;
let roadmapLoadPromise: Promise<{ default: RoadmapComponent }> | null = null;
let preloadedInteractiveLessonView: InteractiveLessonComponent | null = null;
let interactiveLessonLoadPromise: Promise<{ default: InteractiveLessonComponent }> | null = null;

export function getPreloadedNavbar(): NavbarComponent | null {
  return preloadedNavbar;
}

export function loadNavbarModule(): Promise<{ default: NavbarComponent }> {
  navbarLoadPromise ??= import('@/presentation/components/Navbar')
    .then((m) => {
      preloadedNavbar = m.Navbar;
      return { default: m.Navbar };
    })
    .catch((err) => {
      navbarLoadPromise = null;
      throw err;
    });
  return navbarLoadPromise;
}

export function getPreloadedDashboardView(): DashboardComponent | null {
  return preloadedDashboardView;
}

export function loadDashboardViewModule(): Promise<{ default: DashboardComponent }> {
  dashboardLoadPromise ??= import('@/features/dashboard/DashboardView')
    .then((m) => {
      preloadedDashboardView = m.DashboardView;
      return { default: m.DashboardView };
    })
    .catch((err) => {
      dashboardLoadPromise = null;
      throw err;
    });
  return dashboardLoadPromise;
}

export function getPreloadedRoadmapView(): RoadmapComponent | null {
  return preloadedRoadmapView;
}

export function loadRoadmapViewModule(): Promise<{ default: RoadmapComponent }> {
  roadmapLoadPromise ??= import('@/features/roadmap/RoadmapView')
    .then((m) => {
      preloadedRoadmapView = m.RoadmapView;
      return { default: m.RoadmapView };
    })
    .catch((err) => {
      roadmapLoadPromise = null;
      throw err;
    });
  return roadmapLoadPromise;
}

export function getPreloadedInteractiveLessonView(): InteractiveLessonComponent | null {
  return preloadedInteractiveLessonView;
}

export function adoptPreloadedInteractiveLessonView(
  view: InteractiveLessonComponent,
): InteractiveLessonComponent {
  preloadedInteractiveLessonView = view;
  interactiveLessonLoadPromise ??= Promise.resolve({ default: view });
  return view;
}

export function loadInteractiveLessonViewModule(): Promise<{ default: InteractiveLessonComponent }> {
  interactiveLessonLoadPromise ??= import('@/features/lesson/InteractiveLessonView')
    .then((m) => {
      preloadedInteractiveLessonView = m.InteractiveLessonView;
      return { default: m.InteractiveLessonView };
    })
    .catch((err) => {
      interactiveLessonLoadPromise = null;
      throw err;
    });
  return interactiveLessonLoadPromise;
}

if (!import.meta.env.PROD && import.meta.env.VITEST) {
  void loadNavbarModule();
}

interface WorkspaceBootstrapEntry {
  learnerId: string;
  profilePromise: Promise<void>;
  coursesPromise: Promise<void>;
}

let activeBootstrap: WorkspaceBootstrapEntry | null = null;
let completedBootstrapLearnerId: string | null = null;

export function getCompletedWorkspaceBootstrapLearnerId(): string | null {
  return completedBootstrapLearnerId;
}

export function clearWorkspaceBootstrap(): void {
  activeBootstrap = null;
  completedBootstrapLearnerId = null;
}

registerSessionResetHandler(() => clearWorkspaceBootstrap());

export function getOrStartWorkspaceBootstrap(
  learnerId: string,
  forceNew = false,
): { profilePromise: Promise<void>; coursesPromise: Promise<void> } {
  if (!forceNew && activeBootstrap && activeBootstrap.learnerId === learnerId) {
    return {
      profilePromise: activeBootstrap.profilePromise,
      coursesPromise: activeBootstrap.coursesPromise,
    };
  }
  if (forceNew) {
    completedBootstrapLearnerId = null;
  }
  const profilePromise = useLearnerStore.getState().loadProfile();
  const coursesPromise = useCourseStore.getState().loadCourses(profilePromise);
  const entry: WorkspaceBootstrapEntry = {
    learnerId,
    profilePromise,
    coursesPromise,
  };
  activeBootstrap = entry;
  // Clear entry once settled so subsequent retries or navigations can refresh cleanly,
  // while keeping it shareable during the initial mount handshake.
  void Promise.allSettled([profilePromise, coursesPromise]).then(([profileRes, coursesRes]) => {
    if (activeBootstrap === entry) {
      activeBootstrap = null;
      if (profileRes.status === 'fulfilled' && coursesRes.status === 'fulfilled') {
        completedBootstrapLearnerId = learnerId;
      }
    }
  });
  return { profilePromise, coursesPromise };
}

function hasStoredAllowedDemoSession(): boolean {
  if (!isWebDemoModeAllowed()) return false;
  try {
    const raw = globalThis.sessionStorage?.getItem('bilimyol_demo_session');
    if (!raw) return false;
    const stored = JSON.parse(raw) as {
      isDemoMode?: unknown;
      profile?: { id?: unknown; role?: unknown };
    } | null;
    return (
      stored?.isDemoMode === true &&
      stored.profile?.id === 'guest_user_01' &&
      stored.profile?.role === 'student'
    );
  } catch {
    return false;
  }
}

function hasStoredLiveSupabaseToken(): boolean {
  if (!isSupabaseConfigured) return false;
  try {
    if (typeof localStorage === 'undefined') return false;
    for (let i = 0; i < localStorage.length; i += 1) {
      const key = localStorage.key(i);
      if (key && /^sb-.*-auth-token$/i.test(key)) {
        return true;
      }
    }
  } catch {
    return false;
  }
  return false;
}

function readPersistedActiveCourseId(): string | null {
  try {
    return globalThis.localStorage?.getItem(ACTIVE_COURSE_STORAGE_KEY) ?? null;
  } catch {
    return null;
  }
}

/**
 * Starts route-specific lazy chunk and data fetches immediately during entry
 * boot (in parallel with React mount) while strictly preserving authentication
 * boundaries and production demo isolation.
 */
export function prefetchInitialRoute(): void {
  if (typeof window === 'undefined') return;
  const pathname = window.location.pathname.toLowerCase().slice(1);
  const params = new URLSearchParams(window.location.search);
  const hash = window.location.hash.slice(1).toLowerCase();
  const view = pathname || params.get('view')?.toLowerCase() || hash || 'welcome';
  const lessonId = view === 'lesson' ? params.get('lessonId') : null;

  if (view === 'pitch') {
    void import('@/features/pitch/PitchShowcaseView').catch(() => undefined);
    return;
  }
  if (view === 'demo') {
    void import('@/features/pitch/DemoShowcaseView').catch(() => undefined);
    return;
  }
  if (view === 'login') {
    void import('@/features/auth/LoginView').catch(() => undefined);
    return;
  }
  if (view === 'register') {
    void import('@/features/auth/RegisterView').catch(() => undefined);
    return;
  }

  const hasLiveSession = hasStoredLiveSupabaseToken();
  const hasDemoSession = !hasLiveSession && hasStoredAllowedDemoSession();
  if (!hasLiveSession && !hasDemoSession) {
    return;
  }

  if (view === 'dashboard') {
    void loadDashboardViewModule().catch(() => undefined);
  } else if (view === 'roadmap') {
    void loadRoadmapViewModule().catch(() => undefined);
  } else if (view === 'lesson') {
    void loadInteractiveLessonViewModule().catch(() => undefined);
  } else {
    return;
  }

  if (hasDemoSession) {
    setDemoRuntimeActive(true);
    void import('@/data/repositories/InMemoryDemoFacade').catch(() => undefined);
    const { profilePromise, coursesPromise } = getOrStartWorkspaceBootstrap('guest_user_01');
    void profilePromise.catch(() => undefined);
    void coursesPromise.catch(() => undefined);

    if (view === 'dashboard' || view === 'roadmap') {
      const persistedCourseId = readPersistedActiveCourseId();
      if (persistedCourseId) {
        void import('@/app/store/useRoadmapStore')
          .then((m) => m.useRoadmapStore.getState().loadRoadmap(persistedCourseId))
          .catch(() => undefined);
      }
    } else if (view === 'lesson' && lessonId) {
      void loadDemoLessonShard(lessonId).catch(() => undefined);
      void import('@/app/store/useLessonStore')
        .then((m) => m.useLessonStore.getState().loadLesson(lessonId))
        .catch(() => undefined);
    }
  }

  if (view === 'dashboard' || view === 'roadmap') {
    void loadNavbarModule().catch(() => undefined);
  }
}
