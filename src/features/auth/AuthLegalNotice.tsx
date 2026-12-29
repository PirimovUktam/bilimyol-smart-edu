import { useTranslation } from '@/core/locales/useTranslation';

export function AuthLegalNotice() {
  const { t } = useTranslation();

  return (
    <p className="mt-5 text-center text-xs leading-relaxed text-slatefine">
      {t('auth.termsNoticePrefix')}{' '}
      <a
        href="/terms"
        className="font-semibold text-brand-dark underline decoration-brand-dark/40 underline-offset-2 hover:decoration-brand-dark"
      >
        {t('auth.termsOfService')}
      </a>{' '}
      {t('auth.termsAnd')}{' '}
      <a
        href="/privacy"
        className="font-semibold text-brand-dark underline decoration-brand-dark/40 underline-offset-2 hover:decoration-brand-dark"
      >
        {t('auth.privacyPolicyConsent')}
      </a>
      {t('auth.termsNoticeSuffix') === '.' ? '.' : ` ${t('auth.termsNoticeSuffix')}`}
    </p>
  );
}
