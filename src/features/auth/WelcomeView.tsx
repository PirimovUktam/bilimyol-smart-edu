import { useState } from 'react';
import { useTranslation } from '@/core/locales/useTranslation';
import type { MessageKey } from '@/core/locales/messages';
import type { Course } from '@/domain/entities/Course';
import {
  ArrowRight,
  Atom,
  BarChart3,
  BookOpen,
  Brain,
  Calculator,
  Check,
  CheckCircle2,
  Compass,
  Gamepad2,
  Languages,
  Layers,
  Monitor,
  Sparkles,
  Target,
  XCircle,
  Zap,
  type LucideIcon,
} from 'lucide-react';
import { useAuth } from '@/core/context/useAuth';
import { BilimYolLogo } from '@/presentation/components/BilimYolLogo';
import { Button } from '@/presentation/components/Button';
import { CreatorCredit } from '@/presentation/components/CreatorCredit';
import { YolchiAIMascot } from '@/presentation/components/YolchiAIMascot';
import { getSubjectTone } from '@/presentation/subjectTone';

type PreviewSubjectId = Exclude<Course['subject'], 'other'>;

interface PreviewQuestionItem {
  id: PreviewSubjectId;
  icon: LucideIcon;
  titleKey: MessageKey;
  trackKey: MessageKey;
  questionKey: MessageKey;
  explanationKey: MessageKey;
  options: readonly string[];
  expectedChoice: number;
}

const PREVIEW_ITEMS: readonly PreviewQuestionItem[] = [
  {
    id: 'mathematics',
    icon: Calculator,
    titleKey: 'courses.titleMath',
    trackKey: 'elevation.previewTrackMath',
    questionKey: 'elevation.previewQMath',
    explanationKey: 'elevation.previewEMath',
    options: ['4', '6', '9', '12'],
    expectedChoice: 1,
  },
  {
    id: 'english',
    icon: Languages,
    titleKey: 'courses.titleEnglish',
    trackKey: 'elevation.previewTrackEnglish',
    questionKey: 'elevation.previewQEnglish',
    explanationKey: 'elevation.previewEEnglish',
    options: ['lives', 'has lived', 'lived', 'is living'],
    expectedChoice: 1,
  },
  {
    id: 'physics',
    icon: Atom,
    titleKey: 'courses.titlePhysics',
    trackKey: 'elevation.previewTrackPhysics',
    questionKey: 'elevation.previewQPhysics',
    explanationKey: 'elevation.previewEPhysics',
    options: ['12 m/s', '15 m/s', '18 m/s', '20 m/s'],
    expectedChoice: 1,
  },
  {
    id: 'turkish',
    icon: Languages,
    titleKey: 'courses.titleTurkish',
    trackKey: 'elevation.previewTrackTurkish',
    questionKey: 'elevation.previewQTurkish',
    explanationKey: 'elevation.previewETurkish',
    options: ['evda', 'evde', 'evta', 'evte'],
    expectedChoice: 1,
  },
  {
    id: 'it',
    icon: Monitor,
    titleKey: 'courses.titleComputerLiteracy',
    trackKey: 'elevation.previewTrackComputer',
    questionKey: 'elevation.previewQComputer',
    explanationKey: 'elevation.previewEComputer',
    options: ['Ctrl + C', 'Ctrl + X', 'Ctrl + V', 'Ctrl + Z'],
    expectedChoice: 0,
  },
  {
    id: 'logic',
    icon: Brain,
    titleKey: 'courses.titleLogic',
    trackKey: 'elevation.previewTrackLogic',
    questionKey: 'elevation.previewQLogic',
    explanationKey: 'elevation.previewELogic',
    options: ['30', '36', '48', '54'],
    expectedChoice: 2,
  },
];

const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

export function WelcomeView({ onRegister, onLogin, onGame }: { onRegister: () => void; onLogin: () => void; onGame: () => void }) {
  const { t } = useTranslation();
  const { setDemoUser } = useAuth();
  const [activeSubject, setActiveSubject] = useState<PreviewSubjectId>('mathematics');
  const [selectedBySubject, setSelectedBySubject] = useState<Partial<Record<PreviewSubjectId, number>>>({});
  const [attemptSeq, setAttemptSeq] = useState(0);

  const activeItem = PREVIEW_ITEMS.find((item) => item.id === activeSubject) ?? PREVIEW_ITEMS[0];
  const ActiveIcon = activeItem.icon;
  const activeTone = getSubjectTone(activeItem.id);
  const selectedIndex = selectedBySubject[activeItem.id];
  const hasAnswered = selectedIndex !== undefined;
  const isCorrect = selectedIndex === activeItem.expectedChoice;

  const handleSelectOption = (optionIndex: number) => {
    setSelectedBySubject((prev) => ({ ...prev, [activeItem.id]: optionIndex }));
    setAttemptSeq((seq) => seq + 1);
  };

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
          <div aria-hidden="true" className="hidden lg:block">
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
          {t('adaptive.cycleSubtitle')} · {t('adaptive.xaiShort')}
        </p>
      </section>

      <section
        data-testid="welcome-interactive-preview"
        aria-labelledby="welcome-preview-heading"
        className="scroll-reveal-card min-w-0 rounded-2xl border border-hairline bg-paper p-5 shadow-sm sm:p-7 lg:col-span-2"
      >
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0 space-y-1.5">
            <p className="highlight">
              <Sparkles aria-hidden="true" className="size-3.5 text-brand-dark" />
              {t('elevation.previewEyebrow')}
            </p>
            <h2 id="welcome-preview-heading" className="heading font-display text-xl font-extrabold tracking-tight sm:text-2xl">
              {t('elevation.previewTitle')}
            </h2>
            <p className="max-w-2xl text-sm leading-relaxed text-slatefine">
              {t('elevation.previewSubtitle')}
            </p>
          </div>
        </div>

        <div
          role="tablist"
          aria-label={t('courses.subjects')}
          className="no-scrollbar mt-5 flex gap-2 overflow-x-auto pb-1"
        >
          {PREVIEW_ITEMS.map((item) => {
            const TabIcon = item.icon;
            const isActive = item.id === activeItem.id;
            const answeredCorrect = selectedBySubject[item.id] === item.expectedChoice;
            return (
              <button
                key={item.id}
                id={`welcome-preview-tab-${item.id}`}
                type="button"
                role="tab"
                aria-selected={isActive}
                aria-controls="welcome-preview-panel"
                onClick={() => setActiveSubject(item.id)}
                className={
                  'inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-2 whitespace-nowrap rounded-full border px-3.5 text-xs font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand sm:text-sm ' +
                  (isActive
                    ? 'border-transparent bg-[var(--color-cta)] text-white shadow-xs'
                    : 'border-hairline bg-sand text-ink hover:border-brand/45 hover:bg-brand-soft/60')
                }
              >
                <TabIcon aria-hidden="true" className="size-4 shrink-0" />
                <span>{t(item.titleKey)}</span>
                {answeredCorrect && (
                  <Check
                    aria-hidden="true"
                    className={'size-3.5 shrink-0 ' + (isActive ? 'text-white' : 'text-mint')}
                  />
                )}
              </button>
            );
          })}
        </div>

        <div
          id="welcome-preview-panel"
          role="tabpanel"
          aria-labelledby={`welcome-preview-tab-${activeItem.id}`}
          className="mt-4 rounded-2xl border border-hairline bg-canvas/70 p-4 sm:p-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className={'grid size-9 shrink-0 place-items-center rounded-xl ' + activeTone.tile}>
                <ActiveIcon aria-hidden="true" className="size-4.5" />
              </span>
              <span className="font-display text-sm font-extrabold text-ink sm:text-base">
                {t(activeItem.titleKey)}
              </span>
            </div>
            <span className="inline-flex max-w-full items-center rounded-full bg-brand-soft px-3 py-1 text-xs font-bold text-brand-dark">
              {t(activeItem.trackKey)}
            </span>
          </div>

          <p className="mt-4 font-display text-base font-bold leading-snug text-ink sm:text-lg">
            {t(activeItem.questionKey)}
          </p>

          <div className="mt-4 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {activeItem.options.map((option, idx) => {
              const isSelected = selectedIndex === idx;
              const optionTone = isSelected
                ? isCorrect
                  ? 'answer-feedback-correct border-emerald-600/70 bg-emerald-500/12 text-emerald-900 dark:border-emerald-400/70 dark:bg-emerald-500/15 dark:text-emerald-100'
                  : 'answer-feedback-incorrect border-rose-600/70 bg-rose-500/12 text-rose-900 dark:border-rose-400/70 dark:bg-rose-500/15 dark:text-rose-100'
                : 'border-hairline bg-paper text-ink hover:border-brand/50 hover:bg-sand';

              return (
                <button
                  key={option}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => handleSelectOption(idx)}
                  className={
                    'flex min-h-11 w-full cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left text-sm font-bold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand ' +
                    optionTone
                  }
                >
                  <span
                    aria-hidden="true"
                    className={
                      'grid size-7 shrink-0 place-items-center rounded-lg font-mono text-xs font-extrabold ' +
                      (isSelected
                        ? isCorrect
                          ? 'bg-emerald-600 text-white'
                          : 'bg-rose-600 text-white'
                        : 'bg-sand text-slatefine')
                    }
                  >
                    {OPTION_LETTERS[idx]}
                  </span>
                  <span className="min-w-0 flex-1 break-words">{option}</span>
                  {isSelected && (
                    isCorrect
                      ? <CheckCircle2 aria-hidden="true" className="size-4.5 shrink-0 text-emerald-700 dark:text-emerald-300" />
                      : <XCircle aria-hidden="true" className="size-4.5 shrink-0 text-rose-700 dark:text-rose-300" />
                  )}
                </button>
              );
            })}
          </div>

          {hasAnswered && (
            <div
              key={`${activeItem.id}-fb-${selectedIndex}-${attemptSeq}`}
              role="status"
              aria-live="polite"
              className={
                'mt-4 flex flex-col gap-3 rounded-xl border p-3.5 sm:flex-row sm:items-center sm:justify-between sm:p-4 ' +
                (isCorrect
                  ? 'answer-feedback-correct border-emerald-600/40 bg-emerald-500/10 text-emerald-900 dark:border-emerald-400/40 dark:bg-emerald-500/12 dark:text-emerald-100'
                  : 'answer-feedback-incorrect border-rose-600/40 bg-rose-500/10 text-rose-900 dark:border-rose-400/40 dark:bg-rose-500/12 dark:text-rose-100')
              }
            >
              <div className="min-w-0 flex-1 space-y-1">
                <p className="flex items-center gap-2 text-sm font-extrabold">
                  {isCorrect
                    ? <CheckCircle2 aria-hidden="true" className="size-4 shrink-0 text-emerald-700 dark:text-emerald-300" />
                    : <XCircle aria-hidden="true" className="size-4 shrink-0 text-rose-700 dark:text-rose-300" />}
                  <span>{isCorrect ? t('elevation.previewCorrect') : t('elevation.previewIncorrect')}</span>
                </p>
                <p className="text-xs leading-relaxed text-ink sm:text-sm">
                  <strong className="font-extrabold">{t('elevation.previewHintLabel')}:</strong>{' '}
                  {t(activeItem.explanationKey)}
                </p>
              </div>
              <Button
                size="sm"
                onClick={setDemoUser}
                rightIcon={<ArrowRight aria-hidden="true" className="size-4" />}
                className="shrink-0"
              >
                {t('elevation.previewTryDemo')}
              </Button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
