import { useTranslation } from '@/core/locales/useTranslation';
import {
  formatLearnerDisplayName,
  getLocalizedCourseDescription,
  getLocalizedCourseTitle,
  getLocalizedNodeDescription,
  getLocalizedNodeTitle,
} from '@/core/locales/courseLocalization';
import { formatCount } from '@/core/locales/pluralize';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Atom,
  Bell,
  BookOpen,
  Brain,
  Calculator,
  ChartNoAxesColumn,
  Check,
  ChevronDown,
  Clock,
  Compass,
  Crown,
  Flame,
  FlaskConical,
  Gamepad2,
  Languages,
  Layers,
  MessagesSquare,
  Monitor,
  Orbit,
  Play,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Target,
  Trophy,
  Gem,
} from 'lucide-react';
import { useCourseStore } from '@/app/store/useCourseStore';
import { useLearnerStore } from '@/app/store/useLearnerStore';
import { useRoadmapStore } from '@/app/store/useRoadmapStore';
import { useLessonStore } from '@/app/store/useLessonStore';
import { resolveNextLearningLesson } from '@/app/router/lessonResolution';
import { useAuth } from '@/core/context/useAuth';
import {
  foundationLessons,
  hasStartedCourse,
  pendingFoundationLesson,
  usesMathMastery,
} from '@/domain/personalization/learningStart';
import { AdaptiveCycleEngine, type AdaptiveStepKey } from '@/domain/personalization/AdaptiveCycleEngine';
import { isFlashcardDue } from '@/domain/personalization/FlashcardSrsEngine';
import { AdaptiveCyclePanel } from '@/features/adaptive/AdaptiveCyclePanel';
import { StudentGroupAssignments } from '@/features/assignments/StudentGroupAssignments';
import type { DailyActivitySummary } from '@/domain/repositories/ILearnerRepository';
import { supabaseLearnerRepository } from '@/data/repositories/SupabaseLearnerRepository';
import { Avatar } from '@/presentation/components/Avatar';
import { Button } from '@/presentation/components/Button';
import { WeeklyActivity } from '@/presentation/components/WeeklyActivity';
import { getSubjectTone } from '@/presentation/subjectTone';
import { MATH_REQUIRED_MASTERY_TOPIC_COUNT } from '@/data/datasources/mathCatalog';
import { getLearningAchievements } from '@/features/progress/achievements';

interface DashboardViewProps {
  onOpenGame: () => void;
  onContinueLesson: (lessonId: string) => void;
  onOpenRoadmap: () => void;
  onOpenKnowledgeMap?: () => void;
  onOpenCourses: () => void;
  onOpenOnboarding: () => void;
  onStartPlacement: () => void;
  onOpenAITutor: () => void;
  onOpenProgress: () => void;
  onOpenProfile: () => void;
}

type CourseFilterTab = 'active' | 'recommended' | 'all';


export function DashboardView({
  onOpenGame,
  onContinueLesson,
  onOpenRoadmap,
  onOpenKnowledgeMap,
  onOpenCourses,
  onOpenOnboarding,
  onStartPlacement,
  onOpenAITutor,
  onOpenProgress,
  onOpenProfile,
}: DashboardViewProps) {
  const { t, language } = useTranslation();
  const course = useCourseStore((state) => state.activeCourse);
  const courses = useCourseStore((state) => state.courses);
  const selectCourse = useCourseStore((state) => state.selectCourseById);
  const skills = useCourseStore((state) => state.activeCourseSkills);
  const profile = useLearnerStore((state) => state.profile);
  const { profile: account, isDemoMode } = useAuth();
  const roadmap = useRoadmapStore((state) => state.roadmap);
  const roadmapError = useRoadmapStore((state) => state.error);
  const roadmapLoading = useRoadmapStore((state) => state.isLoading);
  const courseId = course?.id;

  const [generating, setGenerating] = useState(false);
  const [generationError, setGenerationError] = useState('');
  const [courseTab, setCourseTab] = useState<CourseFilterTab>('active');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeSearchIndex, setActiveSearchIndex] = useState(0);
  const [showNotifications, setShowNotifications] = useState(false);
  const [reminders, setReminders] = useState<{ accountId: string; enabled: boolean } | null>(null);
  const [failedCourse, setFailedCourse] = useState<string | null>(null);
  const [premiumSoonOpen, setPremiumSoonOpen] = useState(false);
  const [activity, setActivity] = useState<DailyActivitySummary[] | null>(null);
  const [activityFailed, setActivityFailed] = useState(false);
  const [activityRetry, setActivityRetry] = useState(0);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!premiumSoonOpen) return;
    const timer = window.setTimeout(() => setPremiumSoonOpen(false), 4200);
    return () => window.clearTimeout(timer);
  }, [premiumSoonOpen]);

  const accountId = account?.id;
  useEffect(() => {
    if (!accountId) return;
    let active = true;
    void supabaseLearnerRepository.getLearningReminders().then(
      (enabled) => { if (active) setReminders({ accountId, enabled }); },
      () => { if (active) setReminders(null); },
    );
    return () => { active = false; };
  }, [accountId, isDemoMode]);

  const started = Boolean(course && hasStartedCourse(course, profile));

  useEffect(() => {
    if (courseId && started) {
      void useRoadmapStore.getState().loadRoadmap(courseId);
    }
    setGenerationError('');
  }, [courseId, started]);

  useEffect(() => {
    let mounted = true;
    setActivityFailed(false);
    void supabaseLearnerRepository.getDailyActivity(7).then(
      (days) => {
        if (mounted) setActivity(days);
      },
      () => {
        if (mounted) setActivityFailed(true);
      },
    );
    return () => {
      mounted = false;
    };
  }, [account?.id, profile?.completedLessonIds.length, activityRetry]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const path = roadmap?.courseId === courseId ? roadmap : null;
  const mathPilot = usesMathMastery(courseId);
  const mathTopics = mathPilot ? path?.nodes.filter((node) => node.mastery && !node.isOptional) ?? [] : [];
  const foundation = pendingFoundationLesson(course, profile);
  const nextId = resolveNextLearningLesson(course, profile, path);
  const nextTopic = path?.nodes.find((node) => node.targetLessonId === nextId);
  const required = course?.lessons ?? [];
  const requiredCount = mathPilot
    ? (mathTopics.length > 0 ? mathTopics.length : MATH_REQUIRED_MASTERY_TOPIC_COUNT)
    : required.length;
  const completed = mathPilot && mathTopics.length > 0
    ? mathTopics.filter((node) => node.status === 'completed').length
    : Math.min(
        requiredCount,
        required.filter((id) => profile?.completedLessonIds.includes(id)).length,
      );
  const progressPct =
    requiredCount > 0 ? Math.round((100 * completed) / requiredCount) : 0;
  const firstSteps = course ? foundationLessons(course) : [];
  const foundationPosition = foundation
    ? firstSteps.indexOf(foundation) + 1
    : 0;
  const name = formatLearnerDisplayName(
    account?.firstName || profile?.firstName,
    null,
    t('courses.student'),
  );
  const activeCourseTitle = course ? getLocalizedCourseTitle(course, t) : '';
  const localizedNextTopicTitle = nextTopic
    ? getLocalizedNodeTitle(nextTopic, language)
    : undefined;
  const localizedNextTopicDesc = nextTopic
    ? getLocalizedNodeDescription(nextTopic, language)
    : undefined;
  const nextTitle = !started
    ? t('dashboard.firstSubject')
    : foundation
    ? t('dashboard.foundation')
    : localizedNextTopicTitle ?? t('dashboard.yourPath');

  const courseScores = useMemo(
    () => (courseId ? profile?.scoresByCourse[courseId] ?? {} : {}),
    [courseId, profile?.scoresByCourse],
  );
  const scoreValues = Object.values(courseScores);
  // Keep the overall progress indicator consistent with course lesson completion
  // so 1 completed lesson never shows "100% Umumiy" alongside "1%" course progress.
  const overallMastery = progressPct;
  const adaptiveBundle = useMemo(() => {
    if (mathPilot) return null;
    const input = { course, profile, skills, skillScores: courseScores, roadmap: path, language };
    return {
      cycle: AdaptiveCycleEngine.evaluateCycle(input),
      factors: AdaptiveCycleEngine.buildExplainableFactors(input),
      dailyTasks: AdaptiveCycleEngine.buildDailyMicroTasks(input),
    };
  }, [course, profile, skills, courseScores, path, mathPilot, language]);

  const handleCycleStepAction = useCallback((stepKey: AdaptiveStepKey) => {
    switch (stepKey) {
      case 'diagnostic':
        onStartPlacement();
        break;
      case 'profile':
        if (onOpenKnowledgeMap) onOpenKnowledgeMap();
        else onOpenProgress();
        break;
      case 'path':
        onOpenRoadmap();
        break;
      case 'practice':
        if (!started) onOpenCourses();
        else if (nextId) onContinueLesson(nextId);
        else onOpenRoadmap();
        break;
      case 'progress':
        onOpenProgress();
        break;
    }
  }, [onStartPlacement, onOpenKnowledgeMap, onOpenProgress, onOpenRoadmap, started, onOpenCourses, nextId, onContinueLesson]);

  const handleLaunchMicroTask = useCallback((index: number) => {
    const task = adaptiveBundle?.dailyTasks[index];
    if (!task) {
      if (!started) onOpenCourses();
      else if (nextId) onContinueLesson(nextId);
      else onOpenRoadmap();
      return;
    }
    if (task.id === 'micro_review') {
      onOpenAITutor();
      return;
    }
    if (task.type === 'diagnostic') {
      onStartPlacement();
      return;
    }
    if (task.type === 'reinforcement') {
      onOpenRoadmap();
      return;
    }
    if (!started) {
      onOpenCourses();
      return;
    }
    const targetNode = task.targetNodeId
      ? path?.nodes.find((node) => node.id === task.targetNodeId)
      : undefined;
    const targetLessonId = targetNode?.targetLessonId ?? nextId;
    if (targetLessonId) onContinueLesson(targetLessonId);
    else onOpenRoadmap();
  }, [adaptiveBundle?.dailyTasks, started, nextId, path?.nodes, onOpenAITutor, onStartPlacement, onOpenRoadmap, onOpenCourses, onContinueLesson]);

  const dailyTarget = profile?.dailyMinutes ?? 15;
  const todayIso = new Date().toISOString().slice(0, 10);
  const todayActivity = activity?.find((day) => day.date === todayIso)
    ?? (activity && activity.length > 0 ? activity[activity.length - 1] : undefined);
  const todayMinutes = todayActivity?.activeMinutes ?? 0;
  const todayQuestions = todayActivity?.questionsAnswered ?? 0;
  const minutesPct = Math.min(100, Math.round((100 * todayMinutes) / Math.max(dailyTarget, 1)));
  const dailyGoalMet = todayMinutes >= dailyTarget;
  const dueFlashcardsCount = useMemo(() => {
    if (!courseId) return 0;
    const courseSrs = profile?.flashcardSrsByCourse?.[courseId];
    if (!courseSrs) return 0;
    const now = new Date();
    return Object.values(courseSrs).filter((entry) => isFlashcardDue(entry, now)).length;
  }, [courseId, profile?.flashcardSrsByCourse]);

  const masteredSkillsCount = mathPilot ? completed : scoreValues.filter((s) => s.score >= 70).length;
  const totalCompletedAllCourses = profile?.completedLessonIds.length ?? 0;
  const earnedBadgesCount = getLearningAchievements(
    totalCompletedAllCourses,
    profile?.streakDays ?? 0,
  ).filter((item) => item.earned).length;

  const generate = async () => {
    const skill =
      skills.find(
        (item) =>
          item.id ===
          path?.nodes.find((node) => node.id === path.activeNodeId)?.skillId,
      ) ?? skills[0];
    if (!courseId || !skill || generating) return;
    setGenerating(true);
    setGenerationError('');
    try {
      const lesson = await useLessonStore
        .getState()
        .generateAILesson(courseId, skill.id, skill.name);
      if (useCourseStore.getState().activeCourse?.id !== courseId) return;
      if (lesson) onContinueLesson(lesson.id);
      else {
        setGenerationError(
          useLessonStore.getState().error ??
            t('dashboard.lessonFailed'),
        );
      }
    } catch {
      if (useCourseStore.getState().activeCourse?.id === courseId) {
        setGenerationError(t('dashboard.lessonFailed'));
      }
    } finally {
      setGenerating(false);
    }
  };

  // Real course cards with real completion metrics
  const enrichedCourses = useMemo(() => {
    return courses.map((item) => {
      const isCurrent = item.id === course?.id;
      const isMathMasteryCourse = usesMathMastery(item.id);
      const useActiveMathMastery = isCurrent && mathPilot && mathTopics.length > 0;
      const total = useActiveMathMastery
        ? requiredCount
        : isMathMasteryCourse
        ? MATH_REQUIRED_MASTERY_TOPIC_COUNT
        : item.lessons.length;
      const done = useActiveMathMastery
        ? completed
        : Math.min(
            total,
            item.lessons.filter((id) => profile?.completedLessonIds.includes(id)).length,
          );
      const pct = total > 0 ? Math.round((100 * done) / total) : 0;
      const isItemStarted = hasStartedCourse(item, profile);
      return {
        course: item,
        total,
        done,
        pct,
        isItemStarted,
        isCurrent,
      };
    });
  }, [courses, profile, course?.id, mathPilot, mathTopics.length, requiredCount, completed]);

  const displayedCourses = useMemo(() => {
    if (courseTab === 'active') {
      const activeList = enrichedCourses.filter(
        (c) => c.isCurrent || c.isItemStarted || c.done > 0,
      );
      return (activeList.length >= 3 ? activeList : enrichedCourses).slice(0, 3);
    }
    if (courseTab === 'recommended') {
      const rec = enrichedCourses.filter((c) => c.pct < 100);
      return (rec.length > 0 ? rec : enrichedCourses).slice(0, 3);
    }
    return enrichedCourses;
  }, [enrichedCourses, courseTab]);

  const handleCourseAction = useCallback(async (targetCourseId: string) => {
    setFailedCourse(null);
    if (targetCourseId === course?.id) {
      setSearchQuery('');
      if (!started) onOpenOnboarding();
      else if (nextId) onContinueLesson(nextId);
      else onOpenRoadmap();
      return;
    }
    try {
      await selectCourse(targetCourseId);
      const chosen = useCourseStore.getState().activeCourse;
      if (chosen?.id !== targetCourseId) return;
      setSearchQuery('');
      if (!hasStartedCourse(chosen, useLearnerStore.getState().profile)) onOpenOnboarding();
    } catch {
      setFailedCourse(targetCourseId);
    }
  }, [course?.id, started, nextId, selectCourse, onOpenOnboarding, onContinueLesson, onOpenRoadmap]);

  // Search filtering across courses and roadmap nodes
  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    const results: Array<{
      id: string;
      title: string;
      subtitle: string;
      onSelect: () => void;
    }> = [];

    for (const c of courses) {
      const cTitle = getLocalizedCourseTitle(c, t);
      const cDesc = getLocalizedCourseDescription(c, t);
      if (
        cTitle.toLowerCase().includes(q) ||
        cDesc.toLowerCase().includes(q) ||
        c.title.toLowerCase().includes(q) ||
        c.description.toLowerCase().includes(q)
      ) {
        const courseTotal =
          enrichedCourses.find((item) => item.course.id === c.id)?.total ?? c.lessons.length;
        results.push({
          id: 'course_' + c.id,
          title: cTitle,
          subtitle: t('dynamic.courseSummary', { count: courseTotal }),
          onSelect: () => void handleCourseAction(c.id),
        });
      }
    }

    for (const node of path?.nodes ?? []) {
      const nodeTitle = getLocalizedNodeTitle(node, language);
      const nodeDesc = getLocalizedNodeDescription(node, language);
      if (
        nodeTitle.toLowerCase().includes(q) ||
        nodeDesc.toLowerCase().includes(q) ||
        node.title.toLowerCase().includes(q)
      ) {
        results.push({
          id: 'node_' + node.id,
          title: nodeTitle,
          subtitle: (activeCourseTitle || t('courses.topic')) + ' · ' + t('dynamic.minutes', { count: node.estimatedMinutes }),
          onSelect: () => {
            setSearchQuery('');
            if (node.targetLessonId) onContinueLesson(node.targetLessonId);
            else onOpenRoadmap();
          },
        });
      }
    }
    return results.slice(0, 5);
  }, [searchQuery, courses, enrichedCourses, path?.nodes, activeCourseTitle, language, handleCourseAction, onContinueLesson, onOpenRoadmap, t]);

  return (
    <div className="learning-page space-y-6 text-ink">
      {/* =====================================================================
          TOP NAVBAR ROW: Search (Ctrl+K), Notifications, Streak, User Profile
         ===================================================================== */}
      <div className="fade-up relative z-40 flex flex-nowrap items-center justify-between gap-2 sm:gap-3">
        {/* Search Bar */}
        <div className="relative min-w-0 flex-1 sm:max-w-md lg:max-w-lg">
          <div className="flex h-[46px] items-center gap-2 rounded-lg border border-[var(--control-border)] bg-paper px-3 focus-within:border-brand sm:gap-2.5 sm:px-3.5">
            <Search aria-hidden="true" className="size-4 shrink-0 text-slatefine" />
            <input
              ref={searchInputRef}
              id="dashboard-search"
              name="dashboardSearch"
              type="search"
              role="combobox"
              aria-autocomplete="list"
              aria-expanded={searchQuery.trim().length > 0}
              aria-controls="dashboard-search-listbox"
              aria-activedescendant={
                searchQuery.trim().length > 0 && searchResults[activeSearchIndex]
                  ? `dashboard-search-opt-${activeSearchIndex}`
                  : undefined
              }
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setActiveSearchIndex(0);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  setSearchQuery('');
                  setActiveSearchIndex(0);
                  return;
                }
                if (searchResults.length === 0) return;
                if (e.key === 'ArrowDown') {
                  e.preventDefault();
                  setActiveSearchIndex((idx) => (idx + 1) % searchResults.length);
                } else if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  setActiveSearchIndex((idx) => (idx - 1 + searchResults.length) % searchResults.length);
                } else if (e.key === 'Enter') {
                  e.preventDefault();
                  const target = searchResults[activeSearchIndex] ?? searchResults[0];
                  target?.onSelect();
                }
              }}
              placeholder={t('dashboard.searchPlaceholder')}
              aria-label={t('dashboard.searchLabel')}
              className="h-full min-w-0 flex-1 bg-transparent text-xs sm:text-sm text-ink placeholder:text-slatefine focus:outline-none"
            />
            <kbd className="hidden rounded-lg border border-hairline bg-paper px-2 py-0.5 font-mono text-[12px] font-semibold text-slatefine sm:inline-block">
              Ctrl K
            </kbd>
          </div>

          {searchQuery.trim().length > 0 && (
            <div className="absolute top-13 right-0 left-0 z-[85] rounded-2xl border border-hairline bg-paper p-2 shadow-2xl backdrop-blur-xl">
              {searchResults.length > 0 ? (
                <ul
                  id="dashboard-search-listbox"
                  role="listbox"
                  aria-label={t('dashboard.searchLabel')}
                  className="space-y-1"
                >
                  {searchResults.map((item, idx) => (
                    <li key={item.id} role="none">
                      <button
                        id={`dashboard-search-opt-${idx}`}
                        type="button"
                        role="option"
                        aria-selected={idx === activeSearchIndex}
                        onMouseEnter={() => setActiveSearchIndex(idx)}
                        onClick={item.onSelect}
                        className={`flex w-full cursor-pointer items-center justify-between rounded-xl px-3 py-2 text-left transition-colors hover:bg-sand ${
                          idx === activeSearchIndex ? 'bg-sand' : ''
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-ink">
                            {item.title}
                          </p>
                          <p className="truncate text-[12px] text-slatefine">
                            {item.subtitle}
                          </p>
                        </div>
                        <ArrowRight
                          aria-hidden="true"
                          className="size-3.5 shrink-0 text-brand-dark"
                        />
                      </button>
                    </li>
                  ))}
                </ul>
              ) : (
                <p id="dashboard-search-listbox" role="status" className="px-3 py-2 text-xs text-slatefine">
                  {t('dashboard.nothingFound')}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Right Cluster: Bell, Streak, Profile */}
        <div className="flex items-center gap-2.5 sm:gap-3">
          {reminders?.accountId === accountId && reminders?.enabled && <div className="sm:relative">
            <button
              type="button"
              aria-label={t('dashboard.notifications')}
              aria-expanded={showNotifications}
              onClick={() => setShowNotifications((prev) => !prev)}
              className="relative grid size-11 cursor-pointer place-items-center rounded-2xl border border-hairline bg-paper text-slatefine transition-all hover:border-hairline hover:text-ink"
            >
              <Bell aria-hidden="true" className="size-4.5" />
              <span
                aria-hidden="true"
                className="absolute top-2.5 right-2.5 size-2 rounded-full bg-pink-500 ring-2 ring-paper"
              />
            </button>

            {showNotifications && (
              <div
                data-testid="dashboard-reminders-popover"
                className="absolute inset-x-0 top-full z-[90] mt-2 rounded-2xl border border-hairline bg-paper p-4 shadow-2xl sm:left-auto sm:w-72"
              >
                <p className="text-xs font-extrabold text-ink">{t('dashboard.reminders')}</p>
                <p className="mt-1.5 text-xs leading-relaxed text-slatefine">{t('dashboard.dailyGoal')}{' '}<strong>{profile?.dailyMinutes ?? 15}{' '}{t('courses.minutes')}</strong>.{' '}
                  {started
                    ? t('dynamic.currentSubject', { title: activeCourseTitle, progress: progressPct })
                    : t('dashboard.chooseToStart')}
                </p>
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowNotifications(false);
                      onOpenOnboarding();
                    }}
                    className="min-h-11 cursor-pointer rounded-xl bg-brand-soft px-3 py-1.5 text-xs font-bold text-brand-dark hover:bg-brand/15"
                  >{t('dashboard.configure')}</button>
                  <button
                    type="button"
                    onClick={() => setShowNotifications(false)}
                    className="min-h-11 cursor-pointer rounded-xl px-3 py-1.5 text-xs font-semibold text-slatefine hover:text-ink"
                  >{t('courses.close')}</button>
                </div>
              </div>
            )}
          </div>}

          {/* Streak Pill */}
          <div className="flex h-11 shrink-0 items-center gap-1.5 rounded-2xl border border-hairline bg-paper px-2.5 sm:gap-2 sm:px-3.5">
            <span className="grid size-7 place-items-center rounded-xl bg-gradient-to-br from-amber-400/25 to-orange-500/25 text-amber-600 dark:text-amber-400">
              <Flame aria-hidden="true" className="size-4 fill-current" />
            </span>
            <div className="leading-tight">
              <p className="whitespace-nowrap text-xs font-extrabold text-ink">
                {formatCount(language, 'day', profile?.streakDays ?? 0)}</p>
              <p className="hidden text-[12px] font-medium text-slatefine sm:block">{t('dashboard.consecutive')}</p>
            </div>
          </div>

          {/* Profile Pill */}
          <button
            type="button"
            onClick={onOpenProfile}
            aria-label={t('common.profile')}
            className="hidden cursor-pointer items-center gap-2.5 rounded-2xl border border-hairline bg-paper py-1.5 pr-3 pl-2 transition-all hover:border-hairline sm:flex"
          >
            <Avatar
              name={name}
              className="size-8! bg-gradient-to-br! from-purple-500! to-pink-500! text-white!"
            />
            <div className="text-left leading-tight">
              <p className="max-w-28 truncate text-xs font-extrabold text-ink">
                {name}
              </p>
              <p className="max-w-28 truncate text-[12px] font-medium text-slatefine">
                {isDemoMode ? t('profile.demo') : activeCourseTitle || t('courses.student')}
              </p>
            </div>
            <ChevronDown aria-hidden="true" className="size-3.5 text-slatefine" />
          </button>
        </div>
      </div>

      {failedCourse && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-coral/30 bg-paper p-4 text-sm text-ink">
          <p>{t('dashboard.courseSwitchFailed')}</p>
          <Button size="sm" variant="outline" onClick={() => void handleCourseAction(failedCourse)}>{t('courses.retry')}</Button>
        </div>
      )}
      <div className="grid items-start gap-5 xl:grid-cols-12">
        {/* LEFT 8 COLUMNS */}
        <div className="min-w-0 space-y-6 xl:col-span-8">
          {/* HERO BANNER */}
          <section
            aria-labelledby="continue-heading"
            className="fade-up stagger-1 relative isolate overflow-hidden rounded-2xl bg-[#29263d] p-5 sm:p-8"
          >
            {/* Cosmic Illustration Backdrop (Mountain Peak + Glowing Winding Path + Sunburst) */}
            <svg
              aria-hidden="true"
              viewBox="0 0 800 340"
              preserveAspectRatio="xMidYMid slice"
              className="pointer-events-none absolute inset-y-0 right-0 hidden h-full w-2/3 opacity-40 sm:block"
            >
              <defs>
                <radialGradient id="heroSunGlow" cx="72%" cy="38%" r="48%">
                  <stop offset="0%" stopColor="#FBBF24" stopOpacity="0.85" />
                  <stop offset="35%" stopColor="#EC4899" stopOpacity="0.55" />
                  <stop offset="70%" stopColor="#7C3AED" stopOpacity="0.25" />
                  <stop offset="100%" stopColor="#141A4E" stopOpacity="0" />
                </radialGradient>
                <linearGradient id="heroMountain" x1="0%" y1="0%" x2="100%" y2="100%">
                  <stop offset="0%" stopColor="#4C1D95" />
                  <stop offset="50%" stopColor="#311068" />
                  <stop offset="100%" stopColor="#150D3A" />
                </linearGradient>
                <linearGradient id="heroRoad" x1="0%" y1="100%" x2="100%" y2="0%">
                  <stop offset="0%" stopColor="#22D3EE" />
                  <stop offset="35%" stopColor="#EC4899" />
                  <stop offset="75%" stopColor="#F59E0B" />
                  <stop offset="100%" stopColor="#FEF08A" />
                </linearGradient>
              </defs>

              {/* Ambient Sunburst & Rays */}
              <circle cx="585" cy="135" r="240" fill="url(#heroSunGlow)" />
              <circle cx="585" cy="135" r="38" fill="#FDE047" opacity="0.55" />
              <g stroke="#FDE047" strokeOpacity="0.22" strokeWidth="2">
                <line x1="585" y1="135" x2="460" y2="25" />
                <line x1="585" y1="135" x2="520" y2="10" />
                <line x1="585" y1="135" x2="650" y2="15" />
                <line x1="585" y1="135" x2="735" y2="45" />
                <line x1="585" y1="135" x2="780" y2="110" />
              </g>

              {/* Stars */}
              <circle cx="420" cy="48" r="1.5" fill="#FFF" opacity="0.7" />
              <circle cx="485" cy="32" r="2" fill="#22D3EE" opacity="0.8" />
              <circle cx="690" cy="52" r="1.8" fill="#F472B6" opacity="0.8" />
              <circle cx="740" cy="88" r="1.2" fill="#FFF" opacity="0.6" />
              <circle cx="530" cy="75" r="1.5" fill="#FDE047" opacity="0.7" />

              {/* Distant Mountains */}
              <path
                d="M360 340 L490 165 L595 265 L695 110 L800 245 L800 340 Z"
                fill="url(#heroMountain)"
                opacity="0.75"
              />
              {/* Main Summit Peak */}
              <path
                d="M460 340 L635 92 L795 340 Z"
                fill="url(#heroMountain)"
              />
              {/* Flag on Summit */}
              <path
                d="M635 92 L635 64 L658 73 L635 82"
                stroke="#F59E0B"
                strokeWidth="2.5"
                fill="#EF4444"
              />

              {/* Glowing Winding Learning Road */}
              <path
                d="M635 95 C615 140, 670 165, 620 205 C570 245, 650 280, 520 340 L615 340 C705 280, 610 245, 645 205 C685 165, 630 140, 640 95 Z"
                fill="url(#heroRoad)"
                opacity="0.92"
              />

              {/* Stylized Explorer Learner Silhouette looking toward the Summit */}
              <g transform="translate(432, 185)">
                {/* Backpack */}
                <rect
                  x="6"
                  y="56"
                  width="34"
                  height="48"
                  rx="12"
                  fill="#312E81"
                  stroke="#F472B6"
                  strokeWidth="1.5"
                />
                {/* Torso / Jacket */}
                <path
                  d="M24 52 C44 52, 56 72, 60 115 L14 115 C16 78, 18 58, 24 52 Z"
                  fill="#1E1B4B"
                  stroke="#A855F7"
                  strokeWidth="1.5"
                />
                {/* Head & Hair rim-lit by the golden sun */}
                <circle
                  cx="38"
                  cy="28"
                  r="16"
                  fill="#1E1B4B"
                  stroke="#FBBF24"
                  strokeWidth="1.8"
                />
              </g>
            </svg>

            {/* Dark left vignette for crisp text readability */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#29263d] via-[#29263d]/95 to-transparent"
            />

            <div className="relative z-10 max-w-xl space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-indigo-100">
                  <Compass aria-hidden="true" className="size-3.5" />
                  {started ? activeCourseTitle : t('dashboard.startingPath')}
                </span>
                {(profile?.xp ?? 0) > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-amber-300/30 bg-amber-400/15 px-3 py-1 text-xs font-bold text-amber-200">
                    <Sparkles aria-hidden="true" className="size-3.5" />
                    {profile?.xp} XP
                  </span>
                )}
              </div>

              <h1 id="continue-heading" className="space-y-1">
                <span className="block text-base font-bold text-indigo-100 sm:text-lg">{t('dashboard.greeting')}{' '}{name}! 👋
                </span>
                <span className="block font-display text-2xl leading-tight font-extrabold tracking-tight text-white sm:text-4xl">{t('dashboard.continuePath')}</span>
              </h1>

              <p className="max-w-md text-base leading-relaxed font-medium text-white">
                {!started
                  ? t('dashboard.chooseLevel')
                  : foundation
                  ? t('dynamic.foundationPosition', { total: firstSteps.length, position: foundationPosition, title: nextTitle })
                  : `${nextTitle} — ${
                      localizedNextTopicDesc ||
                      t('dashboard.dailyDescription')
                    }`}
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Button
                  variant="primary"
                  size="lg"
                  className="px-6! py-3! bg-white! text-[#29263d]! hover:bg-indigo-50!"
                  isLoading={started && !foundation && roadmapLoading && !path}
                  rightIcon={<ArrowRight aria-hidden="true" className="size-4.5" />}
                  onClick={() =>
                    !started
                      ? onOpenCourses()
                      : nextId
                      ? onContinueLesson(nextId)
                      : onOpenRoadmap()
                  }
                >
                  {!started
                    ? t('courses.choose')
                    : nextId
                    ? t('courses.continue')
                    : t('courses.openPath')}
                </Button>

                {started && (
                  <button
                    type="button"
                    onClick={onOpenRoadmap}
                    className="inline-flex min-h-11 cursor-pointer items-center rounded-full border border-white/20 bg-white/10 px-4 py-2 text-xs font-bold text-indigo-100 backdrop-blur-xs transition-colors hover:bg-white/20"
                  >{t('dashboard.pathCount')}{completed}/{requiredCount})
                  </button>
                )}
              </div>

              {started && roadmapError && !path && (
                <p className="text-xs text-rose-200">{t('dashboard.pathFailed')}</p>
              )}
            </div>
          </section>

          <section
            aria-labelledby="game-card-heading"
            className="fade-up relative isolate overflow-hidden rounded-2xl border border-indigo-300/15 bg-gradient-to-br from-[#252044] via-[#20294f] to-[#123c50] p-5 text-white shadow-lg shadow-indigo-950/10 sm:flex sm:items-center sm:justify-between sm:gap-6 sm:p-6"
          >
            <div aria-hidden="true" className="pointer-events-none absolute -top-20 -right-10 hidden size-56 rounded-full border border-cyan-100/10 sm:block">
              <span className="absolute inset-5 rounded-full border border-violet-100/10" />
              <Orbit className="absolute top-16 right-16 size-20 text-cyan-100/15" />
            </div>
            <div className="relative z-10 flex min-w-0 items-start gap-4">
              <span className="grid size-12 shrink-0 place-items-center rounded-2xl border border-white/15 bg-white/10 text-cyan-100 shadow-inner shadow-white/5">
                <Gamepad2 aria-hidden="true" className="size-6" />
              </span>
              <div className="min-w-0">
                <p className="inline-flex items-center gap-1.5 text-xs font-bold text-cyan-100">
                  <Sparkles aria-hidden="true" className="size-3.5" />{t('dashboard.gameEyebrow')}
                </p>
                <h2 id="game-card-heading" className="mt-1 font-display text-xl font-extrabold tracking-tight sm:text-2xl">
                  {t('dashboard.game')}
                </h2>
                <p className="mt-1.5 max-w-xl text-sm leading-relaxed text-indigo-100/90">
                  {t('dashboard.gameDescription')}
                </p>
                <span className="mt-3 inline-flex rounded-full border border-white/15 bg-white/5 px-3 py-1 text-xs font-semibold text-indigo-100">
                  {t('dashboard.gameDiscoveries')}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={onOpenGame}
              className="relative z-10 mt-5 inline-flex min-h-12 w-full shrink-0 cursor-pointer items-center justify-center gap-2 rounded-xl bg-cyan-100 px-5 text-sm font-extrabold text-[#18223a] shadow-md shadow-black/15 transition-colors hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-cyan-100 sm:mt-0 sm:w-auto"
            >
              {t('dashboard.gameStart')}
              <ArrowRight aria-hidden="true" className="size-4" />
            </button>
          </section>

          {/* MENING KURSLARIM SECTION */}
          <section aria-labelledby="my-courses-heading" className="fade-up stagger-2 space-y-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2
                id="my-courses-heading"
                className="font-display text-lg font-extrabold tracking-tight text-ink sm:text-xl"
              >{t('dashboard.myCourses')}</h2>

              <div
                role="tablist"
                aria-label={t('dashboard.courseFilter')}
                className="inline-flex max-w-full flex-wrap gap-1"
              >
                {(
                  [
                    ['active', t('courses.active')],
                    ['recommended', t('dashboard.recommended')],
                    ['all', t('courses.all')],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    role="tab"
                    aria-selected={courseTab === key}
                    onClick={() => setCourseTab(key)}
                    className={`inline-flex min-h-11 min-w-11 cursor-pointer items-center justify-center rounded-lg px-2.5 text-xs font-bold transition-colors ${
                      courseTab === key
                        ? 'bg-sand text-brand-dark underline decoration-2 underline-offset-4'
                        : 'text-slatefine hover:bg-sand hover:text-ink'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
              {displayedCourses.map(({ course: c, total, done, pct, isCurrent }) => {
                const isMath = c.subject === 'mathematics';
                const isEng = c.subject === 'english';
                const isIt = c.subject === 'it';
                const subjectTone = getSubjectTone(c.subject);

                const IconComp = isMath
                  ? Calculator
                  : isEng
                  ? Languages
                  : isIt
                  ? Monitor
                  : c.subject === 'logic'
                  ? Brain
                  : c.subject === 'turkish'
                  ? Languages
                  : Atom;

                const courseCardTitle = getLocalizedCourseTitle(c, t);
                return (
                  <article
                    key={c.id}
                    className={`cosmos-card cosmos-card-hover flex flex-col justify-between p-4 ${
                      isCurrent ? 'ring-1 ring-brand/45' : ''
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <span
                        className={`grid size-11 shrink-0 place-items-center rounded-2xl ${subjectTone.tile}`}
                      >
                        <IconComp aria-hidden="true" className="size-5.5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-1.5">
                          <h3 className="line-clamp-2 font-display text-sm leading-snug font-extrabold text-ink">
                            {courseCardTitle}
                          </h3>
                          <span className="shrink-0 font-mono text-xs font-extrabold text-slatefine">
                            {pct}%
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[12px] font-medium text-slatefine">
                          <span className="whitespace-nowrap">
                            {done}/{formatCount(language, 'lesson', total)}
                          </span>
                          {isCurrent && (
                            <span className="inline-flex items-center rounded-full bg-brand-soft px-2 py-0.5 text-[12px] font-bold text-brand-dark">
                              {t('dashboard.activeShort')}
                            </span>
                          )}
                        </div>
                        {c.id === 'course_turkish_01' && (
                          <p
                            data-testid="turkish-dashboard-editorial-badge"
                            className="mt-1 inline-flex max-w-full items-center gap-1 rounded-full border border-amber-500/35 bg-amber-500/12 px-2 py-0.5 text-[12px] font-bold text-amber-800 dark:text-amber-200"
                          >
                            <ShieldCheck aria-hidden="true" className="size-3 shrink-0" />
                            <span className="truncate">{t('courses.turkishEditorialNotice')}</span>
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="mt-4 flex items-center gap-3">
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-sand">
                        <div
                          className={`h-full rounded-full ${subjectTone.bar} transition-all duration-500`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      <button
                        type="button"
                        aria-label={t('dynamic.openCourse', { title: courseCardTitle })}
                        onClick={() => void handleCourseAction(c.id)}
                        className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full bg-brand-soft text-brand-dark hover:bg-brand/15"
                      >
                        <Play aria-hidden="true" className="size-3.5 fill-current" />
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>

          {/* FANLAR SECTION */}
          <section aria-labelledby="subjects-heading" className="fade-up stagger-3 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <h2
                id="subjects-heading"
                className="font-display text-lg font-extrabold tracking-tight text-ink sm:text-xl"
              >{t('dashboard.subjects')}</h2>
              <button
                type="button"
                onClick={onOpenCourses}
                className="inline-flex min-h-11 cursor-pointer items-center gap-1.5 rounded-full border border-hairline bg-paper px-3.5 py-2 text-xs font-bold text-slatefine transition-colors hover:border-hairline hover:text-ink"
              >{t('dashboard.allSubjects')}<ArrowRight aria-hidden="true" className="size-3.5" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-x-4 sm:grid-cols-3">
              {[
                {
                  id: 'sub_math',
                  label: t('courses.titleMath'),
                  symbol: 'π',
                  tileClass: getSubjectTone('mathematics').tile,
                  onClick: () => {
                    const target = courses.find((c) => c.subject === 'mathematics');
                    if (target) void handleCourseAction(target.id);
                    else onOpenCourses();
                  },
                },
                {
                  id: 'sub_eng',
                  label: t('courses.titleEnglish'),
                  symbol: 'Aa',
                  tileClass: getSubjectTone('english').tile,
                  onClick: () => {
                    const target = courses.find((c) => c.subject === 'english');
                    if (target) void handleCourseAction(target.id);
                    else onOpenCourses();
                  },
                },
                {
                  id: 'sub_physics',
                  label: t('courses.titlePhysics'),
                  icon: Atom,
                  tileClass: getSubjectTone('physics').tile,
                  onClick: () => {
                    const target = courses.find((c) => c.subject === 'physics' || c.id === 'course_physics_01');
                    if (target) void handleCourseAction(target.id);
                    else onOpenCourses();
                  },
                },
                {
                  id: 'sub_logic',
                  label: t('courses.titleLogic'),
                  icon: Brain,
                  tileClass: getSubjectTone('logic').tile,
                  onClick: () => {
                    const target = courses.find((c) => c.subject === 'logic');
                    if (target) void handleCourseAction(target.id);
                    else onOpenCourses();
                  },
                },
                {
                  id: 'sub_diag',
                  label: t('auth.diagnostics'),
                  icon: FlaskConical,
                  tileClass: getSubjectTone('it').tile,
                  onClick: onStartPlacement,
                },
                {
                  id: 'sub_map',
                  label: t('path.map'),
                  icon: Compass,
                  tileClass: getSubjectTone('turkish').tile,
                  onClick: onOpenRoadmap,
                },
              ].map((tile) => {
                const TileIcon = tile.icon;
                return (
                  <button
                    key={tile.id}
                    type="button"
                    onClick={tile.onClick}
                    className="group flex min-h-12 min-w-0 cursor-pointer items-center gap-2 border-b border-hairline py-2 text-left hover:bg-sand"
                  >
                    <span
                      className={`grid size-8 shrink-0 place-items-center rounded-md text-base font-extrabold ${tile.tileClass}`}
                    >
                      {TileIcon ? (
                        <TileIcon aria-hidden="true" className="size-5" />
                      ) : (
                        tile.symbol
                      )}
                    </span>
                    <span className="break-words text-sm font-semibold text-ink">
                      {tile.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </section>
        </div>

        {/* RIGHT 4 COLUMNS */}
        <div className="min-w-0 space-y-5 xl:col-span-4">
          {/* CARD 1: BUGUNGI MAQSAD */}
          <section
            aria-labelledby="daily-goal-heading"
            className="cosmos-card fade-up stagger-2 p-5"
          >
            <div className="flex items-center gap-3.5">
              <div className="relative grid size-14 shrink-0 place-items-center">
                <svg viewBox="0 0 56 56" aria-hidden="true" className="-rotate-90 size-14">
                  <circle
                    cx="28"
                    cy="28"
                    r="22"
                    fill="none"
                    stroke="var(--color-muted)"
                    strokeWidth="5"
                  />
                  <circle
                    cx="28"
                    cy="28"
                    r="22"
                    fill="none"
                    stroke={dailyGoalMet ? 'var(--color-mint)' : 'var(--color-brand)'}
                    strokeWidth="5"
                    strokeLinecap="round"
                    strokeDasharray={138.23}
                    strokeDashoffset={138.23 * (1 - minutesPct / 100)}
                    className="transition-[stroke-dashoffset] duration-500 motion-reduce:transition-none"
                  />
                </svg>
                <span className="absolute inset-0 grid place-items-center font-mono text-xs font-extrabold text-ink">
                  {minutesPct}%
                </span>
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <Target aria-hidden="true" className="size-4 shrink-0 text-brand-dark" />
                  <h2
                    id="daily-goal-heading"
                    className="font-display text-base font-extrabold text-ink"
                  >{t('dashboard.todayGoal')}</h2>
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-1.5">
                  {dailyGoalMet ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-mint/15 px-2 py-0.5 text-[12px] font-bold text-emerald-800 dark:text-emerald-300">
                      <Check aria-hidden="true" className="size-3.5 shrink-0" />
                      {t('elevation.todayGoalMet')}
                    </span>
                  ) : (
                    <p className="text-sm font-extrabold text-ink">
                      {t('elevation.todayMinutesProgress', { done: todayMinutes, target: dailyTarget })}
                    </p>
                  )}
                </div>
                <p className="mt-0.5 text-xs font-semibold text-slatefine">
                  {dailyGoalMet
                    ? `${t('elevation.todayMinutesProgress', { done: todayMinutes, target: dailyTarget })} · ${t('elevation.todayQuestionsCount', { count: todayQuestions })}`
                    : t('elevation.todayQuestionsCount', { count: todayQuestions })}
                </p>
              </div>
            </div>

            <div className="mt-4 space-y-2 border-t border-hairline pt-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-extrabold text-slatefine">
                  {started && requiredCount
                    ? t('dynamic.lessonCompletion', { done: completed, total: requiredCount })
                    : t('dynamic.lessonCount', { count: 0 })}
                </p>
                <span className="rounded-lg bg-brand-soft px-2 py-0.5 font-mono text-xs font-extrabold text-brand-dark">
                  {progressPct}%
                </span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-sand">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#EC4899] via-[#A855F7] to-[#22D3EE] transition-all duration-500 motion-reduce:transition-none"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
            </div>

            {dueFlashcardsCount > 0 && (
              <div
                data-testid="dashboard-srs-due-pill"
                className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-brand/25 bg-brand-soft px-3 py-2"
              >
                <span className="inline-flex min-w-0 items-center gap-1.5 text-xs font-bold text-brand-dark">
                  <Layers aria-hidden="true" className="size-3.5 shrink-0" />
                  <span className="truncate">{t('elevation.dueFlashcardsLabel', { count: dueFlashcardsCount })}</span>
                </span>
                <button
                  type="button"
                  onClick={onOpenRoadmap}
                  className="inline-flex min-h-11 shrink-0 cursor-pointer items-center gap-1 rounded-lg bg-[var(--color-cta)] px-3 text-xs font-bold text-white transition-colors hover:bg-[var(--color-cta-hover)]"
                >
                  {t('elevation.reviewFlashcardsCta')}
                  <ArrowRight aria-hidden="true" className="size-3.5" />
                </button>
              </div>
            )}

            <div className="mt-3.5 flex flex-wrap items-center justify-between gap-1 border-t border-hairline pt-2 text-[12px] text-slatefine">
              <span>{t('dashboard.dailyPlan')}{' '}{dailyTarget} {t('dashboard.min')}</span>
              <div className="flex flex-wrap items-center gap-1">
                <button
                  type="button"
                  onClick={onOpenOnboarding}
                  className="inline-flex min-h-11 cursor-pointer items-center rounded-lg px-2 font-bold text-brand-dark hover:bg-sand hover:text-ink"
                >{t('dashboard.configure')}</button>
                {started && (
                  <>
                    <span aria-hidden="true">·</span>
                    <button
                      type="button"
                      onClick={onStartPlacement}
                      className="inline-flex min-h-11 cursor-pointer items-center rounded-lg px-2 font-bold text-path hover:bg-sand hover:text-ink"
                    >{t('courses.optionalDiagnostic')}</button>
                  </>
                )}
              </div>
            </div>
          </section>

          {/* CARD 2: AI TUTOR (YÖLÇI AI) */}
          <section
            aria-labelledby="ai-tutor-card-heading"
            className="fade-up stagger-3 rounded-xl border border-hairline bg-paper p-4"
          >
            <div className="relative z-10 flex items-center gap-4">
              <div className="grid size-11 shrink-0 place-items-center rounded-lg bg-sand text-brand-dark">
                <MessagesSquare aria-hidden="true" className="size-7" />
              </div>
              <div className="min-w-0 flex-1">
                <h2
                  id="ai-tutor-card-heading"
                  className="font-display text-lg font-extrabold text-ink"
                >{t('dashboard.tutorTitle')}</h2>
                <p className="mt-1 text-xs leading-relaxed text-slatefine">{t('dashboard.tutorDescription')}</p>
              </div>
              <button
                type="button"
                aria-label={t('dashboard.ask')}
                onClick={onOpenAITutor}
                className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full border border-hairline text-brand-dark hover:bg-sand"
              >
                <ArrowRight aria-hidden="true" className="size-4.5" />
              </button>
            </div>
          </section>

          {/* CARD 3: MENING YUTUQLARIM */}
          <section
            aria-labelledby="achievements-heading"
            className="cosmos-card fade-up stagger-4 p-5"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <Trophy aria-hidden="true" className="size-5 text-amber-600 dark:text-amber-400" />
                <h2
                  id="achievements-heading"
                  className="font-display text-base font-extrabold text-ink"
                >{t('dashboard.myAchievements')}</h2>
              </div>
              <button
                type="button"
                aria-label={t('dashboard.viewResults')}
                onClick={onOpenProgress}
                className="grid size-11 cursor-pointer place-items-center rounded-full border border-hairline bg-sand text-slatefine transition-colors hover:bg-sand hover:text-ink"
              >
                <ArrowRight aria-hidden="true" className="size-4" />
              </button>
            </div>

            <div className="mt-4 grid grid-cols-3 gap-2.5 text-center">
              {/* Badge 1: Streak */}
              <div className="flex flex-col items-center rounded-2xl border border-hairline bg-sand p-2.5">
                <div className="grid size-13 place-items-center rounded-2xl bg-gradient-to-br from-amber-300 via-amber-500 to-orange-600 text-white shadow-lg shadow-amber-500/30">
                  <Star aria-hidden="true" className="size-6 fill-white" />
                </div>
                <p className="mt-2 text-xs font-extrabold text-ink">
                  {formatCount(language, 'day', profile?.streakDays ?? 0)}</p>
                <p className="text-[12px] text-slatefine">{t('dashboard.consecutiveLower')}</p>
              </div>

              {/* Badge 2: Completed Lessons */}
              <div className="flex flex-col items-center rounded-2xl border border-hairline bg-sand p-2.5">
                <div className="grid size-13 place-items-center rounded-2xl bg-gradient-to-br from-indigo-400 via-purple-500 to-amber-500 text-white shadow-lg shadow-purple-500/30">
                  <BookOpen aria-hidden="true" className="size-6" />
                </div>
                <p className="mt-2 text-xs font-extrabold text-ink">
                  {formatCount(language, 'lesson', totalCompletedAllCourses)}</p>
                <p className="text-[12px] text-slatefine">{t('dashboard.completed')}</p>
              </div>

              {/* Badge 3: Mastery / XP */}
              <div className="flex flex-col items-center rounded-2xl border border-hairline bg-sand p-2.5">
                <div className="grid size-13 place-items-center rounded-2xl bg-gradient-to-br from-fuchsia-400 via-purple-600 to-indigo-700 text-white shadow-lg shadow-fuchsia-500/30">
                  <Gem aria-hidden="true" className="size-6" />
                </div>
                <p className="mt-2 text-xs font-extrabold text-ink">
                  {masteredSkillsCount > 0
                    ? t('dynamic.masteredTopics', { count: masteredSkillsCount })
                    : `${profile?.xp ?? 0} XP`}
                </p>
                <p className="text-[12px] text-slatefine">
                  {masteredSkillsCount > 0 || (profile?.xp ?? 0) > 0
                    ? t('dashboard.excellent')
                    : t('dashboard.readyToStart')}
                </p>
              </div>
            </div>
          </section>
        </div>
      </div>

      {/* =====================================================================
          B2B GROUP ASSIGNMENTS (gracefully hidden in demo or when empty)
         ===================================================================== */}
      <StudentGroupAssignments
        completedLessonIds={profile?.completedLessonIds ?? []}
        onOpenAssignment={(assignment) => {
          void (async () => {
            if (assignment.courseId && assignment.courseId !== course?.id) {
              try {
                await selectCourse(assignment.courseId);
              } catch { /* stay on current course if switch fails */ }
            }
            if (assignment.lessonId) onContinueLesson(assignment.lessonId);
            else onOpenRoadmap();
          })();
        }}
      />

      {/* =====================================================================
          5-STEP ADAPTIVE LEARNING LOOP & EXPLAINABLE AI (6 PERSONALIZATION INPUTS)
         ===================================================================== */}
      {adaptiveBundle && <AdaptiveCyclePanel
        cycle={adaptiveBundle.cycle}
        factors={adaptiveBundle.factors}
        dailyTasks={adaptiveBundle.dailyTasks}
        onStepAction={handleCycleStepAction}
        onLaunchTask={handleLaunchMicroTask}
        onPrimaryAction={() =>
          !started ? onOpenCourses() : nextId ? onContinueLesson(nextId) : onOpenRoadmap()
        }
        primaryActionLabel={!started ? t('adaptive.cycleActionSetup') : t('adaptive.cycleActionOpen')}
      />}

      {/* =====================================================================
          BOTTOM ROW: Davom eting | Umumiy rivojlaniş | Haftalik natija
         ===================================================================== */}
      <div className="grid items-stretch gap-5 lg:grid-cols-12">
        {/* BOTTOM 1: DAVOM ETING */}
        <section
          aria-labelledby="continue-card-heading"
          className="fade-up stagger-4 flex min-w-0 flex-col justify-between space-y-3 lg:col-span-5"
        >
          <h2
            id="continue-card-heading"
            className="font-display text-lg font-extrabold tracking-tight text-ink"
          >{t('dashboard.continue')}</h2>

          <div className="cosmos-card flex min-w-0 flex-1 items-center gap-3 p-4 sm:gap-4">
            {/* Lesson Media Thumbnail */}
            <div className="relative grid h-24 w-24 shrink-0 place-items-center overflow-hidden rounded-2xl border border-purple-300/25 bg-gradient-to-br from-[#312E81] via-[#4C1D95] to-[#1E1B4B] sm:w-32">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_30%_25%,rgba(56,189,248,0.35),transparent_60%)]"
              />
              <button
                type="button"
                aria-label={t('dashboard.currentLesson')}
                onClick={() =>
                  !started
                    ? onOpenCourses()
                    : nextId
                    ? onContinueLesson(nextId)
                    : onOpenRoadmap()
                }
                className="relative z-10 grid size-11 cursor-pointer place-items-center rounded-full bg-white/90 text-[#4F46E5] shadow-lg transition-transform hover:scale-105"
              >
                <Play aria-hidden="true" className="size-4 fill-[#4F46E5]" />
              </button>
              <span className="absolute right-1.5 bottom-1.5 rounded-md bg-slate-950/75 px-1.5 py-0.5 font-mono text-[12px] font-bold text-white">
                {nextTopic?.estimatedMinutes ?? 12}:00
              </span>
            </div>

            <div className="min-w-0 flex-1 space-y-2">
              <h3 className="line-clamp-2 font-display text-sm font-extrabold leading-snug text-ink sm:text-base">
                {nextTitle}
              </h3>
              <p className="truncate text-xs font-medium text-slatefine">
                {activeCourseTitle || t('dashboard.mainSubject')} · {t('path.topicNumber', { number: completed + 1 })}</p>

              <div className="flex items-center gap-2.5 pt-1">
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-sand">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-cyan-400"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
                <span className="font-mono text-xs font-extrabold text-slatefine">
                  {progressPct}%
                </span>
                <button
                  type="button"
                  aria-label={t('tutor.lesson')}
                  onClick={() =>
                    !started
                      ? onOpenCourses()
                      : nextId
                      ? onContinueLesson(nextId)
                      : onOpenRoadmap()
                  }
                  className="grid size-11 shrink-0 cursor-pointer place-items-center rounded-full bg-gradient-to-br from-[#8B5CF6] to-[#6366F1] text-white shadow-md shadow-purple-500/35"
                >
                  <Play aria-hidden="true" className="size-3.5 fill-current" />
                </button>
              </div>

              {!mathPilot && !nextId && !roadmapLoading && !roadmapError && skills.length > 0 && (
                <div className="pt-1">
                  <button
                    type="button"
                    disabled={generating}
                    onClick={() => void generate()}
                    className="inline-flex min-h-11 cursor-pointer items-center text-xs font-bold text-path hover:text-ink disabled:opacity-50"
                  >
                    {generating
                      ? t('dashboard.generating')
                      : t('dashboard.generate')}
                  </button>
                </div>
              )}
              {generationError && (
                <p role="alert" className="text-xs text-coral">
                  {generationError}
                </p>
              )}
            </div>
          </div>
        </section>

        {/* BOTTOM 2: UMUMIY RIVOJLANIŞ */}
        <section
          aria-labelledby="overall-progress-heading"
          className="cosmos-card fade-up stagger-5 flex min-w-0 flex-col justify-between p-5 lg:col-span-4"
        >
          <div className="flex items-center gap-2">
            <ChartNoAxesColumn aria-hidden="true" className="size-4.5 text-path" />
            <h2
              id="overall-progress-heading"
              className="font-display text-base font-extrabold text-ink"
            >{t('dashboard.overall')}</h2>
          </div>

          <div className="mt-4 flex items-center gap-5">
            {/* Glowing SVG Donut */}
            <div className="relative grid size-26 shrink-0 place-items-center">
              <svg viewBox="0 0 100 100" aria-hidden="true" className="-rotate-90 size-full">
                <defs>
                  <linearGradient id="cosmosDonutGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#10B981" />
                    <stop offset="50%" stopColor="#22D3EE" />
                    <stop offset="100%" stopColor="#A855F7" />
                  </linearGradient>
                </defs>
                <circle
                  cx="50"
                  cy="50"
                  r="40"
                  fill="none"
                  stroke="var(--color-muted)"
                  strokeWidth="10"
                />
                <circle
                  cx="50"
                  cy="50"
                  r="40"
                  fill="none"
                  stroke="url(#cosmosDonutGrad)"
                  strokeWidth="10"
                  strokeLinecap="round"
                  pathLength="100"
                  strokeDasharray={`${overallMastery} 100`}
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="font-display text-xl font-extrabold text-ink">
                  {overallMastery}%
                </span>
                <span className="text-[12px] font-semibold text-slatefine">{t('dashboard.total')}</span>
              </div>
            </div>

            <div className="min-w-0 flex-1 space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-slatefine">
                  <span className="size-2.5 rounded-full bg-emerald-400 shadow-[0_0_8px_#34D399]" />{t('dashboard.completedLessons')}</span>
                <strong className="font-mono font-extrabold text-ink">
                  {totalCompletedAllCourses}
                </strong>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-slatefine">
                  <span className="size-2.5 rounded-full bg-purple-400 shadow-[0_0_8px_#C084FC]" />{t('path.evaluatedTopics')}</span>
                <strong className="font-mono font-extrabold text-ink">
                  {mathPilot ? mathTopics.filter((node) => (node.mastery?.answered ?? 0) > 0).length : scoreValues.length}
                </strong>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-slatefine">
                  <span className="size-2.5 rounded-full bg-cyan-400 shadow-[0_0_8px_#22D3EE]" />{t('progress.achievements')}</span>
                <strong className="font-mono font-extrabold text-ink">
                  {earnedBadgesCount}
                </strong>
              </div>
            </div>
          </div>
        </section>

        {/* BOTTOM 3: HAFTALIK NATIJA */}
        <section
          aria-labelledby="weekly-result-heading"
          className="cosmos-card fade-up stagger-6 flex min-w-0 flex-col justify-between p-5 lg:col-span-3"
        >
          <div className="flex items-center gap-2">
            <ChartNoAxesColumn aria-hidden="true" className="size-4.5 text-brand-dark" />
            <h2
              id="weekly-result-heading"
              className="font-display text-base font-extrabold text-ink"
            >{t('dashboard.weekly')}</h2>
          </div>

          <div className="mt-4">
            {activityFailed ? (
              <div role="alert" className="space-y-2 text-sm text-slatefine">
                <p>{t('progress.activityFailed')}</p>
                <Button variant="outline" size="sm" onClick={() => setActivityRetry((count) => count + 1)}>
                  {t('courses.retry')}
                </Button>
              </div>
            ) : activity === null ? (
              <p role="status" className="text-sm text-slatefine">{t('common.loading')}</p>
            ) : <WeeklyActivity days={activity} dailyMinutes={dailyTarget} />}
          </div>
        </section>
      </div>

      {/* MOBILE PREMIUM TA'LIM CARD (shown on <1024px where sidebar is hidden) */}
      <section
        aria-label={t('dashboard.premium')}
        className="fade-up rounded-xl border border-hairline bg-paper p-4 lg:hidden"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex size-10 items-center justify-center rounded-xl bg-sand text-slatefine">
            <Crown aria-hidden="true" className="size-5" />
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-hairline px-3 py-1 text-xs font-extrabold text-slatefine">
            <Clock aria-hidden="true" className="size-3.5" />{t('dashboard.soon')}</span>
        </div>
        <h2 className="mt-3 font-display text-lg font-bold text-ink">{t('dashboard.premium')}</h2>
        <p className="mt-1 text-xs leading-relaxed text-slatefine">{t('dashboard.premiumDescription')}</p>
        <button
          type="button"
          onClick={() => setPremiumSoonOpen(true)}
          className="mt-2 inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-md text-sm font-semibold text-brand-dark hover:underline"
        >{t('dashboard.subscribe')}<ArrowRight aria-hidden="true" className="size-4" />
        </button>
        {premiumSoonOpen && (
          <p
            role="status"
            aria-live="polite"
            className="fade-up mt-3 flex items-center justify-center gap-1.5 rounded-xl border border-hairline bg-sand px-3 py-2.5 text-center text-xs font-bold text-ink"
          >
            <Sparkles aria-hidden="true" className="size-4 shrink-0 text-brand-dark" />{t('dashboard.comingSoon')}</p>
        )}
      </section>
    </div>
  );
}
