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

type UiLanguage = 'uz' | 'ru';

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
  const isRu = language === 'ru';
  const meta: Record<string, { labelUz: string; labelRu: string; cls: string; icon: React.ReactNode }> = {
    speaking: {
      labelUz: 'Konuşma · Gapiriş',
      labelRu: 'Konuşma · Говорение',
      cls: 'border-rose-500/30 bg-rose-500/10 text-rose-700 dark:text-rose-300',
      icon: <Mic className="size-3.5" aria-hidden="true" />,
    },
    listening: {
      labelUz: 'Dinleme · Tinglaş',
      labelRu: 'Dinleme · Аудирование',
      cls: 'border-sky-500/30 bg-sky-500/10 text-sky-700 dark:text-sky-300',
      icon: <Headphones className="size-3.5" aria-hidden="true" />,
    },
    vocab: {
      labelUz: 'Sözcük · Vizual luğat',
      labelRu: 'Sözcük · Визуальный словарь',
      cls: 'border-amber-500/30 bg-amber-500/10 text-amber-800 dark:text-amber-300',
      icon: <Sparkles className="size-3.5" aria-hidden="true" />,
    },
    grammar: {
      labelUz: 'Dil Bilgisi · Grammatika',
      labelRu: 'Dil Bilgisi · Грамматика',
      cls: 'border-indigo-500/30 bg-indigo-500/10 text-indigo-700 dark:text-indigo-300',
      icon: <Layers className="size-3.5" aria-hidden="true" />,
    },
    reading: {
      labelUz: 'Okuma · Öqiş',
      labelRu: 'Okuma · Чтение',
      cls: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300',
      icon: <BookOpen className="size-3.5" aria-hidden="true" />,
    },
    writing: {
      labelUz: 'Yazma · Yoziş',
      labelRu: 'Yazma · Письмо',
      cls: 'border-violet-500/30 bg-violet-500/10 text-violet-700 dark:text-violet-300',
      icon: <PenTool className="size-3.5" aria-hidden="true" />,
    },
    tys: {
      labelUz: 'TYS B2–C1 Imtihon',
      labelRu: 'TYS B2–C1 Экзамен',
      cls: 'border-indigo-700/30 bg-indigo-700/10 text-indigo-800 dark:text-indigo-200',
      icon: <Award className="size-3.5" aria-hidden="true" />,
    },
  };
  const info = domain ? meta[domain] : undefined;
  if (!info) return null;
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-bold ${info.cls}`}>
      {info.icon}
      {isRu ? info.labelRu : info.labelUz}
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
      aria-label={isRu ? 'Интерактивная карусель урока' : 'Interaktiv karusel dars kartalari'}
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
        <div className="flex items-center gap-1.5">
          {slides.map((item, idx) => (
            <button
              key={`${item.kind}-${idx}`}
              type="button"
              aria-label={`${idx + 1} / ${slides.length}`}
              aria-current={idx === safeIndex ? 'step' : undefined}
              onClick={() => setIndex(idx)}
              className={`h-2 rounded-full transition-all ${
                idx === safeIndex
                  ? 'w-7 bg-brand'
                  : idx < safeIndex
                  ? 'w-2.5 bg-brand/45'
                  : 'w-2.5 bg-hairline hover:bg-slatefine/50'
              }`}
            />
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

          <h4 className="mt-3 text-base font-extrabold text-ink sm:text-lg">
            {isRu ? slide.titleRu || slide.title : slide.title}
          </h4>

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
                    ❌ {isRu ? 'Частая ошибка (перенос из узбекского)' : 'Özbek tilidan köçadigan xato'}
                  </span>
                  <span className="mt-0.5 block font-semibold text-ink">{slide.wrongUzbekTransfer}</span>
                </div>
              )}
              {slide.naturalTurkish && (
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/8 px-3.5 py-2.5 text-xs">
                  <span className="block font-extrabold text-emerald-700 dark:text-emerald-300">
                    ✅ {isRu ? 'Естественный турецкий' : 'Tabiiy turkça variant'}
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
          {isRu ? 'Назад' : 'Oldingi karta'}
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={safeIndex >= slides.length - 1}
          onClick={next}
          rightIcon={<ChevronRight className="size-4" aria-hidden="true" />}
        >
          {isRu ? 'Дальше' : 'Keyingi karta'}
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
      return isRu ? '2-сторонняя гармония гласных (a/e)' : '2-yönalişli Ünlü Uyumu (a/ı/o/u → a · e/i/ö/ü → e)';
    }
    if (lab.harmonyType === '4-way') {
      return isRu ? '4-сторонняя гармония гласных (ı/i/u/ü)' : '4-yönalişli Ünlü Uyumu (ı · i · u · ü)';
    }
    if (lab.harmonyType === 'consonant_mutation') {
      return isRu ? 'Чередование согласных (p/ç/t/k → b/c/d/ğ)' : 'Ünsüz Yumuşaması / Benzeşmesi (p/ç/t/k → b/c/d/ğ)';
    }
    return isRu ? 'Морфология и синтаксис' : 'Qöşimça va gap tuzilişi';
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
      aria-label={isRu ? 'Визуализатор турецких аффиксов' : 'Turkça qöşimçalar vizualizatori'}
      className="space-y-4 rounded-2xl border border-indigo-500/30 bg-gradient-to-br from-indigo-500/[0.06] via-paper to-violet-500/[0.05] p-4 shadow-[var(--surface-shadow)] sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-500/15 px-3 py-1 text-xs font-extrabold text-indigo-700 dark:text-indigo-300">
          <Layers className="size-3.5" aria-hidden="true" />
          {isRu ? lab.titleRu || lab.title : lab.title}
        </span>
        <span className="rounded-full border border-indigo-500/25 bg-paper px-2.5 py-0.5 text-[11px] font-bold text-slatefine">
          {harmonyLabel}
        </span>
      </div>

      {/* Animated Suffix Assembly Stage */}
      <div className="rounded-2xl border border-hairline bg-paper p-4 text-center">
        <div className="flex flex-wrap items-center justify-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveStage(0)}
            className={`rounded-xl px-3 py-1.5 text-sm font-extrabold transition-all ${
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
                  className={`rounded-xl border px-3 py-1.5 text-sm font-extrabold transition-all ${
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
              {isRu ? 'Опорный звук:' : 'Kalit tovuş:'} {currentStep.triggerVowel}
            </span>
            <span className="text-slatefine">
              {isRu ? currentStep.ruleNoteRu : currentStep.ruleNoteUz}
            </span>
          </div>
        ) : (
          <p className="mt-3 text-xs text-slatefine">
            {isRu
              ? 'Нажимайте на аффиксы выше, чтобы увидеть их пошаговое присоединение.'
              : 'Qöşimçalar qanday ulanişini köriş uçun yuqoridagi bloklarni bosib çiqing.'}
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
            {isRu ? 'Сброс' : 'Boşidan'}
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={clampedStage >= lab.chain.length}
            onClick={() => setActiveStage((s) => Math.min(lab.chain.length, s + 1))}
            rightIcon={<ChevronRight className="size-3.5" aria-hidden="true" />}
          >
            {isRu ? 'Добавить следующий аффикс' : 'Keyingi qöşimçani ula'}
          </Button>
        </div>
      </div>

      {/* Interactive Suffix Mini-Check */}
      <div className="space-y-2.5 rounded-xl border border-hairline bg-paper/90 p-3.5">
        <p className="text-xs font-extrabold uppercase tracking-wide text-indigo-700 dark:text-indigo-300">
          {isRu ? 'Мини-практика сборки' : 'Qöşimça yiğiş maşqi'}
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
                className={`rounded-xl border px-3.5 py-2 text-sm font-bold transition-colors ${tone}`}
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
            {isRu ? 'Сборка аффиксов освоена!' : 'Qöşimça qoidasi tasdiqlandi!'}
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
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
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
        isRu
          ? 'Микрофон недоступен. Потренируйтесь вслух и введите свой вариант ниже.'
          : 'Mikrofon ulanmadi. Ovoz çiqarib takrorlang va javobingizni pastda yozib tekşiring.',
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
        isRu
          ? 'Не удалось загрузить локальный пакет tr-TR. Вы можете тренироваться текстом или разрешить облачное распознавание браузера на этот сеанс.'
          : 'Qurilmadagi tr-TR offline paketini yuklab bölmadi. Matn bilan maşq qilişingiz yoki brauzerning bulutli tanişiga şu seans uçun ruxsat berişingiz mumkin.',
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
    ? (isRu ? 'Ввод текстом · аудио не записывается' : 'Matn maşqi · audio yozib olinmaydi')
    : onDeviceStatus === 'available'
    ? (isRu
        ? 'Распознавание на устройстве — аудио не покидает устройство'
        : 'Qurilmada aniqlanadi — audio qurilmadan çiqmaydi')
    : (isRu
        ? 'Облачное STT браузера только с согласия · BilimYöl не хранит аудио'
        : 'Faqat rozilik bilan brauzer STT · BilimYöl audio saqlamaydi');

  return (
    <section
      aria-label={isRu ? 'Студия турецкой речи' : 'Turkça gapiriş studiyasi'}
      className="space-y-4 rounded-2xl border border-rose-500/30 bg-gradient-to-br from-rose-500/[0.06] via-paper to-amber-500/[0.04] p-4 shadow-[var(--surface-shadow)] sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/15 px-3 py-1 text-xs font-extrabold text-rose-700 dark:text-rose-300">
          <Mic className="size-3.5" aria-hidden="true" />
          {isRu ? activity.scenarioRu || activity.scenario : activity.scenario}
        </span>
        <span
          data-testid="speech-privacy-badge"
          className="text-[11px] font-semibold text-slatefine"
        >
          {privacyBadgeText}
        </span>
      </div>

      {/* Shadowing Target Card */}
      <div className="rounded-xl border border-hairline bg-paper p-4">
        <p className="text-xs font-bold uppercase tracking-wide text-slatefine">
          {isRu ? '1. Послушайте и повторите вслух (Shadowing)' : '1. Eşiting va ovoz çiqarib takrorlang (Shadowing)'}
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
              {isRu ? 'Нормально (1.0×)' : 'Tabiiy tezlik (1.0×)'}
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => playAudio('slow')}
              leftIcon={<Headphones className="size-4" />}
            >
              {isRu ? 'Медленно (0.75×)' : 'Sekin shadowing (0.75×)'}
            </Button>
          </div>
        )}
      </div>

      {/* Role-play Turn */}
      <div className="space-y-3 rounded-xl border border-hairline bg-paper p-4">
        <p className="text-xs font-bold uppercase tracking-wide text-slatefine">
          {isRu ? '2. Ответьте собеседнику по-турецки' : '2. Suhbatdoşga turkça javob bering'}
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
                  ? (isRu ? 'Остановить запись' : 'Tinglaşni töxtatiş')
                  : (isRu ? 'Говорить по-турецки (tr-TR)' : 'Turkça gapiriş (tr-TR)')}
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
                    ? (isRu ? 'Загрузка пакета tr-TR…' : 'Offline paket yuklanmoqda…')
                    : (isRu ? 'Скачать турецкий offline-пакет' : 'Turkça offline modelni yuklab oliş')}
                </Button>
              )}
            </>
          ) : (
            <span
              data-testid="speech-unsupported-notice"
              className="inline-flex items-center gap-1.5 rounded-xl border border-hairline bg-canvas px-3 py-1.5 text-xs font-semibold text-slatefine"
            >
              <MicOff className="size-3.5 shrink-0" aria-hidden="true" />
              {isRu
                ? 'В вашем браузере нет распознавания речи — повторяйте вслух и проверяйте ответом в тексте'
                : 'Brauzeringizda nutqni aniqlaş yöq — ovoz çiqarib takrorlang va matn bilan tekşiring'}
            </span>
          )}
          <Button variant="ghost" size="sm" onClick={() => setShowModels((v) => !v)}>
            {showModels
              ? (isRu ? 'Скрыть образцы' : 'Namunani yashirish')
              : (isRu ? 'Показать образцы ответа' : 'Tabiiy javob namunasi')}
          </Button>
        </div>

        {/* Inline Consent Gate before first remote vendor SpeechRecognition call */}
        {showRemoteConsentPrompt && (
          <div
            role="region"
            aria-label={isRu ? 'Согласие на распознавание речи' : 'Nutqni aniqlaş roziligi'}
            data-testid="remote-speech-consent-panel"
            className="space-y-3 rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 text-xs"
          >
            <div className="flex items-start gap-2">
              <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              <div className="space-y-1">
                <p className="font-extrabold text-ink">
                  {isRu
                    ? 'Внешняя обработка голоса браузером'
                    : 'Brauzerning taşqi nutq xizmati haqida ogohlantiriş'}
                </p>
                <p className="leading-relaxed text-graphite">
                  {isRu
                    ? 'Локальное распознавание tr-TR в этом браузере недоступно. Для преобразования речи в текст ваш браузер может отправить аудиопоток в облачный сервис своего разработчика (Google / Microsoft / Apple). BilimYöl не получает, не записывает и не хранит ваши аудиозаписи.'
                    : 'Uşbu brauzerda tr-TR uçun qurilma içidagi (on-device) aniqlaş mavjud emas. Nutqni matnga aylantiriş uçun brauzer ovoz oqimini öz provayderi bulutiga (Google / Microsoft / Apple) yuborişi mumkin. BilimYöl audio yozuvlaringizni qabul qilmaydi va serverda saqlamaydi.'}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" size="sm" onClick={handleGrantRemoteConsent}>
                {isRu ? 'Согласен (только на этот сеанс)' : 'Roziman (faqat shu seans)'}
              </Button>
              <Button variant="outline" size="sm" onClick={handleDeclineRemoteConsent}>
                {isRu ? 'Нет, потренируюсь текстом' : 'Yöq, matn bilan maşq qilaman'}
              </Button>
            </div>
          </div>
        )}

        <input
          type="text"
          value={recognizedText || typedPractice}
          onChange={(e) => {
            setRecognizedText('');
            setTypedPractice(e.target.value);
          }}
          placeholder={isRu ? 'Или напишите вашу реплику по-турецки…' : 'Yoki turkça javobingizni yozib tekşiring…'}
          aria-label={isRu ? 'Ваша реплика по-турецки' : 'Turkça javobingiz'}
          className="form-input w-full px-3.5 py-2 text-sm"
        />

        {speechError && <p className="text-xs font-semibold text-amber-700 dark:text-amber-300">{speechError}</p>}

        {intelligibility && (
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs">
            <p className="font-extrabold text-emerald-800 dark:text-emerald-200">
              {recognizedText
                ? (isRu
                    ? `Совпадение ключевых слов в распознанном тексте: ${intelligibility.score}% — это не оценка произношения`
                    : `Tanilgan matndagi kalit sözlar mosligi: ${intelligibility.score}% — bu talaffuz bahosi emas`)
                : (isRu
                    ? `Совпадение ключевых слов в тексте: ${intelligibility.score}% — это не оценка произношения`
                    : `Yozilgan matndagi kalit sözlar mosligi: ${intelligibility.score}% — bu talaffuz bahosi emas`)}
            </p>
            {intelligibility.missingWords.length > 0 && (
              <p className="mt-1 text-slatefine">
                {isRu ? 'Попробуйте также включить:' : 'Yana qöşib ayting:'}{' '}
                <strong className="text-ink">{intelligibility.missingWords.slice(0, 4).join(', ')}</strong>
              </p>
            )}
          </div>
        )}

        {showModels && activity.modelReplies.length > 0 && (
          <div className="space-y-1.5 rounded-xl border border-hairline bg-canvas/70 p-3 text-xs">
            <p className="font-extrabold text-ink">{isRu ? 'Естественные варианты ответа:' : 'Tabiiy turkça javob variantlari:'}</p>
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
  const isRu = language === 'ru';
  const pct = totalCount > 0 ? Math.round((correctCount / totalCount) * 100) : 0;
  const passed = totalCount > 0 && correctCount >= Math.ceil(totalCount * 0.8);

  return (
    <section
      data-testid="turkish-level-exit-summary"
      aria-label={isRu ? 'Итоги этапа CEFR' : 'CEFR daraja yakuni'}
      className="space-y-3 rounded-2xl border border-emerald-500/30 bg-gradient-to-br from-emerald-500/[0.07] via-paper to-sky-500/[0.05] p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600/15 px-3 py-1 text-xs font-extrabold text-emerald-700 dark:text-emerald-300">
          <Award className="size-4" aria-hidden="true" />
          CEFR {cefrLevel} · {isRu ? 'Итог этапа' : 'Daraja sinovi'}
        </span>
        <span className="font-mono text-sm font-black text-ink">
          {correctCount}/{totalCount} ({pct}%)
        </span>
      </div>
      <p className={`text-sm font-extrabold ${passed ? 'text-emerald-700 dark:text-emerald-300' : 'text-amber-700 dark:text-amber-300'}`}>
        {passed
          ? (isRu
              ? `Порог ≥ 80% выполнен — этап CEFR ${cefrLevel} пройден!`
              : `≥ 80% talabi bajarildi — CEFR ${cefrLevel} bosqiçi yakunlandi!`)
          : (isRu
              ? `Для завершения этапа CEFR ${cefrLevel} необходимо набрать не менее 80%.`
              : `CEFR ${cefrLevel} bosqiçini yakunlaş uçun kamida 80% natija talab qilinadi.`)}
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
      <p className="text-[11px] leading-relaxed text-slatefine">
        {isRu
          ? 'Это внутренняя проверка этапа BilimYöl (не оценка сертификата TYS).'
          : 'Bu BilimYöl içki bosqiç tekşiruvi bölib, TYS sertifikat darajasini anglatmaydi.'}
      </p>
    </section>
  );
};

export const TurkishTysReadinessCard: React.FC<{
  result: TysResult;
  language: UiLanguage;
}> = ({ result, language }) => {
  const isRu = language === 'ru';
  const totalStr = formatTysScore(result.total);

  const sectionRows: Array<{
    key: TysSectionKey;
    labelUz: string;
    labelRu: string;
    min: number;
    max: number;
    selfAssessed: boolean;
  }> = [
    { key: 'reading', labelUz: 'Okuma', labelRu: 'Чтение (Okuma)', min: TYS_OFFICIAL_RULES.sections.reading.minPoints, max: 25, selfAssessed: false },
    { key: 'listening', labelUz: 'Dinleme', labelRu: 'Аудирование (Dinleme)', min: TYS_OFFICIAL_RULES.sections.listening.minPoints, max: 25, selfAssessed: false },
    { key: 'writing', labelUz: 'Yazma', labelRu: 'Письмо (Yazma)', min: TYS_OFFICIAL_RULES.sections.writing.minPoints, max: 25, selfAssessed: true },
    { key: 'speaking', labelUz: 'Konuşma', labelRu: 'Говорение (Konuşma)', min: TYS_OFFICIAL_RULES.sections.speaking.minPoints, max: 25, selfAssessed: true },
  ];

  const bandPill =
    result.band === 'C1'
      ? 'TYS · C1 (taxminiy)'
      : result.band === 'B2'
      ? 'TYS · B2 (taxminiy)'
      : result.band === 'below_minimum'
      ? (isRu ? 'TYS · Минимум не выполнен' : 'TYS · Minimal baraj bajarilmadi')
      : (isRu ? 'TYS · Ниже B2' : 'TYS · B2 dan past');

  const bandSummary =
    result.band === 'C1'
      ? (isRu
          ? `Ориентировочный уровень TYS C1 (${totalStr}/100 · все 4 минимальных порога выполнены)`
          : `TYS C1 taxminiy daraja (${totalStr}/100 · barça 4 bölim minimumi bajarildi)`)
      : result.band === 'B2'
      ? (isRu
          ? `Ориентировочный уровень TYS B2 (${totalStr}/100 · все 4 минимальных порога выполнены)`
          : `TYS B2 taxminiy daraja (${totalStr}/100 · barça 4 bölim minimumi bajarildi)`)
      : result.band === 'below_minimum'
      ? (isRu
          ? `Уровень TYS не присваивается: не выполнен минимальный порог (${result.failedMinimums.join(', ')}), независимо от суммы ${totalStr}/100.`
          : `TYS darajasi berilmaydi: umumiy ${totalStr}/100 ballga qaramasdan minimal bölim çegarasi bajarilmadi (${result.failedMinimums.join(', ')}).`)
      : (isRu
          ? `Ниже порога TYS B2 (${totalStr}/100 < 46) — укрепите слабые навыки.`
          : `TYS B2 çegarasidan past (${totalStr}/100 < 46) — zaif könikmalarni mustahkamlang.`);

  return (
    <section
      data-testid="turkish-tys-readiness-card"
      aria-label={isRu ? 'Оценка готовности к TYS' : 'TYS tayyorgarlik tahlili'}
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
                  {isRu ? row.labelRu : row.labelUz}
                </p>
                <p className={`text-[11px] font-semibold ${failed ? 'text-rose-700 dark:text-rose-300' : 'text-slatefine'}`}>
                  {isRu ? `мин. ${row.min}` : `min ${row.min}`}
                  {row.selfAssessed ? (isRu ? ' · самооценка' : ' · özini baholaş') : ''}
                </p>
              </div>
              <span className={`font-mono text-xs font-black ${failed ? 'text-rose-700 dark:text-rose-300' : 'text-ink'}`}>
                {formatTysScore(val)}/{row.max}
              </span>
            </div>
          );
        })}
      </div>

      <p className="text-[11px] leading-relaxed text-slatefine">
        {isRu
          ? 'Оценочный результат по линейной шкале (не официальная калибровка MTT/Rasch); Yazma и Konuşma рассчитаны на основе самооценки. Не заменяет официальный сертификат Türkçe Yeterlik Sınavı (Yunus Emre Enstitüsü, 2026-11-23).'
          : 'Taxminiy çiziqli şkala (rasmiy MTT/Rasch kalibrlaş emas); Yazma va Konuşma özini baholaş asosida hisoblangan. Yunus Emre Enstitüsü rasmiy TYS sertifikatini almaştirmaydi (2026-11-23 yöriqnoma çegaralari asosida).'}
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
      const key = item.topic || (isRu ? 'Основная лексика' : 'Asosiy luğat');
      const list = map.get(key) ?? [];
      list.push(item);
      map.set(key, list);
    }
    return [...map.entries()];
  }, [filteredItems, isRu]);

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
          isRu
            ? 'Не удалось воспроизвести аудио списка слов.'
            : 'Luğat röyxati audiosini ijro etib bölmadi.',
        );
      };
      audioRef.current = el;
    }
    audioRef.current.currentTime = 0;
    setPlayingAudio(true);
    void audioRef.current.play().catch(() => {
      setPlayingAudio(false);
      setAudioError(
        isRu
          ? 'Не удалось воспроизвести аудио списка слов.'
          : 'Luğat röyxati audiosini ijro etib bölmadi.',
      );
    });
  };

  return (
    <section
      aria-label={isRu ? 'Словарный банк урока' : 'Dars luğat banki'}
      data-testid="turkish-vocab-bank"
      className="space-y-4 rounded-2xl border border-amber-500/30 bg-gradient-to-br from-amber-500/[0.06] via-paper to-indigo-500/[0.04] p-4 shadow-[var(--surface-shadow)] sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 px-3 py-1 text-xs font-extrabold text-amber-700 dark:text-amber-300">
            <Sparkles className="size-3.5" aria-hidden="true" />
            {isRu ? 'Словарный банк' : 'Luğat banki'}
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
              ? (isRu ? 'Остановить аудио' : 'Audioni töxtatiş')
              : (isRu ? 'Прослушать все слова' : 'Barça sözlarni tinglaş')}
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
          type="search"
          data-testid="turkish-vocab-search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={
            isRu
              ? 'Поиск по турецкому слову, переводу или теме…'
              : 'Turkça söz, tarjima yoki mavzu böyiça qidiriş…'
          }
          className="w-full rounded-xl border border-hairline bg-paper py-2.5 pl-9 pr-3 text-sm text-ink placeholder:text-slatefine focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-500/20"
        />
      </div>

      {groupedByTopic.length === 0 ? (
        <p className="rounded-xl border border-hairline bg-paper p-4 text-center text-xs font-semibold text-slatefine">
          {isRu ? 'Подходящие слова не найдены.' : 'Mos sözlar topilmadi.'}
        </p>
      ) : (
        <div className="space-y-4">
          {groupedByTopic.map(([topic, items]) => (
            <div key={topic} className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-extrabold uppercase tracking-wide text-indigo-700 dark:text-indigo-300">
                  {topic}
                </h4>
                <span className="font-mono text-[11px] font-bold text-slatefine">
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
                      <span className="rounded-full bg-indigo-500/10 px-2 py-0.5 font-mono text-[10px] font-bold text-indigo-700 dark:text-indigo-300">
                        {item.pos}
                      </span>
                    </div>
                    <p className="mt-1 text-xs font-semibold text-graphite">
                      {isRu ? item.ru : item.uz}
                    </p>
                    <p className="mt-1.5 text-xs italic text-ink/90">
                      “{item.exampleTr}”
                    </p>
                    <p className="mt-0.5 text-[11px] text-slatefine">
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
