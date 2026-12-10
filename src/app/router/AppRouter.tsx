import { useTranslation } from '@/core/locales/useTranslation';
import { useState, useEffect, useCallback, useRef, useSyncExternalStore, Suspense, lazy } from 'react';
import { WelcomeView } from '@/features/auth/WelcomeView';
import {
  getPreloadedProductTourView,
  hasCompletedProductTour,
  isRootWelcomeEntry,
  markProductTourCompleted,
} from '@/core/preferences/productTour';
import { useCourseStore } from '@/app/store/useCourseStore';
import { useLearnerStore } from '@/app/store/useLearnerStore';
import { resolveNextLearningLesson } from '@/app/router/lessonResolution';
import {
  isNotificationLessonInCourse,
  keepPendingNotification,
  readPendingNotification,
} from '@/app/router/notificationDestination';
import { readRouteFromParts, type AppView } from './routeParsing';
import {
  adoptPreloadedInteractiveLessonView,
  getCompletedWorkspaceBootstrapLearnerId,
  getOrStartWorkspaceBootstrap,
  getPreloadedDashboardView,
  getPreloadedInteractiveLessonView,
  getPreloadedNavbar,
  getPreloadedRoadmapView,
  loadDashboardViewModule,
  loadInteractiveLessonViewModule,
  loadNavbarModule,
  loadRoadmapViewModule,
} from '@/app/router/routePrefetch';
import { useAuth, type AuthCallbackResult } from '@/core/context/useAuth';
import { isWebDemoModeAllowed } from '@/core/runtime/demoRuntime';
import { isProtectedAuthReady } from '@/core/utils/authGuards';
import { hasStartedCourse } from '@/domain/personalization/learningStart';
import { activeLearningTracker } from '@/core/services/ActiveLearningTracker';
import {
  getActiveTrackedLessonSnapshot,
  getCachedRoadmapSnapshot,
  registerSessionResetHandler,
  subscribeActiveTrackedLesson,
} from '@/core/runtime/sessionReset';
import { Button } from '@/presentation/components/Button';
import { PreferencesBar } from '@/presentation/components/PreferencesBar';
import { withMotionPreferences } from '@/presentation/components/withMotionPreferences';

import { SectionState } from '@/presentation/components/SectionState';
import { RouteErrorBoundary } from '@/presentation/components/RouteErrorBoundary';
import type { ComponentProps, ComponentType } from 'react';

function lazyAnimated<Props extends object>(load: () => Promise<ComponentType<Props>>) {
  return lazy(async () => {
    const View = await load();
    return { default: await withMotionPreferences(View) };
  });
}

const LazyProductTourView = lazy(() =>
  import('@/features/tour/ProductTourView').then((m) => ({ default: m.ProductTourView }))
);

// Navigation & auth forms are only needed when entering auth or logged-in workspace.
const LazyNavbar = lazy(loadNavbarModule);
const LazyLoginView = lazy(() =>
  import('@/features/auth/LoginView').then((m) => ({ default: m.LoginView }))
);
const LazyRegisterView = lazy(() =>
  import('@/features/auth/RegisterView').then((m) => ({ default: m.RegisterView }))
);
const LazyForgotPasswordView = lazy(() =>
  import('@/features/auth/ForgotPasswordView').then((m) => ({ default: m.ForgotPasswordView }))
);
const LazyResetPasswordView = lazy(() =>
  import('@/features/auth/ResetPasswordView').then((m) => ({ default: m.ResetPasswordView }))
);
const LazyAuthCallbackView = lazy(() =>
  import('@/features/auth/AuthCallbackView').then((m) => ({ default: m.AuthCallbackView }))
);

// Route-level code-splitting for heavy, rarely-opened surfaces. The marketing
// slides (~2.7k lines) and the admin panel only load when actually visited.
const LazyPitchShowcaseView = lazy(() =>
  import('@/features/pitch/PitchShowcaseView').then((m) => ({ default: m.PitchShowcaseView }))
);
const LazyDemoShowcaseView = lazyAnimated(() =>
  import('@/features/pitch/DemoShowcaseView').then((m) => m.DemoShowcaseView)
);
const LazyAdminDashboardView = lazy(() =>
  import('@/features/admin/AdminDashboardView').then((m) => ({ default: m.AdminDashboardView }))
);

// Learner surfaces are split per-route so the initial bundle stays small. The
// auth screens stay eager (they are the first paint for most visitors).
const LazyCourseSelectionView = lazy(() =>
  import('@/features/course-selection/CourseSelectionView').then((m) => ({ default: m.CourseSelectionView }))
);
const LazyOnboardingView = lazy(() =>
  import('@/features/onboarding/OnboardingView').then((m) => ({ default: m.OnboardingView }))
);
const LazyPlacementTestView = lazy(() =>
  import('@/features/placement/PlacementTestView').then((m) => ({ default: m.PlacementTestView }))
);
const LazyKnowledgeMapView = lazy(() =>
  import('@/features/knowledge-map/KnowledgeMapView').then((m) => ({ default: m.KnowledgeMapView }))
);
const LazyRoadmapView = lazy(loadRoadmapViewModule);
const LazyInteractiveLessonView = lazyAnimated(() =>
  import('@/features/lesson/InteractiveLessonView').then((m) =>
    adoptPreloadedInteractiveLessonView(m.InteractiveLessonView),
  )
);
const LazyDashboardView = lazy(loadDashboardViewModule);
const LazyYolchiAIChatView = lazyAnimated(() =>
  import('@/features/ai-tutor/YolchiAIChatView').then((m) => m.YolchiAIChatView)
);
const LazyProgressView = lazy(() =>
  import('@/features/progress/ProgressView').then((m) => ({ default: m.ProgressView }))
);
const LazyProfileView = lazy(() =>
  import('@/features/profile/ProfileView').then((m) => ({ default: m.ProfileView }))
);


const NavbarSkeleton = () => (
  <>
    <aside aria-hidden="true" className="workspace-sidebar" />
    <header aria-hidden="true" className="workspace-mobile-header">
      <div className="min-h-11 w-full" />
    </header>
    <div aria-hidden="true" className="workspace-mobile-nav min-h-15" />
  </>
);

const RouteFallback = () => {
  const { t } = useTranslation();
  return (
    <div className="learning-page min-h-[100dvh]">
      <SectionState kind="loading" title={t('shell.pageLoading')} />
    </div>
  );
};

type ProductTourRouteProps = ComponentProps<typeof LazyProductTourView>;
const StableProductTourRoute = (props: ProductTourRouteProps) => {
  const [TourComponent] = useState<ComponentType<ProductTourRouteProps>>(
    () => getPreloadedProductTourView() ?? LazyProductTourView,
  );
  return <TourComponent {...props} />;
};

type RoadmapRouteProps = ComponentProps<typeof LazyRoadmapView>;
const StableRoadmapRoute = (props: RoadmapRouteProps) => {
  const [RoadmapComponent] = useState<ComponentType<RoadmapRouteProps>>(
    () => getPreloadedRoadmapView() ?? LazyRoadmapView,
  );
  return <RoadmapComponent {...props} />;
};

type InteractiveLessonRouteProps = ComponentProps<typeof LazyInteractiveLessonView>;
const StableInteractiveLessonRoute = (props: InteractiveLessonRouteProps) => {
  const [LessonComponent] = useState<ComponentType<InteractiveLessonRouteProps>>(
    () => getPreloadedInteractiveLessonView() ?? LazyInteractiveLessonView,
  );
  return <LessonComponent {...props} />;
};

type DashboardRouteProps = ComponentProps<typeof LazyDashboardView>;
const StableDashboardRoute = (props: DashboardRouteProps) => {
  const [DashboardComponent] = useState<ComponentType<DashboardRouteProps>>(
    () => getPreloadedDashboardView() ?? LazyDashboardView,
  );
  return <DashboardComponent {...props} />;
};

type NavbarRouteProps = ComponentProps<typeof LazyNavbar>;
const StableNavbarSlot = (props: NavbarRouteProps) => {
  const [PreloadedNavbar] = useState<ComponentType<NavbarRouteProps> | null>(() =>
    getPreloadedNavbar(),
  );
  if (PreloadedNavbar) {
    return <PreloadedNavbar {...props} />;
  }
  return (
    <Suspense fallback={<NavbarSkeleton />}>
      <LazyNavbar {...props} />
    </Suspense>
  );
};


const readRoute = (): { view: AppView; lessonId: string | null; planOrigin: 'roadmap' | 'profile' | null } => {
  const base = readRouteFromParts(window.location.pathname, window.location.search, window.location.hash);
  const from = new URLSearchParams(window.location.search).get('from');
  return {
    ...base,
    planOrigin: base.view === 'onboarding' && (from === 'roadmap' || from === 'profile') ? from : null,
  };
};

const standaloneViews = new Set<AppView>(['welcome', 'tour', 'login', 'register', 'forgot-password', 'reset-password', 'callback', 'pitch', 'demo']);
const learningViews = new Set<AppView>(['lesson', 'placement', 'roadmap', 'knowledge-map', 'ai-tutor']);
const RETURN_TO_STORAGE_KEY = 'bilimyol_return_to';
const BLOCKED_RETURN_TO_VIEWS = new Set<AppView>([
  'welcome',
  'tour',
  'login',
  'register',
  'forgot-password',
  'reset-password',
  'callback',
  'pitch',
  'demo',
]);

function parseSafeReturnTo(raw: string | null | undefined): {
  relativeUrl: string;
  view: AppView;
  lessonId: string | null;
} | null {
  if (typeof raw !== 'string') return null;
  const trimmed = raw.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.startsWith('/\\')) {
    return null;
  }
  for (let i = 0; i < trimmed.length; i += 1) {
    const code = trimmed.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) return null;
  }
  try {
    const parsed = new URL(trimmed, 'https://bilimyol.local');
    if (parsed.origin !== 'https://bilimyol.local') return null;
    const { view, lessonId } = readRouteFromParts(parsed.pathname, parsed.search, parsed.hash);
    if (BLOCKED_RETURN_TO_VIEWS.has(view) || standaloneViews.has(view)) {
      return null;
    }
    return {
      relativeUrl: parsed.pathname + parsed.search + parsed.hash,
      view,
      lessonId,
    };
  } catch {
    return null;
  }
}

function saveReturnToFromLocation(): void {
  const raw = window.location.pathname + window.location.search + window.location.hash;
  const safe = parseSafeReturnTo(raw);
  if (!safe) return;
  try {
    globalThis.sessionStorage?.setItem(RETURN_TO_STORAGE_KEY, safe.relativeUrl);
  } catch {
    /* Optional browser storage. */
  }
}

function clearReturnTo(): void {
  try {
    globalThis.sessionStorage?.removeItem(RETURN_TO_STORAGE_KEY);
  } catch {
    /* Optional browser storage. */
  }
}

function consumeReturnTo(): { relativeUrl: string; view: AppView; lessonId: string | null } | null {
  try {
    const raw = globalThis.sessionStorage?.getItem(RETURN_TO_STORAGE_KEY);
    globalThis.sessionStorage?.removeItem(RETURN_TO_STORAGE_KEY);
    return parseSafeReturnTo(raw);
  } catch {
    return null;
  }
}

registerSessionResetHandler(() => clearReturnTo());

export { type AppView };

const isViewModulePreloaded = (targetView: AppView): boolean =>
  targetView === 'dashboard'
    ? Boolean(getPreloadedDashboardView() && getPreloadedNavbar())
    : targetView === 'roadmap'
      ? Boolean(getPreloadedRoadmapView() && getPreloadedNavbar())
      : targetView === 'lesson'
        ? Boolean(getPreloadedInteractiveLessonView())
        : true;

export function AppRouter() {
  const { t, language } = useTranslation();
  const [{ view, lessonId, planOrigin }, setRoute] = useState(readRoute);
  const [notification, setNotification] = useState(() => readPendingNotification(window.location.search));
  const main = useRef<HTMLElement>(null);
  const navigate = useCallback((next: AppView, id?: string, replace = false) => {
    const nextLesson = next === 'lesson' ? id ?? null : null;
    const nextPlanOrigin = next === 'onboarding' && (id === 'roadmap' || id === 'profile') ? id : null;
    const query = new URLSearchParams({ view: next });
    if (nextLesson) query.set('lessonId', nextLesson);
    if (nextPlanOrigin) query.set('from', nextPlanOrigin);
    const url = next === 'welcome' ? '/' : standaloneViews.has(next) ? '/' + next : '/?' + query;
    if (url !== window.location.pathname + window.location.search + window.location.hash) {
      window.history[replace ? 'replaceState' : 'pushState'](null, '', url);
    }
    setRoute({ view: next, lessonId: nextLesson, planOrigin: nextPlanOrigin });
  }, []);

  useEffect(() => {
    const restore = () => setRoute(readRoute());
    window.addEventListener('popstate', restore);
    window.addEventListener('hashchange', restore);
    return () => {
      window.removeEventListener('popstate', restore);
      window.removeEventListener('hashchange', restore);
    };
  }, [navigate]);

  useEffect(() => {
    window.scrollTo(0, 0);
    if (!standaloneViews.has(view)) main.current?.focus({ preventScroll: true });
  }, [view, lessonId]);

  const activeCourse = useCourseStore((state) => state.activeCourse);
  const learnerProfile = useLearnerStore((state) => state.profile);
  const [setupRetry, setSetupRetry] = useState(0);
  const [setupError, setSetupError] = useState(false);
  const [readyLearner, setReadyLearner] = useState<string | null>(() => {
    const completedId = getCompletedWorkspaceBootstrapLearnerId();
    return completedId && isViewModulePreloaded(view) && useLearnerStore.getState().profile
      ? completedId
      : null;
  });
  const [callbackResult, setCallbackResult] = useState<AuthCallbackResult | null>(null);
  const { profile, session, isDemoMode, isPasswordRecovery, isLoading } = useAuth();
  const effectiveDemoMode = isDemoMode && isWebDemoModeAllowed();
  const hasUsableAuth = !isPasswordRecovery && isProtectedAuthReady(session, profile, effectiveDemoMode);
  const isAdmin = profile?.role === 'admin';
  const isShowcase = view === 'demo' || view === 'pitch';
  const isTourView = view === 'tour';
  const isWorkspace = !standaloneViews.has(view);
  const [tourCompleted, setTourCompleted] = useState(() => hasCompletedProductTour());
  const finishFirstVisitTour = useCallback(() => {
    markProductTourCompleted();
    setTourCompleted(true);
  }, []);
  const finishReplayTour = useCallback(() => {
    markProductTourCompleted();
    setTourCompleted(true);
    navigate(hasUsableAuth ? 'profile' : 'welcome');
  }, [hasUsableAuth, navigate]);
  const learnerId = hasUsableAuth && !isAdmin && !isPasswordRecovery ? profile?.id : undefined;
  const pushAccount = !effectiveDemoMode && learnerId === session?.user.id ? learnerId : undefined;
  const waitingForNotification = notification != null && notification.recipient === pushAccount;
  const home: AppView = isAdmin ? 'admin' : 'dashboard';
  const viewRef = useRef<AppView>(view);
  viewRef.current = view;

  useEffect(() => {
    if (!pushAccount) return;
    void import('@/core/services/webPush')
      .then((m) => m.refreshWebPush(pushAccount, language))
      .catch(() => {});
  }, [pushAccount, language]);

  useEffect(() => keepPendingNotification(notification), [notification]);

  useEffect(() => {
    if ((isWorkspace && view !== 'lesson') || view === 'login' || view === 'register') {
      void loadNavbarModule();
    }
    if (view === 'dashboard') {
      void loadDashboardViewModule();
    } else if (view === 'roadmap') {
      void loadRoadmapViewModule();
    } else if (view === 'lesson') {
      void loadInteractiveLessonViewModule();
    } else if (view === 'tour' || (view === 'welcome' && !tourCompleted && isRootWelcomeEntry(window.location))) {
      void import('@/features/tour/ProductTourView');
    }
  }, [isWorkspace, view, tourCompleted]);

  useEffect(() => {
    let disposed = false;
    setSetupError(false);
    if (!learnerId) {
      setReadyLearner(null);
      return;
    }
    const activeView = viewRef.current;
    const isActiveViewPreloaded = isViewModulePreloaded(activeView);
    if (
      setupRetry === 0 &&
      isActiveViewPreloaded &&
      getCompletedWorkspaceBootstrapLearnerId() === learnerId &&
      useLearnerStore.getState().profile
    ) {
      setReadyLearner(learnerId);
      return;
    }
    setReadyLearner(null);
    void (async () => {
      try {
        const { profilePromise, coursesPromise } = getOrStartWorkspaceBootstrap(learnerId, setupRetry > 0);
        const viewPreloadPromise =
          activeView === 'dashboard'
            ? Promise.all([loadDashboardViewModule(), loadNavbarModule()]).catch(() => undefined)
            : activeView === 'roadmap'
              ? Promise.all([loadRoadmapViewModule(), loadNavbarModule()]).catch(() => undefined)
              : activeView === 'lesson'
                ? loadInteractiveLessonViewModule().catch(() => undefined)
                : !standaloneViews.has(activeView)
                  ? loadNavbarModule().catch(() => undefined)
                  : Promise.resolve();
        await Promise.all([
          profilePromise,
          coursesPromise,
          viewPreloadPromise,
        ]);
        if (!disposed) setReadyLearner(learnerId);
      } catch {
        if (!disposed) setSetupError(true);
      }
    })();
    return () => { disposed = true; };
  }, [learnerId, setupRetry]);

  useEffect(() => {
    if (view !== 'callback' && callbackResult !== null) {
      setCallbackResult(null);
    }
  }, [view, callbackResult]);

  useEffect(() => {
    if (!notification || isLoading || !hasUsableAuth || isPasswordRecovery) return;
    if (!waitingForNotification) {
      setNotification(null);
      return;
    }
    if (readyLearner !== pushAccount) return;
    let disposed = false;

    void (async () => {
      const store = useCourseStore.getState();
      const course = store.courses.find((item) => item.id === notification.courseId);
      try {
        if (course && store.activeCourse?.id !== course.id) await store.selectCourseById(course.id);
        if (disposed) return;
        if (notification.courseId && useCourseStore.getState().activeCourse?.id !== notification.courseId) {
          navigate('course-selection', undefined, true);
        } else if (notification.kind === 'lesson' && course && isNotificationLessonInCourse(notification, course)) {
          navigate('lesson', notification.lessonId, true);
        } else {
          navigate('roadmap', undefined, true);
        }
      } catch {
        if (!disposed) navigate('course-selection', undefined, true);
      } finally {
        if (!disposed) setNotification(null);
      }
    })();
    return () => { disposed = true; };
  }, [notification, waitingForNotification, isLoading, hasUsableAuth, isPasswordRecovery, readyLearner, pushAccount, navigate]);

  useEffect(() => {
    if (view === 'callback') {
      if (callbackResult?.status !== 'authenticated' || isLoading) return;
      if (isPasswordRecovery) {
        navigate('reset-password', undefined, true);
        return;
      }
      if (!hasUsableAuth) return;
      if (isAdmin) {
        clearReturnTo();
        navigate('admin', undefined, true);
        return;
      }
      if (waitingForNotification && !setupError) return;
      if (setupError || (learnerId && readyLearner === learnerId && (effectiveDemoMode || learnerProfile?.id === learnerId))) {
        const canRestore = !setupError && Boolean(activeCourse && hasStartedCourse(activeCourse, learnerProfile));
        const returnTarget = consumeReturnTo();
        if (canRestore && returnTarget && returnTarget.view !== 'admin') {
          navigate(returnTarget.view, returnTarget.lessonId ?? undefined, true);
        } else {
          navigate(
            setupError || (activeCourse && hasStartedCourse(activeCourse, learnerProfile))
              ? 'dashboard'
              : 'course-selection',
            undefined,
            true,
          );
        }
      }
      return;
    }
    if (!isLoading && isPasswordRecovery && view !== 'reset-password') {
      navigate('reset-password', undefined, true);
      return;
    }
    if (isLoading || isShowcase || isTourView || view === 'reset-password') return;
    if (!hasUsableAuth && (isWorkspace || (notification && view === 'welcome'))) {
      if (isWorkspace) saveReturnToFromLocation();
      navigate('login', undefined, true);
    } else if (hasUsableAuth && !isWorkspace) {
      if (isAdmin) {
        clearReturnTo();
        navigate('admin', undefined, true);
      } else if (waitingForNotification && !setupError) {
        return;
      } else if (setupError || (learnerId && readyLearner === learnerId && (effectiveDemoMode || learnerProfile?.id === learnerId))) {
        const canRestore = !setupError && Boolean(activeCourse && hasStartedCourse(activeCourse, learnerProfile));
        const returnTarget = consumeReturnTo();
        if (canRestore && returnTarget && returnTarget.view !== 'admin') {
          navigate(returnTarget.view, returnTarget.lessonId ?? undefined, true);
        } else {
          navigate(setupError || (activeCourse && hasStartedCourse(activeCourse, learnerProfile)) ? 'dashboard' : 'course-selection', undefined, true);
        }
      }
    } else if (hasUsableAuth && isAdmin && view !== 'admin' && view !== 'profile') {
      navigate('admin', undefined, true);
    }
  }, [isLoading, isShowcase, isTourView, isPasswordRecovery, hasUsableAuth, isWorkspace, isAdmin, effectiveDemoMode, view, callbackResult, readyLearner, learnerId, setupError, activeCourse, learnerProfile, navigate, notification, waitingForNotification]);

  const courseId = activeCourse?.id;
  const activeTrackedLesson = useSyncExternalStore(
    subscribeActiveTrackedLesson,
    getActiveTrackedLessonSnapshot,
    getActiveTrackedLessonSnapshot,
  );
  const trackLesson = (() => {
    if (view !== 'lesson' || activeTrackedLesson?.courseId !== courseId || activeTrackedLesson?.id !== lessonId) {
      return null;
    }
    if (activeTrackedLesson.isDeterministicFallback === true || activeTrackedLesson.id.startsWith('lesson_fallback_')) {
      return null;
    }
    return lessonId;
  })();
  const tracking = Boolean(learnerId && !effectiveDemoMode && session && courseId && learningViews.has(view));
  useEffect(() => {
    if (!tracking || !courseId) return;
    activeLearningTracker.start(courseId);
    return () => activeLearningTracker.stop();
  }, [tracking, learnerId, courseId]);

  useEffect(() => {
    activeLearningTracker.setLesson(trackLesson);
  }, [tracking, courseId, trackLesson]);

  const startLesson = (id: string) => {
    void import('@/app/store/useLessonStore').then((m) => m.useLessonStore.getState().loadLesson(id));
    navigate('lesson', id);
  };
  const continueLesson = (id?: string) => {
    const target = id ?? resolveNextLearningLesson(activeCourse, learnerProfile, getCachedRoadmapSnapshot());
    if (target) startLesson(target);
    else navigate('roadmap');
  };
  const openRoadmap = () => navigate('roadmap');
  const openKnowledgeMap = () => navigate('knowledge-map');
  const login = () => navigate('login', undefined, true);

  const renderView = () => {
    if (isWorkspace && !hasUsableAuth) return <RouteFallback />;
    if (isWorkspace && learnerId && view !== 'admin' && view !== 'profile' && setupError) {
      return (
        <div className="learning-page">
          <SectionState kind="error" headingLevel="h1" title={t('shell.workspaceFailed')}
            description={t('shell.workspaceRetry')}
            onRetry={() => setSetupRetry((attempt) => attempt + 1)} />
        </div>
      );
    }
    if (isWorkspace && learnerId && view !== 'admin' && view !== 'profile' && (!learnerProfile || readyLearner !== learnerId)) return <RouteFallback />;
    if (!isWorkspace && !isShowcase && !isTourView && view !== 'reset-password' && view !== 'callback' && hasUsableAuth) return <RouteFallback />;

    switch (view) {
      case 'welcome':
        if (isLoading || isPasswordRecovery || notification) return <RouteFallback />;
        if (!tourCompleted && isRootWelcomeEntry(window.location)) {
          return (
            <StableProductTourRoute
              key="first-visit"
              mode="first-visit"
              onComplete={finishFirstVisitTour}
              onSkip={finishFirstVisitTour}
            />
          );
        }
        return <WelcomeView onRegister={() => navigate('register')} onLogin={() => navigate('login')} />;
      case 'tour': {
        if (isLoading) return <RouteFallback />;
        return (
          <StableProductTourRoute
            key="replay"
            mode="replay"
            onComplete={finishReplayTour}
            onSkip={finishReplayTour}
          />
        );
      }
      case 'pitch':
        return <LazyPitchShowcaseView onNavigateDemo={() => navigate('demo')}
          onNavigateApp={() => navigate(hasUsableAuth ? home : 'login')}
          onNavigateAiTutor={() => navigate(hasUsableAuth ? 'ai-tutor' : 'login')} />;
      case 'demo':
        return <LazyDemoShowcaseView onNavigateCourses={() => navigate(hasUsableAuth ? 'course-selection' : 'login')}
          onNavigateDashboard={() => navigate(hasUsableAuth ? home : 'login')}
          onNavigateAiTutor={() => navigate(hasUsableAuth ? 'ai-tutor' : 'login')}
          onNavigatePitch={() => navigate('pitch')} />;
      case 'login':
        return <LazyLoginView onNavigateRegister={() => navigate('register')} onNavigateForgotPassword={() => navigate('forgot-password')} />;
      case 'register':
        return <LazyRegisterView onNavigateLogin={login} />;
      case 'forgot-password':
        return <LazyForgotPasswordView onNavigateLogin={login} />;
      case 'reset-password':
        return <LazyResetPasswordView onNavigateLogin={login} />;
      case 'callback':
        return <LazyAuthCallbackView onSettled={setCallbackResult} onNavigateLogin={login} />;
      case 'profile':
        return <LazyProfileView key={profile?.id ?? 'anon'} onSignOut={login} onChooseSubject={() => navigate('course-selection')}
          onOpenLearningPlan={() => navigate('onboarding', 'profile')} onReplayTour={() => navigate('tour')} />;
      case 'course-selection':
        return <LazyCourseSelectionView onSelectCourse={(id) => {
          const chosen = useCourseStore.getState().activeCourse;
          if (chosen?.id !== id) return;
          navigate(hasStartedCourse(chosen, useLearnerStore.getState().profile) ? 'dashboard' : 'onboarding');
        }} />;
      case 'onboarding':
        return <LazyOnboardingView key={courseId} editing={Boolean(planOrigin)} onComplete={(id, level, diagnostic) => {
          const chosen = useCourseStore.getState().activeCourse;
          if (chosen?.id !== id) return;
          const first = level === 'beginner' && !planOrigin
            ? resolveNextLearningLesson(chosen, useLearnerStore.getState().profile, getCachedRoadmapSnapshot())
            : null;
          if (diagnostic) navigate('placement');
          else if (first) startLesson(first);
          else openRoadmap();
        }} onBack={() => navigate(planOrigin ?? 'course-selection')} />;
      case 'placement':
        return <LazyPlacementTestView onComplete={openRoadmap} onChooseCourse={() => navigate('course-selection')}
          onStartLearning={openRoadmap} />;
      case 'knowledge-map':
        return <LazyKnowledgeMapView onProceedToRoadmap={openRoadmap}
          onStartPlacement={() => navigate('placement')} onChooseCourse={() => navigate('course-selection')}
          onStartLesson={continueLesson} />;
      case 'roadmap':
        return <StableRoadmapRoute onStartLesson={startLesson} onOpenKnowledgeMap={openKnowledgeMap}
          onChooseCourse={() => navigate('course-selection')} onConfigure={() => navigate('onboarding')}
          onEditPlan={() => navigate('onboarding', 'roadmap')}
          onStartPlacement={() => navigate('placement')} />;
      case 'lesson':
        return lessonId ? <StableInteractiveLessonRoute key={lessonId} lessonId={lessonId}
          onFinish={openRoadmap} onBackToRoadmap={openRoadmap} onStartLesson={startLesson} />
          : <div className="learning-page"><SectionState headingLevel="h1" title={t('shell.lessonMissing')}
            description={t('shell.chooseLesson')} />
            <Button className="mt-4" onClick={openRoadmap}>{t('lesson.backPath')}</Button></div>;
      case 'dashboard':
        return <StableDashboardRoute onContinueLesson={continueLesson} onOpenRoadmap={openRoadmap}
          onOpenKnowledgeMap={openKnowledgeMap}
          onOpenCourses={() => navigate('course-selection')}
          onOpenOnboarding={() => navigate('onboarding')}
          onStartPlacement={() => navigate('placement')} onOpenAITutor={() => navigate('ai-tutor')}
          onOpenProgress={() => navigate('progress')} onOpenProfile={() => navigate('profile')} />;
      case 'ai-tutor':
        return <LazyYolchiAIChatView key={profile?.id} onStartLesson={() => continueLesson()} />;
      case 'progress':
        return <LazyProgressView onContinueLesson={() => continueLesson()}
          onOpenRoadmap={openRoadmap} onOpenKnowledgeMap={openKnowledgeMap} />;
      case 'admin':
        return isAdmin ? <LazyAdminDashboardView /> : (
          <div className="learning-page">
            <SectionState kind="error" headingLevel="h1" title={t('shell.restricted')} description={t('shell.adminOnly')} />
            <Button className="mt-4" onClick={() => navigate('dashboard')}>{t('shell.backHome')}</Button>
          </div>
        );
    }
  };

  const isWorkspaceBootstrapping =
    isWorkspace &&
    Boolean(learnerId) &&
    view !== 'admin' &&
    view !== 'profile' &&
    (!learnerProfile || readyLearner !== learnerId);
  const showNavigation = isWorkspace && hasUsableAuth && view !== 'lesson';
  const reserveWorkspaceNavigation = isWorkspace && view !== 'lesson' && (hasUsableAuth || isLoading);
  const isShowingFirstVisitTour =
    view === 'welcome' &&
    !isLoading &&
    !hasUsableAuth &&
    !isPasswordRecovery &&
    !notification &&
    !tourCompleted &&
    isRootWelcomeEntry(window.location);
  return (
    <>
      {!reserveWorkspaceNavigation && <PreferencesBar />}
      <div className={reserveWorkspaceNavigation ? 'workspace-shell bg-canvas text-ink' : 'min-h-screen bg-canvas text-ink'}
        data-learner={reserveWorkspaceNavigation && !isAdmin ? '' : undefined}
        data-view={view}>
        {showNavigation ? (
          isWorkspaceBootstrapping && !getPreloadedNavbar() ? (
            <NavbarSkeleton />
          ) : (
            <StableNavbarSlot currentView={view} onNavigate={navigate} />
          )
        ) : reserveWorkspaceNavigation ? (
          <NavbarSkeleton />
        ) : null}
        <div className={isWorkspace ? 'workspace-content' : undefined}>
          {isWorkspace && <a href="#main-content" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:rounded-xl focus:bg-paper focus:p-3">{t('shell.skip')}</a>}
          <main ref={main} id="main-content" tabIndex={-1} className={isWorkspace ? 'min-h-[100dvh] focus:outline-none' : 'focus:outline-none'}>
            <RouteErrorBoundary key={view + (lessonId ?? '')}>
              <Suspense fallback={<RouteFallback />}>{renderView()}</Suspense>
            </RouteErrorBoundary>
          </main>
          {!isShowcase && !isTourView && !isShowingFirstVisitTour && (
            <footer className="border-t border-hairline px-4 py-5 text-center text-xs text-slatefine">{t('shell.footer')}</footer>
          )}
        </div>
      </div>
    </>
  );
}
