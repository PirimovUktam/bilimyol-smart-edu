import '../entities/skill_score.dart';
import '../entities/question.dart';

enum ConfidenceLevel { low, medium, high }

class SkillScoringEngine {
  /// Clamps score strictly within [0, 100]
  static int clampScore(num value) {
    if (value.isNaN) return 0;
    return value.clamp(0, 100).round();
  }

  /// Central level classification:
  /// 0–39: needsRemediation (Boşlanğiç)
  /// 40–59: developing (Rivojlanmoqda)
  /// 60–79: proficient (Örta)
  /// 80–100: mastered (Yuqori)
  static MasteryLevel getMasteryLevel(int score) {
    final clamped = clampScore(score);
    if (clamped < 40) return MasteryLevel.needsRemediation;
    if (clamped < 60) return MasteryLevel.developing;
    if (clamped < 80) return MasteryLevel.proficient;
    return MasteryLevel.mastered;
  }

  /// Uzbek level label
  static String getMasteryLabelUz(int score) {
    final level = getMasteryLevel(score);
    switch (level) {
      case MasteryLevel.needsRemediation:
        return 'Boşlanğiç';
      case MasteryLevel.developing:
        return 'Rivojlanmoqda';
      case MasteryLevel.proficient:
        return 'Örta';
      case MasteryLevel.mastered:
        return 'Yuqori';
    }
  }

  /// Determines confidence level based on number of attempts
  static ConfidenceLevel computeConfidence(int attemptCount) {
    if (attemptCount < 3) return ConfidenceLevel.low;
    if (attemptCount <= 5) return ConfidenceLevel.medium;
    return ConfidenceLevel.high;
  }

  static const int starterOnlyMaxScore = 55;

  /// Real statistical score calculation: (correct / total) * 100
  static int computeSkillScore(int correctCount, int totalCount) {
    if (totalCount <= 0) return 0;
    final ratio = (correctCount / totalCount) * 100;
    return clampScore(ratio);
  }

  /// Placement accuracy across every submitted answer.
  /// Matches save_placement_attempt: ROUND(correct / total * 100).
  static int computeOverallAccuracy(int correctCount, int totalCount) {
    if (totalCount <= 0) return 0;
    return clampScore((correctCount / totalCount) * 100);
  }

  /// Calibrates skill mastery from lesson attempts while respecting starter
  /// difficulty bounds and preserving prior diagnostic/demo evidence.
  static int computeCalibratedSkillScore({
    required double weightedCorrect,
    required double weightedTotal,
    int? priorScore,
    int priorWeight = 4,
    bool starterOnly = false,
    bool hasNonStarterAttempt = false,
  }) {
    if (priorScore != null) {
      if (!hasNonStarterAttempt &&
          priorScore >= starterOnlyMaxScore &&
          weightedTotal > 0 &&
          weightedCorrect == weightedTotal) {
        return priorScore;
      }
      final priorCorrect = (priorScore / 100.0) * priorWeight;
      final blended =
          ((priorCorrect + weightedCorrect) / (priorWeight + weightedTotal)) *
          100;
      final clamped = clampScore(blended);
      if (!hasNonStarterAttempt) {
        final starterCeiling = priorScore > starterOnlyMaxScore
            ? priorScore
            : starterOnlyMaxScore;
        return clamped > starterCeiling ? starterCeiling : clamped;
      }
      return clamped;
    }
    if (weightedTotal <= 0) return 0;
    if (starterOnly) {
      if (weightedCorrect <= 0) return 0;
      final raw = ((weightedCorrect + 0.25) / (weightedTotal + 0.75)) * 85;
      return clampScore(raw).clamp(0, starterOnlyMaxScore);
    }
    final smoothed = ((weightedCorrect + 0.5) / (weightedTotal + 1)) * 100;
    return clampScore(smoothed);
  }

  /// Computes overall knowledge score as exact arithmetic mean of skill scores
  static int computeOverallScore(Map<String, SkillScore> skillScores) {
    final scores = skillScores.values.toList();
    if (scores.isEmpty) return 0;
    final sum = scores.fold<int>(0, (acc, s) => acc + s.score);
    return clampScore(sum / scores.length);
  }

  /// Real statistical placement test scoring from actual student submissions.
  /// Denominator is strictly the count of answered questions per skill.
  static Map<String, SkillScore> computePlacementScores(
    String courseId,
    List<Question> questions,
    List<QuestionAnswerSubmission> submissions,
  ) {
    final Map<String, SkillScore> skillScoreMap = {};
    final Map<String, _SkillStats> skillStats = {};
    final Map<String, Question> questionsById = {
      for (final q in questions) q.id: q,
    };
    final Set<String> seenQuestionIds = {};

    for (final sub in submissions) {
      if (!seenQuestionIds.add(sub.questionId)) continue;
      final q = questionsById[sub.questionId];
      if (q == null || q.skillId.trim().isEmpty) continue;
      final stats = skillStats.putIfAbsent(q.skillId, () => _SkillStats());
      stats.total += 1;
      if (sub.isCorrect) {
        stats.correct += 1;
      }
    }

    skillStats.forEach((skillId, stats) {
      final finalScore = computeSkillScore(stats.correct, stats.total);

      skillScoreMap[skillId] = SkillScore(
        skillId: skillId,
        courseId: courseId,
        score: finalScore,
        lastUpdated: DateTime.now().millisecondsSinceEpoch,
        masteryLevel: getMasteryLevel(finalScore),
      );
    });

    // Find and tag weakest skill dynamically
    int lowestScore = 101;
    String weakestId = '';
    for (final s in skillScoreMap.values) {
      if (s.score < lowestScore) {
        lowestScore = s.score;
        weakestId = s.skillId;
      }
    }

    if (weakestId.isNotEmpty && skillScoreMap.containsKey(weakestId)) {
      skillScoreMap[weakestId] = skillScoreMap[weakestId]!.copyWith(
        isWeakestFocus: true,
      );
    }

    return skillScoreMap;
  }

  static int englishQuestionCefrRank(Question q) {
    final normalizedCefr = (q.cefrLevel ?? '').trim().toUpperCase();
    return switch (normalizedCefr) {
      'C2' => 6,
      'C1' => 5,
      'B2' => 4,
      'B1' => 3,
      'A2' => 2,
      'A1' || 'PRE-A1' => 1,
      _ => switch (q.difficulty) {
        QuestionDifficulty.hard => 3,
        QuestionDifficulty.medium => 2,
        null => 1,
        QuestionDifficulty.easy => 1,
      },
    };
  }

  /// Expert-estimated (not empirically calibrated via IRT/Rasch) English CEFR
  /// placement tier (`Pre-A1`..`C2`). Never manufactures completed lessons/nodes,
  /// though previously earned exit nodes act as a floor.
  /// Matches Web `EnglishCefrPlacement.computeEnglishPlacementCefr` parity.
  static String computeEnglishPlacementCefr(
    List<Question> questions,
    List<QuestionAnswerSubmission> submissions, {
    List<String> completedNodeIds = const [],
  }) {
    const rankToLevel = ['Pre-A1', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
    final questionsById = {for (final q in questions) q.id: q};
    final deduped = <String, QuestionAnswerSubmission>{};
    for (final sub in submissions) {
      if (questionsById.containsKey(sub.questionId)) {
        deduped[sub.questionId] = sub;
      }
    }

    final skillMaxRank = <String, int>{};
    for (final sub in deduped.values) {
      final q = questionsById[sub.questionId]!;
      final prev = skillMaxRank[q.skillId] ?? 0;
      final rank = sub.isCorrect ? englishQuestionCefrRank(q) : 0;
      skillMaxRank[q.skillId] = rank > prev ? rank : prev;
    }

    var placedRank = 0;
    if (skillMaxRank.isNotEmpty) {
      final sorted = skillMaxRank.values.toList()..sort();
      placedRank = sorted.length >= 4 ? sorted[1] : sorted[0];
    }

    var floorRank = 0;
    if (completedNodeIds.contains('node_eng_c1_exit')) {
      floorRank = 6;
    } else if (completedNodeIds.contains('node_eng_b2_exit')) {
      floorRank = 5;
    } else if (completedNodeIds.contains('node_eng_b1_exit')) {
      floorRank = 4;
    } else if (completedNodeIds.contains('node_eng_a2_exit')) {
      floorRank = 3;
    } else if (completedNodeIds.contains('node_eng_a1_exit')) {
      floorRank = 2;
    }

    final finalRank = (placedRank > floorRank ? placedRank : floorRank).clamp(
      0,
      6,
    );
    return rankToLevel[finalRank];
  }

  static ({String lessonId, String? nodeId, String cefrLevel})
  englishEntryTargetForCefr(String cefrLevel) {
    final normalized = cefrLevel.trim().toUpperCase();
    if (normalized == 'C2') {
      return (
        lessonId: 'lesson_eng_c2_m1_negotiation',
        nodeId: 'node_eng_c2_m1_negotiation',
        cefrLevel: 'C2',
      );
    }
    if (normalized == 'C1') {
      return (
        lessonId: 'lesson_eng_c1_m1_seminar',
        nodeId: 'node_eng_c1_m1_seminar',
        cefrLevel: 'C1',
      );
    }
    if (normalized == 'B2') {
      return (
        lessonId: 'lesson_eng_b2_m1_interview',
        nodeId: 'node_eng_b2_m1_interview',
        cefrLevel: 'B2',
      );
    }
    if (normalized == 'B1') {
      return (
        lessonId: 'lesson_eng_b1_m1_travel',
        nodeId: 'node_eng_b1_m1_travel',
        cefrLevel: 'B1',
      );
    }
    if (normalized == 'A2') {
      return (
        lessonId: 'lesson_eng_a2_m1_directions',
        nodeId: 'node_eng_a2_m1_directions',
        cefrLevel: 'A2',
      );
    }
    return (
      lessonId: 'lesson_eng_starter',
      nodeId: null,
      cefrLevel: normalized == 'A1' ? 'A1' : 'Pre-A1',
    );
  }

  /// Expert-estimated (not empirically normed via IRT/Rasch) Turkish CEFR placement tier (`A1`..`C2`).
  /// Matches Web `TurkishCefrPlacement.computeTurkishPlacementCefr` parity.
  static String computeTurkishPlacementCefr(
    List<Question> questions,
    List<QuestionAnswerSubmission> submissions, {
    List<String> completedNodeIds = const [],
  }) {
    final questionsById = {for (final q in questions) q.id: q};
    final deduped = <String, QuestionAnswerSubmission>{};
    for (final sub in submissions) {
      if (questionsById.containsKey(sub.questionId)) {
        deduped[sub.questionId] = sub;
      }
    }

    var total = 0;
    var correct = 0;
    final tierTotal = <String, int>{
      'A1': 0,
      'A2': 0,
      'B1': 0,
      'B2': 0,
      'C1': 0,
      'C2': 0,
    };
    final tierCorrect = <String, int>{
      'A1': 0,
      'A2': 0,
      'B1': 0,
      'B2': 0,
      'C1': 0,
      'C2': 0,
    };

    for (final sub in deduped.values) {
      final q = questionsById[sub.questionId]!;
      total += 1;
      if (sub.isCorrect) correct += 1;
      final norm = (q.cefrLevel ?? '').trim().toUpperCase();
      final tier = switch (norm) {
        'C2' => 'C2',
        'C1' => 'C1',
        'B2' => 'B2',
        'B1' => 'B1',
        'A2' => 'A2',
        'A1' || 'PRE-A1' => 'A1',
        _ => switch (q.difficulty) {
          QuestionDifficulty.hard => 'B2',
          QuestionDifficulty.medium => 'B1',
          null => 'A1',
          QuestionDifficulty.easy => 'A1',
        },
      };
      tierTotal[tier] = (tierTotal[tier] ?? 0) + 1;
      if (sub.isCorrect) {
        tierCorrect[tier] = (tierCorrect[tier] ?? 0) + 1;
      }
    }

    const order = ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'];
    final overall = total > 0 ? correct / total : 0.0;
    double acc(String t) =>
        (tierTotal[t] ?? 0) > 0 ? (tierCorrect[t] ?? 0) / tierTotal[t]! : overall;
    double upToAcc(String maxTier) {
      final maxIdx = order.indexOf(maxTier);
      var t = 0;
      var c = 0;
      for (var i = 0; i <= maxIdx; i++) {
        t += tierTotal[order[i]] ?? 0;
        c += tierCorrect[order[i]] ?? 0;
      }
      return t > 0 ? c / t : overall;
    }

    var placed = 'A1';
    if (total > 0) {
      if ((tierTotal['C2'] ?? 0) > 0 &&
          overall >= 0.90 &&
          acc('C1') >= 0.70 &&
          acc('C2') >= 0.67) {
        placed = 'C2';
      } else if (upToAcc('C1') >= 0.88 &&
          acc('A1') >= 0.75 &&
          acc('B2') >= 0.65 &&
          acc('C1') >= 0.6) {
        placed = 'C1';
      } else if (upToAcc('B2') >= 0.75 &&
          acc('A1') >= 0.65 &&
          acc('B1') >= 0.6 &&
          acc('B2') >= 0.5) {
        placed = 'B2';
      } else if (upToAcc('B1') >= 0.6 &&
          acc('A1') >= 0.6 &&
          acc('A2') >= 0.5 &&
          acc('B1') >= 0.45) {
        placed = 'B1';
      } else if (upToAcc('A2') >= 0.5 && acc('A1') >= 0.5) {
        placed = 'A2';
      }
    }

    String atLeast(String cur, String floor) =>
        order.indexOf(cur) >= order.indexOf(floor) ? cur : floor;

    if (completedNodeIds.contains('node_tr_c1_99')) return atLeast(placed, 'C2');
    if (completedNodeIds.contains('node_tr_b2_99')) return atLeast(placed, 'C1');
    if (completedNodeIds.contains('node_tr_b1_99')) return atLeast(placed, 'B2');
    if (completedNodeIds.contains('node_tr_a2_99')) return atLeast(placed, 'B1');
    if (completedNodeIds.contains('node_tr_a1_99')) return atLeast(placed, 'A2');
    return placed;
  }

  /// Real cumulative reinforcement score calculation
  static int calculateCumulativeReinforcementScore(
    int previousCorrect,
    int previousTotal,
    int reinforcementCorrect,
    int reinforcementTotal,
  ) {
    final totalAttempts = previousTotal + reinforcementTotal;
    if (totalAttempts <= 0) return 0;
    final totalCorrect = previousCorrect + reinforcementCorrect;
    return computeSkillScore(totalCorrect, totalAttempts);
  }

  /// Standard helper for reinforcement score bump
  static int calculateReinforcementScore(int currentScore, [int customBump = 22]) {
    return clampScore(currentScore + customBump);
  }
}

class _SkillStats {
  int correct = 0;
  int total = 0;
}
