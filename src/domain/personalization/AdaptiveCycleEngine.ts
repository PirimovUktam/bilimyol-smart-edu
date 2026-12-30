import { ADAPTIVE_THRESHOLDS } from '@/core/constants/adaptiveThresholds';
import { DailyTimeCommitment, InitialLevel, OnboardingGoal } from '@/core/types/common';
import { Course } from '../entities/Course';
import { LearnerProfile } from '../entities/LearnerProfile';
import { LearningPath, LearningPathNode } from '../entities/LearningPathNode';
import { DailyMicroTask, ExplainableFactor } from '../entities/Recommendation';
import { Skill } from '../entities/Skill';
import { SkillScore } from '../entities/SkillScore';
import { SkillScoringEngine } from './SkillScoringEngine';
import { formatCount } from '@/core/locales/pluralize';
import { getLocalizedNodeTitle, getLocalizedSkillName } from '@/core/locales/courseLocalization';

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

export type AdaptiveLanguage = 'uz' | 'ru' | 'en';

export interface AdaptiveContextInput {
  course?: Course | null;
  profile?: LearnerProfile | null;
  skills: Skill[];
  skillScores: Record<string, SkillScore>;
  roadmap?: LearningPath | null;
  language?: AdaptiveLanguage;
}

const BASELINE_BY_LEVEL: Record<InitialLevel, number> = {
  beginner: 25,
  intermediate: 45,
  advanced: 65,
};

const GOAL_LABEL: Record<AdaptiveLanguage, Record<OnboardingGoal, string>> = {
  uz: {
    mastery: 'Asosiy mavzularni özlaştiriş',
    exam_prep: 'Imtihon va testlarga tayyorgarlik',
    skills_boost: 'Amaliy könikmalarni kuçaytiriş',
  },
  ru: {
    mastery: 'Уверенное освоение базовых тем',
    exam_prep: 'Подготовка к экзаменам и тестам',
    skills_boost: 'Усиление практических навыков',
  },
  en: {
    mastery: 'Master core topics',
    exam_prep: 'Exam and test preparation',
    skills_boost: 'Boost practical skills',
  },
};

function isWeakOrDeveloping(score: number): boolean {
  return score < ADAPTIVE_THRESHOLDS.STANDARD_MIN;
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

function getCourseLevel(course: Course | null | undefined, profile: LearnerProfile | null | undefined): InitialLevel {
  if (course && profile?.courseLevels?.[course.id]) {
    return profile.courseLevels[course.id];
  }
  return profile?.initialLevel ?? 'beginner';
}

function resolveActiveNode(roadmap: LearningPath | null | undefined): LearningPathNode | null {
  if (!roadmap || roadmap.nodes.length === 0) return null;
  return (
    roadmap.nodes.find((n) => n.id === roadmap.activeNodeId) ||
    roadmap.nodes.find((n) => n.status === 'reinforcement' || n.status === 'available' || n.status === 'in_progress') ||
    roadmap.nodes[0]
  );
}

function localizedNodeTitle(node: LearningPathNode | null | undefined, language: AdaptiveLanguage): string | null {
  if (!node) return null;
  return getLocalizedNodeTitle(node, language);
}

/**
 * Pure domain engine implementing BilimYöl's 5-step Adaptive Learning Cycle,
 * 6-input Explainable AI transparent reasoning, and cycle effectiveness metrics.
 */
export class AdaptiveCycleEngine {
  public static evaluateCycle(input: AdaptiveContextInput): AdaptiveCycleSnapshot {
    const { course, profile, skills, skillScores, roadmap, language = 'uz' } = input;
    const scoreValues = Object.values(skillScores);
    const hasDiagnostics = scoreValues.length > 0;
    const completedLessonsCount = course
      ? course.lessons.filter((id) => profile?.completedLessonIds.includes(id)).length
      : (profile?.completedLessonIds.length ?? 0);
    const completedNodesCount = roadmap
      ? roadmap.nodes.filter((n) => !n.isReinforcement && n.status === 'completed').length
      : (profile?.completedNodeIds.length ?? 0);
    const completedReinforcementsCount = roadmap
      ? roadmap.nodes.filter((n) => n.isReinforcement && n.status === 'completed').length
      : (profile?.completedReinforcementIds.length ?? 0);

    const weakScores = scoreValues.filter((s) => s.score < ADAPTIVE_THRESHOLDS.TARGETED_PRACTICE_MIN);
    const strongScores = scoreValues.filter((s) => s.score >= ADAPTIVE_THRESHOLDS.STANDARD_MIN);
    const { skill: lowestSkill, scoreObj: lowestScoreObj } = findWeakestSkill(skills, skillScores);
    const hasActionableWeakest = Boolean(
      lowestSkill &&
        lowestScoreObj &&
        isWeakOrDeveloping(lowestScoreObj.score) &&
        lowestScoreObj.score < 100
    );
    const weakestSkill = hasActionableWeakest ? lowestSkill : null;
    const weakestSkillLabel = weakestSkill ? getLocalizedSkillName(weakestSkill, language) : null;
    const weakestScoreObj = hasActionableWeakest ? lowestScoreObj : null;
    const activeNode = resolveActiveNode(roadmap);
    const activeNodeLabel = localizedNodeTitle(activeNode, language);
    const needsReinforcement =
      weakScores.length > 0 || Boolean(activeNode && (activeNode.isReinforcement || activeNode.status === 'reinforcement'));

    const hasCourseConfigured = Boolean(
      course && (profile?.courseLevels?.[course.id] || hasDiagnostics || completedLessonsCount > 0)
    );
    const hasPathSelected = Boolean(hasCourseConfigured && (roadmap?.nodes.length || activeNode));
    const hasPracticeActivity = completedLessonsCount > 0 || completedReinforcementsCount > 0 || completedNodesCount > 0;
    const hasProgressMeasured = hasDiagnostics && (hasPracticeActivity || scoreValues.some((s) => s.score >= 50));

    let activeStep: AdaptiveStepId = 1;
    if (!hasDiagnostics && !hasCourseConfigured) {
      activeStep = 1;
    } else if (!hasDiagnostics) {
      activeStep = 1;
    } else if (needsReinforcement && !hasPracticeActivity) {
      activeStep = 3;
    } else if (hasPracticeActivity && hasProgressMeasured) {
      activeStep = 5;
    } else if (hasPathSelected && needsReinforcement) {
      activeStep = 4;
    } else if (hasPathSelected) {
      activeStep = 3;
    } else {
      activeStep = 2;
    }

    const stepStatus = (stepNum: AdaptiveStepId, doneCondition: boolean): AdaptiveStepState['status'] => {
      if (activeStep === stepNum) return 'active';
      if (doneCondition || stepNum < activeStep) return 'completed';
      return 'upcoming';
    };

    const overall = SkillScoringEngine.computeOverallScore(skillScores);

    const steps: AdaptiveStepState[] = [
      {
        step: 1,
        code: '01',
        key: 'diagnostic',
        status: stepStatus(1, hasDiagnostics),
        metricLabel: hasDiagnostics
          ? language === 'ru'
            ? `Оценено навыков: ${scoreValues.length}`
            : language === 'en'
            ? `${scoreValues.length} skill${scoreValues.length === 1 ? '' : 's'} assessed`
            : `${scoreValues.length} könikma baholangan`
          : hasCourseConfigured
          ? language === 'ru'
            ? 'План выбран'
            : language === 'en'
            ? 'Plan configured'
            : 'Reja tanlangan'
          : language === 'ru'
          ? 'Входная проверка'
          : language === 'en'
          ? 'Initial check'
          : 'Boşlanğiç tekşiruv',
      },
      {
        step: 2,
        code: '02',
        key: 'profile',
        status: stepStatus(2, hasDiagnostics),
        metricLabel: hasDiagnostics
          ? weakScores.length > 0
            ? language === 'ru'
              ? `Пробелы: ${weakScores.length} · Сильные: ${strongScores.length}`
              : language === 'en'
              ? `${weakScores.length} gap${weakScores.length === 1 ? '' : 's'} · ${strongScores.length} strong`
              : `${weakScores.length} böşliq · ${strongScores.length} kuçli`
            : language === 'ru'
            ? `Сильных тем: ${strongScores.length}`
            : language === 'en'
            ? `${strongScores.length} strong topic${strongScores.length === 1 ? '' : 's'}`
            : `${strongScores.length} kuçli mavzu`
          : language === 'ru'
          ? 'Анализ пробелов'
          : language === 'en'
          ? 'Gap analysis'
          : 'Böşliqlar tahlili',
      },
      {
        step: 3,
        code: '03',
        key: 'path',
        status: stepStatus(3, hasPathSelected),
        metricLabel: activeNodeLabel
          ? activeNodeLabel
          : language === 'ru'
          ? 'Подбирается шаг'
          : language === 'en'
          ? 'Selecting next step'
          : 'Mos qadam tanlanadi',
      },
      {
        step: 4,
        code: '04',
        key: 'practice',
        status: stepStatus(4, hasPracticeActivity),
        metricLabel: needsReinforcement
          ? language === 'ru'
            ? `Закрепление: ${weakestSkillLabel ?? 'слабая тема'}`
            : language === 'en'
            ? `Practice: ${weakestSkillLabel ?? 'focus topic'}`
            : `Mustahkamlaş: ${weakestSkillLabel ?? 'zaif mavzu'}`
          : language === 'ru'
          ? `Выполнено: ${completedLessonsCount + completedReinforcementsCount}`
          : language === 'en'
          ? `${completedLessonsCount + completedReinforcementsCount} completed`
          : `${completedLessonsCount + completedReinforcementsCount} maşq bajarilgan`,
      },
      {
        step: 5,
        code: '05',
        key: 'progress',
        status: stepStatus(5, hasProgressMeasured),
        metricLabel: hasDiagnostics
          ? language === 'ru'
            ? `${overall}% освоения`
            : language === 'en'
            ? `${overall}% mastery`
            : `${overall}% özlaştiriş`
          : language === 'ru'
          ? 'Пересчёт прогресса'
          : language === 'en'
          ? 'Progress check'
          : 'Qayta ölçaş',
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

    const loopUpdateSummary = !hasDiagnostics
      ? language === 'ru'
        ? 'После диагностики или первого урока ваш персональный следующий шаг обновится автоматически.'
        : language === 'en'
        ? 'Your personalized next step updates automatically once you complete a diagnostic or first lesson.'
        : 'Diagnostika yoki ilk dars natijasi profilga yozilişi bilan keyingi şaxsiy qadam avtomatik yangilanadi.'
      : needsReinforcement && weakestSkillLabel
      ? language === 'ru'
        ? `По теме «${weakestSkillLabel}» зафиксировано ${weakestScoreObj?.score ?? 0}% — следующим шагом добавлено закрепление.`
        : language === 'en'
        ? `"${weakestSkillLabel}" scored ${weakestScoreObj?.score ?? 0}% — a reinforcement exercise was selected next.`
        : `"${weakestSkillLabel}" mavzusida ${weakestScoreObj?.score ?? 0}% körsatkiç qayd etildi — şu sababli keyingi qadam sifatida mustahkamlaş maşqi tanlandi.`
      : hasTargetedPractice && weakestSkillLabel
      ? language === 'ru'
        ? `Тема «${weakestSkillLabel}» на уровне ${weakestScoreObj?.score ?? 0}% (50–69%) — рекомендуем целевую практику до 70%+.`
        : language === 'en'
        ? `"${weakestSkillLabel}" is at ${weakestScoreObj?.score ?? 0}% (50–69%) — targeted practice is recommended to reach 70%+.`
        : `"${weakestSkillLabel}" mavzusi ${weakestScoreObj?.score ?? 0}% (50–69%) darajada — 70%+ mustahkam natija uçun maqsadli maşq tavsiya qilindi.`
      : language === 'ru'
      ? `Оценённые навыки достигли ${overall}% — открыт следующий шаг «${activeNodeLabel ?? 'следующая тема'}».`
      : language === 'en'
      ? `Assessed skills reached ${overall}% — your next step "${activeNodeLabel ?? 'next topic'}" is ready.`
      : `Sönggi natijalar asosida baholangan könikmalar ${overall}% ga yetdi va navbatdagi bosqiç "${activeNodeLabel ?? 'keyingi mavzu'}" oçildi.`;

    return {
      activeStep,
      steps,
      loopUpdateSummary,
      weakestSkillName: weakestSkillLabel,
      weakestScore: weakestScoreObj?.score ?? null,
      strongSkillsCount: strongScores.length,
      weakSkillsCount: weakScores.length,
      needsReinforcement,
      activeNodeTitle: activeNodeLabel,
    };
  }

  public static buildExplainableFactors(input: AdaptiveContextInput): ExplainableFactor[] {
    const { course, profile, skills, skillScores, roadmap, language = 'uz' } = input;
    const scoreValues = Object.values(skillScores);
    const overall = SkillScoringEngine.computeOverallScore(skillScores);
    const { skill: lowestSkill, scoreObj: lowestScoreObj } = findWeakestSkill(skills, skillScores);
    const goal = profile?.goal ?? 'mastery';
    const dailyMinutes = profile?.dailyMinutes ?? 15;
    const completedCount = course
      ? course.lessons.filter((id) => profile?.completedLessonIds.includes(id)).length
      : (profile?.completedLessonIds.length ?? 0);
    const streakDays = profile?.streakDays ?? 0;
    const activeNode = resolveActiveNode(roadmap);
    const activeNodeLabel = localizedNodeTitle(activeNode, language);

    const speedLabel =
      completedCount >= 4 || streakDays >= 5
        ? language === 'ru' ? 'Высокий темп' : language === 'en' ? 'Fast pace' : 'Yuqori sur’at'
        : completedCount >= 1
        ? language === 'ru' ? 'Стабильный ритм' : language === 'en' ? 'Steady rhythm' : 'Barqaror ritm'
        : language === 'ru' ? 'Стартовый темп' : language === 'en' ? 'Starting pace' : 'Boşlanğiç temp';

    const weakCount = scoreValues.filter((s) => s.score < ADAPTIVE_THRESHOLDS.TARGETED_PRACTICE_MIN).length;
    const targetedCount = scoreValues.filter(
      (s) =>
        s.score >= ADAPTIVE_THRESHOLDS.TARGETED_PRACTICE_MIN &&
        s.score <= ADAPTIVE_THRESHOLDS.TARGETED_PRACTICE_MAX
    ).length;

    const hasWeakSkill = Boolean(
      lowestSkill && lowestScoreObj && lowestScoreObj.score < ADAPTIVE_THRESHOLDS.TARGETED_PRACTICE_MIN
    );
    const hasDevelopingSkill = Boolean(
      lowestSkill &&
        lowestScoreObj &&
        lowestScoreObj.score >= ADAPTIVE_THRESHOLDS.TARGETED_PRACTICE_MIN &&
        lowestScoreObj.score < ADAPTIVE_THRESHOLDS.STANDARD_MIN
    );
    const hasOnlyStrongSkills = Boolean(
      lowestSkill && lowestScoreObj && lowestScoreObj.score >= ADAPTIVE_THRESHOLDS.STANDARD_MIN
    );

    const lowestSkillLabel = lowestSkill ? getLocalizedSkillName(lowestSkill, language) : null;
    const skillProfileValue = hasWeakSkill && lowestSkillLabel
      ? language === 'ru'
        ? `Фокус: ${lowestSkillLabel}`
        : language === 'en'
        ? `Focus: ${lowestSkillLabel}`
        : `Fokus: ${lowestSkillLabel}`
      : hasDevelopingSkill && lowestSkillLabel
      ? language === 'ru'
        ? `Укрепить: ${lowestSkillLabel}`
        : language === 'en'
        ? `Strengthen: ${lowestSkillLabel}`
        : `Mustahkamlaş: ${lowestSkillLabel}`
      : hasOnlyStrongSkills && lowestSkillLabel && lowestScoreObj
      ? scoreValues.length === 1
        ? `${lowestSkillLabel} (${lowestScoreObj.score}%)`
        : language === 'ru'
        ? `Сильный старт (${scoreValues.length})`
        : language === 'en'
        ? `${scoreValues.length} strong skills`
        : `${scoreValues.length} ta mustahkam könikma`
      : language === 'ru'
      ? `Базовых навыков: ${skills.length}`
      : language === 'en'
      ? `${skills.length} core skills`
      : `${skills.length} ta tayanç könikma`;

    const skillProfileImpact = hasWeakSkill && lowestScoreObj
      ? language === 'ru'
        ? `По этой теме зафиксирован результат ${lowestScoreObj.score}%, поэтому она выбрана в приоритет для закрепления.`
        : language === 'en'
        ? `This topic scored ${lowestScoreObj.score}%, so it was prioritized for reinforcement.`
        : `Uşbu mavzuda ${lowestScoreObj.score}% natija qayd etilgani uçun mustahkamlaş ustuvor etib belgilandi.`
      : hasDevelopingSkill && lowestScoreObj
      ? language === 'ru'
        ? `Результат ${lowestScoreObj.score}% — короткая практика поможет уверенно выйти на 70%+.`
        : language === 'en'
        ? `Current score is ${lowestScoreObj.score}% — targeted practice will lift it above 70%.`
        : `Joriy natija ${lowestScoreObj.score}% — maqsadli maşq bilan 70%+ mustahkam darajaga çiqiş tavsiya etiladi.`
      : hasOnlyStrongSkills && lowestSkillLabel && lowestScoreObj
      ? language === 'ru'
        ? `Оценённая тема «${lowestSkillLabel}» освоена на ${lowestScoreObj.score}% без пробелов — можно двигаться к новым темам.`
        : language === 'en'
        ? `Assessed topic "${lowestSkillLabel}" is solid at ${lowestScoreObj.score}% with no gaps — ready for new topics.`
        : `Baholangan "${lowestSkillLabel}" mavzusi ${lowestScoreObj.score}% bilan mustahkam özlaştirildi — keyingi yangi mavzularga ötişga tayyorsiz.`
      : language === 'ru'
      ? 'После диагностики сформируется карта сильных тем и пробелов.'
      : language === 'en'
      ? 'Your map of strengths and gaps will appear after your first check.'
      : 'Diagnostikadan söng kuçli va zaif mavzular xaritasi şakllanadi.';

    return [
      {
        key: 'goal',
        label: language === 'ru' ? 'Цель' : language === 'en' ? 'Goal' : 'Maqsad',
        value: GOAL_LABEL[language][goal],
        impact:
          goal === 'exam_prep'
            ? language === 'ru'
              ? 'В приоритете экзаменационные темы и точность решения.'
              : language === 'en'
              ? 'High-impact exam topics and accuracy are prioritized first.'
              : 'Yuqori ball beruvçi mavzular va test aniqligi birinçi öringa qöyiladi.'
            : goal === 'skills_boost'
            ? language === 'ru'
              ? 'Увеличена доля практики и разбора ошибок.'
              : language === 'en'
              ? 'More hands-on practice and mistake review are included.'
              : 'Amaliy maşqlar va xatoni tuşuniş uluşi oşiriladi.'
            : language === 'ru'
            ? 'Базовые понятия осваиваются последовательно и прочно.'
            : language === 'en'
            ? 'Core concepts are mastered step by step.'
            : 'Tayanç tuşunçalar ketma-ket va mustahkam özlaştiriladi.',
      },
      {
        key: 'skill_profile',
        label: language === 'ru' ? 'Профиль навыков' : language === 'en' ? 'Skill profile' : 'Könikmalar profili',
        value: skillProfileValue,
        impact: skillProfileImpact,
      },
      {
        key: 'knowledge_level',
        label: language === 'ru' ? 'Уровень знаний' : language === 'en' ? 'Knowledge level' : 'Bilim darajasi',
        value:
          scoreValues.length > 0
            ? `${overall}% (${SkillScoringEngine.getMasteryLabel(overall, language)})`
            : language === 'ru'
            ? 'Ожидает начальной оценки'
            : language === 'en'
            ? 'Awaiting initial check'
            : 'Boşlanğiç baholaş kutilmoqda',
        impact:
          overall < 50
            ? language === 'ru'
              ? 'Перед сложными темами рекомендуем закрыть базовый пробел.'
              : language === 'en'
              ? 'Close the foundational gap before advancing to harder steps.'
              : 'Murakkab bosqiçga ötişdan oldin asosiy böşliqni yopiş tavsiya qilinadi.'
            : language === 'ru'
            ? 'Подобрано задание подходящей сложности для следующего шага.'
            : language === 'en'
            ? 'Next task difficulty is matched to your current progress.'
            : 'Keyingi bosqiçga çiqiş uçun mos qiyinlikdagi topşiriq tanlandi.',
      },
      {
        key: 'error_pattern',
        label: language === 'ru' ? 'Ошибки и пробелы' : language === 'en' ? 'Errors & gaps' : 'Xatolar va böşliq',
        value:
          weakCount > 0
            ? language === 'ru'
              ? `Пробелы (<50%): ${weakCount}`
              : language === 'en'
              ? `${weakCount} gap${weakCount === 1 ? '' : 's'} (<50%)`
              : `${weakCount} ta böşliq (<50%)`
            : targetedCount > 0
            ? language === 'ru'
              ? `Целевая практика (50–69%): ${targetedCount}`
              : language === 'en'
              ? `${targetedCount} targeted practice (50–69%)`
              : `${targetedCount} ta maqsadli maşq (50–69%)`
            : scoreValues.length > 0
            ? language === 'ru'
              ? 'Критических пробелов нет'
              : language === 'en'
              ? 'No critical gaps'
              : 'Kritik böşliq yöq'
            : language === 'ru'
            ? 'Ошибки пока не зафиксированы'
            : language === 'en'
            ? 'No mistakes recorded yet'
            : 'Xatolar hali qayd etilmagan',
        impact:
          weakCount > 0
            ? language === 'ru'
              ? `Упражнение на закрепление по теме «${activeNodeLabel ?? lowestSkillLabel ?? 'Тема'}» добавлено в маршрут.`
              : language === 'en'
              ? `Reinforcement practice for "${activeNodeLabel ?? lowestSkillLabel ?? 'Topic'}" was added to your path.`
              : `"${activeNodeLabel ?? lowestSkillLabel ?? 'Mavzu'}" böyiça mustahkamlaş maşqi yöl xaritasiga qöşildi.`
            : targetedCount > 0
            ? language === 'ru'
              ? `По теме «${lowestSkillLabel ?? activeNodeLabel ?? 'Тема'}» предложена практика для выхода на 70%+.`
              : language === 'en'
              ? `Targeted practice for "${lowestSkillLabel ?? activeNodeLabel ?? 'Topic'}" is suggested to reach 70%+.`
              : `"${lowestSkillLabel ?? activeNodeLabel ?? 'Mavzu'}" böyiça 70%+ ga çiqiş uçun maqsadli maşq tavsiya etildi.`
            : language === 'ru'
            ? 'Если появится ошибка, система автоматически предложит повторную практику.'
            : language === 'en'
            ? 'If a mistake occurs, the system automatically suggests targeted review.'
            : 'Xato aniqlanişi bilan tizim avtomatik tarzda qayta maşq tavsiya qiladi.',
      },
      {
        key: 'learning_speed',
        label: language === 'ru' ? 'Темп обучения' : language === 'en' ? 'Learning pace' : 'Örganiş tezligi',
        value: speedLabel,
        impact:
          language === 'ru'
            ? `Завершено уроков: ${completedCount} · серия ${formatCount('ru', 'day', streakDays)} — нагрузка адаптирована.`
            : language === 'en'
            ? `${completedCount} lesson${completedCount === 1 ? '' : 's'} completed · ${streakDays}-day streak — pace adapted.`
            : `${completedCount} dars yakunlangan · ${streakDays} kun ketma-ket faollik asosida qadam yuklamasi moslandi.`,
      },
      {
        key: 'daily_time',
        label: language === 'ru' ? 'Время в день' : language === 'en' ? 'Daily time' : 'Kunlik vaqt',
        value:
          language === 'ru'
            ? `${dailyMinutes} мин / день`
            : language === 'en'
            ? `${dailyMinutes} min / day`
            : `${dailyMinutes} daqiqa / kun`,
        impact:
          language === 'ru'
            ? `Короткий урок и 5-минутная проверка под ваш бюджет ${dailyMinutes} мин.`
            : language === 'en'
            ? `Short lesson plus a 5-minute check sized for your ${dailyMinutes}-minute daily budget.`
            : `${dailyMinutes} daqiqalik byudjetga mos qisqa dars + 5 daqiqalik nazorat maşqi rejalaştirildi.`,
      },
    ];
  }

  public static buildDailyMicroTasks(input: AdaptiveContextInput): DailyMicroTask[] {
    const { skills, skillScores, roadmap, profile, language = 'uz' } = input;
    const dailyMinutes = profile?.dailyMinutes ?? 15;
    const activeNode = resolveActiveNode(roadmap);
    const { skill: weakestSkill, scoreObj: weakestScoreObj } = findWeakestSkill(skills, skillScores);
    const weakestSkillLabel = weakestSkill ? getLocalizedSkillName(weakestSkill, language) : '';
    const hasScores = Object.keys(skillScores).length > 0;
    const tasks: DailyMicroTask[] = [];

    if (!hasScores) {
      tasks.push({
        id: 'micro_diag',
        title:
          language === 'ru'
            ? '5-минутная адаптивная диагностика'
            : language === 'en'
            ? '5-minute adaptive diagnostic'
            : '5 daqiqalik adaptiv diagnostika',
        minutes: 5,
        type: 'diagnostic',
        reason:
          language === 'ru'
            ? 'Первый шаг, чтобы точно определить сильные темы и пробелы.'
            : language === 'en'
            ? 'Quick starting check to map your strengths and gaps.'
            : 'Bilim profili va zaif mavzularni aniq xaritalaş uçun boşlanğiç qadam.',
      });
    } else if (weakestSkill && weakestScoreObj && weakestScoreObj.score < ADAPTIVE_THRESHOLDS.TARGETED_PRACTICE_MIN) {
      tasks.push({
        id: 'micro_reinf',
        title:
          language === 'ru'
            ? `Закрыть пробел: ${weakestSkillLabel}`
            : language === 'en'
            ? `Close gap: ${weakestSkillLabel}`
            : `Böşliqni yopiş: ${weakestSkillLabel}`,
        minutes: 5,
        type: 'reinforcement',
        targetNodeId: `reinf_${activeNode?.id ?? weakestSkill.id}`,
        reason:
          language === 'ru'
            ? `Целевая практика для роста с ${weakestScoreObj.score}% до 60%+.`
            : language === 'en'
            ? `Focused practice to lift ${weakestScoreObj.score}% above 60%.`
            : `${weakestScoreObj.score}% natijani 60%+ darajaga kötariş uçun maqsadli maşq.`,
      });
    } else if (
      weakestSkill &&
      weakestScoreObj &&
      weakestScoreObj.score <= ADAPTIVE_THRESHOLDS.TARGETED_PRACTICE_MAX
    ) {
      tasks.push({
        id: 'micro_targeted',
        title:
          language === 'ru'
            ? `Целевая практика: ${weakestSkillLabel}`
            : language === 'en'
            ? `Targeted practice: ${weakestSkillLabel}`
            : `Maqsadli maşq: ${weakestSkillLabel}`,
        minutes: 5,
        type: 'reinforcement',
        targetNodeId: activeNode?.id,
        reason:
          language === 'ru'
            ? `Дополнительная практика, чтобы поднять ${weakestScoreObj.score}% до 70%+.`
            : language === 'en'
            ? `Extra practice to raise ${weakestScoreObj.score}% into solid 70%+ mastery.`
            : `${weakestScoreObj.score}% (50–69%) natijani 70%+ mustahkam darajaga olib çiqiş uçun qöşimça maşq.`,
      });
    }

    if (activeNode) {
      tasks.push({
        id: `micro_node_${activeNode.id}`,
        title: localizedNodeTitle(activeNode, language) ?? activeNode.title,
        minutes: Math.min(activeNode.estimatedMinutes, dailyMinutes >= 30 ? 15 : 10),
        type: activeNode.isReinforcement ? 'reinforcement' : 'lesson',
        targetNodeId: activeNode.id,
        reason: activeNode.isReinforcement
          ? language === 'ru'
            ? 'Этап закрепления по предыдущим ошибкам.'
            : language === 'en'
            ? 'Review stage to reinforce earlier mistakes.'
            : 'Oldingi xatolarni qayta mustahkamlaş bosqiçi.'
          : language === 'ru'
          ? 'Следующий основной шаг на вашем пути обучения.'
          : language === 'en'
          ? 'Next core step on your learning path.'
          : 'Ta’lim yölingizdagi navbatdagi asosiy bosqiç.',
      });
    }

    tasks.push({
      id: 'micro_review',
      title:
        language === 'ru'
          ? '1 быстрый вопрос-разбор с Yölçi AI'
          : language === 'en'
          ? '1 quick Q&A check with Yölçi AI'
          : 'Yölçi AI bilan 1 ta tezkor savol-javob tahlili',
      minutes: dailyMinutes >= 30 ? 10 : 5,
      type: 'lesson',
      reason:
        language === 'ru'
          ? 'Самопроверка: убедитесь, что можете самостоятельно объяснить правило.'
          : language === 'en'
          ? 'Self-check: verify you can explain the rule in your own words.'
          : 'Öz-özini tekşiriş: qoidani mustaqil tuşuntira oliş darajangizni sinab köring.',
    });

    return tasks.slice(0, 3);
  }

  public static measureEffectiveness(input: AdaptiveContextInput): AdaptiveEffectivenessMetrics {
    const { course, profile, skills, skillScores, roadmap, language = 'uz' } = input;
    const level = getCourseLevel(course, profile);
    const baseEstimate = BASELINE_BY_LEVEL[level];
    const scoreValues = Object.values(skillScores);
    const hasScores = scoreValues.length > 0;
    const currentScore = hasScores ? SkillScoringEngine.computeOverallScore(skillScores) : 0;

    const completedReinforcements = new Set(profile?.completedReinforcementIds ?? []);
    const completedLessons = course
      ? course.lessons.filter((id) => profile?.completedLessonIds.includes(id)).length
      : (profile?.completedLessonIds.length ?? 0);

    const reinforcementBonusCount = roadmap
      ? roadmap.nodes.filter((n) => n.isReinforcement && completedReinforcements.has(n.id)).length
      : completedReinforcements.size;

    const baselineScore = hasScores && currentScore > 0
      ? Math.max(
          Math.min(15, currentScore),
          Math.min(
            currentScore,
            reinforcementBonusCount > 0 ? currentScore - reinforcementBonusCount * 12 : baseEstimate,
          ),
        )
      : 0;

    const growthDelta = hasScores ? Math.max(0, currentScore - baselineScore) : 0;

    let detectedGapsCount = 0;
    let closedGapsCount = 0;

    const skillDeltas: AdaptiveSkillDelta[] = skills.map((skill) => {
      const skillName = getLocalizedSkillName(skill, language);
      const scoreObj = skillScores[skill.id];
      const hasReinforcementCompleted = Array.from(completedReinforcements).some((rid) =>
        roadmap?.nodes.some((n) => n.id === rid && n.skillId === skill.id)
      );

      if (!scoreObj) {
        return {
          skillId: skill.id,
          skillName,
          baseline: 0,
          current: 0,
          delta: 0,
          status: 'unassessed',
        };
      }

      const skillBaseline = hasReinforcementCompleted
        ? Math.max(15, scoreObj.score - 22)
        : Math.min(scoreObj.score, baseEstimate);
      const isGapNow = scoreObj.score < ADAPTIVE_THRESHOLDS.TARGETED_PRACTICE_MIN;
      const wasGapClosed = hasReinforcementCompleted && scoreObj.score >= ADAPTIVE_THRESHOLDS.TARGETED_PRACTICE_MIN;

      if (isGapNow || hasReinforcementCompleted) {
        detectedGapsCount += 1;
      }
      if (wasGapClosed) {
        closedGapsCount += 1;
      }

      const status: AdaptiveSkillDelta['status'] = scoreObj.score >= ADAPTIVE_THRESHOLDS.STANDARD_MIN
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
        skillName,
        baseline: skillBaseline,
        current: scoreObj.score,
        delta: Math.max(0, scoreObj.score - skillBaseline),
        status,
      };
    });

    const adaptiveUpdatesCount =
      completedLessons + completedReinforcements.size + (hasScores ? 1 : 0);
    const dailyMinutesBudget = profile?.dailyMinutes ?? 15;
    const paceEfficiencyPct = Math.min(
      100,
      hasScores || completedLessons > 0
        ? Math.round(45 + Math.min(55, (completedLessons * 14 + completedReinforcements.size * 18)))
        : 0
    );

    return {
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
