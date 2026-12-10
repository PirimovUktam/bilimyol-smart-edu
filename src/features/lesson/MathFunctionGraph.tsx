import { useTranslation } from '@/core/locales/useTranslation';
import React, { useEffect, useId, useMemo, useState } from 'react';

export interface GraphPoint {
  x: number;
  y: number;
  label?: string;
}

export interface MathFunctionGraphProps {
  functionExpr?: string;
  points?: GraphPoint[];
  k?: number;
  b?: number;
}

interface ParsedLinearFunction {
  k: number;
  b: number;
  lhs: string;
  displayExpr: string;
}

function parseScalarToken(token: string): number | null {
  const unwrapped = token.replace(/^\((.*)\)$/, '$1');
  if (/^[+-]?\d+(?:\.\d+)?$/.test(unwrapped)) {
    const val = Number(unwrapped);
    return Number.isFinite(val) ? val : null;
  }
  const frac = /^([+-]?\d+)\/([+-]?[1-9]\d*)$/.exec(unwrapped);
  if (frac) {
    const num = Number(frac[1]);
    const den = Number(frac[2]);
    if (Number.isFinite(num) && Number.isFinite(den) && den !== 0) {
      return num / den;
    }
  }
  return null;
}

function parseXTermCoefficient(term: string): number | null {
  const lower = term.toLowerCase();
  if (!lower.includes('x')) return null;

  if (lower.endsWith('x')) {
    const rawCoef = lower.slice(0, -1);
    if (rawCoef === '' || rawCoef === '+') return 1;
    if (rawCoef === '-') return -1;
    if (rawCoef.startsWith('-(') && rawCoef.endsWith(')')) {
      const inner = parseScalarToken(rawCoef.slice(2, -1));
      return inner === null ? null : -inner;
    }
    if (rawCoef.startsWith('+(') && rawCoef.endsWith(')')) {
      return parseScalarToken(rawCoef.slice(2, -1));
    }
    return parseScalarToken(rawCoef);
  }

  const xOverDen = /^([+-]?)(?:(\d+(?:\.\d+)?))?x\/([+-]?[1-9]\d*(?:\.\d+)?)$/.exec(lower);
  if (xOverDen) {
    const sign = xOverDen[1] === '-' ? -1 : 1;
    const num = xOverDen[2] ? Number(xOverDen[2]) : 1;
    const den = Number(xOverDen[3]);
    if (Number.isFinite(num) && Number.isFinite(den) && den !== 0) {
      return (sign * num) / den;
    }
  }

  return null;
}

function parseLinearFunction(
  functionExpr?: string,
  kProp?: number,
  bProp?: number,
): ParsedLinearFunction {
  if (typeof kProp === 'number' && Number.isFinite(kProp) && typeof bProp === 'number' && Number.isFinite(bProp)) {
    const signB = bProp === 0 ? '' : bProp > 0 ? ` + ${formatNumber(bProp)}` : ` - ${formatNumber(Math.abs(bProp))}`;
    const kPart =
      kProp === 0
        ? `${formatNumber(bProp)}`
        : kProp === 1
        ? `x${signB}`
        : kProp === -1
        ? `-x${signB}`
        : `${formatNumber(kProp)}x${signB}`;
    return {
      k: kProp,
      b: bProp,
      lhs: 'y',
      displayExpr: functionExpr?.trim() || `y = ${kPart}`,
    };
  }

  const raw = (functionExpr ?? '').trim();
  if (!raw) {
    return { k: 2, b: 3, lhs: 'f(x)', displayExpr: 'f(x) = 2x + 3' };
  }

  const normalized = raw
    .replace(/[−–—]/g, '-')
    .replace(/[·×*]/g, '')
    .replace(/\s+/g, '');

  let lhs = 'f(x)';
  let rhs = normalized;
  const eqIdx = normalized.indexOf('=');
  if (eqIdx >= 0) {
    lhs = normalized.slice(0, eqIdx) || 'y';
    rhs = normalized.slice(eqIdx + 1);
  }

  const terms = rhs
    .replace(/(?<!^|\()-/g, '+-')
    .split('+')
    .map((t) => t.trim())
    .filter((t) => t.length > 0);

  let parsedK = 0;
  let parsedB = 0;
  let valid = terms.length > 0;

  for (const term of terms) {
    if (term.toLowerCase().includes('x')) {
      const coef = parseXTermCoefficient(term);
      if (coef === null || !Number.isFinite(coef)) {
        valid = false;
        break;
      }
      parsedK += coef;
    } else {
      const val = parseScalarToken(term);
      if (val === null || !Number.isFinite(val)) {
        valid = false;
        break;
      }
      parsedB += val;
    }
  }

  if (!valid) {
    return {
      k: 2,
      b: 3,
      lhs: 'f(x)',
      displayExpr: 'f(x) = 2x + 3',
    };
  }

  return {
    k: Object.is(parsedK, -0) ? 0 : parsedK,
    b: Object.is(parsedB, -0) ? 0 : parsedB,
    lhs,
    displayExpr: raw.includes('=') ? raw : `f(x) = ${raw}`,
  };
}

function formatNumber(n: number): string {
  const clean = Object.is(n, -0) ? 0 : Math.round(n * 100) / 100;
  if (Object.is(clean, -0) || clean === 0) return '0';
  return Number.isInteger(clean) ? String(clean) : String(Number(clean.toFixed(2)));
}

export const MathFunctionGraph: React.FC<MathFunctionGraphProps> = ({
  functionExpr,
  points: propPoints,
  k: kProp,
  b: bProp,
}) => {
  const { t } = useTranslation();
  const prefersReducedMotion =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const sliderId = useId();

  const parsed = useMemo(
    () => parseLinearFunction(functionExpr, kProp, bProp),
    [functionExpr, kProp, bProp],
  );

  const calcY = React.useCallback(
    (x: number): number => {
      const val = parsed.k * x + parsed.b;
      return Object.is(val, -0) ? 0 : Math.round(val * 100) / 100;
    },
    [parsed.k, parsed.b],
  );

  const displayPoints = useMemo<GraphPoint[]>(() => {
    if (propPoints && propPoints.length > 0) {
      return propPoints;
    }
    const pts: GraphPoint[] = [{ x: 0, y: calcY(0) }];
    if (parsed.k !== 0) {
      const xZero = -parsed.b / parsed.k;
      if (
        Math.abs(xZero) > 1e-9 &&
        Math.abs(xZero) <= 5 &&
        Math.abs(xZero * 2 - Math.round(xZero * 2)) < 1e-9
      ) {
        pts.push({ x: Object.is(xZero, -0) ? 0 : xZero, y: 0 });
      }
    }
    for (const sampleX of [1, 2]) {
      if (!pts.some((p) => Math.abs(p.x - sampleX) < 1e-9)) {
        pts.push({ x: sampleX, y: calcY(sampleX) });
      }
    }
    return pts;
  }, [propPoints, parsed.k, parsed.b, calcY]);

  const bounds = useMemo(() => {
    const xs = [-3, 5, ...displayPoints.map((p) => p.x)];
    const xMin = Math.min(-3, Math.floor(Math.min(...xs)));
    const xMax = Math.max(5, Math.ceil(Math.max(...xs)));

    const ys = [
      -4,
      6,
      calcY(xMin),
      calcY(xMax),
      ...displayPoints.map((p) => p.y),
    ];
    const rawMinY = Math.min(...ys);
    const rawMaxY = Math.max(...ys);
    const ySpan = rawMaxY - rawMinY;
    const yStep = ySpan > 40 ? 10 : ySpan > 18 ? 4 : 2;
    const yMin = Math.min(-4, Math.floor(rawMinY / yStep) * yStep);
    const yMax = Math.max(6, Math.ceil(rawMaxY / yStep) * yStep);

    const xTicks: number[] = [];
    for (let gx = xMin; gx <= xMax; gx += 1) {
      xTicks.push(gx);
    }

    const yTicks: number[] = [];
    for (let gy = yMin; gy <= yMax; gy += yStep) {
      yTicks.push(gy);
    }
    if (!yTicks.includes(0)) yTicks.push(0);
    yTicks.sort((a, b) => a - b);

    return { xMin, xMax, yMin, yMax, xTicks, yTicks };
  }, [displayPoints, calcY]);

  const [sliderX, setSliderX] = useState<number>(1);

  useEffect(() => {
    setSliderX(Math.min(bounds.xMax, Math.max(bounds.xMin, 1)));
  }, [parsed.displayExpr, bounds.xMin, bounds.xMax]);

  const clampedX = Math.min(bounds.xMax, Math.max(bounds.xMin, sliderX));
  const currentY = calcY(clampedX);

  // 4-quadrant SVG coordinate transformation
  const padLeft = 44;
  const padRight = 368;
  const padTop = 26;
  const padBottom = 268;
  const plotW = padRight - padLeft;
  const plotH = padBottom - padTop;

  const toSvgX = (x: number) =>
    padLeft + ((x - bounds.xMin) / Math.max(1, bounds.xMax - bounds.xMin)) * plotW;
  const toSvgY = (y: number) =>
    padBottom - ((y - bounds.yMin) / Math.max(1, bounds.yMax - bounds.yMin)) * plotH;

  const originSvgX = toSvgX(0);
  const originSvgY = toSvgY(0);

  const evalLabel = parsed.lhs.includes('(')
    ? `${parsed.lhs.replace(/\(.*\)/, `(${formatNumber(clampedX)})`)}`
    : `y(${formatNumber(clampedX)})`;

  return (
    <div className="bg-slate-900 text-white rounded-2xl p-5 sm:p-6 border border-slate-800 shadow-lg space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <span className="inline-flex items-center rounded-full bg-indigo-500/15 px-3.5 py-1 text-xs font-semibold text-indigo-300">
            {t('lesson.interactiveGraph')}
          </span>
          <h4 className="text-lg sm:text-xl font-bold text-white font-mono">
            {parsed.displayExpr}
          </h4>
        </div>
        <div className="rounded-xl bg-slate-800/90 border border-slate-700/80 px-3.5 py-2 text-right">
          <span className="text-[11px] text-slate-400 block">{t('lesson.currentValue')}</span>
          <span className="text-sm font-bold text-emerald-300 font-mono">
            {evalLabel} = <strong className="text-white text-base">{formatNumber(currentY)}</strong>
          </span>
        </div>
      </div>

      {/* Key Coordinate Badges */}
      <div className="flex flex-wrap gap-2" aria-label="Nuqtalar">
        {displayPoints.map((pt, idx) => (
          <span
            key={`chip-${idx}-${pt.x}-${pt.y}`}
            className="inline-flex items-center gap-1.5 rounded-full border border-teal-500/30 bg-teal-500/10 px-2.5 py-1 text-xs font-mono font-semibold text-teal-200"
          >
            ({formatNumber(pt.x)}, {formatNumber(pt.y)})
            {pt.label ? <span className="text-slate-300 font-sans">· {pt.label}</span> : null}
          </span>
        ))}
      </div>

      {/* 4-Quadrant SVG Canvas */}
      <div className="w-full h-60 sm:h-64 bg-slate-950/90 rounded-xl border border-slate-800 relative overflow-hidden flex items-center justify-center p-2">
        <svg viewBox="0 0 400 296" className="w-full h-full" role="img" aria-label={parsed.displayExpr}>
          {/* Grid lines */}
          {bounds.xTicks.map((gx) => (
            <line
              key={`gx-${gx}`}
              x1={toSvgX(gx)}
              y1={padTop}
              x2={toSvgX(gx)}
              y2={padBottom}
              stroke={gx === 0 ? 'transparent' : 'rgba(255,255,255,0.07)'}
              strokeDasharray="3 3"
            />
          ))}
          {bounds.yTicks.map((gy) => (
            <line
              key={`gy-${gy}`}
              x1={padLeft}
              y1={toSvgY(gy)}
              x2={padRight}
              y2={toSvgY(gy)}
              stroke={gy === 0 ? 'transparent' : 'rgba(255,255,255,0.07)'}
              strokeDasharray="3 3"
            />
          ))}

          {/* 4-Quadrant Coordinate Axes through (0, 0) */}
          <line
            x1={padLeft - 6}
            y1={originSvgY}
            x2={padRight + 10}
            y2={originSvgY}
            stroke="#94a3b8"
            strokeWidth="2"
          />
          <line
            x1={originSvgX}
            y1={padBottom + 8}
            x2={originSvgX}
            y2={padTop - 8}
            stroke="#94a3b8"
            strokeWidth="2"
          />
          <text x={padRight + 14} y={originSvgY + 4} fill="#cbd5e1" fontSize="11" fontWeight="bold">
            X
          </text>
          <text x={originSvgX + 6} y={padTop - 6} fill="#cbd5e1" fontSize="11" fontWeight="bold">
            Y
          </text>

          {/* X Axis Tick Labels */}
          {bounds.xTicks
            .filter((lx) => lx !== 0)
            .map((lx) => (
              <text
                key={`lx-${lx}`}
                x={toSvgX(lx)}
                y={Math.min(padBottom + 15, originSvgY + 14)}
                fill="#94a3b8"
                fontSize="9.5"
                textAnchor="middle"
              >
                {lx}
              </text>
            ))}

          {/* Y Axis Tick Labels */}
          {bounds.yTicks
            .filter((ly) => ly !== 0)
            .map((ly) => (
              <text
                key={`ly-${ly}`}
                x={Math.max(28, originSvgX - 7)}
                y={toSvgY(ly) + 3}
                fill="#94a3b8"
                fontSize="9.5"
                textAnchor="end"
              >
                {ly}
              </text>
            ))}

          {/* Origin label */}
          <text x={originSvgX - 6} y={originSvgY + 13} fill="#94a3b8" fontSize="9.5" textAnchor="end">
            0
          </text>

          {/* Dynamic Linear Function Line across [xMin, xMax] */}
          <line
            x1={toSvgX(bounds.xMin)}
            y1={toSvgY(calcY(bounds.xMin))}
            x2={toSvgX(bounds.xMax)}
            y2={toSvgY(calcY(bounds.xMax))}
            stroke="#4f46e5"
            strokeWidth="3"
            strokeLinecap="round"
          />

          {/* Step-Provided / Intercept Points */}
          {displayPoints.map((pt, i) => (
            <g key={`pt-${i}-${pt.x}-${pt.y}`}>
              <circle
                cx={toSvgX(pt.x)}
                cy={toSvgY(pt.y)}
                r="5"
                fill="#10b981"
                stroke="#ffffff"
                strokeWidth="2"
              />
              <text
                x={toSvgX(pt.x) + 7}
                y={toSvgY(pt.y) - 6}
                fill="#e2e8f0"
                fontSize="9.5"
                fontFamily="monospace"
              >
                ({formatNumber(pt.x)}, {formatNumber(pt.y)})
              </text>
            </g>
          ))}

          {/* Active User Slider Point */}
          <circle
            cx={toSvgX(clampedX)}
            cy={toSvgY(currentY)}
            r="7.5"
            fill="#f59e0b"
            stroke="#ffffff"
            strokeWidth="2.5"
            style={{
              transition: prefersReducedMotion ? 'none' : 'cx 160ms ease-out, cy 160ms ease-out',
            }}
            className="drop-shadow-lg"
          />
        </svg>
      </div>

      {/* Interactive Slider */}
      <div className="space-y-1.5">
        <div className="flex justify-between text-xs text-slate-300">
          <label htmlFor={sliderId}>{t('lesson.changeX')}</label>
          <span className="font-mono font-bold text-white">
            x = {formatNumber(clampedX)} → y = {formatNumber(currentY)}
          </span>
        </div>
        <input
          id={sliderId}
          type="range"
          min={bounds.xMin}
          max={bounds.xMax}
          step="1"
          value={clampedX}
          onChange={(e) => setSliderX(Number(e.target.value))}
          className="w-full accent-indigo-500 cursor-pointer h-2 bg-slate-800 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900"
        />
      </div>
    </div>
  );
};
