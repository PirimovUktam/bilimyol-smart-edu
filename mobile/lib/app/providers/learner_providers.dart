part of '../providers.dart';

// 1. Learner Profile Notifier
class LearnerStateNotifier extends StateNotifier<AsyncValue<LearnerProfile>> {
  final Ref ref;
  final String? sessionScope;
  int _loadGeneration = 0;

  bool get _isLoggedOutRemote =>
      sessionScope == null &&
      ref.read(learnerRepositoryProvider).supportsServerPlacementPersistence;

  LearnerStateNotifier(this.ref, {this.sessionScope})
    : super(const AsyncValue.loading()) {
    if (!_isLoggedOutRemote) {
      loadProfile();
    }
  }

  // Session-triggered refreshes must not publish after that session is replaced.
  Future<void> loadProfile({bool Function()? isCurrent}) async {
    if (_isLoggedOutRemote) return;
    final generation = ++_loadGeneration;
    try {
      final repo = ref.read(learnerRepositoryProvider);
      final profile = await repo.getProfile();
      if (!mounted ||
          generation != _loadGeneration ||
          isCurrent?.call() == false) {
        return;
      }
      state = AsyncValue.data(profile);
      _syncHasStartedCourse(profile);
    } catch (e, st) {
      if (!mounted ||
          generation != _loadGeneration ||
          isCurrent?.call() == false) {
        return;
      }
      state = AsyncValue.error(e, st);
    }
  }

  Future<void> updateOnboarding({
    required String courseId,
    required OnboardingGoal goal,
    required int dailyMinutes,
    required InitialLevel initialLevel,
  }) async {
    if (_isLoggedOutRemote) return;
    final repo = ref.read(learnerRepositoryProvider);
    final saved = await repo.saveCourseLearningPlan(
      courseId: courseId,
      goal: goal,
      dailyMinutes: dailyMinutes,
      initialLevel: initialLevel,
    );
    if (mounted &&
        ref.read(courseStateNotifierProvider).activeCourse?.id == courseId) {
      state = AsyncValue.data(saved);
    }
    if (mounted) {
      _syncHasStartedCourse(saved);
    }
  }

  Future<void> updateDisplayName(String rawName) async {
    if (_isLoggedOutRemote) return;
    final trimmed = rawName.trim();
    if (trimmed.isEmpty) {
      throw ArgumentError('Name must not be empty');
    }
    final repo = ref.read(learnerRepositoryProvider);
    final current = state.valueOrNull ?? await repo.getProfile();
    final saved = await repo.updateProfile(
      current.copyWith(name: trimmed),
      fields: const {LearnerProfileField.name},
    );
    if (mounted) {
      state = AsyncValue.data(saved);
      _syncHasStartedCourse(saved);
    }
  }

  void _syncHasStartedCourse(LearnerProfile profile) {
    final courses = ref.read(courseStateNotifierProvider).courses;
    if (courses.isNotEmpty) {
      activeSessionHasStartedCourse.value = courses.any(
        (c) => hasStartedCourse(c, profile),
      );
    } else {
      activeSessionHasStartedCourse.value =
          profile.courseLevels.isNotEmpty ||
          profile.scoresByCourse.values.any((m) => m.isNotEmpty) ||
          profile.placementScoreByCourse.isNotEmpty ||
          profile.placementCefrByCourse.isNotEmpty ||
          profile.completedLessonIds.isNotEmpty;
    }
  }

  Future<void> resetAll() async {
    final generation = ++_loadGeneration;
    state = const AsyncValue.loading();
    try {
      final resetUseCase = ref.read(resetDemoUseCaseProvider);
      final resetProfile = await resetUseCase.execute();
      if (!mounted || generation != _loadGeneration) return;
      activeSessionHasStartedCourse.value = false;
      state = AsyncValue.data(resetProfile);
      unawaited(
        clearPersistedAITutorChats(ref.read(localStorageServiceProvider)),
      );
      ref.invalidate(dailyActivityProvider);
      ref.invalidate(knowledgeMapProvider);
      ref.invalidate(courseStateNotifierProvider);
      ref.invalidate(roadmapStateNotifierProvider);
      ref.invalidate(placementStateNotifierProvider);
      ref.invalidate(lessonSessionNotifierProvider);
      ref.invalidate(aiTutorChatHistoryProvider);
    } catch (e, st) {
      if (mounted && generation == _loadGeneration) {
        state = AsyncValue.error(e, st);
      }
      rethrow;
    }
  }

  /// Seeds a ready-made adaptive state so judges can reach the personalised
  /// journey without answering the full placement test. The third skill is set
  /// below the reinforcement threshold so the roadmap demonstrates remediation.
  Future<void> seedQuickDemo() async {
    final repo = ref.read(learnerRepositoryProvider);
    if (repo.supportsServerPlacementPersistence) return;
    final courseState = ref.read(courseStateNotifierProvider);
    final course = courseState.activeCourse;
    final skills = courseState.activeSkills;
    if (course == null || skills.isEmpty) return;

    const preset = [82, 84, 41, 68];
    final scores = <String, SkillScore>{};
    for (var i = 0; i < skills.length; i++) {
      final score = preset[i % preset.length];
      scores[skills[i].id] = SkillScore(
        skillId: skills[i].id,
        courseId: course.id,
        score: score,
        lastUpdated: DateTime.now().millisecondsSinceEpoch,
        masteryLevel: SkillScoringEngine.getMasteryLevel(score),
      );
    }

    await repo.saveSkillScores(course.id, scores);
    final baseNodes = await ref
        .read(lessonRepositoryProvider)
        .getBaseRoadmapNodes(course.id);
    final seededCompletedNodes = <String>{};
    final seededCompletedLessons = <String>{};
    for (final node in baseNodes) {
      if (node.isReinforcement || node.isOptional) continue;
      final nodeScore = scores[node.skillId]?.score ?? 0;
      if (nodeScore >= 80) {
        seededCompletedNodes.add(node.id);
        final lessonId = node.targetLessonId;
        if (lessonId != null && lessonId.isNotEmpty) {
          seededCompletedLessons.add(lessonId);
        }
      }
    }
    final current = await repo.getProfile();
    await repo.updateProfile(
      current.copyWith(
        selectedCourseId: course.id,
        xp: current.xp < 120 ? 120 : current.xp,
        streakDays: current.streakDays < 3 ? 3 : current.streakDays,
        completedNodeIds: {
          ...current.completedNodeIds,
          ...seededCompletedNodes,
        }.toList(),
        completedLessonIds: {
          ...current.completedLessonIds,
          ...seededCompletedLessons,
        }.toList(),
      ),
    );
    await loadProfile();
    await ref.read(roadmapStateNotifierProvider.notifier).loadRoadmap(course.id);
  }

  Future<void> recordFlashcardReview({
    required String courseId,
    required String cardId,
    required bool remembered,
  }) async {
    if (_isLoggedOutRemote) return;
    final repo = ref.read(learnerRepositoryProvider);
    final updated = await repo.recordFlashcardReview(
      courseId: courseId,
      cardId: cardId,
      remembered: remembered,
    );
    if (!mounted) return;
    state = AsyncValue.data(updated);
  }
}

final learnerStateNotifierProvider =
    StateNotifierProvider<LearnerStateNotifier, AsyncValue<LearnerProfile>>((
      ref,
    ) {
      final scope = ref.watch(authSessionUserIdProvider);
      return LearnerStateNotifier(ref, sessionScope: scope);
    });
