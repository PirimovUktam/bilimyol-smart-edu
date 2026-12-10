import { useEffect, useState, type FormEvent } from 'react';
import {
  Bell, BookOpen, ChartNoAxesCombined, ChevronRight, Compass, KeyRound, LogOut, RotateCcw, Settings2, ShieldCheck,
  Trophy, UserRound, type LucideIcon,
} from 'lucide-react';
import { useLearnerStore } from '@/app/store/useLearnerStore';
import { useCourseStore } from '@/app/store/useCourseStore';
import { useRoadmapStore } from '@/app/store/useRoadmapStore';
import { useLessonStore } from '@/app/store/useLessonStore';
import type { UserProfile } from '@/core/context/authContextValue';
import { useAuth } from '@/core/context/useAuth';
import { LocalizedError } from '@/core/locales/LocalizedError';
import type { MessageKey } from '@/core/locales/messages';
import { useTranslation } from '@/core/locales/useTranslation';
import { usePreferences } from '@/core/preferences/preferences';
import type { WebPushStatus } from '@/core/services/webPush';
import type { DailyTimeCommitment, InitialLevel, OnboardingGoal } from '@/core/types/common';
import { type Course, getLocalizedCourseTitle } from '@/domain/entities/Course';
import type { LearnerProfile } from '@/domain/entities/LearnerProfile';
import { getLearningAchievements } from '@/features/progress/achievements';
import { Avatar } from '@/presentation/components/Avatar';
import { Button } from '@/presentation/components/Button';
import { Modal } from '@/presentation/components/Modal';
import { PageHeader } from '@/presentation/components/PageHeader';
import { Progress } from '@/presentation/components/Progress';
import './profile.css';

interface ProfileViewProps {
  onSignOut: () => void;
  onChooseSubject: () => void;
  onOpenLearningPlan: () => void;
  onReplayTour?: () => void;
}

const sectionClass = 'min-w-0 space-y-5 rounded-2xl border border-hairline bg-paper p-4 shadow-[var(--surface-shadow)] sm:p-6';

export function ProfileView({ onSignOut, onChooseSubject, onOpenLearningPlan, onReplayTour }: ProfileViewProps) {
  const { t } = useTranslation();
  const { profile, isDemoMode } = useAuth();
  const learner = useLearnerStore((state) => state.profile);
  const activeCourse = useCourseStore((state) => state.activeCourse);

  if (!profile) return null;
  const isAdmin = profile.role === 'admin';
  const currentLearner = isDemoMode || learner?.id === profile.id ? learner : null;
  const course = currentLearner ? activeCourse : null;

  return (
    <div className="learning-page profile-settings max-w-[72rem] space-y-5 sm:space-y-6">
      <PageHeader title={t('profile.profile')} />
      <div key={profile.id} className="grid gap-4 sm:gap-5 lg:grid-cols-2">
        <PersonalDetails profile={profile} isDemoMode={isDemoMode} />
        {!isAdmin && (
          <>
            <LearningPreferences
              learner={currentLearner}
              course={course}
              onChooseSubject={onChooseSubject}
              onOpenLearningPlan={onOpenLearningPlan}
            />
            <LearningProgress learner={currentLearner} course={course} />
          </>
        )}
        {isDemoMode && <DemoResetSection />}
        <AccountSettings onSignOut={onSignOut} onReplayTour={onReplayTour} />
      </div>
    </div>
  );
}

function SectionHeading({ id, icon: Icon, title }: { id: string; icon: LucideIcon; title: string }) {
  return (
    <h2 id={id} className="heading flex items-center gap-3 text-lg leading-snug font-extrabold">
      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand/10 text-brand-dark">
        <Icon aria-hidden="true" className="size-4.5" />
      </span>
      {title}
    </h2>
  );
}

function ProfileAvatar({ name, source }: { name: string; source?: string }) {
  const [failed, setFailed] = useState(false);
  let avatarUrl: string | undefined;
  if (source && !failed) {
    try {
      const url = new URL(source);
      if (['https:', 'http:'].includes(url.protocol) && !url.username && !url.password) avatarUrl = url.href;
    } catch { /* Show initials if the profile has an invalid image URL. */ }
  }
  return avatarUrl
    ? <img src={avatarUrl} alt="" referrerPolicy="no-referrer" className="size-14 shrink-0 rounded-full object-cover" onError={() => setFailed(true)} />
    : <Avatar name={name} size="lg" />;
}

type DetailsDraft = Pick<UserProfile, 'firstName' | 'lastName' | 'username'>;

function PersonalDetails({ profile, isDemoMode }: { profile: UserProfile; isDemoMode: boolean }) {
  const { t } = useTranslation();
  const { updateProfile } = useAuth();
  const [draft, setDraft] = useState<Partial<DetailsDraft>>({});
  const [result, setResult] = useState<{ kind: 'error' | 'saved'; key: MessageKey } | null>(null);
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    setDraft({});
  }, [profile.id, profile.firstName, profile.lastName, profile.username]);
  const details = { ...profile, ...draft };
  const name = [profile.firstName, profile.lastName].filter(Boolean).join(' ') || t('courses.student');

  const edit = (field: keyof DetailsDraft, value: string) => {
    setDraft((current) => ({ ...current, [field]: value }));
    setResult(null);
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setResult(null);
    if (!details.firstName.trim()) {
      setResult({ kind: 'error', key: 'profile.nameRequired' });
      return;
    }
    setSaving(true);
    try {
      const namesEdited = draft.firstName !== undefined || draft.lastName !== undefined;
      const { error } = await updateProfile({
        ...(namesEdited && { firstName: details.firstName.trim(), lastName: details.lastName.trim() }),
        ...(draft.username !== undefined && { username: draft.username }),
      });
      if (error) setResult({ kind: 'error', key: error instanceof LocalizedError ? error.messageKey : 'profile.failed' });
      else {
        setDraft({});
        setResult({ kind: 'saved', key: 'profile.saved' });
      }
    } catch {
      setResult({ kind: 'error', key: 'profile.failed' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className={sectionClass} aria-labelledby="profile-personal">
      <SectionHeading id="profile-personal" icon={UserRound} title={t('profile.personal')} />
      <div className="flex items-center gap-3.5 rounded-xl border border-hairline bg-sand/65 px-3 py-3">
        <ProfileAvatar key={profile.avatarUrl} name={name} source={profile.avatarUrl} />
        <div className="min-w-0">
          <p className="wrap-break-word font-extrabold text-ink">{name}</p>
          <p className="wrap-anywhere text-sm text-slatefine">{profile.email}</p>
          {isDemoMode && <p className="mt-0.5 text-xs font-semibold text-brand-dark">{t('profile.demoBadge')}</p>}
        </div>
      </div>
      <form onSubmit={save} className="space-y-4">
        <fieldset disabled={saving} className="grid min-w-0 gap-3.5 sm:grid-cols-2">
          <label className="block min-w-0 text-sm font-bold">{t('profile.firstName')}
            <input className="form-input mt-1.5 px-3 font-normal" required maxLength={80} autoComplete="given-name"
              value={details.firstName} onChange={(event) => edit('firstName', event.target.value)} />
          </label>
          <label className="block min-w-0 text-sm font-bold">{t('profile.lastName')}
            <input className="form-input mt-1.5 px-3 font-normal" maxLength={80} autoComplete="family-name"
              value={details.lastName} onChange={(event) => edit('lastName', event.target.value)} />
          </label>
          <div className="min-w-0 sm:col-span-2">
            <label htmlFor="profile-username" className="block text-sm font-bold">{t('profile.username')}</label>
            <input id="profile-username" className="form-input mt-1.5 px-3" maxLength={24} autoComplete="username"
              autoCapitalize="none" spellCheck={false} aria-describedby="profile-username-hint"
              aria-invalid={result?.key === 'profile.usernameInvalid' || result?.key === 'profile.usernameTaken'}
              value={details.username ?? ''} onChange={(event) => edit('username', event.target.value)} />
            <p id="profile-username-hint" className="mt-1.5 text-xs text-slatefine">{t('profile.usernameHint')}</p>
          </div>
        </fieldset>
        <Feedback
          error={result?.kind === 'error' ? t(result.key) : ''}
          status={result?.kind === 'saved' ? t(result.key) : ''}
        />
        <Button type="submit" isLoading={saving}>{t('profile.save')}</Button>
      </form>
    </section>
  );
}

const goals = {
  mastery: 'profile.mastery', exam_prep: 'courses.exam', skills_boost: 'profile.skills',
} as const satisfies Record<OnboardingGoal, MessageKey>;
const levels = {
  beginner: 'courses.beginner', intermediate: 'profile.intermediate', advanced: 'profile.advanced',
} as const satisfies Record<InitialLevel, MessageKey>;

function LearningPreferences({ learner, course, onChooseSubject, onOpenLearningPlan }: {
  learner: LearnerProfile | null; course: Course | null; onChooseSubject: () => void; onOpenLearningPlan: () => void;
}) {
  const { language, t } = useTranslation();
  const level = course ? learner?.courseLevels?.[course.id] : undefined;
  const cefr = course ? learner?.placementCefrByCourse?.[course.id] : undefined;

  return (
    <section className={sectionClass} aria-labelledby="profile-learning">
      <SectionHeading id="profile-learning" icon={BookOpen} title={t('profile.learning')} />
      <dl className="divide-y divide-hairline rounded-xl border border-hairline bg-sand/65 px-3">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2.5">
          <div className="min-w-0">
            <dt className="text-xs font-semibold text-slatefine">{t('profile.currentSubject')}</dt>
            <dd className="wrap-break-word text-sm font-bold">{course ? getLocalizedCourseTitle(course, language) : t('profile.noSubject')}</dd>
          </div>
          <Button variant="outline" size="sm" onClick={onChooseSubject}>{t('profile.switchSubject')}</Button>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2.5">
          <div className="min-w-0">
            <dt className="text-xs font-semibold text-slatefine">{t('assessment.level')}</dt>
            <dd className="text-sm font-bold">{cefr ?? (level ? t(levels[level]) : t('profile.noLevel'))}</dd>
          </div>
          {course && (
            <Button variant="outline" size="sm" onClick={onOpenLearningPlan}>
              {t(level || cefr ? 'profile.changeLevel' : 'profile.chooseLevel')}
            </Button>
          )}
        </div>
      </dl>
      {learner && <StudyPreferences learner={learner} />}
    </section>
  );
}

function StudyPreferences({ learner }: { learner: LearnerProfile }) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<{ goal: OnboardingGoal; dailyMinutes: DailyTimeCommitment } | null>(null);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<'saved' | 'failed' | null>(null);
  useEffect(() => {
    setDraft(null);
  }, [learner.goal, learner.dailyMinutes]);
  const { goal, dailyMinutes } = draft ?? learner;

  const save = async (event: FormEvent) => {
    event.preventDefault();
    setResult(null);
    setSaving(true);
    try {
      await useLearnerStore.getState().saveStudyPreferences(goal, dailyMinutes);
      const saved = useLearnerStore.getState().profile;
      if (saved?.id !== learner.id || saved.goal !== goal || saved.dailyMinutes !== dailyMinutes) {
        setResult('failed');
      } else {
        setDraft(null);
        setResult('saved');
      }
    } catch {
      setResult('failed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save} className="space-y-4">
      <fieldset disabled={saving} className="grid min-w-0 gap-3.5 sm:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <div className="min-w-0">
          <label htmlFor="profile-goal" className="block text-sm font-bold">{t('courses.goal')}</label>
          <select id="profile-goal" className="form-input mt-1.5 px-3 font-normal" value={goal}
            onChange={(event) => { setDraft({ goal: event.target.value as OnboardingGoal, dailyMinutes }); setResult(null); }}>
            {Object.entries(goals).map(([value, key]) => <option key={value} value={value}>{t(key)}</option>)}
          </select>
        </div>
        <div className="min-w-0">
          <label htmlFor="profile-daily-minutes" className="block text-sm font-bold">{t('courses.dailyTime')}</label>
          <select id="profile-daily-minutes" className="form-input mt-1.5 px-3 font-normal" value={dailyMinutes}
            onChange={(event) => { setDraft({ goal, dailyMinutes: Number(event.target.value) as DailyTimeCommitment }); setResult(null); }}>
            {[15, 30, 60].map((value) => <option key={value} value={value}>{value}{' '}{t('courses.minutes')}</option>)}
          </select>
        </div>
      </fieldset>
      <Feedback error={result === 'failed' ? t('profile.preferencesFailed') : ''}
        status={result === 'saved' ? t('profile.preferencesSaved') : ''} />
      <Button type="submit" variant="outline" isLoading={saving}>{t('profile.saveSettings')}</Button>
    </form>
  );
}

function LearningProgress({ learner, course }: { learner: LearnerProfile | null; course: Course | null }) {
  const { language, t } = useTranslation();
  const completed = new Set(learner?.completedLessonIds);
  const courseLessons = course?.lessons ?? [];
  const count = courseLessons.filter((lessonId) => completed.has(lessonId)).length;
  const percentage = courseLessons.length ? Math.round(100 * count / courseLessons.length) : 0;
  const earned = getLearningAchievements(completed.size, learner?.streakDays ?? 0).filter((item) => item.earned);

  return (
    <section className={sectionClass + ' lg:col-span-2'} aria-labelledby="profile-progress">
      <SectionHeading id="profile-progress" icon={ChartNoAxesCombined} title={t('profile.progress')} />
      <div className="grid gap-4 sm:grid-cols-2 sm:gap-6">
        <div className="min-w-0 space-y-2">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="wrap-break-word text-sm font-bold">{course ? getLocalizedCourseTitle(course, language) : t('profile.noSubject')}</h3>
            <p className="text-lg font-extrabold text-brand-dark tabular-nums">{percentage}%</p>
          </div>
          <Progress value={percentage} size="sm" ariaLabel={t('profile.progress')} />
          {courseLessons.length > 0 && (
            <p className="text-xs text-slatefine">{t('profile.progressCount', { completed: count, total: courseLessons.length })}</p>
          )}
        </div>
        <div className="min-w-0 space-y-2 border-t border-hairline pt-3 sm:border-t-0 sm:border-l sm:pt-0 sm:pl-6">
          <h3 className="text-sm font-bold">{t('progress.achievements')}</h3>
          {earned.length ? (
            <ul className="flex flex-wrap gap-2">
              {earned.map(({ title, description }) => (
                <li key={title} title={t(description)} className="inline-flex items-center gap-1.5 rounded-lg border border-hairline bg-sand px-2.5 py-1.5 text-xs font-semibold text-ink">
                  <Trophy aria-hidden="true" className="size-3.5 shrink-0 text-brand-dark" />
                  {t(title)}
                </li>
              ))}
            </ul>
          ) : <p className="text-sm text-slatefine">{t('profile.noAchievements')}</p>}
        </div>
      </div>
    </section>
  );
}

function DemoResetSection() {
  const { t } = useTranslation();
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [resetting, setResetting] = useState(false);

  const handleResetDemo = async () => {
    setStatus('');
    setError('');
    setResetting(true);
    try {
      await useLearnerStore.getState().resetAll();
      useRoadmapStore.getState().clearSession();
      useLessonStore.getState().clearSession();
      setStatus(t('profile.resetDemoSuccess'));
    } catch {
      setError(t('profile.resetDemoError'));
    } finally {
      setResetting(false);
    }
  };

  return (
    <section className={sectionClass + ' lg:col-span-2'} aria-labelledby="profile-demo-reset">
      <div>
        <p className="mb-1 text-xs font-bold text-brand-dark">{t('profile.demo')}</p>
        <SectionHeading id="profile-demo-reset" icon={RotateCcw} title={t('profile.resetDemo')} />
      </div>
      <p className="text-sm text-slatefine">{t('profile.resetDemoDesc')}</p>
      <Feedback error={error} status={status} />
      <Button
        type="button"
        variant="outline"
        isLoading={resetting}
        disabled={resetting}
        onClick={() => void handleResetDemo()}
        leftIcon={<RotateCcw aria-hidden="true" className="size-4" />}
      >
        {t('profile.resetDemoBtn')}
      </Button>
    </section>
  );
}

function AccountSettings({ onSignOut, onReplayTour }: Pick<ProfileViewProps, 'onSignOut' | 'onReplayTour'>) {
  const { t } = useTranslation();
  const { profile, session, signOut, resetPassword, isDemoMode } = useAuth();
  const [securityStatus, setSecurityStatus] = useState('');
  const [securityError, setSecurityError] = useState('');
  const [securityAction, setSecurityAction] = useState<'email' | 'exit' | null>(null);
  const [confirmExit, setConfirmExit] = useState(false);
  const isAdmin = profile?.role === 'admin';

  const requestRecovery = async () => {
    if (!profile?.email) return;
    setSecurityStatus('');
    setSecurityError('');
    setSecurityAction('email');
    try {
      const { error } = await resetPassword(profile.email);
      if (error) setSecurityError(error.message);
      else setSecurityStatus(t('profile.passwordMail'));
    } finally {
      setSecurityAction(null);
    }
  };

  const exit = async (scope: 'local' | 'global') => {
    setSecurityStatus('');
    setSecurityError('');
    setSecurityAction('exit');
    try {
      await signOut(scope);
      onSignOut();
    } catch {
      setSecurityError(t('profile.logoutFailed'));
      setConfirmExit(false);
    } finally {
      setSecurityAction(null);
    }
  };

  return (
    <section className={sectionClass + ' lg:col-span-2'} aria-labelledby="profile-account">
      <SectionHeading id="profile-account" icon={Settings2} title={t('profile.settings')} />
      <div className={'grid items-start gap-5 sm:gap-6 ' + (isAdmin ? 'lg:grid-cols-2' : 'lg:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)_minmax(0,1fr)]')}>
        <div className="min-w-0 space-y-3">
          <h3 className="flex items-center gap-2 text-sm font-extrabold">
            <ShieldCheck aria-hidden="true" className="size-4 shrink-0 text-brand-dark" />{t('profile.security')}
          </h3>
          {isDemoMode ? <p className="text-sm text-slatefine">{t('profile.demoSecurity')}</p> : (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" isLoading={securityAction === 'email'} disabled={securityAction !== null}
                onClick={() => void requestRecovery()} leftIcon={<KeyRound aria-hidden="true" className="size-4" />}>
                {t('profile.password')}
              </Button>
              <Button variant="outline" size="sm" disabled={securityAction !== null} onClick={() => setConfirmExit(true)}>
                {t('profile.logoutAll')}
              </Button>
            </div>
          )}
          <Button variant="ghost" size="sm" isLoading={securityAction === 'exit'} disabled={securityAction !== null}
            onClick={() => void exit('local')} leftIcon={<LogOut aria-hidden="true" className="size-4" />}>
            {t('profile.logout')}
          </Button>
          <Feedback error={securityError} status={securityStatus} />
        </div>

        {!isAdmin && (
          <ReminderPreferences accountId={isDemoMode ? undefined : session?.user.id} />
        )}

        <AppearancePreferences />
      </div>

      {onReplayTour && (
        <div className="border-t border-hairline pt-3">
          <Button variant="ghost" size="sm" onClick={onReplayTour}
            leftIcon={<Compass aria-hidden="true" className="size-4" />}
            rightIcon={<ChevronRight aria-hidden="true" className="size-4" />}>
            {t('tour.replayFromProfile')}
          </Button>
        </div>
      )}

      <Modal isOpen={confirmExit} title={t('profile.logoutAllConfirm')} maxWidth="sm"
        dismissable={securityAction !== 'exit'} onClose={() => setConfirmExit(false)}>
        <p className="mb-4 text-sm leading-relaxed text-slatefine">{t('profile.logoutAllDescription')}</p>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="ghost" disabled={securityAction === 'exit'} onClick={() => setConfirmExit(false)}>{t('courses.cancel')}</Button>
          <Button variant="danger" isLoading={securityAction === 'exit'} onClick={() => void exit('global')}>{t('profile.logout')}</Button>
        </div>
      </Modal>
    </section>
  );
}

const accountColumn = 'min-w-0 space-y-3 border-t border-hairline pt-4 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-5';

function AppearancePreferences() {
  const { t } = useTranslation();
  const { theme, language, setTheme, setLanguage } = usePreferences();
  const [changingLanguage, setChangingLanguage] = useState(false);
  const [failed, setFailed] = useState(false);

  const changeLanguage = async (next: 'uz' | 'ru') => {
    setChangingLanguage(true);
    setFailed(false);
    try {
      await setLanguage(next);
    } catch {
      setFailed(true);
    } finally {
      setChangingLanguage(false);
    }
  };

  return (
    <div className={accountColumn}>
      <h3 className="text-sm font-extrabold">{t('profile.appearance')}</h3>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
        <div className="min-w-0">
          <label className="block text-sm font-bold" htmlFor="profile-language">{t('common.language')}</label>
          <select id="profile-language" className="form-input mt-1.5 px-3 font-normal" value={language} disabled={changingLanguage}
            onChange={(event) => void changeLanguage(event.target.value === 'ru' ? 'ru' : 'uz')}>
            <option value="uz">Özbekça</option>
            <option value="ru">Русский</option>
          </select>
        </div>
        <div className="min-w-0">
          <label className="block text-sm font-bold" htmlFor="profile-theme">{t('profile.theme')}</label>
          <select id="profile-theme" className="form-input mt-1.5 px-3 font-normal" value={theme}
            onChange={(event) => setTheme(event.target.value === 'dark' ? 'dark' : 'light')}>
            <option value="light">{t('profile.lightTheme')}</option>
            <option value="dark">{t('profile.darkTheme')}</option>
          </select>
        </div>
      </div>
      {failed && <Feedback error={t('profile.languageFailed')} status="" />}
    </div>
  );
}

function ReminderPreferences({ accountId }: { accountId?: string }) {
  const { t } = useTranslation();
  const [enabled, setEnabled] = useState<boolean | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<MessageKey | null>(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    setError(null);
    void useLearnerStore.getState().getLearningReminders().then(
      (value) => { if (active) setEnabled(value); },
      () => { if (active) setError('profile.reminderLoadFailed'); },
    );
    return () => { active = false; };
  }, [retry]);

  const toggle = async (next: boolean) => {
    setSaving(true);
    setError(null);
    try {
      setEnabled(await useLearnerStore.getState().setLearningReminders(next));
    } catch {
      setError('profile.reminderSaveFailed');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className={accountColumn}>
      <h3 className="flex items-center gap-2 text-sm font-extrabold">
        <Bell aria-hidden="true" className="size-4 shrink-0 text-brand-dark" />{t('profile.notification')}
      </h3>
      <p className="text-sm text-slatefine">{t(accountId ? 'profile.reminderDescription' : 'profile.reminderDemoDescription')}</p>
      {enabled == null ? (
        error ? (
          <Button variant="outline" size="sm" onClick={() => setRetry((value) => value + 1)}>{t('courses.retry')}</Button>
        ) : (
          <p role="status" className="text-sm text-slatefine">{t('profile.loading')}</p>
        )
      ) : (
        <label className="flex min-h-11 w-fit cursor-pointer items-center gap-3 text-sm font-bold">
          <input
            type="checkbox"
            checked={enabled}
            disabled={saving}
            className="size-5 shrink-0 accent-brand"
            onChange={(event) => void toggle(event.target.checked)}
          />{' '}{t('profile.showReminder')}</label>
      )}
      <Feedback error={error ? t(error) : ''} status="" />
      {accountId && enabled != null && <DevicePushPreferences key={accountId} accountId={accountId} remindersEnabled={enabled} />}
    </div>
  );
}

function DevicePushPreferences({ accountId, remindersEnabled }: { accountId: string; remindersEnabled: boolean }) {
  const { t, language } = useTranslation();
  const [status, setStatus] = useState<WebPushStatus | null>(null);
  const [action, setAction] = useState<'enable' | 'disable' | 'test' | null>(null);
  const [error, setError] = useState(false);
  const [testSent, setTestSent] = useState(false);

  useEffect(() => {
    let active = true;
    const sync = () => void import('@/core/services/webPush')
      .then(({ getWebPushStatus }) => getWebPushStatus(accountId))
      .then(
        (value) => { if (active) setStatus(value); },
        () => { if (active) setStatus('unsupported'); },
      );
    sync();
    window.addEventListener('focus', sync);
    return () => {
      active = false;
      window.removeEventListener('focus', sync);
    };
  }, [accountId]);

  const updateDevice = async (next: NonNullable<typeof action>) => {
    setAction(next);
    setError(false);
    setTestSent(false);
    try {
      const webPush = await import('@/core/services/webPush');
      if (next === 'enable') await webPush.enableWebPush(accountId, language);
      else if (next === 'disable') await webPush.disableWebPush(accountId);
      else {
        await webPush.testWebPush(accountId);
        setTestSent(true);
      }
    } catch {
      setError(true);
    } finally {
      setStatus(
        await import('@/core/services/webPush')
          .then(({ getWebPushStatus }) => getWebPushStatus(accountId))
          .catch(() => 'unsupported' as const),
      );
      setAction(null);
    }
  };

  const message = status === 'unsupported' ? 'profile.pushUnsupported'
    : status === 'blocked' ? 'profile.pushBlocked'
    : !remindersEnabled ? 'profile.pushRemindersOff'
    : status === 'enabled' ? 'profile.pushEnabled' : 'profile.pushDescription';

  return (
    <div className="space-y-2 border-t border-hairline pt-3">
      <h4 className="text-sm font-bold">{t('profile.pushTitle')}</h4>
      <p role="status" className="text-sm text-slatefine">{t(status === null ? 'profile.loading' : message)}</p>
      <div className="flex flex-wrap gap-2">
        {status === 'disabled' && remindersEnabled && <Button
          variant="outline" size="sm" disabled={action !== null} isLoading={action === 'enable'}
          onClick={() => void updateDevice('enable')}>{t('profile.pushEnable')}</Button>}
        {status === 'enabled' && <>
          <Button variant="outline" size="sm" disabled={action !== null} isLoading={action === 'disable'}
            onClick={() => void updateDevice('disable')}>{t('profile.pushDisable')}</Button>
          {remindersEnabled && <Button variant="outline" size="sm" disabled={action !== null} isLoading={action === 'test'}
            onClick={() => void updateDevice('test')}>{t('profile.pushTest')}</Button>}
        </>}
      </div>
      <Feedback error={error ? t('profile.pushError') : ''} status={testSent ? t('profile.pushTestSent') : ''} />
    </div>
  );
}

function Feedback({ error, status }: { error: string; status: string }) {
  if (error) return <p role="alert" className="rounded-2xl border border-[var(--status-rose-border)] bg-[var(--status-rose-bg)] p-3.5 text-sm font-semibold text-[var(--status-rose-fg)]">{error}</p>;
  if (status) return <p role="status" className="rounded-2xl border border-[var(--status-emerald-border)] bg-[var(--status-emerald-bg)] p-3.5 text-sm font-semibold text-[var(--status-emerald-fg)]">{status}</p>;
  return null;
}
