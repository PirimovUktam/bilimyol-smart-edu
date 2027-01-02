import { useTranslation } from '@/core/locales/useTranslation';
import { getLocalizedCourseTitle, getLocalizedNodeTitle } from '@/core/locales/courseLocalization';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { AnimatePresence } from 'framer-motion';
import { ArrowDown, ArrowRight, BookOpen, CheckCircle2, HelpCircle, Lightbulb, Plus, RefreshCw, Send, Sparkles, MessagesSquare, BookMarked, XCircle } from 'lucide-react';
import { useCourseStore } from '@/app/store/useCourseStore';
import { useLearnerStore } from '@/app/store/useLearnerStore';
import { useLessonStore } from '@/app/store/useLessonStore';
import { useRoadmapStore } from '@/app/store/useRoadmapStore';
import { useAuth } from '@/core/context/useAuth';
import { readTutorHistory, writeTutorHistory, type TutorMessage } from '@/core/runtime/tutorHistory';
import { GeminiAITutorService, GeminiAIServiceError } from '@/data/services/GeminiAITutorService';
import type { GeneratedQuestionResponse } from '@/data/services/IAITutorService';
import { supabaseLearnerRepository } from '@/data/repositories/SupabaseLearnerRepository';
import type { MessageKey } from '@/core/locales/messages';
import { YolchiMessageBubble, YolchiTypingIndicator } from '@/features/ai-tutor/YolchiMessageBubble';
import { Button } from '@/presentation/components/Button';
import { Card } from '@/presentation/components/Card';
import { Formula } from '@/presentation/components/FormulaView';
import { IconButton } from '@/presentation/components/IconButton';
import { LearningText } from '@/presentation/components/LearningText';
import { PageHeader } from '@/presentation/components/PageHeader';
import { YolchiAIMascot } from '@/presentation/components/YolchiAIMascot';

const tutor = new GeminiAITutorService();
const time = new Intl.DateTimeFormat('uz-Latn', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Tashkent' });
type PromptSpec = { readonly key: MessageKey; readonly icon: typeof Lightbulb };

const PROMPT_SPECS: readonly PromptSpec[] = [
  { key: 'tutor.explain', icon: Lightbulb },
  { key: 'tutor.example', icon: BookOpen },
  { key: 'tutor.quiz', icon: HelpCircle },
];
const TURKISH_ROLEPLAY_SPECS: readonly PromptSpec[] = [
  { key: 'tutor.turkishRoleplay1', icon: MessagesSquare },
  { key: 'tutor.turkishRoleplay2', icon: MessagesSquare },
  { key: 'tutor.turkishRoleplay3', icon: MessagesSquare },
  { key: 'tutor.turkishRoleplay4', icon: BookOpen },
  { key: 'tutor.turkishRoleplay5', icon: HelpCircle },
];
const SUBJECT_CHIP_SPECS: Record<string, readonly PromptSpec[]> = {
  course_turkish_01: TURKISH_ROLEPLAY_SPECS,
  course_math_01: [
    { key: 'elevation.chipMath1', icon: Lightbulb },
    { key: 'elevation.chipMath2', icon: BookOpen },
    { key: 'elevation.chipMath3', icon: HelpCircle },
  ],
  course_physics_01: [
    { key: 'elevation.chipPhysics1', icon: Lightbulb },
    { key: 'elevation.chipPhysics2', icon: BookOpen },
    { key: 'elevation.chipPhysics3', icon: HelpCircle },
  ],
  course_eng_01: [
    { key: 'elevation.chipEnglish1', icon: Lightbulb },
    { key: 'elevation.chipEnglish2', icon: BookOpen },
    { key: 'elevation.chipEnglish3', icon: HelpCircle },
  ],
  course_computer_literacy_01: [
    { key: 'elevation.chipComputer1', icon: Lightbulb },
    { key: 'elevation.chipComputer2', icon: BookOpen },
    { key: 'elevation.chipComputer3', icon: HelpCircle },
  ],
  course_logic: [
    { key: 'elevation.chipLogic1', icon: Lightbulb },
    { key: 'elevation.chipLogic2', icon: BookOpen },
    { key: 'elevation.chipLogic3', icon: HelpCircle },
  ],
  course_logic_01: [
    { key: 'elevation.chipLogic1', icon: Lightbulb },
    { key: 'elevation.chipLogic2', icon: BookOpen },
    { key: 'elevation.chipLogic3', icon: HelpCircle },
  ],
};

type MiniQuizDifficulty = 'easy' | 'medium' | 'hard';
type LocalMiniQuizSpec = {
  courseIds: readonly string[];
  questionKey: MessageKey;
  explanationKey: MessageKey;
  options: readonly string[];
  expectedChoice: number;
};

const LOCAL_MINI_QUIZ_SPECS: readonly LocalMiniQuizSpec[] = [
  {
    courseIds: ['course_math_01'],
    questionKey: 'elevation.previewQMath',
    explanationKey: 'elevation.previewEMath',
    options: ['4', '6', '8', '12'],
    expectedChoice: 1,
  },
  {
    courseIds: ['course_physics_01'],
    questionKey: 'elevation.previewQPhysics',
    explanationKey: 'elevation.previewEPhysics',
    options: ['10 m/s', '15 m/s', '20 m/s', '24 m/s'],
    expectedChoice: 1,
  },
  {
    courseIds: ['course_eng_01'],
    questionKey: 'elevation.previewQEnglish',
    explanationKey: 'elevation.previewEEnglish',
    options: ['lives', 'lived', 'has lived', 'is living'],
    expectedChoice: 2,
  },
  {
    courseIds: ['course_turkish_01'],
    questionKey: 'elevation.previewQTurkish',
    explanationKey: 'elevation.previewETurkish',
    options: ['evda', 'evde', 'evden', 'eve'],
    expectedChoice: 1,
  },
  {
    courseIds: ['course_computer_literacy_01'],
    questionKey: 'elevation.previewQComputer',
    explanationKey: 'elevation.previewEComputer',
    options: ['Ctrl + C', 'Ctrl + V', 'Ctrl + X', 'Ctrl + Z'],
    expectedChoice: 0,
  },
  {
    courseIds: ['course_logic', 'course_logic_01'],
    questionKey: 'elevation.previewQLogic',
    explanationKey: 'elevation.previewELogic',
    options: ['36', '42', '48', '54'],
    expectedChoice: 2,
  },
];

type MiniQuizQuestionState =
  | { source: 'server'; question: GeneratedQuestionResponse }
  | {
      source: 'local';
      id: string;
      text: string;
      options: readonly string[];
      expectedChoice: number;
      explanation: string;
      difficulty: MiniQuizDifficulty;
    };

export function YolchiAIChatView({
  onStartLesson,
  onSignIn,
}: {
  onStartLesson: () => void;
  onSignIn?: () => void;
}) {
  const { t, language } = useTranslation();
  const { profile, isDemoMode } = useAuth();
  const course = useCourseStore((state) => state.activeCourse);
  const path = useRoadmapStore((state) => state.roadmap);
  const lesson = useLessonStore((state) => state.currentLesson);
  const lessonStepIndex = useLessonStore((state) => state.currentStepIndex);
  const learner = useLearnerStore((state) => state.profile);
  const courseId = course?.id;
  useEffect(() => {
    if (courseId && useRoadmapStore.getState().roadmap?.courseId !== courseId) {
      void useRoadmapStore.getState().loadRoadmap(courseId);
    }
  }, [courseId]);

  const activeLesson = lesson?.courseId === courseId ? lesson : null;
  const activeStepQuestion = activeLesson?.steps[lessonStepIndex]?.interactiveQuestion;
  const node = path?.courseId === courseId ? path?.nodes.find((item) => item.id === path.activeNodeId) : null;
  const skillId = activeLesson?.skillId ?? node?.skillId;
  const topic = activeLesson?.title ?? (node ? getLocalizedNodeTitle(node, language) : undefined);
  const score = courseId && skillId ? learner?.scoresByCourse[courseId]?.[skillId]?.score : undefined;
  const recentMistakes = courseId
    ? Object.values(learner?.scoresByCourse[courseId] ?? {})
        .filter((item) => item.score < 70 || item.isWeakestFocus)
        .map((item) => `${item.skillId} (${item.score}%)`)
    : [];
  const conversation = (profile?.id ?? 'guest') + '/' + (courseId ?? 'general');
  return (
    <div className="learning-page space-y-4 sm:space-y-8">
      <PageHeader
        eyebrow={t('tutor.mentor')}
        title="Yölçi AI"
        highlightWord="AI"
        description={t('tutor.description')}
        action={
          courseId && (
            <Button
              variant="outline" size="sm"
              onClick={onStartLesson}
              rightIcon={<ArrowRight aria-hidden="true" className="size-4" />}
            >{t('tutor.lesson')}</Button>
          )
        }
      />
      <TutorConversation
        key={conversation}
        conversation={conversation}
        courseId={courseId}
        courseTitle={course ? getLocalizedCourseTitle(course, t) : undefined}
        skillId={skillId}
        lessonId={activeLesson?.id ?? node?.targetLessonId}
        topic={topic}
        score={score}
        questionId={activeStepQuestion?.id || undefined}
        questionPrompt={activeStepQuestion?.text}
        questionSkillId={activeStepQuestion?.skillId}
        recentMistakes={recentMistakes}
        isDemoMode={isDemoMode}
        onSignIn={onSignIn}
      />
    </div>
  );
}

export function TutorConversation({
  conversation,
  courseId,
  courseTitle,
  skillId,
  lessonId,
  topic,
  score,
  questionId,
  questionPrompt,
  questionSkillId,
  recentMistakes,
  isDemoMode,
  onSignIn,
  compact = false,
}: {
  conversation: string;
  courseId?: string;
  courseTitle?: string;
  skillId?: string;
  lessonId?: string;
  topic?: string;
  score?: number;
  questionId?: string;
  questionPrompt?: string;
  questionSkillId?: string;
  recentMistakes?: string[];
  isDemoMode: boolean;
  onSignIn?: () => void;
  compact?: boolean;
}) {
  const { t, language } = useTranslation();
  const promptSpecs = (courseId ? SUBJECT_CHIP_SPECS[courseId] : undefined) ?? PROMPT_SPECS;
  const activePrompts = promptSpecs.map(({ key, icon }) => ({ title: t(key), icon }));
  const [messages, setMessages] = useState(() => readTutorHistory(conversation));
  const [draft, setDraft] = useState('');
  const [waiting, setWaiting] = useState(false);
  const [failure, setFailure] = useState<{ prompt: string; error: MessageKey } | null>(null);
  const [streamingState, setStreamingState] = useState<{ id: string; visibleLength: number } | null>(null);
  const [showLatest, setShowLatest] = useState(false);
  const [socraticMode, setSocraticMode] = useState(false);
  const [activeTab, setActiveTab] = useState<'chat' | 'mini_quiz'>('chat');
  const [miniDifficulty, setMiniDifficulty] = useState<MiniQuizDifficulty>('medium');
  const [miniLoading, setMiniLoading] = useState(false);
  const [miniChecking, setMiniChecking] = useState(false);
  const [miniQuestion, setMiniQuestion] = useState<MiniQuizQuestionState | null>(null);
  const [miniSelectedIdx, setMiniSelectedIdx] = useState<number | null>(null);
  const [miniResult, setMiniResult] = useState<{
    isCorrect: boolean;
    correctOption?: string;
    explanation: string;
  } | null>(null);
  const miniFallbackStep = useRef(0);
  const stream = useRef<HTMLDivElement>(null);
  const followLatest = useRef(true);
  const input = useRef<HTMLTextAreaElement>(null);
  const mounted = useRef(true);
  const busy = useRef(false);
  const streamRaf = useRef<number | null>(null);

  const isReducedMotion = () =>
    typeof window === 'undefined' ||
    typeof window.matchMedia !== 'function' ||
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const jumpToLatest = () => {
    followLatest.current = true;
    setShowLatest(false);
    if (stream.current) stream.current.scrollTop = stream.current.scrollHeight;
  };

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (streamRaf.current != null) cancelAnimationFrame(streamRaf.current);
    };
  }, []);

  useLayoutEffect(() => {
    const element = stream.current;
    if (followLatest.current && element) element.scrollTop = element.scrollHeight;
  }, [messages, waiting, failure, streamingState]);

  const keep = useCallback((next: TutorMessage[]) => {
    const recent = next.slice(-60);
    writeTutorHistory(conversation, recent);
    setMessages(recent);
  }, [conversation]);

  const startStreamingReveal = useCallback((id: string, fullText: string) => {
    if (isReducedMotion() || fullText.length <= 16) {
      setStreamingState(null);
      return;
    }
    if (streamRaf.current != null) cancelAnimationFrame(streamRaf.current);
    const totalLen = fullText.length;
    const startTime = performance.now();
    const durationMs = Math.min(480, Math.max(180, totalLen * 3.5));

    setStreamingState({ id, visibleLength: Math.min(12, totalLen) });

    const tick = (now: number) => {
      if (!mounted.current) return;
      const progress = Math.min(1, (now - startTime) / durationMs);
      const nextLen = Math.max(12, Math.floor(totalLen * progress));
      if (progress < 1) {
        setStreamingState({ id, visibleLength: nextLen });
        streamRaf.current = requestAnimationFrame(tick);
      } else {
        setStreamingState(null);
        streamRaf.current = null;
      }
    };
    streamRaf.current = requestAnimationFrame(tick);
  }, []);

  const send = async (prompt: string, retry = false) => {
    const text = prompt.trim();
    if (!text || busy.current) return;
    busy.current = true;
    jumpToLatest();
    setWaiting(true);
    setFailure(null);
    const prior = retry ? messages.slice(0, -1) : messages;
    const next = retry ? messages : [...messages, { id: crypto.randomUUID(), sender: 'user' as const, text, time: Date.now() }];
    if (!retry) {
      keep(next);
      setDraft('');
    }

    try {
      const normalizedQuestionId = questionId?.trim() || undefined;
      const outgoingMessage = socraticMode
        ? `${t('elevation.socraticPromptPrefix')}\n\n${text}`
        : text;
      const response = await tutor.askTutor({
        message: outgoingMessage,
        language,
        courseId,
        skillId,
        lessonId,
        ...(normalizedQuestionId ? { questionId: normalizedQuestionId } : {}),
        ...(isDemoMode
          ? {
              topic: topic ?? courseTitle,
              learnerScore: score,
              ...(recentMistakes?.length ? { recentMistakes } : {}),
              ...(questionPrompt ? { questionPrompt: questionPrompt.slice(0, 500) } : {}),
              ...(questionSkillId ? { questionSkillId } : {}),
            }
          : {}),
        history: prior.slice(-6).map(({ sender, text: value }) => ({ sender, text: value.slice(0, 800) })),
      });
      if (mounted.current) {
        const aiId = crypto.randomUUID();
        keep([...next, { id: aiId, sender: 'ai', text: response.answer, time: Date.now() }]);
        startStreamingReveal(aiId, response.answer);
      }
    } catch (error) {
      if (mounted.current) setFailure({
        prompt: text,
        error: error instanceof GeminiAIServiceError ? error.messageKey : 'tutor.noResponse',
      });
    } finally {
      busy.current = false;
      if (mounted.current) setWaiting(false);
    }
  };

  const feedback = useCallback((id: string, value: NonNullable<TutorMessage['feedback']>) => {
    setMessages((prev) => {
      const updated = prev.map((message) => message.id === id
        ? { ...message, feedback: message.feedback === value ? undefined : value }
        : message);
      writeTutorHistory(conversation, updated);
      return updated;
    });
  }, [conversation]);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void send(draft);
  };

  const buildLocalMiniQuestion = (): MiniQuizQuestionState => {
    const startIdx = Math.max(
      0,
      LOCAL_MINI_QUIZ_SPECS.findIndex((item) => courseId && item.courseIds.includes(courseId)),
    );
    const step = miniFallbackStep.current++;
    const spec = LOCAL_MINI_QUIZ_SPECS[(startIdx + step) % LOCAL_MINI_QUIZ_SPECS.length];
    return {
      source: 'local',
      id: `local_mini_${spec.questionKey}_${step}`,
      text: t(spec.questionKey),
      options: spec.options,
      expectedChoice: spec.expectedChoice,
      explanation: t(spec.explanationKey),
      difficulty: miniDifficulty,
    };
  };

  const handleGenerateMiniQuestion = async () => {
    if (miniLoading) return;
    setMiniLoading(true);
    setMiniSelectedIdx(null);
    setMiniResult(null);
    try {
      if (!isDemoMode && courseId && skillId) {
        try {
          const generated = await tutor.generateQuestion({
            courseId,
            skillId,
            skillName: topic,
            difficulty: miniDifficulty,
            language,
            learnerScore: score,
            recentMistakes,
          });
          if (
            mounted.current &&
            generated &&
            generated.text?.trim() &&
            Array.isArray(generated.options) &&
            generated.options.length >= 2 &&
            !generated.isDeterministicFallback
          ) {
            setMiniQuestion({ source: 'server', question: generated });
            return;
          }
        } catch {
          // Fall back to deterministic localized subject question below.
        }
      }
      if (mounted.current) {
        setMiniQuestion(buildLocalMiniQuestion());
      }
    } finally {
      if (mounted.current) setMiniLoading(false);
    }
  };

  const handleAnswerMiniQuestion = async (idx: number) => {
    if (!miniQuestion || miniResult || miniChecking) return;
    setMiniSelectedIdx(idx);
    if (miniQuestion.source === 'local') {
      const isCorrect = idx === miniQuestion.expectedChoice;
      setMiniResult({
        isCorrect,
        correctOption: miniQuestion.options[miniQuestion.expectedChoice],
        explanation: miniQuestion.explanation,
      });
      return;
    }
    setMiniChecking(true);
    try {
      const res = await supabaseLearnerRepository.submitAnswerAttempt({
        courseId: miniQuestion.question.courseId,
        skillId: miniQuestion.question.skillId,
        lessonId: lessonId ?? 'ai_mini_quiz',
        questionId: miniQuestion.question.id,
        selectedIndex: idx,
        selectedAnswer: miniQuestion.question.options[idx] ?? '',
        language: language === 'ru' ? 'ru' : 'uz',
      });
      if (mounted.current) {
        setMiniResult({
          isCorrect: res.isCorrect,
          correctOption: res.correctOption,
          explanation: res.explanation || t('lesson.understood'),
        });
      }
    } catch {
      if (mounted.current) {
        setMiniResult({
          isCorrect: false,
          explanation: t('tutor.noResponse'),
        });
      }
    } finally {
      if (mounted.current) setMiniChecking(false);
    }
  };

  const handleDiscussMiniQuestion = () => {
    if (!miniQuestion) return;
    const promptText = miniQuestion.source === 'server' ? miniQuestion.question.text : miniQuestion.text;
    setActiveTab('chat');
    void send(`${t('tutor.explain')}: ${promptText}`);
  };

  const difficultyOptions: ReadonlyArray<{ id: MiniQuizDifficulty; label: string }> = [
    { id: 'easy', label: t('elevation.difficultyEasy') },
    { id: 'medium', label: t('elevation.difficultyMedium') },
    { id: 'hard', label: t('elevation.difficultyHard') },
  ];

  return (
    <div className={compact ? 'grid min-w-0' : 'grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_16rem]'}>
      <section
        className="edtech-card fade-up stagger-2 min-w-0 overflow-hidden"
        aria-label={t('tutor.chatWith')}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline bg-canvas/50 p-4 sm:px-6">
          <div className="flex items-center gap-3 min-w-0">
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-sand text-brand shadow-2xs">
              <MessagesSquare aria-hidden="true" className="size-5" />
            </span>
            <div className="min-w-0">
              <h2 className="heading font-extrabold">{t('tutor.chat')}</h2>
              <p className="break-words text-xs font-medium text-slatefine">
                {isDemoMode ? t('tutor.demoModeBadge') : topic ?? courseTitle ?? t('tutor.generalQuestions')}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {activeTab === 'chat' && (
              <button
                type="button"
                data-testid="socratic-mode-toggle"
                aria-pressed={socraticMode}
                onClick={() => setSocraticMode((prev) => !prev)}
                className={`inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-bold transition-colors ${
                  socraticMode
                    ? 'border-brand bg-cta text-white shadow-xs'
                    : 'border-hairline bg-paper text-ink hover:border-brand/40 hover:bg-sand'
                }`}
              >
                <Sparkles aria-hidden="true" className={`size-3.5 shrink-0 ${socraticMode ? 'text-white' : 'text-brand'}`} />
                <span>{t('elevation.socraticToggle')}</span>
              </button>
            )}
            {activeTab === 'chat' && messages.length > 0 && (
              <Button
                size="sm"
                variant="ghost"
                disabled={waiting}
                onClick={() => {
                  keep([]);
                  setFailure(null);
                  input.current?.focus();
                }}
                leftIcon={<Plus aria-hidden="true" className="size-4" />}
              >{t('tutor.newChat')}</Button>
            )}
          </div>
        </div>
        {!compact && (
          <div
            role="tablist"
            aria-label={t('tutor.chatWith')}
            data-testid="ai-studio-tabs"
            className="flex items-center gap-1.5 border-b border-hairline bg-canvas/30 px-4 py-2 sm:px-6"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'chat'}
              onClick={() => setActiveTab('chat')}
              className={`inline-flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold transition-colors sm:flex-initial ${
                activeTab === 'chat'
                  ? 'border-brand bg-cta text-white shadow-xs'
                  : 'border-hairline bg-paper text-ink hover:bg-sand'
              }`}
            >
              <MessagesSquare aria-hidden="true" className="size-4 shrink-0" />
              <span>{t('elevation.tabChat')}</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'mini_quiz'}
              onClick={() => setActiveTab('mini_quiz')}
              className={`inline-flex min-h-11 flex-1 cursor-pointer items-center justify-center gap-2 rounded-xl border px-3 py-2 text-xs font-bold transition-colors sm:flex-initial ${
                activeTab === 'mini_quiz'
                  ? 'border-brand bg-cta text-white shadow-xs'
                  : 'border-hairline bg-paper text-ink hover:bg-sand'
              }`}
            >
              <Sparkles aria-hidden="true" className="size-4 shrink-0" />
              <span>{t('elevation.tabMiniQuiz')}</span>
            </button>
          </div>
        )}
        {activeTab === 'chat' && socraticMode && (
          <div
            data-testid="socratic-mode-banner"
            className="flex items-start gap-2 border-b border-brand/25 bg-brand-soft/80 px-4 py-2.5 text-xs font-semibold text-brand-dark sm:px-6"
          >
            <Lightbulb aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-brand" />
            <span>{t('elevation.socraticActiveHint')}</span>
          </div>
        )}
        {isDemoMode && (
          <div
            data-testid="tutor-demo-banner"
            className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-500/30 bg-amber-500/10 px-4 py-2.5 text-xs sm:px-6"
          >
            <div className="min-w-0 flex-1 space-y-0.5">
              <p className="font-bold text-ink">{t('tutor.demoModeBadge')}</p>
              <p className="text-slatefine">{t('tutor.demoModeSignInHint')}</p>
            </div>
            {onSignIn && (
              <Button size="sm" variant="primary" onClick={onSignIn} className="min-h-11 shrink-0">
                {t('tutor.demoSignInCta')}
              </Button>
            )}
          </div>
        )}
        {activeTab === 'mini_quiz' && !compact ? (
          <div className="space-y-5 p-4 sm:p-6">
            <div className="space-y-1">
              <h3 className="heading text-lg font-extrabold text-ink">{t('elevation.miniQuizTitle')}</h3>
              <p className="text-sm text-slatefine">{t('elevation.miniQuizSubtitle')}</p>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div role="group" aria-label={t('elevation.miniQuizTitle')} className="flex flex-wrap gap-2">
                {difficultyOptions.map((opt) => {
                  const selected = miniDifficulty === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setMiniDifficulty(opt.id)}
                      className={`min-h-11 cursor-pointer rounded-xl border px-3.5 py-2 text-xs font-bold transition-colors ${
                        selected
                          ? 'border-brand bg-cta text-white'
                          : 'border-hairline bg-paper text-ink hover:bg-sand'
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
              <Button
                data-testid="generate-ai-question-btn"
                variant="primary"
                size="md"
                isLoading={miniLoading}
                disabled={miniLoading}
                onClick={() => void handleGenerateMiniQuestion()}
                leftIcon={<Sparkles aria-hidden="true" className="size-4" />}
                className="min-h-11"
              >
                {miniLoading ? t('elevation.generatingQuestion') : t('elevation.generateQuestion')}
              </Button>
            </div>

            {miniQuestion && (() => {
              const qText = miniQuestion.source === 'server' ? miniQuestion.question.text : miniQuestion.text;
              const qOptions = miniQuestion.source === 'server' ? miniQuestion.question.options : miniQuestion.options;
              const qFormula = miniQuestion.source === 'server' ? miniQuestion.question.formulaLatex : undefined;
              return (
                <div
                  data-testid="ai-mini-quiz-card"
                  className="space-y-4 rounded-2xl border border-hairline bg-canvas p-4 sm:p-5"
                >
                  <p className="font-display text-base font-bold text-ink sm:text-lg">{qText}</p>
                  {qFormula && (
                    <div className="inline-block rounded-lg border border-hairline bg-paper px-3 py-1.5 font-mono text-sm font-bold text-brand-dark">
                      <Formula source={qFormula} />
                    </div>
                  )}
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {qOptions.map((option, idx) => {
                      const letter = String.fromCharCode(65 + idx);
                      const isSelected = miniSelectedIdx === idx;
                      const isCorrectOption = Boolean(
                        miniResult &&
                          ((miniResult.isCorrect && isSelected) ||
                            (miniResult.correctOption && option === miniResult.correctOption)),
                      );
                      const isWrongPick = Boolean(miniResult && isSelected && !miniResult.isCorrect);
                      const tone = isCorrectOption
                        ? 'border-mint/60 bg-mint/15 ring-2 ring-mint/25'
                        : isWrongPick
                        ? 'border-coral/60 bg-coral/15 ring-2 ring-coral/25'
                        : isSelected
                        ? 'border-brand bg-brand-soft ring-2 ring-brand/25'
                        : 'border-hairline bg-paper hover:border-brand/40 hover:bg-sand';
                      return (
                        <button
                          key={`${letter}-${option}`}
                          type="button"
                          disabled={Boolean(miniResult) || miniChecking}
                          aria-pressed={isSelected}
                          onClick={() => void handleAnswerMiniQuestion(idx)}
                          className={`flex min-h-11 w-full cursor-pointer items-center justify-between gap-3 rounded-xl border p-3.5 text-left transition-colors ${tone}`}
                        >
                          <span className="flex min-w-0 items-center gap-2.5">
                            <span
                              className={`grid size-7 shrink-0 place-items-center rounded-lg font-mono text-xs font-bold ${
                                isCorrectOption
                                  ? 'bg-mint text-white'
                                  : isWrongPick
                                  ? 'bg-coral text-white'
                                  : isSelected
                                  ? 'bg-cta text-white'
                                  : 'border border-hairline bg-sand text-ink'
                              }`}
                            >
                              {letter}
                            </span>
                            <span className="break-words text-sm font-semibold text-ink">{option}</span>
                          </span>
                          {isCorrectOption && <CheckCircle2 aria-hidden="true" className="size-4 shrink-0 text-mint" />}
                          {isWrongPick && <XCircle aria-hidden="true" className="size-4 shrink-0 text-coral" />}
                        </button>
                      );
                    })}
                  </div>

                  {miniResult && (
                    <div
                      role="status"
                      aria-live="polite"
                      className={`space-y-3 rounded-2xl border-2 bg-paper p-4 ${
                        miniResult.isCorrect
                          ? 'answer-feedback-correct border-mint/45'
                          : 'answer-feedback-incorrect border-coral/45'
                      }`}
                    >
                      <p className={`text-sm font-extrabold ${miniResult.isCorrect ? 'text-mint' : 'text-coral'}`}>
                        {t(miniResult.isCorrect ? 'elevation.previewCorrect' : 'elevation.previewIncorrect')}
                      </p>
                      <div className="space-y-1 rounded-xl border border-hairline bg-canvas p-3 text-sm text-graphite">
                        <span className="block font-mono text-xs font-bold uppercase tracking-wider text-brand-dark">
                          {t('elevation.previewHintLabel')}
                        </span>
                        <LearningText text={miniResult.explanation} />
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Button
                          variant="primary"
                          size="sm"
                          disabled={miniLoading}
                          onClick={() => void handleGenerateMiniQuestion()}
                          leftIcon={<RefreshCw aria-hidden="true" className="size-4" />}
                          className="min-h-11"
                        >
                          {t('elevation.nextAiQuestion')}
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={handleDiscussMiniQuestion}
                          leftIcon={<MessagesSquare aria-hidden="true" className="size-4 text-brand" />}
                          className="min-h-11"
                        >
                          {t('elevation.discussWithYolchi')}
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}
          </div>
        ) : (
        <>
        <div
          ref={stream}
          onScroll={(event) => {
            const { scrollHeight, scrollTop, clientHeight } = event.currentTarget;
            followLatest.current = scrollHeight - scrollTop - clientHeight <= 72;
            setShowLatest(!followLatest.current);
          }}
          role="log"
          aria-label={t('tutor.history')}
          aria-live="polite"
          className={`space-y-4 overflow-y-auto overscroll-contain p-4 sm:p-6 ${compact
            ? 'min-h-36 max-h-[min(30dvh,18rem)] sm:min-h-64 sm:max-h-[min(55dvh,34rem)]'
            : 'h-[clamp(16rem,45dvh,34rem)]'}`}
        >
          {messages.length === 0 && (
            <div className="mx-auto max-w-lg py-8 text-center">
              <span className="mx-auto mb-3 grid size-14 place-items-center rounded-2xl bg-sand text-brand">
                <MessagesSquare aria-hidden="true" className="size-7" />
              </span>
              <p className="heading text-lg font-extrabold">{t('tutor.whichTopic')}</p>
              <p className="mx-auto mt-2 max-w-sm text-sm text-slatefine">{t('tutor.promptDescription')}</p>
              <div className={'mt-5 flex flex-wrap justify-center gap-2 ' + (compact ? '' : 'xl:hidden')}>
                {activePrompts.map(({ title }) => (
                  <Button key={title} size="sm" variant="outline" disabled={waiting} onClick={() => void send(title)}>
                    {title}
                  </Button>
                ))}
              </div>
            </div>
          )}
          {messages.map((message) => {
            const isStreamingThis = streamingState?.id === message.id;
            const visibleText = isStreamingThis
              ? message.text.slice(0, streamingState.visibleLength)
              : message.text;
            return (
              <YolchiMessageBubble
                key={message.id}
                id={message.id}
                sender={message.sender === 'user' ? 'user' : 'yolchi'}
                text={visibleText}
                timestamp={time.format(message.time)}
                isStreaming={isStreamingThis}
                feedback={message.feedback}
                onFeedback={message.sender === 'ai' ? feedback : undefined}
              />
            );
          })}
          <AnimatePresence>
            {waiting && <YolchiTypingIndicator />}
          </AnimatePresence>
          {failure && (
            <div role="alert" className="rounded-2xl border border-coral/20 bg-rose-50 dark:bg-rose-950/35 p-3.5 text-sm text-coral">
              <p>{t(failure.error)}</p>
              <Button
                className="mt-2"
                variant="outline"
                size="sm"
                onClick={() => void send(failure.prompt, true)}
                leftIcon={<RefreshCw aria-hidden="true" className="size-4" />}
              >{t('courses.retry')}</Button>
            </div>
          )}
        </div>
        {showLatest && (
          <div className="flex justify-center border-t border-hairline bg-paper py-2">
            <Button size="sm" variant="outline" onClick={jumpToLatest} leftIcon={<ArrowDown aria-hidden="true" className="size-4" />}>
              {t('tutor.latest')}
            </Button>
          </div>
        )}
        <form onSubmit={submit} className="space-y-2 border-t border-hairline bg-canvas/40 p-3.5 sm:p-5">
          <div className="flex items-end gap-2.5">
            <textarea
              ref={input}
              id={compact ? 'yolchi-panel-prompt' : 'yolchi-chat-prompt'}
              name="yolchiPrompt"
              aria-label={t('tutor.questionLabel')}
              rows={2}
              maxLength={4000}
              className="form-input max-h-36 min-w-0 flex-1 resize-y bg-paper px-3.5 py-2.5"
              placeholder={t('tutor.placeholder')}
              value={draft}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault();
                  void send(draft);
                }
              }}
            />
            <IconButton
              type="submit"
              label={t('tutor.send')}
              disabled={!draft.trim() || waiting}
              className="commonBtn !size-11 !p-0 text-white!"
            >
              <Send aria-hidden="true" className="size-5" />
            </IconButton>
          </div>
          <p className="text-xs text-slatefine">{t('tutor.verify')}</p>
        </form>
        </>
        )}
      </section>
      {!compact && (
        <aside className="fade-up stagger-1 space-y-4" aria-label={t('tutor.context')}>
          <section className="space-y-2 rounded-xl border border-hairline bg-paper p-4 text-ink">
            <div aria-hidden="true" className="float-right ml-2">
              <YolchiAIMascot size="sm" mood="explaining" />
            </div>
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slatefine">
              <BookMarked aria-hidden="true" className="size-3.5" />{t('tutor.activeTopic')}</span>
            <h2 className="font-display text-xl font-extrabold">{t('tutor.yourTopic')}</h2>
            <p className="break-words text-sm font-semibold text-ink">{courseTitle ?? t('tutor.generalChat')}</p>
            {topic && <p className="break-words text-sm text-slatefine">{topic}</p>}
            {score != null && (
              <p className="inline-flex rounded-full bg-sand px-3 py-1 text-xs font-bold text-ink">{t('tutor.mastery')}{' '}{score}%
              </p>
            )}
          </section>
          <Card padding="sm" className="space-y-2">
            <span className="highlight">{t('tutor.quickPrompts')}</span>
            <h2 className="heading text-sm font-extrabold">{t('tutor.start')}</h2>
            <div className="space-y-1 pt-1">
              {activePrompts.map(({ title, icon: Icon }) => (
                <button
                  type="button"
                  key={title}
                  disabled={waiting}
                  onClick={() => {
                    setActiveTab('chat');
                    void send(title);
                  }}
                  className="flex min-h-11 w-full cursor-pointer items-center gap-2.5 rounded-xl px-3 text-left text-sm font-medium text-slatefine transition-colors hover:bg-sand hover:text-brand disabled:opacity-50"
                >
                  <Icon aria-hidden="true" className="size-4 shrink-0 text-brand" />
                  {title}
                </button>
              ))}
            </div>
          </Card>
        </aside>
      )}
    </div>
  );
}
