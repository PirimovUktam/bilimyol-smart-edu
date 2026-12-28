import { useState } from 'react';
import { useTranslation } from '@/core/locales/useTranslation';
import { Modal } from '@/presentation/components/Modal';

export function AuthLegalNotice() {
  const { t } = useTranslation();
  const [openDoc, setOpenDoc] = useState<'terms' | 'privacy' | null>(null);

  return (
    <>
      <p className="mt-5 text-center text-xs leading-relaxed text-slatefine">
        {t('auth.termsNoticePrefix')}{' '}
        <button
          type="button"
          onClick={() => setOpenDoc('terms')}
          className="cursor-pointer font-semibold text-brand-dark underline decoration-brand-dark/40 underline-offset-2 hover:decoration-brand-dark"
        >
          {t('auth.termsOfService')}
        </button>{' '}
        {t('auth.termsAnd')}{' '}
        <button
          type="button"
          onClick={() => setOpenDoc('privacy')}
          className="cursor-pointer font-semibold text-brand-dark underline decoration-brand-dark/40 underline-offset-2 hover:decoration-brand-dark"
        >
          {t('auth.privacyPolicy')}
        </button>
        {t('auth.termsNoticeSuffix') === '.' ? '.' : ` ${t('auth.termsNoticeSuffix')}`}
      </p>
      <Modal
        isOpen={openDoc !== null}
        onClose={() => setOpenDoc(null)}
        maxWidth="md"
        title={openDoc === 'terms' ? t('auth.termsOfService') : t('auth.privacyPolicy')}
      >
        <p className="text-sm leading-relaxed text-graphite">
          {openDoc === 'terms' ? t('auth.termsSummary') : t('auth.privacySummary')}
        </p>
      </Modal>
    </>
  );
}
