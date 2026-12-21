import { useTranslation } from '@/core/locales/useTranslation';
import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import type { LessonStep } from '@/domain/entities/Lesson';

export type FunctionGraphVisualData = LessonStep['visualModelData'];

interface ParsedPolynomial {
  a: number; // x^2 coefficient
  b: number; // x coefficient
  c: number; // constant term
  label: string;
}

function parseSimpleFunctionExpr(expr?: string): ParsedPolynomial | null {
  if (!expr || typeof expr !== 'string') return null;
  const trimmed = expr.trim();
  if (!trimmed) return null;
  const rhs = trimmed.includes('=') ? trimmed.slice(trimmed.indexOf('=') + 1) : trimmed;
  const compact = rhs
    .replaceAll('−', '-')
    .replaceAll('–', '-')
    .replaceAll('²', '^2')
    .replaceAll('·', '*')
    .replaceAll('×', '*')
    .replace(/\s+/g, '');
  if (!compact || !/^[+-]?[0-9xX.*^+-]+$/.test(compact)) return null;

  // Split into signed additive terms (e.g. "2x-4" -> ["2x", "-4"], "5-2x" -> ["5", "-2x"])
  const terms = compact.match(/[+-]?[^+-]+/g);
  if (!terms || terms.length === 0) return null;

  let a = 0;
  let b = 0;
  let c = 0;
  for (const rawTerm of terms) {
    const term = rawTerm.toLowerCase().replaceAll('*', '');
    const quadMatch = term.match(/^([+-]?(?:\d+(?:\.\d+)?)?)x\^2$/);
    if (quadMatch) {
      const coeff = quadMatch[1];
      a += coeff === '' || coeff === '+' ? 1 : coeff === '-' ? -1 : Number(coeff);
      continue;
    }
    const linMatch = term.match(/^([+-]?(?:\d+(?:\.\d+)?)?)x$/);
    if (linMatch) {
      const coeff = linMatch[1];
      b += coeff === '' || coeff === '+' ? 1 : coeff === '-' ? -1 : Number(coeff);
      continue;
    }
    const num = Number(term);
    if (!Number.isFinite(num)) return null;
    c += num;
  }

  if (!Number.isFinite(a) || !Number.isFinite(b) || !Number.isFinite(c)) return null;
  return { a, b, c, label: trimmed };
}

function fitLinearFromPoints(points?: Array<{ x: number; y: number }>): ParsedPolynomial | null {
  if (!points || points.length < 2) return null;
  const p0 = points[0];
  const p1 = points.find((pt) => pt.x !== p0.x);
  if (!p1) return null;
  const b = (p1.y - p0.y) / (p1.x - p0.x);
  const c = p0.y - b * p0.x;
  if (!Number.isFinite(b) || !Number.isFinite(c)) return null;
  const sign = c < 0 ? ' - ' : c > 0 ? ' + ' : '';
  const constPart = c === 0 ? '' : `${sign}${Math.abs(Number(c.toFixed(2)))}`;
  const slopePart = b === 1 ? 'x' : b === -1 ? '-x' : `${Number(b.toFixed(2))}x`;
  return { a: 0, b, c, label: `y = ${slopePart}${constPart}` };
}

function roundNice(value: number): number {
  const rounded = Math.round(value * 100) / 100;
  return Object.is(rounded, -0) ? 0 : rounded;
}

export interface MathFunctionGraphProps {
  visualModelData?: FunctionGraphVisualData;
}

export const MathFunctionGraph: React.FC<MathFunctionGraphProps> = ({ visualModelData }) => {
  const { t } = useTranslation();

  const model = useMemo(() => {
    const parsed =
      parseSimpleFunctionExpr(visualModelData?.functionExpr) ??
      fitLinearFromPoints(visualModelData?.points) ?? {
        a: 0,
        b: 2,
        c: 3,
        label: visualModelData?.functionExpr?.trim() || 'f(x) = 2x + 3',
      };

    const evalY = (x: number) => roundNice(parsed.a * x * x + parsed.b * x + parsed.c);
    const points =
      visualModelData?.points && visualModelData.points.length > 0
        ? visualModelData.points
        : [0, 1, 2, 4].map((x) => ({ x, y: evalY(x), label: `(${x}, ${evalY(x)})` }));

    const xs = points.map((pt) => pt.x);
    const minPtX = Math.min(...xs, 0);
    const maxPtX = Math.max(...xs, 5);
    const sliderMin = Math.floor(minPtX);
    const sliderMax = Math.ceil(Math.max(maxPtX, sliderMin + 5));

    const sampleXs: number[] = [];
    const steps = 40;
    for (let i = 0; i <= steps; i++) {
      sampleXs.push(sliderMin + ((sliderMax - sliderMin) * i) / steps);
    }
    const allYs = [
      0,
      ...points.map((pt) => pt.y),
      ...sampleXs.map((x) => evalY(x)),
    ];
    const rawMinY = Math.min(...allYs);
    const rawMaxY = Math.max(...allYs);
    const yPad = Math.max(1, Math.ceil((rawMaxY - rawMinY) * 0.12));
    const yMin = Math.floor(rawMinY - (rawMinY < 0 ? yPad : 0));
    const yMax = Math.ceil(rawMaxY + yPad);
    const defaultSliderX = points.some((pt) => pt.x === 2)
      ? 2
      : points[points.length - 1]?.x ?? Math.min(4, sliderMax);

    return {
      parsed,
      evalY,
      points,
      sliderMin,
      sliderMax,
      yMin,
      yMax,
      sampleXs,
      defaultSliderX,
    };
  }, [visualModelData]);

  const [sliderX, setSliderX] = useState<number>(model.defaultSliderX);

  useEffect(() => {
    setSliderX(model.defaultSliderX);
  }, [model.defaultSliderX, visualModelData?.functionExpr]);

  const currentY = model.evalY(sliderX);

  // SVG coordinate transformation
  const xSpan = Math.max(1, model.sliderMax - model.sliderMin);
  const ySpan = Math.max(1, model.yMax - model.yMin);
  const toSvgX = (x: number) => 50 + ((x - model.sliderMin) / xSpan) * 300;
  const toSvgY = (y: number) => 260 - ((y - model.yMin) / ySpan) * 220;

  const axisY = model.yMin <= 0 && model.yMax >= 0 ? toSvgY(0) : 260;
  const axisX = model.sliderMin <= 0 && model.sliderMax >= 0 ? toSvgX(0) : 50;

  const xTicks = useMemo(() => {
    const step = Math.max(1, Math.ceil(xSpan / 6));
    const ticks: number[] = [];
    for (let x = model.sliderMin; x <= model.sliderMax; x += step) {
      ticks.push(x);
    }
    if (!ticks.includes(model.sliderMax)) ticks.push(model.sliderMax);
    return ticks;
  }, [model.sliderMin, model.sliderMax, xSpan]);

  const yTicks = useMemo(() => {
    const step = Math.max(1, Math.ceil(ySpan / 6));
    const start = Math.ceil(model.yMin / step) * step;
    const ticks: number[] = [];
    for (let y = start; y <= model.yMax; y += step) {
      ticks.push(y);
    }
    if (model.yMin <= 0 && model.yMax >= 0 && !ticks.includes(0)) ticks.push(0);
    return ticks.sort((a, b) => a - b);
  }, [model.yMin, model.yMax, ySpan]);

  const polylinePoints = model.sampleXs
    .map((x) => `${toSvgX(x).toFixed(1)},${toSvgY(model.evalY(x)).toFixed(1)}`)
    .join(' ');

  const formulaEvalDisplay = (() => {
    const { a, b, c } = model.parsed;
    const parts: string[] = [];
    if (a !== 0) parts.push(`${a} × (${sliderX})²`);
    if (b !== 0) parts.push(`${b} × ${sliderX}`);
    if (c !== 0 || parts.length === 0) {
      if (parts.length === 0) parts.push(`${c}`);
      else parts.push(c > 0 ? `+ ${c}` : `- ${Math.abs(c)}`);
    }
    return parts.join(' ').replace(/\s\+ -/g, ' - ');
  })();

  return (
    <div
      data-testid="math-function-graph"
      className="bg-slate-900 text-white rounded-2xl p-6 border border-slate-800 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="text-xs font-bold text-blue-400 uppercase tracking-wider">{t('lesson.interactiveGraph')}</span>
          <h4 className="text-lg font-bold text-white font-mono">{model.parsed.label}</h4>
        </div>
        <div className="text-right">
          <span className="text-xs text-slate-400 block">{t('lesson.currentValue')}</span>
          <span className="text-sm font-bold text-path font-mono">
            f({sliderX}) = {formulaEvalDisplay} = <strong className="text-white text-base">{currentY}</strong>
          </span>
        </div>
      </div>

      {/* SVG Canvas */}
      <div className="w-full h-56 bg-slate-950/80 rounded-xl border border-slate-800 relative overflow-hidden flex items-center justify-center p-2">
        <svg viewBox="0 0 400 300" className="w-full h-full">
          {/* Grid lines */}
          {xTicks.map((gx) => (
            <line
              key={`gx-${gx}`}
              x1={toSvgX(gx)}
              y1={40}
              x2={toSvgX(gx)}
              y2={260}
              stroke="rgba(255,255,255,0.07)"
              strokeDasharray="2 2"
            />
          ))}
          {yTicks.map((gy) => (
            <line
              key={`gy-${gy}`}
              x1={50}
              y1={toSvgY(gy)}
              x2={350}
              y2={toSvgY(gy)}
              stroke="rgba(255,255,255,0.07)"
              strokeDasharray="2 2"
            />
          ))}

          {/* Coordinate Axes */}
          <line x1="50" y1={axisY} x2="360" y2={axisY} stroke="#64748b" strokeWidth="2" />
          <line x1={axisX} y1="270" x2={axisX} y2="30" stroke="#64748b" strokeWidth="2" />
          <text x="365" y={axisY + 4} fill="#94a3b8" fontSize="11" fontWeight="bold">X</text>
          <text x={axisX - 5} y="25" fill="#94a3b8" fontSize="11" fontWeight="bold">Y</text>

          {/* Axis Labels */}
          {xTicks.map((lx) => (
            <text key={`lx-${lx}`} x={toSvgX(lx)} y="278" fill="#94a3b8" fontSize="10" textAnchor="middle">
              {lx}
            </text>
          ))}
          {yTicks.map((ly) => (
            <text key={`ly-${ly}`} x="38" y={toSvgY(ly) + 3} fill="#94a3b8" fontSize="10" textAnchor="end">
              {ly}
            </text>
          ))}

          {/* Function Curve / Line */}
          <polyline
            fill="none"
            points={polylinePoints}
            stroke="#3b82f6"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Predefined Static Points */}
          {model.points.map((pt, i) => (
            <g key={i}>
              <circle
                cx={toSvgX(pt.x)}
                cy={toSvgY(pt.y)}
                r="5"
                fill="#14b8a6"
                stroke="white"
                strokeWidth="2"
              />
              <text
                x={toSvgX(pt.x) + 8}
                y={toSvgY(pt.y) - 6}
                fill="#cbd5e1"
                fontSize="10"
                fontFamily="monospace"
              >
                {pt.label || `(${pt.x}, ${pt.y})`}
              </text>
            </g>
          ))}

          {/* Active User Slider Point */}
          <motion.circle
            cx={toSvgX(sliderX)}
            cy={toSvgY(currentY)}
            r="8"
            fill="#f59e0b"
            stroke="#ffffff"
            strokeWidth="3"
            className="drop-shadow-lg"
          />
        </svg>
      </div>

      {/* Interactive Slider */}
      <div className="space-y-1">
        <div className="flex justify-between text-xs text-slate-400">
          <span>{t('lesson.changeX')}</span>
          <span className="font-mono font-bold text-white">x = {sliderX}</span>
        </div>
        <input
          type="range"
          min={model.sliderMin}
          max={model.sliderMax}
          step="1"
          value={sliderX}
          onChange={(e) => setSliderX(Number(e.target.value))}
          className="w-full accent-blue-500 cursor-pointer h-2 bg-slate-800 rounded-lg"
        />
      </div>
    </div>
  );
};
