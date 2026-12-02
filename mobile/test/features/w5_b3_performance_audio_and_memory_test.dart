import 'dart:async';
import 'dart:io';

import 'package:bilimyol_mobile/app/curriculum_catalog.dart';
import 'package:bilimyol_mobile/app/providers.dart';
import 'package:bilimyol_mobile/core/audio/lesson_audio_controller.dart';
import 'package:bilimyol_mobile/core/auth/demo_session.dart';
import 'package:bilimyol_mobile/core/config/supabase_config.dart';
import 'package:bilimyol_mobile/core/storage/local_storage_service.dart';
import 'package:bilimyol_mobile/core/widgets/app_card.dart';
import 'package:bilimyol_mobile/core/widgets/capped_asset_image.dart';
import 'package:bilimyol_mobile/core/widgets/edtech_reveal.dart';
import 'package:bilimyol_mobile/core/widgets/yolchi_ai_mascot.dart';
import 'package:bilimyol_mobile/data/datasources/english/a1_lessons_data.dart';
import 'package:bilimyol_mobile/data/datasources/english/a2_lessons_data.dart';
import 'package:bilimyol_mobile/data/datasources/english/b1_lessons_data.dart';
import 'package:bilimyol_mobile/data/datasources/starter_lessons_data.dart';
import 'package:bilimyol_mobile/data/repositories/in_memory_course_repository.dart';
import 'package:bilimyol_mobile/data/repositories/in_memory_learner_repository.dart';
import 'package:bilimyol_mobile/data/repositories/in_memory_lesson_repository.dart';
import 'package:bilimyol_mobile/domain/entities/learner_profile.dart';
import 'package:bilimyol_mobile/domain/entities/lesson_media.dart';
import 'package:bilimyol_mobile/domain/repositories/i_auth_repository.dart';
import 'package:bilimyol_mobile/features/auth/login_screen.dart';
import 'package:bilimyol_mobile/features/auth/welcome_screen.dart';
import 'package:bilimyol_mobile/features/lesson/audio_sim_wave_widget.dart';
import 'package:bilimyol_mobile/features/lesson/flashcard_deck_widget.dart';
import 'package:bilimyol_mobile/features/lesson/interactive_lesson_screen.dart';
import 'package:bilimyol_mobile/features/lesson/lesson_media_widget.dart';
import 'package:bilimyol_mobile/features/lesson/math_function_graph_widget.dart';
import 'package:bilimyol_mobile/features/roadmap/roadmap_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:just_audio/just_audio.dart';
import 'package:shared_preferences/shared_preferences.dart';

File _resolveRepoDir(String relativeFromRepoRoot) {
  final fromMobile = Directory('../$relativeFromRepoRoot');
  if (fromMobile.existsSync()) return File(fromMobile.path);
  return File(relativeFromRepoRoot);
}

File _resolveRepoFile(String relativeFromRepoRoot) {
  final fromMobile = File('../$relativeFromRepoRoot');
  if (fromMobile.existsSync()) return fromMobile;
  return File(relativeFromRepoRoot);
}

List<File> _walkFiles(Directory dir) {
  if (!dir.existsSync()) return const <File>[];
  final out = <File>[];
  for (final entity in dir.listSync(recursive: true, followLinks: false)) {
    if (entity is File) out.add(entity);
  }
  return out;
}

class _FakeRemoteConfiguredAuthRepo implements IAuthRepository {
  @override
  final bool isProductionEnv;
  @override
  final bool hasRemoteConfiguration;

  _FakeRemoteConfiguredAuthRepo({
    required this.isProductionEnv,
    required this.hasRemoteConfiguration,
  });

  @override
  bool get isDemoModeAllowed => !isProductionEnv;

  @override
  bool get isDemoModeActive => !isProductionEnv && demoSessionActive.value;

  @override
  bool get isClientAvailable => true;

  @override
  String? get configurationError => null;

  @override
  String? get currentUserEmail => null;

  @override
  String? get currentUserId => null;

  @override
  Future<bool> ensureReady() async => true;

  @override
  Future<void> signInWithPassword({
    required String email,
    required String password,
  }) async {}

  @override
  Future<AuthSignUpResult> signUp({
    required String email,
    required String password,
    required String firstName,
    String lastName = '',
  }) async => const AuthSignUpResult(hasActiveSession: false);

  @override
  Future<void> resendConfirmation(String email) async {}

  @override
  Future<void> resetPasswordForEmail(String email) async {}

  @override
  Future<void> completePasswordRecoveryAndSignOut(String newPassword) async {}

  @override
  Future<void> cancelPasswordRecoveryAndSignOut() async {}

  @override
  Future<void> signOutLocally() async {}

  @override
  Future<void> signOutGlobal() async {}
}

class _SpyLazyAudioPlayer extends Fake implements AudioPlayer {
  int setAssetCalls = 0;
  int playCalls = 0;
  int pauseCalls = 0;
  int stopCalls = 0;
  int disposeCalls = 0;
  bool _playing = false;
  Completer<Duration?>? setAssetGate;

  final StreamController<Duration> _positionStream =
      StreamController<Duration>.broadcast();
  final StreamController<Duration?> _durationStream =
      StreamController<Duration?>.broadcast();
  final StreamController<double> _speedStream =
      StreamController<double>.broadcast();
  final StreamController<PlayerState> _playerStateStream =
      StreamController<PlayerState>.broadcast();

  @override
  bool get playing => _playing;

  @override
  Stream<Duration> get positionStream => _positionStream.stream;

  @override
  Stream<Duration?> get durationStream => _durationStream.stream;

  @override
  Stream<double> get speedStream => _speedStream.stream;

  @override
  Stream<PlayerState> get playerStateStream => _playerStateStream.stream;

  @override
  Future<Duration?> setAsset(
    String assetPath, {
    bool preload = true,
    Duration? initialPosition,
    String? package,
    dynamic tag,
  }) async {
    setAssetCalls += 1;
    final d = setAssetGate != null
        ? await setAssetGate!.future
        : const Duration(seconds: 6);
    if (!_durationStream.isClosed) {
      _durationStream.add(d);
    }
    if (!_playerStateStream.isClosed) {
      _playerStateStream.add(PlayerState(false, ProcessingState.ready));
    }
    return d;
  }

  @override
  Future<void> play() async {
    playCalls += 1;
    _playing = true;
    _playerStateStream.add(PlayerState(true, ProcessingState.ready));
  }

  @override
  Future<void> pause() async {
    pauseCalls += 1;
    _playing = false;
    _playerStateStream.add(PlayerState(false, ProcessingState.ready));
  }

  @override
  Future<void> seek(Duration? position, {int? index}) async {
    _positionStream.add(position ?? Duration.zero);
  }

  @override
  Future<void> setSpeed(double speed) async {
    _speedStream.add(speed);
  }

  @override
  Future<void> stop() async {
    stopCalls += 1;
    _playing = false;
    _playerStateStream.add(PlayerState(false, ProcessingState.idle));
  }

  @override
  Future<void> dispose() async {
    disposeCalls += 1;
    await _positionStream.close();
    await _durationStream.close();
    await _speedStream.close();
    await _playerStateStream.close();
  }
}

void main() {
  setUp(() async {
    SharedPreferences.setMockInitialValues({});
    await LocalStorageService.load();
    demoSessionActive.value = false;
    activeSessionHasStartedCourse.value = false;
    SupabaseConfig.isProductionEnvOverride = false;
  });

  tearDown(() {
    demoSessionActive.value = false;
    activeSessionHasStartedCourse.value = false;
    SupabaseConfig.isProductionEnvOverride = null;
  });

  group('FIX-P1-04: Mobile 1-Click Demo Mode with Remote Config & Compressed .m4a Assets', () {
    testWidgets(
      'LoginScreen shows and launches isolated 1-click Demo mode when hasRemoteConfiguration is true in non-production, and hides it in production',
      (tester) async {
        String currentLocation = '/login';
        final nonProdRouter = GoRouter(
          initialLocation: '/login',
          routes: [
            GoRoute(
              path: '/login',
              builder: (_, _) => const LoginScreen(),
            ),
            GoRoute(
              path: '/courses',
              builder: (_, _) {
                currentLocation = '/courses';
                return const Scaffold(body: Text('Course Selection Target'));
              },
            ),
            GoRoute(
              path: '/dashboard',
              builder: (_, _) {
                currentLocation = '/dashboard';
                return const Scaffold(body: Text('Dashboard Target'));
              },
            ),
          ],
        );

        await tester.pumpWidget(
          ProviderScope(
            overrides: [
              authRepositoryProvider.overrideWithValue(
                _FakeRemoteConfiguredAuthRepo(
                  isProductionEnv: false,
                  hasRemoteConfiguration: true,
                ),
              ),
            ],
            child: MaterialApp.router(routerConfig: nonProdRouter),
          ),
        );
        await tester.pumpAndSettle();

        final demoFinder = find.text('Namuna hisobi bilan kirish');
        expect(demoFinder, findsOneWidget);

        await tester.ensureVisible(demoFinder);
        await tester.tap(demoFinder);
        await tester.pumpAndSettle();

        expect(demoSessionActive.value, isTrue);
        expect(currentLocation, equals('/courses'));

        // Production env must strictly hide the Demo button
        demoSessionActive.value = false;
        await tester.pumpWidget(
          ProviderScope(
            overrides: [
              authRepositoryProvider.overrideWithValue(
                _FakeRemoteConfiguredAuthRepo(
                  isProductionEnv: true,
                  hasRemoteConfiguration: true,
                ),
              ),
            ],
            child: const MaterialApp(home: LoginScreen()),
          ),
        );
        await tester.pumpAndSettle();
        expect(find.text('Namuna hisobi bilan kirish'), findsNothing);
      },
    );

    test('bundles 0 uncompressed .wav files and 71 compressed .m4a files (< 4.5 MiB) in mobile/assets/lesson_media/english', () {
      final dirPath = _resolveRepoDir('mobile/assets/lesson_media/english').path;
      final files = _walkFiles(Directory(dirPath));
      final wavs = files
          .where((f) => f.path.toLowerCase().endsWith('.wav'))
          .toList();
      final m4as = files
          .where((f) => f.path.toLowerCase().endsWith('.m4a'))
          .toList();

      expect(wavs, isEmpty);
      expect(m4as.length, equals(71));

      var totalBytes = 0;
      for (final file in m4as) {
        final bytes = file.readAsBytesSync();
        expect(bytes.length, greaterThan(256));
        expect(String.fromCharCodes(bytes.sublist(4, 8)), equals('ftyp'));
        totalBytes += bytes.length;
      }
      expect(totalBytes, lessThan(4.5 * 1024 * 1024));
    });
  });

  group('FIX-P1-53: Lazy Audio Decode, Exclusive Audio Focus Pool & Zero 5Hz Full-Card Rebuilds', () {
    testWidgets(
      'LessonMediaWidget does NOT decode native setAsset on initState before user taps Play',
      (tester) async {
        final spyPlayer = _SpyLazyAudioPlayer();
        const media = LessonMedia(
          id: 'media_lazy_test',
          kind: LessonMediaKind.audio,
          title: 'Greeting dialogue',
          language: LessonMediaLanguage.en,
          reviewStatus: LessonMediaReviewStatus.approved,
          transcript: 'Aziza: Hello!\nBen: Hi there!',
          durationSeconds: 6.0,
          source: '/lesson-media/english/a1-starter-dialogue.m4a',
        );

        await tester.pumpWidget(
          ProviderScope(
            overrides: [
              lessonAudioControllerFactoryProvider.overrideWithValue(
                () => JustAudioLessonController(player: spyPlayer),
              ),
            ],
            child: const MaterialApp(
              home: Scaffold(
                body: SingleChildScrollView(
                  child: LessonMediaWidget(media: media),
                ),
              ),
            ),
          ),
        );
        await tester.pumpAndSettle();

        // Duration badge renders immediately from metadata, but 0 native setAsset calls ran!
        expect(find.text('0:06'), findsWidgets);
        expect(spyPlayer.setAssetCalls, equals(0));

        // Tapping Play lazily decodes and starts playback
        await tester.tap(find.byIcon(Icons.play_arrow_rounded));
        await tester.pumpAndSettle();
        expect(spyPlayer.setAssetCalls, equals(1));
        expect(spyPlayer.playCalls, equals(1));
      },
    );

    testWidgets(
      'starting playback on a second audio widget automatically pauses the first active controller (0 dual-audio collision)',
      (tester) async {
        final controllerA = FakeLessonAudioController();
        final controllerB = FakeLessonAudioController();
        final controllers = [controllerA, controllerB];
        var nextIdx = 0;

        const mediaA = LessonMedia(
          id: 'media_a',
          kind: LessonMediaKind.audio,
          title: 'Step Audio A',
          language: LessonMediaLanguage.en,
          reviewStatus: LessonMediaReviewStatus.approved,
          transcript: 'Speaker A: Good morning.',
          durationSeconds: 5.0,
          source: '/lesson-media/english/a1-starter-dialogue.m4a',
        );
        const mediaB = LessonMedia(
          id: 'media_b',
          kind: LessonMediaKind.audio,
          title: 'Quiz Audio B',
          language: LessonMediaLanguage.en,
          reviewStatus: LessonMediaReviewStatus.approved,
          transcript: 'Speaker B: Good evening.',
          durationSeconds: 5.0,
          source: '/lesson-media/english/a1-listening-lecture-time.m4a',
        );

        await tester.pumpWidget(
          ProviderScope(
            overrides: [
              lessonAudioControllerFactoryProvider.overrideWithValue(
                () => controllers[nextIdx++],
              ),
            ],
            child: const MaterialApp(
              home: Scaffold(
                body: SingleChildScrollView(
                  child: Column(
                    children: [
                      LessonMediaWidget(media: mediaA),
                      LessonMediaWidget(media: mediaB),
                    ],
                  ),
                ),
              ),
            ),
          ),
        );
        await tester.pumpAndSettle();

        final playButtons = find.byIcon(Icons.play_arrow_rounded);
        expect(playButtons, findsNWidgets(2));

        await tester.tap(playButtons.first);
        await tester.pump();
        expect(controllerA.state.isPlaying, isTrue);
        expect(controllerB.state.isPlaying, isFalse);

        // Now start second audio while first is still playing
        await tester.tap(find.byIcon(Icons.play_arrow_rounded).first);
        await tester.pump();
        expect(controllerB.state.isPlaying, isTrue);
        expect(controllerA.state.isPlaying, isFalse);
      },
    );

    testWidgets(
      '20 positionStream ticks trigger 0 full-card rebuilds in FlashcardDeckWidget and LessonMediaWidget while updating leaf timestamp',
      (tester) async {
        final fcController = FakeLessonAudioController();
        final cards = starterLessons['lesson_eng_starter']!.steps[2].flashcards!;

        await tester.pumpWidget(
          ProviderScope(
            child: MaterialApp(
              home: Scaffold(
                body: SingleChildScrollView(
                  child: FlashcardDeckWidget(
                    flashcards: cards,
                    audioController: fcController,
                  ),
                ),
              ),
            ),
          ),
        );
        await tester.pumpAndSettle();

        await tester.tap(find.byIcon(Icons.volume_up_rounded));
        await tester.pump();
        expect(fcController.state.isPlaying, isTrue);

        final fcCardBefore = identityHashCode(
          tester.widget<AppCard>(find.byType(AppCard).first),
        );
        for (var i = 1; i <= 20; i++) {
          fcController.emitPosition(Duration(milliseconds: i * 200));
          await tester.pump();
        }
        final fcCardAfter = identityHashCode(
          tester.widget<AppCard>(find.byType(AppCard).first),
        );
        expect(fcCardAfter, equals(fcCardBefore));

        // Now verify LessonMediaWidget updates leaf timestamp with 0 outer AppCard rebuilds
        final mediaController = FakeLessonAudioController(
          simulatedDuration: const Duration(seconds: 10),
        );
        const media = LessonMedia(
          id: 'media_pos_leaf',
          kind: LessonMediaKind.audio,
          title: 'Listening Clip',
          language: LessonMediaLanguage.en,
          reviewStatus: LessonMediaReviewStatus.approved,
          transcript: 'Aziza: Welcome to class.',
          durationSeconds: 10.0,
          source: '/lesson-media/english/a1-starter-dialogue.m4a',
        );

        await tester.pumpWidget(
          ProviderScope(
            key: const ValueKey('media_pos_scope'),
            overrides: [
              lessonAudioControllerFactoryProvider.overrideWithValue(
                () => mediaController,
              ),
            ],
            child: const MaterialApp(
              home: Scaffold(
                body: SingleChildScrollView(
                  child: LessonMediaWidget(media: media),
                ),
              ),
            ),
          ),
        );
        await tester.pumpAndSettle();

        await tester.tap(find.byIcon(Icons.play_arrow_rounded));
        await tester.pump();

        final mediaCardBefore = identityHashCode(
          tester.widget<AppCard>(find.byType(AppCard).first),
        );
        for (var i = 1; i <= 15; i++) {
          mediaController.emitPosition(Duration(milliseconds: i * 200));
          await tester.pump();
        }
        final mediaCardAfter = identityHashCode(
          tester.widget<AppCard>(find.byType(AppCard).first),
        );
        expect(mediaCardAfter, equals(mediaCardBefore));
        expect(find.textContaining('0:03'), findsWidgets);
      },
    );

    testWidgets(
      'pausing or backgrounding while async setAsset is in flight cancels playback (0 play() calls after decode resolves)',
      (tester) async {
        final spyPlayer = _SpyLazyAudioPlayer()
          ..setAssetGate = Completer<Duration?>();
        const media = LessonMedia(
          id: 'media_inflight_pause',
          kind: LessonMediaKind.audio,
          title: 'Async Decode Guard',
          language: LessonMediaLanguage.en,
          reviewStatus: LessonMediaReviewStatus.approved,
          transcript: 'Speaker: Testing background race.',
          durationSeconds: 6.0,
          source: '/lesson-media/english/a1-starter-dialogue.m4a',
        );

        final controller = JustAudioLessonController(player: spyPlayer);
        addTearDown(controller.dispose);

        await tester.pumpWidget(
          ProviderScope(
            overrides: [
              lessonAudioControllerFactoryProvider.overrideWithValue(
                () => controller,
              ),
            ],
            child: const MaterialApp(
              home: Scaffold(
                body: SingleChildScrollView(
                  child: LessonMediaWidget(media: media),
                ),
              ),
            ),
          ),
        );
        await tester.pumpAndSettle();

        // Tap Play -> enters async setAsset
        await tester.tap(find.byIcon(Icons.play_arrow_rounded));
        await tester.pump();
        expect(spyPlayer.setAssetCalls, equals(1));
        expect(spyPlayer.playCalls, equals(0));

        // Simulate app backgrounding BEFORE setAsset completes
        tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.paused);
        await tester.pump();

        // Now resolve native setAsset -> playback MUST NOT start in background!
        spyPlayer.setAssetGate!.complete(const Duration(seconds: 6));
        await tester.pumpAndSettle();

        expect(spyPlayer.playCalls, equals(0));
        expect(controller.state.isPlaying, isFalse);
      },
    );

    test(
      'starting Controller B while Controller A is awaiting setAsset keeps Controller B playing and aborts Controller A',
      () async {
        final playerA = _SpyLazyAudioPlayer()
          ..setAssetGate = Completer<Duration?>();
        final playerB = _SpyLazyAudioPlayer();
        final controllerA = JustAudioLessonController(player: playerA);
        final controllerB = JustAudioLessonController(player: playerB);
        addTearDown(controllerA.dispose);
        addTearDown(controllerB.dispose);

        await controllerA.prepareAssetLazy(
          'assets/lesson_media/english/a1-starter-dialogue.m4a',
          fallbackDuration: const Duration(seconds: 6),
        );
        await controllerB.prepareAssetLazy(
          'assets/lesson_media/english/a1-listening-lecture-time.m4a',
          fallbackDuration: const Duration(seconds: 6),
        );

        final playAFuture = controllerA.play();
        await Future<void>.delayed(Duration.zero);
        expect(playerA.setAssetCalls, equals(1));
        expect(playerA.playCalls, equals(0));

        // User taps Play on B while A is still decoding
        await controllerB.play();
        expect(playerB.playCalls, equals(1));
        expect(controllerB.state.isPlaying, isTrue);

        // Now A's slow setAsset resolves -> A must abort and MUST NOT steal focus from B!
        playerA.setAssetGate!.complete(const Duration(seconds: 6));
        await playAFuture;

        expect(playerA.playCalls, equals(0));
        expect(controllerA.state.isPlaying, isFalse);
        expect(playerB.pauseCalls, equals(0));
        expect(controllerB.state.isPlaying, isTrue);
      },
    );
  });

  group('FIX-P2-28: Keystroke Rebuild Isolation, Virtualized Slivers, Static AppCard, FadeTransition, RepaintBoundary & ResizeImage', () {
    testWidgets(
      'typing in InteractiveLessonScreen free-text TextField triggers 0 root Scaffold rebuilds',
      (tester) async {
        demoSessionActive.value = true;
        final lessonRepo = InMemoryLessonRepository();

        final container = ProviderContainer(
          overrides: [
            lessonRepositoryProvider.overrideWithValue(lessonRepo),
            learnerRepositoryProvider.overrideWithValue(
              InMemoryLearnerRepository(),
            ),
            courseRepositoryProvider.overrideWithValue(
              InMemoryCourseRepository(),
            ),
          ],
        );
        addTearDown(container.dispose);

        await container.read(courseStateNotifierProvider.notifier).init();
        await container
            .read(courseStateNotifierProvider.notifier)
            .selectCourse('course_eng_01');
        await container
            .read(lessonSessionNotifierProvider.notifier)
            .startLesson('lesson_eng_starter');
        // Jump to Step 4 (index 3: free-text introduction input)
        final lessonNotifier = container.read(lessonSessionNotifierProvider.notifier);
        lessonNotifier.nextStep();
        lessonNotifier.nextStep();
        lessonNotifier.nextStep();

        await tester.pumpWidget(
          UncontrolledProviderScope(
            container: container,
            child: const MaterialApp(
              home: InteractiveLessonScreen(),
            ),
          ),
        );
        await tester.pumpAndSettle();

        final scaffoldBefore = identityHashCode(
          tester.widget<Scaffold>(find.byType(Scaffold).first),
        );

        final inputFinder = find.byKey(const Key('free_text_answer_input'));
        expect(inputFinder, findsOneWidget);
        await tester.enterText(inputFinder, 'h');
        await tester.pump();
        await tester.enterText(inputFinder, 'he');
        await tester.pump();
        await tester.enterText(inputFinder, 'hel');
        await tester.pump();
        await tester.enterText(inputFinder, 'hell');
        await tester.pump();
        await tester.enterText(inputFinder, 'hello');
        await tester.pump();

        final scaffoldAfter = identityHashCode(
          tester.widget<Scaffold>(find.byType(Scaffold).first),
        );
        expect(scaffoldAfter, equals(scaffoldBefore));
        expect(
          container.read(lessonSessionNotifierProvider).textAnswer,
          equals('hello'),
        );
      },
    );

    testWidgets(
      'RoadmapScreen uses CustomScrollView + SliverList so offscreen B1 nodes are virtualized on Frame 1',
      (tester) async {
        tester.view.physicalSize = const Size(390, 780);
        tester.view.devicePixelRatio = 1.0;
        addTearDown(tester.view.resetPhysicalSize);
        addTearDown(tester.view.resetDevicePixelRatio);

        demoSessionActive.value = true;
        final learnerRepo = InMemoryLearnerRepository();

        final container = ProviderContainer(
          overrides: [
            learnerRepositoryProvider.overrideWithValue(learnerRepo),
            courseRepositoryProvider.overrideWithValue(
              InMemoryCourseRepository(),
            ),
            lessonRepositoryProvider.overrideWithValue(
              InMemoryLessonRepository(),
            ),
          ],
        );
        addTearDown(container.dispose);

        await container.read(learnerStateNotifierProvider.notifier).loadProfile();
        await container.read(courseStateNotifierProvider.notifier).init();
        await container
            .read(courseStateNotifierProvider.notifier)
            .selectCourse('course_eng_01');
        await container
            .read(learnerStateNotifierProvider.notifier)
            .updateOnboarding(
              courseId: 'course_eng_01',
              goal: OnboardingGoal.mastery,
              dailyMinutes: 15,
              initialLevel: InitialLevel.beginner,
            );
        await container
            .read(roadmapStateNotifierProvider.notifier)
            .loadRoadmap('course_eng_01');

        await tester.pumpWidget(
          UncontrolledProviderScope(
            container: container,
            child: const MaterialApp(
              home: RoadmapScreen(),
            ),
          ),
        );
        await tester.pumpAndSettle();

        expect(find.byType(CustomScrollView), findsOneWidget);
        // Far-bottom upcoming levels (B2..C2) must NOT be eagerly inflated at top scroll offset
        expect(find.textContaining('C2'), findsNothing);
      },
    );

    testWidgets(
      'static AppCard allocates 0 AnimatedContainers, EdTechReveal uses FadeTransition mid-animation, 4 CustomPaints have RepaintBoundary, and Image.asset uses ResizeImage cacheWidth',
      (tester) async {
        // 1. Static AppCard vs Tappable AppCard
        await tester.pumpWidget(
          const MaterialApp(
            home: Scaffold(
              body: AppCard(
                child: Text('Static Content'),
              ),
            ),
          ),
        );
        expect(
          find.descendant(
            of: find.byType(AppCard),
            matching: find.byType(AnimatedContainer),
          ),
          findsNothing,
        );

        // 2. EdTechReveal uses FadeTransition + SlideTransition during active transition (0 Opacity saveLayer)
        await tester.pumpWidget(
          const MaterialApp(
            home: Scaffold(
              body: EdTechReveal(
                index: 1,
                child: Text('Animated Reveal'),
              ),
            ),
          ),
        );
        await tester.pump(const Duration(milliseconds: 220));
        expect(find.byType(FadeTransition), findsWidgets);
        expect(
          find.descendant(
            of: find.byType(EdTechReveal),
            matching: find.byType(Opacity),
          ),
          findsNothing,
        );
        await tester.pumpAndSettle();

        // 3. CustomPaint & waveform RepaintBoundary isolation
        await tester.pumpWidget(
          const MaterialApp(
            home: Scaffold(
              body: SingleChildScrollView(
                child: Column(
                  children: [
                    YolchiAIMascot(size: 48),
                    MathFunctionGraphWidget(functionExpr: '2*x - 4'),
                    AudioSimWaveWidget(
                      transcript: 'Sample transcript',
                      speakerName: 'Aziza',
                    ),
                  ],
                ),
              ),
            ),
          ),
        );
        await tester.pumpAndSettle();
        expect(
          find.descendant(
            of: find.byType(YolchiAIMascot),
            matching: find.byType(RepaintBoundary),
          ),
          findsWidgets,
        );
        expect(
          find.descendant(
            of: find.byType(MathFunctionGraphWidget),
            matching: find.byType(RepaintBoundary),
          ),
          findsWidgets,
        );
        expect(
          find.descendant(
            of: find.byType(AudioSimWaveWidget),
            matching: find.byType(RepaintBoundary),
          ),
          findsWidgets,
        );

        // 4. Image.asset uses DPR-aware ResizeImage (cacheWidth) across LessonMediaWidget, FlashcardDeckWidget & WelcomeScreen
        const imgMedia = LessonMedia(
          id: 'media_img_cache',
          kind: LessonMediaKind.image,
          title: 'Greeting Scene',
          language: LessonMediaLanguage.en,
          reviewStatus: LessonMediaReviewStatus.approved,
          source: '/lesson-media/english/a1-starter-greeting.png',
          alt: 'Aziza and Ben greeting',
        );
        await tester.pumpWidget(
          const ProviderScope(
            child: MaterialApp(
              home: Scaffold(
                body: SingleChildScrollView(
                  child: LessonMediaWidget(media: imgMedia),
                ),
              ),
            ),
          ),
        );
        await tester.pumpAndSettle();
        final mediaImage = tester.widget<Image>(find.byType(Image).first);
        expect(mediaImage.image, isA<CappedAssetImage>());
        final mediaCapped = mediaImage.image as CappedAssetImage;
        expect(mediaCapped.maxDecodeWidth, inInclusiveRange(240, 1080));
        expect(
          mediaCapped.resolveTargetSize(800, 600).width,
          lessThanOrEqualTo(800),
        );
        expect(
          const CappedAssetImage(
            'assets/lesson_media/english/a1-starter-greeting.png',
            maxDecodeWidth: 540,
          ).resolveTargetSize(800, 600).width,
          equals(540),
        );

        final cards = starterLessons['lesson_eng_starter']!.steps[2].flashcards!;
        await tester.pumpWidget(
          ProviderScope(
            child: MaterialApp(
              home: Scaffold(
                body: SingleChildScrollView(
                  child: FlashcardDeckWidget(flashcards: cards),
                ),
              ),
            ),
          ),
        );
        await tester.pumpAndSettle();
        final fcImage = tester.widget<Image>(find.byType(Image).first);
        expect(fcImage.image, isA<CappedAssetImage>());

        SharedPreferences.setMockInitialValues({'product_tour_completed': false});
        await LocalStorageService.load();
        await tester.pumpWidget(
          const ProviderScope(
            child: MaterialApp(
              home: WelcomeScreen(),
            ),
          ),
        );
        await tester.pumpAndSettle();
        final tourImage = tester.widget<Image>(find.byType(Image).first);
        expect(tourImage.image, isA<CappedAssetImage>());
      },
    );

    test(
      'englishCatalogCardLessonIdMap maps all 49 English flashcards as a compile-time const without inflating a1/a2/b1 Lesson maps, and InteractiveLessonScreen narrows listenManual via .select',
      () {
        final expectedMap = <String, String>{};
        for (final lesson in [
          ...a1LessonsData.values,
          ...a2LessonsData.values,
          ...b1LessonsData.values,
        ]) {
          for (final step in lesson.steps) {
            for (final card in step.flashcards ?? const <Never>[]) {
              expectedMap[card.id] = lesson.id;
            }
          }
        }
        expect(englishCatalogCardLessonIdMap.length, equals(49));
        expect(englishCatalogCardLessonIdMap, equals(expectedMap));

        final catalogSrc = _resolveRepoFile(
          'mobile/lib/app/curriculum_catalog.dart',
        ).readAsStringSync();
        expect(
          catalogSrc.contains('a1LessonsData') ||
              catalogSrc.contains('a2LessonsData') ||
              catalogSrc.contains('b1LessonsData'),
          isFalse,
        );
        expect(
          catalogSrc.contains(
            'const Map<String, String> englishCatalogCardLessonIdMap',
          ),
          isTrue,
        );

        final lessonScreenSrc = _resolveRepoFile(
          'mobile/lib/features/lesson/interactive_lesson_screen.dart',
        ).readAsStringSync();
        expect(
          RegExp(
            r'ref\.listenManual\(\s*lessonSessionNotifierProvider\.select\(',
          ).hasMatch(lessonScreenSrc),
          isTrue,
        );
      },
    );
  });
}
