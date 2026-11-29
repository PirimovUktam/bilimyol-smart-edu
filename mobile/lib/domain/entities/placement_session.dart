import 'question.dart';
import 'skill_score.dart';

class PlacementReview {
  final QuestionAnswerSubmission submission;
  final String question;
  final String? questionRu;
  final String selected;
  final String? selectedRu;
  final String correct;
  final String? correctRu;
  final String explanation;
  final String? explanationRu;

  const PlacementReview({
    required this.submission,
    required this.question,
    this.questionRu,
    required this.selected,
    this.selectedRu,
    required this.correct,
    this.correctRu,
    required this.explanation,
    this.explanationRu,
  });

  String localizedQuestion(String uiLocale) {
    if (uiLocale == 'ru') {
      final ru = questionRu?.trim();
      if (ru != null && ru.isNotEmpty) return ru;
    }
    return question;
  }

  String localizedSelected(String uiLocale) {
    if (uiLocale == 'ru') {
      final ru = selectedRu?.trim();
      if (ru != null && ru.isNotEmpty) return ru;
    }
    return selected;
  }

  String localizedCorrect(String uiLocale) {
    if (uiLocale == 'ru') {
      final ru = correctRu?.trim();
      if (ru != null && ru.isNotEmpty) return ru;
    }
    return correct;
  }

  String localizedExplanation(String uiLocale) {
    if (uiLocale == 'ru') {
      final ru = explanationRu?.trim();
      if (ru != null && ru.isNotEmpty) return ru;
    }
    return explanation;
  }
}

class CompletedPlacement {
  final String attemptId;
  final String weakestSkillId;
  final DateTime completedAt;
  final List<PlacementReview> review;
  final int? overallScore;
  final String? placementCefr;
  final String? assessedCefr;
  final String? unlockedCefrFloor;
  final Map<String, SkillScore>? skillScores;

  const CompletedPlacement({
    required this.attemptId,
    required this.weakestSkillId,
    required this.completedAt,
    required this.review,
    this.overallScore,
    this.placementCefr,
    this.assessedCefr,
    this.unlockedCefrFloor,
    this.skillScores,
  });
}

class PlacementSession {
  final String id;
  final int questionNumber;
  final int totalQuestions;
  final Question? question;
  final CompletedPlacement? result;
  final bool wasReset;
  final bool canRetake;

  const PlacementSession({
    required this.id,
    required this.questionNumber,
    required this.totalQuestions,
    this.question,
    this.result,
    this.wasReset = false,
    this.canRetake = false,
  });
}
