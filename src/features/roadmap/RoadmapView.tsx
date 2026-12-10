import { translate as t } from '@/core/locales/useTranslation';
import { useTranslation } from '@/core/locales/useTranslation';
import { Suspense, lazy, startTransition, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  Check,
  Clock,
  Compass,
  Layers,
  Lock,
  Mic,
  PenTool,
  Play,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  Zap,
} from 'lucide-react';
import { useCourseStore } from '@/app/store/useCourseStore';
import { useLearnerStore } from '@/app/store/useLearnerStore';
import { useRoadmapStore } from '@/app/store/useRoadmapStore';
import { resolveNextLearningLesson, resolveRoadmapNodeLessonId } from '@/app/router/lessonResolution';
import {
  ENGLISH_CEFR_LEVELS,
  ENGLISH_FLASHCARD_SRS_META,
  type EnglishFlashcardDeckModule,
  loadEnglishFlashcardDeck,
} from '@/app/curriculum/englishCatalog';
import type { LessonFlashcard } from '@/domain/entities/Lesson';
import { getLocalizedCourseTitle } from '@/domain/entities/Course';
import type { LearningPathNode } from '@/domain/entities/LearningPathNode';
import type { CefrLevelId, Question } from '@/domain/entities/Question';
import { isFlashcardDue } from '@/domain/personalization/FlashcardSrsEngine';
import { foundationLessons, hasStartedCourse, pendingFoundationLesson } from '@/domain/personalization/learningStart';
import { AdaptiveCycleEngine } from '@/domain/personalization/AdaptiveCycleEngine';
import { RecommendationEngine } from '@/domain/personalization/RecommendationEngine';
import { AdaptiveCyclePanel } from '@/features/adaptive/AdaptiveCyclePanel';
import { StudyPlanPreview } from '@/features/onboarding/StudyPlanPreview';
import { useStudyPlan } from '@/features/onboarding/useStudyPlan';
import { resolveRoadmapPracticeBaseNode } from '@/features/reinforcement/reinforcementNodeId';

type ReinforcementModalComponent =
  typeof import('@/features/reinforcement/ReinforcementModal')['ReinforcementModal'];
type FlashcardDeckComponent =
  typeof import('@/features/lesson/FlashcardDeck')['FlashcardDeck'];

let preloadedReinforcementModal: ReinforcementModalComponent | null = null;
let reinforcementModalPromise: Promise<{ default: ReinforcementModalComponent }> | null = null;
let preloadedFlashcardDeck: FlashcardDeckComponent | null = null;
let flashcardDeckComponentPromise: Promise<{ default: FlashcardDeckComponent }> | null = null;

function loadReinforcementModal(): Promise<{ default: ReinforcementModalComponent }> {
  reinforcementModalPromise ??= import('@/features/reinforcement/ReinforcementModal')
    .then((m) => {
      preloadedReinforcementModal = m.ReinforcementModal;
      return { default: m.ReinforcementModal };
    })
    .catch((err) => {
      reinforcementModalPromise = null;
      throw err;
    });
  return reinforcementModalPromise;
}

function loadFlashcardDeckComponent(): Promise<{ default: FlashcardDeckComponent }> {
  flashcardDeckComponentPromise ??= import('@/features/lesson/FlashcardDeck')
    .then((m) => {
      preloadedFlashcardDeck = m.FlashcardDeck;
      return { default: m.FlashcardDeck };
    })
    .catch((err) => {
      flashcardDeckComponentPromise = null;
      throw err;
    });
  return flashcardDeckComponentPromise;
}

const LazyReinforcementModal = lazy(loadReinforcementModal);
const LazyFlashcardDeck = lazy(loadFlashcardDeckComponent);

if (!import.meta.env.PROD && import.meta.env.VITEST) {
  void loadReinforcementModal();
  void loadFlashcardDeckComponent();
}
import { Badge } from '@/presentation/components/Badge';
import { Button } from '@/presentation/components/Button';
import { Card } from '@/presentation/components/Card';
import { PageHeader } from '@/presentation/components/PageHeader';
import { Progress } from '@/presentation/components/Progress';
import { SectionState } from '@/presentation/components/SectionState';

const filters = { get all() { return t('courses.all'); }, get active() { return t('path.openStages'); }, get completed() { return t('path.completed'); } } as const;

interface RoadmapViewProps {
  onStartLesson: (lessonId: string) => void;
  onOpenKnowledgeMap: () => void;
  onChooseCourse: () => void;
  onConfigure: () => void;
  onEditPlan?: () => void;
  onStartPlacement?: () => void;
}

export function RoadmapView({ onStartLesson, onOpenKnowledgeMap, onChooseCourse, onConfigure, onEditPlan, onStartPlacement }: RoadmapViewProps) {
  const { language, t } = useTranslation();
  const course = useCourseStore((state) => state.activeCourse);
  const skills = useCourseStore((state) => state.activeCourseSkills);
  const profile = useLearnerStore((state) => state.profile);
  const roadmap = useRoadmapStore((state) => state.roadmap);
  const error = useRoadmapStore((state) => state.error);
  const [filter, setFilter] = useState<keyof typeof filters>('all');
  const [practice, setPractice] = useState<{
    question: Question;
    lessonId: string;
    reinforcementNodeId?: string;
  } | null>(null);
  const [practiceLoading, setPracticeLoading] = useState<string | null>(null);
  const [practiceError, setPracticeError] = useState('');
  const [lockedNoticeNodeId, setLockedNoticeNodeId] = useState<string | null>(null);
  const [showSrsHub, setShowSrsHub] = useState(false);
  const [srsHubLoading, setSrsHubLoading] = useState(false);
  const [srsHubError, setSrsHubError] = useState('');
  const [srsHubSession, setSrsHubSession] = useState<{
    cards: LessonFlashcard[];
    startEmpty: boolean;
  }>({ cards: [], startEmpty: false });
  const [showDeferredCefrLevels, setShowDeferredCefrLevels] = useState(
    () => typeof window === 'undefined' || Boolean(import.meta.env.VITEST),
  );
  const flashcardDeckPromiseRef = useRef<Promise<EnglishFlashcardDeckModule> | null>(null);
  const srsHubOpenTokenRef = useRef(0);
  const practiceTokenRef = useRef(0);
  const courseId = course?.id;
  const activeCourseIdRef = useRef<string | undefined>(courseId);
  activeCourseIdRef.current = courseId;
  const isEnglishCourse = courseId === 'course_eng_01';
  const isComputerLiteracyCourse = courseId === 'course_computer_literacy_01';

  const loadFlashcardDeck = () => {
    flashcardDeckPromiseRef.current ??= loadEnglishFlashcardDeck().catch((err) => {
      flashcardDeckPromiseRef.current = null;
      throw err;
    });
    return flashcardDeckPromiseRef.current;
  };

  useEffect(() => {
    srsHubOpenTokenRef.current += 1;
    practiceTokenRef.current += 1;
    if (courseId) void useRoadmapStore.getState().loadRoadmap(courseId);
    setPractice(null);
    setPracticeLoading(null);
    setPracticeError('');
    setLockedNoticeNodeId(null);
    setShowSrsHub(false);
    setSrsHubLoading(false);
    setSrsHubError('');
    let cancelIdle: (() => void) | null = null;
    if (isEnglishCourse) {
      if (typeof window !== 'undefined' && typeof window.requestIdleCallback === 'function') {
        const idleId = window.requestIdleCallback(
          () => {
            void loadFlashcardDeck().catch(() => undefined);
          },
          { timeout: 5000 },
        );
        cancelIdle = () => window.cancelIdleCallback(idleId);
      } else {
        void loadFlashcardDeck().catch(() => undefined);
      }
    }
    return () => {
      cancelIdle?.();
      srsHubOpenTokenRef.current += 1;
      practiceTokenRef.current += 1;
    };
  }, [courseId, isEnglishCourse]);

  useEffect(() => {
    if (!isEnglishCourse || showDeferredCefrLevels) return;
    if (typeof window === 'undefined' || typeof window.requestAnimationFrame !== 'function') {
      setShowDeferredCefrLevels(true);
      return;
    }
    let raf2 = 0;
    const raf1 = window.requestAnimationFrame(() => {
      raf2 = window.requestAnimationFrame(() => {
        startTransition(() => setShowDeferredCefrLevels(true));
      });
    });
    return () => {
      window.cancelAnimationFrame(raf1);
      if (raf2) window.cancelAnimationFrame(raf2);
    };
  }, [isEnglishCourse, showDeferredCefrLevels]);

  const path = roadmap?.courseId === courseId ? roadmap : null;
  const nodes = useMemo(() => path?.nodes ?? [], [path?.nodes]);
  const topics = useMemo(() => nodes.filter((node) => !node.isReinforcement && !node.isOptional), [nodes]);
  const policy = useMemo(() => topics.find((node) => node.mastery), [topics]);
  const completed = useMemo(() => topics.filter((node) => node.status === 'completed').length, [topics]);
  const lesson = useMemo(() => resolveNextLearningLesson(course, profile, path), [course, profile, path]);
  const foundation = useMemo(() => pendingFoundationLesson(course, profile), [course, profile]);
  const foundationPath = useMemo(() => (course ? foundationLessons(course) : []), [course]);
  const ready = Boolean(course && hasStartedCourse(course, profile));
  const foundationCompleted = useMemo(
    () => foundationPath.filter((id) => profile?.completedLessonIds.includes(id)).length,
    [foundationPath, profile?.completedLessonIds],
  );
  const minutes = profile?.dailyMinutes ?? 15;
  const level = courseId && ready ? profile?.courseLevels?.[courseId] ?? 'intermediate' : null;
  const studyPlan = useStudyPlan(course, profile, path, level, profile?.goal ?? 'mastery', minutes);
  const plannedNext = studyPlan.sessions[0]?.items[0];
  const nextPlanId = !foundation && plannedNext?.ready ? plannedNext.id : null;
  const shown = useMemo(
    () =>
      nodes.filter((node) =>
        filter === 'all' ||
        (filter === 'active'
          ? node.status !== 'locked' && (node.status !== 'completed' || node.mastery?.reviewDue)
          : node.status === 'completed'),
      ),
    [nodes, filter],
  );
  const courseScores = useMemo(
    () => (courseId ? profile?.scoresByCourse[courseId] ?? {} : {}),
    [courseId, profile?.scoresByCourse],
  );
  const adaptiveCycle = useMemo(
    () =>
      path
        ? AdaptiveCycleEngine.evaluateCycle({
            course,
            profile,
            skills,
            skillScores: courseScores,
            roadmap: path,
            locale: language,
          })
        : null,
    [course, profile, skills, courseScores, path, language],
  );
  const adaptiveRec = useMemo(
    () =>
      path
        ? RecommendationEngine.generateRecommendation(courseId ?? '', skills, courseScores, path, profile, language)
        : null,
    [courseId, skills, courseScores, path, profile, language],
  );

  const englishSrsMap = useMemo(
    () => (isEnglishCourse ? (profile?.flashcardSrsByCourse?.['course_eng_01'] ?? {}) : {}),
    [isEnglishCourse, profile?.flashcardSrsByCourse],
  );

  const unlockedEnglishFlashcards = useMemo(() => {
    if (!isEnglishCourse) return [];
    const unlockedLessonIds = new Set<string>([
      'lesson_eng_starter',
      'lesson_eng_foundation_02',
      ...nodes
        .filter((n) => n.status !== 'locked' && n.targetLessonId)
        .map((n) => n.targetLessonId as string),
      ...(profile?.completedLessonIds ?? []),
    ]);
    const pool = ENGLISH_FLASHCARD_SRS_META.filter((entry) => unlockedLessonIds.has(entry.lessonId));
    return pool.length > 0 ? pool : ENGLISH_FLASHCARD_SRS_META;
  }, [isEnglishCourse, nodes, profile?.completedLessonIds]);

  const dueEnglishFlashcards = useMemo(() => {
    const due = unlockedEnglishFlashcards.filter((entry) => isFlashcardDue(englishSrsMap[entry.id]));
    const rank = (cardId: string): number => {
      const entry = englishSrsMap[cardId];
      if (entry?.status === 'need_practice') return 0;
      if (entry) return 1;
      return 2;
    };
    return due.sort((a, b) => {
      const ra = rank(a.id);
      const rb = rank(b.id);
      if (ra !== rb) return ra - rb;
      if (ra === 1) {
        return Date.parse(englishSrsMap[a.id]?.nextReviewAt ?? '') - Date.parse(englishSrsMap[b.id]?.nextReviewAt ?? '');
      }
      return 0;
    });
  }, [unlockedEnglishFlashcards, englishSrsMap]);

  const handleToggleSrsHub = async () => {
    if (showSrsHub) {
      srsHubOpenTokenRef.current += 1;
      setShowSrsHub(false);
      setSrsHubLoading(false);
      return;
    }
    const token = ++srsHubOpenTokenRef.current;
    setSrsHubLoading(true);
    setSrsHubError('');
    try {
      const [{ ENGLISH_FLASHCARD_BY_ID }] = await Promise.all([
        loadFlashcardDeck(),
        loadFlashcardDeckComponent(),
      ]);
      if (srsHubOpenTokenRef.current !== token) return;
      const hasDue = dueEnglishFlashcards.length > 0;
      const orderedMeta = hasDue ? dueEnglishFlashcards : unlockedEnglishFlashcards;
      const cards = orderedMeta
        .map((entry) => ENGLISH_FLASHCARD_BY_ID[entry.id])
        .filter((card): card is LessonFlashcard => Boolean(card));
      setSrsHubSession({
        cards,
        startEmpty: !hasDue,
      });
      setShowSrsHub(true);
    } catch {
      flashcardDeckPromiseRef.current = null;
      if (srsHubOpenTokenRef.current === token) {
        setSrsHubError(t('path.exerciseFailed'));
      }
    } finally {
      if (srsHubOpenTokenRef.current === token) {
        setSrsHubLoading(false);
      }
    }
  };

  const loadPractice = async (node: LearningPathNode) => {
    const token = ++practiceTokenRef.current;
    setPracticeLoading(node.id);
    setPracticeError('');
    try {
      const baseNode = resolveRoadmapPracticeBaseNode(nodes, node);
      const targetLessonId = node.targetLessonId || baseNode?.targetLessonId;
      const [linked] = await Promise.all([
        useRoadmapStore
          .getState()
          .resolvePracticeLesson(node.courseId, node.skillId, targetLessonId),
        loadReinforcementModal(),
      ]);
      if (
        practiceTokenRef.current !== token ||
        activeCourseIdRef.current !== node.courseId ||
        useCourseStore.getState().activeCourse?.id !== node.courseId
      ) {
        return;
      }
      if (
        !linked ||
        linked.courseId !== node.courseId ||
        !linked.reinforcementExercise ||
        linked.reinforcementExercise.courseId !== node.courseId ||
        (linked.id !== targetLessonId &&
          linked.skillId !== node.skillId &&
          linked.reinforcementExercise.skillId !== node.skillId)
      ) {
        throw new Error(t('path.noExercise'));
      }
      setPractice({
        question: linked.reinforcementExercise,
        lessonId: linked.id,
        reinforcementNodeId: node.isReinforcement
          ? node.id
          : baseNode
          ? baseNode.id.startsWith('reinf_')
            ? baseNode.id
            : `reinf_${baseNode.id}`
          : undefined,
      });
    } catch {
      if (
        practiceTokenRef.current === token &&
        activeCourseIdRef.current === node.courseId &&
        useCourseStore.getState().activeCourse?.id === node.courseId
      ) {
        setPracticeError(t('path.exerciseFailed'));
      }
    } finally {
      if (practiceTokenRef.current === token) {
        setPracticeLoading(null);
      }
    }
  };

  const renderNodeCard = (node: LearningPathNode, index: number) => {
    const locked = node.status === 'locked';
    const done = node.status === 'completed';
    const isActive = path ? node.id === path.activeNodeId : false;
    const target = resolveRoadmapNodeLessonId(node);
    const Icon = locked
      ? Lock
      : done
      ? Check
      : node.isReinforcement
      ? Sparkles
      : node.nodeKind === 'level_assessment' || node.nodeKind === 'unit_checkpoint'
      ? Award
      : node.taskKind === 'speaking_prompt'
      ? Mic
      : node.taskKind === 'writing_prompt'
      ? PenTool
      : BookOpen;

    const localizedNodeTitle = (language === 'ru' && node.titleRu) ? node.titleRu : node.title;
    const localizedNodeDesc = (language === 'ru' && node.descriptionRu) ? node.descriptionRu : node.description;
    const localizedCanDo = (language === 'ru' && node.canDoObjectiveRu) ? node.canDoObjectiveRu : node.canDoObjective;
    const prerequisites = node.prerequisites.flatMap((id) => {
      const previous = nodes.find((item) => item.id === id);
      if (!previous) return [];
      return [(language === 'ru' && previous.titleRu) ? previous.titleRu : previous.title];
    });

    const iconBoxTone = done
      ? 'bg-[var(--status-emerald-bg)] text-[var(--status-emerald-fg)]'
      : locked
      ? 'bg-sand text-slatefine'
      : node.isReinforcement
      ? 'bg-[var(--status-amber-bg)] text-[var(--status-amber-fg)]'
      : 'bg-[var(--status-blue-bg)] text-[var(--status-blue-fg)]';

    const showLockNotice = locked && lockedNoticeNodeId === node.id;
    const isCheckpointNode = node.nodeKind === 'unit_checkpoint' || node.nodeKind === 'level_assessment';
    const actionLabel = done || node.mastery?.state === 'needs_review'
      ? t('path.review')
      : isCheckpointNode
      ? t('path.startCheckpoint')
      : t('path.startLesson');

    return (
      <li
        key={node.id}
        data-node-id={node.id}
        data-node-kind={node.nodeKind ?? 'lesson'}
        data-has-rich-exercise={node.hasRichExercise ? 'true' : undefined}
        data-task-kind={node.taskKind ?? 'standard'}
        aria-current={isActive ? 'step' : undefined}
        style={{ animationDelay: `${index * 60}ms` }}
        className="fade-up"
      >
        <span
          className={
            'timeline-marker ' +
            (isActive
              ? 'timeline-current'
              : done
              ? 'timeline-done'
              : '')
          }
        >
          <Icon aria-hidden="true" className="size-4" />
        </span>
        <Card
          onClick={locked ? () => setLockedNoticeNodeId(node.id) : undefined}
          className={
            'edtech-card-hover flex min-w-0 flex-col justify-between gap-4 ' +
            (isActive ? 'ring-2 ring-brand/30 border-brand' : '') +
            (locked ? ' cursor-pointer' : '')
          }
          padding="md"
        >
          {/* (a) Top: Icon Container + Status Badge + Kind Badge */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className={`grid size-10 shrink-0 place-items-center rounded-xl ${iconBoxTone}`}>
                <Icon aria-hidden="true" className="size-5" />
              </span>
              <Badge
                variant={node.mastery?.reviewDue ? 'amber' : done ? 'emerald' : locked ? 'slate' :
                  node.status === 'reinforcement' || node.isReinforcement ? 'amber' : 'indigo'}
                size="sm"
              >
                {locked
                  ? t('path.locked')
                  : node.mastery?.reviewDue
                  ? t('path.scheduledReview')
                  : done
                  ? t(node.mastery ? 'path.mastered' : 'path.completed')
                  : node.mastery?.state === 'needs_review'
                  ? t('path.needsReview')
                  : node.isReinforcement
                  ? t('path.reinforce')
                  : isActive
                  ? t('lesson.nextStep')
                  : t('path.available')}
              </Badge>
              {node.nodeKind === 'unit_checkpoint' && (
                <Badge variant="amber" size="sm">{t('path.unitCheckpoint')}</Badge>
              )}
              {node.nodeKind === 'level_assessment' && (
                <Badge variant="purple" size="sm">{t('path.levelAssessment')}</Badge>
              )}
              {!locked && !done && !node.isReinforcement && node.routeStrategy === 'targeted_practice' && (
                <Badge variant="amber" size="sm">{t('path.targetedPracticeBadge')}</Badge>
              )}
              {!locked && !done && node.isPlacementRecommended && (
                <Badge variant="teal" size="sm">{t('path.placementRecommendedBadge')}</Badge>
              )}
              {node.taskKind === 'speaking_prompt' && (
                <Badge variant="teal" size="sm">Speaking</Badge>
              )}
              {node.taskKind === 'writing_prompt' && (
                <Badge variant="teal" size="sm">Writing</Badge>
              )}
            </div>
            {node.isOptional && <Badge variant="slate" size="sm">{t('path.optionalChallenge')}</Badge>}
          </div>

          {/* (b) Middle: Title, Can-Do, Description & Progress */}
          <div className="min-w-0 space-y-2">
            <h3 className="heading break-words text-lg font-extrabold">{localizedNodeTitle}</h3>
            {localizedCanDo && (
              <p className="text-xs font-semibold text-brand-dark">
                {t('path.canDoLabel')}: {localizedCanDo}
              </p>
            )}
            {localizedNodeDesc && (
              <p className="line-clamp-2 text-sm leading-relaxed text-slatefine">{localizedNodeDesc}</p>
            )}
            {!node.mastery && (isActive || node.isReinforcement || node.routeStrategy === 'targeted_practice') && (
              <div className="rounded-xl border border-brand/25 bg-sand/70 px-3 py-2 text-xs leading-relaxed text-graphite">
                <span className="font-extrabold text-brand-dark">{t('adaptive.xaiEyebrow')}: </span>
                <span>
                  {node.isReinforcement
                    ? adaptiveRec?.reason || localizedNodeDesc
                    : node.routeStrategy === 'targeted_practice' && !done
                    ? t('path.targetedPracticeHint', { score: node.score ?? 50 })
                    : adaptiveCycle?.loopUpdateSummary || localizedNodeDesc}
                </span>
              </div>
            )}
            {node.mastery && !locked && (
              <p className="text-xs font-semibold text-slatefine">
                {node.mastery.correct}/{node.mastery.requiredItems} {t('path.masteryEvidence')}
                {' · '}{node.mastery.passedCheckpoints}/{node.mastery.requiredCheckpoints} {t('path.masteryCheckpoints')}
              </p>
            )}
            {node.score != null && (
              <div className="max-w-md pt-1">
                <Progress
                  value={node.score}
                  size="sm"
                  tone={node.score >= 80 ? 'emerald' : 'indigo'}
                  ariaLabel={`${localizedNodeTitle} ${t('tutor.mastery')}`}
                />
              </div>
            )}
            {locked && prerequisites.length > 0 && (
              <p className="text-xs font-medium text-slatefine">{t('path.prerequisite')}{' '}{prerequisites.join(', ')}</p>
            )}
            {showLockNotice && (
              <p
                role="status"
                aria-live="polite"
                className="rounded-xl border border-amber/30 bg-amber/15 px-3 py-2 text-xs font-semibold text-ink"
              >
                {t('path.lockedInlineNotice', {
                  prerequisites: prerequisites.join(', ') || t('path.locked'),
                })}
              </p>
            )}
          </div>

          {/* (c) Bottom: Meta Data & Action Button */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-hairline pt-3">
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs font-bold text-slatefine">
              <span className="inline-flex items-center gap-1">
                <Clock aria-hidden="true" className="size-3.5 text-brand" />
                {node.estimatedMinutes}{' '}{t('courses.minutes')}</span>
              {!done && !locked && <span className="inline-flex items-center gap-1 text-[var(--status-amber-fg)]">
                <Zap aria-hidden="true" className="size-3.5" />
                +20 XP
              </span>}
              {node.score != null && <span>{t('tutor.mastery')}{' '}{node.score}%</span>}
            </p>

            {locked ? (
              <Button
                size="sm"
                variant="outline"
                aria-expanded={showLockNotice}
                onClick={(event) => {
                  event.stopPropagation();
                  setLockedNoticeNodeId((prev) => (prev === node.id ? null : node.id));
                }}
                leftIcon={<Lock aria-hidden="true" className="size-3.5" />}
                className="min-h-11 opacity-85"
              >
                {t('path.lockedNoticeTrigger')}
              </Button>
            ) : (
              <div>
                {node.isReinforcement && !done ? (
                  <Button
                    size="sm"
                    variant="outline"
                    isLoading={practiceLoading === node.id}
                    disabled={practiceLoading !== null}
                    onClick={() => void loadPractice(node)}
                    className="min-h-11"
                  >{t('path.startExercise')}</Button>
                ) : target ? (
                  <Button
                    size="sm"
                    variant={done ? 'outline' : 'primary'}
                    onClick={() => {
                      useRoadmapStore.getState().selectNode(node);
                      onStartLesson(target);
                    }}
                    leftIcon={<Play aria-hidden="true" className="size-4" />}
                    className="min-h-11"
                  >
                    {actionLabel}
                  </Button>
                ) : (
                  !done && <p className="text-xs text-slatefine">{t('path.noLesson')}</p>
                )}
              </div>
            )}
          </div>
        </Card>
      </li>
    );
  };

  const renderEnglishGroupedRoadmap = () => {
    const completedNodeIds = new Set(
      nodes.filter((n) => n.status === 'completed').map((n) => n.id),
    );
    return (
      <div className="space-y-6">
        {ENGLISH_CEFR_LEVELS.map((levelMeta, levelIdx) => {
          const levelId: CefrLevelId = levelMeta.cefrLevel;
          const levelTitle = language === 'ru' ? levelMeta.titleRu : levelMeta.titleUz;
          const levelTitleClean = levelTitle.replace(new RegExp(`^${levelId}\\s*[—-]\\s*`), '');
          const levelCanDos = language === 'ru' ? levelMeta.canDoObjectivesRu : levelMeta.canDoObjectivesUz;
          const levelNodes = shown.filter((node) => (node.cefrLevel ?? 'A1') === levelId);
          const allLevelTopics = topics.filter((node) => (node.cefrLevel ?? 'A1') === levelId);
          const levelDoneCount = allLevelTopics.filter((n) => n.status === 'completed').length;
          const isA1 = levelId === 'A1';
          const prevLevelMeta = levelIdx > 0 ? ENGLISH_CEFR_LEVELS[levelIdx - 1] : undefined;
          const prevLevel = prevLevelMeta?.cefrLevel ?? 'A1';
          const requiredExitIds =
            levelMeta.prerequisites.length > 0
              ? levelMeta.prerequisites
              : prevLevelMeta?.exitAssessmentNodeId
              ? [prevLevelMeta.exitAssessmentNodeId]
              : [];
          const hasUnlockedTopic = allLevelTopics.some((n) => n.status !== 'locked');
          const hasPlacementRecommendedTopic = allLevelTopics.some((n) => n.isPlacementRecommended);
          const isDeferredLevel =
            (levelId === 'B2' || levelId === 'C1' || levelId === 'C2') && allLevelTopics.length === 0;
          const isLockedLevel =
            !isA1 &&
            !hasUnlockedTopic &&
            (allLevelTopics.length === 0 ||
              requiredExitIds.length === 0 ||
              !requiredExitIds.every((id) => completedNodeIds.has(id)));

          if (filter !== 'all' && levelNodes.length === 0 && !isA1) {
            return null;
          }
          if (!isA1 && filter === 'all' && !showDeferredCefrLevels) {
            return null;
          }

          return (
            <section
              key={levelId}
              data-cefr-level={levelId}
              aria-labelledby={`cefr-heading-${levelId}`}
              className="min-w-0 space-y-4"
            >
              {/* Level Header Card — NOTE: keep other CEFR level codes OUT of <h*> tags! */}
              <div className="edtech-card min-w-0 space-y-3 border border-hairline bg-paper p-5 sm:p-6">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="highlight">{t('path.levelBadge', { level: levelId })}</span>
                    <Badge variant={isLockedLevel ? 'slate' : levelDoneCount === allLevelTopics.length && allLevelTopics.length > 0 ? 'emerald' : 'indigo'} size="sm">
                      {isLockedLevel ? t('path.locked') : t('path.available')}
                    </Badge>
                    {hasPlacementRecommendedTopic && (
                      <Badge variant="teal" size="sm">{t('path.placementRecommendedBadge')}</Badge>
                    )}
                    {isDeferredLevel && (
                      <Badge variant="amber" size="sm">{t('path.deferredStageBadge')}</Badge>
                    )}
                  </div>
                  {allLevelTopics.length > 0 && (
                    <span className="text-xs font-bold text-slatefine">
                      {levelDoneCount} / {allLevelTopics.length} {t('path.topicsDone')}
                    </span>
                  )}
                </div>

                <h2 id={`cefr-heading-${levelId}`} className="heading break-words text-xl font-extrabold sm:text-2xl">
                  {levelId} — <span className="heading-accent">{levelTitleClean}</span>
                </h2>

                {levelCanDos.length > 0 && (
                  <ul className="space-y-1 text-xs leading-relaxed text-graphite sm:text-sm">
                    {levelCanDos.slice(0, 2).map((obj, idx) => (
                      <li key={idx} className="flex items-start gap-2">
                        <Check aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-mint" />
                        <span>{obj}</span>
                      </li>
                    ))}
                  </ul>
                )}

                {isLockedLevel && (
                  <p className="rounded-xl border border-hairline bg-sand px-3 py-2 text-xs font-semibold text-slatefine">
                    {t('path.prerequisite')} {prevLevel}
                  </p>
                )}

                {isDeferredLevel && (
                  <p className="rounded-xl border border-amber/30 bg-amber/10 px-3 py-2 text-xs font-semibold text-ink">
                    {t('path.deferredStageNotice')}
                  </p>
                )}

                {allLevelTopics.length > 0 && (
                  <Progress
                    value={(100 * levelDoneCount) / allLevelTopics.length}
                    tone={levelDoneCount === allLevelTopics.length ? 'emerald' : 'indigo'}
                    size="sm"
                    ariaLabel={`${levelId} ${t('path.stageProgress')}`}
                  />
                )}
              </div>

              {/* Modules inside this level */}
              <div className="space-y-4">
                {levelMeta.modules.map((mod) => {
                  const modTitle = language === 'ru' ? mod.titleRu : mod.titleUz;
                  const modCanDo = language === 'ru' ? mod.canDoObjectiveRu : mod.canDoObjectiveUz;
                  const modNodes = levelNodes.filter((n) => n.moduleId === mod.id);
                  const modTopics = allLevelTopics.filter((n) => n.moduleId === mod.id);
                  const modDone = modTopics.filter((n) => n.status === 'completed').length;
                  const modPct = modTopics.length > 0 ? Math.round((100 * modDone) / modTopics.length) : 0;

                  if (modTopics.length > 0 && filter !== 'all' && modNodes.length === 0) {
                    return null;
                  }

                  return (
                    <div
                      key={mod.id}
                      className="edtech-card min-w-0 space-y-4 rounded-[22px] border border-hairline bg-paper p-4 sm:p-6"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="highlight">{t('path.moduleNumber', { order: mod.order })}</span>
                        {modTopics.length > 0 ? (
                          <Badge variant={modDone === modTopics.length ? 'emerald' : 'slate'} size="sm">
                            {modDone} / {modTopics.length}
                          </Badge>
                        ) : (
                          <Badge variant="slate" size="sm">{t('path.locked')}</Badge>
                        )}
                      </div>

                      <div className="min-w-0 space-y-1.5">
                        <p className="heading break-words text-base font-extrabold sm:text-lg">{modTitle}</p>
                        <p className="text-xs font-medium leading-relaxed text-slatefine sm:text-sm">
                          <span className="font-bold text-brand-dark">{t('path.canDoLabel')}: </span>
                          {modCanDo}
                        </p>
                      </div>

                      {modTopics.length > 0 ? (
                        <>
                          <Progress
                            value={modPct}
                            tone={modPct === 100 ? 'emerald' : 'indigo'}
                            size="sm"
                            ariaLabel={`${modTitle} ${t('path.progress')}`}
                          />
                          <ol className="learning-timeline">
                            {modNodes.map((node, idx) => renderNodeCard(node, idx))}
                          </ol>
                        </>
                      ) : (
                        <div className="space-y-2 rounded-xl border border-hairline bg-canvas p-3.5 text-xs text-slatefine">
                          <p className="font-bold text-graphite">{t('path.cefrPlannedScope')}</p>
                          <div className="flex flex-wrap gap-1.5">
                            {mod.grammarScope.slice(0, 2).map((item) => (
                              <span key={item} className="rounded-full border border-hairline bg-paper px-2.5 py-1 font-medium text-ink">
                                {item}
                              </span>
                            ))}
                            {mod.vocabularyThemes.slice(0, 2).map((item) => (
                              <span key={item} className="rounded-full border border-hairline bg-sand px-2.5 py-1 font-medium text-graphite">
                                {item}
                              </span>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </section>
          );
        })}

        <p className="flex items-start gap-2 rounded-2xl border border-hairline bg-paper px-4 py-3 text-xs leading-relaxed text-slatefine">
          <ShieldCheck aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-brand" />
          <span>{t('path.cefrDisclaimer')}</span>
        </p>
      </div>
    );
  };

  const renderComputerLiteracyRoadmap = () => {
    const groups = new Map<string, { title: string; nodes: typeof shown; all: typeof topics }>();
    for (const node of nodes) {
      if (node.isReinforcement) continue;
      const key = node.moduleId ?? node.id;
      const group = groups.get(key) ?? { title: node.moduleTitle ?? node.title, nodes: [], all: [] };
      group.all.push(node);
      groups.set(key, group);
    }
    for (const node of shown) {
      if (node.isReinforcement) continue;
      const key = node.moduleId ?? node.id;
      const group = groups.get(key);
      if (group) group.nodes.push(node);
    }
    return (
      <div className="space-y-5">
        {[...groups.entries()].map(([moduleId, group], moduleIndex) => {
          const doneCount = group.all.filter((node) => node.status === 'completed').length;
          if (filter !== 'all' && group.nodes.length === 0) return null;
          return (
            <section key={moduleId} aria-labelledby={`${moduleId}-heading`} className="space-y-3 rounded-2xl border border-hairline bg-paper p-4 sm:p-5">
              <header className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-xs font-semibold text-slatefine">{language === 'ru' ? 'Модуль' : 'Modul'} {moduleIndex + 1}</p>
                  <h2 id={`${moduleId}-heading`} className="break-words text-lg font-bold text-ink">{group.title}</h2>
                </div>
                <span className="text-sm font-semibold text-slatefine">{doneCount}/{group.all.length}</span>
              </header>
              <Progress value={group.all.length ? (100 * doneCount) / group.all.length : 0} size="sm" tone={doneCount === group.all.length ? 'emerald' : 'indigo'} ariaLabel={`${group.title} ${t('path.progress')}`} />
              <ol className="learning-timeline">{group.nodes.map((node, index) => renderNodeCard(node, index))}</ol>
            </section>
          );
        })}
      </div>
    );
  };

  return (
    <div className="learning-page space-y-6 sm:space-y-8">
      <PageHeader
        eyebrow={course ? getLocalizedCourseTitle(course, language) : t('path.curriculum')}
        title={t('path.title')}
        highlightWord={t('path.highlight')}
        description={t('path.description')}
        action={
          ready && (
            <div className="flex flex-wrap gap-2">
              <Button
                variant="outline"
                leftIcon={<SlidersHorizontal aria-hidden="true" className="size-4 text-brand" />}
                onClick={onEditPlan ?? onConfigure}
                className="min-h-11"
              >{t('studyPlan.edit')}</Button>
              <Button
                variant="outline"
                leftIcon={<Compass aria-hidden="true" className="size-4 text-brand" />}
                onClick={onOpenKnowledgeMap}
                className="min-h-11"
              >{t('path.map')}</Button>
            </div>
          )
        }
      />

      {ready && (
        <nav
          aria-label={t('path.viewSwitcher')}
          className="inline-flex w-full max-w-md rounded-2xl border border-hairline bg-paper p-1 shadow-2xs"
        >
          <button
            type="button"
            aria-current="page"
            className="min-h-11 flex-1 cursor-pointer rounded-xl bg-[var(--cta-primary)] px-4 py-2 text-xs font-extrabold text-white shadow-xs transition-colors sm:text-sm"
          >
            {t('path.path')}
          </button>
          <button
            type="button"
            onClick={onOpenKnowledgeMap}
            className="min-h-11 flex-1 cursor-pointer rounded-xl px-4 py-2 text-xs font-bold text-slatefine transition-colors hover:bg-sand hover:text-ink sm:text-sm"
          >
            {t('path.map')}
          </button>
        </nav>
      )}

      {ready && (path || foundation) && (
        <StudyPlanPreview
          wide
          sessions={studyPlan.sessions}
          minutes={minutes}
          status={studyPlan.loading ? 'loading' : studyPlan.unavailable ? 'unavailable' : 'empty'}
          action={nextPlanId ? { label: t('courses.continue'), run: () => onStartLesson(nextPlanId) } : undefined}
        />
      )}

      {!course ? (
        <Card className="space-y-4">
          <SectionState title={t('courses.chooseFirst')} />
          <Button onClick={onChooseCourse}>{t('courses.subjects')}</Button>
        </Card>
      ) : !ready ? (
        <Card className="space-y-4">
          <span className="highlight">{t('path.setup')}</span>
          <h2 className="heading text-xl font-extrabold">{t('path.where')}</h2>
          <p className="text-sm text-slatefine">{t('path.levelDescription')}</p>
          <Button onClick={onConfigure}>{t('path.start')}</Button>
        </Card>
      ) : foundation ? (
        <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]">
          <section className="min-w-0 space-y-4" aria-labelledby="foundation-title">
            <div>
              <span className="highlight mb-2">{t('path.foundation')}</span>
              <h2 id="foundation-title" className="heading text-2xl font-extrabold">{t('courses.beginner')}{' '}<span className="heading-accent">{t('path.lessons')}</span>
              </h2>
            </div>
            <ol className="learning-timeline">
              {foundationPath.map((id, index) => {
                const done = profile?.completedLessonIds.includes(id) ?? false;
                const current = id === foundation;
                const entry = studyPlan.foundation.find((item) => item.id === id) ?? topics.find((node) => node.targetLessonId === id);
                return (
                  <li key={id} aria-current={current ? 'step' : undefined} style={{ animationDelay: `${index * 80}ms` }} className="fade-up">
                    <span className={'timeline-marker ' + (current ? 'timeline-current' : done ? 'timeline-done' : '')}>
                      {done ? <Check aria-hidden="true" className="size-4" /> : index + 1}
                    </span>
                    <Card
                      className={'edtech-card-hover flex min-w-0 flex-wrap items-center justify-between gap-4 ' + (current ? 'ring-2 ring-brand/30 border-brand' : '')}
                      padding="sm"
                    >
                      <div className="space-y-1">
                        <Badge variant={done ? 'emerald' : current ? 'indigo' : 'slate'} size="sm">
                          {done ? t('path.completed') : current ? t('path.nextLesson') : t('path.nextStage')}
                        </Badge>
                        <h3 className="heading text-base font-extrabold">{entry ? (language === 'ru' ? entry.titleRu ?? entry.title : entry.title) : `${index + 1}${t('path.foundationNumber')}`}</h3>
                      </div>
                      {(current || done) && (
                        <Button variant={current ? 'primary' : 'outline'} size="sm" onClick={() => onStartLesson(id)}>
                          {current ? t('path.openFoundation') : t('path.review')}
                        </Button>
                      )}
                    </Card>
                  </li>
                );
              })}
            </ol>
          </section>
          <Card className="fade-up stagger-2 space-y-3" padding="md">
            <span className="highlight">{t('path.progress')}</span>
            <h2 className="heading text-lg font-extrabold">{t('path.result')}</h2>
            <p className="text-sm text-slatefine">
              {foundationCompleted} / {foundationPath.length}{t('path.lessonsDone')}</p>
            <Progress value={(100 * foundationCompleted) / foundationPath.length} tone="emerald" ariaLabel={t('path.foundationProgress')} />
            {isEnglishCourse && onStartPlacement && (
              <Button variant="outline" size="sm" onClick={onStartPlacement} className="min-h-11 w-full">
                {t('path.takePlacementFromFoundation')}
              </Button>
            )}
          </Card>
        </div>
      ) : error && !path ? (
        <SectionState
          kind="error"
          title={t('path.failed')}
          description={error}
          onRetry={() => void useRoadmapStore.getState().loadRoadmap(course.id)}
        />
      ) : !path ? (
        <SectionState kind="loading" title={t('path.loading')} />
      ) : (
        <>
          <section className="learning-hero grid items-center gap-5 rounded-3xl p-6 sm:grid-cols-[minmax(0,1fr)_auto] sm:p-8">
            <div className="min-w-0 space-y-2.5">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-bold text-indigo-100">
                <Sparkles aria-hidden="true" className="size-3.5 text-sky-300" />
                {isEnglishCourse ? t('path.cefrLevelsEyebrow') : t('path.yourPlan')}
              </span>
              <h2 className="font-display text-2xl font-extrabold sm:text-3xl">
                {completed} / {topics.length} {t(policy ? 'path.masteredTopics' : 'path.topicsDone')}</h2>
              {topics.length > 0 && (
                <Progress
                  value={(100 * completed) / topics.length}
                  tone="cyan"
                  size="sm"
                  className="max-w-sm"
                  ariaLabel={t('path.stageProgress')}
                />
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {isEnglishCourse && (
                <Button
                  variant="outline"
                  aria-expanded={showSrsHub}
                  disabled={srsHubLoading}
                  isLoading={srsHubLoading}
                  leftIcon={<Layers aria-hidden="true" className="size-4" />}
                  className="min-h-11 w-fit border-white/60 bg-white/15 text-white hover:bg-white/25"
                  onMouseEnter={() => {
                    void loadFlashcardDeck().catch(() => undefined);
                    void loadFlashcardDeckComponent().catch(() => undefined);
                  }}
                  onFocus={() => {
                    void loadFlashcardDeck().catch(() => undefined);
                    void loadFlashcardDeckComponent().catch(() => undefined);
                  }}
                  onClick={() => void handleToggleSrsHub()}
                >
                  {t('path.srsHubButton')} ({dueEnglishFlashcards.length})
                </Button>
              )}
              {lesson && !nextPlanId && (
                <Button
                  variant="outline"
                  className="min-h-11 w-fit border-white bg-white text-[#4338CA] hover:bg-indigo-50"
                  onClick={() => onStartLesson(lesson)}
                  rightIcon={<ArrowRight aria-hidden="true" className="size-4" />}
                >{t('courses.continue')}</Button>
              )}
            </div>
          </section>

          {isEnglishCourse && srsHubError && (
            <p role="alert" className="rounded-2xl border border-coral/25 bg-coral/10 p-3.5 text-sm text-ink">
              {srsHubError}
            </p>
          )}

          {isEnglishCourse && showSrsHub && (
            <section
              aria-label={t('path.srsHubTitle')}
              className="edtech-card min-w-0 space-y-4 border border-hairline bg-paper p-5 sm:p-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="space-y-1">
                  <span className="highlight">{t('path.srsDueCount', { count: dueEnglishFlashcards.length })}</span>
                  <h2 className="heading text-lg font-extrabold sm:text-xl">{t('path.srsHubTitle')}</h2>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    srsHubOpenTokenRef.current += 1;
                    setShowSrsHub(false);
                    setSrsHubLoading(false);
                  }}
                  className="min-h-11"
                >
                  {t('path.srsCloseHub')}
                </Button>
              </div>
              {(() => {
                const FlashcardDeckComp = preloadedFlashcardDeck ?? LazyFlashcardDeck;
                return (
                  <Suspense fallback={<p role="status" className="py-4 text-sm text-slatefine">{t('shell.pageLoading')}</p>}>
                    <FlashcardDeckComp
                      cards={srsHubSession.cards}
                      srsMap={englishSrsMap}
                      startEmptyWhenAllDone={srsHubSession.startEmpty}
                      onRateCard={(cardId, rating, intervalsDays) => {
                        void useLearnerStore
                          .getState()
                          .recordFlashcardSrs('course_eng_01', cardId, rating, intervalsDays);
                      }}
                    />
                  </Suspense>
                );
              })()}
            </section>
          )}

          {policy?.mastery && (
            <p className="text-sm font-medium leading-relaxed text-slatefine">
              {t('path.masteryPolicy', { items: policy.mastery.requiredItems, score: policy.requiredScore })}
            </p>
          )}

          {adaptiveCycle && adaptiveRec && (
            <AdaptiveCyclePanel
              compact
              cycle={adaptiveCycle}
              factors={adaptiveRec.explainableFactors ?? []}
              dailyTasks={adaptiveRec.dailyMicroTasks ?? []}
              onStepAction={(stepKey) => {
                if (stepKey === 'profile') onOpenKnowledgeMap();
                else if (stepKey === 'diagnostic') onConfigure();
                else if (stepKey === 'practice' && lesson) onStartLesson(lesson);
              }}
            />
          )}

          <div role="group" aria-label={t('path.filter')} className="fade-up stagger-2 flex flex-wrap gap-2">
            {(Object.keys(filters) as (keyof typeof filters)[]).map((key) => (
              <Button
                key={key}
                variant={filter === key ? 'primary' : 'outline'}
                aria-pressed={filter === key}
                size="sm"
                onClick={() => setFilter(key)}
                className="min-h-11"
              >
                {filters[key]}
              </Button>
            ))}
          </div>

          {practiceError && (
            <p role="alert" className="rounded-2xl border border-coral/25 bg-coral/10 p-3.5 text-sm text-ink">
              {practiceError}
            </p>
          )}
          {shown.length === 0 && (
            <SectionState title={nodes.length ? t('path.emptyFilter') : t('path.empty')} />
          )}

          {isEnglishCourse ? (
            renderEnglishGroupedRoadmap()
          ) : isComputerLiteracyCourse ? (
            renderComputerLiteracyRoadmap()
          ) : (
            <ol className="learning-timeline">
              {shown.map((node, index) => renderNodeCard(node, index))}
            </ol>
          )}
        </>
      )}
      {practice && practice.question.courseId === courseId && (() => {
        const ReinforcementModalComp = preloadedReinforcementModal ?? LazyReinforcementModal;
        return (
          <Suspense fallback={null}>
            <ReinforcementModalComp
              isOpen
              question={practice.question}
              courseId={practice.question.courseId}
              skillId={practice.question.skillId}
              lessonId={practice.lessonId}
              reinforcementNodeId={practice.reinforcementNodeId}
              onClose={() => setPractice(null)}
              onSuccess={() => {
                const targetCourseId = practice.question.courseId;
                setPractice(null);
                void useLearnerStore
                  .getState()
                  .loadProfile({ preferCached: true })
                  .catch(() => {
                    if (
                      activeCourseIdRef.current === targetCourseId &&
                      useCourseStore.getState().activeCourse?.id === targetCourseId
                    ) {
                      setPracticeError(t('path.refreshProfile'));
                    }
                  });
              }}
            />
          </Suspense>
        );
      })()}
    </div>
  );
}
