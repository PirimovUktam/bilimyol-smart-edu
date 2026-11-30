part of '../providers.dart';

// 3. Placement Test State Notifier
class PlacementState {
  final String courseId;
  final List<Question> allQuestions;
  final Question? currentQuestion;
  final int questionNumber;
  final int totalQuestionsToAsk;
  final List<AnswerHistoryItem> history;
  final List<QuestionAnswerSubmission> submissions;
  final bool isSubmitting;
  final AssessmentResult? result;
  final bool hasLoaded;
  final DateTime? questionStartedAt;
  final DateTime? lastSubmittedAt;
  final String? sessionId;
  final bool canRetake;
  final String? notice;
  final String? error;

  const PlacementState({
    required this.courseId,
    required this.allQuestions,
    this.currentQuestion,
    this.questionNumber = 1,
    this.totalQuestionsToAsk = 8,
    required this.history,
    required this.submissions,
    this.isSubmitting = false,
    this.result,
    this.hasLoaded = false,
    this.questionStartedAt,
    this.lastSubmittedAt,
    this.sessionId,
    this.canRetake = false,
    this.notice,
    this.error,
  });

  // Backward-compatible getters
  List<Question> get questions => allQuestions;
  int get currentIndex => questionNumber - 1;

  PlacementState copyWith({
    String? courseId,
    List<Question>? allQuestions,
    Question? currentQuestion,
    bool clearCurrentQuestion = false,
    int? questionNumber,
    int? totalQuestionsToAsk,
    List<AnswerHistoryItem>? history,
    List<QuestionAnswerSubmission>? submissions,
    bool? isSubmitting,
    AssessmentResult? result,
    bool? hasLoaded,
    DateTime? questionStartedAt,
    DateTime? lastSubmittedAt,
    bool? canRetake,
    String? notice,
    bool clearNotice = false,
    String? error,
    bool clearError = false,
  }) {
    return PlacementState(
      courseId: courseId ?? this.courseId,
      allQuestions: allQuestions ?? this.allQuestions,
      currentQuestion: clearCurrentQuestion
          ? null
          : (currentQuestion ?? this.currentQuestion),
      questionNumber: questionNumber ?? this.questionNumber,
      totalQuestionsToAsk: totalQuestionsToAsk ?? this.totalQuestionsToAsk,
      history: history ?? this.history,
      submissions: submissions ?? this.submissions,
      isSubmitting: isSubmitting ?? this.isSubmitting,
      result: result ?? this.result,
      hasLoaded: hasLoaded ?? this.hasLoaded,
      questionStartedAt: questionStartedAt ?? this.questionStartedAt,
      lastSubmittedAt: lastSubmittedAt ?? this.lastSubmittedAt,
      sessionId: sessionId,
      canRetake: canRetake ?? this.canRetake,
      notice: clearNotice ? null : (notice ?? this.notice),
      error: clearError ? null : (error ?? this.error),
    );
  }
}

class PlacementStateNotifier extends StateNotifier<PlacementState> {
  final Ref ref;
  final String? sessionScope;
  Object _request = Object();

  bool get _isLoggedOutRemote =>
      sessionScope == null &&
      ref.read(learnerRepositoryProvider).supportsServerPlacementPersistence;

  PlacementStateNotifier(this.ref, {this.sessionScope})
    : super(
        const PlacementState(
          courseId: '',
          allQuestions: [],
          history: [],
          submissions: [],
        ),
      );

  Future<void> loadQuestions(
    String courseId, {
    bool restart = false,
    bool preserveExisting = false,
  }) async {
    if (_isLoggedOutRemote) return;
    if (!restart &&
        preserveExisting &&
        state.hasLoaded &&
        state.courseId == courseId &&
        !state.isSubmitting &&
        (state.currentQuestion != null || state.result != null)) {
      return;
    }
    final request = _request = Object();
    bool isCurrent() => mounted && identical(_request, request);
    state = PlacementState(
      courseId: courseId,
      allQuestions: const [],
      history: const [],
      submissions: const [],
    );
    final learner = ref.read(learnerRepositoryProvider);
    if (learner.supportsPlacementSessions) {
      try {
        final session = await learner.advancePlacement(
          courseId,
          restart: restart,
        );
        if (isCurrent()) await _applySession(courseId, session, isCurrent);
      } catch (e) {
        if (isCurrent()) {
          state = state.copyWith(
            hasLoaded: true,
            error: _localizedLoadError(e),
          );
        }
      }
      return;
    }

    late final List<Question> allQuestions;
    try {
      allQuestions = await ref
          .read(courseRepositoryProvider)
          .getPlacementQuestions(courseId);
    } catch (e) {
      if (isCurrent()) {
        state = state.copyWith(
          hasLoaded: true,
          error: _localizedLoadError(e),
        );
      }
      return;
    }
    if (!isCurrent()) return;
    final targetSkills = allQuestions.map((q) => q.skillId).toSet().toList();
    final total = targetSkills.fold<int>(
      0,
      (sum, skill) =>
          sum + allQuestions.where((q) => q.skillId == skill).take(2).length,
    );

    final firstQ =
        AdaptiveQuestionSelector.getNextQuestion(
          allQuestions,
          targetSkills,
          [],
          2,
        ) ??
        (allQuestions.isNotEmpty ? allQuestions.first : null);

    state = PlacementState(
      courseId: courseId,
      allQuestions: allQuestions,
      currentQuestion: firstQ,
      questionNumber: 1,
      totalQuestionsToAsk: total,
      history: [],
      submissions: [],
      isSubmitting: false,
      hasLoaded: true,
      questionStartedAt: firstQ != null ? DateTime.now() : null,
      lastSubmittedAt: null,
    );
  }

  String _localizedLoadError(Object _) {
    final isRu =
        ref.read(appSettingsProvider).localeCode == 'ru' ||
        _isRuPlatformLocale();
    return isRu
        ? 'Не удалось загрузить диагностику. Проверьте подключение и попробуйте снова.'
        : 'Diagnostikani yuklab bo‘lmadi. Internet aloqasini tekshirib, qayta urinib ko‘ring.';
  }

  Future<void> _applySession(
    String courseId,
    PlacementSession session,
    bool Function() isCurrent,
  ) async {
    final completed = session.result;
    AssessmentResult? result;
    if (completed != null) {
      await ref
          .read(learnerStateNotifierProvider.notifier)
          .loadProfile(isCurrent: isCurrent);
      if (!isCurrent()) return;
      final profile = ref.read(learnerStateNotifierProvider).valueOrNull;
      final reviewSubmissions = completed.review
          .map((answer) => answer.submission)
          .toList(growable: false);
      var placementQuestions = const <Question>[];
      var computedScores = completed.skillScores ??
          (courseId == 'course_eng_01'
              ? (profile?.placementSkillScoresByCourse[courseId] ?? {})
              : (profile?.scoresByCourse[courseId] ?? {}));
      var overallScore = completed.overallScore ?? 0;
      String? cefrLevel = completed.placementCefr;
      String? assessedCefr = completed.assessedCefr;
      String? unlockedCefrFloor = completed.unlockedCefrFloor;
      if (courseId == 'course_eng_01') {
        try {
          placementQuestions = await ref
              .read(courseRepositoryProvider)
              .getPlacementQuestions(courseId);
        } catch (_) {
          placementQuestions = englishPlacementQuestionsRaw;
        }
        if (!isCurrent()) return;
        if (placementQuestions.isEmpty) {
          placementQuestions = englishPlacementQuestionsRaw;
        }
        if (reviewSubmissions.isNotEmpty) {
          if (computedScores.isEmpty) {
            computedScores = SkillScoringEngine.computePlacementScores(
              courseId,
              placementQuestions,
              reviewSubmissions,
            );
          }
          if (completed.overallScore == null) {
            overallScore = SkillScoringEngine.computeOverallScore(
              computedScores,
            );
          }
          final cefrEval = SkillScoringEngine.evaluateEnglishPlacementCefr(
            placementQuestions,
            reviewSubmissions,
            completedNodeIds: profile?.completedNodeIds ?? const [],
          );
          cefrLevel ??= cefrEval.effectiveCefr;
          assessedCefr ??= cefrEval.assessedCefr;
          unlockedCefrFloor ??= cefrEval.unlockedCefrFloor;
        } else {
          overallScore = completed.overallScore ??
              profile?.placementScoreByCourse[courseId] ??
              0;
          final cefrEval = SkillScoringEngine.evaluateEnglishPlacementCefr(
            placementQuestions,
            reviewSubmissions,
            completedNodeIds: profile?.completedNodeIds ?? const [],
          );
          final rawCefr = completed.placementCefr ??
              profile?.placementCefrByCourse[courseId] ??
              cefrEval.effectiveCefr;
          cefrLevel = SkillScoringEngine.englishEntryTargetForCefr(
            rawCefr,
          ).cefrLevel;
          assessedCefr ??= cefrEval.assessedCefr;
          unlockedCefrFloor ??= cefrEval.unlockedCefrFloor;
        }
      } else {
        if (completed.overallScore != null) {
          overallScore = completed.overallScore!;
        } else if (computedScores.isNotEmpty) {
          overallScore = SkillScoringEngine.computeOverallScore(computedScores);
        } else {
          final correctCount = reviewSubmissions
              .where((s) => s.isCorrect)
              .length;
          overallScore = reviewSubmissions.isEmpty
              ? 0
              : SkillScoringEngine.computeSkillScore(
                  correctCount,
                  reviewSubmissions.length,
                );
        }
      }
      var resolvedWeakest = completed.weakestSkillId;
      if (computedScores.isNotEmpty) {
        var minScore = 101;
        var minId = '';
        for (final s in computedScores.values) {
          if (s.score < minScore) {
            minScore = s.score;
            minId = s.skillId;
          }
        }
        if (minScore >= 80) {
          resolvedWeakest = '';
        } else if (resolvedWeakest.isEmpty) {
          resolvedWeakest = minId;
        }
      }
      result = AssessmentResult(
        assessmentId: completed.attemptId,
        courseId: courseId,
        submissions: reviewSubmissions,
        computedScores: computedScores,
        weakestSkillId: resolvedWeakest,
        overallScore: overallScore,
        cefrLevel: cefrLevel,
        assessedCefr: assessedCefr,
        unlockedCefrFloor: unlockedCefrFloor,
        timestamp: completed.completedAt.millisecondsSinceEpoch,
        review: completed.review,
      );
      final activeCourse = ref.read(courseStateNotifierProvider).activeCourse;
      if (activeCourse == null || activeCourse.id == courseId) {
        await ref
            .read(roadmapStateNotifierProvider.notifier)
            .loadRoadmap(courseId);
        if (!isCurrent()) return;
      }
    }
    state = PlacementState(
      courseId: courseId,
      allQuestions: const [],
      history: const [],
      submissions: result?.submissions ?? const [],
      sessionId: session.id,
      currentQuestion: session.question,
      questionNumber: session.questionNumber,
      totalQuestionsToAsk: session.totalQuestions,
      result: result,
      hasLoaded: true,
      canRetake: session.canRetake,
      notice: session.wasReset
          ? ((ref.read(appSettingsProvider).localeCode == 'ru' ||
                    _isRuPlatformLocale())
                ? 'Вопросы обновлены или срок сессии истёк. Диагностика началась заново.'
                : 'Savollar yangilandi yoki sessiya muddati tugadi. Diagnostika boshidan boshlandi.')
          : null,
    );
  }

  void clearNotice() {
    if (state.notice != null) {
      state = state.copyWith(clearNotice: true);
    }
  }

  Future<bool> submitAnswer(
    int selectedIndex, {
    bool bypassRateLimit = false,
  }) async {
    if (_isLoggedOutRemote) return false;
    final currentQ = state.currentQuestion;
    if (currentQ == null || state.isSubmitting) return false;

    // Rate limiting: prevent rapid-fire submission abuse on intermediate steps,
    // while never silently dropping a confirmed final submission.
    final now = DateTime.now();
    final isFinalStep = state.questionNumber >= state.totalQuestionsToAsk;
    if (!bypassRateLimit &&
        !isFinalStep &&
        state.sessionId == null &&
        state.lastSubmittedAt != null &&
        now.difference(state.lastSubmittedAt!).inMilliseconds < 800) {
      final localeCode = ref.read(appSettingsProvider).localeCode;
      state = state.copyWith(
        notice: AppStrings.forCode(localeCode).placementFastTapNotice,
      );
      return false;
    }

    // Input validation: selectedIndex must be within options range
    if (selectedIndex < 0 ||
        (currentQ.options.isNotEmpty &&
            selectedIndex >= currentQ.options.length)) {
      return false;
    }

    final request = _request;
    final courseId = state.courseId;
    bool isCurrent() => mounted && identical(_request, request);
    final sessionId = state.sessionId;
    state = state.copyWith(isSubmitting: true, clearNotice: true);
    final learnerRepository = ref.read(learnerRepositoryProvider);
    if (sessionId != null) {
      try {
        final session = await learnerRepository.advancePlacement(
          courseId,
          sessionId: sessionId,
          questionId: currentQ.id,
          selectedIndex: selectedIndex,
        );
        if (!isCurrent()) return false;
        await _applySession(courseId, session, isCurrent);
        return isCurrent() && session.result != null;
      } catch (_) {
        if (isCurrent()) state = state.copyWith(isSubmitting: false);
        rethrow;
      }
    }
    late final PlacementAnswerEvaluation evaluation;
    try {
      evaluation = await learnerRepository.evaluatePlacementAnswer(
        courseId: state.courseId,
        questionId: currentQ.id,
        selectedIndex: selectedIndex,
      );
    } catch (_) {
      if (isCurrent()) state = state.copyWith(isSubmitting: false);
      rethrow;
    }
    if (!isCurrent()) return false;
    final isCorrect = evaluation.isCorrect;

    final elapsed = state.questionStartedAt != null
        ? now.difference(state.questionStartedAt!).inSeconds
        : 5;
    final timeSpentSeconds = elapsed.clamp(1, 600);

    final historyItem = AnswerHistoryItem(
      questionId: currentQ.id,
      skillId: currentQ.skillId,
      difficulty: currentQ.difficulty,
      isCorrect: isCorrect,
    );

    final submission = QuestionAnswerSubmission(
      questionId: currentQ.id,
      selectedIndex: selectedIndex,
      isCorrect: isCorrect,
      timeSpentSeconds: timeSpentSeconds,
    );

    final updatedHistory = List<AnswerHistoryItem>.from(state.history)
      ..add(historyItem);
    final updatedSubmissions = List<QuestionAnswerSubmission>.from(
      state.submissions,
    )..add(submission);

    final targetSkills = state.allQuestions
        .map((q) => q.skillId)
        .toSet()
        .toList();

    final nextQ = AdaptiveQuestionSelector.getNextQuestion(
      state.allQuestions,
      targetSkills,
      updatedHistory,
      2,
    );

    final isDone =
        nextQ == null || state.questionNumber >= state.totalQuestionsToAsk;

    if (isDone) {
      final submitUseCase = ref.read(submitPlacementTestUseCaseProvider);
      late final AssessmentResult result;
      try {
        result = await submitUseCase.execute(
          courseId,
          updatedSubmissions,
        );
      } catch (_) {
        if (isCurrent()) {
          state = state.copyWith(isSubmitting: false);
        }
        rethrow;
      }
      if (!isCurrent()) return false;

      await ref
          .read(learnerStateNotifierProvider.notifier)
          .loadProfile(isCurrent: isCurrent);
      if (!isCurrent()) return false;
      final activeCourse = ref.read(courseStateNotifierProvider).activeCourse;
      if (activeCourse == null || activeCourse.id == courseId) {
        await ref
            .read(roadmapStateNotifierProvider.notifier)
            .loadRoadmap(courseId);
        if (!isCurrent()) return false;
      }

      state = state.copyWith(
        history: updatedHistory,
        submissions: updatedSubmissions,
        clearCurrentQuestion: true,
        isSubmitting: false,
        result: result,
        canRetake: true,
        lastSubmittedAt: DateTime.now(),
        clearNotice: true,
      );

      return true;
    } else {
      state = state.copyWith(
        history: updatedHistory,
        submissions: updatedSubmissions,
        currentQuestion: nextQ,
        questionNumber: state.questionNumber + 1,
        isSubmitting: false,
        questionStartedAt: DateTime.now(),
        lastSubmittedAt: now,
        clearNotice: true,
      );
      return false;
    }
  }
}

final placementStateNotifierProvider =
    StateNotifierProvider<PlacementStateNotifier, PlacementState>((ref) {
      final scope = ref.watch(authSessionUserIdProvider);
      return PlacementStateNotifier(ref, sessionScope: scope);
    });
