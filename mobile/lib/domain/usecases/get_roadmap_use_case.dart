import '../repositories/i_lesson_repository.dart';
import '../repositories/i_learner_repository.dart';
import '../entities/learning_path_node.dart';
import '../personalization/route_engine.dart';

class GetRoadmapUseCase {
  final ILessonRepository lessonRepository;
  final ILearnerRepository learnerRepository;

  const GetRoadmapUseCase(this.lessonRepository, this.learnerRepository);

  Future<LearningPath> execute(String courseId) async {
    final baseNodes = await lessonRepository.getBaseRoadmapNodes(courseId);
    if (baseNodes.any((node) => node.serverMastery)) {
      var unlockAllNodes = false;
      try {
        final profile = await learnerRepository.getProfile();
        unlockAllNodes = profile.hasFullLessonUnlock;
      } catch (_) {
        // Server mastery nodes already include server-evaluated lock state.
      }
      return RouteEngine.adaptRoadmap(
        courseId: courseId,
        baseNodes: baseNodes,
        skillScores: const {},
        completedNodeIds: const [],
        completedReinforcementIds: const [],
        unlockAllNodes: unlockAllNodes,
      );
    }
    final profile = await learnerRepository.getProfile();
    final scores = profile.scoresByCourse[courseId] ?? {};

    return RouteEngine.adaptRoadmap(
      courseId: courseId,
      baseNodes: baseNodes,
      skillScores: scores,
      completedNodeIds: profile.completedNodeIds,
      completedReinforcementIds: profile.completedReinforcementIds,
      placementCefrTier: profile.placementCefrByCourse[courseId],
      unlockAllNodes: profile.hasFullLessonUnlock,
    );
  }
}
