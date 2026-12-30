import React, { useEffect, useMemo, useState } from 'react';
import { useReducedMotion } from 'framer-motion';
import { CheckCircle2, Pause, Play, Plus, RotateCcw, ShieldAlert, ShieldCheck, Sparkles, Trash2 } from 'lucide-react';
import type { Language } from '@/core/preferences/preferences';
import type { PhysicsLabConfig } from '@/domain/entities/Lesson';

function pickLabCopy(language: Language, uz: string, ru: string, en: string): string {
  return language === 'ru' ? ru : language === 'en' ? en : uz;
}
import { Formula } from '@/presentation/components/FormulaView';
import {
  evaluatePhysicsSimulation,
  getDefaultPhysicsParams,
  getDefaultSliders,
  type PhysicsGraphModel,
} from './physicsModels';
import { PhysicsSceneSvg } from './PhysicsSceneSvg';

interface MeasurementTrial {
  trial: number;
  inputsSummary: string;
  outputsSummary: string;
}

const PhysicsDynamicGraphSvg: React.FC<{ graph: PhysicsGraphModel }> = ({ graph }) => {
  const padL = 46;
  const padR = 18;
  const padT = 22;
  const padB = 34;
  const w = 360;
  const h = 210;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;

  const toX = (x: number) =>
    padL + ((x - graph.xMin) / Math.max(1e-6, graph.xMax - graph.xMin)) * plotW;
  const toY = (y: number) =>
    padT + plotH - ((y - graph.yMin) / Math.max(1e-6, graph.yMax - graph.yMin)) * plotH;

  const toPolyline = (pts: { x: number; y: number }[]) =>
    pts.map((pt) => `${toX(pt.x).toFixed(1)},${toY(pt.y).toFixed(1)}`).join(' ');

  const zeroY = graph.yMin <= 0 && graph.yMax >= 0 ? toY(0) : padT + plotH;

  return (
    <div className="space-y-1.5 rounded-xl border border-slate-800 bg-slate-950 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <span className="font-bold text-slate-200">{graph.title}</span>
        <span className="rounded-md bg-amber-500/20 px-2 py-0.5 font-mono text-[12px] font-bold text-amber-300">
          {graph.activePoint.label}
        </span>
      </div>
      <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label={graph.title} className="h-44 w-full sm:h-48">
        {[0, 0.25, 0.5, 0.75, 1].map((frac) => (
          <g key={frac}>
            <line
              x1={padL + frac * plotW}
              y1={padT}
              x2={padL + frac * plotW}
              y2={padT + plotH}
              stroke="rgba(148,163,184,0.12)"
            />
            <line
              x1={padL}
              y1={padT + frac * plotH}
              x2={padL + plotW}
              y2={padT + frac * plotH}
              stroke="rgba(148,163,184,0.12)"
            />
          </g>
        ))}
        {/* Axes */}
        <line x1={padL} y1={zeroY} x2={padL + plotW} y2={zeroY} stroke="#64748b" strokeWidth="1.5" />
        <line x1={padL} y1={padT} x2={padL} y2={padT + plotH} stroke="#64748b" strokeWidth="1.5" />
        <text x={padL + plotW / 2} y={h - 6} fill="#94a3b8" fontSize="10" textAnchor="middle" fontFamily="monospace">
          {graph.xLabel} ({Number(graph.xMin.toFixed(1))} .. {Number(graph.xMax.toFixed(1))})
        </text>
        <text x="12" y={padT + plotH / 2} fill="#94a3b8" fontSize="10" textAnchor="middle" transform={`rotate(-90 12 ${padT + plotH / 2})`} fontFamily="monospace">
          {graph.yLabel}
        </text>

        {graph.secondaryPoints && graph.secondaryPoints.length > 1 && (
          <polyline
            fill="none"
            stroke="#10b981"
            strokeWidth="2"
            strokeDasharray="4 3"
            points={toPolyline(graph.secondaryPoints)}
          />
        )}
        <polyline
          fill="none"
          stroke="#38bdf8"
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={toPolyline(graph.points)}
        />
        <circle
          cx={toX(graph.activePoint.x)}
          cy={Math.max(padT, Math.min(padT + plotH, toY(graph.activePoint.y)))}
          r="5.5"
          fill="#f59e0b"
          stroke="#ffffff"
          strokeWidth="2"
        />
      </svg>
    </div>
  );
};

export const PhysicsVirtualLab: React.FC<{
  lab: PhysicsLabConfig;
  lessonId: string;
  language?: Language;
  onComplete: () => void;
  onReset: () => void;
}> = ({ lab, lessonId, language = 'uz', onComplete, onReset }) => {
  const prefersReducedMotion = useReducedMotion();
  const sliders = useMemo(() => lab.sliders ?? getDefaultSliders(lab.simKind), [lab.sliders, lab.simKind]);
  const defaultParams = useMemo(
    () => Object.fromEntries(sliders.map((s) => [s.id, s.defaultValue])),
    [sliders],
  );

  const [params, setParams] = useState<Record<string, number>>(() => ({
    ...getDefaultPhysicsParams(lab.simKind),
    ...defaultParams,
  }));
  const [timeSeconds, setTimeSeconds] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [predictionIndex, setPredictionIndex] = useState<number | null>(null);
  const [hasInteractedWithControls, setHasInteractedWithControls] = useState(false);
  const [trials, setTrials] = useState<MeasurementTrial[]>([]);
  const [isConcluded, setIsConcluded] = useState(false);

  useEffect(() => {
    if (!isPlaying || prefersReducedMotion) return;
    let rafId = 0;
    let prev = performance.now();
    const tick = (now: number) => {
      const dt = Math.min(0.08, (now - prev) / 1000);
      prev = now;
      setTimeSeconds((t) => Number((t + dt).toFixed(3)));
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, prefersReducedMotion]);

  const output = useMemo(
    () => evaluatePhysicsSimulation(lab.simKind, params, timeSeconds),
    [lab.simKind, params, timeSeconds],
  );

  const handleSliderChange = (id: string, value: number) => {
    setParams((curr) => ({ ...curr, [id]: value }));
    setHasInteractedWithControls(true);
  };

  const handleRecordTrial = () => {
    setHasInteractedWithControls(true);
    const inputsSummary = sliders
      .map((s) => `${s.symbol}=${params[s.id] ?? s.defaultValue}${s.unit ? ' ' + s.unit : ''}`)
      .join(', ');
    const outputsSummary = output.readouts
      .slice(0, 3)
      .map((r) => `${r.symbol}=${r.value}${r.unit ? ' ' + r.unit : ''}`)
      .join(', ');
    setTrials((curr) => [
      ...curr.slice(-5),
      { trial: curr.length + 1, inputsSummary, outputsSummary },
    ]);
  };

  const handleFullReset = () => {
    setIsPlaying(false);
    setTimeSeconds(0);
    setParams({ ...getDefaultPhysicsParams(lab.simKind), ...defaultParams });
    setPredictionIndex(null);
    setHasInteractedWithControls(false);
    setTrials([]);
    setIsConcluded(false);
    onReset();
  };

  const handleConfirmConclusion = () => {
    setIsConcluded(true);
    onComplete();
  };

  const canConclude = predictionIndex !== null && (hasInteractedWithControls || trials.length > 0);

  return (
    <section
      aria-labelledby={`physics-lab-${lessonId}`}
      data-physics-lab={lab.simKind}
      className="min-w-0 space-y-5 rounded-2xl border border-hairline bg-paper p-4 shadow-sm sm:p-6"
    >
      {/* Header & Formula Panel */}
      <div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="highlight text-xs">
              {pickLabCopy(language, 'VIRTUAL LABORATORIYA', 'ВИРТУАЛЬНАЯ ЛАБОРАТОРИЯ', 'VIRTUAL LABORATORY')}
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-bold ${
                lab.safetyLevel === 'safe_home'
                  ? 'border-mint/40 bg-mint/15 text-ink'
                  : 'border-amber/45 bg-amber/15 text-ink'
              }`}
            >
              {lab.safetyLevel === 'safe_home' ? (
                <ShieldCheck aria-hidden="true" className="size-3.5" />
              ) : (
                <ShieldAlert aria-hidden="true" className="size-3.5" />
              )}
              {lab.safetyLevel === 'safe_home'
                ? pickLabCopy(language, 'Past xavfli amaliy tajriba', 'Безопасный практический опыт', 'Low-risk hands-on experiment')
                : pickLabCopy(language, 'Faqat virtual simulyatsiya', 'Только виртуальная симуляция', 'Virtual simulation only')}
            </span>
          </div>
          <h3 id={`physics-lab-${lessonId}`} className="heading text-lg font-extrabold text-ink sm:text-xl">
            {lab.title}
          </h3>
          <p className="text-xs text-slatefine sm:text-sm">{lab.goal}</p>
        </div>

        <div className="max-w-full min-w-0 overflow-x-auto rounded-xl border border-slate-700 bg-navy px-4 py-2 text-white">
          <span className="block font-mono text-[12px] font-bold uppercase tracking-wider text-slate-400">
            {pickLabCopy(language, 'Matematik model', 'Математическая модель', 'Mathematical model')}
          </span>
          <div className="font-mono text-sm font-bold text-amber-300 sm:text-base">
            <Formula source={lab.formulaLatex} />
          </div>
        </div>
      </div>

      {/* 1. PREDICT: Hypothesis Selection */}
      <div className="space-y-2.5 rounded-xl border border-brand/25 bg-sand/70 p-3.5 sm:p-4">
        <p className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-brand-dark">
          <Sparkles aria-hidden="true" className="size-3.5 text-brand" />
          {pickLabCopy(
            language,
            '1-qadam · Gipoteza (Predict): Tajribadan oldin taxmin qiling',
            'Шаг 1 · Гипотеза (Predict): сделайте прогноз до опыта',
            'Step 1 · Predict: form a hypothesis before testing',
          )}
        </p>
        <p className="text-sm font-bold text-ink">{lab.predictionPrompt}</p>
        <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label={lab.predictionPrompt}>
          {lab.predictionOptions.map((opt, idx) => {
            const picked = predictionIndex === idx;
            const isRight = idx === lab.correctPredictionIndex;
            return (
              <button
                key={`${opt}-${idx}`}
                type="button"
                role="radio"
                aria-checked={picked}
                data-prediction-option={idx}
                onClick={() => setPredictionIndex(idx)}
                className={`min-h-11 cursor-pointer rounded-xl border px-3 py-2 text-left text-xs font-semibold transition-colors sm:text-sm ${
                  picked
                    ? isRight
                      ? 'border-mint bg-mint/15 text-ink'
                      : 'border-amber bg-amber/15 text-ink'
                    : 'border-hairline bg-paper text-ink hover:bg-canvas'
                }`}
              >
                {opt}
              </button>
            );
          })}
        </div>
        {predictionIndex !== null && (
          <p className="text-xs font-semibold text-graphite" role="status" aria-live="polite">
            {predictionIndex === lab.correctPredictionIndex
              ? `${pickLabCopy(
                  language,
                  'Taxminingiz asosli! Endi slayderlarni özgartirib tajribada tekşiring:',
                  'Хорошая гипотеза! Теперь измените ползунки и проверьте её на опыте:',
                  'Solid hypothesis! Now adjust the sliders to verify it in the lab:',
                )} ${lab.predictionExplanation}`
              : `${pickLabCopy(
                  language,
                  'Qiziqarli taxmin! Endi slayderlarni boşqarib haqiqiy natijani kuzating:',
                  'Интересное предположение! Измените ползунки и пронаблюдайте реальный результат:',
                  'Interesting prediction! Now adjust the sliders to observe the real outcome:',
                )} ${lab.predictionExplanation}`}
          </p>
        )}
      </div>

      {/* 2. EXPERIMENT & VISUALIZE: Apparatus + Dynamic Graph */}
      <div className="grid min-w-0 gap-4 lg:grid-cols-2">
        <div className="min-w-0 space-y-2.5">
          <PhysicsSceneSvg output={output} ariaLabel={lab.title} />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap gap-2">
              {!prefersReducedMotion && (
                <button
                  type="button"
                  onClick={() => {
                    setHasInteractedWithControls(true);
                    setIsPlaying((p) => !p);
                  }}
                  className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl bg-brand px-3.5 py-2 text-xs font-bold text-white hover:bg-brand-dark"
                >
                  {isPlaying ? <Pause aria-hidden="true" className="size-4" /> : <Play aria-hidden="true" className="size-4" />}
                  {isPlaying
                    ? pickLabCopy(language, 'Töxtatiş', 'Пауза', 'Pause')
                    : pickLabCopy(language, 'Işga tuşiriş', 'Запустить', 'Run')}
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setHasInteractedWithControls(true);
                  setTimeSeconds((t) => Number((t + 0.5).toFixed(2)));
                }}
                className="inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-xl border border-hairline bg-canvas px-3 py-2 text-xs font-bold text-ink hover:bg-sand"
              >
                {pickLabCopy(language, '+0.5 s qadam', 'Шаг +0.5 с', '+0.5 s step')}
              </button>
              <button
                type="button"
                onClick={handleRecordTrial}
                className="inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-xl border border-brand/40 bg-brand/10 px-3 py-2 text-xs font-bold text-brand-dark hover:bg-brand/20"
              >
                <Plus aria-hidden="true" className="size-3.5" />
                {pickLabCopy(language, 'Ölçovni yoziş', 'Записать измерение', 'Record measurement')}
              </button>
            </div>
            <span className="font-mono text-xs font-bold text-slatefine">t = {timeSeconds.toFixed(1)} s</span>
          </div>
        </div>

        <PhysicsDynamicGraphSvg graph={output.graph} />
      </div>

      {output.statusBanner && (
        <div
          role="status"
          aria-live="polite"
          className={`rounded-xl border px-3.5 py-2.5 text-xs font-semibold sm:text-sm ${
            output.statusBanner.tone === 'emerald'
              ? 'border-mint/45 bg-mint/15 text-ink'
              : output.statusBanner.tone === 'rose'
              ? 'border-coral/45 bg-coral/15 text-ink'
              : output.statusBanner.tone === 'amber'
              ? 'border-amber/45 bg-amber/15 text-ink'
              : 'border-brand/45 bg-brand/15 text-ink'
          }`}
        >
          {output.statusBanner.text}
        </div>
      )}

      {/* Interactive Sliders */}
      <div className="grid gap-3 sm:grid-cols-3">
        {sliders.map((slider) => {
          const val = params[slider.id] ?? slider.defaultValue;
          return (
            <label
              key={slider.id}
              className="block space-y-1.5 rounded-xl border border-hairline bg-canvas p-3"
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-bold text-ink">
                  <strong className="font-mono text-brand-dark">{slider.symbol}</strong> · {slider.label}
                </span>
                <span className="font-mono font-extrabold text-ink">
                  {val} {slider.unit}
                </span>
              </div>
              <input
                id={`physics-slider-${lessonId}-${slider.id}`}
                name={`slider_${slider.id}`}
                type="range"
                aria-label={`${slider.label} (${slider.symbol})`}
                min={slider.min}
                max={slider.max}
                step={slider.step}
                value={val}
                onChange={(e) => handleSliderChange(slider.id, Number(e.target.value))}
                className="min-h-11 w-full cursor-pointer accent-indigo-600"
              />
            </label>
          );
        })}
      </div>

      {/* Live SI Readouts */}
      <div
        className="grid grid-cols-2 gap-2.5 sm:grid-cols-4"
        aria-label={pickLabCopy(language, 'Jonli fizik ölçovlar', 'Живые физические показания', 'Live physical measurements')}
      >
        {output.readouts.map((r) => (
          <div
            key={r.symbol}
            className={`min-w-0 break-words rounded-xl border p-2.5 sm:p-3 ${
              r.highlight ? 'border-brand/40 bg-brand/8' : 'border-hairline bg-canvas'
            }`}
          >
            <span className="block text-[12px] font-semibold text-slatefine">{r.label}</span>
            <span className="mt-0.5 block font-mono text-sm font-extrabold text-ink sm:text-base">
              {r.symbol} = {r.value} <span className="text-xs font-bold text-brand-dark">{r.unit}</span>
            </span>
          </div>
        ))}
      </div>

      {/* Experiment Measurement Table */}
      {trials.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-extrabold uppercase tracking-wider text-slatefine">
              {pickLabCopy(
                language,
                `Tajriba ölçovlari jadvali (${trials.length})`,
                `Таблица измерений (${trials.length})`,
                `Measurement log (${trials.length})`,
              )}
            </span>
            <button
              type="button"
              onClick={() => setTrials([])}
              className="inline-flex min-h-11 cursor-pointer items-center gap-1 rounded-lg px-2.5 text-xs font-semibold text-slatefine hover:bg-sand"
            >
              <Trash2 aria-hidden="true" className="size-3.5" />
              {pickLabCopy(language, 'Jadvalni tozalaş', 'Очистить таблицу', 'Clear table')}
            </button>
          </div>
          <div className="overflow-x-auto rounded-xl border border-hairline">
            <table className="w-full border-collapse text-left text-xs">
              <thead className="bg-sand text-ink">
                <tr>
                  <th className="px-3 py-2 font-mono">#</th>
                  <th className="px-3 py-2">{pickLabCopy(language, 'Berilgan parametrlar', 'Заданные параметры', 'Input parameters')}</th>
                  <th className="px-3 py-2">{pickLabCopy(language, 'Ölçangan natijalar (SI)', 'Измеренные результаты (СИ)', 'Measured results (SI)')}</th>
                </tr>
              </thead>
              <tbody>
                {trials.map((row) => (
                  <tr key={row.trial} className="border-t border-hairline bg-paper">
                    <td className="px-3 py-2 font-mono font-bold text-brand-dark">{row.trial}</td>
                    <td className="px-3 py-2 font-mono text-graphite">{row.inputsSummary}</td>
                    <td className="px-3 py-2 font-mono font-semibold text-ink">{row.outputsSummary}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Instructions & Safety Notice */}
      <div className="grid gap-3 rounded-xl border border-hairline bg-canvas p-3.5 text-xs sm:grid-cols-2">
        <div>
          <span className="font-bold text-ink">
            {pickLabCopy(language, 'Tajriba topşiriği:', 'Задание эксперимента:', 'Experiment instructions:')}
          </span>
          <ol className="mt-1 list-decimal space-y-1 pl-4 text-graphite">
            {lab.instructions.map((step, i) => (
              <li key={i}>{step}</li>
            ))}
          </ol>
        </div>
        <div className="space-y-1 border-t border-hairline pt-2 sm:border-l sm:border-t-0 sm:pl-3 sm:pt-0">
          <span className="font-bold text-ink">
            {pickLabCopy(language, 'Laboratoriya xavfsizligi:', 'Безопасность лаборатории:', 'Lab safety:')}
          </span>
          <p className="leading-relaxed text-graphite">{lab.safetyNote}</p>
        </div>
      </div>

      {/* Footer Actions: Confirm Conclusion & Reset */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-hairline pt-3">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={!canConclude || isConcluded}
            onClick={handleConfirmConclusion}
            className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-xs font-extrabold text-white shadow-sm transition-colors hover:bg-emerald-700 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600 sm:text-sm"
          >
            <CheckCircle2 aria-hidden="true" className="size-4" />
            {isConcluded
              ? pickLabCopy(language, 'Tajriba yakunlandi', 'Эксперимент завершён', 'Experiment completed')
              : pickLabCopy(language, 'Tajriba xulosasini tasdiqlaş', 'Подтвердить вывод опыта', 'Confirm experiment conclusion')}
          </button>

          <button
            type="button"
            onClick={handleFullReset}
            className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl border border-hairline bg-paper px-3.5 py-2.5 text-xs font-bold text-ink hover:bg-sand sm:text-sm"
          >
            <RotateCcw aria-hidden="true" className="size-4" />
            {pickLabCopy(language, 'Qayta boşlaş', 'Сбросить', 'Reset')}
          </button>
        </div>

        {!canConclude && !isConcluded && (
          <span className="text-xs font-medium text-slatefine">
            {pickLabCopy(
              language,
              'Davom etiş uçun gipotezani tanlang va kamida bitta parametrni sinab köring.',
              'Чтобы продолжить, выберите гипотезу и проверьте хотя бы один параметр.',
              'Select a hypothesis and test at least one parameter to continue.',
            )}
          </span>
        )}
      </div>

      {isConcluded && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-xl border border-mint/40 bg-mint/15 p-3.5 text-xs font-semibold text-ink sm:text-sm"
        >
          <strong>{pickLabCopy(language, 'Ilmiy xulosa:', 'Научный вывод:', 'Scientific conclusion:')}</strong> {lab.conclusion}
        </div>
      )}
    </section>
  );
};
