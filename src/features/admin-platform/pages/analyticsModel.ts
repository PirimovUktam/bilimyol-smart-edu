// Pure view-model helpers for Dashboard / Analytics / AI Ustoz pages.
// Everything here maps RPC payloads to what the UI renders, so it is unit
// tested without a DOM. Calendar math follows the platform day (Asia/Tashkent)
// via `platformDate()` / `addDays()` and RPC dates are `YYYY-MM-DD`.

import type {
  ActivitySeries, AiUsage, Bucket, DashboardOverview, SubjectStat, TodayActivity,
} from '../types';
import {
  PLATFORM_TZ, addDays, daysBetween, formatDay, formatDuration, formatNumber, percentChange, safeCsvCell,
} from '../format';
import type { DonutSlice, LinePoint, LineSeries } from '../components/charts';
import { CHART_COLORS } from '../components/chartColors';

// ---------------------------------------------------------------------------
// Date ranges
// ---------------------------------------------------------------------------

export interface DateRange { from: string; to: string }

/** Inclusive day limit accepted by the analytics RPCs (2 years = 732 days). */
export const MAX_RANGE_DAYS = 732;
/** `admin_ai_usage` accepts `p_to - p_from <= 366` (366 inclusive days = leap year). */
export const MAX_AI_RANGE_DAYS = 366;

export function presetRange(days: number, today: string): DateRange {
  return { from: addDays(today, -(Math.max(1, days) - 1)), to: today };
}

export function rangeLength(range: DateRange): number {
  return daysBetween(range.from, range.to) + 1;
}

export function previousRange(range: DateRange): DateRange {
  const n = rangeLength(range);
  return { from: addDays(range.from, -n), to: addDays(range.from, -1) };
}

export function isIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** Validates a custom range; returns an Uzbek error message or `null`. */
export function validateRange(from: string, to: string, today: string, maxDays = MAX_RANGE_DAYS): string | null {
  if (!from || !to) return 'Ikkala sanani ham tanlang.';
  if (!isIsoDate(from) || !isIsoDate(to)) return 'Sana formati notöğri.';
  if (from > to) return 'Boşlanğiç sana tugaş sanasidan keyin bölmasligi kerak.';
  if (to > today) return 'Kelajakdagi sanani tanlab bölmaydi.';
  if (rangeLength({ from, to }) > maxDays) {
    return maxDays >= 730 ? 'Oraliq 2 yildan oşmasligi kerak.' : `Oraliq ${maxDays} kundan oşmasligi kerak.`;
  }
  return null;
}

/** Sensible bucket for an arbitrary range (keeps the chart readable). */
export function autoBucket(range: DateRange): Bucket {
  const n = rangeLength(range);
  if (n <= 62) return 'day';
  if (n <= 366) return 'week';
  return 'month';
}

function weekday(iso: string): number {
  return new Date(`${iso}T00:00:00Z`).getUTCDay();
}

/** Monday of the ISO week containing `iso` (matches Postgres `date_trunc('week')`). */
export function mondayOf(iso: string): string {
  return addDays(iso, -((weekday(iso) + 6) % 7));
}

export function firstOfMonth(iso: string, monthsBack = 0): string {
  const [y, m] = iso.split('-').map(Number);
  const date = new Date(Date.UTC(y, m - 1 - monthsBack, 1));
  return date.toISOString().slice(0, 10);
}

export type ActivityMode = 'day' | 'week' | 'month' | 'custom';

/** Dashboard activity presets: 30 days daily, 12 whole weeks, 12 calendar months. */
export function activityPreset(mode: Exclude<ActivityMode, 'custom'>, today: string): { range: DateRange; bucket: Bucket } {
  if (mode === 'week') return { range: { from: mondayOf(addDays(today, -7 * 11)), to: today }, bucket: 'week' };
  if (mode === 'month') return { range: { from: firstOfMonth(today, 11), to: today }, bucket: 'month' };
  return { range: presetRange(30, today), bucket: 'day' };
}

// ---------------------------------------------------------------------------
// Labels
// ---------------------------------------------------------------------------

const MONTH_SHORT = ['yan', 'fev', 'mar', 'apr', 'may', 'iyn', 'iyl', 'avg', 'sen', 'okt', 'noy', 'dek'];
const MONTH_LONG = ['Yanvar', 'Fevral', 'Mart', 'Aprel', 'May', 'Iyun', 'Iyul', 'Avgust', 'Sentabr', 'Oktabr', 'Noyabr', 'Dekabr'];

export const BUCKET_LABELS: Record<Bucket, string> = { day: 'Kunlik', week: 'Haftalik', month: 'Oylik' };

export function formatRange(range: DateRange): string {
  return `${formatDay(range.from, true)} — ${formatDay(range.to, true)}`;
}

/** Axis + tooltip label for a bucket start, clamped to the requested range. */
export function bucketLabel(start: string, bucket: Bucket, range: DateRange): { label: string; fullLabel: string } {
  if (bucket === 'day') return { label: formatDay(start), fullLabel: formatDay(start, true) };
  const [y, m] = start.split('-').map(Number);
  if (bucket === 'month') {
    const from = start < range.from ? range.from : start;
    const monthEnd = addDays(firstOfMonth(addDays(firstOfMonth(start), 32)), -1);
    const to = monthEnd > range.to ? range.to : monthEnd;
    const partial = from !== start || to !== monthEnd;
    return {
      label: `${MONTH_SHORT[m - 1]} '${String(y).slice(2)}`,
      fullLabel: partial ? `${MONTH_LONG[m - 1]} ${y} (${formatDay(from)} – ${formatDay(to)})` : `${MONTH_LONG[m - 1]} ${y}`,
    };
  }
  const from = start < range.from ? range.from : start;
  const weekEnd = addDays(start, 6);
  const to = weekEnd > range.to ? range.to : weekEnd;
  return { label: formatDay(from), fullLabel: `${formatDay(from)} – ${formatDay(to, true)}` };
}

/** `HH:MM` in the platform timezone. */
export function formatClock(value: string | Date | null | undefined): string {
  if (!value) return '—';
  const date = typeof value === 'string' ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('en-GB', { timeZone: PLATFORM_TZ, hour: '2-digit', minute: '2-digit', hour12: false }).format(date);
}

// ---------------------------------------------------------------------------
// Activity series
// ---------------------------------------------------------------------------

export type SeriesKey = 'active_users' | 'lessons_completed' | 'active_seconds' | 'new_users';

export const CHART_PALETTE = {
  active_users: '#6d5ce8',
  lessons_completed: '#38bdf8',
  active_seconds: '#34d399',
  new_users: '#f59e0b',
} as const;

export const SERIES_DEFS: Record<SeriesKey, LineSeries> = {
  active_users: { key: 'active_users', label: 'Faol öquvçilar', color: CHART_PALETTE.active_users, format: (v) => formatNumber(v) },
  lessons_completed: { key: 'lessons_completed', label: 'Yakunlangan darslar', color: CHART_PALETTE.lessons_completed, format: (v) => formatNumber(v) },
  active_seconds: { key: 'active_seconds', label: 'Foydalaniş vaqti', color: CHART_PALETTE.active_seconds, format: (v) => formatDuration(v) },
  new_users: { key: 'new_users', label: 'Yangi öquvçilar', color: CHART_PALETTE.new_users, format: (v) => formatNumber(v) },
};

export function seriesPoints(series: ActivitySeries): LinePoint[] {
  const range = { from: series.from, to: series.to };
  return (series.points ?? []).map((p) => ({
    ...bucketLabel(p.start, series.bucket, range),
    values: {
      active_users: p.active_users ?? 0,
      lessons_completed: p.lessons_completed ?? 0,
      active_seconds: p.active_seconds ?? 0,
      new_users: p.new_users ?? 0,
    },
  }));
}

export interface TotalModel {
  key: SeriesKey; label: string; value: number; previous: number; change: number | null; display: string; previousDisplay: string;
}

export function seriesTotals(series: ActivitySeries): TotalModel[] {
  const t = series.totals;
  const rows: [SeriesKey, number, number][] = [
    ['active_users', t.active_users, t.prev_active_users],
    ['lessons_completed', t.lessons_completed, t.prev_lessons_completed],
    ['active_seconds', t.active_seconds, t.prev_active_seconds],
    ['new_users', t.new_users, t.prev_new_users],
  ];
  return rows.map(([key, value, previous]) => ({
    key,
    label: SERIES_DEFS[key].label,
    value: value ?? 0,
    previous: previous ?? 0,
    change: percentChange(value ?? 0, previous ?? 0),
    display: SERIES_DEFS[key].format(value ?? 0),
    previousDisplay: SERIES_DEFS[key].format(previous ?? 0),
  }));
}

export function seriesHasData(series: ActivitySeries): boolean {
  return (series.points ?? []).some((p) => p.active_users > 0 || p.active_seconds > 0 || p.lessons_completed > 0 || p.new_users > 0);
}

// ---------------------------------------------------------------------------
// Subject popularity
// ---------------------------------------------------------------------------

export type SubjectRank = 'learners' | 'seconds' | 'lessons';

export const SUBJECT_RANK_LABELS: Record<SubjectRank, string> = { learners: 'Öquvçilar', seconds: 'Vaqt', lessons: 'Darslar' };

export interface SubjectRow extends SubjectStat {
  /** Share of total active time in the range, 0–100 with one decimal. */
  share: number;
  hasActivity: boolean;
  learnersChange: number | null;
  secondsChange: number | null;
  lessonsChange: number | null;
}

export function subjectRows(subjects: SubjectStat[] | null | undefined): SubjectRow[] {
  const list = subjects ?? [];
  const total = list.reduce((sum, s) => sum + (s.active_seconds ?? 0), 0);
  return list.map((s) => ({
    ...s,
    share: total > 0 ? Math.round(((s.active_seconds ?? 0) / total) * 1000) / 10 : 0,
    hasActivity: s.learners > 0 || s.active_seconds > 0 || s.lessons_completed > 0,
    learnersChange: percentChange(s.learners, s.prev_learners),
    secondsChange: percentChange(s.active_seconds, s.prev_active_seconds),
    lessonsChange: percentChange(s.lessons_completed, s.prev_lessons_completed),
  }));
}

export function subjectMetric(row: SubjectStat, by: SubjectRank): number {
  return by === 'learners' ? row.learners : by === 'seconds' ? row.active_seconds : row.lessons_completed;
}

/**
 * Ranks by ONE metric (no blended score). Courses with any activity come
 * first; courses without activity follow, alphabetically.
 */
export function rankSubjects(rows: SubjectRow[], by: SubjectRank): SubjectRow[] {
  return [...rows].sort((a, b) => {
    if (a.hasActivity !== b.hasActivity) return a.hasActivity ? -1 : 1;
    const diff = subjectMetric(b, by) - subjectMetric(a, by);
    if (diff !== 0) return diff;
    return a.title.localeCompare(b.title);
  });
}

export function hasSubjectActivity(rows: SubjectRow[]): boolean {
  return rows.some((r) => r.hasActivity);
}

export function totalSubjectSeconds(rows: SubjectRow[]): number {
  return rows.reduce((sum, r) => sum + (r.active_seconds ?? 0), 0);
}

const DONUT_COLORS = ['#6d5ce8', '#a78bfa', '#38bdf8', '#34d399', '#f59e0b'];
export const OTHER_COLOR = '#94a3b8';

/** Donut slices by active time: top `max` courses + "Boşqalar". */
export function donutSlices(rows: SubjectRow[], max = 5): DonutSlice[] {
  const withTime = [...rows].filter((r) => r.active_seconds > 0).sort((a, b) => b.active_seconds - a.active_seconds);
  const head = withTime.slice(0, max).map((r, i) => ({
    key: r.course_id, label: r.title, value: r.active_seconds, color: DONUT_COLORS[i % DONUT_COLORS.length],
  }));
  const rest = withTime.slice(max).reduce((sum, r) => sum + r.active_seconds, 0);
  return rest > 0 ? [...head, { key: '__other', label: 'Boşqalar', value: rest, color: OTHER_COLOR }] : head;
}

export function sliceColor(slices: DonutSlice[], courseId: string): string {
  return slices.find((s) => s.key === courseId)?.color ?? OTHER_COLOR;
}

export type SubjectSortKey =
  | 'title' | 'learners' | 'prev_learners' | 'learnersChange' | 'active_seconds' | 'prev_active_seconds'
  | 'secondsChange' | 'lessons_completed' | 'prev_lessons_completed' | 'lessonsChange' | 'share' | 'enrolled';

/** Column sort for the analytics table; `null` changes always sort last. */
export function sortSubjectRows(rows: SubjectRow[], key: SubjectSortKey, desc: boolean): SubjectRow[] {
  const dir = desc ? -1 : 1;
  return [...rows].sort((a, b) => {
    if (key === 'title') return a.title.localeCompare(b.title) * dir;
    const av = a[key] as number | null;
    const bv = b[key] as number | null;
    if (av === null && bv === null) return a.title.localeCompare(b.title);
    if (av === null) return 1;
    if (bv === null) return -1;
    if (av !== bv) return (av - bv) * dir;
    return a.title.localeCompare(b.title);
  });
}

// ---------------------------------------------------------------------------
// CSV
// ---------------------------------------------------------------------------

/** Numbers are written raw; text goes through `safeCsvCell` (formula guard) and quoting. */
export function csvCell(value: unknown): string {
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : '';
  const text = safeCsvCell(value);
  return /[",\r\n;]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(header: string[], rows: unknown[][]): string {
  return `\uFEFF${[header, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n')}`;
}

export function subjectsCsv(rows: SubjectRow[]): string {
  const header = [
    'Kurs', 'Fan', 'Faol', 'Faol öquvçilar', 'Oldingi davr öquvçilari', 'Öquvçilar ösişi %',
    'Faol vaqt (soniya)', 'Oldingi davr vaqti (soniya)', 'Vaqt ösişi %',
    'Yakunlangan darslar', 'Oldingi davr darslari', 'Darslar ösişi %', 'Foydalaniş uluşi %', 'Röyxatdagi öquvçilar',
  ];
  return toCsv(header, rows.map((r) => [
    r.title, r.subject, r.is_active ? 'ha' : 'yöq', r.learners, r.prev_learners, r.learnersChange ?? '',
    r.active_seconds, r.prev_active_seconds, r.secondsChange ?? '',
    r.lessons_completed, r.prev_lessons_completed, r.lessonsChange ?? '', r.share, r.enrolled,
  ]));
}

export function seriesCsv(series: ActivitySeries): string {
  const header = ['Davr boşi', 'Faol öquvçilar', 'Yakunlangan darslar', 'Faol vaqt (soniya)', 'Yangi öquvçilar'];
  return toCsv(header, (series.points ?? []).map((p) => [p.start, p.active_users, p.lessons_completed, p.active_seconds, p.new_users]));
}

/** Browser-only: triggers a file download for a CSV string. */
export function downloadCsv(filename: string, csv: string): void {
  if (typeof document === 'undefined') return;
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

// ---------------------------------------------------------------------------
// Dashboard KPIs & Today activity
// ---------------------------------------------------------------------------

export type DashboardKpiId =
  | 'students' | 'dau' | 'mau' | 'today_usage' | 'total_usage'
  | 'avg_session' | 'courses' | 'lessons' | 'groups';

export type KpiTone = 'brand' | 'emerald' | 'sky' | 'amber' | 'rose' | 'violet';

export interface DashboardKpiModel {
  id: DashboardKpiId;
  label: string;
  value: string;
  subLabel?: string;
  change?: number | null;
  changeLabel?: string;
  spark?: number[];
  tone: KpiTone;
  hint: string;
}

/** Maps the authoritative `admin_dashboard_overview` payload into the 9 KPI cards. */
export function buildDashboardKpis(overview: DashboardOverview): DashboardKpiModel[] {
  const days = overview.period.days;
  const spark = overview.spark ?? [];

  return [
    {
      id: 'students',
      label: 'Jami röyxatdan ötgan öquvçilar',
      value: formatNumber(overview.students.total),
      change: percentChange(overview.students.new_period, overview.students.new_prev),
      changeLabel: `+${formatNumber(overview.students.new_period)} (${days} kun)`,
      spark: spark.map((p) => p.signups),
      tone: 'brand',
      hint: `Oxirgi ${days} kunda ${formatNumber(overview.students.new_period)} ta yangi öquvçi (oldingi davrda ${formatNumber(overview.students.new_prev)} ta).`,
    },
    {
      id: 'dau',
      label: 'Bugungi faol öquvçilar (DAU)',
      value: formatNumber(overview.dau.today),
      change: percentChange(overview.dau.today, overview.dau.yesterday),
      changeLabel: `keça ${formatNumber(overview.dau.yesterday)}`,
      spark: spark.map((p) => p.dau),
      tone: 'sky',
      hint: `Bugun (${formatDay(overview.today, true)}, Asia/Tashkent) faol bölgan öquvçilar. Keça: ${formatNumber(overview.dau.yesterday)}.`,
    },
    {
      id: 'mau',
      label: 'Oylik faol öquvçilar (MAU)',
      value: formatNumber(overview.mau.current),
      change: percentChange(overview.mau.current, overview.mau.previous),
      changeLabel: `oldingi 30 kun: ${formatNumber(overview.mau.previous)}`,
      tone: 'violet',
      hint: `Oxirgi 30 kunda kamida bir marta faol bölgan noyob öquvçilar (oldingi 30 kun: ${formatNumber(overview.mau.previous)}).`,
    },
    {
      id: 'today_usage',
      label: 'Bugungi foydalaniş vaqti',
      value: formatDuration(overview.usage.today_seconds),
      change: percentChange(overview.usage.today_seconds, overview.usage.yesterday_seconds),
      changeLabel: `keça ${formatDuration(overview.usage.yesterday_seconds)}`,
      spark: spark.map((p) => p.seconds),
      tone: 'emerald',
      hint: `Bugun faol dars va maşqlarga sarflangan jami vaqt. Keça: ${formatDuration(overview.usage.yesterday_seconds)}.`,
    },
    {
      id: 'total_usage',
      label: 'Jami öquv vaqti',
      value: formatDuration(overview.usage.total_seconds),
      change: percentChange(overview.usage.period_seconds, overview.usage.prev_period_seconds),
      changeLabel: `${days} kun: ${formatDuration(overview.usage.period_seconds)}`,
      tone: 'brand',
      hint: `Butun davr böyiça jami faol öquv vaqti. Oxirgi ${days} kunda: ${formatDuration(overview.usage.period_seconds)} (oldingi davr: ${formatDuration(overview.usage.prev_period_seconds)}).`,
    },
    {
      id: 'avg_session',
      label: 'Örtaça sessiya',
      value: formatDuration(overview.sessions.avg_seconds),
      change: percentChange(overview.sessions.avg_seconds, overview.sessions.prev_avg_seconds),
      changeLabel: `${formatNumber(overview.sessions.count)} sessiya`,
      tone: 'amber',
      hint: `Oxirgi ${days} kundagi ${formatNumber(overview.sessions.count)} ta faol sessiya örtaça davomiyligi (oldingi davr: ${formatDuration(overview.sessions.prev_avg_seconds)}).`,
    },
    {
      id: 'courses',
      label: 'Jami kurslar',
      value: formatNumber(overview.content.courses_active),
      subLabel: `jami ${formatNumber(overview.content.courses_total)} ta`,
      tone: 'violet',
      hint: `Faol kurslar: ${formatNumber(overview.content.courses_active)} / Jami yaratilgan kurslar: ${formatNumber(overview.content.courses_total)}.`,
    },
    {
      id: 'lessons',
      label: 'Jami darslar',
      value: formatNumber(overview.content.lessons_published),
      subLabel: `jami ${formatNumber(overview.content.lessons_total)} ta`,
      change: percentChange(overview.content.lessons_new_period, overview.content.lessons_new_prev),
      changeLabel: `+${formatNumber(overview.content.lessons_new_period)} (${days} kun)`,
      tone: 'amber',
      hint: `Naşr etilgan darslar: ${formatNumber(overview.content.lessons_published)} / Jami: ${formatNumber(overview.content.lessons_total)}. Oxirgi ${days} kunda: +${formatNumber(overview.content.lessons_new_period)}.`,
    },
    {
      id: 'groups',
      label: 'Jami guruhlar va sinflar',
      value: formatNumber(overview.b2b.groups_active),
      subLabel: `${formatNumber(overview.b2b.classes_active)} sinf`,
      change: percentChange(overview.b2b.groups_new_period, overview.b2b.groups_new_prev),
      changeLabel: `${formatNumber(overview.b2b.classes_active)} sinf`,
      tone: 'sky',
      hint: `Faol guruh va sinflar: ${formatNumber(overview.b2b.groups_active)} (şundan ${formatNumber(overview.b2b.classes_active)} ta sinf, ${formatNumber(overview.b2b.organizations)} ta taşkilot, ${formatNumber(overview.b2b.teachers)} ta ustoz).`,
    },
  ];
}

export interface TodayCounterModel {
  key: 'signups' | 'lessons_started' | 'lessons_completed' | 'groups_created' | 'assignments_created' | 'broadcasts_sent' | 'subscriptions';
  label: string;
  value: number | null;
  available: boolean;
  unavailableLabel?: string;
}

export function buildTodayCounters(activity: TodayActivity): TodayCounterModel[] {
  const c = activity.counts;
  return [
    { key: 'signups', label: 'Yangi röyxat', value: c.signups, available: true },
    { key: 'lessons_started', label: 'Boşlangan darslar', value: c.lessons_started, available: true },
    { key: 'lessons_completed', label: 'Yakunlangan darslar', value: c.lessons_completed, available: true },
    { key: 'groups_created', label: 'Yangi guruhlar', value: c.groups_created, available: true },
    { key: 'assignments_created', label: 'Yangi topşiriqlar', value: c.assignments_created, available: true },
    { key: 'broadcasts_sent', label: 'Yuborilgan xabarlar', value: c.broadcasts_sent, available: true },
    {
      key: 'subscriptions',
      label: 'Yangi obunalar',
      value: activity.subscriptions_available ? c.subscriptions : null,
      available: activity.subscriptions_available,
      unavailableLabel: 'Tölov tizimi ulanmagan',
    },
  ];
}

export function greetingName(profile: { firstName?: string | null; username?: string | null } | null | undefined): string {
  const first = profile?.firstName?.trim();
  if (first) return first;
  const username = profile?.username?.trim();
  if (username) return `@${username}`;
  return 'Admin';
}

// ---------------------------------------------------------------------------
// AI Tutor analytics
// ---------------------------------------------------------------------------

export type AiSeriesKey = 'requests' | 'learners' | 'generated_lessons';

export const AI_SERIES_DEFS: Record<AiSeriesKey, LineSeries> = {
  requests: { key: 'requests', label: 'Sörovlar', color: '#6d5ce8', format: (v) => formatNumber(v) },
  learners: { key: 'learners', label: 'Faol öquvçilar', color: '#38bdf8', format: (v) => formatNumber(v) },
  generated_lessons: { key: 'generated_lessons', label: 'Yaratilgan darslar', color: '#34d399', format: (v) => formatNumber(v) },
};

export function aiSeriesPoints(usage: AiUsage): LinePoint[] {
  return (usage.series ?? []).map((p) => ({
    label: formatDay(p.date),
    fullLabel: formatDay(p.date, true),
    values: {
      requests: p.requests ?? 0,
      learners: p.learners ?? 0,
      generated_lessons: p.generated_lessons ?? 0,
    },
  }));
}

export function aiHasData(usage: AiUsage): boolean {
  const t = usage.totals;
  if (t.requests > 0 || t.generated_lessons > 0 || t.learners > 0) return true;
  return (usage.series ?? []).some((p) => p.requests > 0 || p.learners > 0 || p.generated_lessons > 0);
}

export interface AiModelBar {
  key: string;
  label: string;
  value: number;
  color: string;
  meta: string;
}

export function aiModelBars(usage: AiUsage): AiModelBar[] {
  const list = usage.by_model ?? [];
  const total = list.reduce((sum, m) => sum + (m.count ?? 0), 0);
  return list.map((m, i) => {
    const share = total > 0 ? Math.round(((m.count ?? 0) / total) * 1000) / 10 : 0;
    const label = m.model?.trim() || 'Noma’lum model';
    return {
      key: `${label}-${i}`,
      label,
      value: m.count ?? 0,
      color: CHART_COLORS[i % CHART_COLORS.length],
      meta: `${share}%`,
    };
  });
}

export function aiSeriesCsv(usage: AiUsage): string {
  const header = ['Sana', 'Sörovlar', 'Faol öquvçilar', 'Yaratilgan darslar'];
  return toCsv(header, (usage.series ?? []).map((p) => [p.date, p.requests, p.learners, p.generated_lessons]));
}
