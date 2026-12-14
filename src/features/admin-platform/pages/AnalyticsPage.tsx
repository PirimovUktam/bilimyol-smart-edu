import { useCallback, useId, useMemo, useState } from 'react';
import {
  ArrowDown, ArrowUp, ArrowUpDown, Calendar, Download, Info, RefreshCw,
} from 'lucide-react';
import { adminPlatformService } from '../adminPlatformService';
import { cn } from '../cn';
import { DonutChart, LineChart } from '../components/charts';
import { PageTitle, Panel, Pill, Segmented, SkeletonRows, StateBlock, TrendBadge } from '../components/ui';
import { formatDuration, formatNumber, platformDate } from '../format';
import { adminErrorMessage } from '../i18n';
import type { AdminPageProps } from '../pageProps';
import type { Bucket } from '../types';
import { useAsync } from '../useAsync';
import {
  BUCKET_LABELS, MAX_RANGE_DAYS, SERIES_DEFS,
  autoBucket, donutSlices, downloadCsv, formatRange, hasSubjectActivity,
  presetRange, previousRange, rangeLength, seriesCsv, seriesHasData, seriesPoints,
  seriesTotals, sliceColor, sortSubjectRows, subjectRows, subjectsCsv, totalSubjectSeconds,
  validateRange,
  type DateRange, type SeriesKey, type SubjectSortKey,
} from './analyticsModel';

type PresetKey = '7' | '30' | '90' | '365' | 'custom';

const RANGE_PRESETS: { value: PresetKey; label: string }[] = [
  { value: '7', label: '7 kun' },
  { value: '30', label: '30 kun' },
  { value: '90', label: '90 kun' },
  { value: '365', label: '365 kun' },
  { value: 'custom', label: 'Custom' },
];

const BUCKET_OPTIONS: { value: Bucket; label: string }[] = [
  { value: 'day', label: BUCKET_LABELS.day },
  { value: 'week', label: BUCKET_LABELS.week },
  { value: 'month', label: BUCKET_LABELS.month },
];

const MAIN_SERIES_KEYS: Exclude<SeriesKey, 'new_users'>[] = ['active_users', 'lessons_completed', 'active_seconds'];

const METHODOLOGY_RULES = [
  {
    title: 'DAU / MAU va vaqt zonasi',
    body: 'Barça kunlik va oylik chegaralar Asia/Tashkent (UTC+5) böyiça hisoblanadi. Faqat student rolidagi hisoblar sanaladi; ustoz va admin harakatlari statistikaga qöşilmaydi.',
  },
  {
    title: 'Faol foydalaniş vaqti (Heartbeat)',
    body: 'Faqat dars yoki maşq oynasi oçiq bölgan va har 5 daqiqadan oşmagan oraliqda tasdiqlangan (heartbeat) vaqt yoziladi. Tizimga kirib qolgan böş sessiyalar (login ≠ öquv vaqti) öquv vaqtiga kiritilmaydi.',
  },
  {
    title: 'Örtaça sessiya davomiyligi',
    body: 'Faol vaqti 0 dan katta bölgan learning_sessions yozuvlarining örtaça qiymati böyiça hisoblanadi.',
  },
  {
    title: 'Fanlar ommabopligi (alohida öqlar)',
    body: 'Fanlar sun’iy umumiy reytingga aralaştirmasdan, 3 ta mustaqil körsatkiç — faol öquvçilar soni, faol vaqt va yakunlangan darslar böyiça alohida körsatiladi.',
  },
  {
    title: 'Ösiş taqqoslaşi',
    body: 'Har bir körsatkiç aynan şu uzunlikdagi oldingi davr bilan soliştiriladi. Oldingi davrda qiymat 0 bölsa, notöğri foiz örniga “yangi” belgisi körsatiladi.',
  },
];

export default function AnalyticsPage(_props: AdminPageProps) {
  const today = useMemo(() => platformDate(), []);
  const fromId = useId();
  const toId = useId();

  const [preset, setPreset] = useState<PresetKey>('30');
  const [bucket, setBucket] = useState<Bucket>('day');
  const [customDraft, setCustomDraft] = useState<DateRange>(() => presetRange(30, today));
  const [appliedCustom, setAppliedCustom] = useState<DateRange>(() => presetRange(30, today));
  const [customError, setCustomError] = useState<string | null>(null);
  const [visibleSeries, setVisibleSeries] = useState<Exclude<SeriesKey, 'new_users'>[]>([
    'active_users', 'lessons_completed', 'active_seconds',
  ]);
  const [sortKey, setSortKey] = useState<SubjectSortKey>('active_seconds');
  const [sortDesc, setSortDesc] = useState(true);

  const range = useMemo<DateRange>(() => {
    if (preset === 'custom') return appliedCustom;
    return presetRange(Number(preset), today);
  }, [preset, appliedCustom, today]);

  const prevRange = useMemo(() => previousRange(range), [range]);

  const series = useAsync(
    () => adminPlatformService.activitySeries(range.from, range.to, bucket),
    [range.from, range.to, bucket],
  );

  const popularity = useAsync(
    () => adminPlatformService.subjectPopularity(range.from, range.to),
    [range.from, range.to],
  );

  const handlePresetChange = (next: PresetKey) => {
    setPreset(next);
    setCustomError(null);
    if (next !== 'custom') {
      const nextRange = presetRange(Number(next), today);
      setBucket(autoBucket(nextRange));
    }
  };

  const applyCustom = () => {
    const err = validateRange(customDraft.from, customDraft.to, today, MAX_RANGE_DAYS);
    setCustomError(err);
    if (!err) {
      setAppliedCustom({ ...customDraft });
      setBucket(autoBucket(customDraft));
    }
  };

  const refreshAll = useCallback(() => {
    series.reload();
    popularity.reload();
  }, [series, popularity]);

  const toggleSeries = (key: Exclude<SeriesKey, 'new_users'>) => {
    setVisibleSeries((prev) => {
      if (prev.includes(key)) {
        return prev.length > 1 ? prev.filter((k) => k !== key) : prev;
      }
      return MAIN_SERIES_KEYS.filter((k) => prev.includes(k) || k === key);
    });
  };

  const toggleSort = (key: SubjectSortKey) => {
    if (sortKey === key) {
      setSortDesc((d) => !d);
    } else {
      setSortKey(key);
      setSortDesc(key !== 'title');
    }
  };

  const points = useMemo(() => (series.data ? seriesPoints(series.data) : []), [series.data]);
  const totals = useMemo(() => (series.data ? seriesTotals(series.data) : []), [series.data]);
  const signupTotal = useMemo(() => totals.find((t) => t.key === 'new_users'), [totals]);
  const activeSeriesDefs = useMemo(() => visibleSeries.map((k) => SERIES_DEFS[k]), [visibleSeries]);
  const hasSignupsData = useMemo(
    () => (series.data?.points ?? []).some((p) => p.new_users > 0),
    [series.data],
  );

  const rows = useMemo(() => subjectRows(popularity.data?.subjects), [popularity.data]);
  const sortedRows = useMemo(() => sortSubjectRows(rows, sortKey, sortDesc), [rows, sortKey, sortDesc]);
  const slices = useMemo(() => donutSlices(rows, 5), [rows]);
  const totalSeconds = useMemo(() => totalSubjectSeconds(rows), [rows]);

  const exportSeriesCsv = () => {
    if (!series.data) return;
    downloadCsv(`bilimyol-faollik-${range.from}-${range.to}-${bucket}.csv`, seriesCsv(series.data));
  };

  const exportSubjectsCsv = () => {
    if (!sortedRows.length) return;
    downloadCsv(`bilimyol-fanlar-${range.from}-${range.to}.csv`, subjectsCsv(sortedRows));
  };

  const sortHeader = (key: SubjectSortKey, label: string, numeric = true) => {
    const active = sortKey === key;
    const Icon = !active ? ArrowUpDown : sortDesc ? ArrowDown : ArrowUp;
    return (
      <th
        aria-sort={active ? (sortDesc ? 'descending' : 'ascending') : 'none'}
        className={numeric ? 'num' : undefined}
      >
        <button
          type="button"
          onClick={() => toggleSort(key)}
          className={cn(
            'inline-flex items-center gap-1 font-bold uppercase tracking-[0.02em] transition-colors hover:text-ink',
            numeric && 'flex-row-reverse',
            active ? 'text-brand' : 'text-faint',
          )}
        >
          <span>{label}</span>
          <Icon aria-hidden="true" className="size-3" />
        </button>
      </th>
    );
  };

  const refreshing = series.loading || popularity.loading;

  return (
    <div className="space-y-5">
      <PageTitle
        title="Analitika"
        description="Tanlangan davr böyiça faollik dinamikasi, yangi öquvçilar va fanlar kesimidagi batafsil tahlil."
        actions={
          <button
            type="button"
            onClick={refreshAll}
            disabled={refreshing}
            className="admin-btn admin-btn-outline"
          >
            <RefreshCw aria-hidden="true" className={cn('size-4', refreshing && 'animate-spin motion-reduce:animate-none')} />
            Yangilaş
          </button>
        }
      />

      {/* Range & bucket filter panel */}
      <Panel bodyClassName="py-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <Segmented
              label="Davr tanlovi"
              value={preset}
              options={RANGE_PRESETS}
              onChange={handlePresetChange}
            />
            <Segmented
              label="Guruhlaş oraliği"
              value={bucket}
              options={BUCKET_OPTIONS}
              onChange={setBucket}
            />
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slatefine">
            <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
              <Calendar aria-hidden="true" className="size-3.5 text-brand" />
              {formatRange(range)} ({rangeLength(range)} kun)
            </span>
            <span className="text-faint">Taqqoslaş: {formatRange(prevRange)}</span>
          </div>
        </div>

        {preset === 'custom' && (
          <div className="mt-3.5 rounded-xl border border-hairline bg-canvas p-3">
            <div className="flex flex-wrap items-end gap-2.5">
              <div className="min-w-[150px] flex-1 sm:max-w-[210px]">
                <label htmlFor={fromId} className="block text-[11px] font-bold text-slatefine">Boşlanğiç sana</label>
                <input
                  id={fromId}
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
              <div className="min-w-[150px] flex-1 sm:max-w-[210px]">
                <label htmlFor={toId} className="block text-[11px] font-bold text-slatefine">Tugaş sana</label>
                <input
                  id={toId}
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
              <button type="button" onClick={applyCustom} className="admin-btn admin-btn-primary">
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
      </Panel>

      {/* Period totals strip */}
      {series.error && !series.data ? (
        <Panel>
          <StateBlock
            kind="error"
            compact
            title="Analitika ma’lumotlari yuklanmadi"
            description={adminErrorMessage(series.error)}
            onRetry={series.reload}
          />
        </Panel>
      ) : series.loading && !series.data ? (
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="h-[96px] animate-pulse rounded-2xl border border-hairline bg-paper p-4 motion-reduce:animate-none" />
          ))}
        </div>
      ) : series.data ? (
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          {totals.map((t) => (
            <article key={t.key} className="rounded-2xl border border-hairline bg-paper p-4 shadow-[0_1px_2px_rgb(15_23_42/0.04)]">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-slatefine">{t.label}</p>
                <span aria-hidden="true" className="size-2.5 rounded-full" style={{ background: SERIES_DEFS[t.key].color }} />
              </div>
              <div className="mt-2 flex flex-wrap items-baseline justify-between gap-2">
                <p className="text-2xl font-extrabold tracking-tight tabular-nums text-ink">{t.display}</p>
                <TrendBadge change={t.change} />
              </div>
              <p className="mt-1 text-[11px] text-faint">Oldingi davr: {t.previousDisplay}</p>
            </article>
          ))}
        </div>
      ) : null}

      {/* Charts row: Main Activity LineChart + Secondary New Signups LineChart */}
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <Panel
          className="xl:col-span-8"
          title="Faollik, yakunlangan darslar va foydalaniş vaqti"
          subtitle={`${BUCKET_LABELS[bucket]} kesim · ${formatRange(range)}`}
          action={
            <button
              type="button"
              onClick={exportSeriesCsv}
              disabled={!series.data?.points?.length}
              className="admin-btn admin-btn-outline admin-btn-sm"
            >
              <Download aria-hidden="true" className="size-3.5" />
              CSV eksport
            </button>
          }
        >
          <div className="mb-4 flex flex-wrap items-center gap-1.5" role="group" aria-label="Grafik çiziqlari">
            {MAIN_SERIES_KEYS.map((key) => {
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

          {series.error && !series.data ? (
            <StateBlock kind="error" compact title="Grafik yuklanmadi" description={adminErrorMessage(series.error)} onRetry={series.reload} />
          ) : series.loading && !series.data ? (
            <SkeletonRows rows={5} />
          ) : series.data && seriesHasData(series.data) ? (
            <LineChart
              points={points}
              series={activeSeriesDefs}
              height={268}
              ariaLabel={`Faollik analitikasi (${formatRange(range)}, ${BUCKET_LABELS[bucket]})`}
            />
          ) : (
            <StateBlock
              kind="empty"
              compact
              title="Tanlangan davrda ma’lumot yöq"
              description="Uşbu sanalarda faol öquvçilar yoki yakunlangan darslar qayd etilmagan."
            />
          )}
        </Panel>

        <Panel
          className="xl:col-span-4"
          title="Yangi röyxatdan ötgan öquvçilar"
          subtitle={`${BUCKET_LABELS[bucket]} dinamika`}
          action={signupTotal ? <TrendBadge change={signupTotal.change} /> : undefined}
        >
          {series.error && !series.data ? (
            <StateBlock kind="error" compact title="Grafik yuklanmadi" description={adminErrorMessage(series.error)} onRetry={series.reload} />
          ) : series.loading && !series.data ? (
            <SkeletonRows rows={5} />
          ) : series.data && hasSignupsData ? (
            <div className="space-y-3">
              {signupTotal && (
                <div className="flex items-baseline justify-between rounded-xl border border-hairline bg-canvas px-3.5 py-2.5">
                  <div>
                    <p className="text-[11px] font-semibold text-slatefine">Davr böyiça jami</p>
                    <p className="text-xl font-extrabold tabular-nums text-ink">{signupTotal.display}</p>
                  </div>
                  <p className="text-xs text-faint">Oldingi: {signupTotal.previousDisplay}</p>
                </div>
              )}
              <LineChart
                points={points}
                series={[SERIES_DEFS.new_users]}
                height={224}
                ariaLabel={`Yangi röyxatdan ötgan öquvçilar grafigi (${formatRange(range)})`}
              />
            </div>
          ) : (
            <StateBlock
              kind="empty"
              compact
              title="Yangi öquvçilar qayd etilmagan"
              description="Tanlangan sanalarda röyxatdan ötgan yangi öquvçilar topilmadi."
            />
          )}
        </Panel>
      </div>

      {/* Subject popularity full sortable table */}
      <Panel
        title="Fanlar böyiça batafsil tahlil"
        subtitle={
          popularity.data
            ? `${formatRange({ from: popularity.data.from, to: popularity.data.to })} · oldingi davr: ${formatRange({ from: popularity.data.prev_from, to: popularity.data.prev_to })}`
            : formatRange(range)
        }
        action={
          <button
            type="button"
            onClick={exportSubjectsCsv}
            disabled={!sortedRows.length}
            className="admin-btn admin-btn-outline admin-btn-sm"
          >
            <Download aria-hidden="true" className="size-3.5" />
            Fanlar CSV
          </button>
        }
      >
        {popularity.error && !popularity.data ? (
          <StateBlock
            kind="error"
            compact
            title="Fanlar jadvali yuklanmadi"
            description={adminErrorMessage(popularity.error)}
            onRetry={popularity.reload}
          />
        ) : popularity.loading && !popularity.data ? (
          <SkeletonRows rows={6} />
        ) : !sortedRows.length ? (
          <StateBlock
            kind="empty"
            compact
            title="Kurslar topilmadi"
            description="Platformada hali fanlar yoki kurslar yaratilmagan."
          />
        ) : (
          <div className="space-y-5">
            {hasSubjectActivity(rows) && (
              <div className="flex flex-wrap items-center gap-6 rounded-xl border border-hairline bg-canvas/70 p-4">
                <DonutChart
                  slices={slices}
                  centerValue={formatDuration(totalSeconds)}
                  centerLabel="Jami faol vaqt"
                  size={136}
                  ariaLabel="Fanlar kesimida faol vaqt taqsimoti"
                />
                <div className="grid min-w-[200px] flex-1 grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {slices.map((s) => {
                    const pct = totalSeconds > 0 ? Math.round((s.value / totalSeconds) * 1000) / 10 : 0;
                    return (
                      <div key={s.key} className="flex items-center justify-between gap-2 rounded-lg border border-hairline bg-paper px-3 py-2 text-xs">
                        <span className="flex min-w-0 items-center gap-2 font-semibold text-ink">
                          <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ background: s.color }} />
                          <span className="truncate">{s.label}</span>
                        </span>
                        <span className="shrink-0 font-bold tabular-nums text-slatefine">
                          {formatDuration(s.value)} · {pct}%
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="admin-table-wrap">
              <table className="admin-table admin-table-responsive">
                <thead>
                  <tr>
                    {sortHeader('title', 'Kurs / Fan', false)}
                    {sortHeader('learners', 'Faol öquvçilar')}
                    {sortHeader('prev_learners', 'Oldingi öquvçi')}
                    {sortHeader('learnersChange', 'Öquvçi ösişi')}
                    {sortHeader('active_seconds', 'Faol vaqt')}
                    {sortHeader('prev_active_seconds', 'Oldingi vaqt')}
                    {sortHeader('secondsChange', 'Vaqt ösişi')}
                    {sortHeader('lessons_completed', 'Yakunlangan dars')}
                    {sortHeader('prev_lessons_completed', 'Oldingi dars')}
                    {sortHeader('lessonsChange', 'Dars ösişi')}
                    {sortHeader('share', 'Uluş %')}
                    {sortHeader('enrolled', 'Röyxatda')}
                  </tr>
                </thead>
                <tbody>
                  {sortedRows.map((row) => (
                    <tr key={row.course_id}>
                      <td data-primary="">
                        <div className="flex items-center gap-2">
                          <span
                            aria-hidden="true"
                            className="size-2.5 shrink-0 rounded-full"
                            style={{ background: sliceColor(slices, row.course_id) }}
                          />
                          <div className="min-w-0">
                            <p className="truncate font-bold text-ink">{row.title}</p>
                            <div className="mt-0.5 flex items-center gap-1.5">
                              <span className="text-[11px] text-slatefine">{row.subject}</span>
                              {!row.is_active && <Pill tone="slate">Nofaol</Pill>}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td data-label="Faol öquvçilar" className="num font-bold text-ink">{formatNumber(row.learners)}</td>
                      <td data-label="Oldingi öquvçi" className="num text-slatefine">{formatNumber(row.prev_learners)}</td>
                      <td data-label="Öquvçi ösişi" className="num"><TrendBadge change={row.learnersChange} /></td>
                      <td data-label="Faol vaqt" className="num font-semibold text-ink">{formatDuration(row.active_seconds)}</td>
                      <td data-label="Oldingi vaqt" className="num text-slatefine">{formatDuration(row.prev_active_seconds)}</td>
                      <td data-label="Vaqt ösişi" className="num"><TrendBadge change={row.secondsChange} /></td>
                      <td data-label="Yakunlangan dars" className="num font-semibold text-ink">{formatNumber(row.lessons_completed)}</td>
                      <td data-label="Oldingi dars" className="num text-slatefine">{formatNumber(row.prev_lessons_completed)}</td>
                      <td data-label="Dars ösişi" className="num"><TrendBadge change={row.lessonsChange} /></td>
                      <td data-label="Uluş %" className="num font-semibold text-slatefine">{row.share}%</td>
                      <td data-label="Röyxatda" className="num text-slatefine">{formatNumber(row.enrolled)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </Panel>

      {/* Hisoblaş qoidalari */}
      <Panel
        title={
          <span className="inline-flex items-center gap-2">
            <Info aria-hidden="true" className="size-4 text-brand" />
            Hisoblaş qoidalari
          </span>
        }
        subtitle="Barça körsatkiçlar server tomonidan bir xil qoida böyiça hisoblanadi"
      >
        <dl className="grid grid-cols-1 gap-3.5 md:grid-cols-2 xl:grid-cols-3">
          {METHODOLOGY_RULES.map((rule) => (
            <div key={rule.title} className="rounded-xl border border-hairline bg-canvas/70 p-3.5">
              <dt className="text-xs font-bold text-ink">{rule.title}</dt>
              <dd className="mt-1 text-xs leading-relaxed text-slatefine">{rule.body}</dd>
            </div>
          ))}
        </dl>
      </Panel>
    </div>
  );
}
