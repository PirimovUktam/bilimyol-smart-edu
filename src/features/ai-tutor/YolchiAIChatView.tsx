import { translate as t } from '@/core/locales/useTranslation';
import { useTranslation } from '@/core/locales/useTranslation';
import { toContentLanguage } from '@/core/preferences/preferences';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { AnimatePresence } from 'framer-motion';
import { ArrowDown, ArrowRight, BookOpen, HelpCircle, Lightbulb, Plus, RefreshCw, Send, MessagesSquare, BookMarked } from 'lucide-react';
import { useCourseStore } from '@/app/store/useCourseStore';
import { useLearnerStore } from '@/app/store/useLearnerStore';
import { useLessonStore } from '@/app/store/useLessonStore';
import { useRoadmapStore } from '@/app/store/useRoadmapStore';
import { useAuth } from '@/core/context/AuthContext';
import { readTutorHistory, writeTutorHistory, type TutorMessage } from '@/core/runtime/tutorHistory';
import { GeminiAITutorService, GeminiAIServiceError } from '@/data/services/GeminiAITutorService';
import type { MessageKey } from '@/core/locales/messages';
import { YolchiMessageBubble, YolchiTypingIndicator } from '@/features/ai-tutor/YolchiMessageBubble';
import { Button } from '@/presentation/components/Button';
import { Card } from '@/presentation/components/Card';
import { IconButton } from '@/presentation/components/IconButton';
import { PageHeader } from '@/presentation/components/PageHeader';
import { YolchiAIMascot } from '@/presentation/components/YolchiAIMascot';

const tutor = new GeminiAITutorService();
const time = new Intl.DateTimeFormat('uz-Latn', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Tashkent' });
const prompts = [
  { get title() { return t('tutor.explain'); }, icon: Lightbulb },
  { get title() { return t('tutor.example'); }, icon: BookOpen },
  { get title() { return t('tutor.quiz'); }, icon: HelpCircle },
];
const TURKISH_ROLEPLAY_PROMPTS_UZ = [
  { title: '☕ Kafeda: «Bir Türk kahvesi lütfen» — rol öyini boşlaylik', icon: MessagesSquare },
  { title: '🛍️ Dökonda: narx söraş va savdolaşiş dialogi', icon: MessagesSquare },
  { title: '✈️ Aeroport va mehmonxonada röyxatdan ötiş suhbati', icon: MessagesSquare },
  { title: '💼 Iş suhbati / Universitetda özimni taniştiriş', icon: BookOpen },
  { title: '🎓 TYS Konuşma (B2–C1): fikr bildiriş va 5 bosqiçli tahlil', icon: HelpCircle },
];
const TURKISH_ROLEPLAY_PROMPTS_RU = [
  { title: '☕ В кафе: ролевая игра «Bir Türk kahvesi lütfen»', icon: MessagesSquare },
  { title: '🛍️ В магазине: диалог о цене и размерах на турецком', icon: MessagesSquare },
  { title: '✈️ Аэропорт и отель: регистрация и вопросы по-турецки', icon: MessagesSquare },
  { title: '💼 Собеседование / Университет: рассказ о себе на турецком', icon: BookOpen },
  { title: '🎓 TYS Konuşma (B2–C1): монолог и разбор ошибок по 5 шагам', icon: HelpCircle },
];

export function YolchiAIChatView({
  onStartLesson,
  onSignIn,
}: {
  onStartLesson: () => void;
  onSignIn?: () => void;
}) {
  const { t } = useTranslation();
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
  const topic = activeLesson?.title ?? node?.title;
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
        courseTitle={course?.title}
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
  const activePrompts = courseId === 'course_turkish_01'
    ? (language === 'ru' ? TURKISH_ROLEPLAY_PROMPTS_RU : TURKISH_ROLEPLAY_PROMPTS_UZ)
    : prompts;
  const [messages, setMessages] = useState(() => readTutorHistory(conversation));
  const [draft, setDraft] = useState('');
  const [waiting, setWaiting] = useState(false);
  const [failure, setFailure] = useState<{ prompt: string; error: MessageKey } | null>(null);
  const [streamingState, setStreamingState] = useState<{ id: string; visibleLength: number } | null>(null);
  const [showLatest, setShowLatest] = useState(false);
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
      const response = await tutor.askTutor({
        message: text,
        language: isDemoMode ? language : toContentLanguage(language),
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

  return (
    <div className={compact ? 'grid min-w-0' : 'grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_16rem]'}>
      <section
        className="edtech-card fade-up stagger-2 min-w-0 overflow-hidden"
        aria-label={t('tutor.chatWith')}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-hairline bg-canvas/50 p-4 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-sand text-brand shadow-2xs">
              <MessagesSquare aria-hidden="true" className="size-5" />
            </span>
            <div>
              <h2 className="heading font-extrabold">{t('tutor.chat')}</h2>
              <p className="break-words text-xs font-medium text-slatefine">
                {isDemoMode ? t('tutor.demoModeBadge') : topic ?? courseTitle ?? t('tutor.generalQuestions')}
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
                input.current?.focus();
              }}
              leftIcon={<Plus aria-hidden="true" className="size-4" />}
            >{t('tutor.newChat')}</Button>
          )}
        </div>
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
            <div role="alert" className="rounded-2xl border border-coral/20 bg-rose-50 p-3.5 text-sm text-coral">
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
                  onClick={() => void send(title)}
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
