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

  void applyAnswerAttemptDelta({
    required String courseId,
    required String skillId,
    int? newSkillScore,
    int xpAwarded = 0,
    int? totalXp,
    int? totalAttempts,
    bool alreadyProcessed = false,
    String? idempotencyKey,
  }) {
    if (_isLoggedOutRemote || !mounted) return;
    final repo = ref.read(learnerRepositoryProvider);
    final repoPatched = repo is LearnerProfileCacheCapable
        ? (repo as LearnerProfileCacheCapable).applyAnswerAttemptDelta(
            courseId: courseId,
            skillId: skillId,
            newSkillScore: newSkillScore,
            xpAwarded: xpAwarded,
            totalXp: totalXp,
            totalAttempts: totalAttempts,
            alreadyProcessed: alreadyProcessed,
            idempotencyKey: idempotencyKey,
          )
        : null;
    final current = state.valueOrNull;
    if (repoPatched != null && (current == null || current.id == repoPatched.id)) {
      state = AsyncValue.data(repoPatched);
      _syncHasStartedCourse(repoPatched);
      return;
    }
    if (current == null) return;
    var nextScoresByCourse = current.scoresByCourse;
    if (newSkillScore != null) {
      final clamped = newSkillScore.clamp(0, 100);
      final prevCourseScores = Map<String, SkillScore>.from(
        current.scoresByCourse[courseId] ?? const {},
      );
      final prevSkill = prevCourseScores[skillId];
      final nextAttempts = (totalAttempts != null && totalAttempts > 0)
          ? totalAttempts
          : alreadyProcessed
              ? ((prevSkill?.attemptCount ?? 1) < 1 ? 1 : (prevSkill?.attemptCount ?? 1))
              : (prevSkill?.attemptCount ?? 0) + 1;
      prevCourseScores[skillId] = SkillScore(
        skillId: skillId,
        courseId: courseId,
        score: clamped,
        lastUpdated: DateTime.now().millisecondsSinceEpoch,
        masteryLevel: SkillScoringEngine.getMasteryLevel(
          clamped,
          attemptCount: nextAttempts,
        ),
        isWeakestFocus: prevSkill?.isWeakestFocus ?? false,
        attemptCount: nextAttempts,
        confidence: SkillScoringEngine.computeConfidence(nextAttempts),
      );
      nextScoresByCourse = {
        ...current.scoresByCourse,
        courseId: prevCourseScores,
      };
    }
    final nextProfile = current.copyWith(
      xp: totalXp ?? (alreadyProcessed ? current.xp : (current.xp + xpAwarded)),
      scoresByCourse: nextScoresByCourse,
    );
    state = AsyncValue.data(nextProfile);
    _syncHasStartedCourse(nextProfile);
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
    final parts = trimmed.split(RegExp(r'\s+'));
    final firstName = parts.first;
    final lastName = parts.length > 1 ? parts.sublist(1).join(' ') : '';
    final repo = ref.read(learnerRepositoryProvider);
    final current = state.valueOrNull ?? await repo.getProfile();
    final saved = await repo.updateProfile(
      current.copyWith(
        name: trimmed,
        firstName: firstName,
        lastName: lastName,
      ),
      fields: const {
        LearnerProfileField.name,
        LearnerProfileField.firstName,
        LearnerProfileField.lastName,
      },
    );
    if (mounted) {
      state = AsyncValue.data(saved);
      _syncHasStartedCourse(saved);
    }
  }

  Future<void> saveStudyPreferences({
    required OnboardingGoal goal,
    required int dailyMinutes,
  }) async {
    if (_isLoggedOutRemote) return;
    final repo = ref.read(learnerRepositoryProvider);
    final current = state.valueOrNull ?? await repo.getProfile();
    final saved = await repo.updateProfile(
      current.copyWith(goal: goal, dailyMinutes: dailyMinutes),
      fields: const {
        LearnerProfileField.goal,
        LearnerProfileField.dailyMinutes,
      },
    );
    if (mounted) {
      state = AsyncValue.data(saved);
      _syncHasStartedCourse(saved);
    }
  }

  void _syncHasStartedCourse(LearnerProfile profile) {
    final courseState = ref.read(courseStateNotifierProvider);
    final activeCourse = courseState.activeCourse ??
        (profile.selectedCourseId.isEmpty
            ? null
            : courseState.courses
                .where((c) => c.id == profile.selectedCourseId)
                .firstOrNull);
    if (activeCourse != null) {
      activeSessionHasStartedCourse.value = hasStartedCourse(
        activeCourse,
        profile,
      );
    } else if (courseState.courses.isNotEmpty ||
        profile.selectedCourseId.isEmpty) {
      activeSessionHasStartedCourse.value = false;
    } else {
      final selectedId = profile.selectedCourseId;
      activeSessionHasStartedCourse.value =
          profile.courseLevels.containsKey(selectedId) ||
          profile.courseLearningPlans.containsKey(selectedId) ||
          (profile.scoresByCourse[selectedId]?.isNotEmpty ?? false) ||
          profile.placementScoreByCourse.containsKey(selectedId) ||
          profile.placementCefrByCourse.containsKey(selectedId);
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
      ref.invalidate(learningRemindersProvider);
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
