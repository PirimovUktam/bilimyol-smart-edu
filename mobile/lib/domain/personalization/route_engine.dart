import '../entities/learning_path_node.dart';
import '../entities/skill_score.dart';
import '../../core/constants/adaptive_thresholds.dart';
import '../../core/l10n/course_localization.dart';

class RouteEngine {
  static String? _normalizedEnglishPlacementTier(String? rawTier) {
    return switch (rawTier?.trim().toUpperCase()) {
      'C2' => 'C2',
      'C1' => 'C1',
      'B2' => 'B2',
      'B1' => 'B1',
      'A2' => 'A2',
      'A1' => 'A1',
      'PRE-A1' => 'Pre-A1',
      _ => null,
    };
  }

  static Set<String> _englishPlacementUnlockedIds(String? rawTier) {
    return switch (_normalizedEnglishPlacementTier(rawTier)) {
      'C2' => const {
        'node_eng_a2_m1_directions',
        'node_eng_b1_m1_travel',
        'node_eng_b2_m1_interview',
        'node_eng_c1_m1_seminar',
        'node_eng_c2_m1_negotiation',
      },
      'C1' => const {
        'node_eng_a2_m1_directions',
        'node_eng_b1_m1_travel',
        'node_eng_b2_m1_interview',
        'node_eng_c1_m1_seminar',
      },
      'B2' => const {
        'node_eng_a2_m1_directions',
        'node_eng_b1_m1_travel',
        'node_eng_b2_m1_interview',
      },
      'B1' => const {'node_eng_a2_m1_directions', 'node_eng_b1_m1_travel'},
      'A2' => const {'node_eng_a2_m1_directions'},
      _ => const {},
    };
  }

  static String? _englishPlacementEntryId(String? rawTier) {
    return switch (_normalizedEnglishPlacementTier(rawTier)) {
      'C2' => 'node_eng_c2_m1_negotiation',
      'C1' => 'node_eng_c1_m1_seminar',
      'B2' => 'node_eng_b2_m1_interview',
      'B1' => 'node_eng_b1_m1_travel',
      'A2' => 'node_eng_a2_m1_directions',
      _ => null,
    };
  }

  static Set<String> _turkishPlacementUnlockedIds(String? rawTier) {
    return switch (rawTier?.trim().toUpperCase()) {
      'C2' => const {
        'node_tr_a2_01',
        'node_tr_b1_01',
        'node_tr_b2_01',
        'node_tr_c1_01',
        'node_tr_c2_01',
      },
      'C1' => const {
        'node_tr_a2_01',
        'node_tr_b1_01',
        'node_tr_b2_01',
        'node_tr_c1_01',
      },
      'B2' => const {'node_tr_a2_01', 'node_tr_b1_01', 'node_tr_b2_01'},
      'B1' => const {'node_tr_a2_01', 'node_tr_b1_01'},
      'A2' => const {'node_tr_a2_01'},
      _ => const {},
    };
  }

  static String? _turkishPlacementEntryId(String? rawTier) {
    return switch (rawTier?.trim().toUpperCase()) {
      'C2' => 'node_tr_c2_01',
      'C1' => 'node_tr_c1_01',
      'B2' => 'node_tr_b2_01',
      'B1' => 'node_tr_b1_01',
      'A2' => 'node_tr_a2_01',
      _ => null,
    };
  }

  /// Generates or adapts an adaptive learning path based on skill scores and completed nodes.
  static LearningPath adaptRoadmap({
    required String courseId,
    required List<LearningPathNode> baseNodes,
    required Map<String, SkillScore> skillScores,
    required List<String> completedNodeIds,
    required List<String> completedReinforcementIds,
    String? placementCefrTier,
    bool unlockAllNodes = false,
  }) {
    final englishUnlocked = _englishPlacementUnlockedIds(placementCefrTier);
    if (baseNodes.any((node) => node.serverMastery)) {
      final normalizedNodes = unlockAllNodes
          ? baseNodes
                .map(
                  (node) => node.status == NodeStatus.locked
                      ? node.copyWith(status: NodeStatus.available)
                      : node,
                )
                .toList(growable: false)
          : baseNodes;
      final next = normalizedNodes
          .where(
            (node) =>
                !node.isOptional &&
                node.status != NodeStatus.locked &&
                node.status != NodeStatus.completed,
          )
          .firstOrNull;
      return LearningPath(
        id: 'roadmap_$courseId',
        courseId: courseId,
        title: 'Moslaşuvçan Yöl Xaritasi',
        nodes: normalizedNodes,
        activeNodeId: next?.id ?? '',
        updatedAt: DateTime.now().millisecondsSinceEpoch,
      );
    }

    final orderedBase = [...baseNodes]
      ..sort((a, b) => a.order.compareTo(b.order));
    final effectiveCompletedIds = <String>{...completedNodeIds};
    final List<LearningPathNode> adaptedNodes = [];

    for (final baseNode in orderedBase) {
      final skillScoreObj = skillScores[baseNode.skillId];
      final int? score = skillScoreObj?.score;
      final bool needsPractice =
          score != null && score < AdaptiveThresholds.targetedPracticeMin;
      final prerequisitesMet =
          unlockAllNodes ||
          baseNode.prerequisites.every(
            (prereqId) => effectiveCompletedIds.contains(prereqId),
          );
      final placementUnlocked =
          (courseId == 'course_eng_01' &&
              englishUnlocked.contains(baseNode.id)) ||
          (courseId == 'course_turkish_01' &&
              _turkishPlacementUnlockedIds(placementCefrTier)
                  .contains(baseNode.id));
      // Diagnostic >= 80% skips linear/foundational skill nodes, while keeping
      // rich CEFR modules, unit checkpoints, and level exit exams gated.
      final allowDiagnosticSkip =
          (courseId != 'course_eng_01' && courseId != 'course_turkish_01') ||
          (!baseNode.hasRichExercise && !baseNode.isCheckpoint);
      final masteredViaDiagnostic =
          allowDiagnosticSkip &&
          skillScoreObj != null &&
          prerequisitesMet &&
          score! >= AdaptiveThresholds.diagnosticMasteryMin;
      final isCompleted =
          completedNodeIds.contains(baseNode.id) || masteredViaDiagnostic;

      if (isCompleted) {
        effectiveCompletedIds.add(baseNode.id);
      }

      NodeStatus status = NodeStatus.locked;
      if (isCompleted) {
        status = NodeStatus.completed;
      } else if (!prerequisitesMet && !placementUnlocked) {
        status = NodeStatus.locked;
      } else if (needsPractice) {
        // Score < 50 => requires reinforcement
        status = NodeStatus.reinforcement;
      } else {
        status = NodeStatus.available;
      }

      final updatedNode = baseNode.copyWith(
        score: score,
        status: status,
      );

      adaptedNodes.add(updatedNode);

      // Attach reinforcement node for low scores (< 50) not yet completed
      if (needsPractice && !isCompleted) {
        final reinforcementId = 'reinf_${baseNode.id}';
        final isReinforcementCompleted =
            completedReinforcementIds.contains(reinforcementId);

        final explicitEn = baseNode.titleEn?.trim();
        final baseTitleEn = (explicitEn != null && explicitEn.isNotEmpty)
            ? explicitEn
            : localizedSkillName(baseNode.skillId, baseNode.title, 'en');
        final reinforcementNode = LearningPathNode(
          id: reinforcementId,
          courseId: courseId,
          skillId: baseNode.skillId,
          skillDomain: baseNode.skillDomain,
          cefrLevel: baseNode.cefrLevel,
          moduleId: baseNode.moduleId,
          moduleTitle: baseNode.moduleTitle,
          moduleTitleRu: baseNode.moduleTitleRu,
          unitId: baseNode.unitId,
          title: 'Mustahkamlaş: ${baseNode.title}',
          titleRu: baseNode.titleRu != null
              ? 'Закрепление: ${baseNode.titleRu}'
              : null,
          titleEn: 'Reinforcement: $baseTitleEn',
          description:
              'Yölçi AI tavsiyasi: ${baseNode.title} böyiça tuşunçalarni mustahkamlaş maşqi',
          descriptionRu: baseNode.titleRu != null
              ? 'Рекомендация Yölçi AI: закрепление темы «${baseNode.titleRu}»'
              : null,
          descriptionEn:
              'Yölçi AI recommendation: reinforcement practice for “$baseTitleEn”',
          prerequisites: baseNode.prerequisites,
          requiredScore: AdaptiveThresholds.targetedPracticeMin,
          status: isReinforcementCompleted
              ? NodeStatus.completed
              : ((prerequisitesMet || placementUnlocked)
                    ? NodeStatus.available
                    : NodeStatus.locked),
          targetLessonId: baseNode.targetLessonId,
          isReinforcement: true,
          estimatedMinutes: 5,
          order: baseNode.order + 0.5,
          score: score,
        );

        adaptedNodes.add(reinforcementNode);
      }
    }

    adaptedNodes.sort((a, b) => a.order.compareTo(b.order));

    // Determine active node (respect placed English/Turkish entry when unlocked)
    final placedTargetId = courseId == 'course_eng_01'
        ? _englishPlacementEntryId(placementCefrTier)
        : courseId == 'course_turkish_01'
        ? _turkishPlacementEntryId(placementCefrTier)
        : null;
    final placedEntryNode = placedTargetId == null
        ? null
        : adaptedNodes
              .where(
                (n) =>
                    n.id == placedTargetId &&
                    (n.status == NodeStatus.available ||
                        n.status == NodeStatus.reinforcement ||
                        n.status == NodeStatus.inProgress),
              )
              .firstOrNull;
    final activeNode =
        placedEntryNode ??
        adaptedNodes.firstWhere(
          (n) =>
              n.status == NodeStatus.reinforcement ||
              n.status == NodeStatus.available ||
              n.status == NodeStatus.inProgress,
          orElse: () =>
              adaptedNodes.isNotEmpty ? adaptedNodes.first : baseNodes.first,
        );

    return LearningPath(
      id: 'roadmap_$courseId',
      courseId: courseId,
      title: 'Moslaşuvçan Yöl Xaritasi',
      nodes: adaptedNodes,
      activeNodeId: activeNode.id,
      updatedAt: DateTime.now().millisecondsSinceEpoch,
    );
  }

  /// Evaluates if a specific node can be started by the learner.
  static bool canStartNode(
    LearningPathNode node,
    List<String> completedNodeIds, {
    String? placementCefrTier,
    bool unlockAllNodes = false,
  }) {
    if (unlockAllNodes) return true;
    if (node.status == NodeStatus.locked) return false;
    if (node.serverMastery) return true;
    if (node.courseId == 'course_eng_01' &&
        _englishPlacementUnlockedIds(placementCefrTier).contains(node.id)) {
      return true;
    }
    if (node.courseId == 'course_turkish_01' &&
        _turkishPlacementUnlockedIds(placementCefrTier).contains(node.id)) {
      return true;
    }
    if (node.status == NodeStatus.available ||
        node.status == NodeStatus.inProgress ||
        node.status == NodeStatus.reinforcement) {
      return true;
    }
    return node.prerequisites.every((id) => completedNodeIds.contains(id));
  }
}
