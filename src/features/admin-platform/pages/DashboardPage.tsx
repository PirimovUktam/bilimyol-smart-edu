import { useCallback, useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Activity, ArrowRight, AtSign, Bell, BookCheck, BookOpen, Calendar, ClipboardCheck, Clock,
  FolderKanban, GraduationCap, Hourglass, Library, Megaphone, PlayCircle, RefreshCw, Send,
  ShieldCheck, Timer, UserCheck, UserPlus, Users, Wallet,
} from 'lucide-react';
import { useAuth } from '@/core/context/AuthContext';
import { adminPlatformService } from '../adminPlatformService';
import { cn } from '../cn';
import { DonutChart, LineChart } from '../components/charts';
import { KpiCard, Panel, Pill, Segmented, SkeletonRows, StateBlock, TrendBadge, UserAvatar } from '../components/ui';
import { displayName, formatDay, formatDuration, formatNumber, formatRelative, platformDate } from '../format';
import { AUDIENCE_LABELS, BROADCAST_KIND_LABELS, EVENT_LABELS, adminErrorMessage } from '../i18n';
import type { AdminPageProps } from '../pageProps';
import type { ActivityEventType, ActivitySeries, AdminUserRow, BroadcastRow, Bucket, GroupRow, Paged, SubjectPopularity } from '../types';
import { useAsync } from '../useAsync';
import {
  MAX_RANGE_DAYS, SERIES_DEFS, SUBJECT_RANK_LABELS,
  activityPreset, autoBucket, buildDashboardKpis, buildTodayCounters, donutSlices,
  formatClock, formatRange, greetingName, hasSubjectActivity, presetRange, rankSubjects,
  seriesHasData, seriesPoints, seriesTotals, sliceColor, subjectRows, totalSubjectSeconds,
  validateRange,
  type ActivityMode, type DashboardKpiId, type DateRange, type SeriesKey, type SubjectRank,
} from './analyticsModel';

const OVERVIEW_PERIODS = [
  { value: '7', label: '7 kun' },
  { value: '30', label: '30 kun' },
  { value: '90', label: '90 kun' },
];

const ACTIVITY_MODES: { value: ActivityMode; label: string }[] = [
  { value: 'day', label: 'Kunlik' },
  { value: 'week', label: 'Haftalik' },
  { value: 'month', label: 'Oylik' },
  { value: 'custom', label: 'Custom' },
];

const SUBJECT_RANKS: { value: SubjectRank; label: string }[] = [
  { value: 'learners', label: SUBJECT_RANK_LABELS.learners },
  { value: 'seconds', label: SUBJECT_RANK_LABELS.seconds },
  { value: 'lessons', label: SUBJECT_RANK_LABELS.lessons },
];

const CHART_SERIES_KEYS: Exclude<SeriesKey, 'new_users'>[] = ['active_users', 'lessons_completed', 'active_seconds'];

const KPI_ICONS: Record<DashboardKpiId, ReactNode> = {
  students: <Users aria-hidden="true" className="size-[18px]" />,
  dau: <UserCheck aria-hidden="true" className="size-[18px]" />,
  mau: <Activity aria-hidden="true" className="size-[18px]" />,
  today_usage: <Clock aria-hidden="true" className="size-[18px]" />,
  total_usage: <Timer aria-hidden="true" className="size-[18px]" />,
  avg_session: <Hourglass aria-hidden="true" className="size-[18px]" />,
  courses: <Library aria-hidden="true" className="size-[18px]" />,
  lessons: <BookOpen aria-hidden="true" className="size-[18px]" />,
  groups: <FolderKanban aria-hidden="true" className="size-[18px]" />,
};

const EVENT_ICONS: Record<ActivityEventType, ReactNode> = {
  signup: <UserPlus aria-hidden="true" className="size-3.5 text-brand" />,
  lesson_started: <PlayCircle aria-hidden="true" className="size-3.5 text-sky-600 dark:text-sky-400" />,
  lesson_completed: <BookCheck aria-hidden="true" className="size-3.5 text-emerald-600 dark:text-emerald-400" />,
  group_created: <FolderKanban aria-hidden="true" className="size-3.5 text-violet-600 dark:text-violet-400" />,
  assignment_created: <ClipboardCheck aria-hidden="true" className="size-3.5 text-amber-600 dark:text-amber-400" />,
  broadcast_sent: <Megaphone aria-hidden="true" className="size-3.5 text-brand" />,
};

const BROADCAST_TONE = {
  news: 'sky',
  announcement: 'brand',
  course_update: 'green',
  system: 'slate',
  warning: 'amber',
} as const;

export default function DashboardPage({ can, navigate }: AdminPageProps) {
  const { profile } = useAuth();
  const today = useMemo(() => platformDate(), []);
  const customFromId = useId();
  const customToId = useId();

  // Top period state
  const [days, setDays] = useState<7 | 30 | 90>(30);
  const periodRange = useMemo(() => presetRange(days, today), [days, today]);

  // Activity chart state
  const [activityMode, setActivityMode] = useState<ActivityMode>('day');
  const [customDraft, setCustomDraft] = useState<DateRange>(() => presetRange(30, today));
  const [appliedCustom, setAppliedCustom] = useState<DateRange>(() => presetRange(30, today));
  const [customError, setCustomError] = useState<string | null>(null);
  const [visibleSeries, setVisibleSeries] = useState<Exclude<SeriesKey, 'new_users'>[]>([
    'active_users', 'lessons_completed', 'active_seconds',
  ]);

  // Subject popularity sort state
  const [subjectRank, setSubjectRank] = useState<SubjectRank>('learners');

  const activityQuery = useMemo<{ range: DateRange; bucket: Bucket }>(() => {
    if (activityMode === 'custom') {
      return { range: appliedCustom, bucket: autoBucket(appliedCustom) };
    }
    return activityPreset(activityMode, today);
  }, [activityMode, appliedCustom, today]);

  const canAnalytics = can('analytics.view');
  const canUsers = can('users.view');
  const canGroups = can('groups.view');
  const canNotifications = can('notifications.view');

  // Independent RPC loaders so one failure never blanks the dashboard
  const overview = useAsync(() => adminPlatformService.dashboardOverview(days), [days]);

  const activity = useAsync<ActivitySeries | null>(
    () => (canAnalytics
      ? adminPlatformService.activitySeries(activityQuery.range.from, activityQuery.range.to, activityQuery.bucket)
      : Promise.resolve(null)),
    [canAnalytics, activityQuery.range.from, activityQuery.range.to, activityQuery.bucket],
  );

  const popularity = useAsync<SubjectPopularity | null>(
    () => (canAnalytics
      ? adminPlatformService.subjectPopularity(periodRange.from, periodRange.to)
      : Promise.resolve(null)),
    [canAnalytics, periodRange.from, periodRange.to],
  );

  const recentUsers = useAsync<Paged<AdminUserRow> | null>(
    () => (canUsers
      ? adminPlatformService.listUsers({ role: 'student', sort: 'created_at', desc: true, limit: 6 })
      : Promise.resolve(null)),
    [canUsers],
  );

  const todayFeed = useAsync(() => adminPlatformService.todayActivity(), []);

  const topGroups = useAsync<GroupRow[] | null>(
    () => (canGroups ? adminPlatformService.listGroups({ status: 'active' }) : Promise.resolve(null)),
    [canGroups],
  );

  const recentBroadcasts = useAsync<Paged<BroadcastRow> | null>(
    () => (canNotifications ? adminPlatformService.listBroadcasts(3, 0) : Promise.resolve(null)),
    [canNotifications],
  );

  // Honest 60s polling for Today's Activity while tab is visible (NOT fake realtime)
  const reloadTodayRef = useRef(todayFeed.reload);
  reloadTodayRef.current = todayFeed.reload;
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const interval = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        reloadTodayRef.current();
      }
    }, 60_000);
    return () => window.clearInterval(interval);
  }, []);

  const refreshAll = useCallback(() => {
    overview.reload();
    todayFeed.reload();
    if (canAnalytics) {
      activity.reload();
      popularity.reload();
    }
    if (canUsers) recentUsers.reload();
    if (canGroups) topGroups.reload();
    if (canNotifications) recentBroadcasts.reload();
  }, [overview, todayFeed, activity, popularity, recentUsers, topGroups, recentBroadcasts, canAnalytics, canUsers, canGroups, canNotifications]);

  const anyRefreshing = overview.loading || activity.loading || popularity.loading || todayFeed.loading;
  const lastUpdatedAt = overview.data?.generated_at ?? todayFeed.data?.generated_at;

  const kpis = useMemo(() => (overview.data ? buildDashboardKpis(overview.data) : []), [overview.data]);
  const chartPoints = useMemo(() => (activity.data ? seriesPoints(activity.data) : []), [activity.data]);
  const chartSeries = useMemo(() => visibleSeries.map((key) => SERIES_DEFS[key]), [visibleSeries]);
  const chartTotals = useMemo(
    () => (activity.data ? seriesTotals(activity.data).filter((t) => t.key !== 'new_users') : []),
    [activity.data],
  );

  const subjectList = useMemo(() => subjectRows(popularity.data?.subjects), [popularity.data]);
  const rankedSubjects = useMemo(() => rankSubjects(subjectList, subjectRank), [subjectList, subjectRank]);
  const slices = useMemo(() => donutSlices(subjectList, 5), [subjectList]);
  const totalStudySeconds = useMemo(() => totalSubjectSeconds(subjectList), [subjectList]);
  const todayCounters = useMemo(() => (todayFeed.data ? buildTodayCounters(todayFeed.data) : []), [todayFeed.data]);

  const toggleSeries = (key: Exclude<SeriesKey, 'new_users'>) => {
    setVisibleSeries((prev) => {
      if (prev.includes(key)) {
        return prev.length > 1 ? prev.filter((k) => k !== key) : prev;
      }
      return CHART_SERIES_KEYS.filter((k) => prev.includes(k) || k === key);
    });
  };

  const applyCustomRange = () => {
    const err = validateRange(customDraft.from, customDraft.to, today, MAX_RANGE_DAYS);
    setCustomError(err);
    if (!err) setAppliedCustom({ ...customDraft });
  };

  const quickActions = useMemo(() => {
    const list: { label: string; icon: ReactNode; primary?: boolean; onClick: () => void }[] = [];
    if (can('groups.manage')) {
      list.push({
        label: 'Guruh / sinf yaratiş',
        icon: <FolderKanban aria-hidden="true" className="size-4" />,
        primary: true,
        onClick: () => navigate('groups', { create: '1' }),
      });
    }
    if (can('groups.view')) {
      list.push({
        label: 'Ustozlarni boşqariş',
        icon: <GraduationCap aria-hidden="true" className="size-4" />,
        onClick: () => navigate('teachers'),
      });
    }
    if (can('notifications.send')) {
      list.push({
        label: 'Bildirişnoma yuboriş',
        icon: <Send aria-hidden="true" className="size-4" />,
        onClick: () => navigate('notifications', { compose: '1' }),
      });
    }
    if (can('users.view')) {
      list.push({
        label: 'Foydalanuvçilar röyxati',
        icon: <Users aria-hidden="true" className="size-4" />,
        onClick: () => navigate('users'),
      });
    }
    if (can('content.manage')) {
      list.push({
        label: 'Kurslar va darslar',
        icon: <Library aria-hidden="true" className="size-4" />,
        onClick: () => navigate('courses'),
      });
    }
    return list;
  }, [can, navigate]);

  return (
    <div className="space-y-5">
      {/* Compact top bar */}
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-hairline bg-paper px-5 py-4 shadow-[0_1px_2px_rgb(15_23_42/0.04)]">
        <div className="min-w-0">
          <h1 className="text-lg font-extrabold tracking-tight text-ink sm:text-xl">
            Xuş kelibsiz, {greetingName(profile)}
          </h1>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slatefine">
            <span className="inline-flex items-center gap-1">
              <Calendar aria-hidden="true" className="size-3.5 text-brand" />
              {formatRange(periodRange)}
            </span>
            <span aria-hidden="true">·</span>
            <span className="tabular-nums">Oxirgi yangilaniş {formatClock(lastUpdatedAt)}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Segmented
            label="Dashboard davri"
            value={String(days)}
            options={OVERVIEW_PERIODS}
            onChange={(v) => setDays(Number(v) as 7 | 30 | 90)}
          />
          <button
            type="button"
            onClick={refreshAll}
            disabled={anyRefreshing}
            className="admin-btn admin-btn-outline"
          >
            <RefreshCw aria-hidden="true" className={cn('size-4', anyRefreshing && 'animate-spin motion-reduce:animate-none')} />
            Yangilaş
          </button>
        </div>
      </section>

      {/* 9 KPI cards */}
      {overview.error && !overview.data ? (
        <Panel>
          <StateBlock
            kind="error"
            compact
            title="Asosiy körsatkiçlar yuklanmadi"
            description={adminErrorMessage(overview.error)}
            onRetry={overview.reload}
          />
        </Panel>
      ) : overview.loading && !overview.data ? (
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3" aria-label="Körsatkiçlar yuklanmoqda">
          {Array.from({ length: 9 }, (_, i) => (
            <div key={i} className="h-[118px] animate-pulse rounded-2xl border border-hairline bg-paper p-4 motion-reduce:animate-none">
              <div className="flex items-center gap-2.5">
                <div className="size-9 rounded-xl bg-sand" />
                <div className="h-3.5 w-36 rounded bg-sand" />
              </div>
              <div className="mt-5 h-7 w-24 rounded bg-sand" />
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
          {kpis.map((kpi) => (
            <KpiCard
              key={kpi.id}
              label={kpi.label}
              value={
                kpi.subLabel && kpi.change === undefined ? (
                  <span className="inline-flex flex-wrap items-baseline gap-1.5">
                    <span>{kpi.value}</span>
                    <span className="text-xs font-semibold text-slatefine">{kpi.subLabel}</span>
                  </span>
                ) : kpi.value
              }
              icon={KPI_ICONS[kpi.id]}
              change={kpi.change}
              changeLabel={kpi.changeLabel}
              spark={kpi.spark}
              tone={kpi.tone}
              hint={kpi.hint}
            />
          ))}
        </div>
      )}

      {/* Middle row: Activity chart + Subject popularity */}
      {canAnalytics && (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
          {/* Öquvçilar faolligi */}
          <Panel
            className="xl:col-span-7"
            title="Öquvçilar faolligi"
            subtitle={formatRange(activityQuery.range)}
            action={
              <Segmented
                label="Faollik oraliği"
                value={activityMode}
                options={ACTIVITY_MODES}
                onChange={(next) => {
                  setActivityMode(next);
                  setCustomError(null);
                }}
              />
            }
          >
            {activityMode === 'custom' && (
              <div className="mb-4 rounded-xl border border-hairline bg-canvas p-3">
                <div className="flex flex-wrap items-end gap-2.5">
                  <div className="min-w-[140px] flex-1">
                    <label htmlFor={customFromId} className="block text-[11px] font-bold text-slatefine">Boşlanğiç sana</label>
                    <input
                      id={customFromId}
                      type="date"
                      max={today}
                      value={customDraft.from}
                      aria-invalid={Boolean(customError)}
                      onChange={(e) => {
                        setCustomDraft((d) => ({ ...d, from: e.target.value }));
                        setCustomError(null);
                      }}
                      className="admin-input mt-1"
                    />
                  </div>
                  <div className="min-w-[140px] flex-1">
                    <label htmlFor={customToId} className="block text-[11px] font-bold text-slatefine">Tugaş sana</label>
                    <input
                      id={customToId}
                      type="date"
                      max={today}
                      value={customDraft.to}
                      aria-invalid={Boolean(customError)}
                      onChange={(e) => {
                        setCustomDraft((d) => ({ ...d, to: e.target.value }));
                        setCustomError(null);
                      }}
                      className="admin-input mt-1"
                    />
                  </div>
                  <button type="button" onClick={applyCustomRange} className="admin-btn admin-btn-primary">
                    Qöllaş
                  </button>
                </div>
                {customError ? (
                  <p role="alert" className="mt-2 text-xs font-semibold text-rose-600">{customError}</p>
                ) : (
                  <p className="mt-1.5 text-[11px] text-slatefine">Maksimal oraliq: {MAX_RANGE_DAYS} kun (Asia/Tashkent).</p>
                )}
              </div>
            )}

            {/* Series toggle chips */}
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Grafik çiziqlari">
                {CHART_SERIES_KEYS.map((key) => {
                  const def = SERIES_DEFS[key];
                  const active = visibleSeries.includes(key);
                  return (
                    <button
                      key={key}
                      type="button"
                      aria-pressed={active}
                      onClick={() => toggleSeries(key)}
                      className={cn(
                        'inline-flex min-h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-bold transition-colors',
                        active
                          ? 'border-brand/30 bg-brand/10 text-ink'
                          : 'border-hairline bg-canvas text-slatefine hover:text-ink',
                      )}
                    >
                      <span aria-hidden="true" className="size-2 rounded-full" style={{ background: def.color, opacity: active ? 1 : 0.4 }} />
                      {def.label}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => navigate('analytics')}
                className="inline-flex items-center gap-1 text-xs font-bold text-brand hover:underline"
              >
                Analitika <ArrowRight aria-hidden="true" className="size-3.5" />
              </button>
            </div>

            {activity.error && !activity.data ? (
              <StateBlock
                kind="error"
                compact
                title="Faollik grafigi yuklanmadi"
                description={adminErrorMessage(activity.error)}
                onRetry={activity.reload}
              />
            ) : activity.loading && !activity.data ? (
              <SkeletonRows rows={5} />
            ) : activity.data ? (
              <>
                <div className="mb-4 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  {chartTotals.map((t) => (
                    <div key={t.key} className="rounded-xl border border-hairline bg-canvas px-3.5 py-2.5" title={`Oldingi teng davr: ${t.previousDisplay}`}>
                      <p className="text-[11px] font-semibold text-slatefine">{t.label}</p>
                      <div className="mt-1 flex flex-wrap items-baseline justify-between gap-1.5">
                        <span className="text-base font-extrabold tabular-nums text-ink">{t.display}</span>
                        <TrendBadge change={t.change} />
                      </div>
                      <p className="mt-0.5 text-[11px] text-faint">Oldingi: {t.previousDisplay}</p>
                    </div>
                  ))}
                </div>

                {seriesHasData(activity.data) ? (
                  <LineChart
                    points={chartPoints}
                    series={chartSeries}
                    height={250}
                    ariaLabel={`Öquvçilar faolligi grafigi (${formatRange(activityQuery.range)})`}
                  />
                ) : (
                  <StateBlock
                    kind="empty"
                    compact
                    title="Faollik ma’lumotlari yöq"
                    description="Tanlangan davrda qayd etilgan faol öquv sessiyalari yoki yakunlangan darslar topilmadi."
                  />
                )}
              </>
            ) : null}
          </Panel>

          {/* Ommabop fanlar */}
          <Panel
            className="xl:col-span-5"
            title="Ommabop fanlar"
            subtitle={`Oxirgi ${days} kun · alohida öqlar böyiça`}
            action={
              <Segmented
                label="Fanlarni saralaş mezoni"
                value={subjectRank}
                options={SUBJECT_RANKS}
                onChange={setSubjectRank}
              />
            }
          >
            {popularity.error && !popularity.data ? (
              <StateBlock
                kind="error"
                compact
                title="Fanlar statistikasi yuklanmadi"
                description={adminErrorMessage(popularity.error)}
                onRetry={popularity.reload}
              />
            ) : popularity.loading && !popularity.data ? (
              <SkeletonRows rows={5} />
            ) : !hasSubjectActivity(subjectList) ? (
              <StateBlock
                kind="empty"
                compact
                title="Fanlar böyiça faollik yöq"
                description={`Oxirgi ${days} kunda fanlar böyiça qayd etilgan öquv vaqti yoki yakunlangan dars topilmadi.`}
              />
            ) : (
              <div className="space-y-4">
                <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center">
                  <DonutChart
                    slices={slices}
                    centerValue={formatDuration(totalStudySeconds)}
                    centerLabel="Jami faol vaqt"
                    size={164}
                    ariaLabel="Ommabop fanlarning faol vaqt böyiça uluşi"
                  />
                  <div className="w-full min-w-0 flex-1 space-y-2">
                    {slices.map((s) => {
                      const pct = totalStudySeconds > 0 ? Math.round((s.value / totalStudySeconds) * 1000) / 10 : 0;
                      return (
                        <div key={s.key} className="flex items-center justify-between gap-2 text-xs">
                          <span className="flex min-w-0 items-center gap-2 font-semibold text-ink">
                            <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ background: s.color }} />
                            <span className="truncate">{s.label}</span>
                          </span>
                          <span className="shrink-0 font-bold tabular-nums text-slatefine">{pct}%</span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="admin-table-wrap">
                  <table className="admin-table admin-table-responsive">
                    <thead>
                      <tr>
                        <th>Fan</th>
                        <th className="num">Öquvçi</th>
                        <th className="num">Vaqt</th>
                        <th className="num">Dars</th>
                        <th className="num">Uluş</th>
                        <th className="num">Ösiş</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rankedSubjects.slice(0, 6).map((row) => (
                        <tr key={row.course_id}>
                          <td data-primary="">
                            <div className="flex items-center gap-2">
                              <span
                                aria-hidden="true"
                                className="size-2 shrink-0 rounded-full"
                                style={{ background: sliceColor(slices, row.course_id) }}
                              />
                              <span className="truncate font-bold text-ink">{row.title}</span>
                            </div>
                          </td>
                          <td data-label="Öquvçi" className="num font-semibold text-ink">{formatNumber(row.learners)}</td>
                          <td data-label="Vaqt" className="num text-slatefine">{formatDuration(row.active_seconds)}</td>
                          <td data-label="Dars" className="num text-slatefine">{formatNumber(row.lessons_completed)}</td>
                          <td data-label="Uluş" className="num font-semibold text-slatefine">{row.share}%</td>
                          <td data-label="Ösiş" className="num">
                            <TrendBadge change={row.learnersChange} />
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </Panel>
        </div>
      )}

      {/* Row 3: Recent signups + Today's activity */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        {canUsers && (
          <Panel
            className="xl:col-span-7"
            title="Sönggi röyxatdan ötgan öquvçilar"
            subtitle="Yangi hisoblar va oxirgi faollik"
            action={
              <button
                type="button"
                onClick={() => navigate('users')}
                className="admin-btn admin-btn-ghost admin-btn-sm text-brand"
              >
                Barçasini köriş <ArrowRight aria-hidden="true" className="size-3.5" />
              </button>
            }
          >
            {recentUsers.error && !recentUsers.data ? (
              <StateBlock
                kind="error"
                compact
                title="Öquvçilar röyxati yuklanmadi"
                description={adminErrorMessage(recentUsers.error)}
                onRetry={recentUsers.reload}
              />
            ) : recentUsers.loading && !recentUsers.data ? (
              <SkeletonRows rows={6} />
            ) : !recentUsers.data?.rows.length ? (
              <StateBlock
                kind="empty"
                compact
                title="Hali öquvçilar yöq"
                description="Röyxatdan ötgan öquvçilar şu yerda körinadi."
              />
            ) : (
              <div className="admin-table-wrap">
                <table className="admin-table admin-table-responsive">
                  <thead>
                    <tr>
                      <th>Öquvçi</th>
                      <th>Username</th>
                      <th>Röyxatdan ötgan</th>
                      <th>Oxirgi faollik</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {recentUsers.data.rows.map((u) => {
                      const name = displayName(u);
                      return (
                        <tr
                          key={u.id}
                          onClick={() => navigate('users', { user: u.id })}
                          className="cursor-pointer"
                        >
                          <td data-primary="">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                navigate('users', { user: u.id });
                              }}
                              className="flex min-w-0 items-center gap-2.5 text-left"
                            >
                              <UserAvatar name={name} url={u.avatar_url} size="sm" />
                              <span className="truncate font-bold text-ink hover:text-brand">{name}</span>
                            </button>
                          </td>
                          <td data-label="Username" className="font-mono text-xs text-slatefine">@{u.username}</td>
                          <td data-label="Röyxatdan ötgan" className="whitespace-nowrap text-xs text-slatefine">
                            {formatDay(u.created_at, true)}
                          </td>
                          <td data-label="Oxirgi faollik" className="whitespace-nowrap text-xs text-slatefine">
                            {formatRelative(u.last_active_at)}
                          </td>
                          <td data-label="Status">
                            {u.account_status === 'active'
                              ? <Pill tone="green" dot>Faol</Pill>
                              : <Pill tone="red" dot>Bloklangan</Pill>}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </Panel>
        )}

        {/* Bugungi faoliyat */}
        <Panel
          className={canUsers ? 'xl:col-span-5' : 'xl:col-span-12'}
          title="Bugungi faoliyat"
          subtitle={todayFeed.data ? `${formatDay(todayFeed.data.date, true)} · Asia/Tashkent` : 'Bugungi kunlik hisobot'}
          action={<Pill tone="slate">Har 60 soniyada yangilanadi</Pill>}
        >
          {todayFeed.error && !todayFeed.data ? (
            <StateBlock
              kind="error"
              compact
              title="Bugungi faoliyat yuklanmadi"
              description={adminErrorMessage(todayFeed.error)}
              onRetry={todayFeed.reload}
            />
          ) : todayFeed.loading && !todayFeed.data ? (
            <SkeletonRows rows={6} />
          ) : todayFeed.data ? (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {todayCounters.map((item) => (
                  <div
                    key={item.key}
                    className={cn(
                      'rounded-xl border border-hairline bg-canvas px-3 py-2.5',
                      item.key === 'subscriptions' && 'col-span-2 sm:col-span-3',
                    )}
                  >
                    <p className="text-[11px] font-semibold text-slatefine">{item.label}</p>
                    {item.available ? (
                      <p className="mt-1 text-lg font-extrabold tabular-nums text-ink">{formatNumber(item.value)}</p>
                    ) : (
                      <div className="mt-1 flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300">
                          <Wallet aria-hidden="true" className="size-3.5" />
                          {item.unavailableLabel}
                        </span>
                        <button
                          type="button"
                          onClick={() => navigate('finance')}
                          className="text-[11px] font-bold text-brand hover:underline"
                        >
                          Moliya
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>

              <div>
                <h3 className="mb-2 text-xs font-bold uppercase tracking-wide text-faint">Sönggi hodisalar</h3>
                {todayFeed.data.events.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-hairline px-3 py-4 text-center text-xs text-slatefine">
                    Bugun hali hodisalar qayd etilmagan.
                  </p>
                ) : (
                  <ul className="max-h-64 space-y-2 overflow-y-auto pr-1">
                    {todayFeed.data.events.slice(0, 12).map((ev, idx) => (
                      <li
                        key={`${ev.type}-${ev.at}-${idx}`}
                        className="flex items-start justify-between gap-2.5 rounded-xl border border-hairline/70 bg-canvas/60 px-3 py-2"
                      >
                        <div className="flex min-w-0 items-start gap-2.5">
                          <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-lg bg-paper ring-1 ring-hairline">
                            {EVENT_ICONS[ev.type]}
                          </span>
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-ink">
                              {EVENT_LABELS[ev.type]}
                              {ev.title ? <span className="font-normal text-slatefine"> — {ev.title}</span> : null}
                            </p>
                            {ev.user && (
                              canUsers ? (
                                <button
                                  type="button"
                                  onClick={() => navigate('users', { user: ev.user!.id })}
                                  className="mt-0.5 text-[11px] font-semibold text-brand hover:underline"
                                >
                                  {displayName(ev.user)} <span className="font-mono text-slatefine">@{ev.user.username}</span>
                                </button>
                              ) : (
                                <p className="mt-0.5 text-[11px] text-slatefine">
                                  {displayName(ev.user)} <span className="font-mono">@{ev.user.username}</span>
                                </p>
                              )
                            )}
                          </div>
                        </div>
                        <time
                          dateTime={ev.at}
                          title={formatRelative(ev.at)}
                          className="shrink-0 text-[11px] font-semibold tabular-nums text-faint"
                        >
                          {formatClock(ev.at)}
                        </time>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          ) : null}
        </Panel>
      </div>

      {/* Supporting panels row */}
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-4">
        {/* Guruhlar va sinflar (B2B) */}
        {canGroups && (
          <Panel
            title="Guruhlar va sinflar (B2B)"
            subtitle="Faol öquv guruhlari"
            action={
              <button
                type="button"
                onClick={() => navigate('groups')}
                className="admin-btn admin-btn-ghost admin-btn-sm text-brand"
              >
                Barçasi <ArrowRight aria-hidden="true" className="size-3.5" />
              </button>
            }
          >
            {topGroups.error && !topGroups.data ? (
              <StateBlock
                kind="error"
                compact
                title="Guruhlar yuklanmadi"
                description={adminErrorMessage(topGroups.error)}
                onRetry={topGroups.reload}
              />
            ) : topGroups.loading && !topGroups.data ? (
              <SkeletonRows rows={3} />
            ) : !topGroups.data?.length ? (
              <StateBlock
                kind="empty"
                compact
                title="Guruhlar hali yaratilmagan"
                description="B2B sinf yoki guruh qöşiş uçun Guruhlar bölimiga öting."
              />
            ) : (
              <ul className="space-y-2.5">
                {topGroups.data.slice(0, 3).map((g) => (
                  <li key={g.id}>
                    <button
                      type="button"
                      onClick={() => navigate('groups', { group: g.id })}
                      className="flex w-full items-start justify-between gap-2 rounded-xl border border-hairline bg-canvas/60 p-3 text-left transition-colors hover:border-brand/40"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate text-sm font-bold text-ink">{g.name}</span>
                          <Pill tone={g.kind === 'class' ? 'brand' : 'sky'}>
                            {g.kind === 'class' ? 'Sinf' : 'Guruh'}
                          </Pill>
                        </div>
                        <p className="mt-0.5 truncate text-xs text-slatefine">
                          {g.organization?.name ?? 'Mustaqil guruh'}
                        </p>
                        <p className="mt-1 text-[11px] text-faint">
                          {g.teachers.length > 0
                            ? `Ustoz: ${g.teachers.map((t) => displayName(t)).join(', ')}`
                            : 'Ustoz biriktirilmagan'}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="text-sm font-extrabold tabular-nums text-ink">{formatNumber(g.students)}</p>
                        <p className="text-[11px] text-faint">öquvçi</p>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        )}

        {/* Tezkor amallar */}
        {quickActions.length > 0 && (
          <Panel title="Tezkor amallar" subtitle="Ruxsatlaringiz böyiça ötişlar">
            <div className="space-y-2">
              {quickActions.map((act) => (
                <button
                  key={act.label}
                  type="button"
                  onClick={act.onClick}
                  className={cn(
                    'admin-btn w-full justify-between',
                    act.primary ? 'admin-btn-primary' : 'admin-btn-outline',
                  )}
                >
                  <span className="flex items-center gap-2">
                    {act.icon}
                    {act.label}
                  </span>
                  <ArrowRight aria-hidden="true" className="size-3.5 opacity-75" />
                </button>
              ))}
            </div>
          </Panel>
        )}

        {/* Username tizimi */}
        <Panel
          title="Username tizimi"
          subtitle="Majburiy noyob identifikator"
          action={<Pill tone="green" dot>Faol</Pill>}
        >
          <div className="space-y-3 text-xs text-slatefine">
            <p className="leading-relaxed">
              Har bir foydalanuvçiga röyxatdan ötişda server tomonidan avtomatik noyob <code className="font-mono text-ink">@username</code> beriladi.
            </p>
            <div className="space-y-1.5 rounded-xl border border-hairline bg-canvas p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
                  <AtSign aria-hidden="true" className="size-3.5 text-brand" /> Format qoidasi
                </span>
                <span className="font-mono text-[11px] text-slatefine">3–24 · a-z, 0-9, _</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
                  <ShieldCheck aria-hidden="true" className="size-3.5 text-emerald-600 dark:text-emerald-400" /> Himoya
                </span>
                <span className="text-[11px] text-slatefine">Band nomlar çeklangan</span>
              </div>
              {overview.data && (
                <div className="flex items-center justify-between gap-2 border-t border-hairline pt-1.5">
                  <span className="font-semibold text-ink">Öquvçilar hisobi</span>
                  <span className="font-bold tabular-nums text-ink">{formatNumber(overview.data.students.total)} (100%)</span>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={() => navigate('settings')}
              className="admin-btn admin-btn-outline w-full justify-between"
            >
              <span>Sozlamalarni köriş</span>
              <ArrowRight aria-hidden="true" className="size-3.5" />
            </button>
          </div>
        </Panel>

        {/* Sönggi bildirişnomalar */}
        {canNotifications && (
          <Panel
            title="Sönggi bildirişnomalar"
            subtitle="Yuborilgan e’lonlar"
            action={
              <button
                type="button"
                onClick={() => navigate('notifications')}
                className="admin-btn admin-btn-ghost admin-btn-sm text-brand"
              >
                Barçasi <ArrowRight aria-hidden="true" className="size-3.5" />
              </button>
            }
          >
            {recentBroadcasts.error && !recentBroadcasts.data ? (
              <StateBlock
                kind="error"
                compact
                title="Bildirişnomalar yuklanmadi"
                description={adminErrorMessage(recentBroadcasts.error)}
                onRetry={recentBroadcasts.reload}
              />
            ) : recentBroadcasts.loading && !recentBroadcasts.data ? (
              <SkeletonRows rows={3} />
            ) : !recentBroadcasts.data?.rows.length ? (
              <StateBlock
                kind="empty"
                compact
                title="Hali xabar yuborilmagan"
                description="Yuborilgan bildirişnomalar tarixi şu yerda körinadi."
              />
            ) : (
              <ul className="space-y-2.5">
                {recentBroadcasts.data.rows.slice(0, 3).map((b) => (
                  <li
                    key={b.id}
                    className="rounded-xl border border-hairline bg-canvas/60 p-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5">
                        <Bell aria-hidden="true" className="size-3.5 shrink-0 text-brand" />
                        <Pill tone={BROADCAST_TONE[b.kind]}>{BROADCAST_KIND_LABELS[b.kind]}</Pill>
                      </span>
                      <span className="shrink-0 text-[11px] text-faint">{formatRelative(b.created_at)}</span>
                    </div>
                    <p className="mt-1.5 line-clamp-1 text-xs font-bold text-ink">{b.title}</p>
                    <p className="mt-0.5 flex items-center justify-between gap-2 text-[11px] text-slatefine">
                      <span className="truncate">{b.audience_name ?? AUDIENCE_LABELS[b.audience_type]}</span>
                      <span className="shrink-0 tabular-nums font-semibold">
                        {formatNumber(b.read)} / {formatNumber(b.recipients)} öqildi
                      </span>
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        )}
      </div>
    </div>
  );
}
