import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { percentChange, safeCsvCell } from '@/features/admin-platform/format';
import {
  AI_SERIES_DEFS, MAX_AI_RANGE_DAYS, MAX_RANGE_DAYS, OTHER_COLOR,
  activityPreset, aiHasData, aiModelBars, aiSeriesCsv, aiSeriesPoints,
  autoBucket, bucketLabel, buildDashboardKpis, buildTodayCounters,
  csvCell, donutSlices, firstOfMonth, formatClock, formatRange, greetingName,
  hasSubjectActivity, isIsoDate, mondayOf, presetRange, previousRange,
  rangeLength, rankSubjects, seriesCsv, seriesHasData, seriesPoints,
  seriesTotals, sliceColor, sortSubjectRows, subjectRows, subjectsCsv,
  toCsv, totalSubjectSeconds, validateRange,
} from '@/features/admin-platform/pages/analyticsModel';
import FinancePage from '@/features/admin-platform/pages/FinancePage';
import type {
  ActivitySeries, AdminSessionContext, AiUsage, DashboardOverview, SubjectStat, TodayActivity,
} from '@/features/admin-platform/types';

const backend = vi.hoisted(() => ({
  configured: true,
  demo: false,
  rpc: vi.fn(),
}));

vi.mock('@/core/config/supabase', () => ({
  get isSupabaseConfigured() { return backend.configured; },
  supabase: { rpc: backend.rpc },
}));

vi.mock('@/core/runtime/demoRuntime', () => ({
  isDemoRuntimeActive: () => backend.demo,
}));

import { AdminApiError, adminPlatformService } from '@/features/admin-platform/adminPlatformService';

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const sampleOverview: DashboardOverview = {
  generated_at: '2026-12-14T15:30:00Z', // 20:30 in Asia/Tashkent (UTC+5)
  timezone: 'Asia/Tashkent',
  today: '2026-12-14',
  period: { days: 30, from: '2026-11-15', to: '2026-12-14', prev_from: '2026-10-16', prev_to: '2026-11-14' },
  students: { total: 1240, new_period: 120, new_prev: 100 },
  dau: { today: 310, yesterday: 250 },
  mau: { current: 840, previous: 800 },
  usage: {
    today_seconds: 18_000,
    yesterday_seconds: 12_000,
    total_seconds: 3_600_000,
    period_seconds: 720_000,
    prev_period_seconds: 600_000,
  },
  sessions: { avg_seconds: 1440, prev_avg_seconds: 1200, count: 950, prev_count: 800 },
  content: {
    courses_active: 8,
    courses_total: 10,
    lessons_published: 142,
    lessons_total: 160,
    lessons_new_period: 12,
    lessons_new_prev: 8,
  },
  b2b: {
    groups_active: 24,
    classes_active: 9,
    groups_new_period: 4,
    groups_new_prev: 0,
    organizations: 5,
    teachers: 14,
  },
  spark: [
    { date: '2026-12-12', dau: 210, seconds: 10_000, signups: 6 },
    { date: '2026-12-13', dau: 250, seconds: 12_000, signups: 9 },
    { date: '2026-12-14', dau: 310, seconds: 18_000, signups: 11 },
  ],
};

const sampleSubjects: SubjectStat[] = [
  {
    course_id: 'course_math', title: 'Matematika', subject: 'math', is_active: true,
    learners: 120, active_seconds: 36_000, lessons_completed: 400, enrolled: 250,
    prev_learners: 100, prev_active_seconds: 30_000, prev_lessons_completed: 320,
  },
  {
    course_id: 'course_eng', title: 'Ingliz tili', subject: 'english', is_active: true,
    learners: 150, active_seconds: 18_000, lessons_completed: 250, enrolled: 300,
    prev_learners: 150, prev_active_seconds: 24_000, prev_lessons_completed: 200,
  },
  {
    course_id: 'course_phys', title: 'Fizika', subject: 'physics', is_active: true,
    learners: 80, active_seconds: 6_000, lessons_completed: 510, enrolled: 140,
    prev_learners: 0, prev_active_seconds: 0, prev_lessons_completed: 0,
  },
  {
    course_id: 'course_chem', title: 'Kimyo', subject: 'chemistry', is_active: true,
    learners: 0, active_seconds: 0, lessons_completed: 0, enrolled: 12,
    prev_learners: 0, prev_active_seconds: 0, prev_lessons_completed: 0,
  },
  {
    course_id: 'course_bio', title: 'Biologiya', subject: 'biology', is_active: false,
    learners: 0, active_seconds: 0, lessons_completed: 0, enrolled: 5,
    prev_learners: 2, prev_active_seconds: 300, prev_lessons_completed: 1,
  },
];

const sampleSeries: ActivitySeries = {
  bucket: 'day',
  from: '2026-12-12',
  to: '2026-12-14',
  timezone: 'Asia/Tashkent',
  points: [
    { start: '2026-12-12', active_users: 40, active_seconds: 7200, lessons_completed: 22, new_users: 5 },
    { start: '2026-12-13', active_users: 55, active_seconds: 9000, lessons_completed: 30, new_users: 8 },
    { start: '2026-12-14', active_users: 60, active_seconds: 10800, lessons_completed: 35, new_users: 4 },
  ],
  totals: {
    active_users: 110, prev_active_users: 100,
    active_seconds: 27_000, prev_active_seconds: 18_000,
    lessons_completed: 87, prev_lessons_completed: 87,
    new_users: 17, prev_new_users: 0,
  },
};

const sampleAiUsage: AiUsage = {
  from: '2026-12-01',
  to: '2026-12-03',
  tracking_since: '2026-11-20',
  totals: {
    requests: 420,
    chat_requests: 370,
    lesson_requests: 50,
    learners: 64,
    generated_lessons: 48,
    generated_lessons_total: 180,
  },
  series: [
    { date: '2026-12-01', requests: 120, learners: 30, generated_lessons: 15 },
    { date: '2026-12-02', requests: 140, learners: 34, generated_lessons: 16 },
    { date: '2026-12-03', requests: 160, learners: 40, generated_lessons: 17 },
  ],
  by_model: [
    { model: 'gemini-2.5-flash', count: 36 },
    { model: '', count: 12 },
  ],
  top_learners: [
    { id: 'u1', username: 'aziz_01', name: 'Azizbek Aliyev', requests: 44 },
  ],
};

const sampleToday: TodayActivity = {
  date: '2026-12-14',
  timezone: 'Asia/Tashkent',
  generated_at: '2026-12-14T15:30:00Z',
  counts: {
    signups: 14,
    lessons_started: 88,
    lessons_completed: 61,
    groups_created: 2,
    assignments_created: 5,
    broadcasts_sent: 1,
    subscriptions: null,
  },
  subscriptions_available: false,
  events: [],
};

// ---------------------------------------------------------------------------
// 1. percentChange edge cases
// ---------------------------------------------------------------------------

describe('percentChange edge cases', () => {
  it('computes positive, negative, and flat percentages rounded to 1 decimal', () => {
    expect(percentChange(120, 100)).toBe(20);
    expect(percentChange(75, 100)).toBe(-25);
    expect(percentChange(100, 100)).toBe(0);
    expect(percentChange(1, 3)).toBe(-66.7);
    expect(percentChange(4, 3)).toBe(33.3);
  });

  it('handles zero baseline honestly (0 vs 0 = 0; >0 vs 0 = null; 0 vs >0 = -100)', () => {
    expect(percentChange(0, 0)).toBe(0);
    expect(percentChange(15, 0)).toBeNull();
    expect(percentChange(0, 15)).toBe(-100);
  });

  it('returns null for non-finite inputs', () => {
    expect(percentChange(Number.NaN, 10)).toBeNull();
    expect(percentChange(10, Number.POSITIVE_INFINITY)).toBeNull();
  });
});

// ---------------------------------------------------------------------------
// 2. Dashboard KPI builder & helpers
// ---------------------------------------------------------------------------

describe('buildDashboardKpis & dashboard helpers', () => {
  it('builds all 9 dashboard KPI cards with exact formulas, comparisons, and sparks', () => {
    const kpis = buildDashboardKpis(sampleOverview);
    expect(kpis).toHaveLength(9);
    expect(kpis.map((k) => k.id)).toEqual([
      'students', 'dau', 'mau', 'today_usage', 'total_usage',
      'avg_session', 'courses', 'lessons', 'groups',
    ]);

    const byId = Object.fromEntries(kpis.map((k) => [k.id, k]));

    // 1) Students: new_period vs new_prev = 120 vs 100 (+20%)
    expect(byId.students.change).toBe(20);
    expect(byId.students.spark).toEqual([6, 9, 11]);

    // 2) DAU: today vs yesterday = 310 vs 250 (+24%), spark = dau
    expect(byId.dau.change).toBe(24);
    expect(byId.dau.spark).toEqual([210, 250, 310]);

    // 3) MAU: 840 vs 800 (+5%)
    expect(byId.mau.change).toBe(5);

    // 4) Today usage: 18000s (5 soat) vs 12000s (+50%), spark = seconds
    expect(byId.today_usage.value).toBe('5 soat');
    expect(byId.today_usage.change).toBe(50);
    expect(byId.today_usage.spark).toEqual([10_000, 12_000, 18_000]);

    // 5) Total usage: period 720000 vs prev 600000 (+20%)
    expect(byId.total_usage.change).toBe(20);

    // 6) Avg session: 1440s (24 daq) vs 1200s (+20%)
    expect(byId.avg_session.value).toBe('24 daq');
    expect(byId.avg_session.change).toBe(20);

    // 7) Courses: active count with total in subLabel & hint, no change badge
    expect(byId.courses.value).toBe('8');
    expect(byId.courses.subLabel).toContain('10');
    expect(byId.courses.hint).toContain('10');
    expect(byId.courses.change).toBeUndefined();

    // 8) Lessons: published 142, change 12 vs 8 (+50%)
    expect(byId.lessons.value).toBe('142');
    expect(byId.lessons.change).toBe(50);

    // 9) Groups: active 24, classes_active 9 in subLabel & changeLabel, change 4 vs 0 => null ("yangi")
    expect(byId.groups.value).toBe('24');
    expect(byId.groups.subLabel).toBe('9 sinf');
    expect(byId.groups.changeLabel).toBe('9 sinf');
    expect(byId.groups.change).toBeNull();
  });

  it('builds today counters with honest unavailable subscriptions state', () => {
    const counters = buildTodayCounters(sampleToday);
    expect(counters).toHaveLength(7);
    const subs = counters.find((c) => c.key === 'subscriptions');
    expect(subs).toMatchObject({
      available: false,
      value: null,
      unavailableLabel: 'Tölov tizimi ulanmagan',
    });

    const withBilling = buildTodayCounters({
      ...sampleToday,
      subscriptions_available: true,
      counts: { ...sampleToday.counts, subscriptions: 7 },
    });
    expect(withBilling.find((c) => c.key === 'subscriptions')).toMatchObject({
      available: true,
      value: 7,
    });
  });

  it('formats greeting name and Asia/Tashkent clock cleanly', () => {
    expect(greetingName({ firstName: 'Uktam', username: 'uktam' })).toBe('Uktam');
    expect(greetingName({ firstName: '  ', username: 'uktam' })).toBe('@uktam');
    expect(greetingName(null)).toBe('Admin');
    expect(formatClock('2026-12-14T15:30:00Z')).toBe('20:30');
    expect(formatClock(null)).toBe('—');
    expect(formatClock('not-a-date')).toBe('—');
  });
});

// ---------------------------------------------------------------------------
// 3. Custom date range validation & presets
// ---------------------------------------------------------------------------

describe('date range validation and bucketing', () => {
  const today = '2026-12-14';

  it('validates ISO dates strictly', () => {
    expect(isIsoDate('2026-12-14')).toBe(true);
    expect(isIsoDate('2024-02-29')).toBe(true);
    expect(isIsoDate('2026-02-29')).toBe(false);
    expect(isIsoDate('2026-13-01')).toBe(false);
    expect(isIsoDate('14-12-2026')).toBe(false);
  });

  it('rejects empty, malformed, inverted, future, and over-limit ranges', () => {
    expect(validateRange('', today, today)).toBeTruthy();
    expect(validateRange('2026-02-30', today, today)).toBeTruthy();
    expect(validateRange('2026-12-14', '2026-12-10', today)).toBeTruthy();
    expect(validateRange('2026-12-01', '2026-12-15', today)).toBeTruthy();

    // Exact 732-day boundary accepted; 733 rejected
    const exact732 = presetRange(MAX_RANGE_DAYS, today);
    expect(rangeLength(exact732)).toBe(732);
    expect(validateRange(exact732.from, exact732.to, today, MAX_RANGE_DAYS)).toBeNull();

    const over732 = presetRange(MAX_RANGE_DAYS + 1, today);
    expect(validateRange(over732.from, over732.to, today, MAX_RANGE_DAYS)).toBeTruthy();

    // AI range boundary: 366 accepted, 367 rejected
    const exactAi = presetRange(MAX_AI_RANGE_DAYS, today);
    expect(validateRange(exactAi.from, exactAi.to, today, MAX_AI_RANGE_DAYS)).toBeNull();
    const overAi = presetRange(MAX_AI_RANGE_DAYS + 1, today);
    expect(validateRange(overAi.from, overAi.to, today, MAX_AI_RANGE_DAYS)).toContain('366');
  });

  it('computes presetRange, previousRange, autoBucket, mondayOf, firstOfMonth, activityPreset, and bucketLabel', () => {
    const r30 = presetRange(30, today);
    expect(r30).toEqual({ from: '2026-11-15', to: '2026-12-14' });
    expect(rangeLength(r30)).toBe(30);
    expect(previousRange(r30)).toEqual({ from: '2026-10-16', to: '2026-11-14' });
    expect(rangeLength(previousRange(r30))).toBe(30);

    expect(autoBucket(presetRange(30, today))).toBe('day');
    expect(autoBucket(presetRange(90, today))).toBe('week');
    expect(autoBucket(presetRange(400, today))).toBe('month');

    // 2026-12-14 is Monday
    expect(mondayOf('2026-12-14')).toBe('2026-12-14');
    expect(mondayOf('2026-12-16')).toBe('2026-12-14');
    expect(firstOfMonth('2026-12-14', 0)).toBe('2026-12-01');
    expect(firstOfMonth('2026-12-14', 11)).toBe('2026-01-01');

    expect(activityPreset('day', today).bucket).toBe('day');
    expect(activityPreset('week', today).bucket).toBe('week');
    expect(activityPreset('month', today)).toEqual({
      range: { from: '2026-01-01', to: '2026-12-14' },
      bucket: 'month',
    });

    expect(formatRange(r30)).toContain('2026');
    expect(bucketLabel('2026-12-01', 'month', { from: '2026-12-01', to: '2026-12-14' }).fullLabel).toContain('Dekabr 2026');
    expect(bucketLabel('2026-12-07', 'week', { from: '2026-12-10', to: '2026-12-14' }).fullLabel).toContain('10-dek');
  });
});

// ---------------------------------------------------------------------------
// 4. Activity series & subject popularity ranking on all 3 axes + shares
// ---------------------------------------------------------------------------

describe('series and subject popularity models', () => {
  it('maps activity series points, totals, and detects empty vs populated data', () => {
    const pts = seriesPoints(sampleSeries);
    expect(pts).toHaveLength(3);
    expect(pts[0].values).toEqual({ active_users: 40, lessons_completed: 22, active_seconds: 7200, new_users: 5 });

    const totals = seriesTotals(sampleSeries);
    expect(totals.map((t) => [t.key, t.change])).toEqual([
      ['active_users', 10],
      ['lessons_completed', 0],
      ['active_seconds', 50],
      ['new_users', null],
    ]);

    expect(seriesHasData(sampleSeries)).toBe(true);
    expect(seriesHasData({
      ...sampleSeries,
      points: [{ start: '2026-12-14', active_users: 0, active_seconds: 0, lessons_completed: 0, new_users: 0 }],
    })).toBe(false);
  });

  it('computes subject shares, growth changes, and ranks independently on all 3 axes', () => {
    const rows = subjectRows(sampleSubjects);
    // Total active_seconds = 36000 + 18000 + 6000 = 60000 -> 60%, 30%, 10%, 0%, 0%
    expect(totalSubjectSeconds(rows)).toBe(60_000);
    expect(hasSubjectActivity(rows)).toBe(true);
    expect(rows.map((r) => [r.course_id, r.share])).toEqual([
      ['course_math', 60],
      ['course_eng', 30],
      ['course_phys', 10],
      ['course_chem', 0],
      ['course_bio', 0],
    ]);

    // Learners change: math +20%, eng 0%, phys null (new), bio -100%
    expect(rows[0].learnersChange).toBe(20);
    expect(rows[1].learnersChange).toBe(0);
    expect(rows[2].learnersChange).toBeNull();
    expect(rows[4].learnersChange).toBe(-100);

    // Axis 1: learners -> Ingliz tili (150), Matematika (120), Fizika (80), then inactive alphabetically (Biologiya, Kimyo)
    expect(rankSubjects(rows, 'learners').map((r) => r.course_id)).toEqual([
      'course_eng', 'course_math', 'course_phys', 'course_bio', 'course_chem',
    ]);

    // Axis 2: seconds -> Matematika (36000), Ingliz tili (18000), Fizika (6000), Biologiya, Kimyo
    expect(rankSubjects(rows, 'seconds').map((r) => r.course_id)).toEqual([
      'course_math', 'course_eng', 'course_phys', 'course_bio', 'course_chem',
    ]);

    // Axis 3: lessons -> Fizika (510), Matematika (400), Ingliz tili (250), Biologiya, Kimyo
    expect(rankSubjects(rows, 'lessons').map((r) => r.course_id)).toEqual([
      'course_phys', 'course_math', 'course_eng', 'course_bio', 'course_chem',
    ]);
  });

  it('handles zero total active seconds without NaN shares and builds donut slices with "Boşqalar"', () => {
    const emptyRows = subjectRows(sampleSubjects.slice(3));
    expect(hasSubjectActivity(emptyRows)).toBe(false);
    expect(emptyRows.every((r) => r.share === 0)).toBe(true);
    expect(donutSlices(emptyRows)).toEqual([]);

    const rows = subjectRows(sampleSubjects);
    const twoSlices = donutSlices(rows, 2);
    expect(twoSlices).toHaveLength(3);
    expect(twoSlices[0].key).toBe('course_math');
    expect(twoSlices[1].key).toBe('course_eng');
    expect(twoSlices[2]).toMatchObject({ key: '__other', label: 'Boşqalar', value: 6_000, color: OTHER_COLOR });
    expect(sliceColor(twoSlices, 'course_math')).toBe(twoSlices[0].color);
    expect(sliceColor(twoSlices, 'course_phys')).toBe(OTHER_COLOR);
  });

  it('sorts subject table rows with null percentage changes always placed last', () => {
    const rows = subjectRows(sampleSubjects);
    const desc = sortSubjectRows(rows, 'learnersChange', true);
    const asc = sortSubjectRows(rows, 'learnersChange', false);
    // course_phys has learnersChange = null; must be last in BOTH desc and asc
    expect(desc.at(-1)?.course_id).toBe('course_phys');
    expect(asc.at(-1)?.course_id).toBe('course_phys');
    expect(desc[0].course_id).toBe('course_math'); // +20
    expect(asc[0].course_id).toBe('course_bio'); // -100
  });
});

// ---------------------------------------------------------------------------
// 5. CSV escaping & formula injection protection
// ---------------------------------------------------------------------------

describe('CSV generation and escaping', () => {
  it('guards against spreadsheet formula injection while preserving raw numbers', () => {
    expect(safeCsvCell('=SUM(A1:A5)')).toBe("'=SUM(A1:A5)");
    expect(safeCsvCell('+cmd|calc')).toBe("'+cmd|calc");
    expect(safeCsvCell('-1+1')).toBe("'-1+1");
    expect(safeCsvCell('@evil')).toBe("'@evil");
    expect(csvCell('=HYPERLINK("http://x")')).toBe(`"'=HYPERLINK(""http://x"")"`);
    expect(csvCell('Matematika, 10-sinf')).toBe('"Matematika, 10-sinf"');
    expect(csvCell(-42.5)).toBe('-42.5');
    expect(csvCell(Number.NaN)).toBe('');
  });

  it('generates BOM-prefixed CRLF CSV for series, subjects, and AI usage', () => {
    const raw = toCsv(['A', 'B'], [['=1+1', 10]]);
    expect(raw.startsWith('\uFEFF')).toBe(true);
    expect(raw).toBe("\uFEFFA,B\r\n'=1+1,10");

    const sCsv = seriesCsv(sampleSeries);
    expect(sCsv).toContain('Davr boşi,Faol öquvçilar');
    expect(sCsv).toContain('2026-12-12,40,22,7200,5');

    const subjCsv = subjectsCsv(subjectRows([
      { ...sampleSubjects[0], title: '=Evil, "Math"' },
    ]));
    expect(subjCsv).toContain('Foydalaniş uluşi %');
    expect(subjCsv).toContain(`"'=Evil, ""Math"""`);

    const aCsv = aiSeriesCsv(sampleAiUsage);
    expect(aCsv).toContain('2026-12-01,120,30,15');
  });
});

// ---------------------------------------------------------------------------
// 6. AI Tutor helpers
// ---------------------------------------------------------------------------

describe('AI Tutor view-model helpers', () => {
  it('maps AI series points, model bar shares, and empty detection', () => {
    expect(Object.keys(AI_SERIES_DEFS)).toEqual(['requests', 'learners', 'generated_lessons']);
    const pts = aiSeriesPoints(sampleAiUsage);
    expect(pts).toHaveLength(3);
    expect(pts[2].values).toEqual({ requests: 160, learners: 40, generated_lessons: 17 });
    expect(aiHasData(sampleAiUsage)).toBe(true);

    const bars = aiModelBars(sampleAiUsage);
    expect(bars).toHaveLength(2);
    expect(bars[0]).toMatchObject({ label: 'gemini-2.5-flash', value: 36, meta: '75%' });
    expect(bars[1]).toMatchObject({ label: 'Noma’lum model', value: 12, meta: '25%' });

    const emptyUsage: AiUsage = {
      from: '2026-12-01', to: '2026-12-01', tracking_since: null,
      totals: { requests: 0, chat_requests: 0, lesson_requests: 0, learners: 0, generated_lessons: 0, generated_lessons_total: 0 },
      series: [{ date: '2026-12-01', requests: 0, learners: 0, generated_lessons: 0 }],
      by_model: [], top_learners: [],
    };
    expect(aiHasData(emptyUsage)).toBe(false);
    expect(aiModelBars(emptyUsage)).toEqual([]);
  });
});

// ---------------------------------------------------------------------------
// 7. FinancePage honest empty state SSR check
// ---------------------------------------------------------------------------

describe('FinancePage honest empty state', () => {
  it('renders honest disconnected billing copy without fake monetary figures', () => {
    const ctx: AdminSessionContext = {
      user_id: 'admin-1', role: 'super_admin', is_staff: true,
      permissions: ['dashboard.view'], teacher: null,
    };
    const html = renderToStaticMarkup(
      React.createElement(FinancePage, {
        ctx,
        can: () => true,
        navigate: () => undefined,
        params: new URLSearchParams(),
      }),
    );

    expect(html).toContain('Tölov tizimi ulanmagan');
    expect(html).toContain('Payme');
    expect(html).toContain('Click');
    expect(html).toContain('Uzum');
    expect(html).toContain('Faol obunalar');
    expect(html).toContain('Oylik daromad');
    expect(html).toContain('Tölovlar tarixi');
    expect(html).toContain('Qaytarilgan tölovlar');
    // Must never display fake currency figures
    expect(html).not.toMatch(/\$\s?\d/);
    expect(html).not.toMatch(/\d+\s*s[oö]m/i);
  });
});

// ---------------------------------------------------------------------------
// 8. adminPlatformService RPC calls with mocked supabase.rpc
// ---------------------------------------------------------------------------

describe('adminPlatformService dashboard & analytics RPCs', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    backend.configured = true;
    backend.demo = false;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('calls dashboardOverview with default 30 and custom days', async () => {
    backend.rpc.mockResolvedValue({ data: sampleOverview, error: null });

    const resDefault = await adminPlatformService.dashboardOverview();
    expect(backend.rpc).toHaveBeenCalledWith('admin_dashboard_overview', { p_days: 30 });
    expect(resDefault.students.total).toBe(1240);

    await adminPlatformService.dashboardOverview(90);
    expect(backend.rpc).toHaveBeenCalledWith('admin_dashboard_overview', { p_days: 90 });
  });

  it('calls activitySeries, subjectPopularity, todayActivity, and aiUsage with exact SQL params', async () => {
    backend.rpc.mockResolvedValueOnce({ data: sampleSeries, error: null });
    const series = await adminPlatformService.activitySeries('2026-12-12', '2026-12-14', 'week');
    expect(backend.rpc).toHaveBeenLastCalledWith('admin_activity_series', {
      p_from: '2026-12-12', p_to: '2026-12-14', p_bucket: 'week',
    });
    expect(series.totals.active_users).toBe(110);

    backend.rpc.mockResolvedValueOnce({ data: { from: '2026-11-15', to: '2026-12-14', prev_from: '2026-10-16', prev_to: '2026-11-14', subjects: sampleSubjects }, error: null });
    const pop = await adminPlatformService.subjectPopularity('2026-11-15', '2026-12-14');
    expect(backend.rpc).toHaveBeenLastCalledWith('admin_subject_popularity', {
      p_from: '2026-11-15', p_to: '2026-12-14',
    });
    expect(pop.subjects).toHaveLength(5);

    backend.rpc.mockResolvedValueOnce({ data: sampleToday, error: null });
    const todayRes = await adminPlatformService.todayActivity();
    expect(backend.rpc).toHaveBeenLastCalledWith('admin_today_activity', {});
    expect(todayRes.subscriptions_available).toBe(false);

    backend.rpc.mockResolvedValueOnce({ data: sampleAiUsage, error: null });
    const aiRes = await adminPlatformService.aiUsage('2026-12-01', '2026-12-03');
    expect(backend.rpc).toHaveBeenLastCalledWith('admin_ai_usage', {
      p_from: '2026-12-01', p_to: '2026-12-03',
    });
    expect(aiRes.totals.requests).toBe(420);
  });

  it('maps RPC errors to typed AdminApiError codes and rejects when backend unavailable or demo active', async () => {
    backend.rpc.mockResolvedValueOnce({ data: null, error: { message: 'forbidden', code: '42501' } });
    await expect(adminPlatformService.dashboardOverview(30)).rejects.toMatchObject({
      name: 'AdminApiError',
      code: 'forbidden',
    });

    backend.rpc.mockResolvedValueOnce({ data: null, error: { message: 'invalid_input:range_too_long', code: '22023' } });
    await expect(adminPlatformService.activitySeries('2020-01-01', '2026-12-14', 'month')).rejects.toMatchObject({
      code: 'invalid_input:range_too_long',
    });

    backend.rpc.mockResolvedValueOnce({ data: null, error: { message: 'Could not find function', code: 'PGRST202' } });
    await expect(adminPlatformService.aiUsage('2026-12-01', '2026-12-03')).rejects.toMatchObject({
      code: 'not_deployed',
    });

    backend.configured = false;
    await expect(adminPlatformService.todayActivity()).rejects.toBeInstanceOf(AdminApiError);
    await expect(adminPlatformService.todayActivity()).rejects.toMatchObject({ code: 'unavailable' });

    backend.configured = true;
    backend.demo = true;
    await expect(adminPlatformService.dashboardOverview(7)).rejects.toMatchObject({ code: 'unavailable' });
    expect(backend.rpc).toHaveBeenCalledTimes(3);
  });
});
