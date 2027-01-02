import { useTranslation } from '@/core/locales/useTranslation';
import {
  getLocalizedCourseTitle,
  getLocalizedModuleTitle,
  getLocalizedSkillName,
} from '@/core/locales/courseLocalization';
import { toContentLanguage } from '@/core/preferences/preferences';
import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import confetti from 'canvas-confetti';
import {
  BookOpen,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  XCircle,
  Sparkles,
  Clock,
  Globe,
  Lightbulb,
  FileText,
  HelpCircle,
  Layers,
  RotateCcw,
  AlertTriangle,
  MessageSquare,
  ShieldCheck,
} from 'lucide-react';
import { useLessonStore } from '@/app/store/useLessonStore';
import { useCourseStore } from '@/app/store/useCourseStore';
import { foundationLessons } from '@/domain/personalization/learningStart';
import { useLearnerStore } from '@/app/store/useLearnerStore';
import { useRoadmapStore } from '@/app/store/useRoadmapStore';
import { useAuth } from '@/core/context/useAuth';
import { isAdminLessonUnlockRole } from '@/domain/entities/LearnerProfile';
import { isLessonCourseMismatch } from '@/app/router/lessonResolution';
import type { WordMatchPair } from '@/domain/entities/Question';
import { Badge } from '@/presentation/components/Badge';
import { Button } from '@/presentation/components/Button';
import { Card } from '@/presentation/components/Card';
import { MathFunctionGraph } from './MathFunctionGraph';
import { AudioSimWave } from './AudioSimWave';
import { AILessonGeneratingCard } from './AILessonGeneratingCard';
import { LessonCompletionModal } from './LessonCompletionModal';
import { LessonMediaPlayer } from './LessonMediaPlayer';
import { FlashcardDeck } from './FlashcardDeck';
import { YolchiAIPanel } from '../ai-tutor/YolchiAIPanel';
import { ReinforcementModal } from '../reinforcement/ReinforcementModal';
import { sounds } from '@/core/utils/soundEffects';
import { LearningText } from '@/presentation/components/LearningText';
import { Formula } from '@/presentation/components/FormulaView';
import { PageHeader } from '@/presentation/components/PageHeader';
import { Modal } from '@/presentation/components/Modal';
import { TutorConversation } from '@/features/ai-tutor/YolchiAIChatView';
import { clearLessonPosition, readLessonPosition, saveLessonPosition } from './readingPosition';
import { DictionaryLookup } from '@/features/dictionary/DictionaryLookup';
import { ComputerLiteracyActivity } from './ComputerLiteracyActivity';
import { ComputerLiteracyVisual } from './ComputerLiteracyVisual';
import { PhysicsVirtualLab } from './PhysicsVirtualLab';
import { PhysicsVisualDiagram } from './PhysicsVisualDiagram';
import {
  TurkishCarouselDeck,
  TurkishDomainBadge,
  TurkishEditorialBadge,
  TurkishGrammarVisualizer,
  TurkishLevelExitSummary,
  TurkishSpeakingStudio,
  TurkishTysReadinessCard,
  TurkishVocabBankPanel,
} from './TurkishExperienceWidgets';
import { isTurkishTysMock } from '@/domain/entities/Lesson';
import {
  TYS_INTERNAL_TASK_POINTS,
  computeTysResult,
  countWords,
  scoreObjectiveSection,
  scoreSelfAssessedTask,
} from '@/domain/assessment/tysScoring';
import {
  PHYSICS_DOMAIN_LABELS,
  PHYSICS_TIER_LABELS,
  estimatePhysicsCertificateGrade,
} from '@/data/datasources/physicsCatalog';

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

function formatLearnerStepTitle(rawTitle: string): string {
  const cleaned = rawTitle
    .replace(/^\s*(?:\d+\.\s*)?(?:SEE|LISTEN|UNDERSTAND|SPEAK|READ|WRITE|PRACTICE|REMEMBER|MASTER)\s*[·•:\-–—]\s*/i, '')
    .trim();
  return cleaned || rawTitle;
}

interface InteractiveLessonViewProps {
  lessonId: string;
  onFinish: () => void;
  onBackToRoadmap: () => void;
  onStartLesson?: (lessonId: string) => void;
  onSignIn?: () => void;
}

export const InteractiveLessonView: React.FC<InteractiveLessonViewProps> = ({
  lessonId,
  onFinish,
  onBackToRoadmap,
  onStartLesson,
  onSignIn,
}) => {
  const { language: uiLanguage, t } = useTranslation();
  const language = toContentLanguage(uiLanguage);
  const { activeCourse, activeCourseSkills, courses, selectCourseById } = useCourseStore();
  const { profile } = useLearnerStore();
  const { profile: account, isDemoMode } = useAuth();
  const {
    currentLesson,
    lessonSessionId,
    currentStepIndex,
    isLoading,
    error,
    isEvaluatingAnswer,
    isCompletingLesson,
    lastAnswerResult,
    showAIPanel,
    showReinforcementModal,
    isCompleted,
    showCompletionModal,
    answeredQuestionIds,
    selfAssessmentByQuestionId,
    completedPracticeStepIds,
    correctAnswerCount,
    consecutiveMistakes,
    variantBaseByQuestionId,
    needsVariantQuestionIds,
    variantStatus,
    variantError,
    loadLesson,
    clearSession,
    markPracticeStepCompleted,
    resetPracticeStep,
    nextStep,
    prevStep,
    goToStep,
    submitAnswer,
    submitTextAnswer,
    submitStructuredAnswer,
    submitSelfAssessment,
    updateSelfAssessmentRubric,
    retryWithNewVariant,
    clearAnswerResult,
    openAIPanel,
    openReinforcement,
    closeReinforcement,
    closeAIPanel,
    openCompletionModal,
  } = useLessonStore();

  const [pickedOption, setPickedOption] = useState<number | null>(null);
  const [textAnswer, setTextAnswer] = useState<string>('');
  const [matchedPairs, setMatchedPairs] = useState<Record<string, string>>({});
  const [selectedMatchLeft, setSelectedMatchLeft] = useState<string | null>(null);
  const [orderedTokenIndices, setOrderedTokenIndices] = useState<number[]>([]);
  const [checkedRubricIds, setCheckedRubricIds] = useState<string[]>([]);
  const [localInputError, setLocalInputError] = useState<string | null>(null);
  const [hasSubmittedCurrent, setHasSubmittedCurrent] = useState<boolean>(false);
  const [help, setHelp] = useState<'tutor' | 'dictionary' | null>(null);
  const [switchingCourse, setSwitchingCourse] = useState(false);
  const [stepOutcomes, setStepOutcomes] = useState<Record<string, 'correct' | 'wrong' | 'viewed'>>({});
  const [lessonCombo, setLessonCombo] = useState(0);
  const [showHint, setShowHint] = useState(false);
  const restoredSessionKey = useRef<string | null>(null);
  const textInputRef = useRef<HTMLInputElement | null>(null);
  const productiveInputRef = useRef<HTMLTextAreaElement | null>(null);
  const keyboardNavRef = useRef<((event: KeyboardEvent) => void) | null>(null);
  const textInputId = useId();
  const productiveInputId = useId();

  useEffect(() => {
    loadLesson(lessonId);
    setPickedOption(null);
    setTextAnswer('');
    setMatchedPairs({});
    setSelectedMatchLeft(null);
    setOrderedTokenIndices([]);
    setCheckedRubricIds([]);
    setLocalInputError(null);
    setHasSubmittedCurrent(false);
    setStepOutcomes({});
    setLessonCombo(0);
    setShowHint(false);
    // Leaving the lesson invalidates pending completion/profile work as well
    // as answer evaluation, even when no other lesson is opened next.
    return () => clearSession();
  }, [lessonId, loadLesson, clearSession]);

  const activeQuestionId = currentLesson?.steps[currentStepIndex]?.interactiveQuestion?.id ?? '';

  useEffect(() => {
    // Each step owns its answer controls; a previous step must not disable or
    // carry its selection into the next question.
    setPickedOption(null);
    setTextAnswer('');
    setMatchedPairs({});
    setSelectedMatchLeft(null);
    setOrderedTokenIndices([]);
    setCheckedRubricIds([]);
    setLocalInputError(null);
    setHasSubmittedCurrent(false);
    setShowHint(false);
  }, [currentStepIndex, activeQuestionId]);

  useEffect(() => {
    const step = currentLesson?.steps[currentStepIndex];
    if (!step || step.interactiveQuestion) return;
    setStepOutcomes((prev) => (prev[step.id] ? prev : { ...prev, [step.id]: 'viewed' }));
  }, [currentLesson, currentStepIndex]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onKeyDown = (event: KeyboardEvent) => {
      keyboardNavRef.current?.(event);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const hasAdminLessonUnlock = isAdminLessonUnlockRole(
    account?.role ?? profile?.role,
    account?.accountStatus ?? profile?.accountStatus,
  );

  useEffect(() => {
    if (!account || !currentLesson || currentLesson.id !== lessonId || currentLesson.courseId !== activeCourse?.id) return;
    const sessionKey = `${account.id}:${currentLesson.id}:${lessonSessionId}`;
    if (restoredSessionKey.current !== sessionKey) {
      restoredSessionKey.current = sessionKey;
      const needsReview = currentLesson.requiresMastery && useRoadmapStore.getState().roadmap?.nodes.some(
        (node) => node.targetLessonId === currentLesson.id && node.status === 'reinforcement'
      );
      const position = needsReview
        ? Math.max(0, currentLesson.steps.findIndex((step) => step.type === 'visual_example'))
        : readLessonPosition(account.id, currentLesson, hasAdminLessonUnlock);
      if (position !== currentStepIndex) {
        goToStep(position);
        return;
      }
    }
    if (isCompleted) clearLessonPosition(account.id, currentLesson);
    else saveLessonPosition(account.id, currentLesson, currentStepIndex, hasAdminLessonUnlock);
  }, [account, currentLesson, lessonSessionId, lessonId, activeCourse?.id, currentStepIndex, isCompleted, goToStep, hasAdminLessonUnlock]);

  const currentStep = currentLesson?.steps[currentStepIndex];
  const supportsComputerLessonNavigation =
    activeCourse?.id === 'course_computer_literacy_01' || activeCourse?.id === 'course_physics_01';
  const computerActivityComplete = Boolean(currentStep && completedPracticeStepIds.includes(currentStep.id));
  const physicsLabComplete = Boolean(currentStep && completedPracticeStepIds.includes(currentStep.id));
  const canOpenComputerStep = (index: number) =>
    hasAdminLessonUnlock ||
    !currentLesson?.steps.some((step, stepIndex) =>
      stepIndex < index &&
      ((step.computerActivity && !completedPracticeStepIds.includes(step.id)) ||
        (step.physicsLab && !completedPracticeStepIds.includes(step.id))));
  const interactiveQ = currentStep?.interactiveQuestion;

  const shuffledRightPairs = useMemo<WordMatchPair[]>(() => {
    if (!interactiveQ?.matchPairs) return [];
    return deterministicPermute(interactiveQ.matchPairs, interactiveQ.id);
  }, [interactiveQ?.id, interactiveQ?.matchPairs]);

  const shuffledOrderTokens = useMemo<Array<{ index: number; token: string }>>(() => {
    if (!interactiveQ?.orderedTokens) return [];
    const indexed = interactiveQ.orderedTokens.map((token, index) => ({ index, token }));
    return deterministicPermute(indexed, interactiveQ.id);
  }, [interactiveQ?.id, interactiveQ?.orderedTokens]);

  const recentMistakeHints = useMemo(() => {
    const courseId = currentLesson?.courseId;
    const stepTitle = currentStep
      ? (currentStep.id === 'eng_list_step_2'
          ? currentStep.title
          : (language === 'ru' && currentStep.titleRu) ? currentStep.titleRu : currentStep.title)
      : '';
    return [
      ...(lastAnswerResult && !lastAnswerResult.isCorrect && interactiveQ
        ? [`${interactiveQ.topic ?? stepTitle} (${lastAnswerResult.selectedOption})`]
        : []),
      ...Object.values((courseId ? profile?.scoresByCourse[courseId] : undefined) ?? {})
        .filter((item) => item.score < 70 || item.isWeakestFocus)
        .map((item) => `${item.skillId}: ${item.score}%`),
    ].slice(0, 3);
  }, [currentLesson?.courseId, currentStep, interactiveQ, language, lastAnswerResult, profile?.scoresByCourse]);

  const localizedCourseTitle = activeCourse ? getLocalizedCourseTitle(activeCourse, t) : '';

  if (isLoading || switchingCourse) {
    keyboardNavRef.current = null;
    return (
      <AILessonGeneratingCard
        topic={currentLesson?.title || localizedCourseTitle || t('lesson.analysis')}
        courseTitle={localizedCourseTitle || t('admin.subject')}
        onCancel={onBackToRoadmap}
        onRetry={() => loadLesson(lessonId)}
      />
    );
  }

  if (!currentLesson || !currentStep) {
    keyboardNavRef.current = null;
    return (
      <AILessonGeneratingCard
        error={error || t('lesson.missing')}
        topic={localizedCourseTitle || t('lesson.defaultTitle')}
        courseTitle={localizedCourseTitle || t('admin.subject')}
        onCancel={onBackToRoadmap}
        onRetry={() => loadLesson(lessonId)}
      />
    );
  }

  // Cross-course isolation: refuse to render a lesson from a different course,
  // while offering a 1-click switch to the lesson's subject.
  if (!activeCourse || isLessonCourseMismatch(currentLesson, activeCourse)) {
    keyboardNavRef.current = null;
    const targetCourse = courses.find((c) => c.id === currentLesson.courseId);
    const targetCourseTitle = targetCourse ? getLocalizedCourseTitle(targetCourse, t) : null;
    const handleSwitchToLessonCourse = async () => {
      if (!targetCourse || switchingCourse) return;
      setSwitchingCourse(true);
      try {
        await selectCourseById(targetCourse.id);
        if (useCourseStore.getState().activeCourse?.id === targetCourse.id) {
          await loadLesson(lessonId);
        }
      } finally {
        setSwitchingCourse(false);
      }
    };
    return (
      <div className="max-w-md mx-auto px-4 py-16 text-center">
        <Card className="p-8 border-amber-200 dark:border-amber-800/50 bg-amber-50/50 dark:bg-amber-950/35 shadow-lg">
          <div className="w-14 h-14 rounded-2xl bg-amber-100 dark:bg-amber-900/40 text-amber-700 dark:text-amber-300 flex items-center justify-center mx-auto mb-4">
            <BookOpen className="w-8 h-8" />
          </div>
          <h2 className="text-xl font-bold text-ink mb-2">{t('lesson.wrongCourse')}</h2>
          <p className="text-sm text-slatefine mb-6">{t('lesson.wrongCourseDescription')}</p>
          <div className="flex flex-col gap-2.5">
            {targetCourse && targetCourseTitle && (
              <Button
                variant="primary"
                isLoading={switchingCourse}
                onClick={() => void handleSwitchToLessonCourse()}
                rightIcon={<ArrowRight aria-hidden="true" className="size-4" />}
              >
                {t('lesson.switchCourseAndOpen', { course: targetCourseTitle })}
              </Button>
            )}
            <Button variant={targetCourse ? 'outline' : 'primary'} onClick={onBackToRoadmap}>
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
  const isFinalStep = currentStepIndex === currentLesson.steps.length - 1;
  const qType = interactiveQ?.questionType ?? 'multiple_choice';
  const isTextQuestion = qType === 'text_input' || qType === 'fill_blank';
  const isFillBlank = qType === 'fill_blank';
  const isWordMatch = qType === 'word_match';
  const isSentenceOrder = qType === 'sentence_order';
  const isSelfAssessed = qType === 'speaking_prompt' || qType === 'writing_prompt';
  const isChoiceQuestion = !isTextQuestion && !isWordMatch && !isSentenceOrder && !isSelfAssessed;
  const activeBaseQuestionId = interactiveQ
    ? (variantBaseByQuestionId[interactiveQ.id] ?? interactiveQ.id)
    : '';
  const stepNeedsVariant = Boolean(
    interactiveQ && !isSelfAssessed && needsVariantQuestionIds.includes(activeBaseQuestionId),
  );
  const showNeedsVariantGate = stepNeedsVariant && !lastAnswerResult;
  const isOldQuestionLocked =
    Boolean(lastAnswerResult && !lastAnswerResult.isCorrect && !isSelfAssessed) || stepNeedsVariant;

  const localizedLessonTitle = (language === 'ru' && currentLesson.titleRu) ? currentLesson.titleRu : currentLesson.title;
  const localizedLessonSummary = (language === 'ru' && currentLesson.summaryRu) ? currentLesson.summaryRu : currentLesson.summary;
  // Preserve T3-03 exact step-2 heading match on lesson_eng_listening_01
  const rawStepTitle = currentStep.id === 'eng_list_step_2'
    ? currentStep.title
    : (language === 'ru' && currentStep.titleRu) ? currentStep.titleRu : currentStep.title;
  const localizedStepTitle = currentStep.id === 'eng_list_step_2'
    ? rawStepTitle
    : formatLearnerStepTitle(rawStepTitle);
  const localizedStepSubtitle = (language === 'ru' && currentStep.subtitleRu) ? currentStep.subtitleRu : currentStep.subtitle;
  const localizedStepContent = (language === 'ru' && currentStep.contentRu) ? currentStep.contentRu : currentStep.content;
  const localizedHighlights = (language === 'ru' && currentStep.highlightNotesRu) ? currentStep.highlightNotesRu : currentStep.highlightNotes;
  const localizedQuestionText = interactiveQ
    ? ((language === 'ru' && interactiveQ.textRu) ? interactiveQ.textRu : interactiveQ.text)
    : '';
  const localizedOptions = interactiveQ
    ? (language === 'ru' && Array.isArray((interactiveQ as { optionsRu?: string[] }).optionsRu) &&
        (interactiveQ as { optionsRu?: string[] }).optionsRu!.length === interactiveQ.options.length
        ? (interactiveQ as { optionsRu?: string[] }).optionsRu!
        : interactiveQ.options)
    : [];
  const lessonTranslationSource = currentLesson.translationSource ?? currentLesson.metadata?.translationSource;
  const showRuAiTranslationBadge = uiLanguage === 'ru' && lessonTranslationSource === 'ai';
  const stepLacksRuContent = Boolean(
    (currentStep.content?.trim() && !currentStep.contentRu?.trim()) ||
    (interactiveQ && !interactiveQ.textRu?.trim()),
  );
  const showUzbekBodyNotice =
    uiLanguage === 'en' || (uiLanguage === 'ru' && stepLacksRuContent);

  // Answer reveal: after submission we always show which option was correct and
  // (on a mistake) which option the learner picked, so feedback is never blind.
  const revealedCorrectOption = lastAnswerResult?.correctOption || '';
  const revealAnswers = hasSubmittedCurrent && Boolean(lastAnswerResult);
  const hideCorrectSpoiler = isTextQuestion || isWordMatch || isSentenceOrder || isSelfAssessed;

  const stepCategoryLabels = {
    concept: { label: t('lesson.stepConcept'), icon: BookOpen },
    formula: { label: t('lesson.formula'), icon: FileText },
    visual_example: { label: t('lesson.stepExample'), icon: Lightbulb },
    audio_simulation: { label: t('lesson.stepListening'), icon: FileText },
    flashcard: { label: t('lesson.flashcard'), icon: Layers },
    interactive_question: { label: t('lesson.stepQuiz'), icon: HelpCircle },
  };

  const celebrateSuccess = () => {
    sounds.playSuccess();
    confetti({
      particleCount: 70,
      spread: 70,
      origin: { y: 0.7 },
      colors: ['#5546E8', '#2563EB', '#10B981', '#F59E0B'], disableForReducedMotion: true,
    });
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

  const handleSelectMatchRight = (rightValue: string) => {
    if (isEvaluatingAnswer || hasSubmittedCurrent) return;
    setLocalInputError(null);
    if (!selectedMatchLeft) {
      // Allow clicking an already-matched right item to clear it
      const owner = Object.entries(matchedPairs).find(([, r]) => r === rightValue)?.[0];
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
      if (v === rightValue) delete next[k];
    }
    next[selectedMatchLeft] = rightValue;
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

  const recordStepAnswerOutcome = (stepId: string, isCorrect: boolean) => {
    setStepOutcomes((prev) => ({
      ...prev,
      [stepId]: isCorrect ? (prev[stepId] === 'wrong' ? 'wrong' : 'correct') : 'wrong',
    }));
    setLessonCombo((prev) => (isCorrect ? prev + 1 : 0));
  };

  const handleAnswerSubmit = async () => {
    if (pickedOption === null || isEvaluatingAnswer) return;
    const res = await submitAnswer(pickedOption);
    const activeSession = useLessonStore.getState();
    if (!res || activeSession.currentLesson !== currentLesson || activeSession.currentStepIndex !== currentStepIndex) return;
    setHasSubmittedCurrent(true);
    recordStepAnswerOutcome(currentStep.id, Boolean(res.isCorrect));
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
      setLocalInputError(t('lesson.emptyAnswerError'));
      textInputRef.current?.focus();
      return;
    }
    setLocalInputError(null);
    const res = await submitTextAnswer(textAnswer);
    const activeSession = useLessonStore.getState();
    if (!res || activeSession.currentLesson !== currentLesson || activeSession.currentStepIndex !== currentStepIndex) return;
    setHasSubmittedCurrent(true);
    recordStepAnswerOutcome(currentStep.id, Boolean(res.isCorrect));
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
    recordStepAnswerOutcome(currentStep.id, Boolean(res.isCorrect));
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
    if (interactiveQ?.minWords && interactiveQ.minWords > 0) {
      const words = countWords(textAnswer);
      if (words < interactiveQ.minWords) {
        setLocalInputError(t('lesson.minWordsError', { min: interactiveQ.minWords, count: words }));
        productiveInputRef.current?.focus();
        return;
      }
    }
    setLocalInputError(null);
    const res = await submitSelfAssessment(textAnswer, checkedRubricIds);
    const activeSession = useLessonStore.getState();
    if (!res || activeSession.currentLesson !== currentLesson || activeSession.currentStepIndex !== currentStepIndex) return;
    setHasSubmittedCurrent(true);
    recordStepAnswerOutcome(currentStep.id, Boolean(res.isCorrect));
    if (res.isCorrect) {
      celebrateSuccess();
    }
  };

  const handleRetryExercise = async () => {
    if (isSelfAssessed) {
      clearAnswerResult();
      setLocalInputError(null);
      setHasSubmittedCurrent(false);
      setTimeout(() => productiveInputRef.current?.focus(), 0);
      return;
    }
    const res = await retryWithNewVariant();
    if (res?.status === 'issued') {
      setPickedOption(null);
      setTextAnswer('');
      setMatchedPairs({});
      setSelectedMatchLeft(null);
      setOrderedTokenIndices([]);
      setLocalInputError(null);
      setHasSubmittedCurrent(false);
      if (isTextQuestion) {
        setTimeout(() => textInputRef.current?.focus(), 0);
      }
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

  const canShowPreAnswerHint = Boolean(
    interactiveQ && !showNeedsVariantGate && !hasSubmittedCurrent && !isOldQuestionLocked,
  );
  const optionalQHint = interactiveQ as (typeof interactiveQ & { hint?: string; hintRu?: string }) | undefined;
  const optionalStepHint = currentStep as (typeof currentStep & { hint?: string; hintRu?: string }) | undefined;
  const resolvedStepHint =
    (language === 'ru' && optionalQHint?.hintRu?.trim()) ||
    optionalQHint?.hint?.trim() ||
    (language === 'ru' && optionalStepHint?.hintRu?.trim()) ||
    optionalStepHint?.hint?.trim() ||
    t('elevation.hintFallback');

  const isReadingNextDisabled =
    isCompletingLesson ||
    isEvaluatingAnswer ||
    (isCompleted && showCompletionModal) ||
    (!hasAdminLessonUnlock && Boolean(currentStep.computerActivity && !computerActivityComplete)) ||
    (!hasAdminLessonUnlock && Boolean(currentStep.physicsLab && !physicsLabComplete));

  keyboardNavRef.current = (event: KeyboardEvent) => {
    if (event.metaKey || event.ctrlKey || event.altKey || event.isComposing) return;
    if (help !== null || showCompletionModal || showAIPanel || showReinforcementModal) return;
    const active = document.activeElement as HTMLElement | null;
    if (
      active &&
      (active.tagName === 'INPUT' ||
        active.tagName === 'TEXTAREA' ||
        active.tagName === 'SELECT' ||
        active.isContentEditable)
    ) {
      return;
    }

    const lowerKey = event.key.toLowerCase();
    if (
      interactiveQ &&
      isChoiceQuestion &&
      !showNeedsVariantGate &&
      !hasSubmittedCurrent &&
      !isEvaluatingAnswer &&
      !isOldQuestionLocked
    ) {
      const optionKeyMap: Record<string, number> = {
        '1': 0,
        '2': 1,
        '3': 2,
        '4': 3,
        a: 0,
        b: 1,
        c: 2,
        d: 3,
      };
      if (lowerKey in optionKeyMap) {
        const optionIdx = optionKeyMap[lowerKey];
        if (optionIdx < interactiveQ.options.length) {
          event.preventDefault();
          handleSelectQuizOption(optionIdx);
          return;
        }
      }
    }

    if (lowerKey === 'h' && canShowPreAnswerHint) {
      event.preventDefault();
      setShowHint((prev) => !prev);
      return;
    }

    if (event.key === 'ArrowLeft' && active?.getAttribute('role') !== 'slider') {
      if (currentStepIndex > 0 && !isEvaluatingAnswer && !isCompletingLesson) {
        event.preventDefault();
        prevStep();
      }
      return;
    }

    if (event.key === 'ArrowRight' && active?.getAttribute('role') !== 'slider') {
      if (
        (!isFoundation || hasAdminLessonUnlock) &&
        currentStepIndex < currentLesson.steps.length - 1 &&
        canOpenComputerStep(currentStepIndex + 1) &&
        !isEvaluatingAnswer &&
        !isCompletingLesson
      ) {
        event.preventDefault();
        goToStep(currentStepIndex + 1);
      }
      return;
    }

    if (event.key === 'Enter') {
      if (active && (active.tagName === 'BUTTON' || active.tagName === 'A' || active.tagName === 'SUMMARY')) {
        return;
      }
      if (interactiveQ && !showNeedsVariantGate) {
        if (isCompleted && !showCompletionModal) {
          event.preventDefault();
          openCompletionModal();
        } else if (!hasSubmittedCurrent) {
          if (!isSubmitDisabled && !isOldQuestionLocked) {
            event.preventDefault();
            submitPrimary();
          }
        } else if (canAdvanceAfterSubmit && (lastAnswerResult?.isCorrect || !isFinalStep)) {
          event.preventDefault();
          if (isCompleted && !showCompletionModal) openCompletionModal();
          else void nextStep();
        }
      } else if (!interactiveQ && !isReadingNextDisabled) {
        event.preventDefault();
        if (isCompleted && !showCompletionModal && isFinalStep) openCompletionModal();
        else void nextStep();
      }
    }
  };

  const totalQuestionCount = currentLesson.steps.filter((step) => Boolean(step.interactiveQuestion)).length;

  const savedScore = profile?.scoresByCourse[currentLesson.courseId]?.[currentLesson.skillId]?.score;
  const matchedSkill = activeCourseSkills.find((skill) => skill.id === currentLesson.skillId);
  const completedSkill = currentLesson.requiresMastery || savedScore == null ? undefined : {
    name: matchedSkill ? getLocalizedSkillName(matchedSkill, uiLanguage) : localizedLessonTitle,
    score: savedScore,
  };
  const courseLessonIndex = activeCourse.lessons.indexOf(currentLesson.id);
  const previousLessonId = courseLessonIndex > 0 ? activeCourse.lessons[courseLessonIndex - 1] : undefined;
  const nextLessonId = courseLessonIndex >= 0 ? activeCourse.lessons[courseLessonIndex + 1] : undefined;
  const canOpenNextComputerLesson = supportsComputerLessonNavigation && Boolean(
    nextLessonId && (hasAdminLessonUnlock || profile?.completedLessonIds.includes(currentLesson.id)),
  );

  return (
    <div className="learning-page max-w-240! space-y-3 sm:space-y-4">
      <div aria-hidden="true" className="lesson-scroll-progress" />
      {currentLesson.isAiGenerated && (
        <p className="rounded-xl border border-brand/20 bg-sand p-3 text-sm leading-relaxed text-brand-dark">{t('lesson.aiNotice')}</p>
      )}
      {/* Honest disclosure when the AI edge function failed and a deterministic demo lesson is shown */}
      {currentLesson.isDeterministicFallback && (
        <div className="p-4 bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/50 rounded-2xl flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-300 shrink-0 mt-0.5" />
          <div className="text-xs sm:text-sm text-amber-900 dark:text-amber-200 font-medium leading-relaxed">{t('lesson.demoNotice')}</div>
        </div>
      )}

      {error && (
        <div role="alert" className="p-4 bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/50 rounded-2xl text-sm text-amber-900 dark:text-amber-200">
          {error}
        </div>
      )}

      <PageHeader title={localizedLessonTitle} eyebrow={localizedCourseTitle}
        description={localizedLessonSummary === localizedStepContent ? undefined : localizedLessonSummary}
        action={<div className="flex flex-wrap items-center gap-2">
          {showRuAiTranslationBadge && (
            <span
              data-testid="ai-translation-badge"
              className="inline-flex items-center gap-1.5 rounded-full border border-indigo-500/30 bg-indigo-500/10 px-3 py-1 text-xs font-bold text-indigo-700 dark:text-indigo-300"
            >
              <Sparkles aria-hidden="true" className="size-3.5" />
              {t('lesson.aiTranslationBadge')}
            </span>
          )}
          {supportsComputerLessonNavigation && previousLessonId && onStartLesson && <Button variant="outline" size="sm" onClick={() => onStartLesson(previousLessonId)}
            leftIcon={<ArrowLeft aria-hidden="true" className="size-4" />} className="min-h-11">{t('lesson.prevLesson')}</Button>}
          {canOpenNextComputerLesson && nextLessonId && onStartLesson && <Button variant="primary" size="sm" onClick={() => onStartLesson(nextLessonId)}
            rightIcon={<ArrowRight aria-hidden="true" className="size-4" />} className="min-h-11">{t('lesson.nextLesson')}</Button>}
          <Button variant="outline" size="sm" onClick={onBackToRoadmap}
            leftIcon={<ArrowLeft aria-hidden="true" className="size-4" />} className="min-h-11">{t('lesson.backPath')}</Button>
        </div>} />
      {showUzbekBodyNotice && (
        <p
          data-testid="lesson-body-language-notice"
          className="flex items-center gap-2 rounded-xl border border-hairline bg-sand/70 px-3.5 py-2 text-xs font-medium text-slatefine"
        >
          <Globe aria-hidden="true" className="size-3.5 shrink-0 text-brand-dark" />
          <span>{t('lesson.bodyLanguageNotice')}</span>
        </p>
      )}
      {currentLesson.courseId === 'course_turkish_01' && (
        <div className="flex flex-wrap items-center gap-2">
          {currentLesson.cefrLevel && (
            <Badge variant="indigo" size="sm">CEFR {currentLesson.cefrLevel}</Badge>
          )}
          {currentLesson.skillDomain && (
            <TurkishDomainBadge domain={currentLesson.skillDomain} language={uiLanguage} />
          )}
          <TurkishEditorialBadge
            editorial={currentLesson.turkishContent?.editorial}
            language={uiLanguage}
          />
        </div>
      )}
      {currentLesson.physicsContent && currentStepIndex === 0 && currentLesson.physicsContent.objectives.length > 0 && (
        <section className="space-y-3 rounded-2xl border border-hairline bg-paper p-4 sm:p-5" aria-labelledby="physics-lesson-objectives">
          <div className="space-y-1">
            <span className="highlight">
              {t('lesson.physicsFlowEyebrow')} ·{' '}
              {getLocalizedModuleTitle(
                currentLesson.moduleId,
                currentLesson.physicsContent.moduleTitle,
                undefined,
                uiLanguage,
              )}
            </span>
            <h2 id="physics-lesson-objectives" className="heading text-base font-extrabold text-ink">{t('lesson.physicsObjectivesTitle')}</h2>
          </div>
          <ul className="space-y-1.5 text-sm text-graphite">
            {currentLesson.physicsContent.objectives.map((objective) => (
              <li key={objective} className="flex gap-2">
                <CheckCircle2 aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-brand" />
                <span>{objective}</span>
              </li>
            ))}
          </ul>
          {currentLesson.physicsContent.terms.length > 0 && (
            <details>
              <summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold text-brand-dark">
                {t('lesson.physicsTermsSummary', { count: currentLesson.physicsContent.terms.length })}
              </summary>
              <dl className="grid gap-2 sm:grid-cols-2">
                {currentLesson.physicsContent.terms.map((term) => (
                  <div key={`${term.term}-${term.en}`} className="rounded-xl border border-hairline bg-canvas p-3">
                    <dt className="flex flex-wrap items-center gap-1.5 font-bold text-ink">
                      <span>{term.term}</span>
                      {term.symbol && <span className="rounded bg-brand/10 px-1.5 py-0.5 font-mono text-xs text-brand-dark">{term.symbol}</span>}
                      {term.siUnit && <span className="rounded bg-emerald-50 dark:bg-emerald-950/35 px-1.5 py-0.5 font-mono text-xs text-emerald-800 dark:text-emerald-300">[{term.siUnit}]</span>}
                    </dt>
                    <dd className="mt-1 text-sm text-graphite">{term.meaning}</dd>
                    <dd className="mt-1 text-xs text-slatefine">EN: {term.en} · RU: {term.ru}</dd>
                  </div>
                ))}
              </dl>
            </details>
          )}
        </section>
      )}
      {currentLesson.computerContent && currentStepIndex === 0 && (
        <section className="space-y-3 rounded-2xl border border-hairline bg-paper p-4 sm:p-5" aria-labelledby="computer-lesson-objectives">
          <div>
            <p className="text-xs font-semibold text-slatefine">
              {getLocalizedModuleTitle(
                currentLesson.moduleId,
                currentLesson.computerContent.moduleTitle,
                undefined,
                uiLanguage,
              )}
            </p>
            <h2 id="computer-lesson-objectives" className="text-base font-bold text-ink">{t('lesson.computerObjectivesTitle')}</h2>
          </div>
          <ul className="space-y-1.5 text-sm text-graphite">{currentLesson.computerContent.objectives.map((objective) => <li key={objective} className="flex gap-2"><CheckCircle2 aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-brand" />{objective}</li>)}</ul>
          <details><summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold text-brand-dark">{t('lesson.computerTermsSummary', { count: currentLesson.computerContent.terms.length })}</summary>
            <dl className="grid gap-2 sm:grid-cols-2">{currentLesson.computerContent.terms.map((term) => <div key={`${term.term}-${term.en}`} className="rounded-lg bg-canvas p-3"><dt className="font-semibold text-ink">{term.term}</dt><dd className="mt-1 text-sm text-graphite">{term.meaning}</dd><dd className="mt-1 text-xs text-slatefine">EN: {term.en} · RU: {term.ru}</dd></div>)}</dl>
          </details>
          <details><summary className="min-h-11 cursor-pointer py-2 text-sm font-semibold text-brand-dark">{t('lesson.computerSourcesSummary', { count: currentLesson.computerContent.sources.length })}</summary>
            <ul className="space-y-1 text-sm">{currentLesson.computerContent.sources.map((source) => <li key={source}><a href={source} target="_blank" rel="noreferrer" className="break-all text-brand underline underline-offset-2">{source}</a></li>)}</ul>
          </details>
        </section>
      )}
      <div role="group" aria-label={t('lesson.help')} className="flex flex-wrap items-center gap-x-2 gap-y-1 border-y border-hairline py-1">
        <span className="sr-only">
          <Sparkles aria-hidden="true" className="size-4 text-brand" />{t('lesson.help')}</span>
        <Button size="sm" variant="ghost" leftIcon={<MessageSquare aria-hidden="true" className="size-4 text-brand" />} onClick={() => setHelp('tutor')} className="min-h-11">{t('lesson.ask')}</Button>
        {activeCourse.subject === 'english' && <Button size="sm" variant="ghost" leftIcon={<BookOpen aria-hidden="true" className="size-4" />} onClick={() => setHelp('dictionary')} className="min-h-11">{t('lesson.dictionary')}</Button>}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm font-semibold text-slatefine">
        <span className="inline-flex items-center gap-1.5 font-mono text-xs text-slatefine">
          <Clock aria-hidden="true" className="size-3.5 text-brand" />{currentLesson.estimatedMinutes}{' '}{t('courses.minutes')}</span>
        <span className="font-mono text-xs font-bold text-brand-dark">{t('lesson.step')}{' '}{currentStepIndex + 1} / {currentLesson.steps.length}</span>
      </div>

      {/* Step Category Navigation Tabs (Stepik-style segmented step-mastery rail) */}
      {(!isFoundation || hasAdminLessonUnlock) && <nav aria-label={t('lesson.steps')} className="no-scrollbar flex max-w-full items-center gap-1.5 overflow-x-auto py-1">
        {currentLesson.steps.map((st, idx) => {
          const q = st.interactiveQuestion;
          const baseQId = q ? (variantBaseByQuestionId[q.id] ?? q.id) : '';
          const isQuestionPassed = Boolean(
            q && (answeredQuestionIds.includes(q.id) || answeredQuestionIds.includes(baseQId)),
          );
          const outcome = stepOutcomes[st.id];
          const isActive = currentStepIndex === idx;
          const isNeedsReview = !isActive && outcome === 'wrong';
          const isPassed = !isActive && !isNeedsReview && (outcome === 'correct' || isQuestionPassed || currentStepIndex > idx);
          const catInfo = q ? stepCategoryLabels.interactive_question : (stepCategoryLabels[st.type] ?? stepCategoryLabels.concept);
          const IconComp = catInfo.icon;

          return (
            <button
              key={st.id}
              type="button"
              aria-current={isActive ? 'step' : undefined}
              title={isNeedsReview ? t('elevation.stepNeedsReview') : isPassed ? t('elevation.stepPassed') : undefined}
              onClick={() => goToStep(idx)}
              disabled={idx > currentStepIndex && !canOpenComputerStep(idx)}
              className={`flex min-h-11 shrink-0 items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold transition-all cursor-pointer border ${
                isActive
                  ? 'border-brand bg-cta text-white shadow-xs'
                  : isNeedsReview
                  ? 'border-amber-500/45 bg-amber-500/15 text-amber-900 dark:text-amber-200 hover:bg-amber-500/20'
                  : isPassed
                  ? 'bg-mint/15 text-ink border-mint/40 hover:bg-mint/20'
                  : 'bg-paper text-slatefine border-hairline hover:bg-sand/50 hover:border-brand/30'
              }`}
            >
              <IconComp
                aria-hidden="true"
                className={`w-3.5 h-3.5 ${
                  isActive
                    ? 'text-white'
                    : isNeedsReview
                    ? 'text-amber-700 dark:text-amber-300'
                    : isPassed
                    ? 'text-mint'
                    : 'text-brand'
                }`}
              />
              <span>{catInfo.label}</span>
              {isPassed && <CheckCircle2 aria-hidden="true" className="w-3.5 h-3.5 text-mint ml-0.5" />}
              {isNeedsReview && <AlertTriangle aria-hidden="true" className="w-3.5 h-3.5 text-amber-700 dark:text-amber-300 ml-0.5" />}
            </button>
          );
        })}
      </nav>}

      <div className="space-y-1.5">
        <div
          role="progressbar"
          aria-label={t('lesson.steps')}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round((100 * (currentStepIndex + 1)) / currentLesson.steps.length)}
          data-testid="lesson-step-mastery-strip"
          className={`flex w-full items-center ${currentLesson.steps.length > 15 ? 'gap-0.5' : 'gap-1'}`}
        >
          {currentLesson.steps.map((st, idx) => {
            const q = st.interactiveQuestion;
            const baseQId = q ? (variantBaseByQuestionId[q.id] ?? q.id) : '';
            const qPassed = Boolean(
              q && (answeredQuestionIds.includes(q.id) || answeredQuestionIds.includes(baseQId)),
            );
            const outcome = stepOutcomes[st.id];
            const isActive = currentStepIndex === idx;
            const isAmber = outcome === 'wrong';
            const isMint = !isAmber && (outcome === 'correct' || qPassed || currentStepIndex > idx);
            const segmentTone = isActive
              ? 'bg-cta ring-2 ring-brand/30'
              : isAmber
              ? 'bg-amber-500'
              : isMint
              ? 'bg-mint'
              : 'bg-hairline';
            return (
              <span
                key={st.id}
                aria-hidden="true"
                className={`h-2 min-w-0 flex-1 rounded-full transition-colors duration-300 motion-reduce:transition-none ${segmentTone}`}
              />
            );
          })}
        </div>
        <div className="hidden sm:flex items-center justify-end">
          <span className="inline-flex items-center rounded-full border border-hairline bg-sand/70 px-3 py-0.5 font-mono text-xs font-semibold text-slatefine">
            {t('elevation.shortcutsHint')}
          </span>
        </div>
      </div>

      {/* Step Content Card */}
      <motion.div
        key={currentStep.id}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.18 }}
      >
          <div className="rounded-xl border border-hairline bg-paper p-4 sm:p-7 space-y-4 sm:space-y-6">
            {/* Step Header */}
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono text-xs font-bold text-brand-dark">{t('lesson.step')}{' '}{currentStep.stepNumber}
                </span>
                {localizedStepSubtitle && (
                  <span className="font-mono text-xs text-slatefine font-medium">
                    · {localizedStepSubtitle}
                  </span>
                )}
              </div>
              <h2 className="heading text-2xl sm:text-3xl font-extrabold text-ink tracking-tight">{localizedStepTitle}</h2>
            </div>

            {/* Step Content Description */}
            {currentLesson.physicsContent &&
            currentStep.stepNumber === 6 &&
            currentLesson.physicsContent.workedExamples.length > 0 ? (
              <p className="text-base sm:text-[17px] leading-relaxed text-graphite">
                {t('lesson.physicsWorkedExamplesIntro')}
              </p>
            ) : (
              <div className="text-base sm:text-[17px] leading-relaxed text-graphite"><LearningText text={localizedStepContent} /></div>
            )}

            {currentStep.media && (
              <LessonMediaPlayer media={currentStep.media} accountId={account?.id} lessonId={currentLesson.id} />
            )}

            {currentStep.computerVisual && <ComputerLiteracyVisual visual={currentStep.computerVisual} lessonId={currentLesson.id} />}
            {currentStep.computerActivity && <ComputerLiteracyActivity
              key={`${currentLesson.id}-${currentStep.id}`}
              activity={currentStep.computerActivity}
              lessonId={currentLesson.id}
              onComplete={() => markPracticeStepCompleted(currentStep.id)}
              onReset={() => resetPracticeStep(currentStep.id)}
            />}
            {currentStep.physicsVisual && <PhysicsVisualDiagram visual={currentStep.physicsVisual} language={uiLanguage} />}
            {currentStep.physicsLab && (
              <PhysicsVirtualLab
                key={`${currentLesson.id}-${currentStep.id}`}
                lab={currentStep.physicsLab}
                lessonId={currentLesson.id}
                language={uiLanguage}
                onComplete={() => markPracticeStepCompleted(currentStep.id)}
                onReset={() => resetPracticeStep(currentStep.id)}
              />
            )}
            {currentLesson.physicsContent &&
              currentStep.stepNumber === 6 &&
              currentLesson.physicsContent.workedExamples.length > 0 && (
                <div className="flex min-w-0 flex-col gap-4">
                  {currentLesson.physicsContent.workedExamples.map((we) => (
                    <article
                      key={we.title}
                      className="min-w-0 space-y-3 rounded-2xl border border-hairline bg-canvas p-4 sm:p-5"
                    >
                      <h3 className="heading text-base font-extrabold text-ink">{we.title}</h3>
                      <p className="text-sm leading-relaxed text-graphite">{we.problem}</p>
                      <div className="flex min-w-0 flex-wrap items-center gap-2 text-xs">
                        <span className="max-w-full break-words rounded-lg bg-paper px-2.5 py-1 font-mono font-semibold text-brand-dark border border-hairline">
                          {t('lesson.givenLabel')} {we.given}
                        </span>
                        <span className="max-w-full min-w-0 overflow-x-auto rounded-lg bg-paper px-2.5 py-1 font-mono text-ink border border-hairline">
                          <Formula source={we.formulaLatex} />
                        </span>
                      </div>
                      <ol className="list-decimal space-y-1 pl-5 text-sm text-graphite">
                        {we.solutionSteps.map((st, idx) => (
                          <li key={idx}>{st}</li>
                        ))}
                      </ol>
                      <p className="inline-block rounded-xl bg-emerald-50 dark:bg-emerald-950/35 px-3 py-1.5 font-mono text-xs font-bold text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/50">
                        {t('lesson.answerLabel')} {we.resultText ?? we.answer}
                      </p>
                    </article>
                  ))}
                </div>
              )}

            {/* Highlights */}
            {localizedHighlights && localizedHighlights.length > 0 && (
              <div className="p-4 bg-canvas border-l-4 border-brand border-y border-r border-hairline rounded-xl space-y-2">
                <span className="font-mono text-[12px] font-bold text-brand-dark uppercase tracking-widest block">{t('lesson.rules')}</span>
                <ul className="space-y-1.5">
                  {localizedHighlights.map((note, i) => (
                    <li key={i} className="text-xs sm:text-sm text-graphite flex items-start gap-2 font-medium">
                      <CheckCircle2 className="w-4 h-4 text-mint shrink-0 mt-0.5" />
                      <span>{note}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Step Formula Data (if any) */}
            {currentStep.formulaData && (
              <div className="min-w-0 p-4 sm:p-6 bg-navy text-white rounded-xl border border-slate-700/80 space-y-4 shadow-md">
                <div className="min-w-0 text-center space-y-1">
                  <span className="font-mono text-[12px] text-slate-400 uppercase tracking-widest font-bold">{t('lesson.formula')}</span>
                  <div className="max-w-full overflow-x-auto text-xl sm:text-3xl font-mono font-bold text-cyan-300 py-1">
                    <Formula source={currentStep.formulaData.latex} display />
                  </div>
                  <p className="text-xs text-slate-300">{currentStep.formulaData.description}</p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-3 border-t border-slate-800">
                  {currentStep.formulaData.variables.map((v, i) => (
                    <div key={i} className="p-3 bg-slate-800/80 rounded-lg border border-slate-700/80">
                      <span className="font-mono font-bold text-amber-300 text-sm">{v.symbol}</span>
                      <p className="text-xs text-slate-300 mt-0.5">{v.meaning}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Step Visual Graph (if any) */}
            {currentStep.visualModelData?.type === 'function_graph' && (
              <MathFunctionGraph visualModelData={currentStep.visualModelData} />
            )}

            {/* Step Audio Simulator (if any) */}
            {!currentStep.media && currentStep.visualModelData?.type === 'audio_wave' && (
              <AudioSimWave
                transcript={currentStep.visualModelData.audioTranscript || ''}
                speakerName={currentStep.visualModelData.speakerName || t('lesson.audio')}
              />
            )}

            {/* Turkish Experience Interactive Widgets */}
            {currentStep.turkishCarousel && currentStep.turkishCarousel.length > 0 && (
              <TurkishCarouselDeck slides={currentStep.turkishCarousel} language={uiLanguage} />
            )}

            {currentStep.turkishGrammarLab && (
              <TurkishGrammarVisualizer
                lab={currentStep.turkishGrammarLab}
                language={uiLanguage}
                isCompleted={completedPracticeStepIds.includes(currentStep.id)}
                onComplete={() => markPracticeStepCompleted(currentStep.id)}
              />
            )}

            {currentStep.turkishSpeaking && (
              <TurkishSpeakingStudio activity={currentStep.turkishSpeaking} language={uiLanguage} />
            )}

            {currentStep.turkishVocabBank && (
              <TurkishVocabBankPanel bank={currentStep.turkishVocabBank} language={uiLanguage} />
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
                {currentLesson.courseId === 'course_turkish_01' && interactiveQ.skillDomain && (
                  <div className="flex flex-wrap items-center gap-2">
                    <TurkishDomainBadge domain={interactiveQ.skillDomain} language={uiLanguage} />
                    {interactiveQ.cefrLevel && (
                      <Badge variant="slate" size="sm">CEFR {interactiveQ.cefrLevel}</Badge>
                    )}
                  </div>
                )}
                <div data-question-mode={qType} className="space-y-5">
                  {interactiveQ.media && (
                  <LessonMediaPlayer
                    media={interactiveQ.media}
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
                    <div className="flex flex-wrap items-center gap-2">
                      {currentLesson.courseId === 'course_physics_01' &&
                        currentStep.title.startsWith('10. Mustahkamlaş') && (
                          <Badge variant="emerald" size="sm">
                            {t('lesson.physicsReinforcementBadge')}
                          </Badge>
                        )}
                      {interactiveQ.skillDomain && PHYSICS_DOMAIN_LABELS[interactiveQ.skillDomain] && (
                        <Badge variant="slate" size="sm">
                          {PHYSICS_DOMAIN_LABELS[interactiveQ.skillDomain][uiLanguage]}
                        </Badge>
                      )}
                      {interactiveQ.physicsTier && (
                        <Badge
                          variant={
                            interactiveQ.physicsTier === 'aplus_challenge'
                              ? 'amber'
                              : interactiveQ.physicsTier === 'national_certificate'
                              ? 'indigo'
                              : interactiveQ.physicsTier === 'beginner'
                              ? 'emerald'
                              : 'slate'
                          }
                          size="sm"
                        >
                          {PHYSICS_TIER_LABELS[interactiveQ.physicsTier][uiLanguage]}
                        </Badge>
                      )}
                      {isSelfAssessed && (
                        <Badge variant="indigo" size="sm">{t('lesson.selfAssessedBadge')}</Badge>
                      )}
                    </div>
                  </div>
                  {currentLesson.courseId === 'course_turkish_01' &&
                    interactiveQ.contextSnippet &&
                    interactiveQ.contextSnippet.trim().length > 0 && (
                    <div
                      data-testid="question-context-snippet"
                      className="rounded-xl border border-hairline bg-paper p-3.5 text-sm leading-relaxed text-ink whitespace-pre-line"
                    >
                      {interactiveQ.contextSnippet}
                    </div>
                  )}
                  <h3 className="font-display text-lg sm:text-xl font-bold text-ink">
                    {localizedQuestionText}
                  </h3>
                  {interactiveQ.formulaLatex && (
                    <div className="p-2 bg-paper rounded-lg border border-hairline font-mono font-bold text-brand-dark text-sm inline-block">
                      <Formula source={interactiveQ.formulaLatex} />
                    </div>
                  )}
                </div>

                {canShowPreAnswerHint && (
                  <div className="space-y-2.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        data-testid="lesson-hint-button"
                        aria-expanded={showHint}
                        aria-controls="lesson-hint-drawer"
                        onClick={() => setShowHint((prev) => !prev)}
                        className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-brand/30 bg-brand-soft px-3.5 py-2 text-xs font-bold text-brand-dark transition-colors hover:border-brand hover:bg-brand/15"
                      >
                        <Lightbulb aria-hidden="true" className="size-4 text-brand" />
                        <span>{t('elevation.hintButton')}</span>
                      </button>
                    </div>
                    {showHint && (
                      <div
                        id="lesson-hint-drawer"
                        data-testid="lesson-hint-drawer"
                        role="region"
                        aria-label={t('elevation.hintTitle')}
                        className="space-y-2.5 rounded-2xl border border-brand/30 bg-brand-soft/80 p-4 text-sm text-ink"
                      >
                        <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-brand-dark">
                          <Lightbulb aria-hidden="true" className="size-4 text-brand" />
                          <span>{t('elevation.hintTitle')}</span>
                        </div>
                        <p className="leading-relaxed text-graphite">{resolvedStepHint}</p>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() => setHelp('tutor')}
                          leftIcon={<MessageSquare aria-hidden="true" className="size-4 text-brand" />}
                          className="min-h-11"
                        >
                          {t('lesson.ask')}
                        </Button>
                      </div>
                    )}
                  </div>
                )}

                {showNeedsVariantGate ? (
                  <div
                    data-testid="needs-variant-gate"
                    className="space-y-3 rounded-2xl border border-brand/30 bg-sand p-5 text-sm text-ink"
                  >
                    <p className="font-semibold text-ink">{t('lesson.needsVariantDescription')}</p>
                    {variantStatus === 'exhausted' ? (
                      <div
                        data-testid="variant-exhausted-notice"
                        role="status"
                        aria-live="polite"
                        className="space-y-3 rounded-xl border border-amber-500/40 bg-paper p-4"
                      >
                        <p className="text-xs sm:text-sm font-medium text-ink">
                          {t('lesson.variantExhaustedNotice')}
                        </p>
                        <div className="flex flex-wrap gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => void handleRetryExercise()}
                            leftIcon={<RotateCcw className="w-4 h-4" />}
                            className="min-h-11"
                          >
                            {t('lesson.recheckVariant')}
                          </Button>
                          {!isFinalStep && (
                            <Button
                              variant="primary"
                              size="sm"
                              onClick={() => void nextStep()}
                              rightIcon={<ArrowRight className="w-4 h-4" />}
                              className="min-h-11"
                            >
                              {t('lesson.nextStep')}
                            </Button>
                          )}
                        </div>
                      </div>
                    ) : (
                      <>
                        {variantStatus === 'error' && (
                          <p
                            role="alert"
                            className="rounded-xl border border-coral/35 bg-coral/10 px-3 py-2 text-xs font-semibold text-ink"
                          >
                            {variantError || t('lesson.variantError')}
                          </p>
                        )}
                        <Button
                          data-testid="request-variant-btn"
                          variant="gradient"
                          size="md"
                          isLoading={variantStatus === 'loading'}
                          disabled={variantStatus === 'loading'}
                          onClick={() => void handleRetryExercise()}
                          leftIcon={<RotateCcw className="w-4 h-4" />}
                          className="min-h-11 font-bold"
                        >
                          {variantStatus === 'loading' ? t('lesson.preparingVariant') : t('lesson.getNewVariant')}
                        </Button>
                      </>
                    )}
                  </div>
                ) : (
                <>
                {/* Mode 1 & 2: text_input & fill_blank */}
                {isTextQuestion && (
                  <form onSubmit={handleTextSubmit} className="space-y-3">
                    {isFillBlank && interactiveQ.blankTemplate && (
                      <div className="rounded-xl border border-brand/25 bg-sand px-4 py-3 text-sm font-semibold text-ink">
                        {interactiveQ.blankTemplate}
                      </div>
                    )}
                    <label htmlFor={textInputId} className="block text-sm font-semibold text-ink">
                      {isFillBlank ? t('lesson.fillBlankLabel') : t('lesson.typeAnswer')}
                    </label>
                    <input
                      ref={textInputRef}
                      id={textInputId}
                      name="lessonAnswer"
                      type="text"
                      value={textAnswer}
                      onChange={(e) => {
                        if (isOldQuestionLocked) return;
                        setTextAnswer(e.target.value);
                        setLocalInputError(null);
                      }}
                      placeholder={t('lesson.answerPlaceholder')}
                      disabled={isEvaluatingAnswer || hasSubmittedCurrent || isOldQuestionLocked}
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
                        <span className="block font-mono text-[12px] font-bold uppercase tracking-wider text-slatefine">
                          {t('lesson.wordMatchLeft')}
                        </span>
                        {interactiveQ.matchPairs.map((pair) => {
                          const isSelectedLeft = selectedMatchLeft === pair.id;
                          const assignedRight = matchedPairs[pair.id];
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
                                  : assignedRight
                                  ? 'border-mint/40 bg-mint/10 text-ink'
                                  : 'border-hairline bg-paper text-ink hover:bg-sand'
                              }`}
                            >
                              <span>{pair.left}</span>
                              {assignedRight && (
                                <span className="rounded-full bg-sand px-2 py-0.5 text-xs font-semibold text-brand-dark">
                                  {assignedRight}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>

                      <div data-match-side="right" className="space-y-2">
                        <span className="block font-mono text-[12px] font-bold uppercase tracking-wider text-slatefine">
                          {t('lesson.wordMatchRight')}
                        </span>
                        {shuffledRightPairs.map((pair) => {
                          const isUsed = Object.values(matchedPairs).includes(pair.right);
                          return (
                            <button
                              key={pair.id}
                              type="button"
                              data-match-item
                              data-pair-id={pair.id}
                              aria-pressed={isUsed}
                              disabled={isEvaluatingAnswer || hasSubmittedCurrent}
                              onClick={() => handleSelectMatchRight(pair.right)}
                              className={`flex min-h-11 w-full cursor-pointer items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left text-sm font-semibold transition-colors ${
                                isUsed
                                  ? 'border-brand/40 bg-sand text-brand-dark'
                                  : 'border-hairline bg-paper text-ink hover:bg-sand'
                              }`}
                            >
                              <span>{pair.right}</span>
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
                      <span className="block font-mono text-[12px] font-bold uppercase tracking-wider text-slatefine">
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
                {isSelfAssessed && (() => {
                  const liveWordCount = countWords(textAnswer);
                  const minWordsReq = interactiveQ.minWords ?? 0;
                  const meetsMinWords = minWordsReq === 0 || liveWordCount >= minWordsReq;
                  return (
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <label htmlFor={productiveInputId} className="block text-sm font-semibold text-ink">
                          {t('lesson.selfAssessedInputLabel')}
                        </label>
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <span
                            data-testid="self-assessed-word-count"
                            className={`rounded-full border px-2.5 py-0.5 font-mono font-bold ${
                              minWordsReq > 0
                                ? meetsMinWords
                                  ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-800 dark:text-emerald-200'
                                  : 'border-amber-500/40 bg-amber-500/12 text-amber-800 dark:text-amber-200'
                                : 'border-hairline bg-canvas text-slatefine'
                            }`}
                          >
                            {t('lesson.wordCount', { count: liveWordCount })}
                            {minWordsReq > 0
                              ? t('lesson.minWordsSuffix', { min: minWordsReq })
                              : ''}
                          </span>
                        </div>
                      </div>
                      <textarea
                        ref={productiveInputRef}
                        id={productiveInputId}
                        name="productiveResponse"
                        rows={minWordsReq >= 125 ? 8 : 4}
                        value={textAnswer}
                        onChange={(e) => {
                          setTextAnswer(e.target.value);
                          setLocalInputError(null);
                        }}
                        placeholder={t('lesson.selfAssessedPlaceholder')}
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
                  );
                })()}

                {/* Mode 7, 8, 9: multiple_choice, error_correction, conversation_completion */}
                {isChoiceQuestion && (
                  <div className="space-y-3">
                    {qType === 'error_correction' && interactiveQ.sentenceWithError && (
                      <div className="rounded-xl border border-coral/35 bg-coral/10 px-4 py-3 space-y-1">
                        <span className="font-mono text-[12px] font-bold uppercase tracking-wider text-coral block">
                          {t('lesson.errorSentenceLabel')}
                        </span>
                        <p className="font-mono text-sm font-bold text-ink">{interactiveQ.sentenceWithError}</p>
                      </div>
                    )}

                    {qType === 'conversation_completion' && interactiveQ.dialogueContext && interactiveQ.dialogueContext.length > 0 && (
                      <div className="rounded-xl border border-brand/25 bg-sand px-4 py-3 space-y-1.5">
                        <span className="inline-flex items-center gap-1.5 font-mono text-[12px] font-bold uppercase tracking-wider text-brand-dark">
                          <MessageSquare className="size-3.5" aria-hidden="true" />
                          {t('lesson.dialogueContextLabel')}
                        </span>
                        <div className="space-y-1">
                          {interactiveQ.dialogueContext.map((line, i) => (
                            <p key={i} className="text-xs sm:text-sm font-medium text-ink">
                              {line}
                            </p>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {interactiveQ.options.map((opt, idx) => {
                        const displayOpt = localizedOptions[idx] ?? opt;
                        const isSelected = pickedOption === idx;
                        const letter = String.fromCharCode(65 + idx);
                        const isCorrectOption =
                          revealAnswers &&
                          revealedCorrectOption !== '' &&
                          (opt === revealedCorrectOption || displayOpt === revealedCorrectOption);
                        const isWrongPick = revealAnswers && isSelected && lastAnswerResult?.isCorrect === false;

                        const optionTone = isCorrectOption
                          ? 'border-mint/50 bg-mint/10 ring-2 ring-mint/30'
                          : isWrongPick
                          ? 'border-coral/50 bg-coral/10 ring-2 ring-coral/25'
                          : isSelected
                          ? 'border-brand ring-2 ring-brand/30 bg-brand-soft shadow-sm'
                          : 'border-hairline bg-paper hover:border-brand/40 hover:bg-brand-soft';

                        return (
                          <button
                            key={idx}
                            type="button"
                            data-option-index={idx}
                            onClick={() => handleSelectQuizOption(idx)}
                            disabled={isEvaluatingAnswer || hasSubmittedCurrent}
                            aria-pressed={isSelected}
                            className={`w-full min-h-11 text-left p-4 rounded-[14px] border-[1.5px] transition-all flex items-center justify-between gap-3 cursor-pointer ${optionTone}`}
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <span
                                className={`size-8 rounded-lg flex items-center justify-center font-mono font-bold text-xs shrink-0 ${
                                  isCorrectOption
                                    ? 'bg-mint text-white'
                                    : isWrongPick
                                    ? 'bg-coral text-white'
                                    : isSelected
                                    ? 'bg-brand text-white shadow-xs'
                                    : 'bg-sand text-ink border border-hairline'
                                }`}
                              >
                                {letter}
                              </span>
                              {displayOpt !== letter && <span className="text-base font-semibold text-ink">{displayOpt}</span>}
                            </div>
                            {isCorrectOption ? (
                              <span className="font-mono text-[12px] font-bold px-2 py-0.5 rounded bg-mint/15 text-ink border border-mint/30 shrink-0 uppercase tracking-wider flex items-center gap-1">
                                <CheckCircle2 className="w-3 h-3" />{t('lesson.correctAnswer')}</span>
                            ) : isWrongPick ? (
                              <span className="font-mono text-[12px] font-bold px-2 py-0.5 rounded bg-coral/15 text-ink border border-coral/30 shrink-0 uppercase tracking-wider flex items-center gap-1">
                                <XCircle className="w-3 h-3" />{t('lesson.youSelected')}</span>
                            ) : isSelected ? (
                              <span className="font-mono text-[12px] font-bold px-2 py-0.5 rounded bg-sand text-brand-dark border border-brand/30 shrink-0 uppercase tracking-wider">{t('lesson.selected')}</span>
                            ) : null}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
                </>
                )}
                </div>

                {!showNeedsVariantGate && !hasSubmittedCurrent &&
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
                    className="answer-feedback-correct space-y-4 rounded-3xl border-2 border-mint/40 bg-paper p-5 text-ink"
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
                                    id={`rubric-${criterion.id}`}
                                    name={`rubric_${criterion.id}`}
                                    type="checkbox"
                                    checked={checked}
                                    onChange={() => {
                                      const nextIds = checkedRubricIds.includes(criterion.id)
                                        ? checkedRubricIds.filter((id) => id !== criterion.id)
                                        : [...checkedRubricIds, criterion.id];
                                      setCheckedRubricIds(nextIds);
                                      updateSelfAssessmentRubric(
                                        interactiveQ.id,
                                        nextIds,
                                        interactiveQ.rubricCriteria?.length ?? 0,
                                      );
                                    }}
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
                  <motion.div
                    role="status"
                    aria-live="polite"
                    initial={{ opacity: 0, y: 10 }}
                    animate={{ opacity: 1, y: 0 }}
                    className={`p-5 rounded-3xl border-2 space-y-3 ${
                      lastAnswerResult.isCorrect
                        ? 'answer-feedback-correct bg-paper border-mint/40 text-ink'
                        : 'answer-feedback-incorrect bg-paper border-coral/40 text-ink shadow-sm'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Sparkles className={`w-4 h-4 ${lastAnswerResult.isCorrect ? 'text-mint' : 'text-coral'}`} />
                        <span className={`text-xs font-black uppercase tracking-wider ${lastAnswerResult.isCorrect ? 'text-mint' : 'text-coral'}`}>
                          {lastAnswerResult.isCorrect ? t('lesson.correct') : t('lesson.review')}
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {lastAnswerResult.isCorrect && lessonCombo >= 2 && (
                          <span
                            data-testid="lesson-combo-badge"
                            className="xp-pop-badge inline-flex items-center gap-1.5 rounded-full border border-mint/40 bg-mint/15 px-2.5 py-0.5 text-xs font-extrabold text-ink"
                          >
                            <Sparkles aria-hidden="true" className="size-3.5 text-mint" />
                            <span>{t('elevation.comboLabel', { count: lessonCombo })}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono text-mint">{t('elevation.xpEarned', { xp: lessonCombo * 5 })}</span>
                          </span>
                        )}
                        <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
                          lastAnswerResult.isCorrect ? 'bg-mint/20 text-ink' : 'bg-coral/20 text-ink'
                        }`}>
                          {lastAnswerResult.isCorrect
                            ? `+${lastAnswerResult.xpAwarded ?? 2} XP`
                            : t('lesson.reinforceRecommended')}
                        </span>
                      </div>
                    </div>

                    {lastAnswerResult.isCorrect ? (
                      <div className="space-y-2 text-xs sm:text-sm">
                        <p className="font-bold text-mint">{t('lesson.correctSelected')}</p>
                        <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-mint/15 border border-mint/30 font-mono text-[12px] font-bold text-ink">
                          <CheckCircle2 className="w-3.5 h-3.5 text-mint" />{t('lesson.answer')}{' '}{lastAnswerResult.selectedOption || lastAnswerResult.correctOption}
                        </div>
                        <p className="text-graphite">
                          {lastAnswerResult.explanation || t('lesson.understood')}
                        </p>
                        <p className="rounded-xl border border-mint/30 bg-mint/10 px-3 py-2 text-xs font-bold text-ink">
                          {t('adaptive.lessonImpactCorrect')}
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-3 text-xs sm:text-sm">
                        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-coral/10 border border-coral/30 font-mono text-[12px] font-bold text-ink">
                            <XCircle className="w-3.5 h-3.5 text-coral" />{t('lesson.selectedAnswer')}{' '}{lastAnswerResult.selectedOption || '—'}
                          </span>
                          {!hideCorrectSpoiler && (
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-mint/15 border border-mint/30 font-mono text-[12px] font-bold text-ink">
                              <CheckCircle2 className="w-3.5 h-3.5 text-mint" />{t('lesson.rightAnswer')}{' '}{lastAnswerResult.correctOption || '—'}
                            </span>
                          )}
                        </div>

                        <p className="font-medium text-graphite">
                          {lastAnswerResult.explanation ||
                            (lastAnswerResult.correctOption
                              ? t('lesson.incorrectFallbackWithAnswer', { answer: lastAnswerResult.correctOption })
                              : t('lesson.incorrect'))}
                        </p>

                        <p
                          data-testid="yolchi-next-example-hint"
                          className="rounded-xl border border-brand/25 bg-sand px-3 py-2 text-xs font-semibold text-brand-dark"
                        >
                          {t('lesson.yolchiNextExampleHint')}
                        </p>

                        {variantStatus === 'exhausted' && (
                          <div
                            data-testid="variant-exhausted-notice"
                            role="status"
                            aria-live="polite"
                            className="space-y-2.5 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3.5 py-3"
                          >
                            <p className="text-xs sm:text-sm font-medium text-ink">
                              {t('lesson.variantExhaustedNotice')}
                            </p>
                            <div className="flex flex-wrap gap-2">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => void handleRetryExercise()}
                                leftIcon={<RotateCcw className="w-4 h-4" />}
                                className="min-h-11"
                              >
                                {t('lesson.recheckVariant')}
                              </Button>
                              {!isFinalStep && (
                                <Button
                                  size="sm"
                                  variant="primary"
                                  onClick={() => void nextStep()}
                                  rightIcon={<ArrowRight className="w-4 h-4" />}
                                  className="min-h-11"
                                >
                                  {t('lesson.nextStep')}
                                </Button>
                              )}
                            </div>
                          </div>
                        )}

                        {variantStatus === 'error' && (
                          <p
                            role="alert"
                            className="rounded-xl border border-coral/35 bg-coral/10 px-3 py-2 text-xs font-semibold text-ink"
                          >
                            {variantError || t('lesson.variantError')}
                          </p>
                        )}

                        {consecutiveMistakes >= 2 && (
                          <div
                            role="status"
                            aria-live="polite"
                            className="space-y-2 rounded-2xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 text-xs sm:text-sm"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1.5 font-extrabold text-amber-800 dark:text-amber-200">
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
                              variant="outline"
                              onClick={currentLesson.requiresMastery ? reviewWorkedExample : openReinforcement}
                              rightIcon={<ArrowRight className="size-4" aria-hidden="true" />}
                              className="min-h-11 font-semibold"
                            >
                              {t(currentLesson.requiresMastery ? 'lesson.reviewExample' : 'lesson.remedialAction')}
                            </Button>
                          </div>
                        )}

                        <p className="rounded-xl border border-coral/25 bg-coral/10 px-3 py-2 text-xs font-bold text-ink">
                          {t('adaptive.lessonImpactWrong')}
                        </p>

                        <div className="flex flex-wrap items-center gap-2 mt-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={openAIPanel}
                            leftIcon={<Sparkles className="w-4 h-4 text-brand" />}
                            className="min-h-11 font-semibold"
                          >{t('lesson.aiAnalysis')}</Button>
                          {consecutiveMistakes < 2 && (
                            <Button
                              variant="outline"
                              size="sm"
                              onClick={currentLesson.requiresMastery ? reviewWorkedExample : openReinforcement}
                              rightIcon={<ArrowRight className="w-4 h-4" />}
                              className="min-h-11 font-semibold"
                            >{t(currentLesson.requiresMastery ? 'lesson.reviewExample' : 'tutor.reinforce')}</Button>
                          )}
                        </div>
                      </div>
                    )}
                  </motion.div>
                )}

                {/* Quiz Submission Button */}
                {!showNeedsVariantGate && (
                <div className="sticky bottom-0 z-10 -mx-4 -mb-4 flex flex-wrap items-center justify-between gap-2 rounded-b-xl border-t border-hairline bg-paper/95 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur sm:-mx-7 sm:-mb-7 sm:px-7">
                  {currentStepIndex > 0 ? (
                    <Button
                      variant="ghost"
                      size="md"
                      onClick={prevStep}
                      disabled={isEvaluatingAnswer || isCompletingLesson}
                      leftIcon={<ArrowLeft className="w-4 h-4" />}
                      className="min-h-11"
                    >
                      {t('lesson.previous')}
                    </Button>
                  ) : (
                    <span />
                  )}
                  <div className="flex flex-1 flex-wrap items-center justify-end gap-3 sm:flex-initial">
                  {isCompleted && !showCompletionModal ? (
                    <Button
                      data-testid="finish-lesson-btn"
                      variant="gradient"
                      size="md"
                      onClick={openCompletionModal}
                      isLoading={isCompletingLesson}
                      rightIcon={<ArrowRight className="w-4 h-4" />}
                      className="min-h-11 w-full sm:w-auto font-black"
                    >
                      {t('lesson.complete')}
                    </Button>
                  ) : !hasSubmittedCurrent ? (
                    <Button
                      variant="gradient"
                      size="lg"
                      disabled={isSubmitDisabled || isOldQuestionLocked}
                      isLoading={isEvaluatingAnswer}
                      onClick={submitPrimary}
                      rightIcon={<ArrowRight className="w-5 h-5" />}
                      className="min-h-11 w-full sm:w-auto px-6 py-3 font-bold"
                    >{t('lesson.check')}</Button>
                  ) : (
                    <div className="flex flex-wrap items-center justify-end gap-3 w-full sm:w-auto">
                      {!lastAnswerResult?.isCorrect && variantStatus !== 'exhausted' && (
                        <Button
                          data-testid="retry-new-variant-btn"
                          variant="primary"
                          size="md"
                          isLoading={variantStatus === 'loading'}
                          disabled={variantStatus === 'loading'}
                          onClick={() => void handleRetryExercise()}
                          leftIcon={<RotateCcw className="w-4 h-4" />}
                          className="min-h-11 flex-1 sm:flex-none font-bold"
                        >
                          {variantStatus === 'loading'
                            ? t('lesson.preparingVariant')
                            : isSelfAssessed
                            ? t('courses.retry')
                            : t('lesson.retryWithNewVariant')}
                        </Button>
                      )}
                      {canAdvanceAfterSubmit && (lastAnswerResult?.isCorrect || !isFinalStep) && (
                        <Button
                          data-testid={isCompleted && !showCompletionModal ? 'finish-lesson-btn' : undefined}
                          variant={lastAnswerResult?.isCorrect ? 'gradient' : 'ghost'}
                          size="md"
                          onClick={isCompleted && !showCompletionModal ? openCompletionModal : nextStep}
                          isLoading={isCompletingLesson}
                          rightIcon={<ArrowRight className="w-4 h-4" />}
                          className={`min-h-11 flex-1 sm:flex-none ${lastAnswerResult?.isCorrect ? 'font-black' : 'font-semibold'}`}
                        >
                          {(isSelfAssessed || isCompleted) && isFinalStep ? t('lesson.complete') : t('lesson.nextQuestion')}
                        </Button>
                      )}
                    </div>
                  )}
                  </div>
                </div>
                )}
              </div>
            )}

            {/* Turkish Assessment Summary: TYS Mock gets strict 4-section TYSResult; CEFR Level Exits get CEFR summary (never TYS band) */}
            {!interactiveQ && isFinalStep && currentLesson.courseId === 'course_turkish_01' && (() => {
              const quizItems = currentLesson.steps.flatMap((step) =>
                step.interactiveQuestion
                  ? [{
                      question: step.interactiveQuestion,
                      passed: answeredQuestionIds.includes(step.interactiveQuestion.id),
                    }]
                  : [],
              );
              if (isTurkishTysMock(currentLesson)) {
                const readingItems = quizItems.filter((item) => item.question.skillDomain === 'reading');
                const listeningItems = quizItems.filter((item) => item.question.skillDomain === 'listening');
                const writingItems = quizItems.filter((item) => item.question.skillDomain === 'writing');
                const speakingItems = quizItems.filter((item) => item.question.skillDomain === 'speaking');

                const readingScore = scoreObjectiveSection(
                  readingItems.filter((i) => i.passed).length,
                  readingItems.length || 40,
                );
                const listeningScore = scoreObjectiveSection(
                  listeningItems.filter((i) => i.passed).length,
                  listeningItems.length || 30,
                );
                const writingScore = writingItems.reduce((sum, item, idx) => {
                  const q = item.question;
                  const snap = selfAssessmentByQuestionId[q.id];
                  const maxPoints =
                    q.points ??
                    (idx === 0
                      ? TYS_INTERNAL_TASK_POINTS.writingTask1
                      : TYS_INTERNAL_TASK_POINTS.writingTask2);
                  const minWords = q.minWords ?? (idx === 0 ? 125 : 200);
                  return (
                    sum +
                    scoreSelfAssessedTask({
                      points: maxPoints,
                      words: snap?.words ?? 0,
                      minWords,
                      checked: snap?.checked ?? 0,
                      totalCriteria: snap?.total || q.rubricCriteria?.length || 1,
                    })
                  );
                }, 0);
                const speakingScore = speakingItems.reduce((sum, item, idx) => {
                  const q = item.question;
                  const snap = selfAssessmentByQuestionId[q.id];
                  const maxPoints =
                    q.points ??
                    (idx === 0
                      ? TYS_INTERNAL_TASK_POINTS.speakingIndependent
                      : TYS_INTERNAL_TASK_POINTS.speakingInteractiveEach);
                  return (
                    sum +
                    scoreSelfAssessedTask({
                      points: maxPoints,
                      words: snap?.words ?? 0,
                      minWords: q.minWords ?? 1,
                      checked: snap?.checked ?? 0,
                      totalCriteria: snap?.total || q.rubricCriteria?.length || 1,
                    })
                  );
                }, 0);

                const tysResult = computeTysResult({
                  reading: readingScore,
                  listening: listeningScore,
                  writing: writingScore,
                  speaking: speakingScore,
                });
                return <TurkishTysReadinessCard result={tysResult} language={uiLanguage} />;
              }

              if (!currentLesson.id.endsWith('_99')) {
                return null;
              }

              const total = quizItems.length;
              const passed = quizItems.filter((item) => item.passed).length;
              const map = new Map<string, { domain: string; passed: number; total: number }>();
              for (const item of quizItems) {
                const domain = item.question.skillDomain ?? 'grammar';
                const row = map.get(domain) ?? { domain, passed: 0, total: 0 };
                row.total += 1;
                if (item.passed) row.passed += 1;
                map.set(domain, row);
              }
              return (
                <TurkishLevelExitSummary
                  cefrLevel={currentLesson.cefrLevel ?? 'A1'}
                  correctCount={passed}
                  totalCount={total}
                  domainStats={Array.from(map.values())}
                  language={uiLanguage}
                />
              );
            })()}

            {/* Milliy Sertifikat Diagnostic Error Analysis (Physics Final Step) */}
            {!interactiveQ && isFinalStep && currentLesson.courseId === 'course_physics_01' && (() => {
              const quizItems = currentLesson.steps.flatMap((step, stepIndex) =>
                step.interactiveQuestion
                  ? [{
                      stepIndex,
                      stepNumber: step.stepNumber,
                      stepTitle: step.title,
                      question: step.interactiveQuestion,
                      passed: answeredQuestionIds.includes(step.interactiveQuestion.id),
                    }]
                  : [],
              );
              const labItems = currentLesson.steps.flatMap((step, stepIndex) =>
                step.physicsLab
                  ? [{
                      stepIndex,
                      stepNumber: step.stepNumber,
                      title: step.physicsLab.title,
                      completed: completedPracticeStepIds.includes(step.id),
                    }]
                  : [],
              );
              const totalQuiz = quizItems.length;
              const passedQuiz = quizItems.filter((item) => item.passed).length;
              const requiredQuiz = Math.ceil(totalQuiz * 0.8);
              const scorePct = totalQuiz > 0 ? Math.round((passedQuiz / totalQuiz) * 100) : 0;
              const allLabsDone = labItems.every((lab) => lab.completed);
              const readyToComplete = passedQuiz >= requiredQuiz && allLabsDone;
              const gradeEstimate = estimatePhysicsCertificateGrade(scorePct);

              const domainMap = new Map<
                string,
                { domainId: string; total: number; passed: number; firstMissedStepIndex: number | null }
              >();
              for (const item of quizItems) {
                const domainId = item.question.skillDomain ?? currentLesson.moduleId ?? 'phys_m01';
                const existing = domainMap.get(domainId) ?? {
                  domainId,
                  total: 0,
                  passed: 0,
                  firstMissedStepIndex: null,
                };
                existing.total += 1;
                if (item.passed) {
                  existing.passed += 1;
                } else if (existing.firstMissedStepIndex === null) {
                  existing.firstMissedStepIndex = item.stepIndex;
                }
                domainMap.set(domainId, existing);
              }
              const domainStats = Array.from(domainMap.values());
              const isMultiDomainExam = domainStats.length > 1;
              const strongDomains = domainStats.filter((d) => d.total > 0 && d.passed / d.total >= 0.8);
              const weakDomains = domainStats.filter((d) => d.total > 0 && d.passed / d.total < 0.8);

              return (
                <section
                  data-testid="physics-error-analysis"
                  className="min-w-0 space-y-4 rounded-2xl border border-hairline bg-canvas p-3.5 sm:p-5 shadow-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="space-y-1">
                      <span className="highlight">
                        {t('lesson.physicsDiagEyebrow')}
                      </span>
                      <h3 className="heading text-base sm:text-lg font-extrabold text-ink">
                        {t('lesson.physicsDiagResult', { passed: passedQuiz, total: totalQuiz, pct: scorePct })}
                      </h3>
                    </div>
                    <Badge variant={scorePct >= 90 && allLabsDone ? 'emerald' : readyToComplete ? 'indigo' : 'amber'} size="sm">
                      {scorePct >= 90 && allLabsDone
                        ? t('lesson.physicsGradeAPlus')
                        : readyToComplete
                          ? t('lesson.physicsPass80')
                          : t('lesson.physicsNeedWork80')}
                    </Badge>
                  </div>

                  {/* Estimated Milliy Sertifikat Grade Band */}
                  <div
                    data-testid="physics-certificate-band"
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-brand/35 bg-paper px-3.5 py-3"
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p className="text-[12px] font-bold uppercase tracking-wider text-slatefine">
                        {t('lesson.physicsCertEstimateLabel')}
                      </p>
                      <p className="break-words text-xs sm:text-sm font-bold text-ink">
                        {uiLanguage === 'ru'
                          ? gradeEstimate.labelRu
                          : uiLanguage === 'en'
                          ? gradeEstimate.labelEn
                          : gradeEstimate.labelUz}
                      </p>
                    </div>
                    <span
                      className={`inline-flex min-w-12 items-center justify-center rounded-xl px-3 py-1.5 font-mono text-sm font-black ${
                        gradeEstimate.band === 'A+' || gradeEstimate.band === 'A'
                          ? 'bg-emerald-600 text-white'
                          : gradeEstimate.band === 'B+' || gradeEstimate.band === 'B'
                          ? 'bg-indigo-600 text-white'
                          : gradeEstimate.band === 'C+' || gradeEstimate.band === 'C'
                          ? 'bg-amber-600 text-white'
                          : 'bg-rose-600 text-white'
                      }`}
                    >
                      {gradeEstimate.band === 'below' ? '<46' : gradeEstimate.band}
                    </span>
                  </div>

                  <p className="text-xs sm:text-sm text-graphite">
                    {readyToComplete
                      ? t(labItems.length ? 'lesson.physicsReadySummaryWithLab' : 'lesson.physicsReadySummary', {
                          required: requiredQuiz,
                          total: totalQuiz,
                        })
                      : t(labItems.length ? 'lesson.physicsNotReadySummaryWithLab' : 'lesson.physicsNotReadySummary', {
                          required: requiredQuiz,
                          total: totalQuiz,
                        })}
                  </p>

                  {/* Per-Domain Strengths & Weaknesses Breakdown (Multi-domain Mock Exam) */}
                  {isMultiDomainExam && (
                    <div
                      data-testid="physics-domain-breakdown"
                      className="space-y-3 rounded-xl border border-hairline bg-paper p-3.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h4 className="text-xs sm:text-sm font-extrabold text-ink">
                          {t('lesson.physicsDomainsTitle')}
                        </h4>
                        <span className="text-[12px] font-semibold text-slatefine">
                          {t('lesson.physicsDomainsCounts', { strong: strongDomains.length, weak: weakDomains.length })}
                        </span>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {domainStats.map((stat) => {
                          const labelObj = PHYSICS_DOMAIN_LABELS[stat.domainId];
                          const domainTitle = labelObj ? labelObj[uiLanguage] : stat.domainId;
                          const pct = Math.round((stat.passed / stat.total) * 100);
                          const strong = pct >= 80;
                          return (
                            <div
                              key={stat.domainId}
                              className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${
                                strong
                                  ? 'border-mint/40 bg-mint/10 text-ink'
                                  : 'border-amber/40 bg-amber/10 text-ink'
                              }`}
                            >
                              <div className="min-w-0 flex-1">
                                <p className="truncate font-bold text-ink">{domainTitle}</p>
                                <p className="text-[12px] text-graphite">
                                  {stat.passed} / {stat.total} ({pct}%)
                                </p>
                              </div>
                              {stat.firstMissedStepIndex !== null ? (
                                <button
                                  type="button"
                                  onClick={() => goToStep(stat.firstMissedStepIndex as number)}
                                  className="shrink-0 cursor-pointer rounded-md border border-brand/45 bg-sand px-2 py-1 text-[12px] font-bold text-ink hover:bg-brand/25"
                                >
                                  {t('lesson.physicsGoToQuestion')}
                                </button>
                              ) : (
                                <span className="font-mono text-[12px] font-bold text-mint">100% ✓</span>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {weakDomains.length > 0 && (
                        <p className="rounded-lg border border-amber/40 bg-amber/12 px-3 py-2 text-xs font-medium text-ink">
                          {t('lesson.physicsRecommendReview')}{' '}
                          <span className="font-bold text-amber-800 dark:text-amber-200">
                            {weakDomains
                              .map((d) => {
                                const info = PHYSICS_DOMAIN_LABELS[d.domainId];
                                if (!info) return d.domainId;
                                return uiLanguage === 'ru'
                                  ? info.shortRu
                                  : uiLanguage === 'en'
                                  ? info.shortEn
                                  : info.shortUz;
                              })
                              .join(', ')}
                          </span>
                        </p>
                      )}
                    </div>
                  )}

                  {labItems.some((lab) => !lab.completed) && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber/45 bg-amber/15 px-3.5 py-2.5 text-xs sm:text-sm">
                      <span className="font-semibold text-ink">
                        {t('lesson.physicsLabUnconfirmed')}
                      </span>
                      {labItems.filter((lab) => !lab.completed).map((lab) => (
                        <button
                          key={lab.stepIndex}
                          type="button"
                          onClick={() => goToStep(lab.stepIndex)}
                          className="cursor-pointer rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-amber-700"
                        >
                          {t('lesson.physicsOpenStep', { step: lab.stepNumber })}
                        </button>
                      ))}
                    </div>
                  )}

                  <div className="flex min-w-0 flex-col gap-2">
                    {quizItems.map((item, qIdx) => {
                      const tier = item.question.physicsTier;
                      const isReinfStep = item.stepTitle.startsWith('10. Mustahkamlaş');
                      const tierText = isReinfStep
                        ? t('lesson.physicsReinforcementBadge')
                        : tier
                        ? PHYSICS_TIER_LABELS[tier][uiLanguage]
                        : PHYSICS_TIER_LABELS.national_certificate[uiLanguage];
                      const domainObj = item.question.skillDomain
                        ? PHYSICS_DOMAIN_LABELS[item.question.skillDomain]
                        : undefined;
                      const domainShort = domainObj
                        ? (uiLanguage === 'ru'
                            ? domainObj.shortRu
                            : uiLanguage === 'en'
                            ? domainObj.shortEn
                            : domainObj.shortUz)
                        : null;
                      return (
                        <div
                          key={item.question.id}
                          className={`flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs sm:text-sm ${
                            item.passed
                              ? 'border-mint/40 bg-paper text-ink'
                              : 'border-coral/40 bg-coral/10 text-ink'
                          }`}
                        >
                          <div className="flex min-w-0 flex-1 items-center gap-2">
                            {item.passed ? (
                              <CheckCircle2 className="size-4 shrink-0 text-mint" />
                            ) : (
                              <XCircle className="size-4 shrink-0 text-coral" />
                            )}
                            <span className="truncate font-medium text-ink">
                              {t('lesson.physicsQuestionLabel', { number: qIdx + 1 })}
                              {domainShort ? ` · ${domainShort}` : ''} ·{' '}
                              <span className="font-semibold text-brand-dark">{tierText}</span>
                            </span>
                          </div>
                          {item.passed ? (
                            <span className="font-mono text-xs font-bold text-mint">
                              {t('lesson.physicsCorrectMark')}
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => goToStep(item.stepIndex)}
                              className="shrink-0 cursor-pointer rounded-lg border border-brand/45 bg-sand px-2.5 py-1 text-xs font-bold text-ink hover:bg-brand/25"
                            >
                              {t('lesson.physicsReviewAction')}
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            })()}

            {/* Navigation Buttons for Standard Content Steps */}
            {!interactiveQ && (
              <div className="pt-6 border-t border-hairline flex flex-wrap items-center justify-between gap-2">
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
                  onClick={isCompleted && !showCompletionModal && isFinalStep ? openCompletionModal : nextStep}
                  disabled={
                    isCompletingLesson ||
                    isEvaluatingAnswer ||
                    (isCompleted && showCompletionModal) ||
                    (!hasAdminLessonUnlock && Boolean(currentStep.computerActivity && !computerActivityComplete)) ||
                    (!hasAdminLessonUnlock && Boolean(currentStep.physicsLab && !physicsLabComplete))
                  }
                  isLoading={isCompletingLesson}
                  aria-busy={isCompletingLesson}
                  rightIcon={<ArrowRight className="w-5 h-5" />}
                  className="min-h-11"
                >
                  {isCompletingLesson ? t('lesson.saving') : isFinalStep ? (error ? t('courses.retry') : t('lesson.complete')) : t('lesson.nextStep')}
                </Button>
              </div>
            )}
          </div>
      </motion.div>

      {/* Yölçi AI Feedback Panel */}
      {showAIPanel && lastAnswerResult && interactiveQ && <YolchiAIPanel
        question={interactiveQ}
        answer={lastAnswerResult}
        lessonId={currentLesson.id}
        learnerScore={savedScore}
        recentMistakes={recentMistakeHints}
        onProceedToReinforcement={currentLesson.requiresMastery ? reviewWorkedExample : openReinforcement}
        onClose={closeAIPanel}
      />}

      {/* Reinforcement Exercise Modal */}
      <ReinforcementModal
        isOpen={showReinforcementModal}
        question={currentLesson.reinforcementExercise}
        courseId={currentLesson.courseId}
        skillId={currentLesson.reinforcementExercise.skillId || currentLesson.skillId}
        lessonId={currentLesson.id}
        onSuccess={() => {
          closeReinforcement();
          onFinish();
        }}
        onClose={closeReinforcement}
      />

      <LessonCompletionModal
        isOpen={showCompletionModal}
        correctCount={correctAnswerCount}
        totalCount={totalQuestionCount}
        lessonTitle={localizedLessonTitle}
        skill={completedSkill}
        mastery={currentLesson.requiresMastery}
        onReviewWithTutor={correctAnswerCount < totalQuestionCount ? () => setHelp('tutor') : undefined}
        onNextLesson={canOpenNextComputerLesson && nextLessonId && onStartLesson ? () => {
          useLessonStore.getState().resetLessonState();
          onStartLesson(nextLessonId);
        } : undefined}
        onProceedToNext={() => {
          useLessonStore.getState().resetLessonState();
          onFinish();
        }}
      />

      {help && <Modal isOpen onClose={() => setHelp(null)} title={help === 'tutor' ? t('lesson.lessonChat') : t('lesson.englishDictionary')}>
        {help === 'tutor' ? <TutorConversation compact
          conversation={[account?.id, currentLesson.courseId, currentLesson.id].join('/')}
          courseId={currentLesson.courseId} courseTitle={localizedCourseTitle} skillId={currentLesson.skillId}
          lessonId={currentLesson.id}
          topic={localizedLessonTitle} score={savedScore}
          questionId={interactiveQ?.id || undefined}
          questionPrompt={interactiveQ ? localizedQuestionText : undefined}
          questionSkillId={interactiveQ?.skillId}
          recentMistakes={recentMistakeHints}
          isDemoMode={isDemoMode}
          onSignIn={onSignIn} /> : <DictionaryLookup />}
      </Modal>}
    </div>
  );
};
