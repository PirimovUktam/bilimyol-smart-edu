import '../entities/placement_session.dart';
import '../entities/question.dart';
import '../entities/skill_score.dart';
import '../personalization/skill_scoring_engine.dart';
import 'placement_rpc_mapping.dart';

class PlacementScoredResult {
  final List<QuestionAnswerSubmission> submissions;
  final Map<String, SkillScore> computedScores;
  final int overallScore;
  final String? cefrLevel;

  const PlacementScoredResult({
    required this.submissions,
    required this.computedScores,
    required this.overallScore,
    this.cefrLevel,
  });
}

class PlacementResultScoring {
  static PlacementScoredResult fromReview({
    required String courseId,
    required List<PlacementReview> reviews,
    List<Question> localBank = const [],
    Map<String, SkillScore> historicalScores = const {},
    List<String> completedNodeIds = const [],
  }) {
    // Current placement results come from this attempt alone.
    if (historicalScores.isNotEmpty) {
      // Profile mastery is retained by the learner repository and is not
      // substituted into the placement result.
    }
    final localById = {for (final question in localBank) question.id: question};
    final submissions = reviews.map((review) => review.submission).toList(growable: false);
    final questions = <Question>[];
    final cefrQuestions = <Question>[];

    for (final review in reviews) {
      final local = localById[review.submission.questionId];
      final skillId = PlacementRpcMapping.readSkillId(review.skillId) ??
          PlacementRpcMapping.readSkillId(local?.skillId);
      final cefrLevel = PlacementRpcMapping.readCefr(review.cefrLevel) ??
          PlacementRpcMapping.readCefr(local?.cefrLevel);
      final difficulty = review.difficulty ?? local?.difficulty;
      if (skillId != null) {
        questions.add(
          Question(
            id: review.submission.questionId,
            courseId: courseId,
            skillId: skillId,
            cefrLevel: cefrLevel,
            difficulty: difficulty,
            text: '',
            options: const [],
            explanation: '',
          ),
        );
      }
      if (cefrLevel != null) {
        cefrQuestions.add(
          Question(
            id: review.submission.questionId,
            courseId: courseId,
            skillId: skillId ?? '',
            cefrLevel: cefrLevel,
            difficulty: difficulty,
            text: '',
            options: const [],
            explanation: '',
          ),
        );
      }
    }

    final computedScores = SkillScoringEngine.computePlacementScores(
      courseId,
      questions,
      submissions,
    );
    final overallScore = SkillScoringEngine.computeOverallAccuracy(
      submissions.where((item) => item.isCorrect).length,
      submissions.length,
    );
    String? cefrLevel;
    if (cefrQuestions.isNotEmpty && courseId == 'course_eng_01') {
      cefrLevel = SkillScoringEngine.computeEnglishPlacementCefr(
        cefrQuestions,
        submissions,
        completedNodeIds: completedNodeIds,
      );
    } else if (cefrQuestions.isNotEmpty && courseId == 'course_turkish_01') {
      cefrLevel = SkillScoringEngine.computeTurkishPlacementCefr(
        cefrQuestions,
        submissions,
        completedNodeIds: completedNodeIds,
      );
    }

    return PlacementScoredResult(
      submissions: submissions,
      computedScores: computedScores,
      overallScore: overallScore,
      cefrLevel: cefrLevel,
    );
  }
}
