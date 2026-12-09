import { useTranslation } from '@/core/locales/useTranslation';
import { useEffect, useState } from 'react';
import {
  BookOpen,
  ChartNoAxesCombined,
  ChevronDown,
  House,
  Layers,
  Route,
  Settings,
  Shield,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { useCourseStore } from '@/app/store/useCourseStore';
import { getLocalizedCourseTitle } from '@/domain/entities/Course';
import { useAuth } from '@/core/context/useAuth';
import type { AppView } from '@/app/router/AppRouter';
import { Avatar } from './Avatar';
import { BilimYolLogo } from './BilimYolLogo';
import { PreferenceControls } from './PreferencesBar';

interface NavbarProps {
  currentView: AppView;
  onNavigate: (view: AppView) => void;
}

const studyLinks = [
  { id: 'dashboard', label: 'common.home', icon: House },
  { id: 'course-selection', label: 'common.courses', icon: Layers },
  { id: 'roadmap', label: 'common.path', icon: Route },
  { id: 'ai-tutor', label: 'common.tutor', icon: Sparkles },
  { id: 'progress', label: 'common.progress', icon: ChartNoAxesCombined },
  { id: 'knowledge-map', label: 'common.map', icon: Trophy },
] as const;

const mobileLinks = [
  { id: 'dashboard', label: 'common.home', icon: House },
  { id: 'roadmap', label: 'common.path', icon: Route },
  { id: 'ai-tutor', label: 'common.tutor', icon: Sparkles },
  { id: 'progress', label: 'common.progress', icon: ChartNoAxesCombined },
  { id: 'profile', label: 'common.profile', icon: Settings },
] as const;

const adminLink = { id: 'admin', label: 'common.admin', icon: Shield } as const;

function useIsDesktopWorkspace(): boolean {
  const read = () =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia('(min-width: 64rem)').matches
      : false;
  const [isDesktop, setIsDesktop] = useState(read);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(min-width: 64rem)');
    const onChange = (event: MediaQueryListEvent) => setIsDesktop(event.matches);
    setIsDesktop(mq.matches);
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }
    return undefined;
  }, []);

  return isDesktop;
}

export function Navbar({ currentView, onNavigate }: NavbarProps) {
  const { t, language } = useTranslation();
  const { profile } = useAuth();
  const course = useCourseStore((state) => state.activeCourse);
  const isDesktop = useIsDesktopWorkspace();
  const isAdmin = profile?.role === 'admin';

  const name = profile
    ? [profile.firstName, profile.lastName].filter(Boolean).join(' ')
    : t('profile.profile');
  const home = isAdmin ? 'admin' : 'dashboard';
  const section =
    currentView === 'lesson' || currentView === 'placement'
      ? 'roadmap'
      : currentView === 'onboarding'
      ? 'course-selection'
      : currentView;

  const select = onNavigate;
  const subjectButton = (compact: boolean) => (
    <button
      type="button"
      onClick={() => select('course-selection')}
      aria-current={section === 'course-selection' ? 'page' : undefined}
      aria-label={t('common.switchCourse')}
      className={
        compact
          ? 'flex min-h-11 min-w-0 items-center gap-1 rounded-full border border-hairline bg-paper px-2 py-1 text-xs font-bold text-ink shadow-xs transition-transform active:scale-95 sm:gap-1.5 sm:px-3'
          : 'mt-4 flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-2xl border border-hairline bg-paper px-3.5 text-left text-xs font-bold text-ink transition-all hover:bg-sand'
      }
    >
      <span className="grid size-6 shrink-0 place-items-center rounded-lg bg-gradient-to-br from-[#4F46E5] to-[#0E7490] text-white shadow-xs sm:size-7">
        <BookOpen aria-hidden="true" className="size-3.5" />
      </span>
      <span className={compact ? 'max-w-14 truncate sm:max-w-32' : 'max-w-32 truncate'}>
        {course ? getLocalizedCourseTitle(course, language) : t('common.chooseCourse')}
      </span>
      <ChevronDown
        aria-hidden="true"
        className="ml-auto size-3.5 shrink-0 text-brand-dark sm:size-4"
      />
    </button>
  );

  return (
    <>
      <aside className="workspace-sidebar">
        <button
          type="button"
          aria-label={t('shell.home')}
          onClick={() => select(home)}
          className="w-full cursor-pointer rounded-2xl px-2 py-1.5 text-left transition-transform hover:scale-[1.01]"
        >
          <BilimYolLogo variant="auto" showSubtitle={false} />
        </button>

        {!isAdmin && subjectButton(false)}

        <nav aria-label={t('common.navigation')} className="mt-5 space-y-1.5">
          {(isAdmin ? [adminLink] : studyLinks).map(
            ({ id, label, icon: Icon }) => (
              <button
                type="button"
                key={id}
                onClick={() => select(id)}
                aria-current={section === id ? 'page' : undefined}
                className="workspace-nav-link"
              >
                <Icon aria-hidden="true" className="size-5 shrink-0" />
                {t(label)}
              </button>
            ),
          )}
        </nav>

        <div className="mt-auto space-y-3 pt-5">
          {isDesktop && (
            <div className="rounded-2xl border border-hairline bg-canvas p-2">
              <PreferenceControls />
            </div>
          )}

          <button
            type="button"
            aria-label={t('common.profile')}
            aria-current={section === 'profile' ? 'page' : undefined}
            onClick={() => select('profile')}
            className="workspace-nav-link gap-3 border border-hairline bg-paper p-2.5"
          >
            <Avatar
              name={name}
              className="bg-[var(--status-purple-bg)] text-[var(--status-purple-fg)]"
            />
            <span className="min-w-0 flex-1 truncate text-ink">{name}</span>
            <Settings
              aria-hidden="true"
              className="size-4 shrink-0 text-slatefine"
            />
          </button>
        </div>
      </aside>

      <header className="workspace-mobile-header">
        <button
          type="button"
          aria-label={t('shell.home')}
          onClick={() => select(home)}
          className="inline-flex min-h-11 min-w-0 shrink-0 cursor-pointer items-center text-left"
        >
          <BilimYolLogo size="sm" compact variant="auto" showSubtitle={false} />
        </button>
        <div className="flex min-w-0 items-center gap-1.5">
          {isAdmin ? (
            <button
              type="button"
              onClick={() => select('profile')}
              className="min-h-11 px-2.5 text-xs font-bold text-ink"
            >{t('profile.profile')}</button>
          ) : (
            subjectButton(true)
          )}
          {!isDesktop && <PreferenceControls compact />}
        </div>
      </header>

      {!isAdmin && (
        <nav className="workspace-mobile-nav" aria-label={t('common.mobileNavigation')}>
          {mobileLinks.map(({ id, label, icon: Icon }) => (
            <button
              type="button"
              key={id}
              onClick={() => select(id)}
              aria-current={section === id ? 'page' : undefined}
              className="workspace-tab"
            >
              <Icon aria-hidden="true" className="size-5" />
              {t(label)}
            </button>
          ))}
        </nav>
      )}
    </>
  );
}
