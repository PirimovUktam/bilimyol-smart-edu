import { ILessonRepository } from '../repositories/ILessonRepository';
import { ILearnerRepository } from '../repositories/ILearnerRepository';
import { isAdminLessonUnlockRole } from '../entities/LearnerProfile';
import { LearningPath } from '../entities/LearningPathNode';
import { RouteEngine } from '../personalization/RouteEngine';

export class GetRoadmapUseCase {
  constructor(
    private lessonRepo: ILessonRepository,
    private learnerRepo: ILearnerRepository
  ) {}

  async execute(courseId: string): Promise<LearningPath> {
    const baseNodes = await this.lessonRepo.getBaseRoadmapNodes(courseId);
    if (baseNodes.some((node) => node.mastery)) {
      let unlockAllNodes = false;
      try {
        const profile = await this.learnerRepo.getProfile();
        unlockAllNodes = isAdminLessonUnlockRole(profile.role, profile.accountStatus);
      } catch {
        // Mastery nodes already carry server-evaluated unlock state.
      }
      return RouteEngine.adaptRoadmap(courseId, baseNodes, {}, [], [], { unlockAllNodes });
    }
    const profile = await this.learnerRepo.getProfile();
    const scores = profile.scoresByCourse[courseId] || {};
    const unlockAllNodes = isAdminLessonUnlockRole(profile.role, profile.accountStatus);

    return RouteEngine.adaptRoadmap(
      courseId,
      baseNodes,
      scores,
      profile.completedNodeIds || [],
      profile.completedReinforcementIds || [],
      {
        placementCefr: profile.placementCefrByCourse?.[courseId],
        unlockAllNodes,
      }
    );
  }
}
