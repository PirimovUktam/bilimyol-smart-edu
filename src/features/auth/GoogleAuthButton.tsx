import { useTranslation } from '@/core/locales/useTranslation';

interface GoogleAuthButtonProps {
  onClick: () => void;
  isLoading?: boolean;
  disabled?: boolean;
  variant?: 'default' | 'primary';
}

export function GoogleAuthButton({
  onClick,
  isLoading = false,
  disabled = false,
  variant = 'default',
}: GoogleAuthButtonProps) {
  const { t } = useTranslation();
  const isPrimary = variant === 'primary';

  const googleGlyph = (
    <svg className="size-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
      />
    </svg>
  );

  return (
    <button
      type="button"
      data-testid="google-auth-btn"
      data-variant={variant}
      disabled={disabled || isLoading}
      aria-busy={isLoading || undefined}
      onClick={onClick}
      className={
        isPrimary
          ? 'commonBtn inline-flex min-h-13 w-full cursor-pointer items-center justify-center gap-3 rounded-[var(--radius-control)] px-5 py-3 text-base font-bold transition-[background-color,border-color,transform,opacity] duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand active:scale-[0.99] disabled:pointer-events-none disabled:opacity-55 motion-reduce:transition-none'
          : 'inline-flex min-h-12 w-full cursor-pointer items-center justify-center gap-3 rounded-[var(--radius-control)] border border-[var(--control-border)] bg-paper px-5 py-3 text-sm font-bold text-ink shadow-xs transition-[background-color,border-color,transform,opacity] duration-200 hover:border-brand hover:bg-sand/70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand active:scale-[0.99] disabled:pointer-events-none disabled:opacity-55 motion-reduce:transition-none'
      }
    >
      {isLoading ? (
        <svg
          className={`size-4.5 animate-spin ${isPrimary ? 'text-current' : 'text-brand-dark'}`}
          fill="none"
          viewBox="0 0 24 24"
          aria-hidden="true"
        >
          <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
          <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z" />
        </svg>
      ) : isPrimary ? (
        <span className="grid size-7 shrink-0 place-items-center rounded-full bg-white shadow-xs">
          {googleGlyph}
        </span>
      ) : (
        googleGlyph
      )}
      <span>{isLoading ? t('auth.googleRedirecting') : t('auth.continueWithGoogle')}</span>
    </button>
  );
}
