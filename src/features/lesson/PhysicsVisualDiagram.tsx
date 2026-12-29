import React, { useMemo, useState } from 'react';
import type { Language } from '@/core/preferences/preferences';
import type { PhysicsVisual } from '@/domain/entities/Lesson';
import { evaluatePhysicsSimulation, getDefaultPhysicsParams } from './physicsModels';
import { PhysicsSceneSvg } from './PhysicsSceneSvg';

export const PhysicsVisualDiagram: React.FC<{
  visual: PhysicsVisual;
  language?: Language;
}> = ({ visual, language = 'uz' }) => {
  const [selectedIdx, setSelectedIdx] = useState(0);
  const output = useMemo(
    () => evaluatePhysicsSimulation(visual.simKind, getDefaultPhysicsParams(visual.simKind), 0.8),
    [visual.simKind],
  );
  const activeCallout = visual.callouts[selectedIdx] ?? visual.callouts[0];

  return (
    <figure
      className="min-w-0 space-y-4 rounded-2xl border border-hairline bg-paper p-4 sm:p-5"
      aria-label={visual.altText}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <span className="highlight text-xs">
            {language === 'ru' ? 'ФИЗИЧЕСКАЯ ДИАГРАММА' : language === 'en' ? 'PHYSICS DIAGRAM' : 'FIZIK DIAGRAMMA'}
          </span>
          <figcaption className="mt-1 text-base font-extrabold text-ink sm:text-lg">
            {visual.title}
          </figcaption>
        </div>
      </div>

      <PhysicsSceneSvg output={output} ariaLabel={visual.altText} />

      {visual.callouts.length > 0 && (
        <div className="space-y-2.5">
          <div
            className="flex flex-wrap gap-2"
            role="group"
            aria-label={language === 'ru' ? 'Пояснения физических величин' : language === 'en' ? 'Physical quantities legend' : 'Fizik kattaliklar izohi'}
          >
            {visual.callouts.map((item, idx) => {
              const active = idx === selectedIdx;
              return (
                <button
                  key={`${item.symbol}-${idx}`}
                  type="button"
                  aria-pressed={active}
                  onClick={() => setSelectedIdx(idx)}
                  className={`min-h-11 cursor-pointer rounded-xl border px-3 py-2 text-left text-xs font-bold transition-colors sm:text-sm ${
                    active
                      ? 'border-brand bg-brand/10 text-brand-dark'
                      : 'border-hairline bg-canvas text-ink hover:bg-sand'
                  }`}
                >
                  <span className="font-mono font-extrabold">{item.symbol}</span>
                  <span className="ml-1.5 text-slatefine">— {item.label}</span>
                </button>
              );
            })}
          </div>

          {activeCallout && (
            <div
              className="rounded-xl border-l-4 border-brand bg-sand/70 px-3.5 py-2.5 text-xs text-ink sm:text-sm"
              aria-live="polite"
            >
              <strong className="font-mono text-brand-dark">{activeCallout.symbol}</strong>:{' '}
              <span className="font-semibold">{activeCallout.label}</span>
              {activeCallout.valueHint && (
                <span className="ml-1.5 text-slatefine">({activeCallout.valueHint})</span>
              )}
            </div>
          )}
        </div>
      )}

      <p className="text-xs leading-relaxed text-slatefine sm:text-sm">{visual.caption}</p>
    </figure>
  );
};
