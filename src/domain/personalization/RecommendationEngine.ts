import { Recommendation } from '../entities/Recommendation';
import { SkillScore } from '../entities/SkillScore';
import { LearningPath, getLocalizedNodeDescription, getLocalizedNodeTitle } from '../entities/LearningPathNode';
import { Skill, getLocalizedSkillName } from '../entities/Skill';
import { LearnerProfile } from '../entities/LearnerProfile';
import { ADAPTIVE_THRESHOLDS } from '@/core/constants/adaptiveThresholds';
import { AdaptiveCycleEngine } from './AdaptiveCycleEngine';
import { SkillScoringEngine } from './SkillScoringEngine';

export class RecommendationEngine {
  /**
   * Generates tailored next-step recommendation with Explainable AI factors and cycle impact
   */
  public static generateRecommendation(
    courseId: string,
    skills: Skill[],
    skillScores: Record<string, SkillScore>,
    roadmap: LearningPath,
    profile?: LearnerProfile | null,
    language: 'uz' | 'ru' = 'uz'
  ): Recommendation {
    const isRu = language === 'ru';
    const effectiveSkills: Skill[] = [...skills];
    const effectiveScores: Record<string, SkillScore> = {
      ...(courseId !== 'course_eng_01' ? (profile?.placementSkillScoresByCourse?.[courseId] ?? {}) : {}),
      ...skillScores,
    };

    const mathObjectives = roadmap.nodes.filter((n) => n.mastery && !n.isOptional);
    if (mathObjectives.length > 0) {
      if (profile?.placementSkillScoresByCourse?.[courseId]) {
        for (const [sid, sc] of Object.entries(profile.placementSkillScoresByCourse[courseId])) {
          if (!effectiveScores[sid]) {
            effectiveScores[sid] = sc;
          }
        }
      }
      for (const node of mathObjectives) {
        if (!effectiveSkills.some((s) => s.id === node.skillId)) {
          effectiveSkills.push({
            id: node.skillId,
            courseId: node.courseId,
            name: getLocalizedNodeTitle(node, language),
            nameRu: node.titleRu,
            code: node.skillId.toUpperCase(),
            description: getLocalizedNodeDescription(node, language),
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
          effectiveScores[node.skillId] = {
            skillId: node.skillId,
            courseId: node.courseId,
            score: pilotScore,
            lastUpdated: roadmap.updatedAt,
            masteryLevel: SkillScoringEngine.getMasteryLevel(pilotScore),
          };
        }
      }
    }

    // 1. Find weakest skill
    let weakestSkill: SkillScore | null = null;
    const scoreList = Object.values(effectiveScores);
    for (const sc of scoreList) {
      if (!weakestSkill || sc.score < weakestSkill.score) {
        weakestSkill = sc;
      }
    }

    const weakestSkillId = weakestSkill ? (weakestSkill as SkillScore).skillId : '';
    const targetSkill = effectiveSkills.find((s) => s.id === weakestSkillId);
    const targetSkillName = targetSkill
      ? getLocalizedSkillName(targetSkill, language)
      : (isRu ? 'Базовая тема' : 'Asosiy mavzu');

    // 2. Find next active node in roadmap (respecting RouteEngine.activeNodeId first)
    const activeNode =
      roadmap.nodes.find(
        (n) => n.id === roadmap.activeNodeId && n.status !== 'locked' && n.status !== 'completed'
      ) ||
      roadmap.nodes.find(
        (n) => n.status === 'reinforcement' || n.status === 'available' || n.status === 'in_progress'
      ) ||
      roadmap.nodes[0];

    const activeNodeTitle = activeNode ? getLocalizedNodeTitle(activeNode, language) : targetSkillName;

    const isReinforcement = activeNode
      ? activeNode.isReinforcement ||
        activeNode.status === 'reinforcement' ||
        activeNode.mastery?.state === 'needs_review'
      : false;
    const weakestScoreValue = weakestSkill ? (weakestSkill as SkillScore).score : 100;
    const isTargetedPractice =
      !isReinforcement &&
      weakestScoreValue >= ADAPTIVE_THRESHOLDS.TARGETED_PRACTICE_MIN &&
      weakestScoreValue <= ADAPTIVE_THRESHOLDS.TARGETED_PRACTICE_MAX;

    const cycle = AdaptiveCycleEngine.evaluateCycle({
      skills: effectiveSkills,
      skillScores: effectiveScores,
      roadmap,
      profile,
      locale: language,
    });
    const explainableFactors = AdaptiveCycleEngine.buildExplainableFactors({
      skills: effectiveSkills,
      skillScores: effectiveScores,
      roadmap,
      profile,
      locale: language,
    });
    const dailyMicroTasks = AdaptiveCycleEngine.buildDailyMicroTasks({
      skills: effectiveSkills,
      skillScores: effectiveScores,
      roadmap,
      profile,
      locale: language,
    });

    return {
      id: `rec_${courseId}_${Date.now()}`,
      courseId,
      title: isReinforcement
        ? isRu
          ? `Закрепление: ${targetSkillName}`
          : `Mustahkamlash: ${targetSkillName}`
        : isTargetedPractice
        ? isRu
          ? `Целевая практика: ${targetSkillName}`
          : `Maqsadli mashq: ${targetSkillName}`
        : isRu
        ? `План на сегодня: ${activeNodeTitle}`
        : `Bugungi Reja: ${activeNodeTitle}`,
      subtitle: isReinforcement
        ? isRu
          ? 'Специальное 5-минутное упражнение для закрытия пробела'
          : 'Aniqlangan bo‘shliqni to‘ldirish uchun maxsus 5 daqiqalik mashq'
        : isTargetedPractice
        ? isRu
          ? 'Практика для подъёма результата с 50–69% до 70%+'
          : '50–69% oraliqdagi natijani 70%+ darajaga ko‘tarish mashqi'
        : isRu
        ? 'Переход к следующему этапу и повышение уровня освоения'
        : 'Keyingi bosqichga o‘tish va o‘zlashtirish darajasini oshirish',
      targetSkillId: targetSkill ? targetSkill.id : '',
      targetSkillName,
      targetNodeId: activeNode ? activeNode.id : '',
      reason: weakestScoreValue < ADAPTIVE_THRESHOLDS.TARGETED_PRACTICE_MIN
        ? isRu
          ? `Текущий уровень навыка — ${weakestScoreValue}%. Выполните рекомендуемую практику, чтобы поднять его до 60%+.`
          : `Ushbu ko‘nikma hozirda ${weakestScoreValue}% darajasida. Tavsiya etilgan mashq orqali uni 60%+ darajaga ko‘taring.`
        : isTargetedPractice
        ? isRu
          ? `Текущий уровень навыка — ${weakestScoreValue}% (50–69%). Выполните целевую практику для уверенного уровня 70%+.`
          : `Ushbu ko‘nikma hozirda ${weakestScoreValue}% (50–69%) darajasida. 70%+ mustahkam bosqichga chiqish uchun maqsadli mashqni bajaring.`
        : isRu
        ? 'Продолжайте урок по плану, чтобы сохранить темп освоения.'
        : 'O‘zlashtirish sur’atini saqlab qolish uchun rejadagi darsni davom ettiring.',
      suggestedMinutes: isReinforcement ? 5 : activeNode ? activeNode.estimatedMinutes : 15,
      priority: weakestScoreValue < ADAPTIVE_THRESHOLDS.TARGETED_PRACTICE_MIN ? 'high' : 'medium',
      explainableFactors,
      cycleImpact: cycle.loopUpdateSummary,
      dailyMicroTasks,
    };
  }
}
