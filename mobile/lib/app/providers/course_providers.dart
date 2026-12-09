part of '../providers.dart';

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
  final String? sessionScope;
  int _initGeneration = 0;
  int _selectionGeneration = 0;
  Future<void>? _initFuture;

  bool get _isLoggedOutRemote =>
      sessionScope == null &&
      ref.read(learnerRepositoryProvider).supportsServerPlacementPersistence;

  CourseStateNotifier(this.ref, {this.sessionScope})
    : super(
        CourseState(
          courses: const [],
          activeSkills: const [],
          isLoading: !(sessionScope == null &&
              ref
                  .read(learnerRepositoryProvider)
                  .supportsServerPlacementPersistence),
        ),
      ) {
    if (!_isLoggedOutRemote) {
      init();
    }
  }

  Future<void> init() {
    if (_isLoggedOutRemote) {
      state = const CourseState(
        courses: [],
        activeSkills: [],
        isLoading: false,
      );
      return Future.value();
    }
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
      final learnerRepo = ref.read(learnerRepositoryProvider);
      final cached = learnerRepo is LearnerProfileCacheCapable
          ? (learnerRepo as LearnerProfileCacheCapable).cachedProfile
          : null;
      final initResults = await Future.wait<Object>([
        courseRepo.getAllCourses(),
        cached != null ? Future.value(cached) : learnerRepo.getProfile(),
      ]);
      if (!mounted || generation != _initGeneration) return;

      // Restore the persisted course selection (server/local profile truth)
      // instead of always resetting to courses[0].
      final allCourses = initResults[0] as List<Course>;
      final profile = initResults[1] as LearnerProfile;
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
      activeSessionHasStartedCourse.value =
          active != null && hasStartedCourse(active, profile);

      if (active != null) {
        ref.read(roadmapStateNotifierProvider.notifier).loadRoadmap(active.id);
      }
    } catch (error, stackTrace) {
      AppLogger.warn('CourseStateNotifier', 'Failed to load courses', error, stackTrace);
      if (!mounted || generation != _initGeneration) return;
      state = state.copyWith(
        isLoading: false,
        error: (ref.read(appSettingsProvider).localeCode == 'ru' ||
                _isRuPlatformLocale())
            ? 'Не удалось загрузить предметы. Попробуйте снова.'
            : 'Kurslarni yuklab bo‘lmadi. Qayta urinib ko‘ring.',
      );
    }
  }

  Future<bool> selectCourse(String courseId) async {
    if (!mounted || _isLoggedOutRemote) return false;
    final generation = ++_selectionGeneration;
    try {
      final pendingInit = _initFuture;
      if (pendingInit != null) {
        await pendingInit;
        if (!mounted || generation != _selectionGeneration) return false;
      }
      state = state.copyWith(isLoading: true);
      final courseRepo = ref.read(courseRepositoryProvider);
      final skills = await courseRepo.getSkillsByCourseId(courseId);
      if (!mounted || generation != _selectionGeneration) return false;

      final selectUseCase = ref.read(selectCourseUseCaseProvider);
      final course = await selectUseCase.execute(
        courseId,
        isCurrent: () => mounted && generation == _selectionGeneration,
      );
      if (!mounted || generation != _selectionGeneration) return false;

      await ref.read(learnerStateNotifierProvider.notifier).loadProfile(
        isCurrent: () => mounted && generation == _selectionGeneration,
      );
      if (!mounted || generation != _selectionGeneration) return false;

      final previousCourseId = state.activeCourse?.id;
      state = state.copyWith(
        activeCourse: course,
        activeSkills: skills,
        isLoading: false,
      );
      final refreshedProfile = ref.read(learnerStateNotifierProvider).valueOrNull;
      activeSessionHasStartedCourse.value = hasStartedCourse(
        course,
        refreshedProfile,
      );
      if (previousCourseId != null && previousCourseId != course.id) {
        ref.invalidate(placementStateNotifierProvider);
        ref.invalidate(lessonSessionNotifierProvider);
      }

      ref.read(roadmapStateNotifierProvider.notifier).loadRoadmap(course.id);
      return true;
    } catch (error, stackTrace) {
      AppLogger.warn('CourseStateNotifier', 'Failed to select course', error, stackTrace);
      if (!mounted || generation != _selectionGeneration) return false;
      state = state.copyWith(
        isLoading: false,
        error: (ref.read(appSettingsProvider).localeCode == 'ru' ||
                _isRuPlatformLocale())
            ? 'Не удалось выбрать предмет. Попробуйте снова.'
            : 'Kursni tanlab bo‘lmadi. Qayta urinib ko‘ring.',
      );
      return false;
    }
  }
}

final courseStateNotifierProvider =
    StateNotifierProvider<CourseStateNotifier, CourseState>((ref) {
      final scope = ref.watch(authSessionUserIdProvider);
      return CourseStateNotifier(ref, sessionScope: scope);
    });
