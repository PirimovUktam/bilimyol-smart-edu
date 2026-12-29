import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from 'lucide-react';
import { useReducedMotion } from 'framer-motion';
import content from '../../../content/computer-literacy/motion.json';
import { useTranslation } from '@/core/locales/useTranslation';
import { normalizeUzbekData } from '@/core/locales/uzbekAlphabet';

interface ComputerMotionStep { title: string; detail: string; activeNode: number; values: string[]; }
interface ComputerMotionSequence { id: string; lessonId: string; title: string; nodes: string[]; steps: ComputerMotionStep[]; }
const normalizedSequences: ComputerMotionSequence[] = normalizeUzbekData(
  content.sequences,
  'course_computer_literacy_01',
);
const motionForLesson = (lessonId?: string) => normalizedSequences.filter((sequence) => sequence.lessonId === lessonId);

function MotionSequence({ sequence }: { sequence: ComputerMotionSequence }) {
  const { t } = useTranslation();
  const [stepIndex, setStepIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const prefersReducedMotion = useReducedMotion();
  const step = sequence.steps[stepIndex];
  const last = sequence.steps.length - 1;
  useEffect(() => {
    if (prefersReducedMotion) {
      if (playing) setPlaying(false);
      return;
    }
    if (!playing) return;
    const timer = window.setTimeout(() => {
      if (stepIndex < last) setStepIndex(stepIndex + 1);
      else setPlaying(false);
    }, 2200);
    return () => window.clearTimeout(timer);
  }, [last, playing, prefersReducedMotion, stepIndex]);
  const jump = (index: number) => { setPlaying(false); setStepIndex(Math.max(0, Math.min(last, index))); };
  const buttonClass = 'inline-flex min-h-11 items-center gap-2 rounded-lg border border-hairline bg-paper px-3 py-2 text-sm font-semibold text-ink focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand disabled:opacity-50';
  return <section aria-labelledby={`${sequence.id}-title`} className="min-w-0 space-y-3 border-t border-hairline pt-4" data-motion-id={sequence.id}>
    <h4 id={`${sequence.id}-title`} className="text-base font-bold text-ink">{sequence.title}</h4>
    <div aria-hidden="true" className="px-2 text-brand">
      <svg viewBox="0 0 320 28" className="h-7 w-full" fill="none">
        <path d="M12 14H308" stroke="currentColor" strokeWidth="2" />
        {sequence.nodes.map((node, index) => <circle key={node} cx={12 + index * 296 / (sequence.nodes.length - 1)} cy="14" r="4" fill="currentColor" />)}
        <circle cx="12" cy="14" r="9" fill="currentColor" className="motion-safe:transition-transform motion-safe:duration-500 motion-safe:ease-in-out" style={{ transform: `translateX(${step.activeNode * 296 / (sequence.nodes.length - 1)}px)` }} />
      </svg>
    </div>
    <ol className="grid min-w-0 gap-2 sm:grid-flow-col sm:auto-cols-fr">
      {sequence.nodes.map((node, index) => <li key={node} aria-current={step.activeNode === index ? 'step' : undefined} className={`min-w-0 border-s-2 px-3 py-2 ${step.activeNode === index ? 'border-brand bg-sand' : 'border-hairline bg-canvas'}`}>
        <strong className="block break-words text-sm text-ink">{node}</strong><span className="mt-1 block break-words text-xs text-slatefine">{step.values[index]}</span>
      </li>)}
    </ol>
    <div aria-live="polite" aria-atomic="true" className="space-y-1">
      <p className="text-sm font-bold text-ink">{stepIndex + 1}/{sequence.steps.length}. {step.title}</p>
      <p className="text-sm leading-relaxed text-slatefine">{step.detail}</p>
    </div>
    <div className="flex flex-wrap gap-2" role="group" aria-label={`${sequence.title}: ${t('lesson.motionControlsSuffix')}`}>
      <button type="button" className={buttonClass} onClick={() => jump(stepIndex - 1)} disabled={stepIndex === 0}><ChevronLeft aria-hidden="true" className="size-4" />{t('lesson.motionPrev')}</button>
      <button type="button" className={buttonClass} aria-pressed={playing} disabled={Boolean(prefersReducedMotion)} onClick={() => { if (!playing && stepIndex === last) setStepIndex(0); setPlaying(!playing); }}>{playing ? <Pause aria-hidden="true" className="size-4" /> : <Play aria-hidden="true" className="size-4" />}{prefersReducedMotion ? t('lesson.motionManualMode') : playing ? t('lesson.motionPause') : t('lesson.motionPlay')}</button>
      <button type="button" className={buttonClass} onClick={() => jump(stepIndex + 1)} disabled={stepIndex === last}>{t('lesson.motionNext')}<ChevronRight aria-hidden="true" className="size-4" /></button>
      <button type="button" className={buttonClass} onClick={() => jump(0)}><RotateCcw aria-hidden="true" className="size-4" />{t('lesson.motionRestart')}</button>
    </div>
    <details className="text-sm text-slatefine"><summary className="min-h-11 cursor-pointer py-2 font-semibold text-brand-dark">{t('lesson.motionReadAll')}</summary><ol className="list-decimal space-y-2 ps-5">{sequence.steps.map((item) => <li key={item.title}><strong>{item.title}.</strong> {item.detail}</li>)}</ol></details>
  </section>;
}

export function ComputerLiteracyMotion({ lessonId }: { lessonId?: string }) {
  return <>{motionForLesson(lessonId).map((sequence) => <MotionSequence key={sequence.id} sequence={sequence} />)}</>;
}
