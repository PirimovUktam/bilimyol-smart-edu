import { useEffect, useState, type FormEvent } from 'react';
import {
  Bell, BookOpen, ChartNoAxesCombined, ChevronRight, Compass, HelpCircle, KeyRound, LogOut, MonitorSmartphone, Settings2, ShieldCheck,
  Trash2, Trophy, UserRound, type LucideIcon,
} from 'lucide-react';
import { useLearnerStore } from '@/app/store/useLearnerStore';
import { useCourseStore } from '@/app/store/useCourseStore';
import { isStaffRole, useAuth, type UserProfile } from '@/core/context/AuthContext';
import { LocalizedError } from '@/core/locales/LocalizedError';
import { formatLearnerDisplayName, getLocalizedCourseTitle } from '@/core/locales/courseLocalization';
import type { MessageKey } from '@/core/locales/messages';
import { useTranslation } from '@/core/locales/useTranslation';
import { usePreferences, type Language } from '@/core/preferences/preferences';
import { getConnectedAuthProviders, type ConnectedAuthProvider } from '@/core/utils/accountLinking';
import { formatUzPhoneDisplay } from '@/core/utils/uzPhone';
import { disableWebPush, enableWebPush, getWebPushStatus, testWebPush, type WebPushStatus } from '@/core/services/webPush';
import type { DailyTimeCommitment, InitialLevel, OnboardingGoal } from '@/core/types/common';
import { normalizeUsername, USERNAME_MAX, validateUsername } from '@/core/utils/usernameRules';
import { supabaseLearnerRepository } from '@/data/repositories/SupabaseLearnerRepository';
import type { Course } from '@/domain/entities/Course';
import type { LearnerProfile } from '@/domain/entities/LearnerProfile';
import { adminPlatformService, isBackendAvailable } from '@/features/admin-platform/adminPlatformService';
import { getLearningAchievements } from '@/features/progress/achievements';
import { Avatar } from '@/presentation/components/Avatar';
import { Button } from '@/presentation/components/Button';
import { Modal } from '@/presentation/components/Modal';
import { PageHeader } from '@/presentation/components/PageHeader';
import { Progress } from '@/presentation/components/Progress';
import { DeviceSessionsDialog } from './DeviceSessions';
import './profile.css';

interface ProfileViewProps {
  onSignOut: () => void;
  onChooseSubject: () => void;
  onOpenLearningPlan: () => void;
  onReplayTour?: () => void;
  onOpenHelp?: () => void;
}

const sectionClass = 'min-w-0 space-y-5 rounded-2xl border border-hairline bg-paper p-4 shadow-[var(--surface-shadow)] sm:p-6';

export function ProfileView({ onSignOut, onChooseSubject, onOpenLearningPlan, onReplayTour, onOpenHelp }: ProfileViewProps) {
  const { t } = useTranslation();
  const { profile, isDemoMode } = useAuth();
  const learner = useLearnerStore((state) => state.profile);
  const activeCourse = useCourseStore((state) => state.activeCourse);

  if (!profile) return null;
  const isAdmin = isStaffRole(profile.role);
  const currentLearner = isDemoMode || learner?.id === profile.id ? learner : null;
  const course = currentLearner ? activeCourse : null;

  return (
    <div className="learning-page profile-settings max-w-[72rem]! space-y-5 sm:space-y-6">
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
        <AccountSettings onSignOut={onSignOut} onReplayTour={onReplayTour} onOpenHelp={onOpenHelp} />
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
    : <Avatar name={name} className="size-14! rounded-full! text-lg!" />;
}

type DetailsDraft = Pick<UserProfile, 'firstName' | 'lastName' | 'username'>;
type UsernameAvailabilityState = 'checking' | 'available' | 'taken' | 'reserved' | 'invalid';

function PersonalDetails({ profile, isDemoMode }: { profile: UserProfile; isDemoMode: boolean }) {
  const { t } = useTranslation();
  const { user, updateProfile } = useAuth();
  const connectedProviders = isDemoMode ? [] : getConnectedAuthProviders(user);
  const providerLabel = (provider: ConnectedAuthProvider): MessageKey =>
    provider === 'phone'
      ? 'profile.providerPhone'
      : provider === 'google'
        ? 'profile.providerGoogle'
        : 'profile.providerEmail';
  const [draft, setDraft] = useState<Partial<DetailsDraft>>({});
  const [result, setResult] = useState<{ kind: 'error' | 'saved'; key: MessageKey } | null>(null);
  const [saving, setSaving] = useState(false);
  const [availability, setAvailability] = useState<{ value: string; state: UsernameAvailabilityState } | null>(null);
  const details = { ...profile, ...draft };
  const name = formatLearnerDisplayName(profile.firstName, profile.lastName, t('courses.student'));

  const currentUsername = normalizeUsername(profile.username);
  const usernameEdited = draft.username !== undefined;
  const normalizedUsername = normalizeUsername(details.username);
  const usernameRequired = Boolean(profile.username) || !isDemoMode;
  const usernameChanged = usernameEdited && normalizedUsername !== currentUsername;

  const clientUsernameError: MessageKey | null = (() => {
    if (!usernameEdited) return null;
    if (!normalizedUsername) return usernameRequired ? 'profile.usernameRequired' : null;
    if (!usernameChanged) return null;
    const problem = validateUsername(normalizedUsername);
    if (problem === 'invalid') return 'profile.usernameInvalid';
    if (problem === 'reserved') return 'profile.usernameReserved';
    return null;
  })();

  useEffect(() => {
    if (!usernameChanged || clientUsernameError || !normalizedUsername || !isBackendAvailable()) {
      setAvailability(null);
      return;
    }
    let active = true;
    setAvailability({ value: normalizedUsername, state: 'checking' });
    const timer = window.setTimeout(() => {
      void adminPlatformService.checkUsername(normalizedUsername).then(
        (res) => {
          if (!active) return;
          if (res.available) {
            setAvailability(res.reason === 'current' ? null : { value: normalizedUsername, state: 'available' });
          } else if (res.reason === 'taken' || res.reason === 'reserved' || res.reason === 'invalid') {
            setAvailability({ value: normalizedUsername, state: res.reason });
          } else {
            setAvailability(null);
          }
        },
        () => {
          // Never block submit if availability lookup fails; the server remains authoritative.
          if (active) setAvailability(null);
        },
      );
    }, 400);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [usernameChanged, clientUsernameError, normalizedUsername]);

  const liveAvailability = availability && availability.value === normalizedUsername ? availability.state : null;
  const usernameStatus: { kind: 'error' | 'checking' | 'available'; key: MessageKey } | null = clientUsernameError
    ? { kind: 'error', key: clientUsernameError }
    : liveAvailability === 'checking'
      ? { kind: 'checking', key: 'profile.usernameChecking' }
      : liveAvailability === 'available'
        ? { kind: 'available', key: 'profile.usernameAvailable' }
        : liveAvailability === 'taken'
          ? { kind: 'error', key: 'profile.usernameTaken' }
          : liveAvailability === 'reserved'
            ? { kind: 'error', key: 'profile.usernameReserved' }
            : liveAvailability === 'invalid'
              ? { kind: 'error', key: 'profile.usernameInvalid' }
              : null;

  const usernameSubmitError = result?.key === 'profile.usernameInvalid'
    || result?.key === 'profile.usernameTaken'
    || result?.key === 'profile.usernameRequired'
    || result?.key === 'profile.usernameReserved';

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
    if (draft.username !== undefined) {
      if (!normalizedUsername && usernameRequired) {
        setResult({ kind: 'error', key: 'profile.usernameRequired' });
        return;
      }
      if (usernameChanged) {
        const problem = validateUsername(normalizedUsername);
        if (problem === 'invalid') {
          setResult({ kind: 'error', key: 'profile.usernameInvalid' });
          return;
        }
        if (problem === 'reserved') {
          setResult({ kind: 'error', key: 'profile.usernameReserved' });
          return;
        }
      }
    }
    setSaving(true);
    try {
      const namesEdited = draft.firstName !== undefined || draft.lastName !== undefined;
      const { error } = await updateProfile({
        ...(namesEdited && { firstName: details.firstName.trim(), lastName: details.lastName.trim() }),
        ...(draft.username !== undefined && { username: normalizedUsername }),
      });
      if (error) setResult({ kind: 'error', key: error instanceof LocalizedError ? error.messageKey : 'profile.failed' });
      else {
        setDraft({});
        setAvailability(null);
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
          {profile.email && <p className="wrap-anywhere text-sm text-slatefine">{profile.email}</p>}
          {profile.phone && (
            <p className="font-mono text-sm text-slatefine">{formatUzPhoneDisplay(profile.phone)}</p>
          )}
          {!profile.email && !profile.phone && profile.username && (
            <p className="text-sm text-slatefine">@{profile.username}</p>
          )}
          {connectedProviders.length > 0 && (
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5" aria-label={t('profile.connectedMethods')}>
              {connectedProviders.map((provider) => (
                <span
                  key={provider}
                  className="inline-flex items-center rounded-full border border-hairline bg-paper px-2 py-0.5 text-[11px] font-semibold text-slatefine"
                >
                  {t(providerLabel(provider))}
                </span>
              ))}
            </div>
          )}
          {isDemoMode && <p className="mt-0.5 text-xs font-semibold text-brand-dark">{t('profile.demo')}</p>}
        </div>
      </div>
      <form onSubmit={save} className="space-y-4">
        <fieldset disabled={saving} className="grid min-w-0 gap-3.5 sm:grid-cols-2">
          <label htmlFor="profile-first-name" className="block min-w-0 text-sm font-bold">{t('profile.firstName')}
            <input id="profile-first-name" name="firstName" className="form-input mt-1.5 px-3 font-normal" required maxLength={80} autoComplete="given-name"
              value={details.firstName} onChange={(event) => edit('firstName', event.target.value)} />
          </label>
          <label htmlFor="profile-last-name" className="block min-w-0 text-sm font-bold">{t('profile.lastName')}
            <input id="profile-last-name" name="lastName" className="form-input mt-1.5 px-3 font-normal" maxLength={80} autoComplete="family-name"
              value={details.lastName} onChange={(event) => edit('lastName', event.target.value)} />
          </label>
          <div className="min-w-0 sm:col-span-2">
            <label htmlFor="profile-username" className="block text-sm font-bold">
              {t('profile.username')}
              {usernameRequired && <span aria-hidden="true" className="ml-0.5 text-coral">*</span>}
            </label>
            <input id="profile-username" name="username" className="form-input mt-1.5 px-3" required={usernameRequired} maxLength={USERNAME_MAX + 1} autoComplete="username"
              autoCapitalize="none" spellCheck={false}
              aria-describedby={usernameStatus ? 'profile-username-status profile-username-hint' : 'profile-username-hint'}
              aria-invalid={usernameStatus?.kind === 'error' || usernameSubmitError}
              value={details.username ?? ''} onChange={(event) => edit('username', event.target.value)} />
            {usernameStatus && (
              <p
                id="profile-username-status"
                role="status"
                aria-live="polite"
                className={
                  usernameStatus.kind === 'error'
                    ? 'mt-1.5 text-xs font-semibold text-coral'
                    : usernameStatus.kind === 'available'
                      ? 'mt-1.5 text-xs font-semibold text-emerald-600 dark:text-emerald-400'
                      : 'mt-1.5 text-xs font-semibold text-slatefine'
                }
              >
                {t(usernameStatus.key)}
              </p>
            )}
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
  const { t } = useTranslation();
  const level = course ? learner?.courseLevels?.[course.id] : undefined;
  const cefr = course ? learner?.placementCefrByCourse?.[course.id] : undefined;

  return (
    <section className={sectionClass} aria-labelledby="profile-learning">
      <SectionHeading id="profile-learning" icon={BookOpen} title={t('profile.learning')} />
      <dl className="divide-y divide-hairline rounded-xl border border-hairline bg-sand/65 px-3">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2.5">
          <div className="min-w-0">
            <dt className="text-xs font-semibold text-slatefine">{t('profile.currentSubject')}</dt>
            <dd className="wrap-break-word text-sm font-bold">{course ? getLocalizedCourseTitle(course, t) : t('profile.noSubject')}</dd>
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
          <select id="profile-goal" name="goal" className="form-input mt-1.5 px-3 font-normal" value={goal}
            onChange={(event) => { setDraft({ goal: event.target.value as OnboardingGoal, dailyMinutes }); setResult(null); }}>
            {Object.entries(goals).map(([value, key]) => <option key={value} value={value}>{t(key)}</option>)}
          </select>
        </div>
        <div className="min-w-0">
          <label htmlFor="profile-daily-minutes" className="block text-sm font-bold">{t('courses.dailyTime')}</label>
          <select id="profile-daily-minutes" name="dailyMinutes" className="form-input mt-1.5 px-3 font-normal" value={dailyMinutes}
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
  const { t } = useTranslation();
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
            <h3 className="wrap-break-word text-sm font-bold">{course ? getLocalizedCourseTitle(course, t) : t('profile.noSubject')}</h3>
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

function AccountSettings({ onSignOut, onReplayTour, onOpenHelp }: Pick<ProfileViewProps, 'onSignOut' | 'onReplayTour' | 'onOpenHelp'>) {
  const { t } = useTranslation();
  const { profile, session, signOut, deleteAccount, resetPassword, isDemoMode } = useAuth();
  const [securityStatus, setSecurityStatus] = useState('');
  const [securityError, setSecurityError] = useState('');
  const [securityAction, setSecurityAction] = useState<'email' | 'exit' | 'delete' | null>(null);
  const [confirmExit, setConfirmExit] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteConfirmed, setDeleteConfirmed] = useState(false);
  const [deleteError, setDeleteError] = useState('');
  const [devicesOpen, setDevicesOpen] = useState(false);
  const isAdmin = isStaffRole(profile?.role);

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

  const openDeleteModal = () => {
    setDeleteConfirmed(false);
    setDeleteError('');
    setConfirmDelete(true);
  };

  const confirmAccountDeletion = async () => {
    if (!deleteConfirmed || securityAction !== null) return;
    setDeleteError('');
    setSecurityStatus('');
    setSecurityError('');
    setSecurityAction('delete');
    try {
      const { error } = await deleteAccount();
      if (error) {
        setDeleteError(error instanceof LocalizedError ? t(error.messageKey) : t('profile.deleteAccountFailed'));
        return;
      }
      setConfirmDelete(false);
      onSignOut();
    } catch {
      setDeleteError(t('profile.deleteAccountFailed'));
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
              {Boolean(profile?.email) && (
                <Button variant="outline" size="sm" isLoading={securityAction === 'email'} disabled={securityAction !== null}
                  onClick={() => void requestRecovery()} leftIcon={<KeyRound aria-hidden="true" className="size-4" />}>
                  {t('profile.password')}
                </Button>
              )}
              <Button variant="outline" size="sm" disabled={securityAction !== null} onClick={() => setDevicesOpen(true)}
                leftIcon={<MonitorSmartphone aria-hidden="true" className="size-4" />}>
                {t('profile.devices')}
              </Button>
              <Button variant="outline" size="sm" disabled={securityAction !== null} onClick={() => setConfirmExit(true)}>
                {t('profile.logoutAll')}
              </Button>
              <Button
                variant="danger"
                size="sm"
                disabled={securityAction !== null}
                onClick={openDeleteModal}
                leftIcon={<Trash2 aria-hidden="true" className="size-4" />}
              >
                {t('profile.deleteAccount')}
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

      {(onReplayTour || onOpenHelp) && (
        <div className="border-t border-hairline pt-3">
          {onReplayTour && (
            <Button variant="ghost" size="sm" onClick={onReplayTour}
              leftIcon={<Compass aria-hidden="true" className="size-4" />}
              rightIcon={<ChevronRight aria-hidden="true" className="size-4" />}>
              {t('tour.replayFromProfile')}
            </Button>
          )}
          {onOpenHelp && (
            <Button variant="ghost" size="sm" onClick={onOpenHelp}
              leftIcon={<HelpCircle aria-hidden="true" className="size-4" />}
              rightIcon={<ChevronRight aria-hidden="true" className="size-4" />}>
              {t('help.title')}
            </Button>
          )}
        </div>
      )}

      <DeviceSessionsDialog isOpen={devicesOpen} onClose={() => setDevicesOpen(false)} />

      <Modal isOpen={confirmExit} title={t('profile.logoutAllConfirm')} maxWidth="sm"
        dismissable={securityAction !== 'exit'} onClose={() => setConfirmExit(false)}>
        <p className="mb-4 text-sm leading-relaxed text-slatefine">{t('profile.logoutAllDescription')}</p>
        <div className="flex flex-wrap justify-end gap-2">
          <Button variant="ghost" disabled={securityAction === 'exit'} onClick={() => setConfirmExit(false)}>{t('courses.cancel')}</Button>
          <Button variant="danger" isLoading={securityAction === 'exit'} onClick={() => void exit('global')}>{t('profile.logout')}</Button>
        </div>
      </Modal>

      {!isDemoMode && (
        <Modal
          isOpen={confirmDelete}
          title={t('profile.deleteAccountTitle')}
          maxWidth="sm"
          dismissable={securityAction !== 'delete'}
          onClose={() => {
            if (securityAction !== 'delete') setConfirmDelete(false);
          }}
        >
          <div className="space-y-4">
            <p id="profile-delete-warning" className="text-sm leading-relaxed text-slatefine">
              {t('profile.deleteAccountWarning')}
            </p>
            <label
              htmlFor="profile-delete-confirm-checkbox"
              className="flex min-h-11 cursor-pointer items-start gap-3 rounded-xl border border-coral/30 bg-coral/5 p-3 text-sm font-semibold text-ink"
            >
              <input
                id="profile-delete-confirm-checkbox"
                type="checkbox"
                checked={deleteConfirmed}
                disabled={securityAction === 'delete'}
                aria-describedby="profile-delete-warning"
                className="mt-0.5 size-5 shrink-0 accent-coral"
                onChange={(event) => setDeleteConfirmed(event.target.checked)}
              />
              <span>{t('profile.deleteAccountCheckbox')}</span>
            </label>
            <Feedback error={deleteError} status="" />
            <div className="flex flex-wrap justify-end gap-2">
              <Button
                variant="ghost"
                disabled={securityAction === 'delete'}
                onClick={() => setConfirmDelete(false)}
              >
                {t('courses.cancel')}
              </Button>
              <Button
                variant="danger"
                disabled={!deleteConfirmed || securityAction !== null}
                isLoading={securityAction === 'delete'}
                onClick={() => void confirmAccountDeletion()}
              >
                {t('profile.deleteAccountConfirmAction')}
              </Button>
            </div>
          </div>
        </Modal>
      )}
    </section>
  );
}

const accountColumn = 'min-w-0 space-y-3 border-t border-hairline pt-4 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-5';

function AppearancePreferences() {
  const { t } = useTranslation();
  const { theme, language, setTheme, setLanguage } = usePreferences();
  const [changingLanguage, setChangingLanguage] = useState(false);
  const [failed, setFailed] = useState(false);

  const changeLanguage = async (next: Language) => {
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
          <select id="profile-language" name="language" className="form-input mt-1.5 px-3 font-normal" value={language} disabled={changingLanguage}
            onChange={(event) => {
              const v = event.target.value;
              void changeLanguage(v === 'ru' || v === 'en' ? v : 'uz');
            }}>
            <option value="uz">Özbekça</option>
            <option value="ru">Русский</option>
            <option value="en">English</option>
          </select>
        </div>
        <div className="min-w-0">
          <label className="block text-sm font-bold" htmlFor="profile-theme">{t('profile.theme')}</label>
          <select id="profile-theme" name="theme" className="form-input mt-1.5 px-3 font-normal" value={theme}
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
    void supabaseLearnerRepository.getLearningReminders().then(
      (value) => { if (active) setEnabled(value); },
      () => { if (active) setError('profile.reminderLoadFailed'); },
    );
    return () => { active = false; };
  }, [retry]);

  const toggle = async (next: boolean) => {
    setSaving(true);
    setError(null);
    try {
      setEnabled(await supabaseLearnerRepository.setLearningReminders(next));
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
        <label htmlFor="profile-daily-reminder" className="flex min-h-11 w-fit cursor-pointer items-center gap-3 text-sm font-bold">
          <input
            id="profile-daily-reminder"
            name="dailyReminder"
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
    const sync = () => void getWebPushStatus(accountId).then(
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
      if (next === 'enable') await enableWebPush(accountId, language);
      else if (next === 'disable') await disableWebPush(accountId);
      else {
        await testWebPush(accountId);
        setTestSent(true);
      }
    } catch {
      setError(true);
    } finally {
      setStatus(await getWebPushStatus(accountId).catch(() => 'unsupported' as const));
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
  if (error) return <p role="alert" className="rounded-xl border border-coral/25 bg-coral/10 px-3 py-2 text-sm font-semibold text-ink">{error}</p>;
  if (status) return <p role="status" className="rounded-xl border border-brand/20 bg-brand/10 px-3 py-2 text-sm font-semibold text-brand-dark">{status}</p>;
  return null;
}
