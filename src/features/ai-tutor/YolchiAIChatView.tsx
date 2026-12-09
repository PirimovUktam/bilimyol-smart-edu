import { translate as t } from '@/core/locales/useTranslation';
import { useTranslation } from '@/core/locales/useTranslation';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { AnimatePresence, MotionConfig } from 'framer-motion';
import { ArrowDown, ArrowRight, BookOpen, CheckCircle2, HelpCircle, Lightbulb, Plus, RefreshCw, Send, ShieldCheck, Sparkles, X, XCircle } from 'lucide-react';
import { useCourseStore } from '@/app/store/useCourseStore';
import { useLearnerStore } from '@/app/store/useLearnerStore';
import { useLessonStore } from '@/app/store/useLessonStore';
import { useRoadmapStore } from '@/app/store/useRoadmapStore';
import { useAuth } from '@/core/context/useAuth';
import { readTutorHistory, writeTutorHistory, type TutorMessage } from '@/core/runtime/tutorHistory';
import { aiTutorClient, GeminiAIServiceError } from '@/app/services/aiTutorClient';
import type { AITutorTelemetry, GeneratedQuestionResponse } from '@/domain/services/IAITutorService';
import type { SubmitAnswerAttemptResult } from '@/domain/repositories/ILearnerRepository';
import { getLocalizedCourseTitle } from '@/domain/entities/Course';
import { getLocalizedNodeTitle } from '@/domain/entities/LearningPathNode';
import { getLocalizedSkillName } from '@/domain/entities/Skill';
import type { MessageKey } from '@/core/locales/messages';
import { YolchiMessageBubble, YolchiTypingIndicator } from '@/features/ai-tutor/YolchiMessageBubble';
import { Button } from '@/presentation/components/Button';
import { Card } from '@/presentation/components/Card';
import { IconButton } from '@/presentation/components/IconButton';
import { Formula, LearningText } from '@/presentation/components/LearningText';
import { PageHeader } from '@/presentation/components/PageHeader';
import { YolchiAIMascot } from '@/presentation/components/YolchiAIMascot';

const tutor = aiTutorClient;
const AI_TUTOR_TIMEOUT_MS = 25000;

function formatChatProviderStatus(
  meta: AITutorTelemetry | null,
  isDemoMode: boolean,
  demoLabel: string,
  offlineFallbackLabel: string,
): string | null {
  if (meta) {
    if (meta.isDeterministicFallback || meta.isFallback || meta.provider === 'deterministic-fallback') {
      return isDemoMode ? demoLabel : offlineFallbackLabel;
    }
    const providerRaw = meta.provider?.trim().toLowerCase();
    if (providerRaw && providerRaw !== 'none' && providerRaw !== 'unknown') {
      const providerName =
        providerRaw === 'gemini'
          ? 'Gemini'
          : providerRaw === 'opencode'
            ? 'OpenCode'
            : providerRaw === 'custom-openai'
              ? 'Custom AI'
              : meta.provider!;
      const modelPart = meta.model && meta.model !== 'unknown' ? ` · ${meta.model}` : '';
      const latencyPart = typeof meta.latencyMs === 'number' && meta.latencyMs > 0 ? ` · ${meta.latencyMs} ms` : '';
      return `${providerName}${modelPart}${latencyPart}`;
    }
    if (meta.model && meta.model !== 'unknown') {
      return meta.model;
    }
  }
  return isDemoMode ? demoLabel : null;
}
const time = new Intl.DateTimeFormat('uz-Latn', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Tashkent' });
const prompts = [
  { get title() { return t('tutor.explain'); }, icon: Lightbulb },
  { get title() { return t('tutor.example'); }, icon: BookOpen },
  { get title() { return t('tutor.quiz'); }, icon: HelpCircle },
];

export function YolchiAIChatView({ onStartLesson }: { onStartLesson: () => void }) {
  const { t, language } = useTranslation();
  const { profile, isDemoMode } = useAuth();
  const course = useCourseStore((state) => state.activeCourse);
  const activeCourseSkills = useCourseStore((state) => state.activeCourseSkills);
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
  const localizedLessonTitle = activeLesson
    ? (language === 'ru' && activeLesson.titleRu ? activeLesson.titleRu : activeLesson.title)
    : undefined;
  const topic = localizedLessonTitle ?? (node ? getLocalizedNodeTitle(node, language) : undefined);
  const localizedCourseTitle = course ? getLocalizedCourseTitle(course, language) : undefined;
  const localizedQuestionPrompt = activeStepQuestion
    ? (language === 'ru' && activeStepQuestion.textRu ? activeStepQuestion.textRu : activeStepQuestion.text)
    : undefined;
  const score = courseId && skillId ? learner?.scoresByCourse[courseId]?.[skillId]?.score : undefined;
  const resolveSkillLabel = (rawSkillId: string): string => {
    const matched = activeCourseSkills.find((s) => s.id === rawSkillId);
    if (matched) return getLocalizedSkillName(matched, language);
    return rawSkillId.replace(/^skill_[a-z]+_/i, '').replace(/_/g, ' ').trim() || rawSkillId;
  };
  const skillName = skillId ? resolveSkillLabel(skillId) : undefined;
  const recentMistakes = courseId
    ? Object.values(learner?.scoresByCourse[courseId] ?? {})
        .filter((item) => item.score < 70 || item.isWeakestFocus)
        .map((item) => `${resolveSkillLabel(item.skillId)} (${item.score}%)`)
    : [];
  const conversation = (profile?.id ?? 'guest') + '/' + (courseId ?? 'general');
  return (
    <MotionConfig reducedMotion="user">
    <div className="learning-page space-y-4 sm:space-y-8">
      <PageHeader
        eyebrow={t('tutor.mentor')}
        title="Yo‘lchi AI"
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
        courseTitle={localizedCourseTitle}
        skillId={skillId}
        skillName={skillName}
        lessonId={activeLesson?.id ?? node?.targetLessonId}
        topic={topic}
        score={score}
        questionId={activeStepQuestion?.id || undefined}
        questionPrompt={localizedQuestionPrompt}
        questionSkillId={activeStepQuestion?.skillId}
        recentMistakes={recentMistakes}
        isDemoMode={isDemoMode}
      />
    </div>
    </MotionConfig>
  );
}

export function TutorConversation({
  conversation,
  courseId,
  courseTitle,
  skillId,
  skillName,
  lessonId,
  topic,
  score,
  questionId,
  questionPrompt,
  questionSkillId,
  recentMistakes,
  isDemoMode,
  compact = false,
}: {
  conversation: string;
  courseId?: string;
  courseTitle?: string;
  skillId?: string;
  skillName?: string;
  lessonId?: string;
  topic?: string;
  score?: number;
  questionId?: string;
  questionPrompt?: string;
  questionSkillId?: string;
  recentMistakes?: string[];
  isDemoMode: boolean;
  compact?: boolean;
}) {
  const { t, language } = useTranslation();
  const [messages, setMessages] = useState(() => readTutorHistory(conversation));
  const [draft, setDraft] = useState('');
  const [waiting, setWaiting] = useState(false);
  const [failure, setFailure] = useState<{ prompt: string; error: MessageKey; retryAfterSeconds?: number } | null>(null);
  const [lastResponseMeta, setLastResponseMeta] = useState<AITutorTelemetry | null>(null);
  const [quickPractice, setQuickPractice] = useState<{
    loading: boolean;
    question: GeneratedQuestionResponse | null;
    selectedIndex: number | null;
    submitting: boolean;
    result: SubmitAnswerAttemptResult | null;
    error: string | null;
  } | null>(null);
  const [streamingState, setStreamingState] = useState<{ id: string; visibleLength: number } | null>(null);
  const [showLatest, setShowLatest] = useState(false);
  const stream = useRef<HTMLDivElement>(null);
  const followLatest = useRef(true);
  const input = useRef<HTMLTextAreaElement>(null);
  const mounted = useRef(true);
  const busy = useRef(false);
  const streamRaf = useRef<number | null>(null);
  const askControllerRef = useRef<AbortController | null>(null);
  const questionControllerRef = useRef<AbortController | null>(null);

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
      askControllerRef.current?.abort();
      askControllerRef.current = null;
      questionControllerRef.current?.abort();
      questionControllerRef.current = null;
      if (streamRaf.current != null) cancelAnimationFrame(streamRaf.current);
    };
  }, []);

  useEffect(() => {
    if (!followLatest.current) return;
    const rafId = requestAnimationFrame(() => {
      const element = stream.current;
      if (followLatest.current && element) {
        if (typeof element.scrollTo === 'function') {
          element.scrollTo({ top: element.scrollHeight });
        } else {
          element.scrollTop = element.scrollHeight;
        }
      }
    });
    return () => cancelAnimationFrame(rafId);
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
    let lastEmitAt = startTime;

    setStreamingState({ id, visibleLength: Math.min(12, totalLen) });

    const tick = (now: number) => {
      if (!mounted.current) return;
      const progress = Math.min(1, (now - startTime) / durationMs);
      if (progress < 1) {
        // Throttle React state updates to ~30Hz (every >= 32ms) instead of 60-120Hz layout churn
        if (now - lastEmitAt >= 32) {
          lastEmitAt = now;
          const nextLen = Math.max(12, Math.floor(totalLen * progress));
          setStreamingState((prev) =>
            prev && prev.id === id && prev.visibleLength === nextLen
              ? prev
              : { id, visibleLength: nextLen },
          );
        }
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

    askControllerRef.current?.abort();
    const controller = new AbortController();
    askControllerRef.current = controller;

    try {
      const normalizedQuestionId = questionId?.trim() || undefined;
      const resolvedTopic = topic ?? courseTitle;
      const response = await tutor.askTutor({
        message: text,
        language,
        courseId,
        skillId,
        lessonId,
        signal: controller.signal,
        timeoutMs: AI_TUTOR_TIMEOUT_MS,
        ...(normalizedQuestionId ? { questionId: normalizedQuestionId } : {}),
        ...(resolvedTopic ? { topic: resolvedTopic } : {}),
        ...(typeof score === 'number' ? { learnerScore: score } : {}),
        ...(recentMistakes?.length ? { recentMistakes } : {}),
        ...(questionPrompt ? { questionPrompt: questionPrompt.slice(0, 500) } : {}),
        ...(questionSkillId ? { questionSkillId } : {}),
        history: prior.slice(-6).map(({ sender, text: value }) => ({ sender, text: value.slice(0, 800) })),
      });
      if (mounted.current && !controller.signal.aborted) {
        const aiId = crypto.randomUUID();
        setLastResponseMeta({
          provider: response.provider,
          model: response.model,
          isFallback: response.isFallback,
          isDeterministicFallback: response.isDeterministicFallback,
          status: response.status,
          latencyMs: response.latencyMs,
          errorCategory: response.errorCategory,
        });
        keep([...next, { id: aiId, sender: 'ai', text: response.answer, time: Date.now() }]);
        startStreamingReveal(aiId, response.answer);
      }
    } catch (error) {
      if (mounted.current && askControllerRef.current === controller) {
        setFailure({
          prompt: text,
          error: error instanceof GeminiAIServiceError ? error.messageKey : 'tutor.noResponse',
          ...(error instanceof GeminiAIServiceError && typeof error.retryAfterSeconds === 'number'
            ? { retryAfterSeconds: error.retryAfterSeconds }
            : {}),
        });
      }
    } finally {
      if (askControllerRef.current === controller) {
        askControllerRef.current = null;
      }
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

  const startQuickPractice = async () => {
    if (!courseId || !skillId || waiting || quickPractice?.loading) {
      void send(t('tutor.quiz'));
      return;
    }
    setQuickPractice({
      loading: true,
      question: null,
      selectedIndex: null,
      submitting: false,
      result: null,
      error: null,
    });
    const difficulty: 'easy' | 'medium' | 'hard' =
      typeof score === 'number' && score < 45
        ? 'easy'
        : typeof score === 'number' && score >= 80
          ? 'hard'
          : 'medium';
    questionControllerRef.current?.abort();
    const controller = new AbortController();
    questionControllerRef.current = controller;
    try {
      const generated = await tutor.generateQuestion(
        {
          courseId,
          skillId,
          skillName: skillName ?? topic,
          difficulty,
          language,
          ...(typeof score === 'number' ? { learnerScore: score } : {}),
          ...(recentMistakes?.length ? { recentMistakes } : {}),
        },
        { signal: controller.signal, timeoutMs: AI_TUTOR_TIMEOUT_MS },
      );
      if (!mounted.current || controller.signal.aborted) return;
      setLastResponseMeta({
        provider: generated.provider,
        model: generated.model,
        isFallback: generated.isFallback,
        isDeterministicFallback: generated.isDeterministicFallback,
        status: generated.status,
        latencyMs: generated.latencyMs,
        errorCategory: generated.errorCategory,
      });
      setQuickPractice({
        loading: false,
        question: generated,
        selectedIndex: null,
        submitting: false,
        result: null,
        error: null,
      });
    } catch (err) {
      if (!mounted.current || questionControllerRef.current !== controller) return;
      const retrySuffix =
        err instanceof GeminiAIServiceError && typeof err.retryAfterSeconds === 'number' && err.retryAfterSeconds > 0
          ? ` (${err.retryAfterSeconds} ${language === 'ru' ? 'сек.' : 's'})`
          : '';
      setQuickPractice({
        loading: false,
        question: null,
        selectedIndex: null,
        submitting: false,
        result: null,
        error: `${err instanceof GeminiAIServiceError ? t(err.messageKey) : t('tutor.noResponse')}${retrySuffix}`,
      });
    } finally {
      if (questionControllerRef.current === controller) {
        questionControllerRef.current = null;
      }
    }
  };

  const submitQuickPracticeOption = async (selectedIndex: number) => {
    const activeQuestion = quickPractice?.question;
    if (!activeQuestion || quickPractice.submitting || quickPractice.result) return;
    setQuickPractice((prev) => (prev ? { ...prev, selectedIndex, submitting: true, error: null } : prev));
    try {
      const result = await useLearnerStore.getState().submitAIPracticeAttempt({
        itemId: activeQuestion.practiceItemId ?? activeQuestion.id,
        selectedIndex,
        courseId: activeQuestion.courseId,
        skillId: activeQuestion.skillId,
        lessonId,
        selectedAnswer: activeQuestion.options[selectedIndex],
        language,
      });
      if (!mounted.current) return;
      setQuickPractice((prev) =>
        prev ? { ...prev, selectedIndex, submitting: false, result: { ...result, xpAwarded: 0 }, error: null } : prev,
      );
    } catch (err) {
      if (!mounted.current) return;
      setQuickPractice((prev) =>
        prev
          ? {
              ...prev,
              submitting: false,
              error: err instanceof Error ? err.message : t('tutor.noResponse'),
            }
          : prev,
      );
    }
  };

  const handleQuickPrompt = (title: string) => {
    if (title === t('tutor.quiz') && courseId && skillId) {
      void startQuickPractice();
      return;
    }
    void send(title);
  };

  const submit = (event: FormEvent) => {
    event.preventDefault();
    void send(draft);
  };

  return (
    <MotionConfig reducedMotion="user">
    <div className={compact ? 'grid min-w-0' : 'grid items-start gap-5 xl:grid-cols-[17rem_minmax(0,1fr)]'}>
      {!compact && (
        <aside className="fade-up stagger-1 order-2 space-y-4 xl:order-1" aria-label={t('tutor.context')}>
          <section className="learning-hero space-y-3 rounded-3xl p-6">
            <div aria-hidden="true" className="tutor-orbit">
              <YolchiAIMascot size="md" mood="explaining" />
            </div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-bold text-indigo-100">
              <Sparkles aria-hidden="true" className="size-3.5 text-sky-300" />{t('tutor.activeTopic')}</span>
            <h2 className="font-display text-xl font-extrabold">{t('tutor.yourTopic')}</h2>
            <p className="break-words text-sm font-semibold text-indigo-100">{courseTitle ?? t('tutor.generalChat')}</p>
            {topic && <p className="break-words text-sm text-indigo-100/90">{topic}</p>}
            {score != null && (
              <p className="inline-flex rounded-full bg-emerald-400/20 px-3 py-1 text-xs font-bold text-emerald-200">{t('tutor.mastery')}{' '}{score}%
              </p>
            )}
          </section>
          <Card padding="sm" className="space-y-2">
            <span className="highlight">{t('tutor.quickPrompts')}</span>
            <h2 className="heading text-sm font-extrabold">{t('tutor.start')}</h2>
            <div className="space-y-1 pt-1">
              {prompts.map(({ title, icon: Icon }) => (
                <button
                  type="button"
                  key={title}
                  disabled={waiting || quickPractice?.loading}
                  onClick={() => handleQuickPrompt(title)}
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
      <section
        className="edtech-card fade-up stagger-2 order-1 min-w-0 overflow-hidden xl:order-2"
        aria-label={t('tutor.chatWith')}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline bg-canvas/50 p-4 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-sand text-brand shadow-2xs">
              <Sparkles aria-hidden="true" className="size-5" />
            </span>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="heading font-extrabold">{t('tutor.chat')}</h2>
                {(() => {
                  const statusLabel = formatChatProviderStatus(
                    lastResponseMeta,
                    isDemoMode,
                    t('tutor.demoAnswers'),
                    t('tutor.offlineFallback'),
                  );
                  const isFallbackStatus = Boolean(
                    lastResponseMeta?.isDeterministicFallback ||
                    lastResponseMeta?.isFallback ||
                    lastResponseMeta?.provider === 'deterministic-fallback',
                  );
                  return statusLabel ? (
                    <span
                      data-testid="tutor-provider-status"
                      className={
                        'rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ' +
                        (isFallbackStatus
                          ? 'border-[var(--status-amber-border)] bg-[var(--status-amber-bg)] text-[var(--status-amber-fg)]'
                          : 'border-hairline bg-paper text-slatefine')
                      }
                    >
                      {statusLabel}
                    </span>
                  ) : null;
                })()}
              </div>
              <p className="break-words text-xs font-medium text-slatefine">
                {isDemoMode ? t('tutor.demoAnswers') : topic ?? courseTitle ?? t('tutor.generalQuestions')}
              </p>
            </div>
          </div>
          {messages.length > 0 && (
            <Button
              size="sm"
              variant="ghost"
              disabled={waiting}
              onClick={() => {
                keep([]);
                setFailure(null);
                setQuickPractice(null);
                setLastResponseMeta(null);
                input.current?.focus();
              }}
              leftIcon={<Plus aria-hidden="true" className="size-4" />}
            >{t('tutor.newChat')}</Button>
          )}
        </div>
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
          className="min-h-36 max-h-[min(30dvh,18rem)] space-y-4 overflow-y-auto overscroll-contain p-4 sm:min-h-64 sm:max-h-[min(55dvh,34rem)] sm:p-6"
        >
          {messages.length === 0 && (
            <div className="mx-auto max-w-lg py-8 text-center">
              <span className="mx-auto mb-3 grid size-14 place-items-center rounded-2xl bg-sand text-brand">
                <Sparkles aria-hidden="true" className="size-7" />
              </span>
              <p className="heading text-lg font-extrabold">{t('tutor.whichTopic')}</p>
              <p className="mx-auto mt-2 max-w-sm text-sm text-slatefine">{t('tutor.promptDescription')}</p>
              <div className={'mt-5 flex flex-wrap justify-center gap-2 ' + (compact ? '' : 'xl:hidden')}>
                {prompts.map(({ title }) => (
                  <Button key={title} size="sm" className="min-h-11" variant="outline" disabled={waiting || quickPractice?.loading} onClick={() => handleQuickPrompt(title)}>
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
          {quickPractice && (
            <div
              data-testid="tutor-quick-practice-card"
              className="rounded-2xl border border-brand/25 bg-canvas p-4 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-sand px-2.5 py-1 text-xs font-bold text-brand-dark">
                  <ShieldCheck aria-hidden="true" className="size-3.5 text-brand" />
                  {t('lesson.formativeXpBadge')}
                </span>
                <button
                  type="button"
                  aria-label={t('courses.close')}
                  onClick={() => setQuickPractice(null)}
                  className="inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-lg text-slatefine hover:bg-sand hover:text-ink"
                >
                  <X aria-hidden="true" className="size-4" />
                </button>
              </div>
              {quickPractice.loading ? (
                <p role="status" className="text-sm text-slatefine">{t('tutor.thinking')}</p>
              ) : quickPractice.error ? (
                <div role="alert" className="space-y-2 text-sm text-coral">
                  <p>{quickPractice.error}</p>
                  <Button size="sm" variant="outline" onClick={() => void startQuickPractice()}>
                    {t('courses.retry')}
                  </Button>
                </div>
              ) : quickPractice.question ? (
                <div className="space-y-3">
                  <div className="font-semibold text-sm text-ink">
                    <LearningText text={quickPractice.question.text} />
                  </div>
                  {quickPractice.question.formulaLatex && (
                    <div className="inline-block rounded-lg border border-hairline bg-paper px-2.5 py-1 text-sm">
                      <Formula source={quickPractice.question.formulaLatex} />
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {quickPractice.question.options.map((opt, idx) => {
                      const isSelected = quickPractice.selectedIndex === idx;
                      const isCorrectResult = quickPractice.result?.isCorrect && isSelected;
                      const isWrongResult = quickPractice.result && !quickPractice.result.isCorrect && isSelected;
                      return (
                        <button
                          key={idx}
                          type="button"
                          disabled={quickPractice.submitting || Boolean(quickPractice.result)}
                          onClick={() => void submitQuickPracticeOption(idx)}
                          className={`flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs font-semibold transition-colors ${
                            isCorrectResult
                              ? 'border-mint bg-mint/15 text-ink'
                              : isWrongResult
                                ? 'border-coral bg-coral/10 text-ink'
                                : isSelected
                                  ? 'border-brand bg-sand text-ink'
                                  : 'border-hairline bg-paper text-ink hover:border-brand/40'
                          }`}
                        >
                          <span className="font-mono font-bold text-brand-dark">{String.fromCharCode(65 + idx)}.</span>
                          <span className="flex-1">{opt}</span>
                          {isCorrectResult && <CheckCircle2 aria-hidden="true" className="size-4 text-mint shrink-0" />}
                          {isWrongResult && <XCircle aria-hidden="true" className="size-4 text-coral shrink-0" />}
                        </button>
                      );
                    })}
                  </div>
                  {quickPractice.result && (
                    <div
                      role="status"
                      className={`rounded-xl border p-3 text-xs space-y-1.5 ${
                        quickPractice.result.isCorrect ? 'border-mint/40 bg-mint/10' : 'border-coral/40 bg-coral/10'
                      }`}
                    >
                      <p className="font-bold text-ink">
                        {quickPractice.result.isCorrect ? t('lesson.correct') : t('lesson.review')}
                      </p>
                      <LearningText text={quickPractice.result.explanation} />
                      <div className="pt-1">
                        <Button size="sm" variant="outline" onClick={() => void startQuickPractice()}>
                          {t('tutor.quiz')}
                        </Button>
                      </div>
                    </div>
                  )}
                </div>
              ) : null}
            </div>
          )}
          {failure && (
            <div role="alert" className="rounded-2xl border border-[var(--status-rose-border)] bg-[var(--status-rose-bg)] p-3.5 text-sm text-[var(--status-rose-fg)]">
              <p>
                {t(failure.error)}
                {typeof failure.retryAfterSeconds === 'number' && failure.retryAfterSeconds > 0
                  ? ` (${failure.retryAfterSeconds} ${language === 'ru' ? 'сек.' : 's'})`
                  : ''}
              </p>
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
              className="commonBtn size-11 p-0 text-white"
            >
              <Send aria-hidden="true" className="size-5" />
            </IconButton>
          </div>
          <p className="text-xs text-slatefine">{t('tutor.verify')}</p>
        </form>
      </section>
    </div>
    </MotionConfig>
  );
}
