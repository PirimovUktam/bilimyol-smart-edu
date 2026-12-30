import { ArrowLeft, FileText, HelpCircle, Mail, ShieldCheck } from 'lucide-react';
import { useTranslation } from '@/core/locales/useTranslation';
import { BilimYolLogo } from '@/presentation/components/BilimYolLogo';
import { Button } from '@/presentation/components/Button';

export type LegalPageKind = 'privacy' | 'terms';

interface LegalPageViewProps {
  kind: LegalPageKind;
  isSignedIn?: boolean;
  onBack: () => void;
  onNavigateLogin: () => void;
  onNavigateHelp: () => void;
  onNavigateOther: () => void;
}

const CONTACT_EMAIL = 'oktamtatu@gmail.com';

export function LegalPageView({
  kind,
  isSignedIn = false,
  onBack,
  onNavigateLogin,
  onNavigateHelp,
  onNavigateOther,
}: LegalPageViewProps) {
  const { t } = useTranslation();
  const isPrivacy = kind === 'privacy';

  const sections = isPrivacy
    ? [
        { title: t('legal.privacyCollectTitle'), body: t('legal.privacyCollectBody') },
        { title: t('legal.privacyUseTitle'), body: t('legal.privacyUseBody') },
        { title: t('legal.privacyStorageTitle'), body: t('legal.privacyStorageBody') },
        { title: t('legal.privacySubprocessorsTitle'), body: t('legal.privacySubprocessorsBody') },
        { title: t('legal.privacyMinorsTitle'), body: t('legal.privacyMinorsBody') },
        { title: t('legal.privacyContactTitle'), body: t('legal.privacyContactBody') },
      ]
    : [
        { title: t('legal.termsUseTitle'), body: t('legal.termsUseBody') },
        { title: t('legal.termsAccountTitle'), body: t('legal.termsAccountBody') },
        { title: t('legal.termsContentTitle'), body: t('legal.termsContentBody') },
        { title: t('legal.termsContactTitle'), body: t('legal.termsContactBody') },
      ];

  const Icon = isPrivacy ? ShieldCheck : FileText;
  const otherHref = isPrivacy ? '/terms' : '/privacy';
  const otherLabel = isPrivacy ? t('legal.termsTitle') : t('legal.privacyTitle');

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-6 sm:px-6 sm:py-10">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <a href="/" onClick={(event) => { event.preventDefault(); onBack(); }} className="inline-flex min-h-11 items-center">
          <BilimYolLogo variant="auto" showSubtitle={false} />
        </a>
        <Button
          type="button"
          variant="outline"
          size="sm"
          leftIcon={<ArrowLeft aria-hidden="true" className="size-4" />}
          onClick={isSignedIn ? onBack : onNavigateLogin}
        >
          {isSignedIn ? t('legal.backToApp') : t('legal.backToLogin')}
        </Button>
      </div>

      <article className="rounded-2xl border border-hairline bg-paper p-5 shadow-[var(--surface-shadow)] sm:p-9">
        <header className="border-b border-hairline pb-5">
          <span className="highlight mb-3">
            <Icon aria-hidden="true" className="size-3.5" />
            BilimYöl
          </span>
          <h1 className="heading text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
            {isPrivacy ? t('legal.privacyTitle') : t('legal.termsTitle')}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-slatefine">
            {isPrivacy ? t('legal.privacySubtitle') : t('legal.termsSubtitle')}
          </p>
          <p className="mt-3 text-xs font-semibold text-slatefine">
            {t('legal.lastUpdatedLabel')}{' '}
            <time dateTime={t('legal.lastUpdatedDate')}>{t('legal.lastUpdatedDate')}</time>
          </p>
        </header>

        <div className="mt-6 space-y-6">
          {sections.map((section) => (
            <section key={section.title} className="space-y-1.5">
              <h2 className="font-display text-base font-extrabold text-ink sm:text-lg">
                {section.title}
              </h2>
              <p className="text-sm leading-relaxed text-graphite">
                {section.body}
              </p>
            </section>
          ))}
        </div>

        <div className="mt-8 flex flex-wrap items-center gap-3 border-t border-hairline pt-5 text-sm">
          <a
            href="/help"
            onClick={(event) => {
              event.preventDefault();
              onNavigateHelp();
            }}
            className="inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-control)] border border-hairline bg-sand/60 px-3.5 py-2 font-bold text-ink transition-colors hover:border-brand hover:bg-sand"
          >
            <HelpCircle aria-hidden="true" className="size-4 text-brand-dark" />
            <span>{t('legal.helpCenterLink')}</span>
          </a>
          <a
            href={`mailto:${CONTACT_EMAIL}`}
            className="inline-flex min-h-11 items-center gap-2 rounded-[var(--radius-control)] border border-hairline bg-paper px-3.5 py-2 font-bold text-brand-dark transition-colors hover:border-brand hover:bg-sand/60"
          >
            <Mail aria-hidden="true" className="size-4" />
            <span>{CONTACT_EMAIL}</span>
          </a>
          <a
            href={otherHref}
            onClick={(event) => {
              event.preventDefault();
              onNavigateOther();
            }}
            className="inline-flex min-h-11 items-center px-2 font-bold text-brand-dark underline decoration-brand-dark/40 underline-offset-2 hover:decoration-brand-dark"
          >
            {otherLabel}
          </a>
        </div>
      </article>
    </div>
  );
}
