import { useTranslation } from '@/core/locales/useTranslation';
import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { shallow } from 'zustand/vanilla/shallow';

function useShallow<S, U>(selector: (state: S) => U): (state: S) => U {
  const prev = useRef<U>(undefined as unknown as U);
  return (state) => {
    const next = selector(state);
    return shallow(prev.current, next) ? prev.current : (prev.current = next);
  };
}
import {
  BookOpen,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  XCircle,
  Sparkles,
  Clock,
  Lightbulb,
  FileText,
  HelpCircle,
  Layers,
  RotateCcw,
  AlertTriangle,
  MessageSquare,
  ShieldCheck,
} from 'lucide-react';
import { useLessonStore, usesOnlineMathMasteryAttemptGate } from '@/app/store/useLessonStore';
import { useCourseStore } from '@/app/store/useCourseStore';
import { foundationLessons } from '@/domain/personalization/learningStart';
import { useLearnerStore } from '@/app/store/useLearnerStore';
import { useRoadmapStore } from '@/app/store/useRoadmapStore';
import { useAuth } from '@/core/context/useAuth';
import { isLessonCourseMismatch } from '@/app/router/lessonResolution';
import { getLocalizedCourseTitle } from '@/domain/entities/Course';
import { isFormativeAILesson } from '@/domain/entities/Lesson';
import { readApprovedLessonMedia } from '@/domain/entities/LessonMedia';
import {
  getLocalizedDialogueContext,
  getLocalizedQuestionOptions,
  type WordMatchPair,
} from '@/domain/entities/Question';
import { getLocalizedSkillName } from '@/domain/entities/Skill';
import mathPilotSources from '../../../content/math-pilot/sources.json';
import { Badge } from '@/presentation/components/Badge';
import { Button } from '@/presentation/components/Button';
import { Card } from '@/presentation/components/Card';
import { MathFunctionGraph } from './MathFunctionGraph';
import { LessonMediaPlayer } from './LessonMediaPlayer';
import { FlashcardDeck } from './FlashcardDeck';
import { sounds } from '@/core/utils/soundEffects';
import { Formula, LearningText } from '@/presentation/components/LearningText';
import { CodeBlock } from '@/presentation/components/CodeBlock';
import { isCodeLikeContent } from '@/presentation/components/codeDetection';
import { PageHeader } from '@/presentation/components/PageHeader';
import { Progress } from '@/presentation/components/Progress';
import { Modal } from '@/presentation/components/Modal';

type AILessonGeneratingCardComponent = typeof import('./AILessonGeneratingCard')['AILessonGeneratingCard'];
type ReinforcementModalComponent = typeof import('../reinforcement/ReinforcementModal')['ReinforcementModal'];
let preloadedAILessonGeneratingCard: AILessonGeneratingCardComponent | null = null;
let preloadedReinforcementModal: ReinforcementModalComponent | null = null;

const LazyAILessonGeneratingCard = React.lazy(() =>
  import('./AILessonGeneratingCard').then((m) => {
    preloadedAILessonGeneratingCard = m.AILessonGeneratingCard;
    return { default: m.AILessonGeneratingCard };
  }),
);
const LazyReinforcementModal = React.lazy(() =>
  import('../reinforcement/ReinforcementModal').then((m) => {
    preloadedReinforcementModal = m.ReinforcementModal;
    return { default: m.ReinforcementModal };
  }),
);
const LazyLessonCompletionModal = React.lazy(() =>
  import('./LessonCompletionModal').then((m) => ({ default: m.LessonCompletionModal })),
);
const LazyYolchiAIPanel = React.lazy(() =>
  import('../ai-tutor/YolchiAIPanel').then((m) => ({ default: m.YolchiAIPanel })),
);
const LazyDictionaryLookup = React.lazy(() =>
  import('@/features/dictionary/DictionaryLookup').then((m) => ({ default: m.DictionaryLookup })),
);
const LazyAudioSimWave = React.lazy(() =>
  import('./AudioSimWave').then((m) => ({ default: m.AudioSimWave })),
);
const LazyComputerLiteracyActivity = React.lazy(() =>
  import('./ComputerLiteracyActivity').then((m) => ({ default: m.ComputerLiteracyActivity })),
);
const LazyComputerLiteracyVisual = React.lazy(() =>
  import('./ComputerLiteracyVisual').then((m) => ({ default: m.ComputerLiteracyVisual })),
);

function isSafeExternalSourceUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return (parsed.protocol === 'https:' || parsed.protocol === 'http:') && !parsed.username && !parsed.password;
  } catch {
    return false;
  }
}

type AILessonGeneratingCardProps = React.ComponentProps<typeof LazyAILessonGeneratingCard>;
const StableAILessonGeneratingCard = (props: AILessonGeneratingCardProps) => {
  const [CardComponent] = React.useState<React.ComponentType<AILessonGeneratingCardProps>>(
    () => preloadedAILessonGeneratingCard ?? LazyAILessonGeneratingCard,
  );
  return <CardComponent {...props} />;
};

type LessonReinforcementModalProps = React.ComponentProps<typeof LazyReinforcementModal>;
const ReinforcementModal = (props: LessonReinforcementModalProps) => {
  const [ModalComponent] = React.useState<React.ComponentType<LessonReinforcementModalProps>>(
    () => preloadedReinforcementModal ?? LazyReinforcementModal,
  );
  return <ModalComponent {...props} />;
};

if (!import.meta.env.PROD && import.meta.env.VITEST) {
  void Promise.all([
    import('./AILessonGeneratingCard').then((m) => {
      preloadedAILessonGeneratingCard = m.AILessonGeneratingCard;
    }),
    import('../reinforcement/ReinforcementModal').then((m) => {
      preloadedReinforcementModal = m.ReinforcementModal;
    }),
  ]).catch(() => {});
}
let lazyTutorLoadFailed = false;

function createLazyTutorConversation() {
  return React.lazy(() =>
    import('@/features/ai-tutor/YolchiAIChatView')
      .then((m) => ({ default: m.TutorConversation }))
      .catch((error) => {
        lazyTutorLoadFailed = true;
        throw error;
      }),
  );
}

let LazyTutorConversation = createLazyTutorConversation();

function resetLazyTutorConversationIfFailed() {
  if (!lazyTutorLoadFailed) return;
  lazyTutorLoadFailed = false;
  LazyTutorConversation = createLazyTutorConversation();
}

interface TutorModalErrorBoundaryProps {
  errorTitle: string;
  errorDescription: string;
  retryLabel: string;
  closeLabel: string;
  onRetry: () => void;
  onClose: () => void;
  children: React.ReactNode;
}

class TutorModalErrorBoundary extends React.Component<
  TutorModalErrorBoundaryProps,
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  componentDidCatch(error: Error): void {
    console.warn('Tutor modal chunk failed to load:', error);
  }

  private handleRetry = (): void => {
    this.props.onRetry();
    this.setState({ hasError: false });
  };

  render(): React.ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }
    return (
      <div role="alert" className="space-y-3 rounded-2xl border border-coral/25 bg-coral/10 p-4 text-sm text-ink">
        <p className="font-semibold">{this.props.errorTitle}</p>
        <p className="text-slatefine">{this.props.errorDescription}</p>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={this.handleRetry}>
            {this.props.retryLabel}
          </Button>
          <Button size="sm" variant="outline" onClick={this.props.onClose}>
            {this.props.closeLabel}
          </Button>
        </div>
      </div>
    );
  }
}
import { clearLessonPosition, readLessonPosition, saveLessonPosition } from './readingPosition';
import { readPendingAttempt, resolveRecoveryAccountScope } from './lessonRecoveryStorage';

function hashString(value: string): number {
  let h = 2166136261;
  for (let i = 0; i < value.length; i++) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function deterministicPermute<T>(items: T[], seedKey: string): T[] {
  if (items.length <= 1) return [...items];
  const copy = [...items];
  let seed = hashString(seedKey);
  for (let i = copy.length - 1; i > 0; i--) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const j = seed % (i + 1);
    const tmp = copy[i];
    copy[i] = copy[j];
    copy[j] = tmp;
  }
  // Ensure permutation is non-identity when 2+ items exist
  const sameOrder = copy.every((item, idx) => item === items[idx]);
  if (sameOrder && copy.length >= 2) {
    const first = copy.shift()!;
    copy.push(first);
  }
  return copy;
}

interface InteractiveLessonViewProps {
  lessonId: string;
  onFinish: () => void;
  onBackToRoadmap: () => void;
  onStartLesson?: (lessonId: string) => void;
}

export const InteractiveLessonView: React.FC<InteractiveLessonViewProps> = ({
  lessonId,
  onFinish,
  onBackToRoadmap,
  onStartLesson,
}) => {
  const { language, t } = useTranslation();
  const { activeCourse, activeCourseSkills, courses, selectCourseById } = useCourseStore(
    useShallow((state) => ({
      activeCourse: state.activeCourse,
      activeCourseSkills: state.activeCourseSkills,
      courses: state.courses,
      selectCourseById: state.selectCourseById,
    })),
  );
  const profile = useLearnerStore((state) => state.profile);
  const { profile: account, isDemoMode } = useAuth();
  const roadmap = useRoadmapStore((state) => state.roadmap);
  const loadRoadmap = useRoadmapStore((state) => state.loadRoadmap);
  const {
    currentLesson,
    lessonSessionId,
    currentStepIndex,
    isLoading,
    isGeneratingAI,
    error,
    isEvaluatingAnswer,
    isCompletingLesson,
    lastAnswerResult,
    showAIPanel,
    showReinforcementModal,
    isCompleted,
    answeredQuestionIds,
    attemptedQuestionIds,
    correctAnswerCount,
    consecutiveMistakes,
    loadLesson,
    cancelAILessonGeneration,
    clearSession,
    nextStep,
    prevStep,
    goToStep,
    submitAnswer,
    submitTextAnswer,
    submitStructuredAnswer,
    submitSelfAssessment,
    switchToAlternateExercise,
    clearAnswerResult,
    openAIPanel,
    openReinforcement,
    closeReinforcement,
    closeAIPanel,
  } = useLessonStore(
    useShallow((state) => ({
      currentLesson: state.currentLesson,
      lessonSessionId: state.lessonSessionId,
      currentStepIndex: state.currentStepIndex,
      isLoading: state.isLoading,
      isGeneratingAI: state.isGeneratingAI,
      error: state.error,
      isEvaluatingAnswer: state.isEvaluatingAnswer,
      isCompletingLesson: state.isCompletingLesson,
      lastAnswerResult: state.lastAnswerResult,
      showAIPanel: state.showAIPanel,
      showReinforcementModal: state.showReinforcementModal,
      isCompleted: state.isCompleted,
      answeredQuestionIds: state.answeredQuestionIds,
      attemptedQuestionIds: state.attemptedQuestionIds,
      correctAnswerCount: state.correctAnswerCount,
      consecutiveMistakes: state.consecutiveMistakes,
      loadLesson: state.loadLesson,
      cancelAILessonGeneration: state.cancelAILessonGeneration,
      clearSession: state.clearSession,
      nextStep: state.nextStep,
      prevStep: state.prevStep,
      goToStep: state.goToStep,
      submitAnswer: state.submitAnswer,
      submitTextAnswer: state.submitTextAnswer,
      submitStructuredAnswer: state.submitStructuredAnswer,
      submitSelfAssessment: state.submitSelfAssessment,
      switchToAlternateExercise: state.switchToAlternateExercise,
      clearAnswerResult: state.clearAnswerResult,
      openAIPanel: state.openAIPanel,
      openReinforcement: state.openReinforcement,
      closeReinforcement: state.closeReinforcement,
      closeAIPanel: state.closeAIPanel,
    })),
  );

  const [pickedOption, setPickedOption] = useState<number | null>(null);
  const [textAnswer, setTextAnswer] = useState<string>('');
  const [matchedPairs, setMatchedPairs] = useState<Record<string, string>>({});
  const [selectedMatchLeft, setSelectedMatchLeft] = useState<string | null>(null);
  const [orderedTokenIndices, setOrderedTokenIndices] = useState<number[]>([]);
  const [checkedRubricIds, setCheckedRubricIds] = useState<string[]>([]);
  const [localInputError, setLocalInputError] = useState<string | null>(null);
  const [hasSubmittedCurrent, setHasSubmittedCurrent] = useState<boolean>(false);
  const [completedComputerActivityIds, setCompletedComputerActivityIds] = useState<string[]>([]);
  const [help, setHelp] = useState<'tutor' | 'dictionary' | null>(null);
  const [tutorRetryNonce, setTutorRetryNonce] = useState(0);
  const [visitedStepIndices, setVisitedStepIndices] = useState<Set<number>>(() => new Set([0]));
  const [switchingCourse, setSwitchingCourse] = useState(false);
  const [switchCourseError, setSwitchCourseError] = useState<string | null>(null);
  const activeLessonIdRef = useRef<string | null>(lessonId);
  const restoredSessionKey = useRef<string | null>(null);
  const requestedRoadmapKeyRef = useRef<string | null>(null);
  const [settledRoadmapKey, setSettledRoadmapKey] = useState<string | null>(null);
  const textInputRef = useRef<HTMLInputElement | null>(null);
  const productiveInputRef = useRef<HTMLTextAreaElement | null>(null);
  const textInputId = useId();
  const productiveInputId = useId();

  useEffect(() => {
    activeLessonIdRef.current = lessonId;
    loadLesson(lessonId);
    setPickedOption(null);
    setTextAnswer('');
    setMatchedPairs({});
    setSelectedMatchLeft(null);
    setOrderedTokenIndices([]);
    setCheckedRubricIds([]);
    setLocalInputError(null);
    setHasSubmittedCurrent(false);
    setCompletedComputerActivityIds([]);
    setVisitedStepIndices(new Set([0]));
    setSwitchingCourse(false);
    setSwitchCourseError(null);
    // Leaving the lesson invalidates pending completion/profile work as well
    // as answer evaluation, even when no other lesson is opened next.
    return () => {
      activeLessonIdRef.current = null;
      clearSession();
    };
  }, [lessonId, loadLesson, clearSession]);

  useEffect(() => {
    setVisitedStepIndices((prev) => {
      if (prev.has(currentStepIndex)) return prev;
      const next = new Set(prev);
      next.add(currentStepIndex);
      return next;
    });
  }, [currentStepIndex]);

  const activeQuestionId = currentLesson?.steps[currentStepIndex]?.interactiveQuestion?.id ?? '';

  const currentStep = currentLesson?.steps[currentStepIndex];
  const supportsComputerLessonNavigation = activeCourse?.id === 'course_computer_literacy_01';
  const computerActivityComplete = Boolean(currentStep && completedComputerActivityIds.includes(currentStep.id));
  const canOpenComputerStep = (index: number) => !currentLesson?.steps.some((step, stepIndex) =>
    stepIndex < index && step.computerActivity && !completedComputerActivityIds.includes(step.id));
  const interactiveQ = currentStep?.interactiveQuestion;

  const isInteractiveQServerSanitized = Boolean(
    interactiveQ &&
      interactiveQ.explanation === '' &&
      interactiveQ.correctIndex === undefined &&
      !interactiveQ.acceptedAnswers?.length,
  );

  const shuffledRightPairs = useMemo<WordMatchPair[]>(() => {
    if (!interactiveQ?.matchPairs) return [];
    if (isInteractiveQServerSanitized) return [...interactiveQ.matchPairs];
    return deterministicPermute(interactiveQ.matchPairs, interactiveQ.id);
  }, [interactiveQ?.id, interactiveQ?.matchPairs, isInteractiveQServerSanitized]);

  const shuffledOrderTokens = useMemo<Array<{ index: number; token: string }>>(() => {
    if (!interactiveQ?.orderedTokens) return [];
    const indexed = interactiveQ.orderedTokens.map((token, index) => ({ index, token }));
    if (isInteractiveQServerSanitized) return indexed;
    return deterministicPermute(indexed, interactiveQ.id);
  }, [interactiveQ?.id, interactiveQ?.orderedTokens, isInteractiveQServerSanitized]);

  useEffect(() => {
    // Each step owns its answer controls; restore any unconfirmed pending attempt
    // for this exact question across reloads without carrying prior step inputs.
    setSelectedMatchLeft(null);
    setLocalInputError(null);
    setHasSubmittedCurrent(false);
    if (currentLesson && activeQuestionId) {
      const accountScope = resolveRecoveryAccountScope(account?.id ?? profile?.id);
      const pending = readPendingAttempt(
        accountScope,
        currentLesson.courseId,
        currentLesson.id,
        activeQuestionId,
      );
      if (pending) {
        const qType = interactiveQ?.questionType ?? 'multiple_choice';
        const isChoice =
          qType === 'multiple_choice' || qType === 'error_correction' || qType === 'conversation_completion';
        setPickedOption(isChoice && typeof pending.selectedIndex === 'number' ? pending.selectedIndex : null);
        setTextAnswer(
          (qType === 'text_input' || qType === 'fill_blank' || qType === 'speaking_prompt' || qType === 'writing_prompt') &&
            typeof pending.selectedText === 'string'
            ? pending.selectedText
            : '',
        );
        setMatchedPairs(qType === 'word_match' && pending.matchedPairs ? pending.matchedPairs : {});
        if (qType === 'sentence_order' && Array.isArray(pending.orderedTokens)) {
          const used = new Set<number>();
          const restoredIndices: number[] = [];
          for (const tok of pending.orderedTokens) {
            const foundIdx = shuffledOrderTokens.findIndex(
              (entry, idx) => !used.has(idx) && entry.token === tok,
            );
            if (foundIdx >= 0) {
              used.add(foundIdx);
              restoredIndices.push(foundIdx);
            }
          }
          setOrderedTokenIndices(restoredIndices);
        } else {
          setOrderedTokenIndices([]);
        }
        setCheckedRubricIds(Array.isArray(pending.checkedCriteriaIds) ? pending.checkedCriteriaIds : []);
        return;
      }
    }
    setPickedOption(null);
    setTextAnswer('');
    setMatchedPairs({});
    setOrderedTokenIndices([]);
    setCheckedRubricIds([]);
  }, [currentStepIndex, activeQuestionId, currentLesson, account?.id, profile?.id, interactiveQ?.questionType, shuffledOrderTokens]);

  const allowAttemptedMasteryGate =
    !isDemoMode && usesOnlineMathMasteryAttemptGate(currentLesson);
  const satisfiedQuestionIdList = useMemo(
    () =>
      allowAttemptedMasteryGate
        ? [...new Set([...answeredQuestionIds, ...attemptedQuestionIds])]
        : answeredQuestionIds,
    [allowAttemptedMasteryGate, answeredQuestionIds, attemptedQuestionIds],
  );

  useEffect(() => {
    if (!account || !currentLesson || currentLesson.id !== lessonId || currentLesson.courseId !== activeCourse?.id) return;
    const sessionKey = `${account.id}:${currentLesson.id}:${lessonSessionId}`;
    if (currentLesson.requiresMastery && roadmap?.courseId !== currentLesson.courseId) {
      if (requestedRoadmapKeyRef.current !== sessionKey) {
        requestedRoadmapKeyRef.current = sessionKey;
        void Promise.resolve(loadRoadmap(currentLesson.courseId))
          .catch(() => undefined)
          .finally(() => {
            setSettledRoadmapKey(sessionKey);
          });
      }
      if (settledRoadmapKey !== sessionKey) {
        return;
      }
    }
    if (restoredSessionKey.current !== sessionKey) {
      restoredSessionKey.current = sessionKey;
      const activeRoadmap = useRoadmapStore.getState().roadmap;
      const needsReview =
        currentLesson.requiresMastery &&
        activeRoadmap?.courseId === currentLesson.courseId &&
        activeRoadmap.nodes.some(
          (node) => node.targetLessonId === currentLesson.id && node.status === 'reinforcement',
        );
      const position = needsReview
        ? Math.max(0, currentLesson.steps.findIndex((step) => step.type === 'visual_example'))
        : readLessonPosition(account.id, currentLesson, satisfiedQuestionIdList);
      if (position !== currentStepIndex) {
        goToStep(position);
        return;
      }
    }
    if (isCompleted) clearLessonPosition(account.id, currentLesson);
    else saveLessonPosition(account.id, currentLesson, currentStepIndex, satisfiedQuestionIdList);
  }, [account, currentLesson, lessonSessionId, lessonId, activeCourse?.id, currentStepIndex, isCompleted, satisfiedQuestionIdList, goToStep, roadmap?.courseId, settledRoadmapKey, loadRoadmap]);

  const recentMistakeHints = useMemo(() => {
    const courseId = currentLesson?.courseId;
    const stepTitle = currentStep
      ? ((language === 'ru' && typeof currentStep.titleRu === 'string' && currentStep.titleRu)
          ? currentStep.titleRu
          : (typeof currentStep.title === 'string' ? currentStep.title : ''))
      : '';
    return [
      ...(lastAnswerResult && !lastAnswerResult.isCorrect && interactiveQ
        ? [`${interactiveQ.topic ?? stepTitle} (${lastAnswerResult.selectedOption})`]
        : []),
      ...Object.values((courseId ? profile?.scoresByCourse[courseId] : undefined) ?? {})
        .filter((item) => item.score < 70 || item.isWeakestFocus)
        .map((item) => {
          const skillObj = activeCourseSkills.find((s) => s.id === item.skillId);
          const label = skillObj
            ? getLocalizedSkillName(skillObj, language)
            : (item.skillId.replace(/^skill_[a-z]+_/i, '').replace(/_/g, ' ').trim() || item.skillId);
          return `${label}: ${item.score}%`;
        }),
    ].slice(0, 3);
  }, [activeCourseSkills, currentLesson?.courseId, currentStep, interactiveQ, language, lastAnswerResult, profile?.scoresByCourse]);

  if (isLoading || (switchingCourse && !currentLesson)) {
    if (!isGeneratingAI) {
      return (
        <div className="learning-page max-w-240 min-h-[75dvh] space-y-5" aria-busy="true">
          <p role="status" className="py-12 text-center text-sm font-semibold text-slatefine">
            {t('shell.pageLoading')}
          </p>
        </div>
      );
    }
    const loadingCourseTitle = activeCourse
      ? getLocalizedCourseTitle(activeCourse, language)
      : t('admin.subject');
    const loadingLessonTitle =
      currentLesson
        ? ((language === 'ru' && currentLesson.titleRu) ? currentLesson.titleRu : currentLesson.title)
        : loadingCourseTitle || t('lesson.analysis');
    return (
      <React.Suspense fallback={<div className="learning-page min-h-[75dvh]" />}>
        <StableAILessonGeneratingCard
          topic={loadingLessonTitle}
          courseTitle={loadingCourseTitle}
          onCancel={() => {
            cancelAILessonGeneration();
            onBackToRoadmap();
          }}
          onTimeout={() => cancelAILessonGeneration('timeout')}
          onRetry={() => loadLesson(lessonId)}
        />
      </React.Suspense>
    );
  }

  if (!currentLesson || !currentStep) {
    const missingCourseTitle = activeCourse
      ? getLocalizedCourseTitle(activeCourse, language)
      : t('admin.subject');
    return (
      <React.Suspense fallback={<div className="learning-page min-h-[75dvh]" />}>
        <StableAILessonGeneratingCard
          error={error || t('lesson.missing')}
          topic={(activeCourse ? getLocalizedCourseTitle(activeCourse, language) : '') || (language === 'ru' ? 'Урок' : 'Dars')}
          courseTitle={missingCourseTitle}
          onCancel={() => {
            cancelAILessonGeneration();
            onBackToRoadmap();
          }}
          onRetry={() => loadLesson(lessonId)}
        />
      </React.Suspense>
    );
  }

  // Cross-course isolation: refuse to render a lesson from a different course,
  // while offering a 1-tap course switch + reopen CTA so deep links are never a dead-end.
  if (!activeCourse || isLessonCourseMismatch(currentLesson, activeCourse)) {
    const lessonCourse = courses.find((c) => c.id === currentLesson.courseId);
    const targetCourseTitle = lessonCourse
      ? getLocalizedCourseTitle(lessonCourse, language)
      : currentLesson.courseId;
    const handleSwitchToLessonCourse = async () => {
      if (switchingCourse) return;
      const targetCourseId = currentLesson.courseId;
      const targetLessonId = lessonId;
      setSwitchingCourse(true);
      setSwitchCourseError(null);
      try {
        await selectCourseById(targetCourseId);
        if (activeLessonIdRef.current !== targetLessonId) return;
        if (useCourseStore.getState().activeCourse?.id !== targetCourseId) {
          setSwitchCourseError(t('lesson.switchCourseFailed'));
          return;
        }
        await loadLesson(targetLessonId);
      } catch {
        if (activeLessonIdRef.current === targetLessonId) {
          setSwitchCourseError(t('lesson.switchCourseFailed'));
        }
      } finally {
        if (activeLessonIdRef.current === targetLessonId) {
          setSwitchingCourse(false);
        }
      }
    };

    return (
      <div className="max-w-md mx-auto px-4 py-16 text-center">
        <Card className="p-8 border-[var(--status-amber-border)] bg-[var(--status-amber-bg)] shadow-lg">
          <div className="w-14 h-14 rounded-2xl bg-paper border border-[var(--status-amber-border)] text-[var(--status-amber-fg)] flex items-center justify-center mx-auto mb-4">
            <BookOpen className="w-8 h-8" aria-hidden="true" />
          </div>
          <h1 className="heading text-xl font-bold text-ink mb-2">{t('lesson.wrongCourse')}</h1>
          <p className="text-sm text-graphite mb-6">{t('lesson.wrongCourseDescription')}</p>
          {switchCourseError && (
            <p
              role="alert"
              className="mb-4 rounded-xl border border-[var(--status-rose-border)] bg-[var(--status-rose-bg)] px-3 py-2 text-xs font-semibold text-[var(--status-rose-fg)]"
            >
              {switchCourseError}
            </p>
          )}
          <div className="flex flex-col gap-2.5">
            {lessonCourse && (
              <Button
                variant="primary"
                isLoading={switchingCourse}
                disabled={switchingCourse}
                onClick={() => void handleSwitchToLessonCourse()}
                rightIcon={<ArrowRight className="w-4 h-4" aria-hidden="true" />}
              >
                {t('lesson.switchCourseAndOpen', { course: targetCourseTitle })}
              </Button>
            )}
            <Button variant="outline" disabled={switchingCourse} onClick={onBackToRoadmap}>
              {t('lesson.backRoadmap')}
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  const reviewWorkedExample = () => {
    const example = currentLesson.steps.findIndex((step) => step.type === 'visual_example');
    goToStep(Math.max(0, example));
  };
  const isFoundation = foundationLessons(activeCourse).includes(currentLesson.id);
  const isFormative = isFormativeAILesson(currentLesson);
  const approvedStepMedia = currentStep.media ? readApprovedLessonMedia(currentStep.media) : undefined;
  const approvedQuestionMedia = interactiveQ?.media ? readApprovedLessonMedia(interactiveQ.media) : undefined;
  const isFinalStep = currentStepIndex === currentLesson.steps.length - 1;
  const satisfiedQuestionIds = new Set(satisfiedQuestionIdList);
  const firstUnansweredQuizStepIdx = currentLesson.steps.findIndex((st, idx) => {
    const q = st.interactiveQuestion;
    if (!q || idx === currentStepIndex) return false;
    return !satisfiedQuestionIds.has(q.id);
  });
  const hasEarlierUnansweredQuiz = firstUnansweredQuizStepIdx >= 0;
  const qType = interactiveQ?.questionType ?? 'multiple_choice';
  const isTextQuestion = qType === 'text_input' || qType === 'fill_blank';
  const isFillBlank = qType === 'fill_blank';
  const isWordMatch = qType === 'word_match';
  const isSentenceOrder = qType === 'sentence_order';
  const isSelfAssessed = qType === 'speaking_prompt' || qType === 'writing_prompt';
  const isChoiceQuestion = !isTextQuestion && !isWordMatch && !isSentenceOrder && !isSelfAssessed;

  const localizedLessonTitle = (language === 'ru' && currentLesson.titleRu) ? currentLesson.titleRu : currentLesson.title;
  const localizedLessonSummary = (language === 'ru' && currentLesson.summaryRu) ? currentLesson.summaryRu : currentLesson.summary;
  const localizedCourseTitle = getLocalizedCourseTitle(activeCourse, language);
  const localizedStepTitle = (language === 'ru' && typeof currentStep.titleRu === 'string' && currentStep.titleRu)
    ? currentStep.titleRu
    : (typeof currentStep.title === 'string' ? currentStep.title : '');
  const localizedStepSubtitle = (language === 'ru' && typeof currentStep.subtitleRu === 'string' && currentStep.subtitleRu)
    ? currentStep.subtitleRu
    : (typeof currentStep.subtitle === 'string' ? currentStep.subtitle : undefined);
  const localizedStepContent = (language === 'ru' && typeof currentStep.contentRu === 'string' && currentStep.contentRu)
    ? currentStep.contentRu
    : (typeof currentStep.content === 'string' ? currentStep.content : '');
  const localizedHighlights = (language === 'ru' && currentStep.highlightNotesRu) ? currentStep.highlightNotesRu : currentStep.highlightNotes;
  const localizedQuestionText = interactiveQ
    ? ((language === 'ru' && interactiveQ.textRu) ? interactiveQ.textRu : interactiveQ.text)
    : '';

  // Answer reveal: after submission we always show which option was correct and
  // (on a mistake) which option the learner picked, so feedback is never blind.
  const revealedCorrectOption = lastAnswerResult?.correctOption || '';
  const revealAnswers = hasSubmittedCurrent && Boolean(lastAnswerResult);
  const hideCorrectSpoiler = isTextQuestion || isWordMatch || isSentenceOrder || isSelfAssessed;

  const isMathCourse = (currentLesson.courseId || activeCourse?.id) === 'course_math_01';
  const formulaLabel = isMathCourse ? t('lesson.formula') : t('lesson.ruleAndExample');
  const stepCategoryLabels = {
    concept: { label: t('lesson.stepConcept'), icon: BookOpen },
    formula: { label: formulaLabel, icon: FileText },
    visual_example: { label: t('lesson.stepExample'), icon: Lightbulb },
    audio_simulation: { label: t('lesson.stepListening'), icon: FileText },
    flashcard: { label: t('lesson.flashcard'), icon: Layers },
    interactive_question: { label: t('lesson.stepQuiz'), icon: HelpCircle },
  };

  const celebrateSuccess = () => {
    sounds.playSuccess();
    void import('canvas-confetti')
      .then((mod) =>
        mod.default({
          particleCount: 70,
          spread: 70,
          origin: { y: 0.7 },
          colors: ['#5546E8', '#2563EB', '#10B981', '#F59E0B'],
          disableForReducedMotion: true,
        }),
      )
      .catch(() => {});
  };

  const handleSelectQuizOption = (idx: number) => {
    if (isEvaluatingAnswer || hasSubmittedCurrent) return;
    setPickedOption(idx);
  };

  const handleSelectMatchLeft = (pairId: string) => {
    if (isEvaluatingAnswer || hasSubmittedCurrent) return;
    setLocalInputError(null);
    if (selectedMatchLeft === pairId) {
      setSelectedMatchLeft(null);
      return;
    }
    setSelectedMatchLeft(pairId);
  };

  const handleSelectMatchRight = (rightPairId: string) => {
    if (isEvaluatingAnswer || hasSubmittedCurrent) return;
    setLocalInputError(null);
    if (!selectedMatchLeft) {
      // Allow clicking an already-matched right item to clear it
      const owner = Object.entries(matchedPairs).find(([, r]) => r === rightPairId)?.[0];
      if (owner) {
        const next = { ...matchedPairs };
        delete next[owner];
        setMatchedPairs(next);
      }
      return;
    }
    const next = { ...matchedPairs };
    // Remove previous assignment of this right item to keep 1:1 pairing
    for (const [k, v] of Object.entries(next)) {
      if (v === rightPairId) delete next[k];
    }
    next[selectedMatchLeft] = rightPairId;
    setMatchedPairs(next);
    setSelectedMatchLeft(null);
  };

  const handlePickOrderToken = (shuffledItemIdx: number) => {
    if (isEvaluatingAnswer || hasSubmittedCurrent) return;
    setLocalInputError(null);
    if (orderedTokenIndices.includes(shuffledItemIdx)) return;
    setOrderedTokenIndices((prev) => [...prev, shuffledItemIdx]);
  };

  const handleRemoveOrderToken = (positionInTray: number) => {
    if (isEvaluatingAnswer || hasSubmittedCurrent) return;
    setOrderedTokenIndices((prev) => prev.filter((_, idx) => idx !== positionInTray));
  };

  const handleAnswerSubmit = async () => {
    if (pickedOption === null || isEvaluatingAnswer) return;
    const res = await submitAnswer(pickedOption);
    const activeSession = useLessonStore.getState();
    if (!res || activeSession.currentLesson !== currentLesson || activeSession.currentStepIndex !== currentStepIndex) return;
    setHasSubmittedCurrent(true);
    if (res?.isCorrect) {
      celebrateSuccess();
    } else {
      sounds.playMistake();
    }
  };

  const handleTextSubmit = async (event?: React.FormEvent) => {
    event?.preventDefault();
    if (isEvaluatingAnswer) return;
    if (!textAnswer.trim()) {
      setLocalInputError(
        t(currentLesson.courseId === 'course_eng_01' ? 'lesson.emptyAnswerError' : 'lesson.emptyAnswerErrorGeneric'),
      );
      textInputRef.current?.focus();
      return;
    }
    setLocalInputError(null);
    const res = await submitTextAnswer(textAnswer);
    const activeSession = useLessonStore.getState();
    if (!res || activeSession.currentLesson !== currentLesson || activeSession.currentStepIndex !== currentStepIndex) return;
    setHasSubmittedCurrent(true);
    if (res.isCorrect) {
      celebrateSuccess();
    } else {
      sounds.playMistake();
    }
  };

  const hasStructuredSelection = isWordMatch
    ? Object.keys(matchedPairs).length > 0
    : isSentenceOrder
    ? orderedTokenIndices.length > 0
    : true;

  const handleStructuredSubmit = async () => {
    if (isEvaluatingAnswer || !interactiveQ || !hasStructuredSelection) return;
    setLocalInputError(null);
    const orderedTokens = orderedTokenIndices
      .map((idx) => shuffledOrderTokens[idx]?.token ?? '')
      .filter(Boolean);
    if (isSentenceOrder && orderedTokens.length === 0) return;
    const res = isWordMatch
      ? await submitStructuredAnswer({ matchPairs: matchedPairs })
      : await submitStructuredAnswer({ orderedTokens });
    const activeSession = useLessonStore.getState();
    if (!res || activeSession.currentLesson !== currentLesson || activeSession.currentStepIndex !== currentStepIndex) return;
    setHasSubmittedCurrent(true);
    if (res.isCorrect) {
      celebrateSuccess();
    } else {
      sounds.playMistake();
    }
  };

  const handleSelfAssessedSubmit = async () => {
    if (isEvaluatingAnswer) return;
    if (!textAnswer.trim()) {
      setLocalInputError(t('lesson.emptyProductiveError'));
      productiveInputRef.current?.focus();
      return;
    }
    setLocalInputError(null);
    const res = await submitSelfAssessment(textAnswer, checkedRubricIds);
    const activeSession = useLessonStore.getState();
    if (!res || activeSession.currentLesson !== currentLesson || activeSession.currentStepIndex !== currentStepIndex) return;
    setHasSubmittedCurrent(true);
    if (res.isCorrect) {
      celebrateSuccess();
    }
  };

  const handleRetryExercise = () => {
    clearAnswerResult();
    setPickedOption(null);
    setMatchedPairs({});
    setSelectedMatchLeft(null);
    setOrderedTokenIndices([]);
    setLocalInputError(null);
    setHasSubmittedCurrent(false);
    if (isTextQuestion) {
      setTimeout(() => textInputRef.current?.focus(), 0);
    } else if (isSelfAssessed) {
      setTimeout(() => productiveInputRef.current?.focus(), 0);
    }
  };

  const submitPrimary = () => {
    if (isTextQuestion) void handleTextSubmit();
    else if (isWordMatch || isSentenceOrder) void handleStructuredSubmit();
    else if (isSelfAssessed) void handleSelfAssessedSubmit();
    else void handleAnswerSubmit();
  };

  const isSubmitDisabled = isEvaluatingAnswer
    ? true
    : isChoiceQuestion
    ? pickedOption === null
    : isWordMatch || isSentenceOrder
    ? !hasStructuredSelection
    : false;

  const canAdvanceAfterSubmit =
    (!hideCorrectSpoiler && !(lastAnswerResult && !lastAnswerResult.isCorrect && Boolean(currentLesson.alternateExercise))) ||
    lastAnswerResult?.isCorrect === true;

  const savedScore = profile?.scoresByCourse[currentLesson.courseId]?.[currentLesson.skillId]?.score;
  const matchedSkillObj = activeCourseSkills.find((skill) => skill.id === currentLesson.skillId);
  const completedSkill = currentLesson.requiresMastery || savedScore == null ? undefined : {
    name: matchedSkillObj ? getLocalizedSkillName(matchedSkillObj, language) : localizedLessonTitle,
    score: savedScore,
  };
  const courseLessonIndex = activeCourse.lessons.indexOf(currentLesson.id);
  const previousLessonId = courseLessonIndex > 0 ? activeCourse.lessons[courseLessonIndex - 1] : undefined;
  const nextLessonId = courseLessonIndex >= 0 ? activeCourse.lessons[courseLessonIndex + 1] : undefined;
  const canOpenNextComputerLesson = supportsComputerLessonNavigation && Boolean(
    nextLessonId && profile?.completedLessonIds.includes(currentLesson.id),
  );

  const pedagogyObj =
    currentLesson.pedagogy17 && typeof currentLesson.pedagogy17 === 'object'
      ? (currentLesson.pedagogy17 as Record<string, unknown>)
      : null;
  const pedagogyObjective =
    pedagogyObj?.learningObjective && typeof pedagogyObj.learningObjective === 'object'
      ? (pedagogyObj.learningObjective as { uz?: string; ru?: string })
      : null;
  const pedagogyGrammar =
    pedagogyObj?.grammarNote && typeof pedagogyObj.grammarNote === 'object'
      ? (pedagogyObj.grammarNote as {
          rule?: string;
          simpleExplanationUz?: string;
          simpleExplanationRu?: string;
          structure?: string;
        })
      : null;
  const pedagogyPronunciation =
    pedagogyObj?.pronunciationFocus && typeof pedagogyObj.pronunciationFocus === 'object'
      ? (pedagogyObj.pronunciationFocus as { uz?: string; ru?: string })
      : null;
  const matchingSourceAttributions = (
    mathPilotSources as Array<{
      id: string;
      title: string;
      author: string;
      publication?: string;
      originalUrl: string;
      license: string;
      licenseUz?: string;
      licenseRu?: string;
      licenseUrl?: string;
      attribution?: string;
      attributionRu?: string;
      modificationNoticeUz?: string;
      modificationNoticeRu?: string;
      lessonIds?: string[];
    }>
  ).filter((src) => Array.isArray(src.lessonIds) && src.lessonIds.includes(currentLesson.id));

  return (
    <div className="learning-page max-w-240 space-y-5">
      {currentLesson.isAiGenerated && (
        <p className="rounded-xl border border-brand/20 bg-sand p-3 text-sm leading-relaxed text-brand-dark">{t('lesson.aiNotice')}</p>
      )}
      {/* Honest disclosure when the AI edge function failed and a deterministic demo lesson is shown */}
      {currentLesson.isDeterministicFallback && (
        <div className="p-4 bg-[var(--status-amber-bg)] border border-[var(--status-amber-border)] rounded-2xl flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-[var(--status-amber-fg)] shrink-0 mt-0.5" aria-hidden="true" />
          <div className="text-xs sm:text-sm text-[var(--status-amber-fg)] font-medium leading-relaxed">{t('lesson.demoNotice')}</div>
        </div>
      )}
      {isFormative && (
        <p data-testid="lesson-formative-notice" className="flex items-start gap-2 rounded-xl border border-hairline bg-paper px-3.5 py-2.5 text-xs font-semibold text-slatefine">
          <ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-brand" />
          <span>{t('lesson.formativeNotice')}</span>
        </p>
      )}

      {error && (
        <div aria-hidden="true" className="p-4 bg-[var(--status-amber-bg)] border border-[var(--status-amber-border)] rounded-2xl text-sm font-medium text-[var(--status-amber-fg)]">
          {error}
        </div>
      )}

      <PageHeader title={localizedLessonTitle} eyebrow={localizedCourseTitle}
        description={localizedLessonSummary === localizedStepContent ? undefined : localizedLessonSummary}
        action={<div className="flex flex-wrap gap-2">
          {supportsComputerLessonNavigation && previousLessonId && onStartLesson && <Button variant="outline" size="sm" onClick={() => onStartLesson(previousLessonId)}
            leftIcon={<ArrowLeft aria-hidden="true" className="size-4" />} className="min-h-11">{language === 'ru' ? 'Предыдущий урок' : 'Oldingi dars'}</Button>}
          {canOpenNextComputerLesson && nextLessonId && onStartLesson && <Button variant="primary" size="sm" onClick={() => onStartLesson(nextLessonId)}
            rightIcon={<ArrowRight aria-hidden="true" className="size-4" />} className="min-h-11">{language === 'ru' ? 'Следующий урок' : 'Keyingi dars'}</Button>}
          <Button variant="outline" size="sm" onClick={onBackToRoadmap}
            leftIcon={<ArrowLeft aria-hidden="true" className="size-4" />} className="min-h-11">{t('lesson.backPath')}</Button>
        </div>} />
      {currentLesson.computerContent && currentStepIndex === 0 && (
        <section className="space-y-3 rounded-2xl border border-hairline bg-paper p-4 sm:p-5" aria-labelledby="computer-lesson-objectives">
          <div>
            <p className="text-xs font-semibold text-slatefine">{currentLesson.computerContent.moduleTitle}</p>
            <h2 id="computer-lesson-objectives" className="text-base font-bold text-ink">{language === 'ru' ? 'Цели после урока' : 'Darsdan keyingi maqsadlar'}</h2>
          </div>
          <ul className="space-y-1.5 text-sm text-graphite">{currentLesson.computerContent.objectives.map((objective) => <li key={objective} className="flex gap-2"><CheckCircle2 aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-brand" />{objective}</li>)}</ul>
          <details><summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold text-brand-dark">{language === 'ru' ? 'Ключевые термины' : 'Asosiy atamalar'} ({currentLesson.computerContent.terms.length})</summary>
            <dl className="grid gap-2 sm:grid-cols-2">{currentLesson.computerContent.terms.map((term) => <div key={`${term.term}-${term.en}`} className="rounded-lg bg-canvas p-3"><dt className="font-semibold text-ink">{term.term}</dt><dd className="mt-1 text-sm text-graphite">{term.meaning}</dd><dd className="mt-1 text-xs text-slatefine">EN: {term.en} · RU: {term.ru}</dd></div>)}</dl>
          </details>
          <details><summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold text-brand-dark">{language === 'ru' ? 'Источники урока' : 'Dars manbalari'} ({currentLesson.computerContent.sources.length})</summary>
            <ul className="space-y-1 text-sm">{currentLesson.computerContent.sources.filter(isSafeExternalSourceUrl).map((source) => <li key={source}><a href={source} target="_blank" rel="noopener noreferrer" className="break-all text-brand underline underline-offset-2">{source}</a></li>)}</ul>
          </details>
        </section>
      )}
      <div className="fade-up stagger-1 flex flex-wrap items-center gap-2 rounded-[20px] border border-hairline bg-paper px-4 py-3 shadow-[var(--shadow-editorial)]">
        <span className="mr-auto flex items-center gap-2 text-sm font-bold text-ink">
          <Sparkles aria-hidden="true" className="size-4 text-brand" />{t('lesson.help')}</span>
        <Button size="sm" variant="outline" leftIcon={<Sparkles aria-hidden="true" className="size-4 text-brand" />} onClick={() => setHelp('tutor')} className="min-h-11">{t('lesson.ask')}</Button>
        {activeCourse.subject === 'english' && <Button size="sm" variant="ghost" leftIcon={<BookOpen aria-hidden="true" className="size-4" />} onClick={() => setHelp('dictionary')} className="min-h-11">{t('lesson.dictionary')}</Button>}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-semibold text-slatefine">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-paper border border-hairline px-3 py-1 text-xs font-bold text-ink shadow-2xs">
          <Clock aria-hidden="true" className="size-3.5 text-brand" />{currentLesson.estimatedMinutes}{' '}{t('courses.minutes')}</span>
        <span className="highlight">{t('lesson.step')}{' '}{currentStepIndex + 1} / {currentLesson.steps.length}</span>
      </div>

      {/* Step Category Navigation Tabs */}
      {!isFoundation && <nav aria-label={t('lesson.steps')} className="flex flex-wrap items-center gap-2">
        {currentLesson.steps.map((st, idx) => {
          const isActive = currentStepIndex === idx;
          const isPassed = st.interactiveQuestion
            ? answeredQuestionIds.includes(st.interactiveQuestion.id)
            : st.computerActivity
            ? completedComputerActivityIds.includes(st.id)
            : !isActive && visitedStepIndices.has(idx);
          const catInfo = st.interactiveQuestion ? stepCategoryLabels.interactive_question : (stepCategoryLabels[st.type] ?? stepCategoryLabels.concept);
          const IconComp = catInfo.icon;

          return (
            <button
              key={st.id}
              type="button"
              aria-current={isActive ? 'step' : undefined}
              data-step-passed={isPassed ? 'true' : 'false'}
              disabled={idx > currentStepIndex && !canOpenComputerStep(idx)}
              onClick={() => goToStep(idx)}
              className={`flex min-h-11 items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer border ${
                isActive
                  ? 'commonBtn border-transparent'
                  : isPassed
                  ? 'bg-[var(--status-emerald-bg)] text-[var(--status-emerald-fg)] border-[var(--status-emerald-border)] hover:opacity-90'
                  : 'bg-paper text-slatefine border-hairline hover:bg-sand/50 hover:border-brand/30'
              }`}
            >
              <IconComp className={`w-3.5 h-3.5 ${isActive ? 'text-white' : isPassed ? 'text-[var(--status-emerald-fg)]' : 'text-brand'}`} />
              <span>{catInfo.label}</span>
              {isPassed && (
                <CheckCircle2
                  aria-hidden="true"
                  className={`w-3.5 h-3.5 ml-0.5 ${isActive ? 'text-white' : 'text-[var(--status-emerald-fg)]'}`}
                />
              )}
            </button>
          );
        })}
      </nav>}

      <Progress value={100 * (currentStepIndex + 1) / currentLesson.steps.length} ariaLabel={t('lesson.steps')} size="sm" />

      {/* Step Content Card */}
      <div key={currentStep.id}>
          <div className="edtech-card p-5 sm:p-8 space-y-6">
            {/* Step Header */}
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="highlight">{t('lesson.step')}{' '}{currentStep.stepNumber}
                </span>
                {localizedStepSubtitle && (
                  <span className="font-mono text-xs text-slatefine font-medium inline-flex items-center gap-1.5">
                    <span aria-hidden="true">·</span>
                    <span>{localizedStepSubtitle}</span>
                  </span>
                )}
              </div>
              <h2 className="heading text-2xl sm:text-3xl font-extrabold text-ink tracking-tight">{localizedStepTitle}</h2>
            </div>

            {/* Step Content Description */}
            <div className="text-sm text-slatefine sm:text-base"><LearningText text={localizedStepContent} /></div>

            {approvedStepMedia && (
              <LessonMediaPlayer media={approvedStepMedia} accountId={account?.id} lessonId={currentLesson.id} />
            )}

            {currentStep.computerVisual && (
              <React.Suspense fallback={<p role="status" className="py-4 text-sm text-slatefine">{t('shell.pageLoading')}</p>}>
                <LazyComputerLiteracyVisual visual={currentStep.computerVisual} lessonId={currentLesson.id} />
              </React.Suspense>
            )}
            {currentStep.computerActivity && (
              <React.Suspense fallback={<p role="status" className="py-4 text-sm text-slatefine">{t('shell.pageLoading')}</p>}>
                <LazyComputerLiteracyActivity
                  key={`${currentLesson.id}-${currentStep.id}`}
                  activity={currentStep.computerActivity}
                  lessonId={currentLesson.id}
                  onComplete={() => setCompletedComputerActivityIds((ids) => ids.includes(currentStep.id) ? ids : [...ids, currentStep.id])}
                  onReset={() => setCompletedComputerActivityIds((ids) => ids.filter((id) => id !== currentStep.id))}
                />
              </React.Suspense>
            )}

            {/* Highlights */}
            {localizedHighlights && localizedHighlights.length > 0 && (
              <div className="p-4 bg-canvas border-l-4 border-brand border-y border-r border-hairline rounded-xl space-y-2">
                <span className="font-mono text-[10px] font-bold text-brand-dark uppercase tracking-widest block">{t('lesson.rules')}</span>
                <ul className="space-y-1.5">
                  {localizedHighlights.map((note, i) => (
                    <li key={i} className="text-xs sm:text-sm text-graphite flex items-start gap-2 font-medium">
                      <CheckCircle2 className="w-4 h-4 text-mint shrink-0 mt-0.5" />
                      <LearningText text={note} inline />
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Step Formula Data (if any; code-like snippets strictly use CodeBlock, never KaTeX Formula) */}
            {currentStep.formulaData && typeof currentStep.formulaData === 'object' && (() => {
              const formulaLatex = typeof currentStep.formulaData.latex === 'string' ? currentStep.formulaData.latex : '';
              const formulaVariables = Array.isArray(currentStep.formulaData.variables)
                ? currentStep.formulaData.variables
                : [];
              const renderAsCode =
                currentLesson.courseId === 'course_it' || isCodeLikeContent(formulaLatex);
              const formulaDesc =
                (language === 'ru' && typeof currentStep.formulaData.descriptionRu === 'string' && currentStep.formulaData.descriptionRu)
                  ? currentStep.formulaData.descriptionRu
                  : (typeof currentStep.formulaData.description === 'string' ? currentStep.formulaData.description : '');
              if (renderAsCode) {
                return (
                  <div className="p-5 bg-canvas rounded-2xl border border-hairline space-y-3">
                    <span className="text-xs font-semibold text-brand-dark block">{t('lesson.codeExample')}</span>
                    <CodeBlock code={formulaLatex} />
                    {formulaDesc && (
                      <p className="text-xs text-slatefine">{formulaDesc}</p>
                    )}
                  </div>
                );
              }
              return (
                <div className="p-6 bg-navy text-white rounded-xl border border-slate-700/80 space-y-4 shadow-md">
                  <div className="text-center space-y-1">
                    <span className="font-mono text-[10px] text-slate-300 uppercase tracking-widest font-bold">{formulaLabel}</span>
                    <div className="text-2xl sm:text-3xl font-mono font-bold text-cyan-300 py-1">
                      <Formula source={formulaLatex} display />
                    </div>
                    <p className="text-xs text-slate-300">{formulaDesc}</p>
                  </div>

                  {formulaVariables.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-slate-800">
                      {formulaVariables.map((v, i) => (
                        <div key={i} className="p-3 bg-slate-800/80 rounded-lg border border-slate-700/80">
                          <span className="font-mono font-bold text-amber-300 text-sm">{v?.symbol ?? ''}</span>
                          <p className="text-xs text-slate-300 mt-0.5">
                            {(language === 'ru' && v?.meaningRu) ? v.meaningRu : (v?.meaning ?? '')}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })()}

            {pedagogyObj && (pedagogyGrammar || pedagogyPronunciation || pedagogyObjective) && (
              <details className="rounded-2xl border border-hairline bg-canvas/80 p-4 text-xs sm:text-sm">
                <summary className="cursor-pointer font-bold text-brand-dark select-none">
                  {language === 'ru'
                    ? 'Грамматическая памятка, произношение и цель урока'
                    : 'Grammatika, talaffuz va dars maqsadi'}
                </summary>
                <div className="mt-3 space-y-2.5 text-ink">
                  {pedagogyObjective && (language === 'ru' ? pedagogyObjective.ru : pedagogyObjective.uz) && (
                    <p className="font-medium text-slatefine">
                      {language === 'ru' ? pedagogyObjective.ru : pedagogyObjective.uz}
                    </p>
                  )}
                  {(pedagogyGrammar?.rule ||
                    pedagogyGrammar?.structure ||
                    (language === 'ru'
                      ? pedagogyGrammar?.simpleExplanationRu
                      : pedagogyGrammar?.simpleExplanationUz)) && (
                    <div className="rounded-xl border border-brand/20 bg-paper p-3 space-y-1">
                      {pedagogyGrammar?.rule && (
                        <p className="font-mono text-xs font-bold text-brand-dark">{pedagogyGrammar.rule}</p>
                      )}
                      {pedagogyGrammar?.structure && (
                        <p className="font-mono text-[11px] font-semibold text-ink">{pedagogyGrammar.structure}</p>
                      )}
                      {(language === 'ru'
                        ? pedagogyGrammar?.simpleExplanationRu
                        : pedagogyGrammar?.simpleExplanationUz) && (
                        <p className="text-xs text-slatefine">
                          {language === 'ru'
                            ? pedagogyGrammar?.simpleExplanationRu
                            : pedagogyGrammar?.simpleExplanationUz}
                        </p>
                      )}
                    </div>
                  )}
                  {pedagogyPronunciation && (language === 'ru' ? pedagogyPronunciation.ru : pedagogyPronunciation.uz) && (
                    <p className="text-xs text-slatefine">
                      {language === 'ru' ? pedagogyPronunciation.ru : pedagogyPronunciation.uz}
                    </p>
                  )}
                </div>
              </details>
            )}

            {/* Step Visual Graph (if any) */}
            {currentStep.visualModelData?.type === 'function_graph' && (
              <MathFunctionGraph
                functionExpr={currentStep.visualModelData.functionExpr}
                points={currentStep.visualModelData.points}
                k={currentStep.visualModelData.k}
                b={currentStep.visualModelData.b}
              />
            )}

            {/* Step Audio Simulator (if any; never on active interactive assessments) */}
            {!approvedStepMedia && !interactiveQ && currentStep.visualModelData?.type === 'audio_wave' && (
              <React.Suspense fallback={null}>
                <LazyAudioSimWave
                  transcript={currentStep.visualModelData.audioTranscript || ''}
                  speakerName={currentStep.visualModelData.speakerName || t('lesson.audio')}
                />
              </React.Suspense>
            )}

            {/* Step Flashcard Deck (if any) */}
            {currentStep.type === 'flashcard' && currentStep.flashcards && currentStep.flashcards.length > 0 && (
              <FlashcardDeck
                cards={currentStep.flashcards}
                srsMap={profile?.flashcardSrsByCourse?.[currentLesson.courseId]}
                onRateCard={(cardId, rating, intervalsDays) => {
                  void useLearnerStore
                    .getState()
                    .recordFlashcardSrs(currentLesson.courseId, cardId, rating, intervalsDays);
                }}
              />
            )}

            {/* Step Interactive Question (All 9 Modes) */}
            {interactiveQ && (
              <div className="pt-4 border-t border-hairline space-y-5">
                <div data-question-mode={qType} className="space-y-5">
                  {approvedQuestionMedia && (
                  <LessonMediaPlayer
                    media={approvedQuestionMedia}
                    accountId={account?.id}
                    lessonId={currentLesson.id}
                  />
                )}

                <div className="p-4 bg-canvas border border-hairline rounded-xl space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-mono font-bold text-brand-dark uppercase tracking-wider">
                      <Sparkles className="w-4 h-4 text-brand" />
                      <span>{t(currentStep.masteryCheckpoint ? 'lesson.masteryCheck' : 'lesson.finalQuestion')}</span>
                    </div>
                    {isSelfAssessed && (
                      <Badge variant="indigo" size="sm">{t('lesson.selfAssessedBadge')}</Badge>
                    )}
                  </div>
                  <div role="heading" aria-level={3} className="font-display text-base sm:text-lg font-bold text-ink">
                    <LearningText text={localizedQuestionText} />
                  </div>
                  {(() => {
                    const snippet =
                      language === 'ru' && interactiveQ.contextSnippetRu
                        ? interactiveQ.contextSnippetRu
                        : interactiveQ.contextSnippet;
                    return snippet && snippet.trim().length > 0 ? (
                      <div
                        data-context-snippet
                        className="rounded-xl border border-hairline bg-paper p-3.5 text-xs sm:text-sm leading-relaxed text-ink whitespace-pre-line"
                      >
                        {snippet}
                      </div>
                    ) : null;
                  })()}
                  {interactiveQ.formulaLatex && (
                    <div className="p-2 bg-paper rounded-lg border border-hairline font-mono font-bold text-brand-dark text-sm inline-block">
                      <Formula source={interactiveQ.formulaLatex} />
                    </div>
                  )}
                </div>

                {/* Mode 1 & 2: text_input & fill_blank */}
                {isTextQuestion && (
                  <form onSubmit={handleTextSubmit} className="space-y-3">
                    {isFillBlank && interactiveQ.blankTemplate && (
                      <div className="rounded-xl border border-brand/25 bg-sand px-4 py-3 text-sm font-semibold text-ink">
                        {interactiveQ.blankTemplate}
                      </div>
                    )}
                    <label htmlFor={textInputId} className="block text-sm font-semibold text-ink">
                      {isFillBlank
                        ? t('lesson.fillBlankLabel')
                        : t(currentLesson.courseId === 'course_eng_01' ? 'lesson.typeAnswer' : 'lesson.typeAnswerGeneric')}
                    </label>
                    <input
                      ref={textInputRef}
                      id={textInputId}
                      type="text"
                      value={textAnswer}
                      onChange={(e) => {
                        setTextAnswer(e.target.value);
                        setLocalInputError(null);
                        if (hasSubmittedCurrent && !lastAnswerResult?.isCorrect) {
                          setHasSubmittedCurrent(false);
                        }
                      }}
                      placeholder={t(
                        currentLesson.courseId === 'course_eng_01'
                          ? 'lesson.answerPlaceholder'
                          : 'lesson.answerPlaceholderGeneric',
                      )}
                      disabled={isEvaluatingAnswer || (hasSubmittedCurrent && lastAnswerResult?.isCorrect === true)}
                      autoComplete="off"
                      className="form-input min-h-11 px-4 py-3"
                    />
                    {localInputError && (
                      <p
                        role="alert"
                        className="rounded-xl border border-coral/30 bg-coral/10 px-3 py-2 text-xs font-semibold text-ink"
                      >
                        {localInputError}
                      </p>
                    )}
                  </form>
                )}

                {/* Mode 3: word_match */}
                {isWordMatch && interactiveQ.matchPairs && (
                  <div className="space-y-3">
                    <p className="text-xs font-medium text-slatefine">{t('lesson.wordMatchSelectPrompt')}</p>
                    <div
                      role="group"
                      aria-label={t('lesson.wordMatchGroup')}
                      className="grid grid-cols-1 sm:grid-cols-2 gap-3"
                    >
                      <div data-match-side="left" className="space-y-2">
                        <span className="block font-mono text-[11px] font-bold uppercase tracking-wider text-slatefine">
                          {t('lesson.wordMatchLeft')}
                        </span>
                        {interactiveQ.matchPairs.map((pair) => {
                          const isSelectedLeft = selectedMatchLeft === pair.id;
                          const assignedRightId = matchedPairs[pair.id];
                          const assignedPair = interactiveQ.matchPairs?.find((p) => p.id === assignedRightId);
                          return (
                            <button
                              key={pair.id}
                              type="button"
                              data-match-item
                              data-pair-id={pair.id}
                              aria-pressed={isSelectedLeft}
                              disabled={isEvaluatingAnswer || hasSubmittedCurrent}
                              onClick={() => handleSelectMatchLeft(pair.id)}
                              className={`flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left text-sm font-bold transition-colors ${
                                isSelectedLeft
                                  ? 'border-brand bg-brand/15 text-brand-dark ring-2 ring-brand/30'
                                  : assignedPair
                                  ? 'border-mint/40 bg-mint/10 text-ink'
                                  : 'border-hairline bg-paper text-ink hover:bg-sand'
                              }`}
                            >
                              <span>{pair.left}</span>
                              {assignedPair && (
                                <span className="rounded-full bg-sand px-2 py-0.5 text-xs font-semibold text-brand-dark">
                                  {(language === 'ru' && assignedPair.rightRu) ? assignedPair.rightRu : assignedPair.right}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>

                      <div data-match-side="right" className="space-y-2">
                        <span className="block font-mono text-[11px] font-bold uppercase tracking-wider text-slatefine">
                          {t('lesson.wordMatchRight')}
                        </span>
                        {shuffledRightPairs.map((pair) => {
                          const isUsed = Object.values(matchedPairs).includes(pair.id);
                          return (
                            <button
                              key={pair.id}
                              type="button"
                              data-match-item
                              data-pair-id={pair.id}
                              aria-pressed={isUsed}
                              disabled={isEvaluatingAnswer || hasSubmittedCurrent}
                              onClick={() => handleSelectMatchRight(pair.id)}
                              className={`flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left text-sm font-semibold transition-colors ${
                                isUsed
                                  ? 'border-brand/40 bg-sand text-brand-dark'
                                  : 'border-hairline bg-paper text-ink hover:bg-sand'
                              }`}
                            >
                              <span>{(language === 'ru' && pair.rightRu) ? pair.rightRu : pair.right}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}

                {/* Mode 4: sentence_order */}
                {isSentenceOrder && interactiveQ.orderedTokens && (
                  <div className="space-y-3">
                    <div className="space-y-1.5">
                      <span className="block font-mono text-[11px] font-bold uppercase tracking-wider text-slatefine">
                        {t('lesson.sentenceOrderTray')}
                      </span>
                      <div className="flex min-h-14 flex-wrap items-center gap-2 rounded-2xl border border-hairline bg-canvas p-3">
                        {orderedTokenIndices.length === 0 ? (
                          <span className="text-xs text-slatefine">{t('lesson.sentenceOrderBank')}…</span>
                        ) : (
                          orderedTokenIndices.map((shuffledIdx, trayPos) => (
                            <button
                              key={`${shuffledIdx}-${trayPos}`}
                              type="button"
                              disabled={isEvaluatingAnswer || hasSubmittedCurrent}
                              onClick={() => handleRemoveOrderToken(trayPos)}
                              className="min-h-11 cursor-pointer rounded-xl border border-brand/40 bg-brand/15 px-3 py-1.5 text-sm font-bold text-brand-dark hover:bg-brand/25"
                            >
                              {shuffledOrderTokens[shuffledIdx]?.token}
                            </button>
                          ))
                        )}
                      </div>
                    </div>

                    <div
                      role="group"
                      aria-label={t('lesson.sentenceOrderGroup')}
                      className="flex flex-wrap gap-2 rounded-2xl border border-hairline bg-paper p-3"
                    >
                      {shuffledOrderTokens.map((item, shuffledIdx) => {
                        const isPicked = orderedTokenIndices.includes(shuffledIdx);
                        return (
                          <button
                            key={`${item.index}-${item.token}`}
                            type="button"
                            data-word-token={item.token}
                            disabled={isEvaluatingAnswer || hasSubmittedCurrent || isPicked}
                            onClick={() => handlePickOrderToken(shuffledIdx)}
                            className={`min-h-11 cursor-pointer rounded-xl border px-3.5 py-2 text-sm font-bold transition-colors ${
                              isPicked
                                ? 'border-hairline bg-sand text-slatefine opacity-45'
                                : 'border-hairline bg-canvas text-ink hover:border-brand hover:bg-sand'
                            }`}
                          >
                            {item.token}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Mode 5 & 6: speaking_prompt & writing_prompt (self_assessed) */}
                {isSelfAssessed && (
                  <div className="space-y-3">
                    <label htmlFor={productiveInputId} className="block text-sm font-semibold text-ink">
                      {t('lesson.selfAssessedInputLabel')}
                    </label>
                    <textarea
                      ref={productiveInputRef}
                      id={productiveInputId}
                      rows={4}
                      value={textAnswer}
                      onChange={(e) => {
                        setTextAnswer(e.target.value);
                        setLocalInputError(null);
                      }}
                      placeholder={t(
                        currentLesson.courseId === 'course_eng_01'
                          ? 'lesson.selfAssessedPlaceholder'
                          : 'lesson.selfAssessedPlaceholderGeneric',
                      )}
                      disabled={isEvaluatingAnswer || (hasSubmittedCurrent && lastAnswerResult?.isCorrect === true)}
                      className="form-input w-full px-4 py-3"
                    />
                    {localInputError && (
                      <p
                        role="alert"
                        className="rounded-xl border border-coral/30 bg-coral/10 px-3 py-2 text-xs font-semibold text-ink"
                      >
                        {localInputError}
                      </p>
                    )}
                  </div>
                )}

                {/* Mode 7, 8, 9: multiple_choice, error_correction, conversation_completion */}
                {isChoiceQuestion && (
                  <div className="space-y-3">
                    {qType === 'error_correction' && interactiveQ.sentenceWithError && (
                      <div className="rounded-xl border border-coral/35 bg-coral/10 px-4 py-3 space-y-1">
                        <span className="font-mono text-[10px] font-bold uppercase tracking-wider text-coral block">
                          {t('lesson.errorSentenceLabel')}
                        </span>
                        <p className="font-mono text-sm font-bold text-ink">{interactiveQ.sentenceWithError}</p>
                      </div>
                    )}

                    {(() => {
                      const dialogueLines = getLocalizedDialogueContext(interactiveQ, language);
                      return qType === 'conversation_completion' && dialogueLines.length > 0 ? (
                        <div className="rounded-xl border border-brand/25 bg-sand px-4 py-3 space-y-1.5">
                          <span className="inline-flex items-center gap-1.5 font-mono text-[10px] font-bold uppercase tracking-wider text-brand-dark">
                            <MessageSquare className="size-3.5" aria-hidden="true" />
                            {t('lesson.dialogueContextLabel')}
                          </span>
                          <div className="space-y-1">
                            {dialogueLines.map((line, i) => (
                              <p key={i} className="text-xs sm:text-sm font-medium text-ink">
                                {line}
                              </p>
                            ))}
                          </div>
                        </div>
                      ) : null;
                    })()}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {(() => {
                        const localizedOptions = getLocalizedQuestionOptions(interactiveQ, language);
                        return interactiveQ.options.map((opt, idx) => {
                        const displayOpt = localizedOptions[idx] ?? opt;
                        const isSelected = pickedOption === idx;
                        const letter = String.fromCharCode(65 + idx);
                        const isCorrectOption = revealAnswers && revealedCorrectOption !== '' && opt === revealedCorrectOption;
                        const isWrongPick = revealAnswers && isSelected && lastAnswerResult?.isCorrect === false;

                        const optionTone = isCorrectOption
                          ? 'border-mint/50 bg-mint/10 ring-2 ring-mint/30'
                          : isWrongPick
                          ? 'border-coral/50 bg-coral/10 ring-2 ring-coral/25'
                          : isSelected
                          ? 'border-brand ring-2 ring-brand/40 bg-sand shadow-sm'
                          : 'border-hairline bg-paper hover:border-brand/40 hover:bg-canvas';

                        return (
                          <button
                            key={idx}
                            type="button"
                            data-option-index={idx}
                            onClick={() => handleSelectQuizOption(idx)}
                            disabled={isEvaluatingAnswer || hasSubmittedCurrent}
                            aria-pressed={isSelected}
                            className={`w-full min-h-11 text-left p-4 rounded-xl border transition-all flex items-center justify-between cursor-pointer ${optionTone}`}
                          >
                            <div className="flex items-center gap-3">
                              <span
                                className={`w-7 h-7 rounded-lg flex items-center justify-center font-mono font-bold text-xs shrink-0 ${
                                  isCorrectOption
                                    ? 'bg-[#047857] text-white'
                                    : isWrongPick
                                    ? 'bg-[#BE123C] text-white'
                                    : isSelected
                                    ? 'bg-[var(--cta-primary)] text-white shadow-xs'
                                    : 'bg-sand text-ink border border-hairline'
                                }`}
                              >
                                {letter}
                              </span>
                              {displayOpt !== letter && <span className="font-mono font-bold text-ink text-sm">{displayOpt}</span>}
                            </div>
                            {isCorrectOption ? (
                              <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-[var(--status-emerald-bg)] text-[var(--status-emerald-fg)] border border-[var(--status-emerald-border)] shrink-0 uppercase tracking-wider flex items-center gap-1">
                                <CheckCircle2 className="w-3 h-3" />{t('lesson.correctAnswer')}</span>
                            ) : isWrongPick ? (
                              <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-[var(--status-rose-bg)] text-[var(--status-rose-fg)] border border-[var(--status-rose-border)] shrink-0 uppercase tracking-wider flex items-center gap-1">
                                <XCircle className="w-3 h-3" />{t('lesson.youSelected')}</span>
                            ) : isSelected ? (
                              <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded bg-sand text-brand-dark border border-brand/30 shrink-0 uppercase tracking-wider">{t('lesson.selected')}</span>
                            ) : null}
                          </button>
                        );
                      });
                      })()}
                    </div>
                  </div>
                )}
                </div>

                {!hasSubmittedCurrent &&
                  ((isWordMatch && Object.keys(matchedPairs).length > 0) ||
                    (isSentenceOrder && orderedTokenIndices.length > 0)) && (
                    <div>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          if (isWordMatch) {
                            setMatchedPairs({});
                            setSelectedMatchLeft(null);
                          }
                          if (isSentenceOrder) {
                            setOrderedTokenIndices([]);
                          }
                        }}
                        className="min-h-11"
                      >
                        {t('lesson.clearSelection')}
                      </Button>
                    </div>
                  )}

                {/* Self-Assessed Model + Rubric + Honest Non-Certification Notice */}
                {isSelfAssessed && hasSubmittedCurrent && lastAnswerResult?.isCorrect && (
                  <div
                    role="status"
                    aria-live="polite"
                    className="space-y-4 rounded-3xl border-2 border-mint/40 bg-paper p-5 text-ink"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Badge variant="emerald" size="sm">{t('lesson.selfAssessedBadge')}</Badge>
                      <span className="rounded-full bg-mint/20 px-2.5 py-0.5 text-xs font-bold text-ink">
                        +{lastAnswerResult.xpAwarded ?? 2} XP
                      </span>
                    </div>

                    {interactiveQ.sampleResponse && (
                      <div className="space-y-1.5 rounded-2xl border border-hairline bg-canvas p-4">
                        <h4 className="font-mono text-xs font-bold uppercase tracking-wider text-brand-dark">
                          {t('lesson.modelResponse')}
                        </h4>
                        <p className="text-sm font-semibold text-ink">{interactiveQ.sampleResponse}</p>
                      </div>
                    )}

                    {interactiveQ.rubricCriteria && interactiveQ.rubricCriteria.length > 0 && (
                      <div className="space-y-2 rounded-2xl border border-hairline bg-canvas p-4">
                        <h4 className="font-mono text-xs font-bold uppercase tracking-wider text-brand-dark">
                          {t('lesson.rubricTitle')}
                        </h4>
                        <ul className="space-y-2">
                          {interactiveQ.rubricCriteria.map((criterion) => {
                            const checked = checkedRubricIds.includes(criterion.id);
                            const label = language === 'ru' ? criterion.labelRu : criterion.labelUz;
                            return (
                              <li key={criterion.id}>
                                <label className="flex min-h-11 cursor-pointer items-center gap-2.5 rounded-xl border border-hairline bg-paper px-3 py-2 text-xs sm:text-sm font-medium text-ink">
                                  <input
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() =>
                                      setCheckedRubricIds((prev) =>
                                        prev.includes(criterion.id)
                                          ? prev.filter((id) => id !== criterion.id)
                                          : [...prev, criterion.id]
                                      )
                                    }
                                    className="size-4 accent-brand"
                                  />
                                  <span>{label}</span>
                                </label>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    )}

                    <p className="flex items-start gap-2 rounded-xl border border-hairline bg-sand px-3 py-2 text-xs text-slatefine">
                      <ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-brand" />
                      <span>{t('lesson.selfAssessedDisclaimer')}</span>
                    </p>
                  </div>
                )}

                {/* Real-time Inline AI Explanation Card for deterministic exercises */}
                {!isSelfAssessed && lastAnswerResult && (
                  <div
                    role="status"
                    aria-live="polite"
                    className={`fade-up p-5 rounded-3xl border-2 space-y-3 ${
                      lastAnswerResult.isCorrect
                        ? 'bg-paper border-mint/40 text-ink'
                        : 'bg-paper border-coral/40 text-ink shadow-sm'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <Sparkles className={`w-4 h-4 ${lastAnswerResult.isCorrect ? 'text-mint' : 'text-coral'}`} />
                        <span className={`text-xs font-black uppercase tracking-wider ${lastAnswerResult.isCorrect ? 'text-mint' : 'text-coral'}`}>
                          {lastAnswerResult.isCorrect ? t('lesson.correct') : t('lesson.review')}
                        </span>
                      </div>
                      <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
                        lastAnswerResult.isCorrect ? 'bg-mint/20 text-ink' : 'bg-coral/20 text-ink'
                      }`}>
                        {lastAnswerResult.isCorrect
                          ? (isFormative ? t('lesson.formativeXpBadge') : `+${lastAnswerResult.xpAwarded ?? 2} XP`)
                          : t('lesson.reinforceRecommended')}
                      </span>
                    </div>

                    {(() => {
                      const localizedOpts = getLocalizedQuestionOptions(interactiveQ, language);
                      const toDisplayOpt = (val?: string) => {
                        if (!val) return '';
                        const idx = interactiveQ.options.indexOf(val);
                        return idx >= 0 && localizedOpts[idx] ? localizedOpts[idx] : val;
                      };
                      const displaySelected = toDisplayOpt(lastAnswerResult.selectedOption);
                      const displayCorrect = toDisplayOpt(lastAnswerResult.correctOption);
                      return lastAnswerResult.isCorrect ? (
                      <div className="space-y-2 text-xs sm:text-sm">
                        <p className="font-bold text-mint">{t('lesson.correctSelected')}</p>
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-mint/15 border border-mint/30 font-mono text-[11px] font-bold text-ink">
                          <CheckCircle2 className="w-3.5 h-3.5 text-mint" />{t('lesson.answer')}{' '}{displaySelected || displayCorrect}
                        </div>
                        <div className="text-graphite">
                          <LearningText text={lastAnswerResult.explanation || t('lesson.understood')} />
                        </div>
                        <p className="rounded-xl border border-mint/30 bg-mint/10 px-3 py-2 text-xs font-bold text-ink">
                          {t(isFormative ? 'lesson.formativeNotice' : 'adaptive.lessonImpactCorrect')}
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-3 text-xs sm:text-sm">
                        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-coral/10 border border-coral/30 font-mono text-[11px] font-bold text-ink">
                            <XCircle className="w-3.5 h-3.5 text-coral" />{t('lesson.selectedAnswer')}{' '}{displaySelected || '—'}
                          </span>
                          {!hideCorrectSpoiler && Boolean(displayCorrect) && (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-mint/15 border border-mint/30 font-mono text-[11px] font-bold text-ink">
                              <CheckCircle2 className="w-3.5 h-3.5 text-mint" />{t('lesson.rightAnswer')}{' '}{displayCorrect}
                            </span>
                          )}
                        </div>

                        <div className="font-medium text-graphite">
                          <LearningText
                            text={
                              lastAnswerResult.explanation ||
                              (displayCorrect
                                ? (language === 'ru'
                                    ? `Почему неверно? Правильный ответ — "${displayCorrect}". Проверьте решение шаг за шагом.`
                                    : `Nima uçun xato? Töğri javob — "${displayCorrect}". Yeçimni qadam-baqadam tekşirib köring.`)
                                : t('lesson.incorrect'))
                            }
                          />
                        </div>

                        {currentLesson.alternateExercise &&
                          !currentLesson.steps.some((step) => step.interactiveQuestion?.id === currentLesson.alternateExercise?.id) && (
                          <div className="space-y-2 rounded-xl border border-amber/30 bg-amber/10 px-3 py-2.5">
                            <p className="text-xs font-semibold text-ink">{t('lesson.checkpointRemedialNotice')}</p>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                if (switchToAlternateExercise()) {
                                  setPickedOption(null);
                                  setTextAnswer('');
                                  setMatchedPairs({});
                                  setSelectedMatchLeft(null);
                                  setOrderedTokenIndices([]);
                                  setHasSubmittedCurrent(false);
                                }
                              }}
                              className="min-h-11"
                            >
                              {t('lesson.tryAlternateVariant')}
                            </Button>
                          </div>
                        )}

                        {consecutiveMistakes >= 2 && (
                          <div
                            role="status"
                            aria-live="polite"
                            className="space-y-2 rounded-2xl border border-[var(--status-amber-border)] bg-[var(--status-amber-bg)] px-4 py-3 text-xs sm:text-sm"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 font-extrabold text-[var(--status-amber-fg)]">
                                <AlertTriangle className="size-4 shrink-0" aria-hidden="true" />
                                {t('lesson.repeatedMistakeTitle', { count: consecutiveMistakes })}
                              </span>
                              <Badge variant="amber" size="sm">{t('lesson.remedialBadge')}</Badge>
                            </div>
                            <p className="font-medium text-graphite">
                              {t('lesson.repeatedMistakeDescription')}
                            </p>
                            <Button
                              size="sm"
                              variant="coral"
                              onClick={(currentLesson.requiresMastery || isFormative) ? reviewWorkedExample : openReinforcement}
                              rightIcon={<ArrowRight className="size-4" aria-hidden="true" />}
                              className="min-h-11 font-bold"
                            >
                              {t((currentLesson.requiresMastery || isFormative) ? 'lesson.reviewExample' : 'lesson.remedialAction')}
                            </Button>
                          </div>
                        )}

                        <p className="rounded-xl border border-coral/25 bg-coral/10 px-3 py-2 text-xs font-bold text-ink">
                          {t('adaptive.lessonImpactWrong')}
                        </p>

                        <div className="flex flex-col sm:flex-row gap-2 mt-1">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={openAIPanel}
                            leftIcon={<Sparkles className="w-4 h-4 text-brand" />}
                            className="min-h-11 font-bold"
                          >{t('lesson.aiAnalysis')}</Button>
                          {consecutiveMistakes < 2 && (
                            <Button
                              variant="coral"
                              size="sm"
                              onClick={(currentLesson.requiresMastery || isFormative) ? reviewWorkedExample : openReinforcement}
                              rightIcon={<ArrowRight className="w-4 h-4" />}
                              className="min-h-11 font-bold"
                            >{t((currentLesson.requiresMastery || isFormative) ? 'lesson.reviewExample' : 'tutor.reinforce')}</Button>
                          )}
                        </div>
                      </div>
                    );
                    })()}
                  </div>
                )}

                {/* Inline Error Near Action Bar */}
                {error && (
                  <div
                    role="alert"
                    data-testid="lesson-inline-error"
                    className="p-3.5 bg-[var(--status-amber-bg)] border border-[var(--status-amber-border)] rounded-2xl text-xs sm:text-sm font-medium text-[var(--status-amber-fg)]"
                  >
                    {error}
                  </div>
                )}

                {/* Quiz Submission Button */}
                <div className="pt-2 flex justify-end">
                  {!hasSubmittedCurrent ? (
                    <Button
                      variant="gradient"
                      size="lg"
                      disabled={isSubmitDisabled}
                      isLoading={isEvaluatingAnswer}
                      onClick={submitPrimary}
                      rightIcon={<ArrowRight className="w-5 h-5" />}
                      className="min-h-11 w-full sm:w-auto font-black px-8 py-3.5 tracking-wider shadow-lg shadow-indigo-600/30"
                    >{t('lesson.check')}</Button>
                  ) : (
                    <div className="flex flex-wrap items-center gap-3 w-full sm:w-auto">
                      {!lastAnswerResult?.isCorrect && (
                        <Button
                          variant="outline"
                          size="md"
                          onClick={handleRetryExercise}
                          leftIcon={<RotateCcw className="w-4 h-4" />}
                          className="min-h-11 flex-1 sm:flex-none"
                        >{t('courses.retry')}</Button>
                      )}
                      {canAdvanceAfterSubmit && (
                        <Button
                          variant="gradient"
                          size="md"
                          onClick={() => {
                            if (isFinalStep && hasEarlierUnansweredQuiz) {
                              goToStep(firstUnansweredQuizStepIdx);
                            } else {
                              void nextStep();
                            }
                          }}
                          isLoading={isCompletingLesson}
                          rightIcon={<ArrowRight className="w-4 h-4" />}
                          className="min-h-11 flex-1 sm:flex-none font-black"
                        >
                          {isFinalStep && hasEarlierUnansweredQuiz
                            ? t('lesson.goToUnanswered')
                            : isFinalStep
                            ? t('lesson.complete')
                            : t('lesson.nextQuestion')}
                        </Button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Navigation Buttons for Standard Content Steps */}
            {!interactiveQ && (
              <div className="pt-6 border-t border-hairline space-y-3">
                {error && (
                  <div
                    role="alert"
                    data-testid="lesson-inline-error"
                    className="p-3.5 bg-[var(--status-amber-bg)] border border-[var(--status-amber-border)] rounded-2xl text-xs sm:text-sm font-medium text-[var(--status-amber-fg)]"
                  >
                    {error}
                  </div>
                )}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Button
                    variant="ghost"
                    size="md"
                    onClick={prevStep}
                    disabled={currentStepIndex === 0}
                    leftIcon={<ArrowLeft className="w-4 h-4" />}
                    className="min-h-11"
                  >{t('lesson.previous')}</Button>

                  <Button
                    variant="primary"
                    size="md"
                    onClick={() => {
                      if (isFinalStep && hasEarlierUnansweredQuiz) {
                        goToStep(firstUnansweredQuizStepIdx);
                      } else {
                        void nextStep();
                      }
                    }}
                    disabled={isCompletingLesson || isEvaluatingAnswer || isCompleted || Boolean(currentStep.computerActivity && !computerActivityComplete)}
                    isLoading={isCompletingLesson}
                    aria-busy={isCompletingLesson}
                    rightIcon={<ArrowRight className="w-5 h-5" />}
                    className="min-h-11"
                  >
                    {isCompletingLesson
                      ? t('lesson.saving')
                      : isFinalStep && hasEarlierUnansweredQuiz
                      ? t('lesson.goToUnanswered')
                      : isFinalStep
                      ? (error ? t('courses.retry') : t('lesson.complete'))
                      : t('lesson.nextStep')}
                  </Button>
                </div>
              </div>
            )}

            {matchingSourceAttributions.length > 0 && (
              <aside
                aria-label={language === 'ru' ? 'Источник и лицензия материала' : 'Material manbasi va litsenziyasi'}
                data-testid="lesson-source-attribution"
                className="pt-4 border-t border-hairline text-xs text-slatefine space-y-2"
              >
                <div className="font-semibold text-ink">
                  {language === 'ru' ? 'Источник материала и лицензия' : 'Material manbasi va litsenziyasi'}
                </div>
                {matchingSourceAttributions.map((src) => {
                  const licenseLabel =
                    language === 'ru'
                      ? (src.licenseRu ?? src.license)
                      : (src.licenseUz ?? src.license);
                  const attributionText = language === 'ru' ? (src.attributionRu ?? src.attribution) : src.attribution;
                  const modificationText =
                    language === 'ru' ? src.modificationNoticeRu : src.modificationNoticeUz;
                  return (
                    <div key={src.id} className="space-y-1">
                      <p className="text-graphite">
                        <span className="font-medium text-ink">{src.title}</span> — {src.author}
                        {src.publication ? ` (${src.publication})` : ''}.
                      </p>
                      {attributionText && <p>{attributionText}</p>}
                      {modificationText && <p>{modificationText}</p>}
                      <div className="flex flex-wrap items-center gap-3 pt-0.5">
                        <a
                          href={src.originalUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="underline text-brand hover:opacity-80 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand rounded"
                        >
                          {language === 'ru' ? 'Оригинальный источник' : 'Asl manba'}
                        </a>
                        {src.licenseUrl ? (
                          <a
                            href={src.licenseUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="underline text-brand hover:opacity-80 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand rounded"
                          >
                            {licenseLabel}
                          </a>
                        ) : (
                          <span>{licenseLabel}</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </aside>
            )}
          </div>
      </div>

      {help && (
        <Modal
          isOpen
          onClose={() => {
            resetLazyTutorConversationIfFailed();
            setHelp(null);
          }}
          title={help === 'tutor' ? t('lesson.lessonChat') : t('lesson.englishDictionary')}
        >
          {help === 'tutor' ? (
            <TutorModalErrorBoundary
              errorTitle={t('shell.openFailed')}
              errorDescription={t('shell.reloadDescription')}
              retryLabel={t('courses.retry')}
              closeLabel={t('courses.close')}
              onRetry={() => {
                resetLazyTutorConversationIfFailed();
                setTutorRetryNonce((prev) => prev + 1);
              }}
              onClose={() => {
                resetLazyTutorConversationIfFailed();
                setHelp(null);
              }}
            >
              <React.Suspense key={tutorRetryNonce} fallback={<p role="status" className="py-4 text-sm text-slatefine">{t('shell.pageLoading')}</p>}>
                <LazyTutorConversation compact
                  conversation={[account?.id, currentLesson.courseId, currentLesson.id].join('/')}
                  courseId={currentLesson.courseId} courseTitle={getLocalizedCourseTitle(activeCourse, language)} skillId={currentLesson.skillId}
                  lessonId={currentLesson.id}
                  topic={localizedLessonTitle} score={savedScore}
                  questionId={interactiveQ?.id || undefined}
                  questionPrompt={interactiveQ ? localizedQuestionText : undefined}
                  questionSkillId={interactiveQ?.skillId}
                  recentMistakes={recentMistakeHints}
                  isDemoMode={isDemoMode} />
              </React.Suspense>
            </TutorModalErrorBoundary>
          ) : (
            <React.Suspense fallback={<p role="status" className="py-4 text-sm text-slatefine">{t('shell.pageLoading')}</p>}>
              <LazyDictionaryLookup />
            </React.Suspense>
          )}
        </Modal>
      )}

      {/* Yölçi AI Feedback Panel */}
      {showAIPanel && lastAnswerResult && interactiveQ && (
        <React.Suspense fallback={null}>
          <LazyYolchiAIPanel
            question={interactiveQ}
            answer={lastAnswerResult}
            lessonId={currentLesson.id}
            learnerScore={savedScore}
            recentMistakes={recentMistakeHints}
            onProceedToReinforcement={(currentLesson.requiresMastery || isFormative) ? reviewWorkedExample : openReinforcement}
            onClose={closeAIPanel}
          />
        </React.Suspense>
      )}

      {/* Reinforcement Exercise Modal */}
      {!isFormative && showReinforcementModal && (
        <React.Suspense fallback={null}><ReinforcementModal
          isOpen={showReinforcementModal}
          question={currentLesson.reinforcementExercise}
          courseId={currentLesson.courseId}
          skillId={currentLesson.reinforcementExercise.skillId || currentLesson.skillId}
          lessonId={currentLesson.id}
          onSuccess={() => {
            const targetCourseId = currentLesson.courseId;
            closeReinforcement();
            void Promise.resolve(useLearnerStore.getState().loadProfile({ preferCached: true }))
              .catch(() => undefined)
              .then(() => {
                if (useCourseStore.getState().activeCourse?.id === targetCourseId) {
                  return useRoadmapStore.getState().loadRoadmap(targetCourseId);
                }
                return undefined;
              })
              .catch(() => undefined);
            onFinish();
          }}
          onClose={closeReinforcement}
        /></React.Suspense>
      )}

      {isCompleted && (
        <React.Suspense fallback={null}>
          <LazyLessonCompletionModal
            isOpen={isCompleted}
            correctCount={correctAnswerCount}
            totalCount={currentLesson.steps.filter((step) => Boolean(step.interactiveQuestion)).length}
            lessonTitle={localizedLessonTitle}
            skill={isFormative ? undefined : completedSkill}
            mastery={isFormative ? false : currentLesson.requiresMastery}
            formativeOnly={isFormative}
            onNextLesson={canOpenNextComputerLesson && nextLessonId && onStartLesson ? () => {
              useLessonStore.getState().resetLessonState();
              onStartLesson(nextLessonId);
            } : undefined}
            onProceedToNext={() => {
              useLessonStore.getState().resetLessonState();
              onFinish();
            }}
          />
        </React.Suspense>
      )}
    </div>
  );
};
