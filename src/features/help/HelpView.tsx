import { useTranslation } from '@/core/locales/useTranslation';
import { PageHeader } from '@/presentation/components/PageHeader';

const keys = ['plan', 'placement', 'streak', 'offline', 'ai', 'price', 'subjects', 'password', 'stillStuck'] as const;

export function HelpView() {
  const { t } = useTranslation();
  return (
    <div className="learning-page max-w-[48rem]! space-y-5">
      <PageHeader title={t('help.title')} />
      <p className="text-sm text-slatefine">{t('help.intro')}</p>
      <div className="space-y-2">
        {keys.map((key) => (
          <details key={key} className="group rounded-2xl border border-hairline bg-paper p-4 shadow-[var(--surface-shadow)]">
            <summary className="cursor-pointer text-sm font-extrabold text-ink marker:text-brand select-none">{t(`help.${key}`)}</summary>
            <p className="mt-2 text-sm leading-relaxed text-graphite">{t(`help.${key}Answer`)}</p>
          </details>
        ))}
      </div>
    </div>
  );
}
