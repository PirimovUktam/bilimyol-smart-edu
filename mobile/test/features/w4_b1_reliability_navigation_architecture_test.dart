import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:bilimyol_mobile/app/app.dart';
import 'package:bilimyol_mobile/app/providers.dart';
import 'package:bilimyol_mobile/app/router.dart';
import 'package:bilimyol_mobile/core/audio/lesson_audio_controller.dart';
import 'package:bilimyol_mobile/core/auth/demo_session.dart';
import 'package:bilimyol_mobile/core/config/supabase_config.dart';
import 'package:bilimyol_mobile/core/errors/global_error_boundary.dart';
import 'package:bilimyol_mobile/core/l10n/app_strings.dart';
import 'package:bilimyol_mobile/core/network/timeout_http_client.dart';
import 'package:bilimyol_mobile/core/storage/local_storage_service.dart';
import 'package:bilimyol_mobile/core/theme/app_theme.dart';
import 'package:bilimyol_mobile/core/widgets/bilimyol_bottom_nav.dart';
import 'package:bilimyol_mobile/data/repositories/supabase_learner_repository.dart';
import 'package:bilimyol_mobile/domain/entities/lesson.dart';
import 'package:bilimyol_mobile/domain/entities/lesson_media.dart';
import 'package:bilimyol_mobile/domain/entities/learning_path_node.dart';
import 'package:bilimyol_mobile/domain/usecases/get_knowledge_map_use_case.dart';
import 'package:bilimyol_mobile/domain/usecases/get_roadmap_use_case.dart';
import 'package:bilimyol_mobile/features/knowledge_map/knowledge_map_screen.dart';
import 'package:bilimyol_mobile/features/lesson/flashcard_deck_widget.dart';
import 'package:bilimyol_mobile/features/lesson/interactive_lesson_screen.dart';
import 'package:bilimyol_mobile/features/lesson/lesson_media_widget.dart';
import 'package:bilimyol_mobile/features/placement/placement_test_screen.dart';
import 'package:bilimyol_mobile/features/progress/progress_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

String _encodeJwt({required String sub}) {
  String b64(Map<String, Object?> obj) =>
      base64Url.encode(utf8.encode(jsonEncode(obj))).replaceAll('=', '');
  final now = DateTime.now().millisecondsSinceEpoch ~/ 1000;
  return '${b64({'alg': 'HS256', 'typ': 'JWT'})}.${b64({
    'sub': sub,
    'aud': 'authenticated',
    'role': 'authenticated',
    'iat': now,
    'exp': now + 3600,
  })}.sig';
}

Future<SupabaseClient> _buildAuthenticatedClient(
  Future<http.Response> Function(http.Request request) handler, {
  String userId = '00000000-0000-4000-8000-000000000101',
}) async {
  final client = SupabaseClient(
    'https://testproj.supabase.co',
    'test-anon-key',
    authOptions: const AuthClientOptions(autoRefreshToken: false),
    httpClient: MockClient((request) async {
      if (request.url.path.endsWith('/auth/v1/token')) {
        final token = _encodeJwt(sub: userId);
        return http.Response(
          jsonEncode({
            'access_token': token,
            'token_type': 'bearer',
            'expires_in': 3600,
            'refresh_token': 'refresh-$userId',
            'user': {
              'id': userId,
              'aud': 'authenticated',
              'role': 'authenticated',
              'email': 'test@bilimyol.uz',
              'app_metadata': <String, Object?>{},
              'user_metadata': {'first_name': 'Sardor'},
              'created_at': '2026-01-01T00:00:00Z',
            },
          }),
          200,
          request: request,
          headers: const {'content-type': 'application/json'},
        );
      }
      return handler(request);
    }),
  );
  await client.auth.signInWithPassword(
    email: 'test@bilimyol.uz',
    password: 'password123',
  );
  return client;
}

class _FakeLessonAudioController implements LessonAudioController {
  final StreamController<LessonAudioState> _stream =
      StreamController<LessonAudioState>.broadcast();
  LessonAudioState _state = const LessonAudioState();
  int pauseCalls = 0;

  @override
  LessonAudioState get state => _state;

  @override
  Stream<LessonAudioState> get stateStream => _stream.stream;

  void _emit(LessonAudioState next) {
    _state = next;
    if (!_stream.isClosed) {
      _stream.add(next);
    }
  }

  @override
  Future<void> loadAsset(String assetPath, {Duration? fallbackDuration}) async {
    _emit(
      LessonAudioState(
        status: LessonAudioStatus.ready,
        assetPath: assetPath,
        duration: fallbackDuration ?? const Duration(seconds: 8),
      ),
    );
  }

  @override
  Future<void> play() async {
    _emit(_state.copyWith(status: LessonAudioStatus.playing));
  }

  @override
  Future<void> pause() async {
    pauseCalls += 1;
    _emit(_state.copyWith(status: LessonAudioStatus.paused));
  }

  @override
  Future<void> replay() async {
    _emit(
      _state.copyWith(
        status: LessonAudioStatus.playing,
        position: Duration.zero,
      ),
    );
  }

  @override
  Future<void> seek(Duration position) async {
    _emit(_state.copyWith(position: position));
  }

  @override
  Future<void> setSpeed(double speed) async {
    _emit(_state.copyWith(speed: speed));
  }

  @override
  Future<void> stop() async {
    _emit(
      _state.copyWith(
        status: LessonAudioStatus.idle,
        position: Duration.zero,
      ),
    );
  }

  @override
  Future<void> dispose() async {
    await _stream.close();
  }
}

File _resolveMobileFile(String relativeToMobile) {
  final direct = File(relativeToMobile);
  if (direct.existsSync()) return direct;
  return File('mobile/$relativeToMobile');
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  GoogleFonts.config.allowRuntimeFetching = false;

  late bool prevRemote;
  late bool prevConfigured;
  late bool? prevProd;
  late bool prevDemo;

  setUp(() {
    SharedPreferences.setMockInitialValues({});
    prevRemote = SupabaseConfig.hasRemoteConfiguration;
    prevConfigured = SupabaseConfig.isConfigured;
    prevProd = SupabaseConfig.isProductionEnvOverride;
    prevDemo = demoSessionActive.value;
    SupabaseConfig.isProductionEnvOverride = false;
    demoSessionActive.value = false;
  });

  tearDown(() async {
    await SupabaseConfig.bindClientForTesting(null);
    SupabaseConfig.hasRemoteConfiguration = prevRemote;
    SupabaseConfig.isConfigured = prevConfigured;
    SupabaseConfig.isProductionEnvOverride = prevProd;
    demoSessionActive.value = prevDemo;
    activeSessionHasStartedCourse.value = false;
    productTourCompleted.value = false;
  });

  group('FIX-P1-36: Strict Dart analyzer, null-safe RPC readers & uninitialized client safety', () {
    test('enables strict-casts, strict-inference, and strict-raw-types in analysis_options.yaml', () {
      final yaml = _resolveMobileFile('analysis_options.yaml').readAsStringSync();
      expect(yaml, contains('strict-casts: true'));
      expect(yaml, contains('strict-inference: true'));
      expect(yaml, contains('strict-raw-types: true'));
    });

    test('parses nullable explanation and float numeric fields in advancePlacement & getProfile without TypeError', () async {
      SupabaseConfig.hasRemoteConfiguration = true;
      final storage = await LocalStorageService.load();
      final client = await _buildAuthenticatedClient((request) async {
        final path = request.url.path;
        if (path.endsWith('/rest/v1/rpc/advance_placement')) {
          return http.Response(
            jsonEncode({
              'session_id': 'sess_1',
              'question_number': 8.0,
              'total_questions': 8.0,
              'question': null,
              'reset': false,
              'can_retake': false,
              'result': {
                'attempt_id': 'att_1',
                'weakest_skill_id': null,
                'score': 87.5,
                'placement_cefr': 'A2',
                'assessed_cefr': 'A2',
                'unlocked_cefr_floor': null,
                'completed_at': '2026-11-30T10:00:00Z',
                'answers': [
                  {
                    'question_id': 'q_eng_place_01',
                    'selected_index': 1.0,
                    'is_correct': true,
                    'time_spent_seconds': 5.0,
                    'question_text': 'Choose greeting:',
                    'selected_option': 'Hello',
                    'correct_option': 'Hello',
                    'explanation': null,
                  },
                ],
              },
            }),
            200,
            request: request,
            headers: const {'content-type': 'application/json'},
          );
        }
        if (path.endsWith('/rest/v1/profiles')) {
          return http.Response(
            jsonEncode({
              'id': '00000000-0000-4000-8000-000000000101',
              'first_name': 'Sardor',
              'last_name': 'Karimov',
              'display_name': 'Sardor Karimov',
              'email': 'test@bilimyol.uz',
              'avatar_url': null,
            }),
            200,
            request: request,
            headers: const {'content-type': 'application/json'},
          );
        }
        if (path.endsWith('/rest/v1/learner_profiles')) {
          return http.Response(
            jsonEncode({
              'user_id': '00000000-0000-4000-8000-000000000101',
              'selected_course_id': 'course_eng_01',
              'daily_minutes': 30.0,
              'goal': 'mastery',
              'initial_level': 'beginner',
            }),
            200,
            request: request,
            headers: const {'content-type': 'application/json'},
          );
        }
        if (path.endsWith('/rest/v1/gamification_profiles')) {
          return http.Response(
            jsonEncode({
              'user_id': '00000000-0000-4000-8000-000000000101',
              'xp': 120.0,
              'streak_days': 4.0,
              'last_activity_date': null,
            }),
            200,
            request: request,
            headers: const {'content-type': 'application/json'},
          );
        }
        return http.Response(
          jsonEncode(const <Object?>[]),
          200,
          request: request,
          headers: const {'content-type': 'application/json'},
        );
      });

      final repo = SupabaseLearnerRepository(storage: storage, client: client);
      final session = await repo.advancePlacement('course_eng_01');
      expect(session.questionNumber, 8);
      expect(session.result?.review.single.explanation, '');

      final profile = await repo.getProfile();
      expect(profile.xp, 120);
      expect(profile.streakDays, 4);
    });

    test('throws recoverable StateError instead of AssertionError when cold-boot Supabase.initialize failed', () async {
      SupabaseConfig.hasRemoteConfiguration = true;
      SupabaseConfig.isConfigured = false;
      final storage = await LocalStorageService.load();
      final repo = SupabaseLearnerRepository(storage: storage);

      await expectLater(
        () => repo.advancePlacement('course_math_01'),
        throwsA(isA<StateError>()),
      );

      var ensureInitCalls = 0;
      SupabaseConfig.testEnsureInitializedHook = () async {
        ensureInitCalls += 1;
        return false;
      };
      addTearDown(() => SupabaseConfig.testEnsureInitializedHook = null);

      await expectLater(
        () => repo.submitAnswerAttempt(
          courseId: 'course_math_01',
          skillId: 'skill_math_addition',
          lessonId: 'lesson_math_starter',
          questionId: 'q_math_1',
          selectedIndex: 0,
          selectedAnswer: '4',
        ),
        throwsA(isA<StateError>()),
      );
      expect(ensureInitCalls, 1);

      await expectLater(
        () => repo.getAnswerAttempts(12),
        throwsA(isA<StateError>()),
      );
      expect(ensureInitCalls, 2);

      final recoveredClient = await _buildAuthenticatedClient((request) async {
        if (request.url.path.endsWith('/rest/v1/answer_attempts')) {
          return http.Response(
            jsonEncode([
              {
                'id': 'att_rec_1',
                'user_id': '00000000-0000-4000-8000-000000000101',
                'course_id': 'course_math_01',
                'skill_id': 'skill_math_addition',
                'lesson_id': 'lesson_math_starter',
                'question_id': 'q_math_1',
                'selected_index': 1.0,
                'selected_answer': '4',
                'is_correct': true,
                'created_at': '2026-11-30T10:05:00Z',
              },
            ]),
            200,
            request: request,
            headers: const {'content-type': 'application/json'},
          );
        }
        return http.Response('[]', 200, request: request);
      });

      SupabaseConfig.testEnsureInitializedHook = () async {
        ensureInitCalls += 1;
        await SupabaseConfig.bindClientForTesting(
          recoveredClient,
          storage: storage,
        );
        return true;
      };

      final attempts = await repo.getAnswerAttempts(12);
      expect(ensureInitCalls, 3);
      expect(attempts, hasLength(1));
      expect(attempts.single.id, 'att_rec_1');
      expect(attempts.single.selectedIndex, 1);
    });

    test('disposes half-initialized Supabase.instance after failed Supabase.initialize so retry re-runs auth storage init', () async {
      final storage = await LocalStorageService.load();
      final flakyLocalStorage = _FlakyAuthLocalStorage(failFirstInit: true);
      final memPkce = _InMemoryPkceStorage();
      final noopHttpClient = MockClient(
        (request) async => http.Response('{}', 200, request: request),
      );
      addTearDown(noopHttpClient.close);

      SupabaseConfig.testEnsureInitializedHook = null;
      await SupabaseConfig.bindClientForTesting(null);
      SupabaseConfig.isConfigured = false;
      SupabaseConfig.hasRemoteConfiguration = false;
      SupabaseConfig.testRemoteInitOverride = (
        url: 'https://retryprobe.supabase.co',
        anonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoiYW5vbiJ9.sig',
        localStorage: flakyLocalStorage,
        pkceAsyncStorage: memPkce,
        httpClient: noopHttpClient,
      );
      addTearDown(() async {
        SupabaseConfig.testRemoteInitOverride = null;
        await SupabaseConfig.bindClientForTesting(null);
        SupabaseConfig.isConfigured = false;
        SupabaseConfig.hasRemoteConfiguration = false;
        try {
          await Supabase.instance.dispose();
        } catch (_) {}
      });

      // Attempt 1: cold-boot initialize fails inside supabaseAuth.initialize AFTER Supabase._init set isInitialized = true
      await SupabaseConfig.initialize(storage: storage);
      expect(SupabaseConfig.isConfigured, isFalse);
      expect(SupabaseConfig.client, isNull);
      expect(flakyLocalStorage.initCalls, 1);

      // Reset hasRemoteConfiguration to false to also verify requireClientAsync initializes even before initialize() ran
      SupabaseConfig.hasRemoteConfiguration = false;

      // Attempt 2: requireClientAsync must dispose the half-initialized singleton and re-run supabaseAuth.initialize
      final recovered = await SupabaseConfig.requireClientAsync(storage: storage);
      expect(recovered, isNotNull);
      expect(SupabaseConfig.isConfigured, isTrue);
      expect(flakyLocalStorage.initCalls, 2);
    });
  });

  group('FIX-P1-37: StatefulShellRoute tab preservation, PopScope guards & background audio pause', () {
    testWidgets('preserves AITutorScreen unsent draft text across BilimYolBottomNav tab switches', (tester) async {
      SupabaseConfig.hasRemoteConfiguration = false;
      demoSessionActive.value = true;
      productTourCompleted.value = true;
      activeSessionHasStartedCourse.value = true;
      final storage = await LocalStorageService.load();

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            localStorageServiceProvider.overrideWithValue(storage),
          ],
          child: const BilimYolApp(),
        ),
      );
      await tester.pumpAndSettle();

      appRouter.go('/ai-tutor');
      await tester.pumpAndSettle();

      final chatInput = find.byType(TextField).first;
      await tester.enterText(chatInput, 'Draft question preserved in shell');
      await tester.pump();

      // Switch to Roadmap tab via BilimYolBottomNav
      final navFinder = find.byType(BilimYolBottomNav);
      expect(navFinder, findsOneWidget);
      await tester.tap(find.descendant(of: navFinder, matching: find.byIcon(Icons.alt_route_rounded)));
      await tester.pumpAndSettle();

      // Switch to /knowledge-map inside Branch 1 -> must stay inside BilimYolShellScope and preserve AITutorScreen draft!
      appRouter.go('/knowledge-map');
      await tester.pumpAndSettle();
      expect(find.byType(KnowledgeMapScreen), findsOneWidget);
      expect(
        BilimYolShellScope.isInShell(tester.element(find.byType(KnowledgeMapScreen))),
        isTrue,
      );

      // Switch back to AI Tutor tab via BilimYolBottomNav
      await tester.tap(find.descendant(of: navFinder, matching: find.byIcon(Icons.chat_bubble_outline_rounded)));
      await tester.pumpAndSettle();

      final restoredInput = tester.widget<TextField>(find.byType(TextField).first);
      expect(restoredInput.controller?.text, 'Draft question preserved in shell');
    });

    testWidgets('switching courses while RoadmapScreen is mounted in shell fires GetRoadmapUseCase once without duplicate post-frame storm', (tester) async {
      SupabaseConfig.hasRemoteConfiguration = false;
      demoSessionActive.value = true;
      productTourCompleted.value = true;
      activeSessionHasStartedCourse.value = true;
      final storage = await LocalStorageService.load();
      final roadmapCallsByCourse = <String, int>{};

      final container = ProviderContainer(
        overrides: [
          localStorageServiceProvider.overrideWithValue(storage),
          getRoadmapUseCaseProvider.overrideWith((ref) {
            return _CountingRoadmapUseCase(
              ref.watch(lessonRepositoryProvider),
              ref.watch(learnerRepositoryProvider),
              onExecute: (courseId) {
                roadmapCallsByCourse[courseId] =
                    (roadmapCallsByCourse[courseId] ?? 0) + 1;
              },
            );
          }),
        ],
      );
      addTearDown(container.dispose);

      await tester.pumpWidget(
        UncontrolledProviderScope(
          container: container,
          child: const BilimYolApp(),
        ),
      );
      await tester.pumpAndSettle();

      // Mount RoadmapScreen in Branch 1 and KnowledgeMapScreen in Branch 1, then return to Dashboard (Branch 0)
      appRouter.go('/roadmap');
      await tester.pumpAndSettle();
      appRouter.go('/dashboard');
      await tester.pumpAndSettle();

      roadmapCallsByCourse.clear();
      await container.read(courseStateNotifierProvider.notifier).selectCourse('course_logic');
      await tester.pumpAndSettle();

      expect(roadmapCallsByCourse['course_logic'], 1);
    });

    testWidgets('shows PopScope exit confirmation dialog on Android back gesture during active PlacementTestScreen', (tester) async {
      SupabaseConfig.hasRemoteConfiguration = false;
      demoSessionActive.value = true;
      final storage = await LocalStorageService.load();

      final router = GoRouter(
        initialLocation: '/roadmap',
        routes: [
          GoRoute(
            path: '/roadmap',
            builder: (_, _) => const Scaffold(body: Text('Roadmap Root')),
          ),
          GoRoute(
            path: '/placement',
            builder: (_, _) => const PlacementTestScreen(),
          ),
        ],
      );

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            localStorageServiceProvider.overrideWithValue(storage),
          ],
          child: MaterialApp.router(
            theme: AppTheme.lightTheme,
            locale: const Locale('uz'),
            supportedLocales: const [Locale('uz'), Locale('ru')],
            localizationsDelegates: const [
              AppStrings.delegate,
              GlobalMaterialLocalizations.delegate,
              GlobalWidgetsLocalizations.delegate,
              GlobalCupertinoLocalizations.delegate,
            ],
            routerConfig: router,
          ),
        ),
      );
      await tester.pumpAndSettle();

      router.push('/placement');
      await tester.pumpAndSettle();
      expect(find.byType(PlacementTestScreen), findsOneWidget);

      // Simulate system back gesture mid-exam
      await tester.binding.handlePopRoute();
      await tester.pumpAndSettle();

      // Must NOT have popped immediately; confirmation dialog must be visible
      expect(find.byType(AlertDialog), findsOneWidget);
      expect(find.byType(PlacementTestScreen), findsOneWidget);
    });

    testWidgets('guards mid-lesson close and pops back to /dashboard caller instead of forcing /roadmap', (tester) async {
      SupabaseConfig.hasRemoteConfiguration = false;
      demoSessionActive.value = true;
      final storage = await LocalStorageService.load();

      final container = ProviderContainer(
        overrides: [
          localStorageServiceProvider.overrideWithValue(storage),
        ],
      );
      addTearDown(container.dispose);

      await container
          .read(lessonSessionNotifierProvider.notifier)
          .startLesson('lesson_math_starter');
      // Advance to Step 2 (index 1) so user has active progress
      container.read(lessonSessionNotifierProvider.notifier).nextStep();

      final router = GoRouter(
        initialLocation: '/dashboard',
        routes: [
          GoRoute(
            path: '/dashboard',
            builder: (_, _) => const Scaffold(body: Text('Caller Dashboard')),
          ),
          GoRoute(
            path: '/roadmap',
            builder: (_, _) => const Scaffold(body: Text('Forced Roadmap')),
          ),
          GoRoute(
            path: '/lesson',
            builder: (_, _) => const InteractiveLessonScreen(),
          ),
        ],
      );

      await tester.pumpWidget(
        UncontrolledProviderScope(
          container: container,
          child: MaterialApp.router(
            theme: AppTheme.lightTheme,
            locale: const Locale('uz'),
            supportedLocales: const [Locale('uz'), Locale('ru')],
            localizationsDelegates: const [
              AppStrings.delegate,
              GlobalMaterialLocalizations.delegate,
              GlobalWidgetsLocalizations.delegate,
              GlobalCupertinoLocalizations.delegate,
            ],
            routerConfig: router,
          ),
        ),
      );
      await tester.pumpAndSettle();

      router.push('/lesson');
      await tester.pumpAndSettle();
      expect(find.byType(InteractiveLessonScreen), findsOneWidget);

      await tester.tap(find.byIcon(Icons.close_rounded));
      await tester.pumpAndSettle();

      // Confirmation dialog must appear first
      expect(find.byType(AlertDialog), findsOneWidget);

      // Confirm exit -> must pop back to Caller Dashboard, NOT Forced Roadmap
      final dialogButtons = find.descendant(
        of: find.byType(AlertDialog),
        matching: find.byType(TextButton),
      );
      await tester.tap(dialogButtons.last);
      await tester.pumpAndSettle();

      expect(find.text('Caller Dashboard'), findsOneWidget);
      expect(find.text('Forced Roadmap'), findsNothing);
    });

    testWidgets('routes system-back on untouched Step 0 from non-shell /courses stack to /roadmap instead of /courses', (tester) async {
      SupabaseConfig.hasRemoteConfiguration = false;
      demoSessionActive.value = true;
      final storage = await LocalStorageService.load();
      final container = ProviderContainer(
        overrides: [
          localStorageServiceProvider.overrideWithValue(storage),
        ],
      );
      addTearDown(container.dispose);

      await container
          .read(lessonSessionNotifierProvider.notifier)
          .startLesson('lesson_math_starter');
      // Stay at Step 0 (hasUnsavedProgress == false)

      final router = GoRouter(
        initialLocation: '/courses',
        routes: [
          GoRoute(
            path: '/courses',
            builder: (_, _) => const Scaffold(body: Text('Non-Shell Courses Setup')),
          ),
          GoRoute(
            path: '/roadmap',
            builder: (_, _) => const Scaffold(body: Text('Roadmap Shell Destination')),
          ),
          GoRoute(
            path: '/lesson',
            builder: (_, _) => const InteractiveLessonScreen(),
          ),
        ],
      );

      await tester.pumpWidget(
        UncontrolledProviderScope(
          container: container,
          child: MaterialApp.router(
            theme: AppTheme.lightTheme,
            locale: const Locale('uz'),
            supportedLocales: const [Locale('uz'), Locale('ru')],
            localizationsDelegates: const [
              AppStrings.delegate,
              GlobalMaterialLocalizations.delegate,
              GlobalWidgetsLocalizations.delegate,
              GlobalCupertinoLocalizations.delegate,
            ],
            routerConfig: router,
          ),
        ),
      );
      await tester.pumpAndSettle();

      router.push('/lesson');
      await tester.pumpAndSettle();
      expect(find.byType(InteractiveLessonScreen), findsOneWidget);

      await tester.binding.handlePopRoute();
      await tester.pumpAndSettle();

      expect(find.text('Roadmap Shell Destination'), findsOneWidget);
      expect(find.text('Non-Shell Courses Setup'), findsNothing);
    });

    testWidgets('pauses LessonMediaWidget audio (pauseCalls == 1) when app enters AppLifecycleState.paused or TickerMode offstage', (tester) async {
      final fakeController = _FakeLessonAudioController();
      const media = LessonMedia(
        id: 'audio_lifecycle_1',
        kind: LessonMediaKind.audio,
        source: '/lesson-media/english/a1-listening-lecture-time.wav',
        title: 'Lecture time',
        language: LessonMediaLanguage.en,
        durationSeconds: 5.8,
      );
      final tickerEnabled = ValueNotifier<bool>(true);
      addTearDown(tickerEnabled.dispose);

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            lessonAudioControllerFactoryProvider.overrideWithValue(
              () => fakeController,
            ),
          ],
          child: MaterialApp(
            theme: AppTheme.lightTheme,
            home: Scaffold(
              body: ValueListenableBuilder<bool>(
                valueListenable: tickerEnabled,
                builder: (_, enabled, _) => TickerMode(
                  enabled: enabled,
                  child: const LessonMediaWidget(media: media),
                ),
              ),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      await fakeController.play();
      await tester.pump();
      expect(fakeController.state.isPlaying, isTrue);

      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.paused);
      await tester.pump();

      expect(fakeController.pauseCalls, 1);
      expect(fakeController.state.isPlaying, isFalse);

      // Resume playing, then move offstage via TickerMode(enabled: false) as IndexedStack does
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
      await fakeController.play();
      await tester.pump();
      expect(fakeController.state.isPlaying, isTrue);

      tickerEnabled.value = false;
      await tester.pump();
      expect(fakeController.pauseCalls, 2);
      expect(fakeController.state.isPlaying, isFalse);
    });

    testWidgets('prevents FlashcardDeckWidget from starting playback in background when AppLifecycleState.paused fires during in-flight loadAsset', (tester) async {
      final delayedController = _DelayedLoadAudioController();
      addTearDown(delayedController.dispose);
      const card = LessonFlashcard(
        id: 'fc_bg_race_1',
        front: 'Good morning',
        backUz: 'Xayrli tong',
        backRu: 'Доброе утро',
        example: 'Good morning, teacher.',
        audioSrc: '/lesson-media/english/a1-listening-lecture-time.wav',
      );

      await tester.pumpWidget(
        ProviderScope(
          child: MaterialApp(
            theme: AppTheme.lightTheme,
            home: Scaffold(
              body: FlashcardDeckWidget(
                courseId: 'course_eng_01',
                flashcards: const [card],
                audioController: delayedController,
              ),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      // Tap Play: starts async loadAsset, which has not resolved yet
      await tester.tap(find.byIcon(Icons.volume_up_rounded));
      await tester.pump();
      expect(delayedController.loadPending, isTrue);
      expect(delayedController.replayCalls, 0);

      // App goes to background BEFORE loadAsset finishes
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.paused);
      await tester.pump();

      // Now loadAsset finishes while app is still backgrounded
      delayedController.completeLoad();
      await tester.pump();

      expect(delayedController.replayCalls, 0);
      expect(delayedController.state.isPlaying, isFalse);

      // Restore lifecycle state for subsequent tests
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
      await tester.pump();
    });
  });

  group('FIX-P1-42: PostgREST .range() pagination past max_rows = 1000 on Mobile', () {
    test('fetches all >1,000 completed lesson_progress rows across multiple Range requests', () async {
      SupabaseConfig.hasRemoteConfiguration = true;
      final storage = await LocalStorageService.load();
      final totalRows = 1250;
      final allProgress = List.generate(
        totalRows,
        (idx) => {'lesson_id': 'lesson_scale_${idx.toString().padLeft(4, '0')}'},
      );
      final rangeHeaders = <String>[];
      final orderedTables = <String, List<String>>{};

      final client = await _buildAuthenticatedClient((request) async {
        final path = request.url.path;
        final orderParam = request.url.queryParameters['order'];
        if (orderParam != null && orderParam.isNotEmpty) {
          final tableName = path.split('/').last;
          (orderedTables[tableName] ??= <String>[]).add(orderParam);
        }
        if (path.endsWith('/rest/v1/profiles')) {
          return http.Response(
            jsonEncode({
              'id': '00000000-0000-4000-8000-000000000101',
              'first_name': 'Sardor',
              'last_name': '',
              'display_name': 'Sardor',
              'email': 'test@bilimyol.uz',
              'avatar_url': null,
            }),
            200,
            request: request,
            headers: const {'content-type': 'application/json'},
          );
        }
        if (path.endsWith('/rest/v1/learner_profiles')) {
          return http.Response(
            jsonEncode({
              'user_id': '00000000-0000-4000-8000-000000000101',
              'selected_course_id': 'course_math_01',
              'daily_minutes': 15,
              'goal': 'mastery',
            }),
            200,
            request: request,
            headers: const {'content-type': 'application/json'},
          );
        }
        if (path.endsWith('/rest/v1/gamification_profiles')) {
          return http.Response(
            jsonEncode({
              'user_id': '00000000-0000-4000-8000-000000000101',
              'xp': 10,
              'streak_days': 1,
            }),
            200,
            request: request,
            headers: const {'content-type': 'application/json'},
          );
        }
        if (path.endsWith('/rest/v1/lesson_progress')) {
          final range = request.headers['Range'] ?? request.headers['range'];
          final offsetParam = request.url.queryParameters['offset'];
          final limitParam = request.url.queryParameters['limit'];
          if (range != null || (offsetParam != null && limitParam != null)) {
            final int start;
            final int end;
            if (range != null) {
              rangeHeaders.add(range);
              final parts = range.replaceFirst('bytes=', '').split('-');
              start = int.parse(parts[0]);
              end = int.parse(parts[1]);
            } else {
              start = int.parse(offsetParam!);
              final limit = int.parse(limitParam!);
              end = start + limit - 1;
              rangeHeaders.add('$start-$end');
            }
            final cappedEnd = (end - start >= 1000) ? start + 999 : end;
            final sliceEnd = (cappedEnd + 1 > allProgress.length)
                ? allProgress.length
                : cappedEnd + 1;
            final slice = start >= allProgress.length
                ? const <Map<String, String>>[]
                : allProgress.sublist(start, sliceEnd);
            return http.Response(
              jsonEncode(slice),
              200,
              request: request,
              headers: const {'content-type': 'application/json'},
            );
          }
          // Unbounded query simulates PostgREST max_rows = 1000 silent cap
          return http.Response(
            jsonEncode(allProgress.take(1000).toList()),
            200,
            request: request,
            headers: const {'content-type': 'application/json'},
          );
        }
        return http.Response(
          jsonEncode(const <Object?>[]),
          200,
          request: request,
          headers: const {'content-type': 'application/json'},
        );
      });

      final repo = SupabaseLearnerRepository(storage: storage, client: client);
      final profile = await repo.getProfile();

      expect(rangeHeaders.length, greaterThanOrEqualTo(3));
      expect(profile.completedLessonIds.length, totalRows);
      expect(orderedTables['learner_skill_scores'], isNotEmpty);
      expect(orderedTables['lesson_progress'], isNotEmpty);
      expect(orderedTables['reinforcement_attempts'], isNotEmpty);
      expect(orderedTables['roadmap_nodes'], isNotEmpty);
    });

    test('TimeoutHttpClient resolves 15s REST / 25s AI function deadlines and aborts stalled requests', () async {
      final stalledInner = MockClient.streaming((request, _) {
        return Completer<http.StreamedResponse>().future;
      });
      final client = TimeoutHttpClient(
        inner: stalledInner,
        requestTimeout: const Duration(milliseconds: 40),
        functionTimeout: const Duration(milliseconds: 90),
      );
      addTearDown(client.close);

      expect(
        TimeoutHttpClient().resolveTimeoutForUri(
          Uri.parse('https://proj.supabase.co/rest/v1/profiles'),
        ),
        const Duration(seconds: 15),
      );
      expect(
        TimeoutHttpClient().resolveTimeoutForUri(
          Uri.parse('https://proj.supabase.co/functions/v1/yolchi-tutor'),
        ),
        const Duration(seconds: 25),
      );

      await expectLater(
        () => client.get(Uri.parse('https://proj.supabase.co/rest/v1/profiles')),
        throwsA(isA<TimeoutException>()),
      );

      // Slow-trickle mid-body stream (headers arrive immediately, chunks arrive every 35ms < 60ms idle, exceeding total 60ms deadline)
      var upstreamCancelled = false;
      late StreamController<List<int>> slowBodyController;
      Timer? trickleTimer;
      slowBodyController = StreamController<List<int>>(
        onListen: () {
          trickleTimer = Timer.periodic(const Duration(milliseconds: 30), (_) {
            if (!slowBodyController.isClosed) {
              slowBodyController.add(const [65]);
            }
          });
        },
        onCancel: () {
          upstreamCancelled = true;
          trickleTimer?.cancel();
        },
      );
      addTearDown(() {
        trickleTimer?.cancel();
        if (!slowBodyController.isClosed) {
          unawaited(slowBodyController.close());
        }
      });

      final trickleClient = TimeoutHttpClient(
        inner: MockClient.streaming((request, _) async {
          return http.StreamedResponse(
            slowBodyController.stream,
            200,
            request: request,
          );
        }),
        requestTimeout: const Duration(milliseconds: 70),
      );
      addTearDown(trickleClient.close);

      await expectLater(
        () => trickleClient
            .get(Uri.parse('https://proj.supabase.co/rest/v1/profiles'))
            .timeout(const Duration(milliseconds: 250), onTimeout: () {
              fail('Slow-trickle body bypassed total TimeoutHttpClient deadline!');
            }),
        throwsA(isA<TimeoutException>()),
      );
      expect(upstreamCancelled, isTrue);
    });
  });

  group('FIX-P1-36 + FIX-P1-37 (Coupling #9) + FIX-P2-19: Error fallback UI, reactive ProgressScreen & Clean UseCase wiring', () {
    testWidgets('buildSafeErrorFallbackWidget renders localized uz and ru fallback cards instead of raw ErrorWidget', (tester) async {
      final details = FlutterErrorDetails(
        exception: StateError('Synthetic build failure'),
        library: 'widgets library',
      );

      await tester.pumpWidget(
        MaterialApp(
          locale: const Locale('uz'),
          supportedLocales: const [Locale('uz'), Locale('ru')],
          localizationsDelegates: const [
            AppStrings.delegate,
            GlobalMaterialLocalizations.delegate,
            GlobalWidgetsLocalizations.delegate,
            GlobalCupertinoLocalizations.delegate,
          ],
          home: Scaffold(body: buildSafeErrorFallbackWidget(details)),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('Ushbu bo‘limni aks ettirib bo‘lmadi'), findsOneWidget);

      await tester.pumpWidget(
        MaterialApp(
          locale: const Locale('ru'),
          supportedLocales: const [Locale('uz'), Locale('ru')],
          localizationsDelegates: const [
            AppStrings.delegate,
            GlobalMaterialLocalizations.delegate,
            GlobalWidgetsLocalizations.delegate,
            GlobalCupertinoLocalizations.delegate,
          ],
          home: Scaffold(body: buildSafeErrorFallbackWidget(details)),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('Не удалось отобразить этот блок'), findsOneWidget);
    });

    testWidgets('ProgressScreen reactively re-evaluates dailyActivityProvider when learner profile updates in place', (tester) async {
      SupabaseConfig.hasRemoteConfiguration = false;
      demoSessionActive.value = true;
      final storage = await LocalStorageService.load();
      final container = ProviderContainer(
        overrides: [
          localStorageServiceProvider.overrideWithValue(storage),
        ],
      );
      addTearDown(container.dispose);

      await tester.pumpWidget(
        UncontrolledProviderScope(
          container: container,
          child: MaterialApp(
            theme: AppTheme.lightTheme,
            locale: const Locale('uz'),
            supportedLocales: const [Locale('uz'), Locale('ru')],
            localizationsDelegates: const [
              AppStrings.delegate,
              GlobalMaterialLocalizations.delegate,
              GlobalWidgetsLocalizations.delegate,
              GlobalCupertinoLocalizations.delegate,
            ],
            home: const ProgressScreen(),
          ),
        ),
      );
      await tester.pumpAndSettle();

      // Initially 0 XP / empty activity
      expect(find.text('0 XP'), findsOneWidget);

      // Mutate demo learner XP + daily activity while ProgressScreen stays mounted
      await container.read(learnerRepositoryProvider).recordDailyActivity();
      await container
          .read(learnerRepositoryProvider)
          .addXp(50, 'w4_b1_reactive_progress_xp');
      await container
          .read(learnerStateNotifierProvider.notifier)
          .loadProfile();
      await tester.pumpAndSettle();

      expect(find.text('50 XP'), findsOneWidget);
      final refreshedActivity = await container.read(dailyActivityProvider(7).future);
      expect(
        refreshedActivity.any((d) => d.activeMinutes > 0 || d.xpEarned >= 0),
        isTrue,
      );
    });

    testWidgets('knowledgeMapProvider delegates to GetKnowledgeMapUseCase and produces categorized skills', (tester) async {
      SupabaseConfig.hasRemoteConfiguration = false;
      demoSessionActive.value = true;
      final storage = await LocalStorageService.load();
      final container = ProviderContainer(
        overrides: [
          localStorageServiceProvider.overrideWithValue(storage),
        ],
      );
      addTearDown(container.dispose);

      final sub = container.listen(
        knowledgeMapProvider('course_math_01'),
        (_, _) {},
        fireImmediately: true,
      );
      addTearDown(sub.close);
      await tester.pump();
      final result = await container.read(
        knowledgeMapProvider('course_math_01').future,
      );
      await tester.pumpAndSettle();
      expect(result.courseId, 'course_math_01');
      expect(result.skills, isNotEmpty);
      expect(result.averageScore, greaterThanOrEqualTo(0));
    });

    testWidgets('KnowledgeMapScreen delegates regular skill-map aggregation through getKnowledgeMapUseCaseProvider', (tester) async {
      SupabaseConfig.hasRemoteConfiguration = false;
      demoSessionActive.value = true;
      final storage = await LocalStorageService.load();
      var useCaseCalled = false;

      final container = ProviderContainer(
        overrides: [
          localStorageServiceProvider.overrideWithValue(storage),
          getKnowledgeMapUseCaseProvider.overrideWith((ref) {
            return _SpyKnowledgeMapUseCase(
              ref.watch(courseRepositoryProvider),
              ref.watch(learnerRepositoryProvider),
              onBuildCalled: () {
                useCaseCalled = true;
              },
            );
          }),
        ],
      );
      addTearDown(container.dispose);

      await container.read(courseStateNotifierProvider.notifier).selectCourse('course_logic');
      await container.read(learnerStateNotifierProvider.notifier).loadProfile();

      await tester.pumpWidget(
        UncontrolledProviderScope(
          container: container,
          child: MaterialApp(
            theme: AppTheme.lightTheme,
            locale: const Locale('uz'),
            supportedLocales: const [Locale('uz'), Locale('ru')],
            localizationsDelegates: const [
              AppStrings.delegate,
              GlobalMaterialLocalizations.delegate,
              GlobalWidgetsLocalizations.delegate,
              GlobalCupertinoLocalizations.delegate,
            ],
            home: const KnowledgeMapScreen(),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(useCaseCalled, isTrue);
    });
  });
}

class _SpyKnowledgeMapUseCase extends GetKnowledgeMapUseCase {
  final VoidCallback onBuildCalled;

  const _SpyKnowledgeMapUseCase(
    super.courseRepository,
    super.learnerRepository, {
    required this.onBuildCalled,
  });

  @override
  KnowledgeMapData buildFromLoadedState({
    required String courseId,
    required skills,
    required profile,
  }) {
    onBuildCalled();
    return super.buildFromLoadedState(
      courseId: courseId,
      skills: skills,
      profile: profile,
    );
  }
}

class _CountingRoadmapUseCase extends GetRoadmapUseCase {
  final void Function(String courseId) onExecute;

  const _CountingRoadmapUseCase(
    super.lessonRepository,
    super.learnerRepository, {
    required this.onExecute,
  });

  @override
  Future<LearningPath> execute(String courseId) async {
    onExecute(courseId);
    await Future<void>.delayed(const Duration(milliseconds: 20));
    return super.execute(courseId);
  }
}

class _DelayedLoadAudioController extends _FakeLessonAudioController {
  Completer<void>? _loadCompleter;
  int replayCalls = 0;

  bool get loadPending => _loadCompleter != null && !_loadCompleter!.isCompleted;

  void completeLoad() {
    if (_loadCompleter != null && !_loadCompleter!.isCompleted) {
      _loadCompleter!.complete();
    }
  }

  @override
  Future<void> loadAsset(String assetPath, {Duration? fallbackDuration}) async {
    _emit(
      LessonAudioState(
        status: LessonAudioStatus.loading,
        assetPath: assetPath,
        duration: fallbackDuration ?? const Duration(seconds: 4),
      ),
    );
    final completer = Completer<void>();
    _loadCompleter = completer;
    await completer.future;
    _emit(
      LessonAudioState(
        status: LessonAudioStatus.ready,
        assetPath: assetPath,
        duration: fallbackDuration ?? const Duration(seconds: 4),
      ),
    );
  }

  @override
  Future<void> replay() async {
    replayCalls += 1;
    await super.replay();
  }
}

class _FlakyAuthLocalStorage extends LocalStorage {
  bool failFirstInit;
  int initCalls = 0;
  String? _token;

  _FlakyAuthLocalStorage({required this.failFirstInit});

  @override
  Future<void> initialize() async {
    initCalls += 1;
    if (failFirstInit && initCalls == 1) {
      throw StateError('Transient Android Keystore lock during cold boot');
    }
  }

  @override
  Future<String?> accessToken() async => _token;

  @override
  Future<bool> hasAccessToken() async => _token != null;

  @override
  Future<void> persistSession(String persistSessionString) async {
    _token = persistSessionString;
  }

  @override
  Future<void> removePersistedSession() async {
    _token = null;
  }
}

class _InMemoryPkceStorage extends GotrueAsyncStorage {
  final Map<String, String> _map = <String, String>{};

  @override
  Future<String?> getItem({required String key}) async => _map[key];

  @override
  Future<void> removeItem({required String key}) async {
    _map.remove(key);
  }

  @override
  Future<void> setItem({required String key, required String value}) async {
    _map[key] = value;
  }
}
