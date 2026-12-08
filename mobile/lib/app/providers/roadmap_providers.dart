part of '../providers.dart';

// 4. Roadmap State Notifier
class RoadmapStateNotifier extends StateNotifier<AsyncValue<LearningPath>> {
  final Ref ref;
  final String? sessionScope;
  int _loadGeneration = 0;
  String? _inFlightCourseId;
  final Map<String, AnswerAttemptRecord> _pendingStandaloneAttempts = {};

  String? get inFlightCourseId => _inFlightCourseId;

  bool get _isLoggedOutRemote =>
      sessionScope == null &&
      ref.read(learnerRepositoryProvider).supportsServerPlacementPersistence;

  String get _storageAccountScope {
    final scope = sessionScope;
    if (scope != null && scope.isNotEmpty && scope != 'demo') {
      return scope;
    }
    final profileId =
        ref.read(learnerStateNotifierProvider).valueOrNull?.id.trim();
    return (profileId != null && profileId.isNotEmpty) ? profileId : 'demo';
  }

  RoadmapStateNotifier(this.ref, {this.sessionScope})
    : super(const AsyncValue.loading());

  void ensureLoadedForCourse(String courseId, {bool force = false}) {
    if (_isLoggedOutRemote || courseId.isEmpty) return;
    if (!force &&
        (_inFlightCourseId == courseId ||
            state.valueOrNull?.courseId == courseId)) {
      return;
    }
    unawaited(loadRoadmap(courseId));
  }

  Future<void> loadRoadmap(String courseId) async {
    if (_isLoggedOutRemote) return;
    final generation = ++_loadGeneration;
    _inFlightCourseId = courseId;
    state = const AsyncValue.loading();
    try {
      final roadmapUseCase = ref.read(getRoadmapUseCaseProvider);
      final path = await roadmapUseCase.execute(courseId);
      if (!mounted || generation != _loadGeneration) return;
      _inFlightCourseId = null;
      state = AsyncValue.data(path);
    } catch (e, st) {
      if (!mounted || generation != _loadGeneration) return;
      _inFlightCourseId = null;
      state = AsyncValue.error(e, st);
    }
  }

  void updateRoadmapDirect(LearningPath path) {
    _loadGeneration++;
    _inFlightCourseId = null;
    state = AsyncValue.data(path);
  }

  Future<ReinforcementResult?> submitStandaloneReinforcement({
    required String courseId,
    required String skillId,
    required String reinforcementNodeId,
    required Question question,
    required int selectedIndex,
    String? selectedText,
    Map<String, String>? matchedPairs,
    List<String>? orderedTokens,
    List<String>? checkedCriteriaIds,
  }) async {
    if (_isLoggedOutRemote) return null;
    final sortedCriteria = question.isSelfAssessed
        ? ([...(checkedCriteriaIds ?? const <String>[])]..sort())
        : null;
    final inputSig = question.isSelfAssessed
        ? 'self:${(selectedText ?? '').trim()}|${(sortedCriteria ?? const <String>[]).join(',')}'
        : selectedText != null
        ? 'txt:${selectedText.trim()}'
        : matchedPairs != null
        ? 'pairs:${(matchedPairs.entries.map((e) => '${e.key}=${e.value}').toList()..sort()).join('&')}'
        : orderedTokens != null
        ? 'ord:${orderedTokens.join('\u0001')}'
        : 'idx:$selectedIndex';
    final cacheKey = '$reinforcementNodeId:${question.id}:$inputSig';
    final storage = ref.read(localStorageServiceProvider);
    final accountScope = _storageAccountScope;
    final existingPending = await storage.getPendingAttempt(
      accountScope: accountScope,
      courseId: courseId,
      lessonId: reinforcementNodeId,
      questionId: question.id,
    );
    if (!mounted) return null;
    var cachedAttempt = _pendingStandaloneAttempts[cacheKey];
    if (cachedAttempt == null &&
        existingPending != null &&
        existingPending['payloadSig'] == inputSig &&
        existingPending['status'] == 'graded') {
      cachedAttempt = LessonSessionNotifier._attemptRecordFromJson(
        existingPending['cachedAttempt'],
      );
    }
    final String attemptId;
    if (existingPending != null &&
        existingPending['payloadSig'] == inputSig &&
        existingPending['attemptId'] is String &&
        (existingPending['attemptId'] as String).trim().isNotEmpty) {
      attemptId = (existingPending['attemptId'] as String).trim();
    } else {
      attemptId = generateAttemptUuidV4();
    }
    final submittingData = <String, dynamic>{
      'managedBySession': true,
      'attemptId': attemptId,
      'payloadSig': inputSig,
      'status': cachedAttempt != null ? 'graded' : 'submitting',
      'selectedIndex': selectedIndex,
      if (selectedText != null) 'selectedText': selectedText,
      if (matchedPairs != null) 'matchedPairs': matchedPairs,
      if (orderedTokens != null) 'orderedTokens': orderedTokens,
      if (sortedCriteria != null) 'checkedCriteriaIds': sortedCriteria,
      if (cachedAttempt != null)
        'cachedAttempt':
            LessonSessionNotifier._attemptRecordToJson(cachedAttempt),
      'updatedAt': DateTime.now().millisecondsSinceEpoch,
    };
    if (cachedAttempt == null) {
      await storage.setPendingAttempt(
        accountScope: accountScope,
        courseId: courseId,
        lessonId: reinforcementNodeId,
        questionId: question.id,
        data: submittingData,
      );
      if (!mounted) return null;
    }

    final existingRoadmap = state.valueOrNull;
    final preloadedBaseNodes = (existingRoadmap != null &&
            existingRoadmap.courseId == courseId)
        ? existingRoadmap.nodes
            .where((n) => !n.isReinforcement)
            .toList(growable: false)
        : null;
    final submitUseCase = ref.read(submitReinforcementUseCaseProvider);
    final result = await submitUseCase.execute(
      courseId: courseId,
      skillId: skillId,
      reinforcementNodeId: reinforcementNodeId,
      reinforcementQuestion: question,
      selectedIndex: selectedIndex,
      selectedText: selectedText,
      matchedPairs: matchedPairs,
      orderedTokens: orderedTokens,
      checkedCriteriaIds: checkedCriteriaIds,
      idempotencyKey: attemptId,
      cachedAttempt: cachedAttempt,
      baseNodes: preloadedBaseNodes,
      onAttemptGraded: (attempt) {
        _pendingStandaloneAttempts[cacheKey] = attempt;
        unawaited(
          storage.setPendingAttempt(
            accountScope: accountScope,
            courseId: courseId,
            lessonId: reinforcementNodeId,
            questionId: question.id,
            data: {
              ...submittingData,
              'status': 'graded',
              'cachedAttempt':
                  LessonSessionNotifier._attemptRecordToJson(attempt),
              'updatedAt': DateTime.now().millisecondsSinceEpoch,
            },
          ),
        );
      },
    );
    if (!mounted) return null;
    _pendingStandaloneAttempts.remove(cacheKey);
    await storage.clearPendingAttempt(
      accountScope: accountScope,
      courseId: courseId,
      lessonId: reinforcementNodeId,
      questionId: question.id,
    );
    if (!mounted) return null;
    final activeCourseId =
        ref.read(courseStateNotifierProvider).activeCourse?.id;
    if (result.isCorrect &&
        (activeCourseId == null || activeCourseId == courseId)) {
      updateRoadmapDirect(result.updatedRoadmap);
    }
    final learnerRepo = ref.read(learnerRepositoryProvider);
    final syncedProfile = result.updatedProfile ??
        (learnerRepo is LearnerProfileCacheCapable
            ? (learnerRepo as LearnerProfileCacheCapable).cachedProfile
            : null);
    if (syncedProfile != null) {
      ref
          .read(learnerStateNotifierProvider.notifier)
          .syncProfileSnapshot(syncedProfile);
    } else if (result.isCorrect) {
      await ref.read(learnerStateNotifierProvider.notifier).loadProfile();
    }
    return result;
  }
}

LearningPathNode? resolveRoadmapPracticeBaseNode(
  List<LearningPathNode> nodes,
  LearningPathNode node,
) {
  if (!node.isReinforcement) return node;
  final baseNodes = nodes.where((n) => !n.isReinforcement).toList();
  final strippedId = node.id.startsWith('reinf_')
      ? node.id.substring(6)
      : node.id;

  return baseNodes.where((n) => n.id == strippedId).firstOrNull ??
      (node.targetLessonId != null && node.targetLessonId!.trim().isNotEmpty
          ? baseNodes
                .where((n) => n.targetLessonId == node.targetLessonId)
                .firstOrNull
          : null) ??
      baseNodes
          .where((n) => node.prerequisites.contains(n.id))
          .firstOrNull ??
      baseNodes.where((n) => n.skillId == node.skillId).firstOrNull;
}

String deriveCanonicalReinforcementNodeId({
  required LearningPath? roadmap,
  required String courseId,
  required String skillId,
  String? lessonId,
}) {
  final cleanLessonId = lessonId?.trim();
  if (roadmap != null && roadmap.courseId == courseId) {
    if (cleanLessonId != null && cleanLessonId.isNotEmpty) {
      final baseByLesson = roadmap.nodes
          .where((n) => !n.isReinforcement && n.targetLessonId == cleanLessonId)
          .firstOrNull;
      final explicitByLesson = roadmap.nodes
          .where(
            (n) =>
                n.isReinforcement &&
                (n.targetLessonId == cleanLessonId ||
                    (baseByLesson != null &&
                        n.id == 'reinf_${baseByLesson.id}')),
          )
          .firstOrNull;
      if (explicitByLesson != null) return explicitByLesson.id;
      if (baseByLesson != null) {
        return baseByLesson.id.startsWith('reinf_')
            ? baseByLesson.id
            : 'reinf_${baseByLesson.id}';
      }
      return cleanLessonId.startsWith('reinf_')
          ? cleanLessonId
          : 'reinf_lesson_$cleanLessonId';
    }

    final explicitBySkill = roadmap.nodes
        .where((n) => n.isReinforcement && n.skillId == skillId)
        .firstOrNull;
    if (explicitBySkill != null) return explicitBySkill.id;

    final baseBySkill = roadmap.nodes
        .where((n) => !n.isReinforcement && n.skillId == skillId)
        .firstOrNull;
    if (baseBySkill != null) {
      return baseBySkill.id.startsWith('reinf_')
          ? baseBySkill.id
          : 'reinf_${baseBySkill.id}';
    }
  }
  if (cleanLessonId != null && cleanLessonId.isNotEmpty) {
    return cleanLessonId.startsWith('reinf_')
        ? cleanLessonId
        : 'reinf_lesson_$cleanLessonId';
  }
  return 'reinf_${courseId}_$skillId';
}

final roadmapStateNotifierProvider =
    StateNotifierProvider<RoadmapStateNotifier, AsyncValue<LearningPath>>((
      ref,
    ) {
      final scope = ref.watch(authSessionUserIdProvider);
      return RoadmapStateNotifier(ref, sessionScope: scope);
    });
