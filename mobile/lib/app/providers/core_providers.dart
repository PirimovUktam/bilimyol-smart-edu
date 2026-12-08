part of '../providers.dart';

// --- Auth Session Scope, Repositories & Domain UseCase Providers ---
String? _resolveCurrentAuthSessionScope() {
  if (SupabaseConfig.isProductionEnv) {
    if (!SupabaseConfig.hasRemoteConfiguration ||
        SupabaseConfig.isRecoveryActive) {
      return null;
    }
    final client = SupabaseConfig.client;
    return client != null
        ? client.auth.currentUser?.id
        : SupabaseConfig.authUserIdListenable.value;
  }
  if (demoSessionActive.value) return 'demo';
  if (SupabaseConfig.hasRemoteConfiguration) {
    if (SupabaseConfig.isRecoveryActive) return null;
    final client = SupabaseConfig.client;
    return client != null
        ? client.auth.currentUser?.id
        : SupabaseConfig.authUserIdListenable.value;
  }
  return null;
}

final Provider<String?> authSessionUserIdProvider = Provider<String?>((ref) {
  var activeScope = _resolveCurrentAuthSessionScope();

  void onSessionSignalChanged() {
    final nextScope = _resolveCurrentAuthSessionScope();
    if (activeScope != null && nextScope != activeScope) {
      activeSessionHasStartedCourse.value = false;
      postLoginHydrating.value = false;
      final storage = ref.read(localStorageServiceProvider);
      unawaited(storage.clearDemoLearnerSnapshot());
      unawaited(clearPersistedAITutorChats(storage, userId: activeScope));
    }
    activeScope = nextScope;
    ref.invalidateSelf();
  }

  SupabaseConfig.authUserIdListenable.addListener(onSessionSignalChanged);
  SupabaseConfig.recoveryActiveListenable.addListener(onSessionSignalChanged);
  demoSessionActive.addListener(onSessionSignalChanged);
  ref.onDispose(() {
    SupabaseConfig.authUserIdListenable.removeListener(onSessionSignalChanged);
    SupabaseConfig.recoveryActiveListenable.removeListener(
      onSessionSignalChanged,
    );
    demoSessionActive.removeListener(onSessionSignalChanged);
  });

  return activeScope;
});

final authRepositoryProvider = Provider<IAuthRepository>((ref) {
  ref.watch(authSessionUserIdProvider);
  final storage = ref.watch(localStorageServiceProvider);
  return SupabaseAuthRepository(storage: storage);
});

/// Safe lookup for auth screens that may also be pumped in standalone widget
/// tests without a surrounding [ProviderScope].
IAuthRepository resolveAuthRepository(BuildContext context) {
  try {
    final container = ProviderScope.containerOf(context, listen: false);
    return container.read(authRepositoryProvider);
  } catch (_) {
    return SupabaseAuthRepository(storage: LocalStorageService());
  }
}

Future<void> resetSessionState(ProviderContainer container) async {
  activeSessionHasStartedCourse.value = false;
  postLoginHydrating.value = false;
  try {
    await container.read(learnerRepositoryProvider).clearLocalState();
  } catch (_) {
    // Best-effort local state clear.
  }
  try {
    await clearPersistedAITutorChats(container.read(localStorageServiceProvider));
  } catch (_) {
    // Best-effort AI chat cleanup.
  }
  container.invalidate(authSessionUserIdProvider);
  container.invalidate(authRepositoryProvider);
  container.invalidate(learnerRepositoryProvider);
  container.invalidate(learnerStateNotifierProvider);
  container.invalidate(dailyActivityProvider);
  container.invalidate(learningRemindersProvider);
  container.invalidate(knowledgeMapProvider);
  container.invalidate(courseStateNotifierProvider);
  container.invalidate(roadmapStateNotifierProvider);
  container.invalidate(placementStateNotifierProvider);
  container.invalidate(lessonSessionNotifierProvider);
  container.invalidate(aiTutorChatHistoryProvider);
}

final aiTutorServiceProvider = Provider<IAITutorService>((ref) {
  ref.watch(authSessionUserIdProvider);
  return SupabaseConfig.isDemoModeActive
      ? DemoAITutorService()
      : SupabaseAITutorService();
});

final courseRepositoryProvider = Provider<ICourseRepository>((ref) {
  ref.watch(authSessionUserIdProvider);
  return SupabaseCourseRepository();
});

final lessonRepositoryProvider = Provider<ILessonRepository>((ref) {
  ref.watch(authSessionUserIdProvider);
  return SupabaseLessonRepository();
});

final Provider<ILearnerRepository> learnerRepositoryProvider =
    Provider<ILearnerRepository>((ref) {
      final scope = ref.watch(authSessionUserIdProvider);
      final storage = ref.watch(localStorageServiceProvider);
      final repo = SupabaseLearnerRepository(storage: storage);
      if (scope != null) {
        ref.onDispose(() {
          final nextScope = _resolveCurrentAuthSessionScope();
          if (nextScope != scope) {
            unawaited(repo.clearLocalState());
          }
        });
      }
      return repo;
    });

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
final selectCourseUseCaseProvider = Provider<SelectCourseUseCase>(
  (ref) => SelectCourseUseCase(
    ref.watch(courseRepositoryProvider),
    ref.watch(learnerRepositoryProvider),
  ),
);

final submitPlacementTestUseCaseProvider = Provider<SubmitPlacementTestUseCase>(
  (ref) => SubmitPlacementTestUseCase(
    ref.watch(courseRepositoryProvider),
    ref.watch(learnerRepositoryProvider),
  ),
);

final getKnowledgeMapUseCaseProvider = Provider<GetKnowledgeMapUseCase>(
  (ref) => GetKnowledgeMapUseCase(
    ref.watch(courseRepositoryProvider),
    ref.watch(learnerRepositoryProvider),
  ),
);

final knowledgeMapProvider =
    FutureProvider.autoDispose.family<KnowledgeMapData, String>((
      ref,
      courseId,
    ) async {
      ref.watch(authSessionUserIdProvider);
      ref.watch(
        learnerStateNotifierProvider.select((s) {
          final p = s.valueOrNull;
          return (
            p?.id,
            p?.scoresByCourse[courseId],
            p?.completedLessonIds.length,
          );
        }),
      );
      final useCase = ref.watch(getKnowledgeMapUseCaseProvider);
      return useCase.execute(courseId);
    });

final getRoadmapUseCaseProvider = Provider<GetRoadmapUseCase>(
  (ref) => GetRoadmapUseCase(
    ref.watch(lessonRepositoryProvider),
    ref.watch(learnerRepositoryProvider),
  ),
);

final startLessonUseCaseProvider = Provider<StartLessonUseCase>(
  (ref) => StartLessonUseCase(ref.watch(lessonRepositoryProvider)),
);

final submitLessonAnswerUseCaseProvider = Provider<SubmitLessonAnswerUseCase>(
  (ref) => SubmitLessonAnswerUseCase(ref.watch(learnerRepositoryProvider)),
);

final submitReinforcementUseCaseProvider = Provider<SubmitReinforcementUseCase>(
  (ref) => SubmitReinforcementUseCase(
    ref.watch(learnerRepositoryProvider),
    ref.watch(lessonRepositoryProvider),
  ),
);

final resetDemoUseCaseProvider = Provider<ResetDemoUseCase>(
  (ref) => ResetDemoUseCase(ref.watch(learnerRepositoryProvider)),
);

/// Reactive daily learning activity provider (`FIX-P1-37` + Coupling #9).
///
/// Recomputes automatically whenever the learner profile, active course, or
/// auth session scope updates, keeping `ProgressScreen` live inside
/// `StatefulShellRoute.indexedStack` without relying on `initState()`.
final dailyActivityProvider =
    FutureProvider.family<List<DailyActivitySummary>, int>((
      ref,
      days,
    ) async {
      ref.watch(authSessionUserIdProvider);
      ref.watch(
        learnerStateNotifierProvider.select((s) {
          final p = s.valueOrNull;
          return (
            p?.id,
            p?.xp,
            p?.streakDays,
            p?.completedLessonIds.length,
            p?.lastActiveDate,
          );
        }),
      );
      final repo = ref.watch(learnerRepositoryProvider);
      return repo.getDailyActivity(days);
    });

final learningRemindersProvider = FutureProvider<bool>((ref) async {
  final scope = ref.watch(authSessionUserIdProvider);
  final repo = ref.watch(learnerRepositoryProvider);
  if (scope == null && repo.supportsServerPlacementPersistence) {
    return true;
  }
  return repo.getLearningReminders();
});

/// Opt-in flag enabling [appVersionGateProvider] checks inside widget tests.
final appVersionGateEnforcedInTestsProvider = Provider<bool>((ref) => false);

final appVersionGateServiceProvider = Provider<AppVersionGateService>((ref) {
  return const AppVersionGateService();
});

/// Manages `public.app_client_config.min_supported_build` enforcement across
/// cold boot, `SupabaseConfig` auth/init recovery, foreground resume, and
/// manual retry (`FIX-P1-54`).
///
/// Key security invariants:
/// * Fails open on initial cold boot when offline/unconfigured so learners are
///   not locked out of offline study.
/// * Re-checks (throttled) when the app resumes or auth/initialization state
///   changes so an outdated binary opened in Airplane Mode is blocked once
///   connectivity returns.
/// * Never clears a previously confirmed (`isAuthoritative: true`)
///   `forceUpdateRequired` state on a transient offline/timeout retry error.
class AppVersionGateNotifier extends StateNotifier<AppVersionGateDecision> {
  final AppVersionGateService service;
  final bool enabled;
  final Duration verifiedCooldown;
  final Duration retryCooldown;
  DateTime? _lastCheckAt;
  bool _lastCheckAuthoritative = false;
  Future<bool>? _inFlight;
  bool _disposed = false;

  AppVersionGateNotifier({
    required this.service,
    required this.enabled,
    this.verifiedCooldown = const Duration(minutes: 5),
    this.retryCooldown = const Duration(seconds: 30),
  }) : super(
         AppVersionGateDecision.upToDate(
           currentBuild: service.currentBuildNumber,
           currentVersionName: service.currentVersionName,
           isAuthoritative: false,
         ),
       ) {
    if (enabled) {
      SupabaseConfig.authStateRevisionListenable.addListener(_onAuthChanged);
      unawaited(check(force: true));
    }
  }

  void _onAuthChanged() {
    if (_disposed || !enabled) return;
    if (!state.requiresForceUpdate) {
      unawaited(check(force: true));
    }
  }

  /// Queries the backend version policy. Returns `true` when an authoritative
  /// server verdict was returned (or cached within cooldown on non-forced
  /// checks), and `false` when the server could not be reached.
  Future<bool> check({bool force = false}) {
    if (_disposed || !enabled) return Future<bool>.value(true);
    final running = _inFlight;
    if (running != null) return running;

    final now = DateTime.now();
    final last = _lastCheckAt;
    if (!force && last != null) {
      final cooldown = _lastCheckAuthoritative
          ? verifiedCooldown
          : retryCooldown;
      if (now.difference(last) < cooldown) {
        return Future<bool>.value(_lastCheckAuthoritative);
      }
    }

    final future = _performCheck();
    _inFlight = future;
    return future.whenComplete(() {
      if (identical(_inFlight, future)) {
        _inFlight = null;
      }
    });
  }

  Future<bool> _performCheck() async {
    final next = await service.checkVersionGate();
    if (_disposed) return next.isAuthoritative;
    _lastCheckAt = DateTime.now();
    _lastCheckAuthoritative = next.isAuthoritative;

    if (next.isAuthoritative) {
      state = next;
      return true;
    }

    // Preserve any previously confirmed force-update block across offline or
    // timed-out retries so toggling Airplane Mode cannot unlock the app.
    if (state.requiresForceUpdate && state.isAuthoritative) {
      return false;
    }
    state = next;
    return false;
  }

  @override
  void dispose() {
    _disposed = true;
    if (enabled) {
      SupabaseConfig.authStateRevisionListenable.removeListener(_onAuthChanged);
    }
    super.dispose();
  }
}

final appVersionGateProvider =
    StateNotifierProvider<AppVersionGateNotifier, AppVersionGateDecision>((
      ref,
    ) {
      final enabled =
          !_isFlutterTestBinding() ||
          ref.watch(appVersionGateEnforcedInTestsProvider);
      final service = ref.watch(appVersionGateServiceProvider);
      return AppVersionGateNotifier(service: service, enabled: enabled);
    });
