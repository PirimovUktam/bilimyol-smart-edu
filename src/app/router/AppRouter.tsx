import { useTranslation } from '@/core/locales/useTranslation';
import { useState, useEffect, useCallback, useRef, Suspense, lazy } from 'react';
import { WelcomeView } from '@/features/auth/WelcomeView';
import {
  getPreloadedProductTourView,
  hasCompletedProductTour,
  isRootWelcomeEntry,
  markProductTourCompleted,
} from '@/core/preferences/productTour';
import { useCourseStore } from '@/app/store/useCourseStore';
import { useLearnerStore } from '@/app/store/useLearnerStore';
import { useRoadmapStore } from '@/app/store/useRoadmapStore';
import { useLessonStore } from '@/app/store/useLessonStore';
import { resolveNextLearningLesson } from '@/app/router/lessonResolution';
import { useAuth, type AuthCallbackResult } from '@/core/context/AuthContext';
import { isProtectedAuthReady } from '@/core/utils/authGuards';
import { hasStartedCourse, pendingFoundationLesson } from '@/domain/personalization/learningStart';
import { activeLearningTracker } from '@/core/services/ActiveLearningTracker';
import { registerSessionResetHandler } from '@/core/runtime/sessionReset';
import { Button } from '@/presentation/components/Button';
import { PreferencesBar } from '@/presentation/components/PreferencesBar';
import { withMotionPreferences } from '@/presentation/components/withMotionPreferences';

import { SectionState } from '@/presentation/components/SectionState';
import { RouteErrorBoundary } from '@/presentation/components/RouteErrorBoundary';
import type { ComponentType } from 'react';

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
type NavbarComponent = typeof import('@/presentation/components/Navbar')['Navbar'];
let preloadedNavbar: NavbarComponent | null = null;
let navbarLoadPromise: Promise<{ default: NavbarComponent }> | null = null;
function loadNavbarModule(): Promise<{ default: NavbarComponent }> {
  navbarLoadPromise ??= import('@/presentation/components/Navbar').then((m) => {
    preloadedNavbar = m.Navbar;
    return { default: m.Navbar };
  });
  return navbarLoadPromise;
}
if (!import.meta.env.PROD && import.meta.env.VITEST) {
  void loadNavbarModule();
}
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
const LazyRoadmapView = lazyAnimated(() =>
  import('@/features/roadmap/RoadmapView').then((m) => m.RoadmapView)
);
const LazyInteractiveLessonView = lazyAnimated(() =>
  import('@/features/lesson/InteractiveLessonView').then((m) => m.InteractiveLessonView)
);
const LazyDashboardView = lazy(() =>
  import('@/features/dashboard/DashboardView').then((m) => ({ default: m.DashboardView }))
);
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
    <div className="learning-page min-h-[75dvh]">
      <SectionState kind="loading" title={t('shell.pageLoading')} />
    </div>
  );
};

const views = [
  'pitch', 'demo', 'tour', 'course-selection', 'onboarding', 'placement', 'knowledge-map',
  'roadmap', 'lesson', 'dashboard', 'ai-tutor', 'progress', 'login', 'register',
  'forgot-password', 'reset-password', 'callback', 'profile', 'admin', 'welcome',
] as const;

type AppView = typeof views[number];

const readRouteFromParts = (pathname: string, search: string, hash: string) => {
  const path = pathname.toLowerCase().slice(1);
  const params = new URLSearchParams(search);
  const candidates = [path, params.get('view'), hash.slice(1).toLowerCase()];
  const view = candidates.find((candidate): candidate is AppView =>
    views.some((supported) => supported === candidate),
  ) ?? 'welcome';
  return { view, lessonId: view === 'lesson' ? params.get('lessonId') : null };
};

const readRoute = () =>
  readRouteFromParts(window.location.pathname, window.location.search, window.location.hash);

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

export function AppRouter() {
  const { t } = useTranslation();
  const [{ view, lessonId }, setRoute] = useState(readRoute);
  const main = useRef<HTMLElement>(null);
  const navigate = useCallback((next: AppView, id?: string, replace = false) => {
    const nextLesson = next === 'lesson' ? id ?? null : null;
    const query = new URLSearchParams({ view: next });
    if (nextLesson) query.set('lessonId', nextLesson);
    const url = next === 'welcome' ? '/' : standaloneViews.has(next) ? '/' + next : '/?' + query;
    if (url !== window.location.pathname + window.location.search + window.location.hash) {
      window.history[replace ? 'replaceState' : 'pushState'](null, '', url);
    }
    setRoute({ view: next, lessonId: nextLesson });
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
  const [readyLearner, setReadyLearner] = useState<string | null>(null);
  const [callbackResult, setCallbackResult] = useState<AuthCallbackResult | null>(null);
  const { profile, session, isDemoMode, isPasswordRecovery, isLoading } = useAuth();
  const hasUsableAuth = !isPasswordRecovery && isProtectedAuthReady(session, profile, isDemoMode);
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
  const home: AppView = isAdmin ? 'admin' : 'dashboard';

  useEffect(() => {
    if ((isWorkspace && view !== 'lesson') || view === 'login' || view === 'register') {
      void loadNavbarModule();
    }
    if (view === 'dashboard') {
      void import('@/features/dashboard/DashboardView');
    } else if (view === 'roadmap') {
      void import('@/features/roadmap/RoadmapView');
    } else if (view === 'lesson') {
      void import('@/features/lesson/InteractiveLessonView');
    } else if (view === 'tour' || (view === 'welcome' && !tourCompleted && isRootWelcomeEntry(window.location))) {
      void import('@/features/tour/ProductTourView');
    }
  }, [isWorkspace, view, tourCompleted]);

  useEffect(() => {
    let disposed = false;
    setSetupError(false);
    setReadyLearner(null);
    if (!learnerId) return;
    void (async () => {
      try {
        const profilePromise = useLearnerStore.getState().loadProfile();
        await Promise.all([
          profilePromise,
          useCourseStore.getState().loadCourses(profilePromise),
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
      if (setupError || (learnerId && readyLearner === learnerId && (isDemoMode || learnerProfile?.id === learnerId))) {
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
    if (!hasUsableAuth && isWorkspace) {
      saveReturnToFromLocation();
      navigate('login', undefined, true);
    } else if (hasUsableAuth && !isWorkspace) {
      if (isAdmin) {
        clearReturnTo();
        navigate('admin', undefined, true);
      } else if (setupError || (learnerId && readyLearner === learnerId && (isDemoMode || learnerProfile?.id === learnerId))) {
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
  }, [isLoading, isShowcase, isTourView, isPasswordRecovery, hasUsableAuth, isWorkspace, isAdmin, isDemoMode, view, callbackResult, readyLearner, learnerId, setupError, activeCourse, learnerProfile, navigate]);

  const courseId = activeCourse?.id;
  const trackLesson = useLessonStore((state) => {
    const current = state.currentLesson;
    if (view !== 'lesson' || current?.courseId !== courseId || current?.id !== lessonId) {
      return null;
    }
    if (current.isDeterministicFallback === true || current.id.startsWith('lesson_fallback_')) {
      return null;
    }
    return lessonId;
  });
  const tracking = Boolean(learnerId && !isDemoMode && session && courseId && learningViews.has(view));
  useEffect(() => {
    if (!tracking || !courseId) return;
    activeLearningTracker.start(courseId);
    return () => activeLearningTracker.stop();
  }, [tracking, learnerId, courseId]);

  useEffect(() => {
    activeLearningTracker.setLesson(trackLesson);
  }, [tracking, courseId, trackLesson]);

  const startLesson = (id: string) => {
    void useLessonStore.getState().loadLesson(id);
    navigate('lesson', id);
  };
  const continueLesson = (id?: string) => {
    const target = id ?? resolveNextLearningLesson(activeCourse, learnerProfile, useRoadmapStore.getState().roadmap);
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
        if (isLoading || isPasswordRecovery) return <RouteFallback />;
        if (!tourCompleted && isRootWelcomeEntry(window.location)) {
          const PreloadedTour = getPreloadedProductTourView();
          const TourComponent = PreloadedTour ?? LazyProductTourView;
          return (
            <TourComponent
              mode="first-visit"
              onComplete={finishFirstVisitTour}
              onSkip={finishFirstVisitTour}
            />
          );
        }
        return <WelcomeView onRegister={() => navigate('register')} onLogin={() => navigate('login')} />;
      case 'tour': {
        if (isLoading) return <RouteFallback />;
        const PreloadedTour = getPreloadedProductTourView();
        const TourComponent = PreloadedTour ?? LazyProductTourView;
        return (
          <TourComponent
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
          onOpenLearningPlan={() => navigate('onboarding')} onReplayTour={() => navigate('tour')} />;
      case 'course-selection':
        return <LazyCourseSelectionView onSelectCourse={(id) => {
          const chosen = useCourseStore.getState().activeCourse;
          if (chosen?.id !== id) return;
          navigate(hasStartedCourse(chosen, useLearnerStore.getState().profile) ? 'dashboard' : 'onboarding');
        }} />;
      case 'onboarding':
        return <LazyOnboardingView key={courseId} onComplete={(id, level, diagnostic) => {
          const chosen = useCourseStore.getState().activeCourse;
          if (chosen?.id !== id) return;
          const foundation = pendingFoundationLesson(chosen, useLearnerStore.getState().profile);
          if (diagnostic && level !== 'beginner') navigate('placement');
          else if (foundation) startLesson(foundation);
          else openRoadmap();
        }} onBack={() => navigate('course-selection')} />;
      case 'placement':
        return <LazyPlacementTestView onComplete={openRoadmap} onChooseCourse={() => navigate('course-selection')}
          onStartLearning={openRoadmap} />;
      case 'knowledge-map':
        return <LazyKnowledgeMapView onProceedToRoadmap={openRoadmap}
          onStartPlacement={() => navigate('placement')} onChooseCourse={() => navigate('course-selection')}
          onStartLesson={continueLesson} />;
      case 'roadmap':
        return <LazyRoadmapView onStartLesson={startLesson} onOpenKnowledgeMap={openKnowledgeMap}
          onChooseCourse={() => navigate('course-selection')} onConfigure={() => navigate('onboarding')}
          onStartPlacement={() => navigate('placement')} />;
      case 'lesson':
        return lessonId ? <LazyInteractiveLessonView key={lessonId} lessonId={lessonId}
          onFinish={openRoadmap} onBackToRoadmap={openRoadmap} />
          : <div className="learning-page"><SectionState headingLevel="h1" title={t('shell.lessonMissing')}
            description={t('shell.chooseLesson')} />
            <Button className="mt-4" onClick={openRoadmap}>{t('lesson.backPath')}</Button></div>;
      case 'dashboard':
        return <LazyDashboardView onContinueLesson={continueLesson} onOpenRoadmap={openRoadmap}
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

  const showNavigation = isWorkspace && hasUsableAuth && view !== 'lesson';
  const reserveWorkspaceNavigation = isWorkspace && view !== 'lesson' && (hasUsableAuth || isLoading);
  const isShowingFirstVisitTour =
    view === 'welcome' &&
    !isLoading &&
    !hasUsableAuth &&
    !isPasswordRecovery &&
    !tourCompleted &&
    isRootWelcomeEntry(window.location);
  const ResolvedNavbar = preloadedNavbar;
  return (
    <>
      {!reserveWorkspaceNavigation && <PreferencesBar />}
      <div className={reserveWorkspaceNavigation ? 'workspace-shell bg-canvas text-ink' : 'min-h-screen bg-canvas text-ink'}
        data-learner={reserveWorkspaceNavigation && !isAdmin ? '' : undefined}
        data-view={view}>
        {showNavigation ? (
          ResolvedNavbar ? (
            <ResolvedNavbar currentView={view} onNavigate={navigate} />
          ) : (
            <Suspense fallback={<NavbarSkeleton />}>
              <LazyNavbar currentView={view} onNavigate={navigate} />
            </Suspense>
          )
        ) : reserveWorkspaceNavigation ? (
          <NavbarSkeleton />
        ) : null}
        <div className={isWorkspace ? 'workspace-content' : undefined}>
          {isWorkspace && <a href="#main-content" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:rounded-xl focus:bg-paper focus:p-3">{t('shell.skip')}</a>}
          <main ref={main} id="main-content" tabIndex={-1} className="focus:outline-none">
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
