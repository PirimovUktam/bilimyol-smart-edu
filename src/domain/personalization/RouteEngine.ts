import { LearningPathNode, LearningPath } from '../entities/LearningPathNode';
import { SkillScore } from '../entities/SkillScore';
import { ADAPTIVE_THRESHOLDS, getRouteStrategy } from '@/core/constants/adaptiveThresholds';
import {
  getEnglishPlacementEntryNodeId,
  getEnglishPlacementUnlockedNodeIds,
} from './EnglishCefrPlacement';
import {
  getTurkishPlacementEntryNodeId,
  getTurkishPlacementUnlockedNodeIds,
} from './TurkishCefrPlacement';

export interface AdaptRoadmapOptions {
  placementCefr?: string;
  unlockAllNodes?: boolean;
}

export class RouteEngine {
  /**
   * Generates or adapts an adaptive learning path based on skill scores and completed nodes.
   */
  public static adaptRoadmap(
    courseId: string,
    baseNodes: LearningPathNode[],
    skillScores: Record<string, SkillScore>,
    completedNodeIds: string[],
    completedReinforcementIds: string[],
    options?: AdaptRoadmapOptions
  ): LearningPath {
    const unlockAll = options?.unlockAllNodes === true;

    if (baseNodes.some((node) => node.mastery)) {
      const normalizedNodes = unlockAll
        ? baseNodes.map((node) =>
            node.status === 'locked' ? { ...node, status: 'available' as const } : node
          )
        : baseNodes;
      const next = normalizedNodes.find((node) => !node.isOptional && node.status !== 'locked' && node.status !== 'completed');
      return {
        id: `roadmap_${courseId}`, courseId, title: 'Moslaşuvçan Yöl Xaritasi',
        nodes: normalizedNodes, activeNodeId: next?.id ?? '', updatedAt: Date.now(),
      };
    }

    const placementUnlockedIds = new Set<string>();
    let recommendedEntryId: string | undefined;
    if (courseId === 'course_eng_01' && options?.placementCefr) {
      for (const unlockedId of getEnglishPlacementUnlockedNodeIds(options.placementCefr)) {
        placementUnlockedIds.add(unlockedId);
      }
      recommendedEntryId = getEnglishPlacementEntryNodeId(
        options.placementCefr as Parameters<typeof getEnglishPlacementEntryNodeId>[0],
      );
    } else if (courseId === 'course_turkish_01' && options?.placementCefr) {
      for (const unlockedId of getTurkishPlacementUnlockedNodeIds(options.placementCefr)) {
        placementUnlockedIds.add(unlockedId);
      }
      recommendedEntryId = getTurkishPlacementEntryNodeId(
        options.placementCefr as Parameters<typeof getTurkishPlacementEntryNodeId>[0],
      );
    }

    const adaptedNodes: LearningPathNode[] = [];

    for (const baseNode of baseNodes) {
      const skillScoreObj = skillScores[baseNode.skillId];
      const score = skillScoreObj?.score;
      const needsPractice = score != null && score < ADAPTIVE_THRESHOLDS.TARGETED_PRACTICE_MIN;
      const isCompleted = completedNodeIds.includes(baseNode.id);
      const isPlacementUnlocked = placementUnlockedIds.has(baseNode.id);

      // Check prerequisites
      const prerequisitesMet =
        unlockAll ||
        baseNode.prerequisites.every((prereqId) => completedNodeIds.includes(prereqId)) ||
        isPlacementUnlocked;

      let status: LearningPathNode['status'] = 'locked';

      if (isCompleted) {
        status = 'completed';
      } else if (!prerequisitesMet) {
        status = 'locked';
      } else {
        // Prerequisites are met
        if (needsPractice) {
          // Score < 50 => requires reinforcement
          status = 'reinforcement';
        } else {
          status = 'available';
        }
      }

      const routeStrategy = score != null ? getRouteStrategy(score) : undefined;
      const isPlacementRecommended = Boolean(
        recommendedEntryId && baseNode.id === recommendedEntryId && !isCompleted
      );

      const updatedNode: LearningPathNode = {
        ...baseNode,
        score,
        routeStrategy,
        isPlacementRecommended,
        isPlacementUnlocked,
        status,
      };

      adaptedNodes.push(updatedNode);

      // If the node is in reinforcement or has low score, we attach reinforcement flow
      const reinforcementId = `reinf_${baseNode.id}`;
      const isReinforcementCompleted = completedReinforcementIds.includes(reinforcementId);
      if ((needsPractice && !isCompleted) || isReinforcementCompleted) {

        const reinforcementNode: LearningPathNode = {
          id: reinforcementId,
          courseId,
          skillId: baseNode.skillId,
          skillDomain: baseNode.skillDomain,
          cefrLevel: baseNode.cefrLevel,
          moduleId: baseNode.moduleId,
          moduleTitle: baseNode.moduleTitle,
          moduleTitleRu: baseNode.moduleTitleRu,
          unitId: baseNode.unitId,
          title: `Mustahkamlaş: ${baseNode.title}`,
          titleRu: baseNode.titleRu ? `Закрепление: ${baseNode.titleRu}` : undefined,
          description: `Yölçi AI tavsiyasi: ${baseNode.title} böyiça tuşunçalarni mustahkamlaş maşqi`,
          descriptionRu: baseNode.titleRu
            ? `Рекомендация Yölçi AI: закрепление темы «${baseNode.titleRu}»`
            : undefined,
          prerequisites: [baseNode.id], // Follows after interactive lesson attempt
          requiredScore: ADAPTIVE_THRESHOLDS.TARGETED_PRACTICE_MIN,
          status: isReinforcementCompleted ? 'completed' : prerequisitesMet ? 'available' : 'locked',
          routeStrategy: 'reinforcement',
          isReinforcement: true,
          estimatedMinutes: 5,
          order: baseNode.order + 0.5,
          score: score,
        };

        adaptedNodes.push(reinforcementNode);
      }
    }

    // Sort nodes in display order
    adaptedNodes.sort((a, b) => a.order - b.order);

    // Determine current active node (reinforcement -> placement entry -> targeted_practice -> available/in_progress)
    const activeNode =
      adaptedNodes.find((n) => n.status === 'reinforcement') ||
      adaptedNodes.find((n) => n.isPlacementRecommended && n.status !== 'completed' && n.status !== 'locked') ||
      adaptedNodes.find((n) => n.status === 'available' && n.routeStrategy === 'targeted_practice') ||
      adaptedNodes.find((n) => n.status === 'available' || n.status === 'in_progress') ||
      adaptedNodes[0];

    return {
      id: `roadmap_${courseId}`,
      courseId,
      title: `Moslaşuvçan Yöl Xaritasi`,
      nodes: adaptedNodes,
      activeNodeId: activeNode ? activeNode.id : '',
      updatedAt: Date.now(),
    };
  }

  /**
   * Evaluates if a specific node can be started by the learner.
   */
  public static canStartNode(
    node: LearningPathNode,
    completedNodeIds: string[],
    unlockAllNodes = false
  ): boolean {
    if (unlockAllNodes) return true;
    if (node.status === 'locked') return false;
    if (node.mastery || node.isPlacementUnlocked || node.isPlacementRecommended) return true;
    return node.prerequisites.every((id) => completedNodeIds.includes(id));
  }
}
