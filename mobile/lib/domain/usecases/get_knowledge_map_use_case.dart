import '../entities/learner_profile.dart';
import '../entities/skill.dart';
import '../entities/skill_score.dart';
import '../personalization/skill_scoring_engine.dart';
import '../repositories/i_course_repository.dart';
import '../repositories/i_learner_repository.dart';

class KnowledgeMapData {
  final String courseId;
  final List<Skill> skills;
  final Map<String, SkillScore> scores;
  final SkillScore? weakestSkill;
  final SkillScore? strongestSkill;
  final int averageScore;

  const KnowledgeMapData({
    required this.courseId,
    required this.skills,
    required this.scores,
    this.weakestSkill,
    this.strongestSkill,
    required this.averageScore,
  });
}

class GetKnowledgeMapUseCase {
  final ICourseRepository courseRepository;
  final ILearnerRepository learnerRepository;

  const GetKnowledgeMapUseCase(this.courseRepository, this.learnerRepository);

  KnowledgeMapData buildFromLoadedState({
    required String courseId,
    required List<Skill> skills,
    required LearnerProfile profile,
  }) {
    final lessonScores =
        profile.scoresByCourse[courseId] ?? const <String, SkillScore>{};
    final scores = courseId == 'course_eng_01'
        ? <String, SkillScore>{
            ...?profile.placementSkillScoresByCourse[courseId],
            ...lessonScores,
          }
        : lessonScores;

    SkillScore? weakestSkill;
    SkillScore? strongestSkill;
    for (final s in scores.values) {
      if (weakestSkill == null || s.score < weakestSkill.score) {
        weakestSkill = s;
      }
      if (strongestSkill == null || s.score > strongestSkill.score) {
        strongestSkill = s;
      }
    }

    return KnowledgeMapData(
      courseId: courseId,
      skills: skills,
      scores: scores,
      weakestSkill: weakestSkill,
      strongestSkill: strongestSkill,
      averageScore: SkillScoringEngine.computeOverallScore(scores),
    );
  }

  Future<KnowledgeMapData> execute(String courseId) async {
    final skills = await courseRepository.getSkillsByCourseId(courseId);
    final profile = await learnerRepository.getProfile();
    return buildFromLoadedState(
      courseId: courseId,
      skills: skills,
      profile: profile,
    );
  }
}
