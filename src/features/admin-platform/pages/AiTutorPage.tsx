import { useId, useMemo, useState } from 'react';
import {
  Bot, Calendar, Cpu, Download, Info, MessageSquare, RefreshCw, Sparkles, Users,
} from 'lucide-react';
import { adminPlatformService } from '../adminPlatformService';
import { cn } from '../cn';
import { BarList, LineChart } from '../components/charts';
import {
  KpiCard, Notice, PageTitle, Panel, Pill, Segmented, SkeletonRows, StateBlock, UserAvatar,
} from '../components/ui';
import { displayName, formatDay, formatNumber, platformDate } from '../format';
import { adminErrorMessage } from '../i18n';
import type { AdminPageProps } from '../pageProps';
import { useAsync } from '../useAsync';
import {
  AI_SERIES_DEFS, MAX_AI_RANGE_DAYS,
  aiHasData, aiModelBars, aiSeriesCsv, aiSeriesPoints, downloadCsv, formatRange, presetRange,
  rangeLength, validateRange,
  type AiSeriesKey, type DateRange,
} from './analyticsModel';

type AiPreset = '7' | '30' | '90' | '365' | 'custom';

const AI_PRESETS: { value: AiPreset; label: string }[] = [
  { value: '7', label: '7 kun' },
  { value: '30', label: '30 kun' },
  { value: '90', label: '90 kun' },
  { value: '365', label: '365 kun' },
  { value: 'custom', label: 'Custom' },
];

const AI_SERIES_KEYS: AiSeriesKey[] = ['requests', 'learners', 'generated_lessons'];

export default function AiTutorPage({ can, navigate }: AdminPageProps) {
  const today = useMemo(() => platformDate(), []);
  const fromId = useId();
  const toId = useId();
  const canViewUsers = can('users.view');

  const [preset, setPreset] = useState<AiPreset>('30');
  const [customDraft, setCustomDraft] = useState<DateRange>(() => presetRange(30, today));
  const [appliedCustom, setAppliedCustom] = useState<DateRange>(() => presetRange(30, today));
  const [customError, setCustomError] = useState<string | null>(null);
  const [visibleSeries, setVisibleSeries] = useState<AiSeriesKey[]>(['requests', 'learners', 'generated_lessons']);

  const range = useMemo<DateRange>(() => {
    if (preset === 'custom') return appliedCustom;
    return presetRange(Number(preset), today);
  }, [preset, appliedCustom, today]);

  const usage = useAsync(
    () => adminPlatformService.aiUsage(range.from, range.to),
    [range.from, range.to],
  );

  const applyCustom = () => {
    const err = validateRange(customDraft.from, customDraft.to, today, MAX_AI_RANGE_DAYS);
    setCustomError(err);
    if (!err) setAppliedCustom({ ...customDraft });
  };

  const toggleSeries = (key: AiSeriesKey) => {
    setVisibleSeries((prev) => {
      if (prev.includes(key)) {
        return prev.length > 1 ? prev.filter((k) => k !== key) : prev;
      }
      return AI_SERIES_KEYS.filter((k) => prev.includes(k) || k === key);
    });
  };

  const points = useMemo(() => (usage.data ? aiSeriesPoints(usage.data) : []), [usage.data]);
  const activeSeries = useMemo(() => visibleSeries.map((k) => AI_SERIES_DEFS[k]), [visibleSeries]);
  const modelBars = useMemo(() => (usage.data ? aiModelBars(usage.data) : []), [usage.data]);
  const hasAnyData = useMemo(() => (usage.data ? aiHasData(usage.data) : false), [usage.data]);

  const exportCsv = () => {
    if (!usage.data) return;
    downloadCsv(`bilimyol-ai-ustoz-${range.from}-${range.to}.csv`, aiSeriesCsv(usage.data));
  };

  return (
    <div className="space-y-5">
      <PageTitle
        title="AI Ustoz"
        description="Yölçi AI sörovlari, yaratilgan darslar, model taqsimoti va eng faol öquvçilar statistikasi."
        actions={
          <button
            type="button"
            onClick={usage.reload}
            disabled={usage.loading}
            className="admin-btn admin-btn-outline"
          >
            <RefreshCw aria-hidden="true" className={cn('size-4', usage.loading && 'animate-spin motion-reduce:animate-none')} />
            Yangilaş
          </button>
        }
      />

      {/* Range presets */}
      <Panel bodyClassName="py-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Segmented
            label="AI statistikasi davri"
            value={preset}
            options={AI_PRESETS}
            onChange={(next) => {
              setPreset(next);
              setCustomError(null);
            }}
          />
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink">
            <Calendar aria-hidden="true" className="size-3.5 text-brand" />
            {formatRange(range)} ({rangeLength(range)} kun)
          </span>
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
              <p className="mt-1.5 text-[11px] text-slatefine">AI hisoboti uçun maksimal oraliq: {MAX_AI_RANGE_DAYS} kun.</p>
            )}
          </div>
        )}
      </Panel>

      {/* Transparent tracking_since notice */}
      {usage.data && (
        <Notice tone="info">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-2">
              <Info aria-hidden="true" className="size-4 shrink-0 text-brand" />
              {usage.data.tracking_since ? (
                <span>
                  Kunlik AI sörovlar statistikasi <strong className="font-bold text-ink">{formatDay(usage.data.tracking_since, true)}</strong> sanasidan boşlab yiğilmoqda. Undan avvalgi sörovlar bazada saqlanmagan.
                </span>
              ) : (
                <span>
                  Kunlik AI sörovlar tarixi hali boş — birinçi AI sörovi amalga oşirilgandan keyin bu yerda qayd etiladi.
                </span>
              )}
            </span>
            <Pill tone="brand">
              Jami yaratilgan darslar: {formatNumber(usage.data.totals.generated_lessons_total)}
            </Pill>
          </div>
        </Notice>
      )}

      {usage.error && !usage.data ? (
        <Panel>
          <StateBlock
            kind="error"
            title="AI Ustoz statistikasi yuklanmadi"
            description={adminErrorMessage(usage.error)}
            onRetry={usage.reload}
          />
        </Panel>
      ) : usage.loading && !usage.data ? (
        <div className="space-y-5">
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 4 }, (_, i) => (
              <div key={i} className="h-[112px] animate-pulse rounded-2xl border border-hairline bg-paper p-4 motion-reduce:animate-none" />
            ))}
          </div>
          <Panel><SkeletonRows rows={6} /></Panel>
        </div>
      ) : usage.data ? (
        <>
          {/* KPI strip */}
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
            <KpiCard
              label="Jami sörovlar"
              value={formatNumber(usage.data.totals.requests)}
              icon={<Bot aria-hidden="true" className="size-[18px]" />}
              tone="brand"
              hint={`Tanlangan davrda (${formatRange(range)}) Yölçi AI ga yuborilgan jami sörovlar soni.`}
            />
            <KpiCard
              label="Chat / Dars sörovlari"
              value={
                <span className="inline-flex flex-wrap items-baseline gap-1.5">
                  <span>{formatNumber(usage.data.totals.chat_requests)}</span>
                  <span className="text-sm font-bold text-slatefine">/ {formatNumber(usage.data.totals.lesson_requests)}</span>
                </span>
              }
              icon={<MessageSquare aria-hidden="true" className="size-[18px]" />}
              tone="sky"
              hint={`Chat sörovlari: ${formatNumber(usage.data.totals.chat_requests)} · Dars yaratiş sörovlari: ${formatNumber(usage.data.totals.lesson_requests)}.`}
            />
            <KpiCard
              label="Faol öquvçilar"
              value={formatNumber(usage.data.totals.learners)}
              icon={<Users aria-hidden="true" className="size-[18px]" />}
              tone="violet"
              hint="Tanlangan davrda AI Ustozga kamida bitta sörov yuborgan noyob foydalanuvçilar."
            />
            <KpiCard
              label="AI yaratgan darslar"
              value={
                <span className="inline-flex flex-wrap items-baseline gap-1.5">
                  <span>{formatNumber(usage.data.totals.generated_lessons)}</span>
                  <span className="text-xs font-semibold text-slatefine">
                    (jami {formatNumber(usage.data.totals.generated_lessons_total)})
                  </span>
                </span>
              }
              icon={<Sparkles aria-hidden="true" className="size-[18px]" />}
              tone="emerald"
              hint={`Tanlangan davrda yaratilgan darslar: ${formatNumber(usage.data.totals.generated_lessons)}. Butun davrda jami: ${formatNumber(usage.data.totals.generated_lessons_total)}.`}
            />
          </div>

          {/* LineChart */}
          <Panel
            title="AI Ustozdan foydalaniş dinamikasi"
            subtitle={`Kunlik kesim · ${formatRange(range)}`}
            action={
              <button
                type="button"
                onClick={exportCsv}
                disabled={!usage.data.series.length}
                className="admin-btn admin-btn-outline admin-btn-sm"
              >
                <Download aria-hidden="true" className="size-3.5" />
                CSV eksport
              </button>
            }
          >
            <div className="mb-4 flex flex-wrap items-center gap-1.5" role="group" aria-label="AI grafik çiziqlari">
              {AI_SERIES_KEYS.map((key) => {
                const def = AI_SERIES_DEFS[key];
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

            {hasAnyData ? (
              <LineChart
                points={points}
                series={activeSeries}
                height={260}
                ariaLabel={`AI Ustoz foydalaniş grafigi (${formatRange(range)})`}
              />
            ) : (
              <StateBlock
                kind="empty"
                compact
                title="Tanlangan davrda AI faolligi yöq"
                description="Bu sanalarda Yölçi AI ga yuborilgan sörovlar yoki yaratilgan darslar qayd etilmagan."
              />
            )}
          </Panel>

          {/* Bottom 2-column grid: Models + Top learners */}
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <Panel
              title={
                <span className="inline-flex items-center gap-2">
                  <Cpu aria-hidden="true" className="size-4 text-brand" />
                  Modellar böyiça yaratilgan darslar
                </span>
              }
              subtitle="generated_lessons jadvalidagi generation_model kesimida"
            >
              {modelBars.length > 0 ? (
                <BarList
                  rows={modelBars}
                  format={(v) => `${formatNumber(v)} dars`}
                />
              ) : (
                <StateBlock
                  kind="empty"
                  compact
                  title="Model ma’lumotlari yöq"
                  description="Tanlangan davrda AI tomonidan yaratilgan darslar topilmadi."
                />
              )}
            </Panel>

            <Panel
              title="Eng faol AI foydalanuvçilari"
              subtitle="Tanlangan davrda eng köp sörov yuborgan öquvçilar (top 5)"
            >
              {usage.data.top_learners.length > 0 ? (
                <ul className="space-y-2">
                  {usage.data.top_learners.map((learner, index) => {
                    const name = displayName(learner);
                    const content = (
                      <>
                        <div className="flex min-w-0 items-center gap-3">
                          <span className="grid size-6 shrink-0 place-items-center rounded-lg bg-brand/10 text-xs font-extrabold tabular-nums text-brand">
                            {index + 1}
                          </span>
                          <UserAvatar name={name} size="sm" />
                          <div className="min-w-0">
                            <p className="truncate text-sm font-bold text-ink">{name}</p>
                            <p className="truncate font-mono text-xs text-slatefine">@{learner.username}</p>
                          </div>
                        </div>
                        <span className="shrink-0 rounded-full bg-sand px-2.5 py-1 text-xs font-bold tabular-nums text-ink">
                          {formatNumber(learner.requests)} sörov
                        </span>
                      </>
                    );

                    return (
                      <li key={learner.id}>
                        {canViewUsers ? (
                          <button
                            type="button"
                            onClick={() => navigate('users', { user: learner.id })}
                            className="flex w-full items-center justify-between gap-3 rounded-xl border border-hairline bg-canvas/60 px-3.5 py-2.5 text-left transition-colors hover:border-brand/40"
                          >
                            {content}
                          </button>
                        ) : (
                          <div className="flex items-center justify-between gap-3 rounded-xl border border-hairline bg-canvas/60 px-3.5 py-2.5">
                            {content}
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <StateBlock
                  kind="empty"
                  compact
                  title="Faol öquvçilar topilmadi"
                  description="Tanlangan davrda AI sörovlar qayd etilmagan."
                />
              )}
            </Panel>
          </div>
        </>
      ) : null}
    </div>
  );
}
