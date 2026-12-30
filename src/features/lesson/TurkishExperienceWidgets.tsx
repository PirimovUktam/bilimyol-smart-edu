import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  AlertTriangle,
  Award,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Headphones,
  Layers,
  Mic,
  MicOff,
  PenTool,
  Play,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Square,
  Volume2,
  XCircle,
} from 'lucide-react';
import type {
  TurkishCarouselSlide,
  TurkishEditorialStatus,
  TurkishGrammarLab,
  TurkishSpeakingActivity,
  TurkishVocabBank,
} from '@/domain/entities/Lesson';
import { normalizeTurkishFreeText } from '@/domain/entities/Question';
import {
  TYS_OFFICIAL_RULES,
  formatTysScore,
  type TysResult,
  type TysSectionKey,
} from '@/domain/assessment/tysScoring';
import {
  decideSpeechStart,
  detectTurkishSpeechSupport,
  getSpeechRecognitionCtor,
  hasRemoteSpeechConsent,
  installTurkishOnDeviceSpeech,
  setRemoteSpeechConsent,
  type OnDeviceSpeechAvailability,
  type SpeechRecognitionLike,
} from '@/features/lesson/speechRecognitionSupport';
import { Button } from '@/presentation/components/Button';

type UiLanguage = 'uz' | 'ru' | 'en';

function pick(lang: UiLanguage, uz: string, ru: string, en: string): string {
  return lang === 'ru' ? ru : lang === 'en' ? en : uz;
}

const SLIDE_STYLE: Record<
  TurkishCarouselSlide['kind'],
  { pill: string; border: string; bg: string; accent: string }
> = {
  hook: {
    pill: 'bg-rose-500/15 text-rose-700 dark:text-rose-300',
    border: 'border-rose-500/25',
    bg: 'bg-gradient-to-br from-rose-500/[0.06] via-paper to-sky-500/[0.06]',
    accent: 'text-rose-600 dark:text-rose-400',
  },
  vocab: {
    pill: 'bg-amber-500/15 text-amber-800 dark:text-amber-300',
    border: 'border-amber-500/30',
    bg: 'bg-gradient-to-br from-amber-500/[0.07] via-paper to-orange-500/[0.04]',
    accent: 'text-amber-700 dark:text-amber-300',
  },
  grammar: {
    pill: 'bg-indigo-500/15 text-indigo-700 dark:text-indigo-300',
    border: 'border-indigo-500/30',
    bg: 'bg-gradient-to-br from-indigo-500/[0.07] via-paper to-violet-500/[0.05]',
    accent: 'text-indigo-700 dark:text-indigo-300',
  },
  uzbek_contrast: {
    pill: 'bg-sky-500/15 text-sky-800 dark:text-sky-300',
    border: 'border-sky-500/30',
    bg: 'bg-gradient-to-br from-sky-500/[0.07] via-paper to-teal-500/[0.05]',
    accent: 'text-sky-700 dark:text-sky-300',
  },
  false_friend: {
    pill: 'bg-orange-500/15 text-orange-800 dark:text-orange-300',
    border: 'border-orange-500/35',
    bg: 'bg-gradient-to-br from-orange-500/[0.09] via-paper to-rose-500/[0.05]',
    accent: 'text-orange-700 dark:text-orange-300',
  },
  native_tip: {
    pill: 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300',
    border: 'border-emerald-500/30',
    bg: 'bg-gradient-to-br from-emerald-500/[0.07] via-paper to-sky-500/[0.05]',
    accent: 'text-emerald-700 dark:text-emerald-300',
  },
};

export const TurkishDomainBadge: React.FC<{ domain?: string; language: UiLanguage }> = ({ domain, language }) => {
  const meta: Record<string, { labelUz: string; labelRu: string; labelEn: string; cls: string; icon: React.ReactNode }> = {
    speaking: {
      labelUz: 'Konuşma · Gapiriş',
      labelRu: 'Konuşma · Говорение',
      labelEn: 'Konuşma · Speaking',
      cls: 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300',
      icon: <Mic className="size-3.5" aria-hidden="true" />,
    },
    listening: {
      labelUz: 'Dinleme · Tinglaş',
      labelRu: 'Dinleme · Аудирование',
      labelEn: 'Dinleme · Listening',
      cls: 'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300',
      icon: <Headphones className="size-3.5" aria-hidden="true" />,
    },
    vocab: {
      labelUz: 'Sözcük · Vizual luğat',
      labelRu: 'Sözcük · Визуальный словарь',
      labelEn: 'Sözcük · Visual vocab',
      cls: 'border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300',
      icon: <Sparkles className="size-3.5" aria-hidden="true" />,
    },
    grammar: {
      labelUz: 'Dil Bilgisi · Grammatika',
      labelRu: 'Dil Bilgisi · Грамматика',
      labelEn: 'Dil Bilgisi · Grammar',
      cls: 'border-indigo-500/30 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300',
      icon: <Layers className="size-3.5" aria-hidden="true" />,
    },
    reading: {
      labelUz: 'Okuma · Öqiş',
      labelRu: 'Okuma · Чтение',
      labelEn: 'Okuma · Reading',
      cls: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
      icon: <BookOpen className="size-3.5" aria-hidden="true" />,
    },
    writing: {
      labelUz: 'Yazma · Yoziş',
      labelRu: 'Yazma · Письмо',
      labelEn: 'Yazma · Writing',
      cls: 'border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-300',
      icon: <PenTool className="size-3.5" aria-hidden="true" />,
    },
    tys: {
      labelUz: 'TYS B2–C1 Imtihon',
      labelRu: 'TYS B2–C1 Экзамен',
      labelEn: 'TYS B2–C1 Exam',
      cls: 'border-indigo-700/30 bg-indigo-700/10 text-indigo-800 dark:text-indigo-200',
      icon: <Award className="size-3.5" aria-hidden="true" />,
    },
  };
  const info = domain ? meta[domain] : undefined;
  if (!info) return null;
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-bold ${info.cls}`}>
      {info.icon}
      {pick(language, info.labelUz, info.labelRu, info.labelEn)}
    </span>
  );
};

export const TurkishCarouselDeck: React.FC<{
  slides: TurkishCarouselSlide[];
  language: UiLanguage;
}> = ({ slides, language }) => {
  const [index, setIndex] = useState(0);
  const touchStartX = useRef<number | null>(null);
  const isRu = language === 'ru';

  useEffect(() => {
    setIndex(0);
  }, [slides]);

  if (!slides.length) return null;
  const safeIndex = Math.min(index, slides.length - 1);
  const slide = slides[safeIndex];
  const style = SLIDE_STYLE[slide.kind] ?? SLIDE_STYLE.vocab;

  const prev = () => setIndex((i) => Math.max(0, i - 1));
  const next = () => setIndex((i) => Math.min(slides.length - 1, i + 1));

  return (
    <section
      aria-label={pick(language, 'Interaktiv karusel dars kartalari', 'Интерактивная карусель урока', 'Interactive lesson card carousel')}
      className="space-y-3"
      onKeyDown={(e) => {
        if (e.key === 'ArrowRight') next();
        if (e.key === 'ArrowLeft') prev();
      }}
      onTouchStart={(e) => {
        touchStartX.current = e.touches[0]?.clientX ?? null;
      }}
      onTouchEnd={(e) => {
        if (touchStartX.current === null) return;
        const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
        const delta = endX - touchStartX.current;
        touchStartX.current = null;
        if (delta < -40) next();
        if (delta > 40) prev();
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center">
          {slides.map((item, idx) => (
            <button
              key={`${item.kind}-${idx}`}
              type="button"
              aria-label={`${idx + 1} / ${slides.length}`}
              aria-current={idx === safeIndex ? 'step' : undefined}
              onClick={() => setIndex(idx)}
              className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand"
            >
              <span
                aria-hidden="true"
                className={`block h-2 rounded-full transition-all ${
                  idx === safeIndex
                    ? 'w-7 bg-brand'
                    : idx < safeIndex
                    ? 'w-2.5 bg-brand/45'
                    : 'w-2.5 bg-hairline hover:bg-slatefine/50'
                }`}
              />
            </button>
          ))}
        </div>
        <span className="font-mono text-xs font-bold text-slatefine">
          {safeIndex + 1} / {slides.length}
        </span>
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={safeIndex}
          initial={{ opacity: 0, x: 16 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -16 }}
          transition={{ duration: 0.2 }}
          className={`rounded-2xl border p-4 shadow-[var(--surface-shadow)] sm:p-5 ${style.border} ${style.bg}`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold ${style.pill}`}>
              {slide.kind === 'false_friend' && <AlertTriangle className="size-3.5" aria-hidden="true" />}
              {isRu ? slide.badgeRu : slide.badgeUz}
            </span>
            {slide.pronunciation && (
              <span className="rounded-lg border border-hairline bg-paper/80 px-2.5 py-0.5 font-mono text-xs text-slatefine">
                {slide.pronunciation}
              </span>
            )}
          </div>

          <h3 className="mt-3 text-base font-extrabold text-ink sm:text-lg">
            {isRu ? slide.titleRu || slide.title : slide.title}
          </h3>

          <p className={`mt-2 rounded-xl border border-hairline bg-paper/90 px-4 py-3 text-lg font-extrabold tracking-tight ${style.accent} sm:text-xl`}>
            {slide.turkishText}
          </p>

          <p className="mt-3 text-sm leading-relaxed text-ink">
            {isRu ? slide.ruExplanation : slide.uzExplanation}
          </p>

          {(slide.wrongUzbekTransfer || slide.naturalTurkish) && (
            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {slide.wrongUzbekTransfer && (
                <div className="rounded-xl border border-rose-500/30 bg-rose-500/8 px-3.5 py-2.5 text-xs">
                  <span className="block font-extrabold text-rose-700 dark:text-rose-300">
                    ❌ {pick(language, 'Özbek tilidan köçadigan xato', 'Частая ошибка (перенос из узбекского)', 'Common transfer mistake')}
                  </span>
                  <span className="mt-0.5 block font-semibold text-ink">{slide.wrongUzbekTransfer}</span>
                </div>
              )}
              {slide.naturalTurkish && (
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/8 px-3.5 py-2.5 text-xs">
                  <span className="block font-extrabold text-emerald-700 dark:text-emerald-300">
                    ✅ {pick(language, 'Tabiiy turkça variant', 'Естественный турецкий', 'Natural Turkish')}
                  </span>
                  <span className="mt-0.5 block font-semibold text-ink">{slide.naturalTurkish}</span>
                </div>
              )}
            </div>
          )}
        </motion.div>
      </AnimatePresence>

      <div className="flex items-center justify-between gap-2">
        <Button
          variant="outline"
          size="sm"
          disabled={safeIndex === 0}
          onClick={prev}
          leftIcon={<ChevronLeft className="size-4" aria-hidden="true" />}
        >
          {pick(language, 'Oldingi karta', 'Назад', 'Previous card')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={safeIndex >= slides.length - 1}
          onClick={next}
          rightIcon={<ChevronRight className="size-4" aria-hidden="true" />}
        >
          {pick(language, 'Keyingi karta', 'Дальше', 'Next card')}
        </Button>
      </div>
    </section>
  );
};

export const TurkishGrammarVisualizer: React.FC<{
  lab: TurkishGrammarLab;
  language: UiLanguage;
  isCompleted?: boolean;
  onComplete?: () => void;
}> = ({ lab, language, isCompleted = false, onComplete }) => {
  const isRu = language === 'ru';
  const [activeStage, setActiveStage] = useState(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [solved, setSolved] = useState(isCompleted);

  useEffect(() => {
    setActiveStage(0);
    setSelectedOption(null);
    setSolved(isCompleted);
  }, [lab, isCompleted]);

  const clampedStage = Math.min(activeStage, lab.chain.length);
  const currentStep = clampedStage > 0 ? lab.chain[clampedStage - 1] : null;
  const currentWord = currentStep ? currentStep.surfaceForm : lab.root;
  const currentMeaning = currentStep
    ? (isRu ? currentStep.meaningRu : currentStep.meaningUz)
    : (isRu ? lab.rootMeaningRu : lab.rootMeaningUz);

  const harmonyLabel = (() => {
    if (lab.harmonyType === '2-way') {
      return pick(
        language,
        '2-yönalişli Ünlü Uyumu (a/ı/o/u → a · e/i/ö/ü → e)',
        '2-сторонняя гармония гласных (a/e)',
        '2-way vowel harmony (a/e)',
      );
    }
    if (lab.harmonyType === '4-way') {
      return pick(
        language,
        '4-yönalişli Ünlü Uyumu (ı · i · u · ü)',
        '4-сторонняя гармония гласных (ı/i/u/ü)',
        '4-way vowel harmony (ı/i/u/ü)',
      );
    }
    if (lab.harmonyType === 'consonant_mutation') {
      return pick(
        language,
        'Ünsüz Yumuşaması / Benzeşmesi (p/ç/t/k → b/c/d/ğ)',
        'Чередование согласных (p/ç/t/k → b/c/d/ğ)',
        'Consonant mutation (p/ç/t/k → b/c/d/ğ)',
      );
    }
    return pick(language, 'Qöşimça va gap tuzilişi', 'Морфология и синтаксис', 'Morphology & syntax');
  })();

  const handleOptionClick = (idx: number) => {
    setSelectedOption(idx);
    if (idx === lab.correctOptionIndex) {
      setSolved(true);
      onComplete?.();
    }
  };

  return (
    <section
      aria-label={pick(language, 'Turkça qöşimçalar vizualizatori', 'Визуализатор турецких аффиксов', 'Turkish suffix visualizer')}
      className="space-y-4 rounded-2xl border border-indigo-500/30 bg-gradient-to-br from-indigo-500/[0.06] via-paper to-violet-500/[0.05] p-4 shadow-[var(--surface-shadow)] sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/15 px-3 py-1 text-xs font-extrabold text-indigo-700 dark:text-indigo-300">
          <Layers className="size-3.5" aria-hidden="true" />
          {isRu ? lab.titleRu || lab.title : lab.title}
        </span>
        <span className="rounded-full border border-indigo-500/25 bg-paper px-2.5 py-0.5 text-[12px] font-bold text-slatefine">
          {harmonyLabel}
        </span>
      </div>

      {/* Animated Suffix Assembly Stage */}
      <div className="rounded-2xl border border-hairline bg-paper p-4 text-center">
        <div className="flex flex-wrap items-center justify-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveStage(0)}
            className={`inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-xl px-3.5 py-2 text-sm font-extrabold transition-all ${
              clampedStage === 0
                ? 'bg-indigo-600 text-white shadow-sm'
                : 'bg-indigo-500/10 text-indigo-700 hover:bg-indigo-500/20 dark:text-indigo-300'
            }`}
          >
            {lab.root}
          </button>
          {lab.chain.map((step, idx) => {
            const stageNum = idx + 1;
            const attached = stageNum <= clampedStage;
            return (
              <React.Fragment key={`${step.suffix}-${idx}`}>
                <span className="text-xs font-bold text-faint" aria-hidden="true">→</span>
                <button
                  type="button"
                  onClick={() => setActiveStage(stageNum)}
                  className={`inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-xl border px-3.5 py-2 text-sm font-extrabold transition-all ${
                    attached
                      ? 'border-indigo-600 bg-indigo-600 text-white shadow-sm'
                      : 'border-dashed border-indigo-400/60 bg-canvas text-ink hover:border-indigo-500'
                  }`}
                >
                  {step.suffix}
                </button>
              </React.Fragment>
            );
          })}
        </div>

        <motion.div
          key={currentWord}
          initial={{ scale: 0.94, opacity: 0.5 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.22 }}
          className="mt-4"
        >
          <p className="font-display text-2xl font-black tracking-tight text-indigo-700 dark:text-indigo-300 sm:text-3xl">
            {currentWord}
          </p>
          <p className="mt-1 text-sm font-bold text-ink">{currentMeaning}</p>
        </motion.div>

        {currentStep ? (
          <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-xs">
            <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 font-extrabold text-amber-800 dark:text-amber-300">
              {pick(language, 'Kalit tovuş:', 'Опорный звук:', 'Trigger sound:')} {currentStep.triggerVowel}
            </span>
            <span className="text-slatefine">
              {isRu ? currentStep.ruleNoteRu : currentStep.ruleNoteUz}
            </span>
          </div>
        ) : (
          <p className="mt-3 text-xs text-slatefine">
            {pick(
              language,
              'Qöşimçalar qanday ulanişini köriş uçun yuqoridagi bloklarni bosib çiqing.',
              'Нажимайте на аффиксы выше, чтобы увидеть их пошаговое присоединение.',
              'Tap the suffix tiles above to see how each affix attaches step by step.',
            )}
          </p>
        )}

        <div className="mt-3 flex items-center justify-center gap-2">
          <Button
            variant="ghost"
            size="sm"
            disabled={clampedStage === 0}
            onClick={() => setActiveStage(0)}
            leftIcon={<RotateCcw className="size-3.5" aria-hidden="true" />}
          >
            {pick(language, 'Boşidan', 'Сброс', 'Reset')}
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={clampedStage >= lab.chain.length}
            onClick={() => setActiveStage((s) => Math.min(lab.chain.length, s + 1))}
            rightIcon={<ChevronRight className="size-3.5" aria-hidden="true" />}
          >
            {pick(language, 'Keyingi qöşimçani ula', 'Добавить следующий аффикс', 'Attach next suffix')}
          </Button>
        </div>
      </div>

      {/* Interactive Suffix Mini-Check */}
      <div className="space-y-2.5 rounded-xl border border-hairline bg-paper/90 p-3.5">
        <p className="text-xs font-extrabold uppercase tracking-wide text-indigo-700 dark:text-indigo-300">
          {pick(language, 'Qöşimça yiğiş maşqi', 'Мини-практика сборки', 'Suffix assembly mini-check')}
        </p>
        <p className="text-sm font-bold text-ink">
          {isRu ? lab.challengePromptRu : lab.challengePromptUz}
        </p>
        <p className="font-mono text-sm font-bold text-slatefine">{lab.challengeStem}</p>
        <div className="flex flex-wrap gap-2">
          {lab.challengeOptions.map((option, idx) => {
            const isPicked = selectedOption === idx;
            const isCorrect = idx === lab.correctOptionIndex;
            const tone =
              selectedOption === null
                ? 'border-hairline bg-canvas hover:border-indigo-500 text-ink'
                : isPicked && isCorrect
                ? 'border-emerald-600 bg-emerald-500/15 text-emerald-800 dark:text-emerald-200'
                : isPicked && !isCorrect
                ? 'border-rose-600 bg-rose-500/15 text-rose-800 dark:text-rose-200'
                : 'border-hairline bg-canvas/60 text-slatefine';
            return (
              <button
                key={`${option}-${idx}`}
                type="button"
                onClick={() => handleOptionClick(idx)}
                className={`inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-xl border px-3.5 py-2 text-sm font-bold transition-colors ${tone}`}
              >
                {option}
              </button>
            );
          })}
        </div>
        {selectedOption !== null && (
          <div
            role="status"
            className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-xs font-semibold ${
              selectedOption === lab.correctOptionIndex
                ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-800 dark:text-emerald-200'
                : 'border-rose-500/35 bg-rose-500/10 text-rose-800 dark:text-rose-200'
            }`}
          >
            {selectedOption === lab.correctOptionIndex ? (
              <CheckCircle2 className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            ) : (
              <XCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
            )}
            <span>{isRu ? lab.explanationRu : lab.explanationUz}</span>
          </div>
        )}
        {solved && (
          <p className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="size-3.5" aria-hidden="true" />
            {pick(language, 'Qöşimça qoidasi tasdiqlandi!', 'Сборка аффиксов освоена!', 'Suffix pattern mastered!')}
          </p>
        )}
      </div>
    </section>
  );
};

function computeIntelligibility(spoken: string, targets: string[]): { score: number; matchedWords: string[]; missingWords: string[] } {
  const normSpoken = normalizeTurkishFreeText(spoken);
  const spokenTokens = new Set(normSpoken.split(' ').filter(Boolean));
  let best = { score: 0, matchedWords: [] as string[], missingWords: [] as string[] };
  for (const target of targets) {
    const targetTokens = normalizeTurkishFreeText(target).split(' ').filter(Boolean);
    if (!targetTokens.length) continue;
    const matched = targetTokens.filter((tok) => spokenTokens.has(tok));
    const missing = targetTokens.filter((tok) => !spokenTokens.has(tok));
    const score = Math.round((matched.length / targetTokens.length) * 100);
    if (score >= best.score) {
      best = { score, matchedWords: matched, missingWords: missing };
    }
  }
  return best;
}

export const TurkishEditorialBadge: React.FC<{
  editorial?: TurkishEditorialStatus;
  language: UiLanguage | 'en';
}> = ({ editorial, language }) => {
  const isRu = language === 'ru';
  const isEn = language === 'en';
  const isHumanApproved = Boolean(
    editorial &&
      editorial.humanReviewStatus === 'approved' &&
      editorial.humanReviewer &&
      editorial.humanReviewedAt,
  );
  return (
    <span
      data-testid="turkish-editorial-badge"
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[12px] font-bold ${
        isHumanApproved
          ? 'border-emerald-500/35 bg-emerald-500/12 text-emerald-800 dark:text-emerald-200'
          : 'border-amber-500/35 bg-amber-500/12 text-amber-800 dark:text-amber-200'
      }`}
    >
      <ShieldCheck className="size-3.5 shrink-0" aria-hidden="true" />
      {isHumanApproved
        ? (isRu ? 'Одобрено экспертом ✓' : isEn ? 'Expert reviewed ✓' : 'Ekspert tasdiqlagan ✓')
        : (isRu
            ? 'AI-проверка ✓ · Ожидает проверки эксперта'
            : isEn
            ? 'AI-checked ✓ · Human philologist review pending'
            : 'AI tekşiruvi ✓ · Ekspert tekşiruvi kutilmoqda')}
    </span>
  );
};

export const TurkishSpeakingStudio: React.FC<{
  activity: TurkishSpeakingActivity;
  language: UiLanguage;
}> = ({ activity, language }) => {
  const isRu = language === 'ru';
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const [playbackMode, setPlaybackMode] = useState<'normal' | 'slow' | null>(null);
  const [isListening, setIsListening] = useState(false);
  const [recognizedText, setRecognizedText] = useState('');
  const [speechError, setSpeechError] = useState<string | null>(null);
  const [typedPractice, setTypedPractice] = useState('');
  const [showModels, setShowModels] = useState(false);

  const [hasSpeechApi, setHasSpeechApi] = useState<boolean>(() => getSpeechRecognitionCtor() !== null);
  const [onDeviceStatus, setOnDeviceStatus] = useState<OnDeviceSpeechAvailability>('unknown');
  const [isInstallingLocal, setIsInstallingLocal] = useState(false);
  const [remoteConsentGranted, setRemoteConsentGranted] = useState<boolean>(() => hasRemoteSpeechConsent());
  const [showRemoteConsentPrompt, setShowRemoteConsentPrompt] = useState(false);
  const speechProbedRef = useRef(false);
  const isProbingRef = useRef(false);
  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    setRecognizedText('');
    setSpeechError(null);
    setTypedPractice('');
    setShowModels(false);
    setIsListening(false);
    setShowRemoteConsentPrompt(false);
    return () => {
      const audio = audioRef.current;
      if (audio) {
        try {
          audio.pause();
          audio.removeAttribute('src');
          audio.load?.();
        } catch { /* ignore cleanup errors */ }
        audioRef.current = null;
      }
      try {
        recognitionRef.current?.stop();
      } catch { /* ignore cleanup errors */ }
      recognitionRef.current = null;
    };
  }, [activity]);

  const playAudio = (speed: 'normal' | 'slow') => {
    const src = speed === 'slow' ? activity.slowAudioSrc || activity.audioSrc : activity.audioSrc;
    if (!src) return;
    audioRef.current?.pause();
    const audio = new Audio(src);
    audio.playbackRate = speed === 'slow' && !activity.slowAudioSrc ? 0.75 : 1.0;
    audioRef.current = audio;
    setPlaybackMode(speed);
    audio.onended = () => setPlaybackMode(null);
    audio.onerror = () => setPlaybackMode(null);
    void audio.play().catch(() => setPlaybackMode(null));
  };

  const startRecognitionSession = (forceLocal: boolean) => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return;
    setSpeechError(null);
    const rec = new Ctor();
    rec.lang = 'tr-TR';
    rec.interimResults = false;
    rec.maxAlternatives = 2;
    if (forceLocal) {
      rec.processLocally = true;
    }
    rec.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript?.trim() ?? '';
      if (transcript) setRecognizedText(transcript);
    };
    rec.onerror = () => {
      setSpeechError(
        pick(
          language,
          'Mikrofon ulanmadi. Ovoz çiqarib takrorlang va javobingizni pastda yozib tekşiring.',
          'Микрофон недоступен. Потренируйтесь вслух и введите свой вариант ниже.',
          'Microphone unavailable. Practice aloud and type your reply below to check it.',
        ),
      );
      setIsListening(false);
    };
    rec.onend = () => setIsListening(false);
    recognitionRef.current = rec;
    setIsListening(true);
    try {
      rec.start();
    } catch {
      setIsListening(false);
    }
  };

  const handleInstallLocalPack = async () => {
    setIsInstallingLocal(true);
    setSpeechError(null);
    const ok = await installTurkishOnDeviceSpeech();
    setIsInstallingLocal(false);
    if (ok) {
      setOnDeviceStatus('available');
      setShowRemoteConsentPrompt(false);
    } else {
      setSpeechError(
        pick(
          language,
          'Qurilmadagi tr-TR offline paketini yuklab bölmadi. Matn bilan maşq qilişingiz yoki brauzerning bulutli tanişiga şu seans uçun ruxsat berişingiz mumkin.',
          'Не удалось загрузить локальный пакет tr-TR. Вы можете тренироваться текстом или разрешить облачное распознавание браузера на этот сеанс.',
          'Could not download the on-device tr-TR speech pack. You can practice by typing or grant session-only browser cloud STT consent.',
        ),
      );
    }
  };

  const toggleMic = async () => {
    if (isListening) {
      try {
        recognitionRef.current?.stop();
      } catch { /* ignore */ }
      setIsListening(false);
      return;
    }
    if (isProbingRef.current) return;
    let nextHasApi = hasSpeechApi;
    let nextOnDevice = onDeviceStatus;
    if (!speechProbedRef.current) {
      isProbingRef.current = true;
      speechProbedRef.current = true;
      try {
        const support = await detectTurkishSpeechSupport();
        if (!mountedRef.current) return;
        nextHasApi = support.api;
        nextOnDevice = support.onDevice;
        setHasSpeechApi(support.api);
        setOnDeviceStatus(support.onDevice);
      } catch {
        if (!mountedRef.current) return;
        nextHasApi = getSpeechRecognitionCtor() !== null;
        nextOnDevice = 'unknown';
        setHasSpeechApi(nextHasApi);
        setOnDeviceStatus('unknown');
      } finally {
        isProbingRef.current = false;
      }
    }
    const decision = decideSpeechStart({
      hasApi: nextHasApi,
      onDevice: nextOnDevice,
      hasConsent: remoteConsentGranted,
    });
    if (decision === 'unsupported') return;
    if (decision === 'local') {
      startRecognitionSession(true);
      return;
    }
    if (decision === 'consent_required') {
      setShowRemoteConsentPrompt(true);
      return;
    }
    startRecognitionSession(false);
  };

  const handleGrantRemoteConsent = () => {
    setRemoteSpeechConsent(true);
    setRemoteConsentGranted(true);
    setShowRemoteConsentPrompt(false);
    startRecognitionSession(false);
  };

  const handleDeclineRemoteConsent = () => {
    setRemoteSpeechConsent(false);
    setRemoteConsentGranted(false);
    setShowRemoteConsentPrompt(false);
  };

  const candidateText = recognizedText || typedPractice;
  const targets = useMemo(
    () => [activity.targetPhrase, ...activity.modelReplies].filter(Boolean),
    [activity],
  );
  const intelligibility = candidateText.trim()
    ? computeIntelligibility(candidateText, targets)
    : null;

  const privacyBadgeText = !hasSpeechApi
    ? pick(language, 'Matn maşqi · audio yozib olinmaydi', 'Ввод текстом · аудио не записывается', 'Text practice · no audio recorded')
    : onDeviceStatus === 'available'
    ? pick(
        language,
        'Qurilmada aniqlanadi — audio qurilmadan çiqmaydi',
        'Распознавание на устройстве — аудио не покидает устройство',
        'On-device recognition — audio never leaves your device',
      )
    : pick(
        language,
        'Faqat rozilik bilan brauzer STT · BilimYöl audio saqlamaydi',
        'Облачное STT браузера только с согласия · BilimYöl не хранит аудио',
        'Browser cloud STT only with consent · BilimYöl never stores audio',
      );

  return (
    <section
      aria-label={pick(language, 'Turkça gapiriş studiyasi', 'Студия турецкой речи', 'Turkish speaking studio')}
      className="space-y-4 rounded-2xl border border-rose-500/30 bg-gradient-to-br from-rose-500/[0.06] via-paper to-amber-500/[0.04] p-4 shadow-[var(--surface-shadow)] sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/15 px-3 py-1 text-xs font-extrabold text-rose-700 dark:text-rose-300">
          <Mic className="size-3.5" aria-hidden="true" />
          {isRu ? activity.scenarioRu || activity.scenario : activity.scenario}
        </span>
        <span
          data-testid="speech-privacy-badge"
          className="text-[12px] font-semibold text-slatefine"
        >
          {privacyBadgeText}
        </span>
      </div>

      {/* Shadowing Target Card */}
      <div className="rounded-xl border border-hairline bg-paper p-4">
        <p className="text-xs font-bold uppercase tracking-wide text-slatefine">
          {pick(
            language,
            '1. Eşiting va ovoz çiqarib takrorlang (Shadowing)',
            '1. Послушайте и повторите вслух (Shadowing)',
            '1. Listen and repeat aloud (Shadowing)',
          )}
        </p>
        <p className="mt-1.5 text-lg font-extrabold text-ink sm:text-xl">{activity.targetPhrase}</p>
        <p className="mt-1 font-mono text-xs text-rose-700 dark:text-rose-300">{activity.pronunciationGuide}</p>
        <p className="mt-1 text-xs text-slatefine">{isRu ? activity.meaningRu : activity.meaningUz}</p>

        {activity.audioSrc && (
          <div className="mt-3 flex flex-wrap gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => playAudio('normal')}
              leftIcon={playbackMode === 'normal' ? <Volume2 className="size-4 animate-pulse" /> : <Play className="size-4" />}
            >
              {pick(language, 'Tabiiy tezlik (1.0×)', 'Нормально (1.0×)', 'Normal speed (1.0×)')}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => playAudio('slow')}
              leftIcon={<Headphones className="size-4" />}
            >
              {pick(language, 'Sekin shadowing (0.75×)', 'Медленно (0.75×)', 'Slow shadowing (0.75×)')}
            </Button>
          </div>
        )}
      </div>

      {/* Role-play Turn */}
      <div className="space-y-3 rounded-xl border border-hairline bg-paper p-4">
        <p className="text-xs font-bold uppercase tracking-wide text-slatefine">
          {pick(
            language,
            '2. Suhbatdoşga turkça javob bering',
            '2. Ответьте собеседнику по-турецки',
            '2. Reply to your speaking partner in Turkish',
          )}
        </p>
        <div className="rounded-xl border border-sky-500/25 bg-sky-500/8 px-3.5 py-2.5">
          <p className="text-sm font-extrabold text-ink">“{activity.roleplayPromptTr}”</p>
          <p className="mt-0.5 text-xs text-slatefine">
            {isRu ? activity.roleplayPromptRu : activity.roleplayPromptUz}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {hasSpeechApi ? (
            <>
              <Button
                variant={isListening ? 'danger' : 'primary'}
                size="sm"
                onClick={() => void toggleMic()}
                leftIcon={isListening ? <Square className="size-3.5" /> : <Mic className="size-4" />}
              >
                {isListening
                  ? pick(language, 'Tinglaşni töxtatiş', 'Остановить запись', 'Stop listening')
                  : pick(language, 'Turkça gapiriş (tr-TR)', 'Говорить по-турецки (tr-TR)', 'Speak Turkish (tr-TR)')}
              </Button>
              {onDeviceStatus === 'downloadable' && (
                <Button
                  variant="outline"
                  size="sm"
                  disabled={isInstallingLocal}
                  onClick={() => void handleInstallLocalPack()}
                  leftIcon={<Download className="size-3.5" />}
                >
                  {isInstallingLocal
                    ? pick(language, 'Offline paket yuklanmoqda…', 'Загрузка пакета tr-TR…', 'Downloading tr-TR pack…')
                    : pick(language, 'Turkça offline modelni yuklab oliş', 'Скачать турецкий offline-пакет', 'Download Turkish offline pack')}
                </Button>
              )}
            </>
          ) : (
            <span
              data-testid="speech-unsupported-notice"
              className="inline-flex items-center gap-1.5 rounded-xl border border-hairline bg-canvas px-3 py-1.5 text-xs font-semibold text-slatefine"
            >
              <MicOff className="size-3.5 shrink-0" aria-hidden="true" />
              {pick(
                language,
                'Brauzeringizda nutqni aniqlaş yöq — ovoz çiqarib takrorlang va matn bilan tekşiring',
                'В вашем браузере нет распознавания речи — повторяйте вслух и проверяйте ответом в тексте',
                'Speech recognition is not available in this browser — practice aloud and check by typing below',
              )}
            </span>
          )}
          <Button variant="ghost" size="sm" onClick={() => setShowModels((v) => !v)}>
            {showModels
              ? pick(language, 'Namunani yashirish', 'Скрыть образцы', 'Hide sample replies')
              : pick(language, 'Tabiiy javob namunasi', 'Показать образцы ответа', 'Show sample replies')}
          </Button>
        </div>

        {/* Inline Consent Gate before first remote vendor SpeechRecognition call */}
        {showRemoteConsentPrompt && (
          <div
            role="region"
            aria-label={pick(language, 'Nutqni aniqlaş roziligi', 'Согласие на распознавание речи', 'Speech recognition consent')}
            data-testid="remote-speech-consent-panel"
            className="space-y-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs"
          >
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              <div className="space-y-1">
                <p className="font-extrabold text-ink">
                  {pick(
                    language,
                    'Brauzerning taşqi nutq xizmati haqida ogohlantiriş',
                    'Внешняя обработка голоса браузером',
                    'Browser cloud speech processing notice',
                  )}
                </p>
                <p className="leading-relaxed text-graphite">
                  {pick(
                    language,
                    'Uşbu brauzerda tr-TR uçun qurilma içidagi (on-device) aniqlaş mavjud emas. Nutqni matnga aylantiriş uçun brauzer ovoz oqimini öz provayderi bulutiga (Google / Microsoft / Apple) yuborişi mumkin. BilimYöl audio yozuvlaringizni qabul qilmaydi va serverda saqlamaydi.',
                    'Локальное распознавание tr-TR в этом браузере недоступно. Для преобразования речи в текст ваш браузер может отправить аудиопоток в облачный сервис своего разработчика (Google / Microsoft / Apple). BilimYöl не получает, не записывает и не хранит ваши аудиозаписи.',
                    'On-device tr-TR speech recognition is unavailable in this browser. To transcribe speech, your browser may send audio to its vendor cloud service (Google / Microsoft / Apple). BilimYöl never receives, records, or stores your audio.',
                  )}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" size="sm" onClick={handleGrantRemoteConsent}>
                {pick(language, 'Roziman (faqat shu seans)', 'Согласен (только на этот сеанс)', 'I consent (this session only)')}
              </Button>
              <Button variant="outline" size="sm" onClick={handleDeclineRemoteConsent}>
                {pick(language, 'Yöq, matn bilan maşq qilaman', 'Нет, потренируюсь текстом', 'No, I will type instead')}
              </Button>
            </div>
          </div>
        )}

        <input
          id="turkish-speaking-practice"
          name="turkishSpeakingPractice"
          type="text"
          value={recognizedText || typedPractice}
          onChange={(e) => {
            setRecognizedText('');
            setTypedPractice(e.target.value);
          }}
          placeholder={pick(language, 'Yoki turkça javobingizni yozib tekşiring…', 'Или напишите вашу реплику по-турецки…', 'Or type your Turkish reply to check…')}
          aria-label={pick(language, 'Turkça javobingiz', 'Ваша реплика по-турецки', 'Your Turkish reply')}
          className="form-input w-full px-3.5 py-2 text-sm"
        />

        {speechError && <p className="text-xs font-semibold text-amber-700 dark:text-amber-300">{speechError}</p>}

        {intelligibility && (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs">
            <p className="font-extrabold text-emerald-800 dark:text-emerald-200">
              {recognizedText
                ? pick(
                    language,
                    `Tanilgan matndagi kalit sözlar mosligi: ${intelligibility.score}% — bu talaffuz bahosi emas`,
                    `Совпадение ключевых слов в распознанном тексте: ${intelligibility.score}% — это не оценка произношения`,
                    `Keyword match in recognized text: ${intelligibility.score}% — this is not a pronunciation score`,
                  )
                : pick(
                    language,
                    `Yozilgan matndagi kalit sözlar mosligi: ${intelligibility.score}% — bu talaffuz bahosi emas`,
                    `Совпадение ключевых слов в тексте: ${intelligibility.score}% — это не оценка произношения`,
                    `Keyword match in typed text: ${intelligibility.score}% — this is not a pronunciation score`,
                  )}
            </p>
            {intelligibility.missingWords.length > 0 && (
              <p className="mt-1 text-slatefine">
                {pick(language, 'Yana qöşib ayting:', 'Попробуйте также включить:', 'Try also including:')}{' '}
                <strong className="text-ink">{intelligibility.missingWords.slice(0, 4).join(', ')}</strong>
              </p>
            )}
          </div>
        )}

        {showModels && activity.modelReplies.length > 0 && (
          <div className="space-y-1.5 rounded-xl border border-hairline bg-canvas/70 p-3 text-xs">
            <p className="font-extrabold text-ink">{pick(language, 'Tabiiy turkça javob variantlari:', 'Естественные варианты ответа:', 'Natural Turkish sample replies:')}</p>
            {activity.modelReplies.map((reply, idx) => (
              <p key={idx} className="font-semibold text-indigo-700 dark:text-indigo-300">• {reply}</p>
            ))}
          </div>
        )}

        {(isRu ? activity.tipsRu : activity.tipsUz).length > 0 && (
          <ul className="space-y-1 text-xs text-slatefine">
            {(isRu ? activity.tipsRu : activity.tipsUz).map((tip, idx) => (
              <li key={idx}>• {tip}</li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
};

export const TurkishLevelExitSummary: React.FC<{
  cefrLevel: string;
  correctCount: number;
  totalCount: number;
  domainStats: Array<{ domain: string; passed: number; total: number }>;
  language: UiLanguage;
}> = ({ cefrLevel, correctCount, totalCount, domainStats, language }) => {
  const pct = totalCount > 0 ? Math.round((correctCount / totalCount) * 100) : 0;
  const passed = totalCount > 0 && correctCount >= Math.ceil(totalCount * 0.8);

  return (
    <section
      data-testid="turkish-level-exit-summary"
      aria-label={pick(language, 'CEFR daraja yakuni', 'Итоги этапа CEFR', 'CEFR level summary')}
      className="space-y-3 rounded-2xl border border-emerald-500/30 bg-gradient-to-br from-emerald-500/[0.07] via-paper to-sky-500/[0.05] p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600/15 px-3 py-1 text-xs font-extrabold text-emerald-700 dark:text-emerald-300">
          <Award className="size-4" aria-hidden="true" />
          CEFR {cefrLevel} · {pick(language, 'Daraja sinovi', 'Итог этапа', 'Level check')}
        </span>
        <span className="font-mono text-sm font-black text-ink">
          {correctCount}/{totalCount} ({pct}%)
        </span>
      </div>
      <p className={`text-sm font-extrabold ${passed ? 'text-emerald-700 dark:text-emerald-300' : 'text-amber-700 dark:text-amber-300'}`}>
        {passed
          ? pick(
              language,
              `≥ 80% talabi bajarildi — CEFR ${cefrLevel} bosqiçi yakunlandi!`,
              `Порог ≥ 80% выполнен — этап CEFR ${cefrLevel} пройден!`,
              `≥ 80% threshold met — CEFR ${cefrLevel} stage completed!`,
            )
          : pick(
              language,
              `CEFR ${cefrLevel} bosqiçini yakunlaş uçun kamida 80% natija talab qilinadi.`,
              `Для завершения этапа CEFR ${cefrLevel} необходимо набрать не менее 80%.`,
              `At least 80% is required to complete the CEFR ${cefrLevel} stage.`,
            )}
      </p>
      {domainStats.length > 0 && (
        <div className="grid gap-2 sm:grid-cols-2">
          {domainStats.map((stat) => (
            <div key={stat.domain} className="flex items-center justify-between rounded-xl border border-hairline bg-paper px-3 py-2 text-xs">
              <TurkishDomainBadge domain={stat.domain} language={language} />
              <span className="font-mono font-bold text-ink">
                {stat.passed}/{stat.total}
              </span>
            </div>
          ))}
        </div>
      )}
      <p className="text-[12px] leading-relaxed text-slatefine">
        {pick(
          language,
          'Bu BilimYöl içki bosqiç tekşiruvi bölib, TYS sertifikat darajasini anglatmaydi.',
          'Это внутренняя проверка этапа BilimYöl (не оценка сертификата TYS).',
          'This is an internal BilimYöl stage check and does not replace an official TYS certificate.',
        )}
      </p>
    </section>
  );
};

export const TurkishTysReadinessCard: React.FC<{
  result: TysResult;
  language: UiLanguage;
}> = ({ result, language }) => {
  const totalStr = formatTysScore(result.total);

  const sectionRows: Array<{
    key: TysSectionKey;
    labelUz: string;
    labelRu: string;
    labelEn: string;
    min: number;
    max: number;
    selfAssessed: boolean;
  }> = [
    { key: 'reading', labelUz: 'Okuma', labelRu: 'Чтение (Okuma)', labelEn: 'Reading (Okuma)', min: TYS_OFFICIAL_RULES.sections.reading.minPoints, max: 25, selfAssessed: false },
    { key: 'listening', labelUz: 'Dinleme', labelRu: 'Аудирование (Dinleme)', labelEn: 'Listening (Dinleme)', min: TYS_OFFICIAL_RULES.sections.listening.minPoints, max: 25, selfAssessed: false },
    { key: 'writing', labelUz: 'Yazma', labelRu: 'Письмо (Yazma)', labelEn: 'Writing (Yazma)', min: TYS_OFFICIAL_RULES.sections.writing.minPoints, max: 25, selfAssessed: true },
    { key: 'speaking', labelUz: 'Konuşma', labelRu: 'Говорение (Konuşma)', labelEn: 'Speaking (Konuşma)', min: TYS_OFFICIAL_RULES.sections.speaking.minPoints, max: 25, selfAssessed: true },
  ];

  const bandPill =
    result.band === 'C1'
      ? pick(language, 'TYS · C1 (taxminiy)', 'TYS · C1 (ориент.)', 'TYS · C1 (estimated)')
      : result.band === 'B2'
      ? pick(language, 'TYS · B2 (taxminiy)', 'TYS · B2 (ориент.)', 'TYS · B2 (estimated)')
      : result.band === 'below_minimum'
      ? pick(language, 'TYS · Minimal baraj bajarilmadi', 'TYS · Минимум не выполнен', 'TYS · Section minimum not met')
      : pick(language, 'TYS · B2 dan past', 'TYS · Ниже B2', 'TYS · Below B2');

  const bandSummary =
    result.band === 'C1'
      ? pick(
          language,
          `TYS C1 taxminiy daraja (${totalStr}/100 · barça 4 bölim minimumi bajarildi)`,
          `Ориентировочный уровень TYS C1 (${totalStr}/100 · все 4 минимальных порога выполнены)`,
          `Estimated TYS C1 readiness (${totalStr}/100 · all 4 section minimums met)`,
        )
      : result.band === 'B2'
      ? pick(
          language,
          `TYS B2 taxminiy daraja (${totalStr}/100 · barça 4 bölim minimumi bajarildi)`,
          `Ориентировочный уровень TYS B2 (${totalStr}/100 · все 4 минимальных порога выполнены)`,
          `Estimated TYS B2 readiness (${totalStr}/100 · all 4 section minimums met)`,
        )
      : result.band === 'below_minimum'
      ? pick(
          language,
          `TYS darajasi berilmaydi: umumiy ${totalStr}/100 ballga qaramasdan minimal bölim çegarasi bajarilmadi (${result.failedMinimums.join(', ')}).`,
          `Уровень TYS не присваивается: не выполнен минимальный порог (${result.failedMinimums.join(', ')}), независимо от суммы ${totalStr}/100.`,
          `No TYS band assigned: minimum section threshold not met (${result.failedMinimums.join(', ')}), regardless of ${totalStr}/100 total.`,
        )
      : pick(
          language,
          `TYS B2 çegarasidan past (${totalStr}/100 < 46) — zaif könikmalarni mustahkamlang.`,
          `Ниже порога TYS B2 (${totalStr}/100 < 46) — укрепите слабые навыки.`,
          `Below the TYS B2 threshold (${totalStr}/100 < 46) — strengthen your weaker skills.`,
        );

  return (
    <section
      data-testid="turkish-tys-readiness-card"
      aria-label={pick(language, 'TYS tayyorgarlik tahlili', 'Оценка готовности к TYS', 'TYS readiness estimate')}
      className="space-y-3 rounded-2xl border border-indigo-500/30 bg-gradient-to-br from-indigo-500/[0.07] via-paper to-rose-500/[0.05] p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-extrabold ${
          result.band === 'below_minimum' || result.band === 'below_b2'
            ? 'bg-rose-600/15 text-rose-700 dark:text-rose-300'
            : 'bg-indigo-600/15 text-indigo-700 dark:text-indigo-300'
        }`}>
          <Award className="size-4" aria-hidden="true" />
          {bandPill}
        </span>
        <span className="font-mono text-sm font-black text-ink">
          {totalStr} / 100
        </span>
      </div>

      <p className={`text-sm font-extrabold ${result.band === 'below_minimum' ? 'text-rose-700 dark:text-rose-300' : 'text-ink'}`}>
        {bandSummary}
      </p>

      <div className="grid gap-2 sm:grid-cols-2">
        {sectionRows.map((row) => {
          const val = result.sectionScores[row.key];
          const failed = result.failedMinimums.includes(row.key);
          return (
            <div
              key={row.key}
              data-tys-section={row.key}
              data-tys-failed={failed ? 'true' : 'false'}
              className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs ${
                failed
                  ? 'border-rose-500/50 bg-rose-500/10'
                  : 'border-hairline bg-paper'
              }`}
            >
              <div className="min-w-0">
                <p className="font-extrabold text-ink truncate">
                  {pick(language, row.labelUz, row.labelRu, row.labelEn)}
                </p>
                <p className={`text-[12px] font-semibold ${failed ? 'text-rose-700 dark:text-rose-300' : 'text-slatefine'}`}>
                  {pick(language, `min ${row.min}`, `мин. ${row.min}`, `min ${row.min}`)}
                  {row.selfAssessed ? pick(language, ' · özini baholaş', ' · самооценка', ' · self-assessed') : ''}
                </p>
              </div>
              <span className={`font-mono text-xs font-black ${failed ? 'text-rose-700 dark:text-rose-300' : 'text-ink'}`}>
                {formatTysScore(val)}/{row.max}
              </span>
            </div>
          );
        })}
      </div>

      <p className="text-[12px] leading-relaxed text-slatefine">
        {pick(
          language,
          'Taxminiy çiziqli şkala (rasmiy MTT/Rasch kalibrlaş emas); Yazma va Konuşma özini baholaş asosida hisoblangan. Yunus Emre Enstitüsü rasmiy TYS sertifikatini almaştirmaydi (2026-11-23 yöriqnoma çegaralari asosida).',
          'Оценочный результат по линейной шкале (не официальная калибровка MTT/Rasch); Yazma и Konuşma рассчитаны на основе самооценки. Не заменяет официальный сертификат Türkçe Yeterlik Sınavı (Yunus Emre Enstitüsü, 2026-11-23).',
          'Estimated linear scale (not official MTT/Rasch calibration); Writing and Speaking are self-assessed. Does not replace an official Türkçe Yeterlik Sınavı certificate (Yunus Emre Enstitüsü).',
        )}
      </p>
    </section>
  );
};

/* -------------------------------------------------------------------------- */
/* 5. Turkish Lesson Vocab Bank (searchable, topic-grouped, list audio)       */
/* -------------------------------------------------------------------------- */
export const TurkishVocabBankPanel: React.FC<{
  bank: TurkishVocabBank;
  language: UiLanguage;
}> = ({ bank, language }) => {
  const isRu = language === 'ru';
  const [query, setQuery] = useState('');
  const [playingAudio, setPlayingAudio] = useState(false);
  const [audioError, setAudioError] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    return () => {
      const audio = audioRef.current;
      if (audio) {
        try {
          audio.pause();
          audio.removeAttribute('src');
          audio.load?.();
        } catch { /* ignore cleanup errors */ }
        audioRef.current = null;
      }
    };
  }, []);

  const filteredItems = useMemo(() => {
    const norm = query.trim().toLowerCase();
    if (!norm) return bank.items;
    return bank.items.filter((item) => {
      const haystack = [
        item.lemma,
        item.pos,
        item.uz,
        item.ru,
        item.topic,
        item.exampleTr,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(norm);
    });
  }, [bank.items, query]);

  const groupedByTopic = useMemo(() => {
    const map = new Map<string, typeof filteredItems>();
    for (const item of filteredItems) {
      const key = item.topic || pick(language, 'Asosiy luğat', 'Основная лексика', 'Core vocabulary');
      const list = map.get(key) ?? [];
      list.push(item);
      map.set(key, list);
    }
    return [...map.entries()];
  }, [filteredItems, language]);

  const toggleListAudio = () => {
    if (!bank.audioSrc) return;
    setAudioError(null);
    if (playingAudio && audioRef.current) {
      audioRef.current.pause();
      setPlayingAudio(false);
      return;
    }
    if (!audioRef.current || audioRef.current.src !== bank.audioSrc) {
      const el = new Audio(bank.audioSrc);
      el.onended = () => setPlayingAudio(false);
      el.onerror = () => {
        setPlayingAudio(false);
        setAudioError(
          pick(
            language,
            'Luğat röyxati audiosini ijro etib bölmadi.',
            'Не удалось воспроизвести аудио списка слов.',
            'Could not play the vocabulary list audio.',
          ),
        );
      };
      audioRef.current = el;
    }
    audioRef.current.currentTime = 0;
    setPlayingAudio(true);
    void audioRef.current.play().catch(() => {
      setPlayingAudio(false);
      setAudioError(
        pick(
          language,
          'Luğat röyxati audiosini ijro etib bölmadi.',
          'Не удалось воспроизвести аудио списка слов.',
          'Could not play the vocabulary list audio.',
        ),
      );
    });
  };

  return (
    <section
      aria-label={pick(language, 'Dars luğat banki', 'Словарный банк урока', 'Lesson vocabulary bank')}
      data-testid="turkish-vocab-bank"
      className="space-y-4 rounded-2xl border border-amber-500/30 bg-gradient-to-br from-amber-500/[0.06] via-paper to-indigo-500/[0.04] p-4 shadow-[var(--surface-shadow)] sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-3 py-1 text-xs font-extrabold text-amber-700 dark:text-amber-300">
            <Sparkles className="size-3.5" aria-hidden="true" />
            {pick(language, 'Luğat banki', 'Словарный банк', 'Vocabulary bank')}
          </span>
          <span
            data-testid="turkish-vocab-count"
            className="font-mono text-xs font-bold text-slatefine"
          >
            {filteredItems.length} / {bank.items.length}
          </span>
        </div>

        {bank.audioSrc && (
          <Button
            variant={playingAudio ? 'danger' : 'outline'}
            size="sm"
            onClick={toggleListAudio}
            leftIcon={
              playingAudio ? (
                <Square className="size-3.5" />
              ) : (
                <Volume2 className="size-4" />
              )
            }
          >
            {playingAudio
              ? pick(language, 'Audioni töxtatiş', 'Остановить аудио', 'Stop audio')
              : pick(language, 'Barça sözlarni tinglaş', 'Прослушать все слова', 'Listen to all words')}
          </Button>
        )}
      </div>

      {audioError && (
        <p role="alert" className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-700 dark:text-rose-300">
          {audioError}
        </p>
      )}

      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slatefine" aria-hidden="true" />
        <input
          id="turkish-vocab-search"
          name="turkishVocabSearch"
          type="search"
          data-testid="turkish-vocab-search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={pick(
            language,
            'Turkça söz, tarjima yoki mavzu böyiça qidiriş…',
            'Поиск по турецкому слову, переводу или теме…',
            'Search by Turkish word, translation, or topic…',
          )}
          aria-label={pick(language, 'Luğat bankidan qidiriş', 'Поиск по словарному банку', 'Search vocabulary bank')}
          className="w-full rounded-xl border border-hairline bg-paper py-2.5 pl-9 pr-3 text-sm text-ink placeholder:text-slatefine focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
        />
      </div>

      {groupedByTopic.length === 0 ? (
        <p className="rounded-xl border border-hairline bg-paper p-4 text-center text-xs font-semibold text-slatefine">
          {pick(language, 'Mos sözlar topilmadi.', 'Подходящие слова не найдены.', 'No matching words found.')}
        </p>
      ) : (
        <div className="space-y-4">
          {groupedByTopic.map(([topic, items]) => (
            <div key={topic} className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-extrabold uppercase tracking-wide text-indigo-700 dark:text-indigo-300">
                  {topic}
                </h3>
                <span className="font-mono text-[12px] font-bold text-slatefine">
                  {items.length}
                </span>
              </div>
              <div className="grid gap-2 sm:grid-cols-2">
                {items.map((item) => (
                  <div
                    key={item.id}
                    data-testid="turkish-vocab-row"
                    className="rounded-xl border border-hairline bg-paper p-3 transition-colors hover:border-amber-500/40"
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-1.5">
                      <span className="text-sm font-black text-ink">{item.lemma}</span>
                      <span className="rounded-full bg-indigo-500/10 px-2 py-0.5 font-mono text-[12px] font-bold text-indigo-700 dark:text-indigo-300">
                        {item.pos}
                      </span>
                    </div>
                    <p className="mt-1 text-xs font-semibold text-graphite">
                      {isRu ? item.ru : item.uz}
                    </p>
                    <p className="mt-1.5 text-xs italic text-ink/90">
                      “{item.exampleTr}”
                    </p>
                    <p className="mt-0.5 text-[12px] text-slatefine">
                      {isRu ? item.exampleRu : item.exampleUz}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
};
