import { useTranslation } from '@/core/locales/useTranslation';
import type { DailyActivitySummary } from '@/domain/repositories/ILearnerRepository';

const WEEKDAY_LABELS: Record<'uz' | 'ru' | 'en', readonly string[]> = {
  // Date#getUTCDay(): 0=Sun, 1=Mon, 2=Tue, 3=Wed, 4=Thu, 5=Fri, 6=Sat
  uz: ['Yak', 'Du', 'Se', 'Çor', 'Pay', 'Jum', 'Şan'],
  ru: ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб'],
  en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'],
};

function formatLocalizedWeekday(isoDate: string, language: 'uz' | 'ru' | 'en'): string {
  const dayIndex = new Date(isoDate + 'T00:00:00Z').getUTCDay();
  const table = WEEKDAY_LABELS[language] ?? WEEKDAY_LABELS.uz;
  return Number.isInteger(dayIndex) && dayIndex >= 0 && dayIndex <= 6
    ? table[dayIndex]
    : isoDate.slice(-2);
}

export function WeeklyActivity({ days, dailyMinutes = 15 }: { days: DailyActivitySummary[]; dailyMinutes?: number }) {
  const { t, language } = useTranslation();
  const target = Math.max(dailyMinutes, 1);
  const max = Math.max(...days.map((day) => day.activeMinutes), target, 1);
  const total = days.reduce((sum, day) => sum + day.activeMinutes, 0);
  const targetPct = Math.min(96, Math.max(4, Math.round((100 * target) / max)));

  return (
    <figure className="space-y-3">
      <figcaption className="flex flex-wrap items-center justify-between gap-2 text-sm text-slatefine">
        <span>{t('dynamic.activitySummary', { days: days.length, minutes: total })}</span>
        <span className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-brand-dark">
          <span aria-hidden="true" className="inline-block w-3 border-t border-dashed border-brand-dark" />
          {target} {t('dashboard.min')}
        </span>
      </figcaption>
      <div className="relative">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 z-10 h-20"
        >
          <div
            className="absolute inset-x-0 border-t border-dashed border-brand-dark/55"
            style={{ bottom: `${targetPct}%` }}
          />
        </div>
        <ol
          className={'grid min-h-28 ' + (days.length <= 7 ? 'gap-1 sm:gap-1.5' : 'gap-0.5 sm:gap-1')}
          style={{ gridTemplateColumns: 'repeat(' + Math.max(days.length, 1) + ',minmax(0,1fr))' }}
          aria-label={t('progress.dailyTime')}
        >
          {days.map(({ date, activeMinutes, questionsAnswered }, index) => {
            const weekdayLabel = formatLocalizedWeekday(date, language);
            const label = days.length <= 7 ? weekdayLabel : date.slice(-2);
            const answered = questionsAnswered ?? 0;
            const summary = `${weekdayLabel} (${date}) · ${t('dynamic.minutes', { count: activeMinutes })} · ${t('progress.parentReportQuestions')}: ${answered}`;
            const barPct = Math.min(100, Math.round((100 * activeMinutes) / max));
            const metGoal = activeMinutes >= target;
            return (
              <li
                key={date}
                className="flex min-w-0 flex-col gap-2 text-center"
                aria-label={summary}
                title={summary}
              >
                <div aria-hidden="true" className="flex h-20 items-end overflow-hidden rounded-t-lg bg-sand">
                  <div
                    className={
                      'w-full rounded-t-lg transition-[height] duration-300 motion-reduce:transition-none ' +
                      (metGoal ? 'bg-mint' : 'bg-brand')
                    }
                    style={{ height: `${barPct}%` }}
                  />
                </div>
                <span aria-hidden="true" className="h-4 whitespace-nowrap text-[12px] font-semibold text-slatefine">
                  {(days.length <= 7 || index % 5 === 0) && label}
                </span>
              </li>
            );
          })}
        </ol>
      </div>
      {total === 0 && <p className="text-xs text-slatefine">{t('progress.noTime')}</p>}
    </figure>
  );
}
