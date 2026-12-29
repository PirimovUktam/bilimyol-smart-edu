import { useTranslation } from '@/core/locales/useTranslation';
import { useState, useEffect, useCallback, useRef, Suspense, lazy } from 'react';
import { WelcomeView } from '@/features/auth/WelcomeView';
import { ProductTourView } from '@/features/tour/ProductTourView';
import {
  hasAuthCallbackParams,
  hasCompletedProductTour,
  isRootWelcomeEntry,
  markProductTourCompleted,
} from '@/core/preferences/productTour';
import { useCourseStore } from '@/app/store/useCourseStore';
import { useLearnerStore } from '@/app/store/useLearnerStore';
import { useRoadmapStore } from '@/app/store/useRoadmapStore';
import { useLessonStore } from '@/app/store/useLessonStore';
import { resolveNextLearningLesson } from '@/app/router/lessonResolution';
import { isNotificationLessonInCourse, keepPendingNotification, readPendingNotification } from '@/app/router/notificationDestination';
import { isStaffRole, useAuth } from '@/core/context/AuthContext';
import { isAdminLessonUnlockRole } from '@/domain/entities/LearnerProfile';
import { isProtectedAuthReady } from '@/core/utils/authGuards';
import { canStartDemoLesson, markDemoLessonStarted } from '@/core/runtime/demoLessonAccess';
import { hasStartedCourse } from '@/domain/personalization/learningStart';
import { activeLearningTracker } from '@/core/services/ActiveLearningTracker';
import { refreshWebPush } from '@/core/services/webPush';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@/presentation/components/Button';
import { CREATOR_TELEGRAM_URL } from '@/presentation/components/CreatorCredit';

import { SectionState } from '@/presentation/components/SectionState';
import { RouteErrorBoundary } from '@/presentation/components/RouteErrorBoundary';
import type { ComponentType } from 'react';

function lazyAnimated<Props extends object>(load: () => Promise<ComponentType<Props>>) {
  return lazy(async () => {
    const [View, { withMotionPreferences }] = await Promise.all([
      load(), import('@/presentation/components/withMotionPreferences'),
    ]);
    return { default: withMotionPreferences(View) };
  });
}

// Navigation & auth forms are only needed when entering auth or logged-in workspace.
const LazyNavbar = lazy(() =>
  import('@/presentation/components/Navbar').then((m) => ({ default: m.Navbar }))
);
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
const LazyPitchShowcaseView = lazyAnimated(() =>
  import('@/features/pitch/PitchShowcaseView').then((m) => m.PitchShowcaseView)
);
const LazyDemoShowcaseView = lazyAnimated(() =>
  import('@/features/pitch/DemoShowcaseView').then((m) => m.DemoShowcaseView)
);
const LazyCosmicRunnerView = lazy(() =>
  import('@/features/game/CosmicRunnerView').then((m) => ({ default: m.CosmicRunnerView }))
);
const LazyAdminDashboardView = lazy(() =>
  import('@/features/admin-platform/AdminPlatformView').then((m) => ({ default: m.AdminPlatformView }))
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
const LazyHelpView = lazy(() =>
  import('@/features/help/HelpView').then((m) => ({ default: m.HelpView }))
);
const LazyLegalPageView = lazy(() =>
  import('@/features/legal/LegalPageView').then((m) => ({ default: m.LegalPageView }))
);


const RouteFallback = () => {
  const { t } = useTranslation();
  return (
  <div className="learning-page"><SectionState kind="loading" title={t('shell.pageLoading')} /></div>
);
};

const views = [
  'pitch', 'demo', 'game', 'tour', 'course-selection', 'onboarding', 'placement', 'knowledge-map',
  'roadmap', 'lesson', 'dashboard', 'ai-tutor', 'progress', 'login', 'register',
  'forgot-password', 'reset-password', 'auth-callback', 'profile', 'admin', 'welcome', 'help',
  'privacy', 'terms',
] as const;

type AppView = typeof views[number];

const readRoute = (): {
  view: AppView;
  lessonId: string | null;
  helpTicketId: string | null;
  planOrigin: 'roadmap' | 'profile' | null;
} => {
  const { pathname, search, hash } = window.location;
  const path = pathname.toLowerCase().replace(/^\/+|\/+$/g, '');
  const normalizedPath = path === 'auth/callback' ? 'auth-callback' : path;
  const params = new URLSearchParams(search);
  const candidates = [normalizedPath, params.get('view'), hash.slice(1).toLowerCase()];
  let view = candidates.find((candidate): candidate is AppView =>
    views.some((supported) => supported === candidate),
  ) ?? 'welcome';

  // If Supabase OAuth or email link falls back to the site root, route to the matching auth handler.
  if (view === 'welcome' && hasAuthCallbackParams(window.location)) {
    const hashParams = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash);
    const type = (params.get('type') ?? hashParams.get('type') ?? '').toLowerCase();
    view = type === 'recovery' ? 'reset-password' : 'auth-callback';
  }

  const from = params.get('from');
  return {
    view,
    lessonId: view === 'lesson' ? params.get('lessonId') : null,
    helpTicketId: view === 'help' ? params.get('ticket') : null,
    planOrigin: view === 'onboarding' && (from === 'roadmap' || from === 'profile') ? from : null,
  };
};

const standaloneViews = new Set<AppView>(['welcome', 'tour', 'login', 'register', 'forgot-password', 'reset-password', 'auth-callback', 'pitch', 'demo', 'game', 'help', 'privacy', 'terms']);
const learningViews = new Set<AppView>(['lesson', 'placement', 'roadmap', 'knowledge-map', 'ai-tutor']);

export { type AppView };

export function AppRouter() {
  const { t, language } = useTranslation();
  const [{ view, lessonId, helpTicketId, planOrigin }, setRoute] = useState(readRoute);
  const [notification, setNotification] = useState(() => readPendingNotification(window.location.search));
  const main = useRef<HTMLElement>(null);
  const navigate = useCallback((next: AppView, id?: string, replace = false) => {
    const nextLesson = next === 'lesson' ? id ?? null : null;
    const nextHelpTicket = next === 'help' ? id ?? null : null;
    const planOrigin = next === 'onboarding' && (id === 'roadmap' || id === 'profile') ? id : null;
    const query = new URLSearchParams({ view: next });
    if (nextLesson) query.set('lessonId', nextLesson);
    if (planOrigin) query.set('from', planOrigin);
    let url: string;
    if (next === 'welcome') {
      url = '/';
    } else if (next === 'auth-callback') {
      url = '/auth/callback';
    } else if (next === 'help' && nextHelpTicket) {
      url = `/help?ticket=${encodeURIComponent(nextHelpTicket)}`;
    } else if (standaloneViews.has(next)) {
      url = '/' + next;
    } else {
      url = '/?' + query;
    }
    if (url !== window.location.pathname + window.location.search + window.location.hash) {
      window.history[replace ? 'replaceState' : 'pushState'](null, '', url);
    }
    setRoute({ view: next, lessonId: nextLesson, helpTicketId: nextHelpTicket, planOrigin });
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
  const { profile, session, isDemoMode, isPasswordRecovery, isLoading, signOut } = useAuth();
  const hasUsableAuth = isProtectedAuthReady(session, profile, isDemoMode);
  const isAdmin = isStaffRole(profile?.role);
  const isAdminQaUnlocked = isAdminLessonUnlockRole(profile?.role, profile?.accountStatus);
  const isTeacher = profile?.role === 'teacher';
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
  const openLoginFromTour = useCallback(() => {
    markProductTourCompleted();
    setTourCompleted(true);
    navigate('login');
  }, [navigate]);
  const learnerId = hasUsableAuth && (!isAdmin || isAdminQaUnlocked) && !isPasswordRecovery ? profile?.id : undefined;
  const pushAccount = !isDemoMode && learnerId === session?.user.id ? learnerId : undefined;
  const waitingForNotification = notification != null && notification.recipient === pushAccount;
  const home: AppView = isAdmin ? 'admin' : 'dashboard';

  useEffect(() => {
    if (pushAccount) void refreshWebPush(pushAccount, language).catch(() => {});
  }, [pushAccount, language]);

  useEffect(() => keepPendingNotification(notification), [notification]);

  useEffect(() => {
    let disposed = false;
    setSetupError(false);
    setReadyLearner(null);
    if (!learnerId) return;
    // Prefetch workspace shell & likely landing view while profile + courses load in parallel.
    void import('@/presentation/components/Navbar').catch(() => {});
    void import('@/features/dashboard/DashboardView').catch(() => {});
    void import('@/features/course-selection/CourseSelectionView').catch(() => {});
    void (async () => {
      try {
        const profilePromise = useLearnerStore.getState().loadProfile();
        const coursesPromise = useCourseStore.getState().loadCourses(profilePromise);
        await Promise.all([profilePromise, coursesPromise]);
        if (!disposed) setReadyLearner(learnerId);
      } catch {
        if (!disposed) setSetupError(true);
      }
    })();
    return () => { disposed = true; };
  }, [learnerId, setupRetry]);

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
      const course = store.courses.find(item => item.id === notification.courseId);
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
    if (isLoading || isShowcase || isTourView || view === 'game' || view === 'reset-password' || view === 'help' || view === 'privacy' || view === 'terms') return;
    if (isPasswordRecovery) navigate('reset-password', undefined, true);
    else if (!hasUsableAuth && (isWorkspace || (notification && view === 'welcome'))) navigate('login', undefined, true);
    else if (hasUsableAuth && !isWorkspace) {
      if (isAdmin) navigate('admin', undefined, true);
      else if (waitingForNotification && !setupError) return;
      else if (setupError || (learnerId && readyLearner === learnerId && (isDemoMode || learnerProfile?.id === learnerId))) {
        navigate(setupError || (activeCourse && hasStartedCourse(activeCourse, learnerProfile)) ? 'dashboard' : 'course-selection', undefined, true);
      }
    } else if (hasUsableAuth && isAdmin && !isAdminQaUnlocked && view !== 'admin' && view !== 'profile') {
      navigate('admin', undefined, true);
    }
  }, [isLoading, isShowcase, isTourView, isPasswordRecovery, hasUsableAuth, isWorkspace, isAdmin, isAdminQaUnlocked, isDemoMode, view, readyLearner, learnerId, setupError, activeCourse, learnerProfile, navigate, notification, waitingForNotification]);

  const courseId = activeCourse?.id;
  const trackLesson = useLessonStore((state) => {
    const current = state.currentLesson;
    return view === 'lesson' && current?.courseId === courseId && current?.id === lessonId ? lessonId : null;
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
    if (!isDemoMode || canStartDemoLesson(id, courseId)) void useLessonStore.getState().loadLesson(id);
    navigate('lesson', id);
  };
  useEffect(() => {
    if (isDemoMode && trackLesson) markDemoLessonStarted(trackLesson, courseId);
  }, [isDemoMode, trackLesson, courseId]);

  const demoLessonBlocked = Boolean(
    isDemoMode && view === 'lesson' && lessonId &&
    !canStartDemoLesson(lessonId, courseId),
  );
  const openAuthFromDemoGate = (destination: 'login' | 'register') => {
    void signOut().finally(() => {
      navigate(destination, undefined, true);
    });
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
    if (demoLessonBlocked) {
      return (
        <section className="learning-page mx-auto max-w-xl py-12" aria-labelledby="demo-lesson-gate-title">
          <div className="rounded-3xl border border-hairline bg-paper p-6 text-center shadow-card sm:p-8">
            <h1 id="demo-lesson-gate-title" className="heading text-2xl font-extrabold">
              {t('auth.demoLessonGateTitle')}
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-slatefine">
              {t('auth.demoLessonGateDescription')}
            </p>
            <div className="mt-6 grid gap-3 sm:grid-cols-2">
              <Button onClick={() => openAuthFromDemoGate('register')}>
                {t('auth.demoLessonGateRegister')}
              </Button>
              <Button variant="outline" onClick={() => openAuthFromDemoGate('login')}>
                {t('auth.demoLessonGateLogin')}
              </Button>
            </div>
            <div className="mt-4 flex justify-center">
              <Button
                variant="ghost"
                size="sm"
                data-testid="demo-gate-back-btn"
                leftIcon={<ArrowLeft aria-hidden="true" className="size-4" />}
                onClick={() => (activeCourse ? openRoadmap() : navigate('course-selection'))}
                className="min-h-11"
              >
                {t('auth.demoLessonGateBack')}
              </Button>
            </div>
          </div>
        </section>
      );
    }
    if (isWorkspace && !hasUsableAuth) return <RouteFallback />;
    if (isWorkspace && learnerId && view !== 'admin' && view !== 'profile' && setupError) {
      return (
        <div className="learning-page">
          <SectionState kind="error" title={t('shell.workspaceFailed')}
            description={t('shell.workspaceRetry')}
            onRetry={() => setSetupRetry((attempt) => attempt + 1)} />
        </div>
      );
    }
    if (isWorkspace && learnerId && view !== 'admin' && view !== 'profile' && (!learnerProfile || readyLearner !== learnerId)) return <RouteFallback />;
    if (!isWorkspace && !isShowcase && !isTourView && view !== 'game' && view !== 'reset-password' && view !== 'help' && view !== 'privacy' && view !== 'terms' && hasUsableAuth) return <RouteFallback />;

    switch (view) {
      case 'welcome':
        if (isLoading || isPasswordRecovery || notification) return <RouteFallback />;
        if (!tourCompleted && isRootWelcomeEntry(window.location)) {
          return (
            <ProductTourView
              mode="first-visit"
              onComplete={finishFirstVisitTour}
              onSkip={finishFirstVisitTour}
              onOpenGame={() => navigate('game')}
              onLogin={openLoginFromTour}
            />
          );
        }
        return <WelcomeView onRegister={() => navigate('register')} onLogin={() => navigate('login')} onGame={() => navigate('game')} />;
      case 'tour':
        if (isLoading) return <RouteFallback />;
        return (
          <ProductTourView
            mode="replay"
            onComplete={finishReplayTour}
            onSkip={finishReplayTour}
            onOpenGame={() => navigate('game')}
            onLogin={!hasUsableAuth ? openLoginFromTour : undefined}
          />
        );
      case 'pitch':
        return <LazyPitchShowcaseView onNavigateDemo={() => navigate('demo')}
          onNavigateApp={() => navigate(hasUsableAuth ? home : 'login')}
          onNavigateAiTutor={() => navigate(hasUsableAuth ? 'ai-tutor' : 'login')} />;
      case 'demo':
        return <LazyDemoShowcaseView onNavigateCourses={() => navigate(hasUsableAuth ? 'course-selection' : 'login')}
          onNavigateDashboard={() => navigate(hasUsableAuth ? home : 'login')}
          onNavigateAiTutor={() => navigate(hasUsableAuth ? 'ai-tutor' : 'login')}
          onNavigatePitch={() => navigate('pitch')} />;
      case 'game':
        return <LazyCosmicRunnerView onBack={() => navigate(hasUsableAuth ? home : 'welcome')} />;
      case 'login':
        return <LazyLoginView onNavigateRegister={() => navigate('register')} onNavigateForgotPassword={() => navigate('forgot-password')} />;
      case 'register':
        return <LazyRegisterView onNavigateLogin={login} />;
      case 'forgot-password':
        return <LazyForgotPasswordView onNavigateLogin={login} />;
      case 'reset-password':
        return <LazyResetPasswordView onNavigateLogin={login} onNavigateForgotPassword={() => navigate('forgot-password')} />;
      case 'privacy':
        return (
          <LazyLegalPageView
            kind="privacy"
            isSignedIn={hasUsableAuth}
            onBack={() => navigate(hasUsableAuth ? home : 'welcome')}
            onNavigateLogin={() => navigate('login')}
            onNavigateHelp={() => navigate('help')}
            onNavigateOther={() => navigate('terms')}
          />
        );
      case 'terms':
        return (
          <LazyLegalPageView
            kind="terms"
            isSignedIn={hasUsableAuth}
            onBack={() => navigate(hasUsableAuth ? home : 'welcome')}
            onNavigateLogin={() => navigate('login')}
            onNavigateHelp={() => navigate('help')}
            onNavigateOther={() => navigate('privacy')}
          />
        );
      case 'auth-callback':
        return <LazyAuthCallbackView onNavigateLogin={login} />;
      case 'profile':
        return <LazyProfileView onSignOut={login} onChooseSubject={() => navigate('course-selection')}
          onOpenLearningPlan={() => navigate('onboarding', 'profile')} onReplayTour={() => navigate('tour')}
          onOpenHelp={() => navigate('help')} />;
      case 'help':
        return (
          <LazyHelpView
            initialTicketId={helpTicketId}
            onBack={() => navigate(hasUsableAuth ? home : 'welcome')}
            onOpenAiTutor={() => navigate('ai-tutor')}
            onOpenLogin={() => navigate('login')}
            onOpenRegister={() => navigate('register')}
          />
        );
      case 'course-selection':
        return <LazyCourseSelectionView onSelectCourse={(id) => {
          const chosen = useCourseStore.getState().activeCourse;
          if (chosen?.id !== id) return;
          navigate(
            isAdminQaUnlocked
              ? 'roadmap'
              : hasStartedCourse(chosen, useLearnerStore.getState().profile)
              ? 'dashboard'
              : 'onboarding',
          );
        }} />;
      case 'onboarding':
        return <LazyOnboardingView key={courseId} editing={Boolean(planOrigin)} onComplete={(id, level, diagnostic) => {
          const chosen = useCourseStore.getState().activeCourse;
          if (chosen?.id !== id) return;
          const first = level === 'beginner' && !planOrigin
            ? resolveNextLearningLesson(chosen, useLearnerStore.getState().profile, useRoadmapStore.getState().roadmap) : null;
          if (diagnostic) navigate('placement');
          else if (first) startLesson(first);
          else openRoadmap();
        }} onBack={() => navigate(planOrigin ?? 'course-selection')} />;
      case 'placement':
        return <LazyPlacementTestView onComplete={openRoadmap} onChooseCourse={() => navigate('course-selection')}
          onStartLearning={openRoadmap}
          onSignUp={() => openAuthFromDemoGate('register')}
          onSignIn={() => openAuthFromDemoGate('login')} />;
      case 'knowledge-map':
        return <LazyKnowledgeMapView onProceedToRoadmap={openRoadmap}
          onStartPlacement={() => navigate('placement')} onChooseCourse={() => navigate('course-selection')}
          onStartLesson={continueLesson} />;
      case 'roadmap':
        return <LazyRoadmapView onStartLesson={startLesson} onOpenKnowledgeMap={openKnowledgeMap}
          onChooseCourse={() => navigate('course-selection')} onConfigure={() => navigate('onboarding')}
          onEditPlan={() => navigate('onboarding', 'roadmap')}
          onStartPlacement={() => navigate('placement')} />;
      case 'lesson':
        return lessonId ? <LazyInteractiveLessonView key={lessonId} lessonId={lessonId}
          onFinish={openRoadmap} onBackToRoadmap={openRoadmap} onStartLesson={startLesson}
          onSignIn={() => openAuthFromDemoGate('login')} />
          : <div className="learning-page"><SectionState title={t('shell.lessonMissing')}
            description={t('shell.chooseLesson')} />
            <Button className="mt-4" onClick={openRoadmap}>{t('lesson.backPath')}</Button></div>;
      case 'dashboard':
        return <LazyDashboardView onOpenGame={() => navigate('game')} onContinueLesson={continueLesson} onOpenRoadmap={openRoadmap}
          onOpenKnowledgeMap={openKnowledgeMap}
          onOpenCourses={() => navigate('course-selection')}
          onOpenOnboarding={() => navigate('onboarding')}
          onStartPlacement={() => navigate('placement')} onOpenAITutor={() => navigate('ai-tutor')}
          onOpenProgress={() => navigate('progress')} onOpenProfile={() => navigate('profile')} />;
      case 'ai-tutor':
        return (
          <LazyYolchiAIChatView
            key={profile?.id}
            onStartLesson={() => continueLesson()}
            onSignIn={() => openAuthFromDemoGate('login')}
          />
        );
      case 'progress':
        return <LazyProgressView onContinueLesson={() => continueLesson()}
          onOpenRoadmap={openRoadmap} onOpenKnowledgeMap={openKnowledgeMap} />;
      case 'admin':
        return isAdmin || isTeacher ? <LazyAdminDashboardView onNavigateApp={navigate} /> : (
          <div className="learning-page">
            <SectionState kind="error" title={t('shell.restricted')} description={t('shell.adminOnly')} />
            <Button className="mt-4" onClick={() => navigate('dashboard')}>{t('shell.backHome')}</Button>
          </div>
        );
    }
  };

  const showNavigation = (isWorkspace || view === 'help') && hasUsableAuth && view !== 'lesson' && view !== 'admin';
  const isShowingFirstVisitTour =
    view === 'welcome' &&
    !isLoading &&
    !hasUsableAuth &&
    !isPasswordRecovery &&
    !notification &&
    !tourCompleted &&
    isRootWelcomeEntry(window.location);
  return (
    <div className={showNavigation ? 'workspace-shell bg-canvas text-ink' : 'min-h-screen bg-canvas text-ink'}
      data-learner={showNavigation && (!isAdmin || isAdminQaUnlocked) ? '' : undefined}
      data-view={view}>
      {showNavigation && (
        <Suspense fallback={null}>
          <LazyNavbar currentView={view} onNavigate={navigate} />
        </Suspense>
      )}
      <div className={(isWorkspace || (view === 'help' && hasUsableAuth)) && view !== 'admin' ? 'workspace-content' : undefined}>
        {isWorkspace && <a href="#main-content" className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:rounded-xl focus:bg-paper focus:p-3">{t('shell.skip')}</a>}
        <main ref={main} id="main-content" tabIndex={-1} className="focus:outline-none">
          <RouteErrorBoundary key={view + (lessonId ?? '')}>
            <Suspense fallback={<RouteFallback />}>{renderView()}</Suspense>
          </RouteErrorBoundary>
        </main>
        {!isShowcase && !isTourView && !isShowingFirstVisitTour && view !== 'admin' && (
          <footer className="flex flex-wrap items-center justify-center gap-x-1.5 gap-y-1 border-t border-hairline px-4 py-3 text-center text-xs text-slatefine">
            <span>{t('shell.footer')} ·</span>
            <a
              href={CREATOR_TELEGRAM_URL}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-11 items-center px-1.5 font-bold text-brand-dark hover:underline dark:text-brand"
            >
              Pirimov Öktam
            </a>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => navigate('help')}
              className="inline-flex min-h-11 cursor-pointer items-center px-1.5 font-bold text-brand-dark hover:underline dark:text-brand"
            >
              {t('help.title')}
            </button>
            <span aria-hidden="true">·</span>
            <a
              href="/privacy"
              onClick={(event) => {
                event.preventDefault();
                navigate('privacy');
              }}
              className="inline-flex min-h-11 items-center px-1.5 font-bold text-brand-dark hover:underline dark:text-brand"
            >
              {t('auth.privacyPolicy')}
            </a>
            <span aria-hidden="true">·</span>
            <a
              href="/terms"
              onClick={(event) => {
                event.preventDefault();
                navigate('terms');
              }}
              className="inline-flex min-h-11 items-center px-1.5 font-bold text-brand-dark hover:underline dark:text-brand"
            >
              {t('auth.termsOfService')}
            </a>
          </footer>
        )}
      </div>
    </div>
  );
}
