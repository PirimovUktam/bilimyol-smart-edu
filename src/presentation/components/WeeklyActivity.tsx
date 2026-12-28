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

export function WeeklyActivity({ days }: { days: DailyActivitySummary[] }) {
  const { t, language } = useTranslation();
  const max = Math.max(...days.map((day) => day.activeMinutes), 1);
  const total = days.reduce((sum, day) => sum + day.activeMinutes, 0);
  return (
    <figure className="space-y-3">
      <figcaption className="text-sm text-slatefine">
        {t('dynamic.activitySummary', { days: days.length, minutes: total })}
      </figcaption>
      <ol
        className={'grid min-h-28 ' + (days.length <= 7 ? 'gap-1 sm:gap-1.5' : 'gap-0.5 sm:gap-1')}
        style={{ gridTemplateColumns: 'repeat(' + Math.max(days.length, 1) + ',minmax(0,1fr))' }}
        aria-label={t('progress.dailyTime')}
      >
        {days.map(({ date, activeMinutes }, index) => {
          const label = days.length <= 7 ? formatLocalizedWeekday(date, language) : date.slice(-2);
          return (
            <li
              key={date}
              className="flex min-w-0 flex-col justify-end gap-2 text-center"
              aria-label={date + ', ' + t('dynamic.minutes', { count: activeMinutes })}
              title={date + ' · ' + t('dynamic.minutes', { count: activeMinutes })}
            >
              <div aria-hidden="true" className="flex h-20 items-end overflow-hidden rounded-t-lg bg-sand">
                <div className="w-full rounded-t-lg bg-brand" style={{ height: (100 * activeMinutes / max) + '%' }} />
              </div>
              <span aria-hidden="true" className="h-4 whitespace-nowrap text-[11px] font-semibold text-slatefine">
                {(days.length <= 7 || index % 5 === 0) && label}
              </span>
            </li>
          );
        })}
      </ol>
      {total === 0 && <p className="text-xs text-slatefine">{t('progress.noTime')}</p>}
    </figure>
  );
}
