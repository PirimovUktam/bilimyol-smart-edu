import React, { useEffect, useMemo, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  AlertTriangle,
  Award,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Headphones,
  Layers,
  Mic,
  MicOff,
  PenTool,
  Play,
  RotateCcw,
  Sparkles,
  Square,
  Volume2,
  XCircle,
} from 'lucide-react';
import type {
  TurkishCarouselSlide,
  TurkishGrammarLab,
  TurkishSpeakingActivity,
} from '@/domain/entities/Lesson';
import { normalizeTurkishFreeText } from '@/domain/entities/Question';
import { Button } from '@/presentation/components/Button';

type UiLanguage = 'uz' | 'ru';

interface SpeechRecognitionEventLike {
  results: ArrayLike<ArrayLike<{ transcript: string; confidence?: number }>>;
}

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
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
                    ❌ {isRu ? 'Частая ошибка (перенос из узбекского)' : 'Özbekçadan köçadigan xato'}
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
          {isRu ? 'Мини-практика сборки' : 'Qöşimça yiğish maşqi'}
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

  const hasSpeechApi = useMemo(() => getSpeechRecognitionCtor() !== null, []);

  useEffect(() => {
    setRecognizedText('');
    setSpeechError(null);
    setTypedPractice('');
    setShowModels(false);
    setIsListening(false);
    return () => {
      audioRef.current?.pause();
      recognitionRef.current?.stop();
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

  const toggleMic = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return;
    setSpeechError(null);
    const rec = new Ctor();
    rec.lang = 'tr-TR';
    rec.interimResults = false;
    rec.maxAlternatives = 2;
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

  const candidateText = recognizedText || typedPractice;
  const targets = useMemo(
    () => [activity.targetPhrase, ...activity.modelReplies].filter(Boolean),
    [activity],
  );
  const intelligibility = candidateText.trim()
    ? computeIntelligibility(candidateText, targets)
    : null;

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
        <span className="text-[11px] font-semibold text-slatefine">
          {isRu ? 'Оценка по понятности · без записи на сервер' : 'Tuşunarlilik böyiça baho · ovoz serverga saqlanmaydi'}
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
            <Button
              variant={isListening ? 'danger' : 'primary'}
              size="sm"
              onClick={toggleMic}
              leftIcon={isListening ? <Square className="size-3.5" /> : <Mic className="size-4" />}
            >
              {isListening
                ? (isRu ? 'Остановить запись' : 'Tinglaşni töxtatiş')
                : (isRu ? 'Говорить по-турецки (tr-TR)' : 'Turkça gapiriş (tr-TR)')}
            </Button>
          ) : (
            <span className="inline-flex items-center gap-1.5 rounded-xl border border-hairline bg-canvas px-3 py-1.5 text-xs font-semibold text-slatefine">
              <MicOff className="size-3.5" aria-hidden="true" />
              {isRu ? 'Голосовой ввод браузера недоступен — практикуйтесь вслух и текстом' : 'Brauzer ovozli kiritişi yöq — ovoz çiqarib va matn bilan maşq qiling'}
            </span>
          )}
          <Button variant="ghost" size="sm" onClick={() => setShowModels((v) => !v)}>
            {showModels
              ? (isRu ? 'Скрыть образцы' : 'Namunani yaşiriş')
              : (isRu ? 'Показать образцы ответа' : 'Tabiiy javob namunasi')}
          </Button>
        </div>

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
              {isRu
                ? `Понятность ключевых слов: ${intelligibility.score}% (региональный акцент не снижает оценку)`
                : `Kalit sözlar tuşunarliligi: ${intelligibility.score}% (aksent xato sifatida baholanmaydi)`}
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

export const TurkishTysReadinessCard: React.FC<{
  scorePct: number;
  correctCount: number;
  totalCount: number;
  domainStats: Array<{ domain: string; passed: number; total: number }>;
  language: UiLanguage;
}> = ({ scorePct, correctCount, totalCount, domainStats, language }) => {
  const isRu = language === 'ru';
  const clamped = Math.max(0, Math.min(100, Math.round(scorePct)));
  const band = clamped >= 70 ? 'C1' : clamped >= 46 ? 'B2' : 'A2–B1';
  const bandSummary =
    band === 'C1'
      ? (isRu ? 'TYS C1 уровень (70–100 баллов)' : 'TYS C1 daraja oralığı (70–100 ball)')
      : band === 'B2'
      ? (isRu ? 'TYS B2 уровень (46–69 баллов)' : 'TYS B2 daraja oralığı (46–69 ball)')
      : (isRu ? 'Ниже порога TYS B2 (< 46 баллов) — усильте слабые навыки' : 'TYS B2 çegarasidan past (< 46 ball) — zaif könikmalarni mustahkamlang');

  return (
    <section
      aria-label={isRu ? 'Оценка готовности к TYS' : 'TYS tayyorgarlik tahlili'}
      className="space-y-3 rounded-2xl border border-indigo-500/30 bg-gradient-to-br from-indigo-500/[0.07] via-paper to-rose-500/[0.05] p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-600/15 px-3 py-1 text-xs font-extrabold text-indigo-700 dark:text-indigo-300">
          <Award className="size-4" aria-hidden="true" />
          TYS · CEFR {band}
        </span>
        <span className="font-mono text-sm font-black text-ink">
          {correctCount}/{totalCount} ({clamped}%)
        </span>
      </div>
      <p className="text-sm font-extrabold text-ink">{bandSummary}</p>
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
          ? 'Внутренняя диагностика BilimYo‘l служит для подготовки и не заменяет официальный сертификат Türkçe Yeterlik Sınavı (Yunus Emre Enstitüsü).'
          : 'Bu natija BilimYöl içki tayyorgarlik bahosi bölib, Yunus Emre Enstitüsü rasmiy TYS sertifikatini almashtirmaydi.'}
      </p>
    </section>
  );
};
