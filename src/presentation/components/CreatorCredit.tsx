import { useTranslation } from '@/core/locales/useTranslation';
import { Send } from 'lucide-react';

// Public contact of the founder; keep in sync with the pitch page.
export const CREATOR_TELEGRAM_URL = 'https://t.me/pirimovuktam';

export function CreatorCredit({ tone = 'light', className = '' }: { tone?: 'light' | 'dark'; className?: string }) {
  const { t } = useTranslation();
  const dark = tone === 'dark';
  return (
    <a
      href={CREATOR_TELEGRAM_URL}
      target="_blank"
      rel="noreferrer"
      className={`group inline-flex items-center gap-2.5 py-1 ${className}`}
    >
      <span
        className={`grid size-7 shrink-0 place-items-center rounded-full transition-colors ${
          dark
            ? 'bg-white/10 text-indigo-200 group-hover:bg-indigo-200 group-hover:text-slate-900'
            : 'bg-sand text-brand-dark group-hover:bg-brand group-hover:text-white'
        }`}
      >
        <Send aria-hidden="true" className="size-3.5" />
      </span>
      <span className="min-w-0">
        <span className={`block text-[10px] font-bold uppercase tracking-[0.08em] ${dark ? 'text-indigo-200/70' : 'text-slatefine'}`}>
          {t('creator.role')}
        </span>
        <span className={`block truncate text-xs font-bold transition-colors ${dark ? 'text-white group-hover:text-indigo-200' : 'text-ink group-hover:text-brand-dark'}`}>
          Pirimov Öktam
        </span>
      </span>
    </a>
  );
}
