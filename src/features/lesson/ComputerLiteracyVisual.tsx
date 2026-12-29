import { useState } from 'react';
import { ArrowRight, Cpu, Folder, HardDrive, Keyboard, Monitor, Mouse, MemoryStick, Network, Printer } from 'lucide-react';
import { useTranslation } from '@/core/locales/useTranslation';
import type { ComputerVisual } from '@/domain/entities/Lesson';
import { ComputerLiteracyMotion } from './ComputerLiteracyMotion';

const icons = [Cpu, MemoryStick, HardDrive, Monitor, Keyboard, Mouse, Folder, Printer, Network];

export function ComputerLiteracyVisual({ visual, lessonId }: { visual: ComputerVisual; lessonId?: string }) {
  const { t } = useTranslation();
  const [selected, setSelected] = useState(0);
  const labels = visual.labels.filter(Boolean);
  const selectedLabel = labels[selected] ?? labels[0] ?? visual.title;

  return (
    <figure className="min-w-0 space-y-3 rounded-2xl border border-hairline bg-paper p-4 sm:p-5" aria-label={visual.altText}>
      <figcaption className="text-base font-bold text-ink">{visual.title}</figcaption>
      {visual.kind === 'flow' ? (
        <ol className="flex flex-col gap-2 sm:flex-row sm:items-stretch sm:gap-1">
          {labels.map((label, index) => (
            <li key={`${label}-${index}`} className="flex min-w-0 flex-1 items-center gap-1">
              <div className="flex min-h-16 min-w-0 flex-1 items-center gap-2 rounded-xl bg-sand px-3 py-2">
                <span className="grid size-7 shrink-0 place-items-center rounded-full bg-brand text-xs font-bold text-white">{index + 1}</span>
                <span className="min-w-0 break-words text-sm font-semibold text-ink">{label}</span>
              </div>
              {index < labels.length - 1 && <ArrowRight aria-hidden="true" className="mx-auto size-4 shrink-0 rotate-90 text-brand sm:rotate-0" />}
            </li>
          ))}
        </ol>
      ) : visual.kind === 'hierarchy' ? (
        <ol className="mx-auto max-w-xl space-y-2">
          {labels.map((label, index) => (
            <li key={`${label}-${index}`} style={{ marginInlineStart: `${Math.min(index, 3) * 1.25}rem` }} className="flex items-center gap-2 rounded-lg bg-sand px-3 py-2 text-sm font-semibold text-ink">
              <Folder aria-hidden="true" className="size-4 shrink-0 text-brand" />{label}
            </li>
          ))}
        </ol>
      ) : visual.kind === 'keyboard' ? (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {labels.map((label, index) => {
            const Icon = icons[index % icons.length];
            return <button key={`${label}-${index}`} type="button" aria-pressed={selected === index} onClick={() => setSelected(index)} className="flex min-h-12 items-center gap-2 rounded-lg border border-hairline bg-canvas px-3 py-2 text-left text-sm font-semibold text-ink hover:border-brand active:bg-sand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
              <Icon aria-hidden="true" className="size-4 shrink-0 text-brand" />{label}
            </button>;
          })}
        </div>
      ) : visual.kind === 'anatomy' ? (
        <div className="grid min-w-0 gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(12rem,.75fr)]">
          <div className="grid grid-cols-2 gap-2">
            {labels.map((label, index) => {
              const Icon = icons[index % icons.length];
              return <button key={`${label}-${index}`} type="button" aria-pressed={selected === index} onClick={() => setSelected(index)} className="flex min-h-14 min-w-0 items-center gap-2 rounded-lg border border-hairline bg-sand px-3 py-2 text-left text-sm font-semibold text-ink hover:border-brand active:bg-sand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
                <Icon aria-hidden="true" className="size-4 shrink-0 text-brand" /><span className="break-words">{label}</span>
              </button>;
            })}
          </div>
          <div className="flex min-h-28 flex-col justify-center border-s-2 border-brand ps-4" aria-live="polite">
            <span className="text-xs font-semibold text-slatefine">{t('lesson.selectedPart')}</span>
            <strong className="break-words text-lg text-ink">{selectedLabel}</strong>
            <span className="text-sm text-slatefine">{visual.caption}</span>
          </div>
        </div>
      ) : visual.kind === 'comparison' ? (
        <div className="grid gap-2 sm:grid-cols-2">
          {labels.map((label, index) => <div key={`${label}-${index}`} className="flex min-h-14 items-center gap-3 border-s-2 border-brand bg-sand px-3 py-2">
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-paper text-sm font-bold text-brand">{index + 1}</span>
            <span className="break-words text-sm font-semibold text-ink">{label}</span>
          </div>)}
        </div>
      ) : visual.kind === 'spreadsheet' ? (
        <div className="overflow-x-auto rounded-lg border border-hairline">
          <table className="w-full border-collapse text-left text-sm">
            <tbody>{labels.map((label, index) => <tr key={`${label}-${index}`} className="border-b border-hairline last:border-b-0">
              <th scope="row" className="w-12 bg-sand px-3 py-2 font-mono text-xs text-slatefine">{String.fromCharCode(65 + (index % 26))}</th>
              <td className="px-3 py-2 text-ink">{label}</td>
              <td className="w-12 border-s border-hairline bg-canvas px-3 py-2 text-center font-mono text-xs text-slatefine">{index + 1}</td>
            </tr>)}</tbody>
          </table>
        </div>
      ) : (
        <div className="grid gap-2 sm:grid-cols-2">
          {labels.map((label, index) => <button key={`${label}-${index}`} type="button" aria-pressed={selected === index} onClick={() => setSelected(index)} className="flex min-h-14 items-center gap-3 rounded-lg bg-sand px-3 py-2 text-left hover:bg-muted active:bg-sand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand">
            <span className="grid size-8 shrink-0 place-items-center rounded-full bg-paper text-sm font-bold text-brand">{index + 1}</span>
            <span className="break-words text-sm font-semibold text-ink">{label}</span>
          </button>)}
        </div>
      )}
      <p className="text-sm leading-relaxed text-slatefine" aria-live="polite">{visual.caption}</p>
      <ComputerLiteracyMotion lessonId={lessonId} />
    </figure>
  );
}
