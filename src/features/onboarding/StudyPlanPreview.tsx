import { ArrowRight, BookOpen, CalendarDays, ChevronDown, ClipboardCheck, Clock, Lock, Repeat2, Target } from 'lucide-react';
import { useId } from 'react';
import { useTranslation } from '@/core/locales/useTranslation';
import { getLocalizedNodeTitle } from '@/core/locales/courseLocalization';
import type { StudySession } from '@/domain/personalization/studyPlan';
import { Button } from '@/presentation/components/Button';

const icons = { lesson: BookOpen, review: Repeat2, checkpoint: ClipboardCheck, practice: Target };

export function StudyPlanPreview({ sessions, minutes, status, action, wide = false, sample = false }: {
  sessions: StudySession[];
  minutes: number;
  status?: 'chooseLevel' | 'loading' | 'unavailable' | 'empty';
  action?: { label: string; run: () => void };
  wide?: boolean;
  sample?: boolean;
}) {
  const { language, t } = useTranslation();
  const titleId = useId();
  const sessionCard = (session: StudySession, index: number) => (
    <li key={index} className={index === 0 ? 'border-l-2 border-brand bg-sand p-3' : 'border-l-2 border-hairline p-3'}>
      <div className="mb-2 flex items-center justify-between gap-2 text-xs font-bold text-brand-dark">
        <span>{t('studyPlan.session', { number: index + 1 })}</span>
        <span className="shrink-0 font-mono text-graphite">{t('studyPlan.duration', { minutes: session.minutes })}</span>
      </div>
      <div aria-hidden="true" className="mb-2 flex h-1 gap-0.5 overflow-hidden rounded-full bg-sand">
        {session.items.map((item) => <span key={item.id} className={item.ready ? 'basis-0 rounded-full bg-brand' : 'basis-0 rounded-full bg-slatefine/50'} style={{ flexGrow: item.estimatedMinutes }} />)}
        {session.minutes < minutes && <span className="basis-0" style={{ flexGrow: minutes - session.minutes }} />}
      </div>
      <ul className="grid gap-1.5">
        {session.items.map((item, itemIndex) => {
          const Icon = item.ready ? icons[item.kind] : Lock;
          return (
            <li key={item.id} className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-2 gap-y-1 text-sm leading-snug [&>button]:col-start-2 [&>button]:justify-self-start">
              <Icon aria-hidden="true" className={item.ready ? 'mt-0.5 size-3.5 shrink-0 text-brand-dark' : 'mt-0.5 size-3.5 shrink-0 text-slatefine'} />
              <span className="min-w-0 break-words">
                {getLocalizedNodeTitle({ title: item.title, titleRu: item.titleRu, skillId: item.skillId, isReinforcement: item.kind === 'practice' && /^(?:Mustahkamla[şs]h?|Закрепление):/i.test(item.title) }, language)}
                <span className="sr-only">{` · ${t(item.ready ? `studyPlan.${item.kind}` : 'studyPlan.locked')}`}</span>
              </span>
              {action && index === 0 && itemIndex === 0 && (
                <Button size="sm" onClick={action.run} className="min-h-11" rightIcon={<ArrowRight aria-hidden="true" className="size-4" />}>{action.label}</Button>
              )}
            </li>
          );
        })}
      </ul>
      {session.minutes > minutes && <p className="mt-2 text-xs text-graphite">{t('studyPlan.overBudget')}</p>}
    </li>
  );

  return (
    <section aria-labelledby={titleId} className="min-w-0 rounded-2xl border border-hairline bg-paper p-4 text-ink sm:p-5">
      <header className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="mb-2 flex items-center gap-2 text-xs font-semibold tracking-wide text-slatefine"><CalendarDays aria-hidden="true" className="size-4 text-brand-dark" />{t(wide ? 'studyPlan.nextSessions' : 'studyPlan.preview')}</div>
          <h2 id={titleId} className="text-2xl font-extrabold tracking-tight sm:text-[1.7rem]">{t(sample ? 'studyPlan.sample' : 'studyPlan.title')}</h2>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-sand px-3 py-1.5 text-xs font-semibold text-ink"><Clock aria-hidden="true" className="size-3.5 text-brand-dark" />{t('studyPlan.dailyBudget', { minutes })}</span>
      </header>
      <div aria-busy={status === 'loading'}>
        {sessions.length === 0 ? (
          <p className="rounded-xl border border-dashed border-hairline px-4 py-5 text-sm leading-relaxed text-graphite">{t(`studyPlan.${status ?? 'empty'}`)}</p>
        ) : (
          <>
            <p role="status" className="sr-only">{t('studyPlan.updated', { count: sessions.length, minutes: sessions[0].minutes })}</p>
            <ol className={wide ? 'grid gap-3 md:grid-cols-3' : ''}>
              {(wide ? sessions : sessions.slice(0, 1)).map(sessionCard)}
            </ol>
            {!wide && sessions.length > 1 && (
              <details className="group mt-2">
                <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-2 rounded-xl px-3 text-sm font-semibold text-graphite hover:bg-sand focus-visible:outline-2 focus-visible:outline-brand">
                  {t('studyPlan.laterSessions', { count: sessions.length - 1 })}
                  <ChevronDown aria-hidden="true" className="size-4 group-open:rotate-180" />
                </summary>
                <ol start={2} className="grid gap-2.5 pt-1">{sessions.slice(1).map((session, index) => sessionCard(session, index + 1))}</ol>
              </details>
            )}
          </>
        )}
      </div>
      {sessions.some((session) => session.items.some((item) => !item.ready)) && (
        <p className="mt-4 flex items-start gap-1.5 text-xs leading-relaxed text-graphite"><Lock aria-hidden="true" className="mt-0.5 size-3 shrink-0" />{t('studyPlan.afterPrerequisite')}</p>
      )}

    </section>
  );
}
