import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:supabase_flutter/supabase_flutter.dart' show SignOutScope;
import '../core/audio/lesson_audio_controller.dart';
import '../core/auth/account_deletion_service.dart';
import '../core/auth/auth_error_message.dart';
import '../core/auth/demo_session.dart';
import '../core/config/supabase_config.dart';
import '../core/l10n/app_strings.dart';
import '../core/services/external_links_service.dart';
import '../core/storage/local_storage_service.dart';
import '../data/repositories/supabase_course_repository.dart';
import '../data/repositories/supabase_lesson_repository.dart';
import '../data/services/group_assignments_service.dart';
import '../domain/entities/group_assignment.dart';
import '../domain/repositories/i_course_repository.dart';
import '../domain/repositories/i_learner_repository.dart';
import '../domain/repositories/i_lesson_repository.dart';
import '../domain/usecases/select_course_use_case.dart';
import '../domain/usecases/submit_placement_test_use_case.dart';
import '../domain/usecases/get_knowledge_map_use_case.dart';
import '../domain/usecases/get_roadmap_use_case.dart';
import '../domain/usecases/start_lesson_use_case.dart';
import '../domain/usecases/submit_lesson_answer_use_case.dart';
import '../domain/usecases/submit_reinforcement_use_case.dart';
import '../domain/usecases/reset_demo_use_case.dart';
import '../domain/entities/course.dart';
import '../domain/entities/skill.dart';
import '../domain/entities/skill_score.dart';
import '../domain/personalization/skill_scoring_engine.dart';
import '../domain/entities/learner_profile.dart';
import '../domain/entities/placement_session.dart';
import '../domain/entities/question.dart';
import '../domain/entities/learning_path_node.dart';
import '../domain/entities/lesson.dart';
import '../domain/assessment/tys_scoring.dart';
import '../domain/personalization/adaptive_question_selector.dart';
import '../domain/personalization/learning_start.dart';

import '../data/datasources/placement_metadata.g.dart';
import '../domain/placement/placement_difficulty.dart';
import '../domain/placement/placement_result_scoring.dart';
import '../domain/placement/placement_rpc_mapping.dart';
import '../data/services/i_ai_tutor_service.dart';
import '../data/services/demo_ai_tutor_service.dart';
import '../data/services/supabase_ai_tutor_service.dart';
import '../data/repositories/supabase_learner_repository.dart';
import '../data/device_sessions_service.dart';
import '../features/lesson/reading_position.dart';
import '../features/notifications/notification_feed.dart';

// --- App Storage & Settings ---
final localStorageServiceProvider = Provider<LocalStorageService>(
  (ref) => LocalStorageService(),
);

final deviceSessionsServiceProvider = Provider<IDeviceSessionsService>(
  (ref) => DeviceSessionsService(SupabaseConfig.client),
);

class AppSettingsState {
  final String localeCode;
  final ThemeMode themeMode;
  final bool productTourCompleted;

  const AppSettingsState({
    this.localeCode = 'uz',
    this.themeMode = ThemeMode.system,
    this.productTourCompleted = false,
  });

  Locale get locale => Locale(AppStrings.normalizeLocaleCode(localeCode));

  AppSettingsState copyWith({
    String? localeCode,
    ThemeMode? themeMode,
    bool? productTourCompleted,
  }) {
    return AppSettingsState(
      localeCode: localeCode ?? this.localeCode,
      themeMode: themeMode ?? this.themeMode,
      productTourCompleted: productTourCompleted ?? this.productTourCompleted,
    );
  }
}

final initialAppSettingsProvider = Provider<AppSettingsState?>((ref) => null);

class AppSettingsNotifier extends StateNotifier<AppSettingsState> {
  final LocalStorageService _storage;
  bool _localeMutated = false;
  bool _themeModeMutated = false;
  bool _tourMutated = false;
  int _localeWriteSeq = 0;
  int _themeModeWriteSeq = 0;
  int _tourWriteSeq = 0;
  String _latestLocaleCode = 'uz';
  ThemeMode _latestThemeMode = ThemeMode.system;
  bool _latestTourCompleted = false;

  AppSettingsNotifier(this._storage, {AppSettingsState? initial})
    : super(initial ?? const AppSettingsState()) {
    if (initial == null) {
      _hydrate();
    } else {
      _latestLocaleCode = AppStrings.normalizeLocaleCode(initial.localeCode);
      _latestThemeMode = initial.themeMode;
      _latestTourCompleted = initial.productTourCompleted;
      productTourCompleted.value = initial.productTourCompleted;
    }
  }

  Future<void> _hydrate() async {
    final localeCode = await _storage.getLocaleCode();
    final themeMode = await _storage.getThemeMode();
    final tourDone = await _storage.getProductTourCompleted();
    if (!mounted) return;
    if (!_localeMutated) _latestLocaleCode = localeCode;
    if (!_themeModeMutated) _latestThemeMode = themeMode;
    if (!_tourMutated) {
      _latestTourCompleted = tourDone;
      productTourCompleted.value = tourDone;
    }
    state = state.copyWith(
      localeCode: _localeMutated ? null : localeCode,
      themeMode: _themeModeMutated ? null : themeMode,
      productTourCompleted: _tourMutated ? null : tourDone,
    );
  }

  Future<void> setLocale(String code) async {
    _localeMutated = true;
    final normalized = AppStrings.normalizeLocaleCode(code);
    _latestLocaleCode = normalized;
    var targetSeq = ++_localeWriteSeq;
    var targetValue = normalized;
    // Kick off persistence before notifying listeners so subscribers (e.g.
    // NativeNotifications.refresh) immediately observe the updated locale.
    final firstWrite = _storage.setLocaleCode(targetValue);
    state = state.copyWith(localeCode: normalized);
    await firstWrite;
    while (targetSeq != _localeWriteSeq) {
      targetSeq = _localeWriteSeq;
      targetValue = _latestLocaleCode;
      await _storage.setLocaleCode(targetValue);
    }
  }

  Future<void> setThemeMode(ThemeMode mode) async {
    _themeModeMutated = true;
    _latestThemeMode = mode;
    var targetSeq = ++_themeModeWriteSeq;
    var targetValue = mode;
    state = state.copyWith(themeMode: mode);
    while (true) {
      await _storage.setThemeMode(targetValue);
      if (targetSeq == _themeModeWriteSeq) break;
      targetSeq = _themeModeWriteSeq;
      targetValue = _latestThemeMode;
    }
  }

  Future<void> _setProductTourCompleted(bool completed) async {
    _tourMutated = true;
    _latestTourCompleted = completed;
    var targetSeq = ++_tourWriteSeq;
    var targetValue = completed;
    state = state.copyWith(productTourCompleted: completed);
    productTourCompleted.value = completed;
    while (true) {
      await _storage.setProductTourCompleted(targetValue);
      if (targetSeq == _tourWriteSeq) break;
      targetSeq = _tourWriteSeq;
      targetValue = _latestTourCompleted;
    }
  }

  Future<void> completeProductTour() => _setProductTourCompleted(true);

  Future<void> resetProductTour() => _setProductTourCompleted(false);
}

final appSettingsProvider =
    StateNotifierProvider<AppSettingsNotifier, AppSettingsState>((ref) {
      final storage = ref.watch(localStorageServiceProvider);
      final initial = ref.watch(initialAppSettingsProvider);
      return AppSettingsNotifier(storage, initial: initial);
    });

// --- Singleton Service & Repository Providers ---
final aiTutorServiceProvider = Provider<IAITutorService>((ref) {
  if (SupabaseConfig.kIncludeInMemoryBanks &&
      !SupabaseConfig.hasRemoteConfiguration) {
    return DemoAITutorService();
  }
  return SupabaseAITutorService();
});
final courseRepositoryProvider = Provider<ICourseRepository>(
  (ref) => SupabaseCourseRepository(),
);
final lessonRepositoryProvider = Provider<ILessonRepository>(
  (ref) => SupabaseLessonRepository(),
);
final learnerRepositoryProvider = Provider<ILearnerRepository>(
  (ref) => SupabaseLearnerRepository(
    storage: ref.watch(localStorageServiceProvider),
  ),
);
final notificationFeedServiceProvider = Provider<INotificationFeedService>(
  (ref) => const SupabaseNotificationFeedService(),
);
final accountDeletionServiceProvider = Provider<AccountDeletionService>(
  (ref) => const SupabaseAccountDeletionService(),
);
final signedInAccountProvider =
    Provider.autoDispose<({String id, String? email, String? phone})?>((ref) {
      void onDemoChanged() => ref.invalidateSelf();
      demoSessionActive.addListener(onDemoChanged);
      final authSub = SupabaseConfig.client?.auth.onAuthStateChange.listen(
        (_) => ref.invalidateSelf(),
      );
      ref.onDispose(() {
        demoSessionActive.removeListener(onDemoChanged);
        if (authSub != null) unawaited(authSub.cancel());
      });
      if (demoSessionActive.value) return null;
      final user = SupabaseConfig.client?.auth.currentUser;
      if (user == null) return null;
      return (id: user.id, email: user.email, phone: user.phone);
    });
final externalLinksServiceProvider = Provider<ExternalLinksService>(
  (ref) => const ExternalLinksService(),
);
final groupAssignmentsServiceProvider = Provider<IGroupAssignmentsService>(
  (ref) => const SupabaseGroupAssignmentsService(),
);
final studentGroupAssignmentsProvider =
    FutureProvider<List<GroupAssignment>>((ref) {
      return ref
          .watch(groupAssignmentsServiceProvider)
          .listStudentAssignments();
    });
final notificationFeedNotifierProvider =
    StateNotifierProvider<NotificationFeedNotifier, NotificationFeedState>(
      (ref) => NotificationFeedNotifier(
        ref.watch(notificationFeedServiceProvider),
      ),
    );

bool _isFlutterTestBinding() => WidgetsBinding.instance.runtimeType
    .toString()
    .contains('TestWidgetsFlutterBinding');

bool _isRuPlatformLocale() {
  try {
    return WidgetsBinding.instance.platformDispatcher.locale.languageCode ==
        'ru';
  } catch (_) {
    return false;
  }
}

String _resolveEffectiveLocaleCode(Ref ref, [String? explicit]) {
  if (explicit == 'ru' || explicit == 'en' || explicit == 'uz') {
    return explicit!;
  }
  final configured = ref.read(appSettingsProvider).localeCode;
  if (configured == 'ru' || configured == 'en') return configured;
  return _isRuPlatformLocale() ? 'ru' : 'uz';
}

AppStrings _resolveAppStrings(Ref ref, [String? explicit]) =>
    AppStrings.forCode(_resolveEffectiveLocaleCode(ref, explicit));

bool _isIntegratedEnglishLesson(Lesson lesson) {
  if (lesson.courseId != 'course_eng_01') return false;
  if (lesson.skillDomain == 'integrated' ||
      lesson.communicativeFocus == 'exit_assessment' ||
      lesson.communicativeFocus == 'checkpoint' ||
      lesson.id.contains('_checkpoint') ||
      lesson.id.contains('_exit')) {
    return true;
  }
  final lessonSkills = <String>{
    lesson.skillId,
    for (final step in lesson.steps)
      if (step.interactiveQuestion != null) step.interactiveQuestion!.skillId,
    lesson.reinforcementExercise.skillId,
    if (lesson.alternateExercise != null) lesson.alternateExercise!.skillId,
  };
  return lessonSkills.length > 1 &&
      lessonSkills.every((skill) => skill.startsWith('skill_eng_'));
}

final lessonAudioControllerFactoryProvider =
    Provider<LessonAudioController Function()>((ref) {
      if (_isFlutterTestBinding()) {
        return () => FakeLessonAudioController();
      }
      return () => JustAudioLessonController();
    });

// --- UseCase Providers ---
final selectCourseUseCaseProvider = Provider(
  (ref) => SelectCourseUseCase(
    ref.watch(courseRepositoryProvider),
    ref.watch(learnerRepositoryProvider),
  ),
);

final submitPlacementTestUseCaseProvider = Provider(
  (ref) => SubmitPlacementTestUseCase(
    ref.watch(courseRepositoryProvider),
    ref.watch(learnerRepositoryProvider),
  ),
);

final getKnowledgeMapUseCaseProvider = Provider(
  (ref) => GetKnowledgeMapUseCase(
    ref.watch(courseRepositoryProvider),
    ref.watch(learnerRepositoryProvider),
  ),
);

final getRoadmapUseCaseProvider = Provider(
  (ref) => GetRoadmapUseCase(
    ref.watch(lessonRepositoryProvider),
    ref.watch(learnerRepositoryProvider),
  ),
);

final startLessonUseCaseProvider = Provider(
  (ref) => StartLessonUseCase(ref.watch(lessonRepositoryProvider)),
);

final submitLessonAnswerUseCaseProvider = Provider(
  (ref) => SubmitLessonAnswerUseCase(ref.watch(learnerRepositoryProvider)),
);

final submitReinforcementUseCaseProvider = Provider(
  (ref) => SubmitReinforcementUseCase(
    ref.watch(learnerRepositoryProvider),
    ref.watch(lessonRepositoryProvider),
  ),
);

final resetDemoUseCaseProvider = Provider(
  (ref) => ResetDemoUseCase(ref.watch(learnerRepositoryProvider)),
);

// --- State Notifiers ---

// 1. Learner Profile Notifier
class LearnerStateNotifier extends StateNotifier<AsyncValue<LearnerProfile>> {
  final Ref ref;
  int _loadGeneration = 0;

  LearnerStateNotifier(this.ref) : super(const AsyncValue.loading()) {
    loadProfile();
  }

  // Session-triggered refreshes must not publish after that session is replaced.
  Future<void> loadProfile({bool Function()? isCurrent}) async {
    final generation = ++_loadGeneration;
    try {
      final repo = ref.read(learnerRepositoryProvider);
      final profile = await repo.getProfile();
      if (!mounted ||
          generation != _loadGeneration ||
          isCurrent?.call() == false) {
        return;
      }
      if (profile.isSuspended) {
        throw AccountSuspendedException(reason: profile.statusReason);
      }
      state = AsyncValue.data(profile);
      _syncHasStartedCourse(profile);
    } on AccountSuspendedException catch (e, st) {
      if (!mounted ||
          generation != _loadGeneration ||
          isCurrent?.call() == false) {
        return;
      }
      final localeCode = _resolveEffectiveLocaleCode(ref);
      suspendedAccountNotice.value = suspendedAccountMessage(
        localeCode: localeCode,
      );
      try {
        await SupabaseConfig.client?.auth.signOut(scope: SignOutScope.local);
      } catch (_) {}
      state = AsyncValue.error(e, st);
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

  Future<UsernameAvailability> checkUsernameAvailability(String username) {
    return ref
        .read(learnerRepositoryProvider)
        .checkUsernameAvailability(username);
  }

  Future<void> updatePersonalDetails({
    required String firstName,
    required String lastName,
    required String username,
  }) async {
    final first = firstName.trim();
    final handle = normalizeProfileUsername(username);
    if (first.isEmpty) throw ArgumentError.value(firstName, 'firstName');
    final repo = ref.read(learnerRepositoryProvider);
    final current = state.valueOrNull ?? await repo.getProfile();
    final existingHandle = normalizeProfileUsername(current.username);
    final hasExistingUsername = existingHandle.isNotEmpty;
    final usernameRequired =
        hasExistingUsername || SupabaseConfig.hasRemoteConfiguration;
    if (handle.isEmpty) {
      if (usernameRequired) {
        throw const UsernameRequiredException();
      }
    } else if (handle != existingHandle) {
      final problem = validateProfileUsername(handle);
      if (problem == UsernameProblem.invalid) {
        throw const UsernameInvalidException();
      }
      if (problem == UsernameProblem.reserved) {
        throw const UsernameReservedException();
      }
    }
    final nextProfile = handle.isEmpty
        ? current.copyWith(name: first, lastName: lastName.trim())
        : current.copyWith(
            name: first,
            lastName: lastName.trim(),
            username: handle,
          );
    final saved = await repo.updateProfile(
      nextProfile,
      fields: const {LearnerProfileField.personalDetails},
    );
    if (!mounted) return;
    ++_loadGeneration;
    state = AsyncValue.data(saved);
    _syncHasStartedCourse(saved);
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
      ref.invalidate(courseStateNotifierProvider);
      ref.invalidate(roadmapStateNotifierProvider);
      ref.invalidate(placementStateNotifierProvider);
      ref.invalidate(lessonSessionNotifierProvider);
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
    final current = await repo.getProfile();
    await repo.updateProfile(
      current.copyWith(
        selectedCourseId: course.id,
        xp: current.xp < 120 ? 120 : current.xp,
        streakDays: current.streakDays < 3 ? 3 : current.streakDays,
      ),
    );
    await loadProfile();
    await ref
        .read(roadmapStateNotifierProvider.notifier)
        .loadRoadmap(course.id);
  }

  Future<void> recordFlashcardReview({
    required String courseId,
    required String cardId,
    required bool remembered,
  }) async {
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
      return LearnerStateNotifier(ref);
    });

// 2. Course State Notifier
class CourseState {
  final List<Course> courses;
  final Course? activeCourse;
  final List<Skill> activeSkills;
  final bool isLoading;
  final String? error;

  const CourseState({
    required this.courses,
    this.activeCourse,
    required this.activeSkills,
    this.isLoading = false,
    this.error,
  });

  CourseState copyWith({
    List<Course>? courses,
    Course? activeCourse,
    List<Skill>? activeSkills,
    bool? isLoading,
    String? error,
  }) {
    return CourseState(
      courses: courses ?? this.courses,
      activeCourse: activeCourse ?? this.activeCourse,
      activeSkills: activeSkills ?? this.activeSkills,
      isLoading: isLoading ?? this.isLoading,
      error: error,
    );
  }
}

class CourseStateNotifier extends StateNotifier<CourseState> {
  final Ref ref;
  int _initGeneration = 0;
  Future<void>? _initFuture;
  bool _isSelecting = false;

  CourseStateNotifier(this.ref)
    : super(const CourseState(courses: [], activeSkills: [], isLoading: true)) {
    init();
  }

  Future<void> init() {
    final generation = ++_initGeneration;
    late final Future<void> future;
    future = _runInit(generation).whenComplete(() {
      if (identical(_initFuture, future)) {
        _initFuture = null;
      }
    });
    _initFuture = future;
    return future;
  }

  Future<void> _runInit(int generation) async {
    state = state.copyWith(isLoading: true);
    try {
      final courseRepo = ref.read(courseRepositoryProvider);
      final allCourses = await courseRepo.getAllCourses();
      if (!mounted || generation != _initGeneration) return;

      // Restore the persisted course selection (server/local profile truth)
      // instead of always resetting to courses[0].
      final learnerRepo = ref.read(learnerRepositoryProvider);
      final profile = await learnerRepo.getProfile();
      if (!mounted || generation != _initGeneration) return;
      final selectedId = profile.selectedCourseId;
      final active = selectedId.isEmpty
          ? null
          : allCourses.where((c) => c.id == selectedId).firstOrNull;

      List<Skill> skills = [];
      if (active != null) {
        skills = await courseRepo.getSkillsByCourseId(active.id);
        if (!mounted || generation != _initGeneration) return;
      }

      state = CourseState(
        courses: allCourses,
        activeCourse: active,
        activeSkills: skills,
        isLoading: false,
      );
      activeSessionHasStartedCourse.value = allCourses.any(
        (c) => hasStartedCourse(c, profile),
      );

      if (active != null) {
        ref.read(roadmapStateNotifierProvider.notifier).loadRoadmap(active.id);
      }
    } catch (_) {
      if (!mounted || generation != _initGeneration) return;
      state = state.copyWith(
        isLoading: false,
        error: _resolveAppStrings(ref).courseLoadError,
      );
    }
  }

  Future<void> selectCourse(String courseId) async {
    if (!mounted || _isSelecting) return;
    _isSelecting = true;
    try {
      final pendingInit = _initFuture;
      if (pendingInit != null) {
        await pendingInit;
        if (!mounted) return;
      }
      state = state.copyWith(isLoading: true);
      final courseRepo = ref.read(courseRepositoryProvider);
      final skills = await courseRepo.getSkillsByCourseId(courseId);
      if (!mounted) return;
      final selectUseCase = ref.read(selectCourseUseCaseProvider);
      final course = await selectUseCase.execute(courseId);
      if (!mounted) return;
      await ref.read(learnerStateNotifierProvider.notifier).loadProfile();
      if (!mounted) return;

      state = state.copyWith(
        activeCourse: course,
        activeSkills: skills,
        isLoading: false,
      );

      ref.read(roadmapStateNotifierProvider.notifier).loadRoadmap(course.id);
    } catch (_) {
      if (!mounted) return;
      state = state.copyWith(
        isLoading: false,
        error: _resolveAppStrings(ref).courseSelectError,
      );
    } finally {
      _isSelecting = false;
    }
  }
}

final courseStateNotifierProvider =
    StateNotifierProvider<CourseStateNotifier, CourseState>((ref) {
      return CourseStateNotifier(ref);
    });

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
    );
  }
}

class PlacementStateNotifier extends StateNotifier<PlacementState> {
  final Ref ref;
  Object _request = Object();

  PlacementStateNotifier(this.ref)
    : super(
        const PlacementState(
          courseId: '',
          allQuestions: [],
          history: [],
          submissions: [],
        ),
      );

  Future<void> loadQuestions(String courseId, {bool restart = false}) async {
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
      } catch (_) {
        if (isCurrent()) state = state.copyWith(hasLoaded: true);
      }
      return;
    }

    late final List<Question> allQuestions;
    try {
      allQuestions = await ref
          .read(courseRepositoryProvider)
          .getPlacementQuestions(courseId);
    } catch (_) {
      if (isCurrent()) state = state.copyWith(hasLoaded: true);
      return;
    }
    if (!isCurrent()) return;
    if (allQuestions.any((question) => question.difficulty == null)) {
      state = state.copyWith(
        hasLoaded: true,
        notice: _resolveAppStrings(ref).pick(
          uz: 'Savol qiyinlik darajasi aniqlanmadi. Sessiyani qayta yuklang.',
          ru: 'Не удалось определить сложность вопроса. Перезагрузите сессию.',
          en: 'Could not determine question difficulty. Please reload the session.',
        ),
      );
      return;
    }
    final targetSkills = allQuestions.map((q) => q.skillId).toSet().toList();
    final perSkill = AdaptiveQuestionSelector.placementQuestionsPerSkill(
      courseId,
    );
    final total = targetSkills.fold<int>(
      0,
      (sum, skill) =>
          sum +
          allQuestions.where((q) => q.skillId == skill).take(perSkill).length,
    );

    final firstQ =
        AdaptiveQuestionSelector.getNextQuestion(
          allQuestions,
          targetSkills,
          [],
          perSkill,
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
      var localBank = const <Question>[];
      try {
        localBank = await ref
            .read(courseRepositoryProvider)
            .getPlacementQuestions(courseId);
      } catch (_) {
        localBank = const [];
      }
      if (!isCurrent()) return;
      if (localBank.isEmpty) {
        localBank = placementMetadataByCourse[courseId] ?? const [];
      }
      final scored = PlacementResultScoring.fromReview(
        courseId: courseId,
        reviews: completed.review,
        localBank: localBank,
        historicalScores: profile?.scoresByCourse[courseId] ?? const {},
        completedNodeIds: profile?.completedNodeIds ?? const [],
      );
      result = AssessmentResult(
        assessmentId: completed.attemptId,
        courseId: courseId,
        submissions: scored.submissions,
        computedScores: scored.computedScores,
        weakestSkillId: completed.weakestSkillId,
        overallScore: scored.overallScore,
        cefrLevel: scored.cefrLevel,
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
    var currentQuestion = session.question;
    if (currentQuestion != null) {
      Question? localMatch;
      try {
        final bank = await ref
            .read(courseRepositoryProvider)
            .getPlacementQuestions(courseId);
        for (final question in bank) {
          if (question.id == currentQuestion.id) {
            localMatch = question;
            break;
          }
        }
      } catch (_) {
        localMatch = null;
      }
      if (localMatch == null) {
        for (final question
            in placementMetadataByCourse[courseId] ?? const <Question>[]) {
          if (question.id == currentQuestion.id) {
            localMatch = question;
            break;
          }
        }
      }
      final resolvedDifficulty = PlacementRpcMapping.readDifficulty(
            resolvePlacementDifficulty(
              currentQuestion.difficulty?.name,
              localMatch?.difficulty?.name,
            ),
          );
      if (session.result == null && resolvedDifficulty == null) {
        state = PlacementState(
          courseId: courseId,
          allQuestions: const [],
          history: const [],
          submissions: const [],
          sessionId: session.id,
          currentQuestion: null,
          questionNumber: session.questionNumber,
          totalQuestionsToAsk: session.totalQuestions,
          hasLoaded: true,
          canRetake: session.canRetake,
          notice: _resolveAppStrings(ref).pick(
            uz: 'Savol qiyinlik darajasi aniqlanmadi. Sessiyani qayta yuklang.',
            ru: 'Не удалось определить сложность вопроса. Перезагрузите сессию.',
            en: 'Could not determine question difficulty. Please reload the session.',
          ),
        );
        return;
      }
      currentQuestion = currentQuestion.copyWith(
        skillId: localMatch == null
            ? currentQuestion.skillId
            : (PlacementRpcMapping.readSkillId(currentQuestion.skillId) ??
                localMatch.skillId),
        cefrLevel: localMatch == null
            ? currentQuestion.cefrLevel
            : (PlacementRpcMapping.readCefr(currentQuestion.cefrLevel) ??
                localMatch.cefrLevel),
        difficulty: resolvedDifficulty ?? currentQuestion.difficulty,
      );
    }
    state = PlacementState(
      courseId: courseId,
      allQuestions: const [],
      history: const [],
      submissions: result?.submissions ?? const [],
      sessionId: session.id,
      currentQuestion: currentQuestion,
      questionNumber: session.questionNumber,
      totalQuestionsToAsk: session.totalQuestions,
      result: result,
      hasLoaded: true,
      canRetake: session.canRetake,
      notice: session.wasReset
          ? _resolveAppStrings(ref).pick(
              uz: 'Savollar yangilandi yoki sessiya muddati tugadi. Diagnostika boşidan boşlandi.',
              ru: 'Вопросы обновлены или срок сессии истёк. Диагностика началась заново.',
              en: 'Questions were updated or the session expired. The diagnostic restarted.',
            )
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
    final currentQ = state.currentQuestion;
    if (currentQ == null || state.isSubmitting) return false;
    if (currentQ.difficulty == null) {
      state = state.copyWith(
        notice: _resolveAppStrings(ref).pick(
          uz: 'Savol qiyinlik darajasi aniqlanmadi. Sessiyani qayta yuklang.',
          ru: 'Не удалось определить сложность вопроса. Перезагрузите сессию.',
          en: 'Could not determine question difficulty. Please reload the session.',
        ),
      );
      return false;
    }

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
      difficulty: currentQ.difficulty!,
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
      AdaptiveQuestionSelector.placementQuestionsPerSkill(courseId),
    );

    final isDone =
        nextQ == null || state.questionNumber >= state.totalQuestionsToAsk;

    if (isDone) {
      final submitUseCase = ref.read(submitPlacementTestUseCaseProvider);
      late final AssessmentResult result;
      try {
        result = await submitUseCase.execute(courseId, updatedSubmissions);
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
      return PlacementStateNotifier(ref);
    });

// 4. Roadmap State Notifier
class RoadmapStateNotifier extends StateNotifier<AsyncValue<LearningPath>> {
  final Ref ref;
  int _loadGeneration = 0;

  RoadmapStateNotifier(this.ref) : super(const AsyncValue.loading());

  Future<void> loadRoadmap(String courseId) async {
    final generation = ++_loadGeneration;
    state = const AsyncValue.loading();
    try {
      final roadmapUseCase = ref.read(getRoadmapUseCaseProvider);
      final path = await roadmapUseCase.execute(courseId);
      if (!mounted || generation != _loadGeneration) return;
      state = AsyncValue.data(path);
    } catch (e, st) {
      if (!mounted || generation != _loadGeneration) return;
      state = AsyncValue.error(e, st);
    }
  }

  void updateRoadmapDirect(LearningPath path) {
    _loadGeneration++;
    state = AsyncValue.data(path);
  }
}

final roadmapStateNotifierProvider =
    StateNotifierProvider<RoadmapStateNotifier, AsyncValue<LearningPath>>((
      ref,
    ) {
      return RoadmapStateNotifier(ref);
    });

// 5. Lesson State Notifier
class SelfAssessmentSnapshot {
  final int words;
  final int checked;
  final int total;
  final Set<String> checkedIds;

  const SelfAssessmentSnapshot({
    this.words = 0,
    this.checked = 0,
    this.total = 0,
    this.checkedIds = const {},
  });
}

enum VariantRequestStatus { idle, loading, exhausted, error }

class LessonSessionState {
  final Lesson? lesson;
  final bool isLoading;
  final bool isCompleted;
  final bool demoAccessRequired;
  final int currentStepIndex;
  final int? selectedOptionIndex;
  final String textAnswer;
  final Map<String, String> selectedMatchPairs;
  final String? activeMatchLeftId;
  final List<String> selectedOrderTokens;
  final Set<String> checkedRubricIds;
  final Map<String, SelfAssessmentSnapshot> selfAssessmentByQuestionId;
  final Set<String> completedComputerActivityStepIds;
  final LessonAnswerResult? answerResult;
  final Map<String, int> consecutiveMistakesBySkill;
  final Map<String, int> consecutiveMistakesByQuestion;
  final Map<String, String> variantBaseByQuestionId;
  final Map<String, int> variantAttemptCountByBase;
  final Set<String> needsVariantQuestionIds;
  final VariantRequestStatus variantStatus;
  final String? variantError;
  final bool isSubmittingAnswer;
  final bool showReinforcementSheet;
  final ReinforcementResult? reinforcementResult;
  final String? answerError;
  final String? lessonError;

  const LessonSessionState({
    this.lesson,
    this.isLoading = false,
    this.isCompleted = false,
    this.demoAccessRequired = false,
    this.currentStepIndex = 0,
    this.selectedOptionIndex,
    this.textAnswer = '',
    this.selectedMatchPairs = const {},
    this.activeMatchLeftId,
    this.selectedOrderTokens = const [],
    this.checkedRubricIds = const {},
    this.selfAssessmentByQuestionId = const {},
    this.completedComputerActivityStepIds = const {},
    this.answerResult,
    this.consecutiveMistakesBySkill = const {},
    this.consecutiveMistakesByQuestion = const {},
    this.variantBaseByQuestionId = const {},
    this.variantAttemptCountByBase = const {},
    this.needsVariantQuestionIds = const {},
    this.variantStatus = VariantRequestStatus.idle,
    this.variantError,
    this.isSubmittingAnswer = false,
    this.showReinforcementSheet = false,
    this.reinforcementResult,
    this.answerError,
    this.lessonError,
  });

  LessonSessionState copyWith({
    Lesson? lesson,
    bool? isLoading,
    bool? isCompleted,
    bool? demoAccessRequired,
    int? currentStepIndex,
    int? selectedOptionIndex,
    String? textAnswer,
    Map<String, String>? selectedMatchPairs,
    String? activeMatchLeftId,
    List<String>? selectedOrderTokens,
    Set<String>? checkedRubricIds,
    Map<String, SelfAssessmentSnapshot>? selfAssessmentByQuestionId,
    Set<String>? completedComputerActivityStepIds,
    LessonAnswerResult? answerResult,
    Map<String, int>? consecutiveMistakesBySkill,
    Map<String, int>? consecutiveMistakesByQuestion,
    Map<String, String>? variantBaseByQuestionId,
    Map<String, int>? variantAttemptCountByBase,
    Set<String>? needsVariantQuestionIds,
    VariantRequestStatus? variantStatus,
    String? variantError,
    bool? isSubmittingAnswer,
    bool? showReinforcementSheet,
    ReinforcementResult? reinforcementResult,
    String? answerError,
    String? lessonError,
    bool clearAnswerResult = false,
    bool clearAnswerError = false,
    bool clearVariantError = false,
    bool clearSelectedOption = false,
    bool clearTextAnswer = false,
    bool clearRichExerciseState = false,
    bool clearActiveMatchLeftId = false,
    bool clearReinforcementResult = false,
  }) {
    return LessonSessionState(
      lesson: lesson ?? this.lesson,
      isLoading: isLoading ?? this.isLoading,
      isCompleted: isCompleted ?? this.isCompleted,
      demoAccessRequired: demoAccessRequired ?? this.demoAccessRequired,
      currentStepIndex: currentStepIndex ?? this.currentStepIndex,
      selectedOptionIndex: clearSelectedOption
          ? null
          : (selectedOptionIndex ?? this.selectedOptionIndex),
      textAnswer: clearTextAnswer ? '' : (textAnswer ?? this.textAnswer),
      selectedMatchPairs: clearRichExerciseState
          ? const {}
          : (selectedMatchPairs ?? this.selectedMatchPairs),
      activeMatchLeftId: (clearRichExerciseState || clearActiveMatchLeftId)
          ? null
          : (activeMatchLeftId ?? this.activeMatchLeftId),
      selectedOrderTokens: clearRichExerciseState
          ? const []
          : (selectedOrderTokens ?? this.selectedOrderTokens),
      checkedRubricIds: clearRichExerciseState
          ? const {}
          : (checkedRubricIds ?? this.checkedRubricIds),
      selfAssessmentByQuestionId:
          selfAssessmentByQuestionId ?? this.selfAssessmentByQuestionId,
      completedComputerActivityStepIds:
          completedComputerActivityStepIds ??
          this.completedComputerActivityStepIds,
      answerResult: clearAnswerResult
          ? null
          : (answerResult ?? this.answerResult),
      consecutiveMistakesBySkill:
          consecutiveMistakesBySkill ?? this.consecutiveMistakesBySkill,
      consecutiveMistakesByQuestion:
          consecutiveMistakesByQuestion ?? this.consecutiveMistakesByQuestion,
      variantBaseByQuestionId:
          variantBaseByQuestionId ?? this.variantBaseByQuestionId,
      variantAttemptCountByBase:
          variantAttemptCountByBase ?? this.variantAttemptCountByBase,
      needsVariantQuestionIds:
          needsVariantQuestionIds ?? this.needsVariantQuestionIds,
      variantStatus: variantStatus ?? this.variantStatus,
      variantError: clearVariantError
          ? null
          : (variantError ?? this.variantError),
      isSubmittingAnswer: isSubmittingAnswer ?? this.isSubmittingAnswer,
      showReinforcementSheet:
          showReinforcementSheet ?? this.showReinforcementSheet,
      reinforcementResult: clearReinforcementResult
          ? null
          : (reinforcementResult ?? this.reinforcementResult),
      answerError: clearAnswerError ? null : (answerError ?? this.answerError),
      lessonError: lessonError ?? this.lessonError,
    );
  }
}

class LessonSessionNotifier extends StateNotifier<LessonSessionState> {
  final Ref ref;
  int _lessonGeneration = 0;
  int _stepGeneration = 0;
  int _answerGeneration = 0;
  final Set<String> _passedQuestionIds = {};
  final Set<String> _attemptedQuestionIds = {};
  final Map<String, LessonAnswerResult> _pendingSubmittedResults = {};
  final Map<
    String,
    ({int session, String requestKey, Future<RequestQuestionVariantResult>? future})
  >
  _pendingVariantRequests = {};
  int _variantKeySeq = 0;
  ReinforcementResult? _completedReinforcement;
  String? _lastLessonId;

  int get sessionGeneration => _lessonGeneration;
  int get stepGeneration => _stepGeneration;
  Set<String> get passedQuestionIds =>
      Set<String>.unmodifiable(_passedQuestionIds);
  Set<String> get attemptedQuestionIds =>
      Set<String>.unmodifiable(_attemptedQuestionIds);

  LessonSessionNotifier(this.ref) : super(const LessonSessionState());

  String? get _accountId =>
      ref.read(learnerStateNotifierProvider).valueOrNull?.id;

  bool get _hasFullLessonUnlock =>
      ref.read(learnerStateNotifierProvider).valueOrNull?.hasFullLessonUnlock ??
      false;

  String _resolveLocale(String? uiLocale) =>
      _resolveEffectiveLocaleCode(ref, uiLocale);

  Future<void> startLesson(String lessonId, {String? uiLocale}) async {
    final generation = ++_lessonGeneration;
    _stepGeneration++;
    _answerGeneration++;
    _passedQuestionIds.clear();
    _attemptedQuestionIds.clear();
    _pendingSubmittedResults.clear();
    _pendingVariantRequests.clear();
    _completedReinforcement = null;
    _lastLessonId = lessonId;
    final resolvedLocale = _resolveLocale(uiLocale);
    state = const LessonSessionState(isLoading: true);
    final startUseCase = ref.read(startLessonUseCaseProvider);
    try {
      final lesson = await startUseCase.execute(lessonId);
      if (!mounted || generation != _lessonGeneration) return;
      if (demoSessionActive.value) {
        final allowed = await ref
            .read(localStorageServiceProvider)
            .reserveDemoLesson(lesson.id);
        if (!mounted || generation != _lessonGeneration) return;
        if (!allowed) {
          state = const LessonSessionState(demoAccessRequired: true);
          return;
        }
      }
      final profile = ref.read(learnerStateNotifierProvider).valueOrNull;
      final alreadyCompleted =
          profile?.completedLessonIds.contains(lesson.id) ?? false;
      final rawRestoredStep = (!lesson.requiresMastery && !alreadyCompleted)
          ? await LessonReadingPositionStore.readStepIndex(
              lesson,
              accountId: profile?.id,
              unrestricted: profile?.hasFullLessonUnlock ?? false,
            )
          : 0;
      final restoredStep = lesson.steps.isEmpty
          ? 0
          : rawRestoredStep.clamp(0, lesson.steps.length - 1);
      if (!mounted || generation != _lessonGeneration) return;
      var effectiveLesson = lesson;
      final restoredBaseMap = <String, String>{};
      final restoredAttemptMap = <String, int>{};
      final restoredNeedsVariant = <String>{};
      try {
        final variantStates = await ref
            .read(learnerRepositoryProvider)
            .getLessonVariantState(lesson.id);
        if (!mounted || generation != _lessonGeneration) return;
        if (variantStates.isNotEmpty) {
          final byBase = <String, LessonQuestionVariantState>{
            for (final entry in variantStates) entry.baseQuestionId: entry,
          };
          final updatedSteps = lesson.steps.map((step) {
            final q = step.interactiveQuestion;
            if (q == null) return step;
            final entry = byBase[q.id];
            if (entry == null) return step;
            if (entry.state == LessonVariantStateKind.activeVariant &&
                entry.activeVariantQuestion != null &&
                entry.activeVariantMeta != null) {
              restoredBaseMap[entry.activeVariantQuestion!.id] =
                  entry.baseQuestionId;
              restoredAttemptMap[entry.baseQuestionId] =
                  entry.activeVariantMeta!.attemptNo;
              return step.copyWithQuestion(entry.activeVariantQuestion!);
            }
            if (entry.state == LessonVariantStateKind.needsVariant) {
              restoredNeedsVariant.add(entry.baseQuestionId);
              _attemptedQuestionIds.add(entry.baseQuestionId);
            } else if (entry.state == LessonVariantStateKind.mastered) {
              _passedQuestionIds.add(entry.baseQuestionId);
              _attemptedQuestionIds.add(entry.baseQuestionId);
            }
            return step;
          }).toList(growable: false);
          effectiveLesson = lesson.copyWithSteps(updatedSteps);
        }
      } catch (_) {
        // Non-blocking: lesson remains usable if variant-state read fails.
      }
      if (!mounted || generation != _lessonGeneration) return;
      state = LessonSessionState(
        lesson: effectiveLesson,
        currentStepIndex: restoredStep,
        selectedOptionIndex: null,
        answerResult: null,
        variantBaseByQuestionId: restoredBaseMap,
        variantAttemptCountByBase: restoredAttemptMap,
        needsVariantQuestionIds: restoredNeedsVariant,
        variantStatus: VariantRequestStatus.idle,
        variantError: null,
        isSubmittingAnswer: false,
        lessonError: null,
      );
    } on FormatException catch (error) {
      if (!mounted || generation != _lessonGeneration) return;
      state = LessonSessionState(lessonError: error.message);
    } catch (_) {
      if (!mounted || generation != _lessonGeneration) return;
      // Missing/invalid lesson: expose an empty session so the screen can show
      // a recoverable localized empty-state instead of crashing or showing
      // another course's content.
      state = LessonSessionState(
        lesson: null,
        lessonError: AppStrings.forCode(resolvedLocale).pick(
          uz: 'Dars ma’lumotlari yuklanmadi. Qayta urinib köring.',
          ru: 'Не удалось загрузить данные урока. Попробуйте снова.',
          en: 'Could not load lesson data. Please try again.',
        ),
      );
    }
  }

  Future<void> retryStartLesson({String? uiLocale}) async {
    final lessonId = _lastLessonId;
    if (lessonId != null) await startLesson(lessonId, uiLocale: uiLocale);
  }

  Future<void> nextStep({String? uiLocale}) async {
    final lesson = state.lesson;
    if (lesson == null || state.isSubmittingAnswer || state.isCompleted) return;
    final resolvedLocale = _resolveLocale(uiLocale);
    final activeStep = lesson.steps[state.currentStepIndex];
    if (!_hasFullLessonUnlock &&
        (activeStep.computerActivity != null ||
            activeStep.physicsLab != null) &&
        !state.completedComputerActivityStepIds.contains(activeStep.id)) {
      state = state.copyWith(
        answerError: AppStrings.forCode(resolvedLocale).pick(
          uz: 'Keyingi bosqiçga ötişdan oldin amaliy maşqni bajaring.',
          ru: 'Сначала выполните практическое задание.',
          en: 'Complete the practical exercise before moving to the next step.',
        ),
      );
      return;
    }
    if (state.currentStepIndex < lesson.steps.length - 1) {
      final nextIndex = state.currentStepIndex + 1;
      _stepGeneration++;
      _answerGeneration++;
      state = state.copyWith(
        currentStepIndex: nextIndex,
        clearSelectedOption: true,
        clearTextAnswer: true,
        clearRichExerciseState: true,
        clearAnswerResult: true,
        clearAnswerError: true,
        variantStatus: VariantRequestStatus.idle,
        clearVariantError: true,
        clearReinforcementResult: true,
        showReinforcementSheet: false,
      );
      if (!lesson.requiresMastery) {
        unawaited(
          LessonReadingPositionStore.saveStepIndex(
            lesson,
            nextIndex,
            accountId: _accountId,
            unrestricted: _hasFullLessonUnlock,
          ),
        );
      }
      return;
    }

    final session = _lessonGeneration;
    final step = _stepGeneration;
    final answer = ++_answerGeneration;
    state = state.copyWith(isSubmittingAnswer: true, clearAnswerError: true);
    try {
      await _completeLesson(
        lesson,
        session,
        step,
        answer,
        uiLocale: resolvedLocale,
      );
      if (!_isCurrent(session, step, answer)) return;
      state = state.copyWith(isSubmittingAnswer: false);
    } catch (_) {
      if (!_isCurrent(session, step, answer)) return;
      state = state.copyWith(
        isSubmittingAnswer: false,
        answerError: AppStrings.forCode(resolvedLocale).pick(
          uz: 'Darsni yakunlab bölmadi. Qayta urinib köring.',
          ru: 'Не удалось завершить урок. Попробуйте снова.',
          en: 'Could not finish the lesson. Please try again.',
        ),
      );
    }
  }

  void previousStep() {
    final lesson = state.lesson;
    if (lesson == null || state.isSubmittingAnswer || state.isCompleted) return;
    if (state.currentStepIndex > 0) {
      final prevIndex = state.currentStepIndex - 1;
      _stepGeneration++;
      _answerGeneration++;
      state = state.copyWith(
        currentStepIndex: prevIndex,
        clearSelectedOption: true,
        clearTextAnswer: true,
        clearRichExerciseState: true,
        clearAnswerResult: true,
        clearAnswerError: true,
        variantStatus: VariantRequestStatus.idle,
        clearVariantError: true,
        clearReinforcementResult: true,
        showReinforcementSheet: false,
      );
      if (!lesson.requiresMastery) {
        unawaited(
          LessonReadingPositionStore.saveStepIndex(
            lesson,
            prevIndex,
            accountId: _accountId,
          ),
        );
      }
    }
  }

  void markComputerActivityCompleted(String stepId) {
    final step = state.lesson?.steps
        .where((candidate) => candidate.id == stepId)
        .firstOrNull;
    if (step?.computerActivity == null && step?.physicsLab == null) return;
    state = state.copyWith(
      completedComputerActivityStepIds: {
        ...state.completedComputerActivityStepIds,
        stepId,
      },
      clearAnswerError: true,
    );
  }

  void resetComputerActivity(String stepId) {
    final completed = {...state.completedComputerActivityStepIds}
      ..remove(stepId);
    state = state.copyWith(
      completedComputerActivityStepIds: completed,
      clearAnswerError: true,
    );
  }

  void jumpToStep(int targetIndex, {String? uiLocale}) {
    final lesson = state.lesson;
    if (lesson == null || state.isSubmittingAnswer || state.isCompleted) return;
    if (targetIndex < 0 ||
        targetIndex >= lesson.steps.length ||
        targetIndex == state.currentStepIndex) {
      return;
    }
    if (!_hasFullLessonUnlock && targetIndex > state.currentStepIndex) {
      for (var i = state.currentStepIndex; i < targetIndex; i++) {
        final step = lesson.steps[i];
        if ((step.computerActivity != null || step.physicsLab != null) &&
            !state.completedComputerActivityStepIds.contains(step.id)) {
          final resolvedLocale = _resolveLocale(uiLocale);
          state = state.copyWith(
            answerError: AppStrings.forCode(resolvedLocale).pick(
              uz: 'Keyingi bosqiçga ötişdan oldin virtual laboratoriya yoki amaliy maşqni bajaring.',
              ru: 'Сначала выполните практическое задание.',
              en: 'Complete the virtual lab or practical exercise before skipping ahead.',
            ),
          );
          return;
        }
      }
    }
    _stepGeneration++;
    _answerGeneration++;
    state = state.copyWith(
      currentStepIndex: targetIndex,
      clearSelectedOption: true,
      clearTextAnswer: true,
      clearRichExerciseState: true,
      clearAnswerResult: true,
      clearAnswerError: true,
      variantStatus: VariantRequestStatus.idle,
      clearVariantError: true,
      clearReinforcementResult: true,
      showReinforcementSheet: false,
    );
    if (!lesson.requiresMastery) {
      unawaited(
        LessonReadingPositionStore.saveStepIndex(
          lesson,
          targetIndex,
          accountId: _accountId,
          unrestricted: _hasFullLessonUnlock,
        ),
      );
    }
  }

  void reviewWorkedExample() {
    final lesson = state.lesson;
    if (lesson == null || state.isSubmittingAnswer || state.isCompleted) return;
    final index = lesson.steps.indexWhere(
      (step) => step.type == LessonStepType.visualExample,
    );
    final targetIndex = index < 0 ? 0 : index;
    _stepGeneration++;
    _answerGeneration++;
    state = state.copyWith(
      currentStepIndex: targetIndex,
      clearSelectedOption: true,
      clearTextAnswer: true,
      clearRichExerciseState: true,
      clearAnswerResult: true,
      clearAnswerError: true,
      variantStatus: VariantRequestStatus.idle,
      clearVariantError: true,
      clearReinforcementResult: true,
      showReinforcementSheet: false,
    );
    if (!lesson.requiresMastery) {
      unawaited(
        LessonReadingPositionStore.saveStepIndex(
          lesson,
          targetIndex,
          accountId: _accountId,
        ),
      );
    }
  }

  LessonStep? _activeStep(Lesson lesson) {
    if (lesson.steps.isEmpty ||
        state.currentStepIndex < 0 ||
        state.currentStepIndex >= lesson.steps.length) {
      return null;
    }
    return lesson.steps[state.currentStepIndex];
  }

  String _baseQuestionIdFor(String questionId) =>
      state.variantBaseByQuestionId[questionId] ?? questionId;

  bool _isLockedAfterMistake(Question? question) {
    if (question == null || question.isSelfAssessed) return false;
    final baseId = _baseQuestionIdFor(question.id);
    if (state.needsVariantQuestionIds.contains(baseId)) return true;
    return state.answerResult != null && !state.answerResult!.isCorrect;
  }

  void selectOption(int index) {
    final lesson = state.lesson;
    if (lesson == null || state.isSubmittingAnswer || state.isCompleted) return;
    final question = _activeStep(lesson)?.interactiveQuestion;
    if (question == null || index < 0 || index >= question.options.length) {
      return;
    }
    if (_isLockedAfterMistake(question)) {
      return;
    }
    state = state.copyWith(
      selectedOptionIndex: index,
      clearAnswerResult: true,
      clearAnswerError: true,
    );
  }

  void setTextAnswer(String value) {
    final lesson = state.lesson;
    if (lesson == null || state.isSubmittingAnswer || state.isCompleted) return;
    final question = _activeStep(lesson)?.interactiveQuestion;
    if (_isLockedAfterMistake(question)) return;
    state = state.copyWith(
      textAnswer: value,
      clearAnswerResult: true,
      clearAnswerError: true,
    );
  }

  void selectMatchLeft(String leftId) {
    final lesson = state.lesson;
    if (lesson == null || state.isSubmittingAnswer || state.isCompleted) return;
    final question = _activeStep(lesson)?.interactiveQuestion;
    if (_isLockedAfterMistake(question)) return;
    state = state.copyWith(
      activeMatchLeftId: leftId,
      clearAnswerResult: true,
      clearAnswerError: true,
    );
  }

  void selectMatchRight(String rightText) {
    final lesson = state.lesson;
    if (lesson == null || state.isSubmittingAnswer || state.isCompleted) return;
    final question = _activeStep(lesson)?.interactiveQuestion;
    if (question == null || question.mode != QuestionMode.wordMatch) return;
    if (_isLockedAfterMistake(question)) return;

    var targetLeftId = state.activeMatchLeftId;
    if (targetLeftId == null) {
      for (final pair in question.matchPairs) {
        if (!state.selectedMatchPairs.containsKey(pair.id)) {
          targetLeftId = pair.id;
          break;
        }
      }
      targetLeftId ??= question.matchPairs.isNotEmpty
          ? question.matchPairs.first.id
          : null;
    }
    if (targetLeftId == null) return;

    final updated = Map<String, String>.from(state.selectedMatchPairs)
      ..[targetLeftId] = rightText;
    state = state.copyWith(
      selectedMatchPairs: updated,
      clearActiveMatchLeftId: true,
      clearAnswerResult: true,
      clearAnswerError: true,
    );
  }

  void clearMatchPairs() {
    if (state.isSubmittingAnswer || state.isCompleted) return;
    state = state.copyWith(
      selectedMatchPairs: const {},
      clearActiveMatchLeftId: true,
      clearAnswerResult: true,
      clearAnswerError: true,
    );
  }

  void addOrderToken(String token) {
    final lesson = state.lesson;
    if (lesson == null || state.isSubmittingAnswer || state.isCompleted) return;
    final question = _activeStep(lesson)?.interactiveQuestion;
    if (_isLockedAfterMistake(question)) return;
    final updated = List<String>.from(state.selectedOrderTokens)..add(token);
    state = state.copyWith(
      selectedOrderTokens: updated,
      clearAnswerResult: true,
      clearAnswerError: true,
    );
  }

  void removeOrderTokenAt(int index) {
    final lesson = state.lesson;
    if (lesson == null || state.isSubmittingAnswer || state.isCompleted) return;
    final question = _activeStep(lesson)?.interactiveQuestion;
    if (_isLockedAfterMistake(question)) return;
    if (index < 0 || index >= state.selectedOrderTokens.length) return;
    final updated = List<String>.from(state.selectedOrderTokens)
      ..removeAt(index);
    state = state.copyWith(
      selectedOrderTokens: updated,
      clearAnswerResult: true,
      clearAnswerError: true,
    );
  }

  void resetOrderTokens() {
    if (state.isSubmittingAnswer || state.isCompleted) return;
    final lesson = state.lesson;
    final question = lesson == null ? null : _activeStep(lesson)?.interactiveQuestion;
    if (_isLockedAfterMistake(question)) return;
    state = state.copyWith(
      selectedOrderTokens: const [],
      clearAnswerResult: true,
      clearAnswerError: true,
    );
  }

  void toggleRubricCriterion(String criterionId) {
    final lesson = state.lesson;
    if (lesson == null || state.isSubmittingAnswer) return;
    final updated = Set<String>.from(state.checkedRubricIds);
    if (updated.contains(criterionId)) {
      updated.remove(criterionId);
    } else {
      updated.add(criterionId);
    }
    final question = _activeStep(lesson)?.interactiveQuestion;
    Map<String, SelfAssessmentSnapshot>? nextSnapshots;
    if (question != null) {
      final existing = state.selfAssessmentByQuestionId[question.id];
      nextSnapshots = Map<String, SelfAssessmentSnapshot>.from(
        state.selfAssessmentByQuestionId,
      )..[question.id] = SelfAssessmentSnapshot(
          words: existing?.words ?? countWords(state.textAnswer),
          checked: updated.length,
          total: question.rubricCriteria.length,
          checkedIds: Set<String>.unmodifiable(updated),
        );
    }
    state = state.copyWith(
      checkedRubricIds: updated,
      selfAssessmentByQuestionId: nextSnapshots,
    );
  }

  Future<void> submitInteractiveQuiz({String? uiLocale}) async {
    final lesson = state.lesson;
    if (lesson == null || state.isSubmittingAnswer || state.isCompleted) {
      return;
    }
    final resolvedLocale = _resolveLocale(uiLocale);

    final currentStepIndex = state.currentStepIndex;
    final currentStep = _activeStep(lesson);
    final question = currentStep?.interactiveQuestion;
    if (question == null) return;
    if (_isLockedAfterMistake(question)) return;
    final baseQuestionId = _baseQuestionIdFor(question.id);

    final isTextOrSelf = question.usesTextEvaluation || question.isSelfAssessed;
    final isWordMatch = question.mode == QuestionMode.wordMatch;
    final isSentenceOrder = question.mode == QuestionMode.sentenceOrder;
    final hasInput = isTextOrSelf
        ? state.textAnswer.trim().isNotEmpty
        : isWordMatch
        ? state.selectedMatchPairs.values.any((v) => v.trim().isNotEmpty)
        : isSentenceOrder
        ? state.selectedOrderTokens.any((t) => t.trim().isNotEmpty)
        : state.selectedOptionIndex != null;
    if (!hasInput) return;

    if (question.isSelfAssessed &&
        question.minWords != null &&
        question.minWords! > 0) {
      final words = countWords(state.textAnswer);
      if (words < question.minWords!) {
        state = state.copyWith(
          answerError: AppStrings.forCode(resolvedLocale).pick(
            uz: 'Kamida ${question.minWords} söz yozing (hozir: $words söz).',
            ru: 'Напишите минимум ${question.minWords} слов (сейчас: $words).',
            en: 'Write at least ${question.minWords} words (currently: $words).',
          ),
        );
        return;
      }
    }

    final selectedIndex = question.usesOptionSelection
        ? state.selectedOptionIndex!
        : 0;
    final selectedText = isTextOrSelf ? state.textAnswer.trim() : null;
    final inputKey = isTextOrSelf
        ? selectedText!
        : isWordMatch
        ? (state.selectedMatchPairs.entries
                  .map((e) => '${e.key}=${e.value}')
                  .toList()
                ..sort())
              .join('&')
        : isSentenceOrder
        ? state.selectedOrderTokens.join('\u0001')
        : '$selectedIndex';
    final session = _lessonGeneration;
    final step = _stepGeneration;
    final cacheKey = '$currentStepIndex:${question.id}:$inputKey';

    final generation = ++_answerGeneration;
    state = state.copyWith(
      isSubmittingAnswer: true,
      clearAnswerResult: true,
      clearAnswerError: true,
    );

    var justSubmitted = false;
    try {
      if (!_isCurrent(session, step, generation)) return;
      var result = _pendingSubmittedResults[cacheKey];
      if (result == null) {
        final submitUseCase = ref.read(submitLessonAnswerUseCaseProvider);
        result = await submitUseCase.execute(
          question: question,
          lessonId: lesson.id,
          selectedIndex: selectedIndex,
          selectedText: selectedText,
          matchedPairs: isWordMatch ? state.selectedMatchPairs : null,
          orderedTokens: isSentenceOrder ? state.selectedOrderTokens : null,
          uiLocale: resolvedLocale,
        );
        if (!_isCurrent(session, step, generation)) return;
        justSubmitted = true;
        if (result.isCorrect) {
          _pendingSubmittedResults[cacheKey] = result;
        }
      }
      final updatedSkillStreaks = Map<String, int>.from(
        state.consecutiveMistakesBySkill,
      );
      final updatedQuestionStreaks = Map<String, int>.from(
        state.consecutiveMistakesByQuestion,
      );
      _attemptedQuestionIds.add(question.id);
      _attemptedQuestionIds.add(baseQuestionId);
      final updatedNeedsVariant = Set<String>.from(
        state.needsVariantQuestionIds,
      );
      Map<String, SelfAssessmentSnapshot>? updatedSnapshots;
      if (question.isSelfAssessed) {
        updatedSnapshots = Map<String, SelfAssessmentSnapshot>.from(
          state.selfAssessmentByQuestionId,
        )..[question.id] = SelfAssessmentSnapshot(
            words: countWords(selectedText ?? ''),
            checked: state.checkedRubricIds.length,
            total: question.rubricCriteria.length,
            checkedIds: Set<String>.unmodifiable(state.checkedRubricIds),
          );
      }
      var roadmapRefreshed = false;
      final completedOnFinalStep =
          result.isCorrect &&
          currentStepIndex == lesson.steps.length - 1 &&
          !question.isSelfAssessed;
      if (result.isCorrect) {
        updatedSkillStreaks[question.skillId] = 0;
        updatedQuestionStreaks[question.id] = 0;
        updatedQuestionStreaks[baseQuestionId] = 0;
        _passedQuestionIds.add(question.id);
        _passedQuestionIds.add(baseQuestionId);
        updatedNeedsVariant.remove(baseQuestionId);
        if (completedOnFinalStep) {
          final completed = await _completeLesson(
            lesson,
            session,
            step,
            generation,
            uiLocale: resolvedLocale,
          );
          if (!_isCurrent(session, step, generation)) return;
          if (!completed) {
            if (justSubmitted) {
              await ref
                  .read(learnerStateNotifierProvider.notifier)
                  .loadProfile(
                    isCurrent: () => _isCurrent(session, step, generation),
                  );
              if (!_isCurrent(session, step, generation)) return;
              final activeCourseId = ref
                  .read(courseStateNotifierProvider)
                  .activeCourse
                  ?.id;
              if (activeCourseId == null || activeCourseId == lesson.courseId) {
                await ref
                    .read(roadmapStateNotifierProvider.notifier)
                    .loadRoadmap(lesson.courseId);
                if (!_isCurrent(session, step, generation)) return;
              }
            }
            state = state.copyWith(
              isSubmittingAnswer: false,
              selfAssessmentByQuestionId: updatedSnapshots,
              consecutiveMistakesBySkill: updatedSkillStreaks,
              consecutiveMistakesByQuestion: updatedQuestionStreaks,
              needsVariantQuestionIds: updatedNeedsVariant,
            );
            return;
          }
          roadmapRefreshed = true;
        }
      } else {
        updatedSkillStreaks[question.skillId] =
            (updatedSkillStreaks[question.skillId] ?? 0) + 1;
        updatedQuestionStreaks[question.id] =
            (updatedQuestionStreaks[question.id] ?? 0) + 1;
        if (baseQuestionId != question.id) {
          updatedQuestionStreaks[baseQuestionId] =
              (updatedQuestionStreaks[baseQuestionId] ?? 0) + 1;
        }
        if (!question.isSelfAssessed) {
          updatedNeedsVariant.add(baseQuestionId);
        }
      }
      if (!completedOnFinalStep) {
        await ref
            .read(learnerStateNotifierProvider.notifier)
            .loadProfile(
              isCurrent: () => _isCurrent(session, step, generation),
            );
        if (!_isCurrent(session, step, generation)) return;
      }
      if (!roadmapRefreshed) {
        final activeCourseId = ref
            .read(courseStateNotifierProvider)
            .activeCourse
            ?.id;
        if (activeCourseId == null || activeCourseId == lesson.courseId) {
          await ref
              .read(roadmapStateNotifierProvider.notifier)
              .loadRoadmap(lesson.courseId);
          if (!_isCurrent(session, step, generation)) return;
        }
      }
      if (!_isCurrent(session, step, generation)) return;
      _pendingSubmittedResults.remove(cacheKey);
      state = state.copyWith(
        isSubmittingAnswer: false,
        answerResult: result,
        selfAssessmentByQuestionId: updatedSnapshots,
        consecutiveMistakesBySkill: updatedSkillStreaks,
        consecutiveMistakesByQuestion: updatedQuestionStreaks,
        needsVariantQuestionIds: updatedNeedsVariant,
        variantStatus: VariantRequestStatus.idle,
        clearVariantError: true,
        clearAnswerError: true,
      );
    } catch (_) {
      if (!_isCurrent(session, step, generation)) return;
      if (justSubmitted) {
        await ref
            .read(learnerStateNotifierProvider.notifier)
            .loadProfile(
              isCurrent: () => _isCurrent(session, step, generation),
            );
        if (!_isCurrent(session, step, generation)) return;
      }
      state = state.copyWith(
        isSubmittingAnswer: false,
        answerError: AppStrings.forCode(resolvedLocale).pick(
          uz: 'Javobni tekşirib bölmadi. Internetni tekşirib, qayta urinib köring.',
          ru: 'Не удалось проверить ответ. Проверьте интернет и попробуйте снова.',
          en: 'Could not check your answer. Check your connection and try again.',
        ),
      );
    }
  }

  Future<RequestQuestionVariantResult?> retryWithNewVariant({
    String? uiLocale,
  }) async {
    final lesson = state.lesson;
    if (lesson == null || state.isSubmittingAnswer || state.isCompleted) {
      return null;
    }
    final stepIdx = state.currentStepIndex;
    final question = _activeStep(lesson)?.interactiveQuestion;
    if (question == null || question.isSelfAssessed) return null;

    final baseId = _baseQuestionIdFor(question.id);
    final canRequest =
        (state.answerResult != null && !state.answerResult!.isCorrect) ||
        state.needsVariantQuestionIds.contains(baseId);
    if (!canRequest) return null;

    final session = _lessonGeneration;
    final stepGen = _stepGeneration;
    final attemptNo = (state.variantAttemptCountByBase[baseId] ?? 0) + 1;
    final pendingKey = '${lesson.id}:$baseId:$attemptNo';
    final existing = _pendingVariantRequests[pendingKey];
    if (existing != null &&
        existing.session == session &&
        existing.future != null) {
      return existing.future;
    }

    final resolvedLocale = _resolveLocale(uiLocale);
    final requestKey = (existing != null && existing.session == session)
        ? existing.requestKey
        : 'vr_${DateTime.now().microsecondsSinceEpoch}_${++_variantKeySeq}';

    state = state.copyWith(
      variantStatus: VariantRequestStatus.loading,
      clearVariantError: true,
      clearAnswerError: true,
    );

    final repo = ref.read(learnerRepositoryProvider);
    final future = () async {
      try {
        final res = await repo.requestQuestionVariant(
          lessonId: lesson.id,
          baseQuestionId: baseId,
          requestKey: requestKey,
          courseId: lesson.courseId,
          skillId: lesson.skillId,
        );
        _pendingVariantRequests.remove(pendingKey);
        if (!mounted ||
            session != _lessonGeneration ||
            stepGen != _stepGeneration ||
            state.lesson?.id != lesson.id ||
            state.currentStepIndex != stepIdx) {
          return res;
        }
        if (res.status == RequestQuestionVariantStatus.issued &&
            res.question != null &&
            res.variant != null) {
          final latestLesson = state.lesson!;
          final updatedSteps = List<LessonStep>.from(latestLesson.steps);
          updatedSteps[stepIdx] = updatedSteps[stepIdx].copyWithQuestion(
            res.question!,
          );
          final nextBaseMap = Map<String, String>.from(
            state.variantBaseByQuestionId,
          )..[res.question!.id] = baseId;
          final nextAttemptMap = Map<String, int>.from(
            state.variantAttemptCountByBase,
          )..[baseId] = res.variant!.attemptNo > attemptNo
                ? res.variant!.attemptNo
                : attemptNo;
          final nextNeeds = Set<String>.from(state.needsVariantQuestionIds)
            ..remove(baseId);
          _answerGeneration++;
          state = state.copyWith(
            lesson: latestLesson.copyWithSteps(updatedSteps),
            variantBaseByQuestionId: nextBaseMap,
            variantAttemptCountByBase: nextAttemptMap,
            needsVariantQuestionIds: nextNeeds,
            clearSelectedOption: true,
            clearTextAnswer: true,
            clearRichExerciseState: true,
            clearAnswerResult: true,
            clearAnswerError: true,
            variantStatus: VariantRequestStatus.idle,
            clearVariantError: true,
          );
        } else if (res.status == RequestQuestionVariantStatus.exhausted) {
          final nextNeeds = Set<String>.from(state.needsVariantQuestionIds)
            ..add(baseId);
          state = state.copyWith(
            needsVariantQuestionIds: nextNeeds,
            variantStatus: VariantRequestStatus.exhausted,
            clearVariantError: true,
          );
        } else {
          final nextNeeds = Set<String>.from(state.needsVariantQuestionIds)
            ..remove(baseId);
          state = state.copyWith(
            needsVariantQuestionIds: nextNeeds,
            variantStatus: VariantRequestStatus.idle,
            clearVariantError: true,
          );
        }
        return res;
      } catch (_) {
        _pendingVariantRequests[pendingKey] = (
          session: session,
          requestKey: requestKey,
          future: null,
        );
        if (mounted &&
            session == _lessonGeneration &&
            stepGen == _stepGeneration) {
          state = state.copyWith(
            variantStatus: VariantRequestStatus.error,
            variantError: AppStrings.forCode(resolvedLocale).variantError,
          );
        }
        rethrow;
      }
    }();

    _pendingVariantRequests[pendingKey] = (
      session: session,
      requestKey: requestKey,
      future: future,
    );

    try {
      return await future;
    } catch (_) {
      return null;
    }
  }

  void openReinforcement() {
    if (state.lesson == null || state.isSubmittingAnswer || state.isCompleted) {
      return;
    }
    state = state.copyWith(showReinforcementSheet: true);
  }

  bool _isCurrent(int session, int step, int answer) =>
      mounted &&
      session == _lessonGeneration &&
      step == _stepGeneration &&
      answer == _answerGeneration;

  Future<bool> _completeLesson(
    Lesson lesson,
    int session,
    int step,
    int answer, {
    String uiLocale = 'uz',
  }) async {
    if (!_isCurrent(session, step, answer)) return false;
    final allowMultiSkill = _isIntegratedEnglishLesson(lesson);
    final requiredIds = lesson.steps
        .map((step) => step.interactiveQuestion?.id)
        .whereType<String>()
        .toSet();
    final hasInvalidAssessment = lesson.steps.any((step) {
      final question = step.interactiveQuestion;
      if (question == null) {
        return step.type == LessonStepType.interactiveQuestion;
      }
      final skillMatches =
          question.skillId == lesson.skillId ||
          (allowMultiSkill &&
              lesson.courseId == 'course_eng_01' &&
              question.skillId.startsWith('skill_eng_')) ||
          (lesson.courseId == 'course_turkish_01' &&
              question.skillId.startsWith('skill_tr_')) ||
          (lesson.courseId == 'course_physics_01' &&
              question.skillId.startsWith('skill_phys_'));
      final invalidMcq =
          question.usesOptionSelection &&
          (question.options.length < 2 ||
              question.options.any((option) => option.trim().isEmpty));
      final isIssuedVariant = state.variantBaseByQuestionId.containsKey(
        question.id,
      );
      final invalidText =
          question.usesTextEvaluation &&
          !isIssuedVariant &&
          !SupabaseConfig.hasRemoteConfiguration &&
          !question.acceptedAnswers.any((answer) => answer.trim().isNotEmpty);
      final invalidWordMatch =
          question.mode == QuestionMode.wordMatch &&
          question.matchPairs.isEmpty;
      final invalidOrder =
          question.mode == QuestionMode.sentenceOrder &&
          question.orderedTokens.isEmpty;
      return question.id.trim().isEmpty ||
          question.courseId != lesson.courseId ||
          question.skillId.trim().isEmpty ||
          !skillMatches ||
          question.text.trim().isEmpty ||
          invalidMcq ||
          invalidText ||
          invalidWordMatch ||
          invalidOrder;
    });
    final isModularCourse =
        lesson.courseId == 'course_computer_literacy_01' ||
        lesson.courseId == 'course_physics_01' ||
        lesson.courseId == 'course_turkish_01';
    final requiredComputerActivities = lesson.steps
        .where(
          (step) => step.computerActivity != null || step.physicsLab != null,
        )
        .map((step) => step.id)
        .toSet();
    final activityRequirementsMet =
        _hasFullLessonUnlock ||
        !isModularCourse ||
        (requiredComputerActivities.isEmpty ||
            state.completedComputerActivityStepIds.containsAll(
              requiredComputerActivities,
            ));
    final isTysMock = isTurkishTysMock(lesson);
    final requiredQuestions = lesson.steps
        .map((step) => step.interactiveQuestion)
        .whereType<Question>()
        .toList(growable: false);
    final requiredCorrectAnswers = isModularCourse
        ? (requiredIds.length * 0.8).ceil()
        : requiredIds.length;
    final passedStepCount = requiredQuestions
        .where((q) => _passedQuestionIds.contains(q.id))
        .length;
    final assessmentRequirementsMet = isTysMock
        ? (_attemptedQuestionIds.containsAll(requiredIds) &&
              requiredQuestions.every((q) {
                if (q.minWords == null || q.minWords! <= 0) return true;
                final snap = state.selfAssessmentByQuestionId[q.id];
                return snap != null && snap.words >= q.minWords!;
              }))
        : isModularCourse
        ? passedStepCount >= requiredCorrectAnswers
        : _passedQuestionIds.containsAll(requiredIds);
    if (requiredIds.isEmpty ||
        hasInvalidAssessment ||
        !activityRequirementsMet ||
        (!lesson.requiresMastery && !assessmentRequirementsMet)) {
      final s = AppStrings.forCode(uiLocale);
      state = state.copyWith(
        answerError: activityRequirementsMet
            ? (isTysMock
                  ? s.pick(
                      uz: 'TYS mock imtihonini yakunlaş uçun barça savollarga javob bering va yozma topşiriqlarda minimal söz talabini (125 / 200 söz) bajaring.',
                      ru: 'Для завершения пробного TYS выполните все задания и соблюдайте минимальный объём слов (125 / 200 слов).',
                      en: 'To finish the TYS mock exam, complete all questions and meet the minimum word counts (125 / 200 words).',
                    )
                  : isModularCourse
                  ? s.pick(
                      uz: 'Darsni yakunlaş uçun savollarning kamida 80 foiziga töğri javob bering.',
                      ru: 'Ответьте правильно минимум на 80% вопросов урока.',
                      en: 'Answer at least 80% of the lesson questions correctly to finish.',
                    )
                  : s.pick(
                      uz: 'Avval darsdagi barça interaktiv savollarga töğri javob bering.',
                      ru: 'Сначала правильно ответьте на все интерактивные вопросы урока.',
                      en: 'Answer all interactive questions in this lesson correctly first.',
                    ))
            : s.pick(
                uz: 'Darsni yakunlaşdan oldin virtual laboratoriya yoki amaliy maşqni bajaring.',
                ru: 'Сначала выполните практическое задание урока.',
                en: 'Complete the virtual lab or practical exercise before finishing the lesson.',
              ),
      );
      return false;
    }
    await ref
        .read(learnerRepositoryProvider)
        .markLessonCompleted(lesson.id, courseId: lesson.courseId);
    if (!_isCurrent(session, step, answer)) return false;
    await LessonReadingPositionStore.clearStepIndex(
      lesson,
      accountId: _accountId,
    );
    if (!_isCurrent(session, step, answer)) return false;
    await ref
        .read(learnerStateNotifierProvider.notifier)
        .loadProfile(isCurrent: () => _isCurrent(session, step, answer));
    if (!_isCurrent(session, step, answer)) return false;
    final activeCourseId = ref
        .read(courseStateNotifierProvider)
        .activeCourse
        ?.id;
    if (activeCourseId == null || activeCourseId == lesson.courseId) {
      await ref
          .read(roadmapStateNotifierProvider.notifier)
          .loadRoadmap(lesson.courseId);
      if (!_isCurrent(session, step, answer)) return false;
    }
    state = state.copyWith(isCompleted: true);
    return true;
  }

  String _resolveReinforcementSkillId(
    Lesson lesson,
    Question targetQuestion,
  ) {
    final allowMultiSkill =
        _isIntegratedEnglishLesson(lesson) &&
        targetQuestion.courseId == lesson.courseId &&
        targetQuestion.skillId.startsWith('skill_eng_');
    return allowMultiSkill ? targetQuestion.skillId : lesson.skillId;
  }

  String _resolveReinforcementNodeId(Lesson lesson, String skillId) {
    String reinforcementNodeId = 'reinf_${lesson.courseId}_$skillId';
    try {
      final roadmap = ref.read(roadmapStateNotifierProvider).value;
      if (roadmap != null && roadmap.courseId == lesson.courseId) {
        final node = roadmap.nodes
            .where((n) => n.isReinforcement && n.skillId == skillId)
            .firstOrNull;
        if (node != null) reinforcementNodeId = node.id;
      }
    } catch (_) {
      // Keep the deterministic scoped fallback id.
    }
    return reinforcementNodeId;
  }

  Future<RequestQuestionVariantResult> requestReinforcementVariant({
    required Question baseQuestion,
    required String requestKey,
    bool useAlternate = false,
  }) async {
    final lesson = state.lesson;
    if (lesson == null) {
      return const RequestQuestionVariantResult(
        status: RequestQuestionVariantStatus.exhausted,
      );
    }
    final targetQuestion = (useAlternate && lesson.alternateExercise != null)
        ? lesson.alternateExercise!
        : lesson.reinforcementExercise;
    final skillId = _resolveReinforcementSkillId(lesson, targetQuestion);
    final reinforcementNodeId = _resolveReinforcementNodeId(lesson, skillId);
    final learnerRepo = ref.read(learnerRepositoryProvider);
    return learnerRepo.requestQuestionVariant(
      lessonId: reinforcementNodeId,
      baseQuestionId: baseQuestion.id,
      requestKey: requestKey,
      courseId: lesson.courseId,
      skillId: skillId,
    );
  }

  Future<LessonQuestionVariantState?> loadReinforcementVariantState({
    required Question baseQuestion,
    bool useAlternate = false,
  }) async {
    final lesson = state.lesson;
    if (lesson == null) return null;
    final targetQuestion = (useAlternate && lesson.alternateExercise != null)
        ? lesson.alternateExercise!
        : lesson.reinforcementExercise;
    final skillId = _resolveReinforcementSkillId(lesson, targetQuestion);
    final reinforcementNodeId = _resolveReinforcementNodeId(lesson, skillId);
    final learnerRepo = ref.read(learnerRepositoryProvider);
    final states = await learnerRepo.getLessonVariantState(reinforcementNodeId);
    return states
        .where((s) => s.baseQuestionId == baseQuestion.id)
        .firstOrNull;
  }

  Future<ReinforcementResult?> submitReinforcement(
    int selectedIndex, {
    String? selectedText,
    Map<String, String>? matchedPairs,
    List<String>? orderedTokens,
    bool useAlternate = false,
    Question? activeQuestionOverride,
  }) async {
    final lesson = state.lesson;
    if (lesson == null || state.isSubmittingAnswer || state.isCompleted) {
      return null;
    }
    if (_completedReinforcement != null) return _completedReinforcement;
    final session = _lessonGeneration;
    final step = _stepGeneration;
    final generation = ++_answerGeneration;
    state = state.copyWith(isSubmittingAnswer: true);

    final courseId = lesson.courseId;
    final baseTarget = (useAlternate && lesson.alternateExercise != null)
        ? lesson.alternateExercise!
        : lesson.reinforcementExercise;
    final targetQuestion = activeQuestionOverride ?? baseTarget;
    final skillId = _resolveReinforcementSkillId(lesson, baseTarget);
    final reinforcementNodeId = _resolveReinforcementNodeId(lesson, skillId);

    try {
      if (!_isCurrent(session, step, generation)) return null;
      final submitReinfUseCase = ref.read(submitReinforcementUseCaseProvider);
      final result = await submitReinfUseCase.execute(
        courseId: courseId,
        skillId: skillId,
        reinforcementNodeId: reinforcementNodeId,
        reinforcementQuestion: targetQuestion,
        selectedIndex: selectedIndex,
        selectedText: selectedText,
        matchedPairs: matchedPairs,
        orderedTokens: orderedTokens,
      );

      if (!_isCurrent(session, step, generation)) return null;

      if (result.isCorrect) _completedReinforcement = result;
      state = state.copyWith(reinforcementResult: result);
      if (!_isCurrent(session, step, generation)) return null;

      final activeCourseId = ref
          .read(courseStateNotifierProvider)
          .activeCourse
          ?.id;
      if (result.isCorrect &&
          (activeCourseId == null || activeCourseId == courseId)) {
        ref
            .read(roadmapStateNotifierProvider.notifier)
            .updateRoadmapDirect(result.updatedRoadmap);
        if (!_isCurrent(session, step, generation)) return null;
      }
      await ref
          .read(learnerStateNotifierProvider.notifier)
          .loadProfile(isCurrent: () => _isCurrent(session, step, generation));
      if (!_isCurrent(session, step, generation)) return null;

      return result;
    } catch (_) {
      if (!_isCurrent(session, step, generation)) return null;
      rethrow;
    } finally {
      if (_isCurrent(session, step, generation)) {
        state = state.copyWith(isSubmittingAnswer: false);
      }
    }
  }
}

final lessonSessionNotifierProvider =
    StateNotifierProvider<LessonSessionNotifier, LessonSessionState>((ref) {
      return LessonSessionNotifier(ref);
    });
