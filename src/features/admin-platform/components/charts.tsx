import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { cn } from '../cn';

// Lightweight SVG charts: no chart dependency, theme-aware, accessible.

export function Sparkline({ values, color = 'var(--color-brand)', className }: { values: number[]; color?: string; className?: string }) {
  const id = useId();
  const w = 80;
  const h = 32;
  const max = Math.max(...values, 1);
  const step = values.length > 1 ? w / (values.length - 1) : w;
  const pts = values.map((v, i) => [i * step, h - 2 - (v / max) * (h - 6)] as const);
  const line = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
  return (
    <svg viewBox={`0 0 ${w} ${h}`} preserveAspectRatio="none" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.28" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={`${line} L${w},${h} L0,${h} Z`} fill={`url(#${id})`} />
      <path d={line} fill="none" stroke={color} strokeWidth="1.8" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export interface LineSeries {
  key: string;
  label: string;
  color: string;
  format: (value: number) => string;
}

export interface LinePoint {
  label: string;
  fullLabel?: string;
  values: Record<string, number>;
}

function niceMax(value: number): number {
  if (value <= 0) return 1;
  const exp = Math.pow(10, Math.floor(Math.log10(value)));
  const f = value / exp;
  const nice = f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10;
  return nice * exp;
}

/**
 * Multi-series line chart. Each visible series is scaled to its own maximum
 * (units differ: learners, lessons, time); the axis shows the first series
 * and the tooltip always shows exact values for every series.
 */
export function LineChart({ points, series, height = 240, ariaLabel }: {
  points: LinePoint[]; series: LineSeries[]; height?: number; ariaLabel: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const gradId = useId();
  const [width, setWidth] = useState(320);
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const sync = (w: number) => setWidth(Math.max(240, Math.round(w)));
    if (el.clientWidth > 0) sync(el.clientWidth);
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(([entry]) => sync(entry.contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const pad = { top: 12, right: 22, bottom: 26, left: 44 };
  const innerW = width - pad.left - pad.right;
  const innerH = height - pad.top - pad.bottom;
  const maxBy = useMemo(() => Object.fromEntries(series.map((s) => [
    s.key, niceMax(Math.max(0, ...points.map((p) => p.values[s.key] ?? 0))),
  ])), [points, series]);

  const x = (i: number) => pad.left + (points.length > 1 ? (i / (points.length - 1)) * innerW : innerW / 2);
  const y = (key: string, v: number) => pad.top + innerH - (v / (maxBy[key] || 1)) * innerH;
  const primary = series[0];
  const ticks = [0, 0.25, 0.5, 0.75, 1];
  const labelEvery = Math.max(1, Math.ceil(points.length / Math.max(2, Math.floor(innerW / 64))));

  const onMove = (clientX: number) => {
    const rect = box.current?.getBoundingClientRect();
    if (!rect || points.length === 0) return;
    const rel = clientX - rect.left - pad.left;
    const i = Math.round((rel / innerW) * (points.length - 1));
    setHover(Math.min(points.length - 1, Math.max(0, i)));
  };

  const active = hover !== null ? points[hover] : null;
  const tooltipLeft = hover !== null ? Math.min(Math.max(x(hover) - 90, 4), width - 184) : 0;

  return (
    <div ref={box} className="relative w-full min-w-0 overflow-hidden select-none" style={{ height }}
      onMouseMove={(e) => onMove(e.clientX)} onMouseLeave={() => setHover(null)}
      onTouchStart={(e) => onMove(e.touches[0].clientX)} onTouchMove={(e) => onMove(e.touches[0].clientX)}>
      <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={ariaLabel} className="block max-w-full">
        <defs>
          <linearGradient id={gradId} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0%" stopColor={primary?.color} stopOpacity="0.22" />
            <stop offset="100%" stopColor={primary?.color} stopOpacity="0" />
          </linearGradient>
        </defs>
        {ticks.map((t) => {
          const ty = pad.top + innerH - t * innerH;
          return (
            <g key={t}>
              <line x1={pad.left} x2={width - pad.right} y1={ty} y2={ty} stroke="var(--color-hairline)" strokeDasharray={t === 0 ? undefined : '3 4'} />
              {primary && (
                <text x={pad.left - 8} y={ty + 3.5} textAnchor="end" fontSize="10" fill="var(--color-faint)">
                  {primary.format(Math.round(t * (maxBy[primary.key] || 0)))}
                </text>
              )}
            </g>
          );
        })}
        {points.map((p, i) => {
          const isLast = i === points.length - 1;
          const tooCloseToLast = !isLast && points.length - 1 - i < Math.max(1, Math.ceil(labelEvery * 0.6));
          if (!isLast && (i % labelEvery !== 0 || tooCloseToLast)) return null;
          return (
            <text key={p.label + i} x={x(i)} y={height - 8} textAnchor={isLast ? 'end' : 'middle'} fontSize="10" fill="var(--color-faint)">{p.label}</text>
          );
        })}
        {series.map((s, si) => {
          const d = points.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(s.key, p.values[s.key] ?? 0).toFixed(1)}`).join(' ');
          return (
            <g key={s.key}>
              {si === 0 && points.length > 1 && (
                <path d={`${d} L${x(points.length - 1)},${pad.top + innerH} L${x(0)},${pad.top + innerH} Z`} fill={`url(#${gradId})`} />
              )}
              <path d={d} fill="none" stroke={s.color} strokeWidth={si === 0 ? 2.4 : 1.8}
                strokeDasharray={si === 0 ? undefined : si === 1 ? '6 4' : '2 4'} strokeLinejoin="round" strokeLinecap="round" />
            </g>
          );
        })}
        {hover !== null && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={pad.top} y2={pad.top + innerH} stroke="var(--color-brand)" strokeOpacity="0.4" strokeDasharray="3 3" />
            {series.map((s) => (
              <circle key={s.key} cx={x(hover)} cy={y(s.key, points[hover].values[s.key] ?? 0)} r="4" fill="var(--color-paper)" stroke={s.color} strokeWidth="2" />
            ))}
          </g>
        )}
      </svg>
      {active && (
        <div className="pointer-events-none absolute top-1 z-10 w-[180px] rounded-xl border border-hairline bg-paper/95 p-2.5 text-xs shadow-lg backdrop-blur" style={{ left: tooltipLeft }}>
          <p className="mb-1.5 font-bold text-ink">{active.fullLabel ?? active.label}</p>
          {series.map((s) => (
            <p key={s.key} className="flex items-center justify-between gap-2 text-slatefine">
              <span className="flex items-center gap-1.5"><span className="size-2 rounded-full" style={{ background: s.color }} />{s.label}</span>
              <span className="font-bold tabular-nums text-ink">{s.format(active.values[s.key] ?? 0)}</span>
            </p>
          ))}
        </div>
      )}
      <table className="sr-only">
        <caption>{ariaLabel}</caption>
        <thead><tr><th>Davr</th>{series.map((s) => <th key={s.key}>{s.label}</th>)}</tr></thead>
        <tbody>{points.map((p, i) => (
          <tr key={p.label + i}><td>{p.fullLabel ?? p.label}</td>{series.map((s) => <td key={s.key}>{s.format(p.values[s.key] ?? 0)}</td>)}</tr>
        ))}</tbody>
      </table>
    </div>
  );
}

export interface DonutSlice { key: string; label: string; value: number; color: string }

export function DonutChart({ slices, centerValue, centerLabel, size = 168, ariaLabel }: {
  slices: DonutSlice[]; centerValue: string; centerLabel: string; size?: number; ariaLabel: string;
}) {
  const total = slices.reduce((a, s) => a + s.value, 0);
  const r = size / 2 - 14;
  const c = 2 * Math.PI * r;
  let acc = 0;
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label={ariaLabel} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--color-sand)" strokeWidth="18" />
        {total > 0 && slices.filter((s) => s.value > 0).map((s) => {
          const len = (s.value / total) * c;
          const el = (
            <circle key={s.key} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={s.color} strokeWidth="18"
              strokeDasharray={`${Math.max(len - 2, 0.5)} ${c}`} strokeDashoffset={-acc}>
              <title>{`${s.label}: ${Math.round((s.value / total) * 100)}%`}</title>
            </circle>
          );
          acc += len;
          return el;
        })}
      </svg>
      <div className="absolute inset-0 grid place-content-center text-center">
        <p className="text-xl font-extrabold tabular-nums text-ink">{centerValue}</p>
        <p className="max-w-[90px] text-[11px] leading-tight text-slatefine">{centerLabel}</p>
      </div>
    </div>
  );
}

export function BarList({ rows, format, className }: {
  rows: { key: string; label: string; value: number; color?: string; meta?: string }[];
  format: (v: number) => string; className?: string;
}) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul className={cn('space-y-2.5', className)}>
      {rows.map((r) => (
        <li key={r.key}>
          <div className="mb-1 flex items-center justify-between gap-2 text-xs">
            <span className="truncate font-semibold text-ink">{r.label}</span>
            <span className="shrink-0 tabular-nums text-slatefine">{format(r.value)}{r.meta ? ` · ${r.meta}` : ''}</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-sand">
            <div className="h-full rounded-full transition-[width] duration-500 motion-reduce:transition-none"
              style={{ width: `${(r.value / max) * 100}%`, background: r.color ?? 'var(--color-brand)' }} />
          </div>
        </li>
      ))}
    </ul>
  );
}

export const CHART_COLORS = ['#6d5ce8', '#a78bfa', '#38bdf8', '#34d399', '#f59e0b', '#f472b6', '#94a3b8'];
