import { ADAPTIVE_THRESHOLDS } from '@/core/constants/adaptiveThresholds';
import { DailyTimeCommitment, OnboardingGoal } from '@/core/types/common';
import { Course } from '../entities/Course';
import { LearnerProfile } from '../entities/LearnerProfile';
import { LearningPath, LearningPathNode, getLocalizedNodeDescription, getLocalizedNodeTitle } from '../entities/LearningPathNode';
import { DailyMicroTask, ExplainableFactor } from '../entities/Recommendation';
import { Skill, getLocalizedSkillName } from '../entities/Skill';
import { SkillScore } from '../entities/SkillScore';
import { SkillScoringEngine } from './SkillScoringEngine';

export type AdaptiveStepId = 1 | 2 | 3 | 4 | 5;
export type AdaptiveStepKey = 'diagnostic' | 'profile' | 'path' | 'practice' | 'progress';

export interface AdaptiveStepState {
  step: AdaptiveStepId;
  code: '01' | '02' | '03' | '04' | '05';
  key: AdaptiveStepKey;
  status: 'completed' | 'active' | 'upcoming';
  metricLabel: string;
}

export interface AdaptiveCycleSnapshot {
  activeStep: AdaptiveStepId;
  steps: AdaptiveStepState[];
  loopUpdateSummary: string;
  weakestSkillName: string | null;
  weakestScore: number | null;
  strongSkillsCount: number;
  weakSkillsCount: number;
  needsReinforcement: boolean;
  activeNodeTitle: string | null;
}

export interface AdaptiveSkillDelta {
  skillId: string;
  skillName: string;
  baseline: number;
  current: number;
  delta: number;
  status: 'gap_detected' | 'reinforcing' | 'closed_gap' | 'mastered' | 'unassessed';
}

export interface AdaptiveEffectivenessMetrics {
  hasDiagnosticBaseline: boolean;
  baselineScore: number;
  currentScore: number;
  growthDelta: number;
  detectedGapsCount: number;
  closedGapsCount: number;
  adaptiveUpdatesCount: number;
  dailyMinutesBudget: DailyTimeCommitment;
  paceEfficiencyPct: number;
  skillDeltas: AdaptiveSkillDelta[];
}

export interface AdaptiveContextInput {
  course?: Course | null;
  profile?: LearnerProfile | null;
  skills: Skill[];
  skillScores: Record<string, SkillScore>;
  roadmap?: LearningPath | null;
  locale?: 'uz' | 'ru';
  language?: 'uz' | 'ru';
}

function resolveInputLanguage(input: AdaptiveContextInput): 'uz' | 'ru' {
  return input.locale === 'ru' || input.language === 'ru' ? 'ru' : 'uz';
}

const GOAL_LABEL_UZ: Record<OnboardingGoal, string> = {
  mastery: 'Asosiy mavzularni o‘zlashtirish',
  exam_prep: 'Imtihon va testlarga tayyorgarlik',
  skills_boost: 'Amaliy ko‘nikmalarni kuchaytirish',
};

const GOAL_LABEL_RU: Record<OnboardingGoal, string> = {
  mastery: 'Освоение базовых тем',
  exam_prep: 'Подготовка к экзаменам',
  skills_boost: 'Усиление практических навыков',
};

function getMasteryLabel(score: number, lang: 'uz' | 'ru'): string {
  if (lang === 'ru') {
    if (score >= 80) return 'Освоено';
    if (score >= 70) return 'Уверенно';
    if (score >= 50) return 'Развивается';
    return 'Требует укрепления';
  }
  return SkillScoringEngine.getMasteryLabelUz(score);
}

function resolveCourseId(input: AdaptiveContextInput): string | undefined {
  return input.course?.id ?? input.roadmap?.courseId ?? input.profile?.selectedCourseId;
}

function resolveEffectiveContext(input: AdaptiveContextInput): {
  courseId?: string;
  skills: Skill[];
  skillScores: Record<string, SkillScore>;
  placementSkillScores: Record<string, SkillScore>;
  isMathPilot: boolean;
  mathObjectives: LearningPathNode[];
} {
  const lang: 'uz' | 'ru' = resolveInputLanguage(input);
  const courseId = resolveCourseId(input);
  const placementSkillScores: Record<string, SkillScore> = courseId
    ? (input.profile?.placementSkillScoresByCourse?.[courseId] ?? {})
    : {};
  const mergedScores: Record<string, SkillScore> = {
    ...placementSkillScores,
    ...input.skillScores,
  };
  const mergedSkills: Skill[] = [...input.skills];
  const mathObjectives = (input.roadmap?.nodes ?? []).filter(
    (node) => Boolean(node.mastery) && !node.isOptional
  );
  const isMathPilot = mathObjectives.length > 0;

  if (isMathPilot) {
    for (const node of mathObjectives) {
      if (!mergedSkills.some((s) => s.id === node.skillId)) {
        mergedSkills.push({
          id: node.skillId,
          courseId: node.courseId,
          name: getLocalizedNodeTitle(node, lang),
          nameRu: node.titleRu,
          code: node.skillId.toUpperCase(),
          description: getLocalizedNodeDescription(node, lang),
          descriptionRu: node.descriptionRu,
          order: node.order,
          iconName: 'calculator',
        });
      }
      if (node.mastery && node.mastery.answered > 0) {
        const rawPct = Math.round((100 * node.mastery.correct) / node.mastery.answered);
        const pilotScore =
          node.status === 'reinforcement' || node.mastery.state === 'needs_review'
            ? Math.min(rawPct, 45)
            : rawPct;
        mergedScores[node.skillId] = {
          skillId: node.skillId,
          courseId: node.courseId,
          score: pilotScore,
          lastUpdated: input.roadmap?.updatedAt ?? Date.now(),
          masteryLevel: SkillScoringEngine.getMasteryLevel(pilotScore),
        };
      }
    }
  }

  return {
    courseId,
    skills: mergedSkills,
    skillScores: mergedScores,
    placementSkillScores,
    isMathPilot,
    mathObjectives,
  };
}

function findWeakestSkill(
  skills: Skill[],
  skillScores: Record<string, SkillScore>
): { skill: Skill | null; scoreObj: SkillScore | null } {
  let weakest: SkillScore | null = null;
  for (const sc of Object.values(skillScores)) {
    if (!weakest || sc.score < weakest.score) {
      weakest = sc;
    }
  }
  if (!weakest) return { skill: null, scoreObj: null };
  const skill = skills.find((s) => s.id === weakest!.skillId) ?? null;
  return { skill, scoreObj: weakest };
}

function resolveActiveNode(roadmap: LearningPath | null | undefined): LearningPathNode | null {
  if (!roadmap || roadmap.nodes.length === 0) return null;
  const highestCompleted = [...roadmap.nodes]
    .filter((n) => !n.isReinforcement && !n.isOptional && n.status === 'completed')
    .sort((a, b) => a.order - b.order)
    .at(-1);
  return (
    roadmap.nodes.find((n) => n.id === roadmap.activeNodeId) ||
    roadmap.nodes.find(
      (n) => n.status === 'reinforcement' || n.status === 'available' || n.status === 'in_progress'
    ) ||
    highestCompleted ||
    roadmap.nodes[0]
  );
}

function resolveReinforcementTargetNodeId(
  roadmap: LearningPath | null | undefined,
  weakestSkillId: string
): string {
  if (roadmap) {
    const activeReinf = roadmap.nodes.find(
      (n) => n.isReinforcement && n.skillId === weakestSkillId && n.status !== 'completed'
    );
    if (activeReinf) return activeReinf.id;

    const anyReinf = roadmap.nodes.find(
      (n) => n.isReinforcement && n.skillId === weakestSkillId
    );
    if (anyReinf) return anyReinf.id;

    const baseNode =
      roadmap.nodes.find(
        (n) => !n.isReinforcement && n.skillId === weakestSkillId && n.status !== 'completed'
      ) ?? roadmap.nodes.find((n) => !n.isReinforcement && n.skillId === weakestSkillId);
    if (baseNode) {
      return baseNode.mastery ? baseNode.id : `reinf_${baseNode.id}`;
    }
  }
  return `reinf_${weakestSkillId}`;
}

function collectCourseCompletedReinforcements(
  courseId: string | undefined,
  course: Course | null | undefined,
  roadmap: LearningPath | null | undefined,
  skills: Skill[],
  profile: LearnerProfile | null | undefined
): Set<string> {
  const result = new Set<string>();
  const rawCompleted = profile?.completedReinforcementIds ?? [];
  const rawSet = new Set(rawCompleted);

  if (roadmap) {
    for (const node of roadmap.nodes) {
      if (node.isReinforcement && (node.status === 'completed' || rawSet.has(node.id))) {
        result.add(node.id);
      }
    }
  }

  if (!roadmap && !course && !courseId) {
    for (const rid of rawCompleted) {
      result.add(rid);
    }
    return result;
  }

  for (const rid of rawCompleted) {
    const matchesRoadmapNode =
      roadmap?.nodes.some(
        (n) =>
          n.id === rid ||
          (!n.isReinforcement && rid === `reinf_${n.id}`) ||
          Boolean(n.targetLessonId && rid === `reinf_lesson_${n.targetLessonId}`)
      ) ?? false;
    const matchesCourseLesson =
      course?.lessons.some((lid) => rid === `reinf_lesson_${lid}`) ?? false;
    const matchesCoursePrefix = Boolean(courseId && rid.startsWith(`reinf_${courseId}_`));
    const matchesSkillFallback =
      !roadmap && skills.some((sk) => rid === `reinf_${sk.id}`);

    if (matchesRoadmapNode || matchesCourseLesson || matchesCoursePrefix || matchesSkillFallback) {
      result.add(rid);
    }
  }

  return result;
}

function hasSkillCompletedReinforcement(
  skillId: string,
  courseId: string | undefined,
  roadmap: LearningPath | null | undefined,
  completedCourseReinfIds: Set<string>
): boolean {
  for (const rid of completedCourseReinfIds) {
    if (rid === `reinf_${skillId}` || (courseId && rid === `reinf_${courseId}_${skillId}`)) {
      return true;
    }
    if (
      roadmap?.nodes.some(
        (n) =>
          n.skillId === skillId &&
          (n.id === rid || (!n.isReinforcement && rid === `reinf_${n.id}`))
      )
    ) {
      return true;
    }
  }
  return false;
}

/**
 * Pure domain engine implementing BilimYo'l's 5-step Adaptive Learning Cycle,
 * 6-input Explainable AI transparent reasoning, and honest cycle effectiveness metrics.
 */
export class AdaptiveCycleEngine {
  public static evaluateCycle(input: AdaptiveContextInput): AdaptiveCycleSnapshot {
    const lang: 'uz' | 'ru' = resolveInputLanguage(input);
    const isRu = lang === 'ru';
    const { course, profile, roadmap } = input;
    const {
      courseId,
      skills,
      skillScores,
      isMathPilot,
      mathObjectives,
    } = resolveEffectiveContext(input);

    const scoreValues = Object.values(skillScores);
    const hasDiagnostics =
      scoreValues.length > 0 ||
      Boolean(courseId && profile?.placementScoreByCourse?.[courseId] != null);

    const completedLessonsCount = course
      ? course.lessons.filter((id) => profile?.completedLessonIds.includes(id)).length
      : (profile?.completedLessonIds.length ?? 0);
    const completedNodesCount = roadmap
      ? roadmap.nodes.filter(
          (n) => !n.isReinforcement && !n.isOptional && n.status === 'completed'
        ).length
      : (profile?.completedNodeIds.length ?? 0);
    const completedReinforcementsCount = collectCourseCompletedReinforcements(
      courseId,
      course,
      roadmap,
      skills,
      profile
    ).size;

    const weakScores = scoreValues.filter((s) => s.score < ADAPTIVE_THRESHOLDS.TARGETED_PRACTICE_MIN);
    const strongScores = scoreValues.filter((s) => s.score >= ADAPTIVE_THRESHOLDS.STANDARD_MIN);
    const { skill: weakestSkill, scoreObj: weakestScoreObj } = findWeakestSkill(skills, skillScores);
    const activeNode = resolveActiveNode(roadmap);
    const activeNodeTitle = activeNode ? getLocalizedNodeTitle(activeNode, lang) : null;
    const weakestSkillTitle = weakestSkill ? getLocalizedSkillName(weakestSkill, lang) : null;

    const hasPilotRemediation = mathObjectives.some(
      (n) =>
        n.status === 'reinforcement' ||
        n.mastery?.state === 'needs_review' ||
        Boolean(n.mastery?.reviewDue)
    );
    const needsReinforcement =
      weakScores.length > 0 ||
      hasPilotRemediation ||
      Boolean(
        activeNode &&
          (activeNode.isReinforcement ||
            activeNode.status === 'reinforcement' ||
            activeNode.mastery?.state === 'needs_review')
      );

    const hasPracticeActivity =
      completedLessonsCount > 0 || completedReinforcementsCount > 0 || completedNodesCount > 0;
    const hasCourseConfigured = Boolean(
      (course && profile?.courseLevels?.[course.id]) ||
        hasDiagnostics ||
        hasPracticeActivity ||
        isMathPilot
    );
    const hasPathSelected = Boolean(hasCourseConfigured && (roadmap?.nodes.length || activeNode));
    const hasProgressMeasured = hasPracticeActivity && (hasDiagnostics || isMathPilot);

    let activeStep: AdaptiveStepId = 1;
    if (!hasDiagnostics && !hasPracticeActivity) {
      activeStep = 1;
    } else if (hasPracticeActivity && hasProgressMeasured) {
      activeStep = 5;
    } else if (hasPracticeActivity) {
      activeStep = 4;
    } else if (hasPathSelected) {
      activeStep = 3;
    } else {
      activeStep = 2;
    }

    const stepStatus = (
      stepNum: AdaptiveStepId,
      _doneCondition: boolean
    ): AdaptiveStepState['status'] => {
      if (activeStep === stepNum) return 'active';
      if (stepNum < activeStep) return 'completed';
      return 'upcoming';
    };

    const overall =
      scoreValues.length > 0
        ? SkillScoringEngine.computeOverallScore(skillScores)
        : isMathPilot && mathObjectives.length > 0
        ? Math.round((100 * completedNodesCount) / mathObjectives.length)
        : 0;

    const doneTasks = Math.max(completedLessonsCount, completedNodesCount) + completedReinforcementsCount;

    const steps: AdaptiveStepState[] = [
      {
        step: 1,
        code: '01',
        key: 'diagnostic',
        status: stepStatus(1, hasDiagnostics || hasPracticeActivity),
        metricLabel: hasDiagnostics
          ? isRu
            ? `Оценено навыков: ${scoreValues.length}`
            : `${scoreValues.length} ko‘nikma baholangan`
          : hasCourseConfigured
          ? isRu
            ? 'План выбран'
            : 'Reja tanlangan'
          : isRu
          ? 'Стартовая проверка'
          : 'Boshlang‘ich tekshiruv',
      },
      {
        step: 2,
        code: '02',
        key: 'profile',
        status: stepStatus(2, hasDiagnostics || hasPracticeActivity),
        metricLabel:
          hasDiagnostics || hasPracticeActivity
            ? weakScores.length > 0
              ? isRu
                ? `${weakScores.length} пробел · ${strongScores.length} сильных`
                : `${weakScores.length} bo‘shliq · ${strongScores.length} kuchli`
              : isRu
              ? `Сильных тем: ${strongScores.length}`
              : `${strongScores.length} kuchli mavzu`
            : isRu
            ? 'Анализ пробелов'
            : 'Bo‘shliqlar tahlili',
      },
      {
        step: 3,
        code: '03',
        key: 'path',
        status: stepStatus(3, hasPathSelected),
        metricLabel: activeNodeTitle ?? (isRu ? 'Подбор следующего шага' : 'Mos qadam tanlanadi'),
      },
      {
        step: 4,
        code: '04',
        key: 'practice',
        status: stepStatus(4, hasPracticeActivity),
        metricLabel: needsReinforcement
          ? isRu
            ? `Закрепление: ${weakestSkillTitle ?? activeNodeTitle ?? 'слабая тема'}`
            : `Mustahkamlash: ${weakestSkillTitle ?? activeNodeTitle ?? 'zaif mavzu'}`
          : isRu
          ? `Выполнено шагов: ${doneTasks}`
          : `${doneTasks} mashq bajarilgan`,
      },
      {
        step: 5,
        code: '05',
        key: 'progress',
        status: stepStatus(5, hasProgressMeasured),
        metricLabel: hasProgressMeasured
          ? isRu
            ? `Освоение: ${overall}%`
            : `${overall}% o‘zlashtirish`
          : isRu
          ? 'Повторная оценка'
          : 'Qayta o‘lchash',
      },
    ];

    const hasTargetedPractice =
      !needsReinforcement &&
      Boolean(
        weakestSkill &&
          weakestScoreObj &&
          weakestScoreObj.score >= ADAPTIVE_THRESHOLDS.TARGETED_PRACTICE_MIN &&
          weakestScoreObj.score <= ADAPTIVE_THRESHOLDS.TARGETED_PRACTICE_MAX
      );

    const focusTopicLabel = weakestSkillTitle ?? activeNodeTitle ?? (isRu ? 'Тема' : 'Mavzu');
    const nextTopicLabel = activeNodeTitle ?? (isRu ? 'следующая тема' : 'keyingi mavzu');

    const loopUpdateSummary =
      !hasDiagnostics && !hasPracticeActivity
        ? isRu
          ? 'Сразу после диагностики или первого урока следующий персональный шаг обновится автоматически.'
          : 'Diagnostika yoki ilk dars natijasi profilga yozilishi bilan keyingi shaxsiy qadam avtomatik yangilanadi.'
        : needsReinforcement && (weakestSkill || activeNode)
        ? isRu
          ? `По теме «${focusTopicLabel}» зафиксирован результат ${weakestScoreObj?.score ?? 0}% — следующим шагом выбрано упражнение на закрепление.`
          : `"${focusTopicLabel}" mavzusida ${weakestScoreObj?.score ?? 0}% ko‘rsatkich qayd etildi — shu sababli keyingi qadam sifatida mustahkamlash mashqi tanlandi.`
        : hasTargetedPractice && weakestSkillTitle
        ? isRu
          ? `Тема «${weakestSkillTitle}» на уровне ${weakestScoreObj?.score ?? 0}% (50–69%) — рекомендована целевая практика для выхода на 70%+.`
          : `"${weakestSkillTitle}" mavzusi ${weakestScoreObj?.score ?? 0}% (50–69%) darajada — 70%+ mustahkam natija uchun maqsadli mashq tavsiya qilindi.`
        : isRu
        ? `По итогам практики общее освоение достигло ${overall}%, открыт этап «${nextTopicLabel}».`
        : `So‘nggi natijalar asosida umumiy o‘zlashtirish ${overall}% ga yetdi va navbatdagi bosqich "${nextTopicLabel}" ochildi.`;

    return {
      activeStep,
      steps,
      loopUpdateSummary,
      weakestSkillName: weakestSkillTitle,
      weakestScore: weakestScoreObj?.score ?? null,
      strongSkillsCount: strongScores.length,
      weakSkillsCount: weakScores.length,
      needsReinforcement,
      activeNodeTitle,
    };
  }

  public static buildExplainableFactors(input: AdaptiveContextInput): ExplainableFactor[] {
    const lang: 'uz' | 'ru' = resolveInputLanguage(input);
    const isRu = lang === 'ru';
    const { course, profile, roadmap } = input;
    const { skills, skillScores, mathObjectives, isMathPilot } = resolveEffectiveContext(input);
    const scoreValues = Object.values(skillScores);
    const completedNodesCount = mathObjectives.filter((n) => n.status === 'completed').length;
    const overall =
      scoreValues.length > 0
        ? SkillScoringEngine.computeOverallScore(skillScores)
        : isMathPilot && mathObjectives.length > 0
        ? Math.round((100 * completedNodesCount) / mathObjectives.length)
        : 0;
    const { skill: weakestSkill, scoreObj: weakestScoreObj } = findWeakestSkill(skills, skillScores);
    const weakestSkillTitle = weakestSkill ? getLocalizedSkillName(weakestSkill, lang) : null;
    const goal = profile?.goal ?? 'mastery';
    const dailyMinutes = profile?.dailyMinutes ?? 15;
    const completedLessons = course
      ? course.lessons.filter((id) => profile?.completedLessonIds.includes(id)).length
      : (profile?.completedLessonIds.length ?? 0);
    const completedCount = Math.max(completedLessons, completedNodesCount);
    const streakDays = profile?.streakDays ?? 0;
    const activeNode = resolveActiveNode(roadmap);
    const activeNodeTitle = activeNode ? getLocalizedNodeTitle(activeNode, lang) : null;

    const speedLabel =
      completedCount >= 4 || streakDays >= 5
        ? isRu
          ? 'Высокий темп'
          : 'Yuqori sur’at'
        : completedCount >= 1
        ? isRu
          ? 'Стабильный ритм'
          : 'Barqaror ritm'
        : isRu
        ? 'Стартовый темп'
        : 'Boshlang‘ich temp';

    const weakCount = scoreValues.filter(
      (s) => s.score < ADAPTIVE_THRESHOLDS.TARGETED_PRACTICE_MIN
    ).length;
    const targetedCount = scoreValues.filter(
      (s) =>
        s.score >= ADAPTIVE_THRESHOLDS.TARGETED_PRACTICE_MIN &&
        s.score <= ADAPTIVE_THRESHOLDS.TARGETED_PRACTICE_MAX
    ).length;
    const focusTopicLabel = weakestSkillTitle ?? activeNodeTitle ?? (isRu ? 'Тема' : 'Mavzu');

    return [
      {
        key: 'goal',
        label: isRu ? 'Цель' : 'Maqsad',
        value: isRu ? GOAL_LABEL_RU[goal] : GOAL_LABEL_UZ[goal],
        impact:
          goal === 'exam_prep'
            ? isRu
              ? 'Приоритет отдан контрольным точкам и самым слабым темам.'
              : 'Nazorat bosqichlari va eng zaif mavzular birinchi o‘ringa qo‘yiladi.'
            : goal === 'skills_boost'
            ? isRu
              ? 'Увеличена доля практических и интерактивных заданий.'
              : 'Amaliy mashqlar va interaktiv topshiriqlar ulushi oshiriladi.'
            : isRu
            ? 'Последовательное и прочное освоение базовых тем.'
            : 'Tayanch tushunchalar ketma-ket va mustahkam o‘zlashtiriladi.',
      },
      {
        key: 'skill_profile',
        label: isRu ? 'Профиль навыков' : 'Ko‘nikmalar profili',
        value: weakestSkillTitle
          ? isRu
            ? `Фокус: ${weakestSkillTitle}`
            : `Fokus: ${weakestSkillTitle}`
          : isRu
          ? `Базовых навыков: ${skills.length}`
          : `${skills.length} ta tayanch ko‘nikma`,
        impact: weakestSkill
          ? isRu
            ? `Выбран приоритетом из-за наименьшего балла (${weakestScoreObj?.score ?? 0}%).`
            : `Eng past ko‘rsatkich (${weakestScoreObj?.score ?? 0}%) shu mavzuda aniqlangani uchun ustuvor etib belgilandi.`
          : isRu
          ? 'Карта сильных и слабых сторон строится после диагностики.'
          : 'Diagnostikadan so‘ng kuchli va zaif mavzular xaritasi shakllanadi.',
      },
      {
        key: 'knowledge_level',
        label: isRu ? 'Уровень знаний' : 'Bilim darajasi',
        value:
          scoreValues.length > 0
            ? `${overall}% (${getMasteryLabel(overall, lang)})`
            : isRu
            ? 'Ожидается диагностика'
            : 'Boshlang‘ich baholash kutilmoqda',
        impact:
          scoreValues.length > 0 && overall < 50
            ? isRu
              ? 'Рекомендуется закрыть базовый пробел перед переходом дальше.'
              : 'Murakkab bosqichga o‘tishdan oldin asosiy bo‘shliqni yopish tavsiya qilinadi.'
            : isRu
            ? 'Подобрано задание подходящей сложности для следующего шага.'
            : 'Keyingi bosqichga chiqish uchun mos qiyinlikdagi topshiriq tanlandi.',
      },
      {
        key: 'error_pattern',
        label: isRu ? 'Ошибки и пробелы' : 'Xatolar va bo‘shliq',
        value:
          weakCount > 0
            ? isRu
              ? `Пробелов (<50%): ${weakCount}`
              : `${weakCount} ta bo‘shliq (<50%)`
            : targetedCount > 0
            ? isRu
              ? `Целевая практика (50–69%): ${targetedCount}`
              : `${targetedCount} ta maqsadli mashq (50–69%)`
            : scoreValues.length > 0
            ? isRu
              ? 'Критических пробелов нет'
              : 'Kritik bo‘shliq yo‘q'
            : isRu
            ? 'Ошибки пока не зафиксированы'
            : 'Xatolar hali qayd etilmagan',
        impact:
          weakCount > 0
            ? isRu
              ? `Добавлено закрепление по теме «${focusTopicLabel}».`
              : `"${focusTopicLabel}" bo‘yicha mustahkamlash mashqi yo‘l xaritasiga qo‘shildi.`
            : targetedCount > 0
            ? isRu
              ? `Рекомендована практика по теме «${focusTopicLabel}» для выхода на 70%+.`
              : `"${focusTopicLabel}" bo‘yicha 70%+ ga chiqish uchun maqsadli mashq tavsiya etildi.`
            : isRu
            ? 'При обнаружении ошибки система автоматически назначит практику.'
            : 'Xato aniqlanishi bilan tizim avtomatik tarzda qayta mashq tavsiya qiladi.',
      },
      {
        key: 'learning_speed',
        label: isRu ? 'Темп обучения' : 'O‘rganish tezligi',
        value: speedLabel,
        impact: isRu
          ? `Завершено уроков: ${completedCount} · серия дней: ${streakDays}.`
          : `${completedCount} dars yakunlangan · ${streakDays} kun ketma-ket faollik asosida qadam yuklamasi moslandi.`,
      },
      {
        key: 'daily_time',
        label: isRu ? 'Дневной бюджет' : 'Kunlik vaqt',
        value: isRu ? `${dailyMinutes} мин / день` : `${dailyMinutes} daqiqa / kun`,
        impact:
          dailyMinutes <= 5
            ? isRu
              ? 'Выделена 1 короткая микро-задача на 5 минут.'
              : '5 daqiqalik mikro-byudjetga mos bitta aniq vazifa ajratildi.'
            : isRu
            ? `Урок и контрольная практика распределены под бюджет ${dailyMinutes} мин.`
            : `${dailyMinutes} daqiqalik byudjetga mos dars va nazorat mashqlari taqsimlandi.`,
      },
    ];
  }

  public static buildDailyMicroTasks(input: AdaptiveContextInput): DailyMicroTask[] {
    const lang: 'uz' | 'ru' = resolveInputLanguage(input);
    const isRu = lang === 'ru';
    const { roadmap, profile } = input;
    const { skills, skillScores } = resolveEffectiveContext(input);
    const dailyMinutes = profile?.dailyMinutes ?? 15;
    const activeNode = resolveActiveNode(roadmap);
    const { skill: weakestSkill, scoreObj: weakestScoreObj } = findWeakestSkill(skills, skillScores);
    const weakestSkillTitle = weakestSkill ? getLocalizedSkillName(weakestSkill, lang) : '';
    const hasScores = Object.keys(skillScores).length > 0;
    const tasks: DailyMicroTask[] = [];
    const usedNodeIds = new Set<string>();

    if (!hasScores) {
      tasks.push({
        id: 'micro_diag',
        title: isRu ? '5-минутная адаптивная диагностика' : '5 daqiqalik adaptiv diagnostika',
        minutes: 5,
        type: 'diagnostic',
        reason: isRu
          ? 'Стартовый шаг для точного определения сильных и слабых тем.'
          : 'Bilim profili va zaif mavzularni aniq xaritalash uchun boshlang‘ich qadam.',
      });
    } else if (
      weakestSkill &&
      weakestScoreObj &&
      weakestScoreObj.score < ADAPTIVE_THRESHOLDS.TARGETED_PRACTICE_MIN
    ) {
      const reinfNodeId = resolveReinforcementTargetNodeId(roadmap, weakestSkill.id);
      usedNodeIds.add(reinfNodeId);
      tasks.push({
        id: 'micro_reinf',
        title: isRu ? `Закрыть пробел: ${weakestSkillTitle}` : `Bo‘shliqni yopish: ${weakestSkillTitle}`,
        minutes: 5,
        type: 'reinforcement',
        targetNodeId: reinfNodeId,
        reason: isRu
          ? `Целевое упражнение для подъёма результата ${weakestScoreObj.score}% выше 50%.`
          : `${weakestScoreObj.score}% natijani 50%+ darajaga ko‘tarish uchun maqsadli mashq.`,
      });
    } else if (
      weakestSkill &&
      weakestScoreObj &&
      weakestScoreObj.score <= ADAPTIVE_THRESHOLDS.TARGETED_PRACTICE_MAX
    ) {
      const targetedNode =
        roadmap?.nodes.find(
          (n) => !n.isReinforcement && n.skillId === weakestSkill.id && n.status !== 'completed' && n.status !== 'locked'
        ) ?? activeNode;
      if (targetedNode?.id) usedNodeIds.add(targetedNode.id);
      tasks.push({
        id: 'micro_targeted',
        title: isRu ? `Целевая практика: ${weakestSkillTitle}` : `Maqsadli mashq: ${weakestSkillTitle}`,
        minutes: 5,
        type: 'reinforcement',
        targetNodeId: targetedNode?.id,
        reason: isRu
          ? `Дополнительная практика для выхода с ${weakestScoreObj.score}% на 70%+.`
          : `${weakestScoreObj.score}% (50–69%) natijani 70%+ mustahkam darajaga olib chiqish uchun qo‘shimcha mashq.`,
      });
    }

    const nextLessonNode =
      activeNode && !usedNodeIds.has(activeNode.id)
        ? activeNode
        : roadmap?.nodes.find(
            (n) =>
              !n.isOptional &&
              !usedNodeIds.has(n.id) &&
              (n.status === 'available' || n.status === 'reinforcement' || n.status === 'in_progress')
          );

    if (nextLessonNode) {
      tasks.push({
        id: `micro_node_${nextLessonNode.id}`,
        title: getLocalizedNodeTitle(nextLessonNode, lang),
        minutes: Math.min(nextLessonNode.estimatedMinutes, dailyMinutes >= 30 ? 15 : 10),
        type: nextLessonNode.isReinforcement ? 'reinforcement' : 'lesson',
        targetNodeId: nextLessonNode.id,
        reason: nextLessonNode.isReinforcement
          ? isRu
            ? 'Этап закрепления предыдущих ошибок.'
            : 'Oldingi xatolarni qayta mustahkamlash bosqichi.'
          : isRu
          ? 'Следующий основной этап вашего учебного пути.'
          : 'Ta’lim yo‘lingizdagi navbatdagi asosiy bosqich.',
      });
    }

    tasks.push({
      id: 'micro_review',
      title: isRu
        ? 'Быстрый разбор 1 вопроса с Yo‘lchi AI'
        : 'Yo‘lchi AI bilan 1 ta tezkor savol-javob tahlili',
      minutes: dailyMinutes >= 60 ? 15 : dailyMinutes >= 30 ? 10 : 5,
      type: 'lesson',
      reason: isRu
        ? 'Формативная обратная связь: проверка понимания правила.'
        : 'Formative feedback: qoidani mustaqil tushuntira olish darajasini tekshirish.',
    });

    const maxTasks = dailyMinutes <= 5 ? 1 : dailyMinutes <= 15 ? 2 : 3;
    return tasks.slice(0, maxTasks);
  }

  public static measureEffectiveness(input: AdaptiveContextInput): AdaptiveEffectivenessMetrics {
    const lang: 'uz' | 'ru' = resolveInputLanguage(input);
    const { course, profile, roadmap } = input;
    const {
      courseId,
      skills,
      skillScores,
      placementSkillScores,
      mathObjectives,
    } = resolveEffectiveContext(input);

    const scoreValues = Object.values(skillScores);
    const hasScores = scoreValues.length > 0;
    const currentScore = hasScores ? SkillScoringEngine.computeOverallScore(skillScores) : 0;

    const explicitPlacementScore =
      courseId != null ? profile?.placementScoreByCourse?.[courseId] : undefined;
    const hasPlacementSkills = Object.keys(placementSkillScores).length > 0;
    const hasDiagnosticBaseline = explicitPlacementScore != null || hasPlacementSkills;

    const completedCourseReinfIds = collectCourseCompletedReinforcements(
      courseId,
      course,
      roadmap,
      skills,
      profile
    );
    const completedLessons = course
      ? course.lessons.filter((id) => profile?.completedLessonIds.includes(id)).length
      : (profile?.completedLessonIds.length ?? 0);
    const completedNodesCount = roadmap
      ? roadmap.nodes.filter(
          (n) => !n.isReinforcement && !n.isOptional && n.status === 'completed'
        ).length
      : mathObjectives.filter((n) => n.status === 'completed').length;
    const completedCourseReinforcements = completedCourseReinfIds.size;

    const hasPracticeActivity =
      completedLessons > 0 || completedCourseReinforcements > 0 || completedNodesCount > 0;

    const baselineScore = hasDiagnosticBaseline
      ? explicitPlacementScore ?? SkillScoringEngine.computeOverallScore(placementSkillScores)
      : 0;

    const growthDelta =
      hasDiagnosticBaseline && hasPracticeActivity && hasScores
        ? Math.max(0, currentScore - baselineScore)
        : 0;

    let detectedGapsCount = 0;
    let closedGapsCount = 0;

    const skillDeltas: AdaptiveSkillDelta[] = skills.map((skill) => {
      const scoreObj = skillScores[skill.id];
      const plcObj = placementSkillScores[skill.id];
      const hasReinforcementCompleted = hasSkillCompletedReinforcement(
        skill.id,
        courseId,
        roadmap,
        completedCourseReinfIds
      );

      if (!scoreObj) {
        return {
          skillId: skill.id,
          skillName: getLocalizedSkillName(skill, lang),
          baseline: plcObj?.score ?? 0,
          current: 0,
          delta: 0,
          status: 'unassessed',
        };
      }

      const skillBaseline = plcObj ? plcObj.score : 0;
      const isGapNow = scoreObj.score < ADAPTIVE_THRESHOLDS.TARGETED_PRACTICE_MIN;
      const hadDiagnosticGap =
        plcObj != null && plcObj.score < ADAPTIVE_THRESHOLDS.TARGETED_PRACTICE_MIN;
      const wasGapClosed =
        hasPracticeActivity &&
        (hasReinforcementCompleted || hadDiagnosticGap) &&
        scoreObj.score >= ADAPTIVE_THRESHOLDS.TARGETED_PRACTICE_MIN;

      if (isGapNow || hasReinforcementCompleted || hadDiagnosticGap) {
        detectedGapsCount += 1;
      }
      if (wasGapClosed) {
        closedGapsCount += 1;
      }

      const status: AdaptiveSkillDelta['status'] =
        scoreObj.score >= ADAPTIVE_THRESHOLDS.STANDARD_MIN
          ? wasGapClosed
            ? 'closed_gap'
            : 'mastered'
          : isGapNow
          ? 'gap_detected'
          : wasGapClosed
          ? 'closed_gap'
          : 'reinforcing';

      return {
        skillId: skill.id,
        skillName: getLocalizedSkillName(skill, lang),
        baseline: skillBaseline,
        current: scoreObj.score,
        delta: plcObj && hasPracticeActivity ? Math.max(0, scoreObj.score - skillBaseline) : 0,
        status,
      };
    });

    const adaptiveUpdatesCount =
      Math.max(completedLessons, completedNodesCount) +
      completedCourseReinforcements +
      (hasDiagnosticBaseline ? 1 : 0);
    const dailyMinutesBudget = profile?.dailyMinutes ?? 15;
    const paceEfficiencyPct = hasPracticeActivity
      ? Math.min(
          100,
          Math.round(
            45 +
              Math.min(
                55,
                Math.max(completedLessons, completedNodesCount) * 14 +
                  completedCourseReinforcements * 18
              )
          )
        )
      : 0;

    return {
      hasDiagnosticBaseline,
      baselineScore,
      currentScore,
      growthDelta,
      detectedGapsCount,
      closedGapsCount,
      adaptiveUpdatesCount,
      dailyMinutesBudget,
      paceEfficiencyPct,
      skillDeltas,
    };
  }
}
