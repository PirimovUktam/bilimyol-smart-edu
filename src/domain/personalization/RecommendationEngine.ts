import { Recommendation } from '../entities/Recommendation';
import { SkillScore } from '../entities/SkillScore';
import { LearningPath } from '../entities/LearningPathNode';
import { Skill } from '../entities/Skill';
import { LearnerProfile } from '../entities/LearnerProfile';
import { ADAPTIVE_THRESHOLDS } from '@/core/constants/adaptiveThresholds';
import { getLocalizedSkillName } from '@/core/locales/courseLocalization';
import { AdaptiveCycleEngine, type AdaptiveLanguage } from './AdaptiveCycleEngine';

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
    language: AdaptiveLanguage = 'uz'
  ): Recommendation {
    // 1. Find weakest skill
    let weakestSkill: SkillScore | null = null;
    const scoreList = Object.values(skillScores);
    for (const sc of scoreList) {
      if (!weakestSkill || sc.score < weakestSkill.score) {
        weakestSkill = sc;
      }
    }

    const weakestSkillId = weakestSkill ? (weakestSkill as SkillScore).skillId : '';
    const targetSkill = skills.find((s) => s.id === weakestSkillId);
    const defaultTopic =
      language === 'ru' ? 'Основная тема' : language === 'en' ? 'Core topic' : 'Asosiy mavzu';
    const targetSkillName = targetSkill ? getLocalizedSkillName(targetSkill, language) : defaultTopic;

    // 2. Find next active node in roadmap
    const activeNode = roadmap.nodes.find(
      (n) => n.status === 'reinforcement' || n.status === 'available' || n.status === 'in_progress'
    ) || roadmap.nodes[0];
    const activeNodeTitle = activeNode
      ? ((language === 'ru' && activeNode.titleRu) ? activeNode.titleRu : activeNode.title)
      : targetSkillName;

    const isReinforcement = activeNode ? activeNode.isReinforcement || activeNode.status === 'reinforcement' : false;
    const weakestScoreValue = weakestSkill ? (weakestSkill as SkillScore).score : 100;
    const isTargetedPractice =
      !isReinforcement &&
      weakestScoreValue >= ADAPTIVE_THRESHOLDS.TARGETED_PRACTICE_MIN &&
      weakestScoreValue <= ADAPTIVE_THRESHOLDS.TARGETED_PRACTICE_MAX;

    const cycle = AdaptiveCycleEngine.evaluateCycle({ skills, skillScores, roadmap, profile, language });
    const explainableFactors = AdaptiveCycleEngine.buildExplainableFactors({
      skills,
      skillScores,
      roadmap,
      profile,
      language,
    });
    const dailyMicroTasks = AdaptiveCycleEngine.buildDailyMicroTasks({
      skills,
      skillScores,
      roadmap,
      profile,
      language,
    });

    const title = isReinforcement
      ? language === 'ru'
        ? `Закрепление: ${targetSkillName}`
        : language === 'en'
        ? `Reinforcement: ${targetSkillName}`
        : `Mustahkamlaş: ${targetSkillName}`
      : isTargetedPractice
      ? language === 'ru'
        ? `Целевая практика: ${targetSkillName}`
        : language === 'en'
        ? `Targeted practice: ${targetSkillName}`
        : `Maqsadli maşq: ${targetSkillName}`
      : language === 'ru'
      ? `План на сегодня: ${activeNodeTitle}`
      : language === 'en'
      ? `Today’s plan: ${activeNodeTitle}`
      : `Bugungi Reja: ${activeNodeTitle}`;

    const subtitle = isReinforcement
      ? language === 'ru'
        ? 'Специальная 5-минутная практика для закрытия выявленного пробела'
        : language === 'en'
        ? 'Focused 5-minute exercise to close the detected gap'
        : 'Aniqlangan böşliqni töldiriş uçun maxsus 5 daqiqalik maşq'
      : isTargetedPractice
      ? language === 'ru'
        ? 'Практика для подъёма результата из диапазона 50–69% выше 70%'
        : language === 'en'
        ? 'Targeted exercise to lift a 50–69% score above 70%'
        : '50–69% oraliqdagi natijani 70%+ darajaga kötariş maşqi'
      : language === 'ru'
      ? 'Переход к следующему шагу и укрепление уровня освоения'
      : language === 'en'
      ? 'Advance to the next step and strengthen your mastery'
      : 'Keyingi bosqiçga ötiş va özlaştiriş darajasini oşiriş';

    const reason =
      weakestScoreValue < ADAPTIVE_THRESHOLDS.TARGETED_PRACTICE_MIN
        ? language === 'ru'
          ? `Этот навык сейчас на уровне ${weakestScoreValue}%. Рекомендуемое упражнение поможет поднять его выше 60%.`
          : language === 'en'
          ? `This skill is currently at ${weakestScoreValue}%. Complete the recommended practice to raise it above 60%.`
          : `Uşbu könikma hozirda ${weakestScoreValue}% darajasida. Tavsiya etilgan maşq orqali uni 60%+ darajaga kötaring.`
        : isTargetedPractice
        ? language === 'ru'
          ? `Этот навык сейчас на уровне ${weakestScoreValue}% (50–69%). Выполните целевую практику, чтобы выйти на уверенные 70%+.`
          : language === 'en'
          ? `This skill is currently at ${weakestScoreValue}% (50–69%). Complete targeted practice to reach 70%+ mastery.`
          : `Uşbu könikma hozirda ${weakestScoreValue}% (50–69%) darajasida. 70%+ mustahkam bosqiçga çiqiş uçun maqsadli maşqni bajaring.`
        : language === 'ru'
        ? 'Продолжайте урок по плану, чтобы сохранить стабильный темп освоения.'
        : language === 'en'
        ? 'Continue your scheduled lesson to keep steady learning momentum.'
        : 'Özlaştiriş sur’atini saqlab qoliş uçun rejadagi darsni davom ettiring.';

    return {
      id: `rec_${courseId}_${Date.now()}`,
      courseId,
      title,
      subtitle,
      targetSkillId: targetSkill ? targetSkill.id : '',
      targetSkillName,
      targetNodeId: activeNode ? activeNode.id : '',
      reason,
      suggestedMinutes: isReinforcement ? 5 : activeNode ? activeNode.estimatedMinutes : 15,
      priority: weakestScoreValue < ADAPTIVE_THRESHOLDS.TARGETED_PRACTICE_MIN ? 'high' : 'medium',
      explainableFactors,
      cycleImpact: cycle.loopUpdateSummary,
      dailyMicroTasks,
    };
  }
}
