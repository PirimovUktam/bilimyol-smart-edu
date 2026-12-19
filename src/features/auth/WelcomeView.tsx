import { useTranslation } from '@/core/locales/useTranslation';
import { ArrowRight, BarChart3, BookOpen, Check, Compass, Gamepad2, Layers, Sparkles, Target, Zap } from 'lucide-react';
import { useAuth } from '@/core/context/AuthContext';
import { BilimYolLogo } from '@/presentation/components/BilimYolLogo';
import { Button } from '@/presentation/components/Button';
import { CreatorCredit } from '@/presentation/components/CreatorCredit';
import { YolchiAIMascot } from '@/presentation/components/YolchiAIMascot';

export function WelcomeView({ onRegister, onLogin, onGame }: { onRegister: () => void; onLogin: () => void; onGame: () => void }) {
  const { t } = useTranslation();
  const { setDemoUser } = useAuth();
  return (
    <div className="welcome-page mx-auto grid min-h-[88dvh] w-full max-w-304 content-center gap-8 px-5 py-8 sm:px-9 lg:grid-cols-2 lg:items-center lg:gap-14">
      <section className="fade-up min-w-0 space-y-6" aria-labelledby="welcome-title">
        <BilimYolLogo variant="auto" />
        <div>
          <p className="highlight mb-3.5">
            <Compass aria-hidden="true" className="size-4 text-path" />
            {t('auth.welcomePath')}
          </p>
          <h1 id="welcome-title" className="heading max-w-xl text-[clamp(2.4rem,5.6vw,4.4rem)] leading-[1.06] font-extrabold tracking-tight">
            {t('auth.welcomeStart')} <span className="heading-accent">{t('auth.welcomeEnd')}</span>
          </h1>
          <p className="mt-4 max-w-md text-base leading-relaxed text-slatefine sm:text-lg">
            {t('auth.welcomeDescription')}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-1">
          <Button size="lg" onClick={onRegister} rightIcon={<ArrowRight aria-hidden="true" className="size-5" />}>
            {t('auth.register')}
          </Button>
          <Button size="lg" variant="outline" onClick={onLogin}>
            {t('auth.login')}
          </Button>
        </div>
        <button
          type="button"
          className="min-h-11 cursor-pointer rounded-lg px-1 text-sm font-bold text-brand-dark underline decoration-brand-dark/50 underline-offset-4 transition-colors hover:text-brand hover:decoration-brand"
          onClick={setDemoUser}
        >
          {t('auth.demo')}
        </button>
        <button
          type="button"
          onClick={onGame}
          className="group block min-h-11 w-full max-w-xl cursor-pointer rounded-2xl border border-hairline bg-paper p-4 text-left shadow-sm transition-all hover:border-brand/35 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
        >
          <span className="flex items-center gap-3">
            <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-violet-600 to-cyan-600 text-white shadow-md shadow-violet-900/15">
              <Gamepad2 aria-hidden="true" className="size-6" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-xs font-bold text-brand-dark">{t('dashboard.gameEyebrow')}</span>
              <span className="mt-0.5 block font-display text-base font-extrabold text-ink sm:text-lg">{t('dashboard.game')}</span>
            </span>
            <ArrowRight aria-hidden="true" className="size-5 shrink-0 text-brand-dark transition-transform group-hover:translate-x-1" />
          </span>
          <span className="mt-3 block text-sm leading-relaxed text-slatefine">{t('dashboard.gameDescription')}</span>
          <span className="mt-2 block text-xs font-semibold text-brand-dark">{t('dashboard.gameGuest')}</span>
        </button>
        <div className="flex flex-wrap items-center gap-2.5 pt-1">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slatefine">
            <Sparkles aria-hidden="true" className="size-3.5 text-brand" />
            {t('auth.diagnostics')}
          </span>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slatefine">
            <Zap aria-hidden="true" className="size-3.5 text-brand" />
            {t('auth.alwaysTutor')}
          </span>
          <span className="font-mono text-xs tabular-nums text-slatefine">
            6 870 545 · +9,3%
          </span>
        </div>
        <div className="pt-2">
          <CreatorCredit />
        </div>
      </section>

      <section aria-label={t('auth.learningOrder')} className="fade-up stagger-2 min-w-0 border-t border-hairline pt-6 text-ink lg:border-t-0 lg:border-l lg:pt-0 lg:pl-12">
        <div className="mb-5 flex items-center justify-between gap-3">
          <div>
            <span className="text-xs font-bold tracking-wide text-slatefine">
              {t('adaptive.cycleEyebrow')}
            </span>
            <h2 className="mt-2 font-display text-xl font-extrabold sm:text-2xl">{t('adaptive.cycleTitle')}</h2>
          </div>
          <div aria-hidden="true" className="hidden sm:block">
            <YolchiAIMascot size="md" mood="explaining" />
          </div>
        </div>
        <ol className="divide-y divide-hairline">
          {[
            { icon: Target, title: t('adaptive.stepDiagnostic'), description: t('adaptive.stepDiagnosticDesc') },
            { icon: Layers, title: t('adaptive.stepProfile'), description: t('adaptive.stepProfileDesc') },
            { icon: Compass, title: t('adaptive.stepPath'), description: t('adaptive.stepPathDesc') },
            { icon: BookOpen, title: t('adaptive.stepPractice'), description: t('adaptive.stepPracticeDesc') },
            { icon: BarChart3, title: t('adaptive.stepProgress'), description: t('adaptive.stepProgressDesc') },
          ].map(({ icon: Icon, title, description }, index) => (
            <li
              key={title}
              className="flex items-center gap-4 py-3"
            >
              <span className="grid size-10 shrink-0 place-items-center rounded-full bg-sand text-brand-dark">
                <Icon aria-hidden="true" className="size-4.5" />
              </span>
              <div className="min-w-0 flex-1">
                <h3 className="font-display text-sm font-bold sm:text-base">{title}</h3>
                <p className="text-xs text-slatefine sm:text-sm">{description}</p>
              </div>
              <span aria-hidden="true" className="font-mono text-xs font-bold text-slatefine">
                0{index + 1}
              </span>
            </li>
          ))}
        </ol>
        <p className="mt-5 flex items-center gap-2 text-xs font-semibold text-slatefine sm:text-sm">
          <Check aria-hidden="true" className="size-4 shrink-0 text-mint" />
          {t('adaptive.cycleSubtitle')} · Explainable AI
        </p>
      </section>
    </div>
  );
}
