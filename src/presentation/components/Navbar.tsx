import { useTranslation } from '@/core/locales/useTranslation';
import { formatLearnerDisplayName, getLocalizedCourseTitle } from '@/core/locales/courseLocalization';
import { useEffect, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  ChartNoAxesCombined,
  ChevronDown,
  Clock,
  Crown,
  Gamepad2,
  House,
  Layers,
  LifeBuoy,
  Route,
  Settings,
  Shield,
  Sparkles,
  Map,
  MessageCircle,
} from 'lucide-react';
import { useCourseStore } from '@/app/store/useCourseStore';
import { isStaffRole, useAuth } from '@/core/context/useAuth';
import { isAdminLessonUnlockRole } from '@/domain/entities/LearnerProfile';
import type { AppView } from '@/app/router/AppRouter';
import { Avatar } from './Avatar';
import { BilimYolLogo } from './BilimYolLogo';
import { NotificationBell } from '@/features/notifications/NotificationBell';

interface NavbarProps {
  currentView: AppView;
  onNavigate: (view: AppView, id?: string) => void;
}

const studyLinks = [
  { id: 'dashboard', label: 'common.home', icon: House },
  { id: 'game', label: 'common.game', icon: Gamepad2 },
  { id: 'course-selection', label: 'common.courses', icon: Layers },
  { id: 'roadmap', label: 'common.path', icon: Route },
  { id: 'ai-tutor', label: 'common.tutor', icon: MessageCircle },
  { id: 'progress', label: 'common.progress', icon: ChartNoAxesCombined },
  { id: 'knowledge-map', label: 'common.map', icon: Map },
  { id: 'help', label: 'common.help', icon: LifeBuoy },
] as const;

const mobileLinks = [
  { id: 'dashboard', label: 'common.home', shortLabel: 'common.mobileHome', icon: House },
  { id: 'game', label: 'common.game', shortLabel: 'common.game', icon: Gamepad2 },
  { id: 'roadmap', label: 'common.path', shortLabel: 'common.mobilePath', icon: Route },
  { id: 'ai-tutor', label: 'common.tutor', shortLabel: 'common.mobileTutor', icon: MessageCircle },
  { id: 'progress', label: 'common.progress', shortLabel: 'common.mobileProgress', icon: ChartNoAxesCombined },
  { id: 'profile', label: 'common.profile', shortLabel: 'common.profile', icon: Settings },
] as const;

const adminLink = { id: 'admin', label: 'common.admin', icon: Shield } as const;
const teacherLink = { id: 'admin', label: 'common.teacherPanel', icon: Shield } as const;

export function Navbar({ currentView, onNavigate }: NavbarProps) {
  const { t } = useTranslation();
  const { profile } = useAuth();
  const course = useCourseStore((state) => state.activeCourse);
  const [premiumSoonOpen, setPremiumSoonOpen] = useState(false);
  const isAdmin = isStaffRole(profile?.role);
  const isAdminQaUnlocked = isAdminLessonUnlockRole(profile?.role, profile?.accountStatus);
  const restrictToAdminOnly = isAdmin && !isAdminQaUnlocked;
  const isTeacher = profile?.role === 'teacher';

  useEffect(() => {
    if (!premiumSoonOpen) return;
    const timer = window.setTimeout(() => setPremiumSoonOpen(false), 4200);
    return () => window.clearTimeout(timer);
  }, [premiumSoonOpen]);
  const name = profile
    ? formatLearnerDisplayName(profile.firstName, profile.lastName, t('courses.student'))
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
          ? 'flex min-h-11 min-w-0 items-center gap-1 rounded-full border border-hairline bg-paper px-2.5 text-xs font-bold text-slatefine shadow-sm transition-transform active:scale-95 sm:gap-1.5 sm:px-3.5'
          : 'mt-4 flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-2xl border border-hairline bg-paper px-3.5 text-left text-xs font-bold text-slatefine transition-all hover:border-hairline hover:bg-paper'
      }
    >
      <span className={compact ? 'hidden size-7 shrink-0 place-items-center rounded-lg bg-brand-dark text-white dark:text-navy shadow-xs min-[400px]:grid' : 'grid size-7 shrink-0 place-items-center rounded-lg bg-brand-dark text-white dark:text-navy shadow-xs'}>
        <BookOpen aria-hidden="true" className="size-3.5" />
      </span>
      <span className={compact ? 'max-w-22 truncate min-[400px]:max-w-28 sm:max-w-36' : 'max-w-32 truncate'}>{course ? getLocalizedCourseTitle(course, t) : t('common.chooseCourse')}</span>
      <ChevronDown
        aria-hidden="true"
        className="ml-auto size-4 shrink-0 text-brand-dark"
      />
    </button>
  );

  return (
    <>
      <aside className="workspace-sidebar">
        <div className="flex items-center justify-between gap-2 pr-1">
          <button
            type="button"
            aria-label={t('shell.home')}
            onClick={() => select(home)}
            className="min-w-0 flex-1 cursor-pointer rounded-2xl px-1.5 py-1 text-left transition-transform hover:scale-[1.01]"
          >
            <BilimYolLogo compact variant="auto" showSubtitle={false} />
          </button>
          {!restrictToAdminOnly && (
            <NotificationBell
              placement="sidebar"
              onOpenSupportTicket={(ticketId) => select('help', ticketId)}
            />
          )}
        </div>

        {!restrictToAdminOnly && subjectButton(false)}

        <nav aria-label={t('common.navigation')} className="mt-5 space-y-1.5">
          {(restrictToAdminOnly
            ? [adminLink]
            : isAdminQaUnlocked
            ? [...studyLinks, adminLink]
            : isTeacher
            ? [...studyLinks, teacherLink]
            : studyLinks
          ).map(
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
          {!isAdmin && (
            <div className="border-t border-hairline px-2 pt-4">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex size-9 items-center justify-center rounded-lg bg-sand text-graphite">
                  <Crown aria-hidden="true" className="size-5" />
                </span>
                <span className="inline-flex items-center gap-1 rounded-full border border-hairline bg-paper px-2.5 py-0.5 text-xs font-semibold text-slatefine">
                  <Clock aria-hidden="true" className="size-3" />{t('dashboard.soon')}</span>
              </div>
              <h3 className="mt-2.5 font-display text-base font-bold text-ink">{t('dashboard.premium')}</h3>
              <p className="mt-1 text-xs leading-relaxed text-slatefine">{t('dashboard.premiumDescription')}</p>
              <button
                type="button"
                onClick={() => setPremiumSoonOpen(true)}
                className="mt-3 inline-flex min-h-11 w-full items-center justify-between rounded-lg border border-hairline px-3 text-sm font-bold text-brand-dark hover:bg-sand"
              >{t('dashboard.subscribe')}<ArrowRight aria-hidden="true" className="size-3.5" />
              </button>
              {premiumSoonOpen && (
                <p
                  role="status"
                  aria-live="polite"
                  className="fade-up mt-2.5 flex items-center justify-center gap-1.5 rounded-xl border border-cyan-400/35 bg-cyan-500/15 px-3 py-2 text-center text-xs font-bold text-ink"
                >
                  <Sparkles aria-hidden="true" className="size-3.5 shrink-0 text-cyan-700 dark:text-cyan-300" />{t('dashboard.comingSoon')}</p>
              )}
            </div>
          )}

          <button
            type="button"
            aria-label={t('common.profile')}
            aria-current={section === 'profile' ? 'page' : undefined}
            onClick={() => select('profile')}
            className="workspace-nav-link gap-3! border border-hairline bg-paper p-2.5!"
          >
            <Avatar
              name={name}
              className="bg-brand-soft! text-brand-dark!"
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
          className="inline-flex min-h-11 min-w-0 shrink cursor-pointer items-center text-left"
        >
          <BilimYolLogo size="sm" variant="auto" showSubtitle={false} showBadge={false} />
        </button>
        {restrictToAdminOnly ? (
          <button
            type="button"
            onClick={() => select('profile')}
            className="min-h-11 shrink-0 px-3 text-sm font-bold text-ink"
          >{t('profile.profile')}</button>
        ) : (
          <div className="flex min-w-0 shrink-0 items-center gap-1.5 sm:gap-2">
            <NotificationBell
              placement="header"
              onOpenSupportTicket={(ticketId) => select('help', ticketId)}
            />
            {subjectButton(true)}
          </div>
        )}
      </header>

      {!restrictToAdminOnly && (
        <nav className="workspace-mobile-nav" aria-label={t('common.mobileNavigation')}>
          {mobileLinks.map(({ id, label, shortLabel, icon: Icon }) => (
            <button
              type="button"
              key={id}
              onClick={() => select(id)}
              aria-label={t(label)}
              aria-current={section === id ? 'page' : undefined}
              className="workspace-tab text-[12px] leading-tight"
            >
              <Icon aria-hidden="true" className="size-5 shrink-0" />
              <span aria-hidden="true" className="block w-full min-w-0 truncate leading-tight">
                {t(shortLabel)}
              </span>
            </button>
          ))}
        </nav>
      )}

      {premiumSoonOpen && (
        <div
          role="dialog"
          aria-label={t('dashboard.premiumNotice')}
          className="fade-up fixed right-4 bottom-20 z-50 max-w-sm rounded-2xl border border-hairline bg-paper p-4 text-ink shadow-xl backdrop-blur-xl lg:bottom-6 lg:right-6 lg:top-auto"
        >
          <div className="flex items-start gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-amber-400/25 to-purple-500/25 text-amber-700 dark:text-amber-300 ring-1 ring-amber-400/35">
              <Crown aria-hidden="true" className="size-5" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-display text-sm font-extrabold text-ink">{t('dashboard.comingSoon')}</p>
              <p className="mt-1 text-xs leading-relaxed text-slatefine">{t('dashboard.premiumNoticeDescription')}</p>
            </div>
            <button
              type="button"
              onClick={() => setPremiumSoonOpen(false)}
              className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-lg px-2 py-1 text-xs font-bold text-slatefine hover:bg-sand hover:text-ink"
            >{t('courses.close')}</button>
          </div>
        </div>
      )}
    </>
  );
}
