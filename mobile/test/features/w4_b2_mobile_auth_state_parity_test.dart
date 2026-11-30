import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:bilimyol_mobile/app/providers.dart';
import 'package:bilimyol_mobile/app/router.dart';
import 'package:bilimyol_mobile/core/audio/lesson_audio_controller.dart';
import 'package:bilimyol_mobile/core/auth/demo_session.dart';
import 'package:bilimyol_mobile/core/config/supabase_config.dart';
import 'package:bilimyol_mobile/core/l10n/app_strings.dart';
import 'package:bilimyol_mobile/core/storage/local_storage_service.dart';
import 'package:bilimyol_mobile/core/theme/app_theme.dart';
import 'package:bilimyol_mobile/data/repositories/in_memory_course_repository.dart';
import 'package:bilimyol_mobile/data/repositories/in_memory_learner_repository.dart';
import 'package:bilimyol_mobile/data/repositories/in_memory_lesson_repository.dart';
import 'package:bilimyol_mobile/data/repositories/supabase_auth_repository.dart';
import 'package:bilimyol_mobile/data/repositories/supabase_course_repository.dart';
import 'package:bilimyol_mobile/data/repositories/supabase_learner_repository.dart';
import 'package:bilimyol_mobile/domain/entities/course.dart';
import 'package:bilimyol_mobile/domain/entities/learner_profile.dart';
import 'package:bilimyol_mobile/domain/entities/lesson.dart';
import 'package:bilimyol_mobile/domain/entities/question.dart';
import 'package:bilimyol_mobile/domain/entities/skill.dart';
import 'package:bilimyol_mobile/domain/repositories/i_course_repository.dart';
import 'package:bilimyol_mobile/domain/repositories/i_learner_repository.dart';
import 'package:bilimyol_mobile/features/auth/auth_callback_screen.dart';
import 'package:bilimyol_mobile/features/auth/register_screen.dart';
import 'package:bilimyol_mobile/features/dashboard/dashboard_screen.dart';
import 'package:bilimyol_mobile/features/lesson/flashcard_deck_widget.dart';
import 'package:bilimyol_mobile/features/placement/placement_test_screen.dart';
import 'package:bilimyol_mobile/features/profile/profile_screen.dart';
import 'package:bilimyol_mobile/features/roadmap/roadmap_screen.dart';
import 'package:flutter/material.dart';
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

class _TestPkceStorage extends GotrueAsyncStorage {
  final Map<String, String> _store = <String, String>{};

  @override
  Future<String?> getItem({required String key}) async => _store[key];

  @override
  Future<void> removeItem({required String key}) async {
    _store.remove(key);
  }

  @override
  Future<void> setItem({required String key, required String value}) async {
    _store[key] = value;
  }
}

Future<SupabaseClient> _buildAuthedClient(
  Future<http.Response> Function(http.Request request) handler, {
  String userId = '00000000-0000-4000-8000-0000000004b2',
  String email = 'learner@bilimyol.uz',
}) async {
  final client = SupabaseClient(
    'https://testproj.supabase.co',
    'test-anon-key',
    authOptions: const AuthClientOptions(autoRefreshToken: false),
    httpClient: MockClient((request) async {
      if (request.url.path.endsWith('/auth/v1/token')) {
        return http.Response(
          jsonEncode({
            'access_token': _encodeJwt(sub: userId),
            'token_type': 'bearer',
            'expires_in': 3600,
            'refresh_token': 'refresh-$userId',
            'user': {
              'id': userId,
              'aud': 'authenticated',
              'role': 'authenticated',
              'email': email,
              'app_metadata': <String, Object?>{},
              'user_metadata': {'first_name': 'Ali'},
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
  await client.auth.signInWithPassword(email: email, password: 'Password123!');
  return client;
}

File _resolveMobileFile(String relativeToMobile) {
  final direct = File(relativeToMobile);
  if (direct.existsSync()) return direct;
  return File('mobile/$relativeToMobile');
}

class _SlowCourseRepo implements ICourseRepository {
  final ICourseRepository _inner = InMemoryCourseRepository();
  final Map<String, Completer<void>> skillGates = {};

  @override
  Future<List<Course>> getAllCourses() => _inner.getAllCourses();

  @override
  Future<Course?> getCourseById(String courseId) =>
      _inner.getCourseById(courseId);

  @override
  Future<List<Question>> getPlacementQuestions(String courseId) =>
      _inner.getPlacementQuestions(courseId);

  @override
  Future<List<Skill>> getSkillsByCourseId(String courseId) async {
    final gate = skillGates[courseId];
    if (gate != null) {
      await gate.future;
    }
    return _inner.getSkillsByCourseId(courseId);
  }
}

class _FailingCourseSelectLearnerRepo extends InMemoryLearnerRepository {
  bool failSelectedCourseUpdate = false;

  @override
  Future<LearnerProfile> updateProfile(
    LearnerProfile updated, {
    Set<LearnerProfileField>? fields,
  }) async {
    if (failSelectedCourseUpdate &&
        (fields?.contains(LearnerProfileField.selectedCourse) ?? false)) {
      throw StateError('Network unavailable while switching course');
    }
    return super.updateProfile(updated, fields: fields);
  }
}

class _FailingPlacementCourseRepo extends InMemoryCourseRepository {
  @override
  Future<List<Question>> getPlacementQuestions(String courseId) async {
    throw StateError('Offline: failed to fetch placement questions');
  }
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
    SupabaseConfig.hasRemoteConfiguration = false;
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
    postLoginHydrating.value = false;
  });

  group('FIX-P1-12: Flashcard SRS intervals [0,1,3,7,14], schema & Supabase sync', () {
    test('FlashcardSrsRecord encodes/decodes Web FlashcardSrsEntry & legacy intervalBucket', () {
      final fromWeb = FlashcardSrsRecord.fromJson({
        'cardId': 'fc_eng_01',
        'status': 'remembered',
        'bucket': 'mastered',
        'reviewCount': 4,
        'intervalDays': 14,
        'lastReviewedAt': '2026-11-29T10:00:00Z',
        'nextReviewAt': '2026-12-13T10:00:00Z',
      });
      expect(fromWeb.status, 'remembered');
      expect(fromWeb.reviewCount, 4);
      final encoded = fromWeb.toJson();
      expect(encoded['intervalDays'], 14);
      expect(encoded['bucket'], 'mastered');
      expect(encoded['cardId'], 'fc_eng_01');

      final fromLegacy = FlashcardSrsRecord.fromJson({
        'status': 'remembered',
        'reviewCount': 2,
        'intervalBucket': 2,
        'lastReviewedAt': '2026-11-29T10:00:00Z',
        'nextReviewBucket': '3_days',
        'nextReviewAt': '2026-12-02T10:00:00Z',
      });
      expect(fromLegacy.intervalBucket, 2);
      expect(fromLegacy.toJson()['intervalDays'], 3);
    });

    test('recordFlashcardReview progresses [0, 1, 3, 7, 14] days and resets to 0 on need_practice', () async {
      final repo = InMemoryLearnerRepository();
      final p1 = await repo.recordFlashcardReview(
        courseId: 'course_eng_01',
        cardId: 'fc_interval_1',
        remembered: true,
      );
      final r1 = p1.flashcardSrsByCourse['course_eng_01']!['fc_interval_1']!;
      expect(r1.toJson()['intervalDays'], 1);

      final p2 = await repo.recordFlashcardReview(
        courseId: 'course_eng_01',
        cardId: 'fc_interval_1',
        remembered: true,
      );
      final r2 = p2.flashcardSrsByCourse['course_eng_01']!['fc_interval_1']!;
      expect(r2.toJson()['intervalDays'], 3);

      final p3 = await repo.recordFlashcardReview(
        courseId: 'course_eng_01',
        cardId: 'fc_interval_1',
        remembered: true,
      );
      final r3 = p3.flashcardSrsByCourse['course_eng_01']!['fc_interval_1']!;
      expect(r3.toJson()['intervalDays'], 7);

      final p4 = await repo.recordFlashcardReview(
        courseId: 'course_eng_01',
        cardId: 'fc_interval_1',
        remembered: true,
      );
      final r4 = p4.flashcardSrsByCourse['course_eng_01']!['fc_interval_1']!;
      expect(r4.toJson()['intervalDays'], 14);
      final diffDays = DateTime.parse(r4.nextReviewAt)
          .difference(DateTime.parse(r4.lastReviewedAt))
          .inDays;
      expect(diffDays, 14);

      final pReset = await repo.recordFlashcardReview(
        courseId: 'course_eng_01',
        cardId: 'fc_interval_1',
        remembered: false,
      );
      final rReset =
          pReset.flashcardSrsByCourse['course_eng_01']!['fc_interval_1']!;
      expect(rReset.toJson()['intervalDays'], 0);
      expect(rReset.intervalBucket, 0);
    });

    test('SupabaseLearnerRepository persists flashcard_srs_by_course to Supabase and merges with local on getProfile()', () async {
      SupabaseConfig.hasRemoteConfiguration = true;
      final storage = await LocalStorageService.load();
      Map<String, dynamic> serverSrs = {
        'course_eng_01': {
          'fc_remote_newer': {
            'cardId': 'fc_remote_newer',
            'status': 'remembered',
            'bucket': 'mastered',
            'reviewCount': 4,
            'intervalDays': 14,
            'lastReviewedAt': '2026-11-30T12:00:00Z',
            'nextReviewAt': '2026-12-14T12:00:00Z',
          },
        },
      };
      Map<String, dynamic>? lastUpsertedLearnerRow;

      final client = await _buildAuthedClient((request) async {
        final path = request.url.path;
        if (path.endsWith('/rest/v1/profiles')) {
          return http.Response(
            jsonEncode({
              'id': '00000000-0000-4000-8000-0000000004b2',
              'first_name': 'Ali',
              'last_name': 'Valiyev',
              'display_name': 'Ali Valiyev',
              'email': 'learner@bilimyol.uz',
              'role': 'student',
            }),
            200,
            request: request,
            headers: const {'content-type': 'application/json'},
          );
        }
        if (path.endsWith('/rest/v1/learner_profiles')) {
          if (request.method == 'POST' || request.method == 'PATCH') {
            final decoded = jsonDecode(request.body);
            if (decoded is Map<String, dynamic>) {
              lastUpsertedLearnerRow = decoded;
              if (decoded['flashcard_srs_by_course'] is Map<String, dynamic>) {
                serverSrs = Map<String, dynamic>.from(
                  decoded['flashcard_srs_by_course'] as Map<String, dynamic>,
                );
              }
            }
          }
          return http.Response(
            jsonEncode({
              'user_id': '00000000-0000-4000-8000-0000000004b2',
              'selected_course_id': 'course_eng_01',
              'goal': 'mastery',
              'daily_minutes': 15,
              'initial_level': 'beginner',
              'flashcard_srs_by_course': serverSrs,
            }),
            200,
            request: request,
            headers: const {'content-type': 'application/json'},
          );
        }
        if (path.endsWith('/rest/v1/gamification_profiles')) {
          return http.Response(
            jsonEncode({
              'user_id': '00000000-0000-4000-8000-0000000004b2',
              'xp': 10,
              'streak_days': 1,
            }),
            200,
            request: request,
            headers: const {'content-type': 'application/json'},
          );
        }
        return http.Response(
          '[]',
          200,
          request: request,
          headers: const {'content-type': 'application/json'},
        );
      });
      await SupabaseConfig.bindClientForTesting(client, storage: storage);

      // Seed an older local entry for fc_remote_newer plus a local-only entry fc_local_only
      await storage.setUserFlashcardSrsJson(
        '00000000-0000-4000-8000-0000000004b2',
        jsonEncode({
          'course_eng_01': {
            'fc_remote_newer': {
              'status': 'need_practice',
              'reviewCount': 1,
              'intervalBucket': 0,
              'lastReviewedAt': '2026-11-28T10:00:00Z',
              'nextReviewBucket': 'session_next',
              'nextReviewAt': '2026-11-28T10:00:00Z',
            },
            'fc_local_only': {
              'status': 'remembered',
              'reviewCount': 2,
              'intervalBucket': 2,
              'lastReviewedAt': '2026-11-29T10:00:00Z',
              'nextReviewBucket': '3_days',
              'nextReviewAt': '2026-12-02T10:00:00Z',
            },
          },
        }),
      );

      final repo = SupabaseLearnerRepository(storage: storage, client: client);
      final loaded = await repo.getProfile();
      final engSrs = loaded.flashcardSrsByCourse['course_eng_01'] ?? const {};
      // Server newer entry wins for fc_remote_newer, while fc_local_only is preserved
      expect(engSrs['fc_remote_newer']?.status, 'remembered');
      expect(engSrs['fc_remote_newer']?.toJson()['intervalDays'], 14);
      expect(engSrs['fc_local_only']?.status, 'remembered');

      await repo.recordFlashcardReview(
        courseId: 'course_eng_01',
        cardId: 'fc_new_sync',
        remembered: true,
      );
      expect(lastUpsertedLearnerRow, isNotNull);
      expect(
        lastUpsertedLearnerRow!['flashcard_srs_by_course'],
        isA<Map<String, dynamic>>(),
      );
      final pushedAll =
          lastUpsertedLearnerRow!['flashcard_srs_by_course']
              as Map<String, dynamic>;
      final pushedCourse = pushedAll['course_eng_01'] as Map<String, dynamic>;
      expect(pushedCourse['fc_new_sync'], isNotNull);
    });

    testWidgets('W2-B1 pre-reveal audio guard in Uz/Ru -> En stays intact', (tester) async {
      const card = LessonFlashcard(
        id: 'fc_audio_guard',
        front: 'Window',
        backUz: 'Deraza',
        backRu: 'Окно',
        example: 'Open the window.',
        audioSrc: '/lesson-media/english/a1-starter-dialogue.wav',
      );
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            lessonAudioControllerFactoryProvider.overrideWithValue(
              () => FakeLessonAudioController(),
            ),
          ],
          child: const MaterialApp(
            home: Scaffold(
              body: FlashcardDeckWidget(
                flashcards: [card],
                courseId: 'course_eng_01',
              ),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      // Switch to Uz -> En mode
      await tester.tap(find.text('Uz → En'));
      await tester.pumpAndSettle();
      // Audio icon must be hidden before card reveal
      expect(find.byIcon(Icons.volume_up_rounded), findsNothing);

      await tester.tap(find.text('Javobni ko‘rish'));
      await tester.pumpAndSettle();
      expect(find.byIcon(Icons.volume_up_rounded), findsOneWidget);
    });
  });

  group('FIX-P1-38: CourseStateNotifier concurrency, Dashboard/Roadmap guards, PlacementState.error', () {
    test('rapid selectCourse supersedes slow prior tap and returns Future<bool>', () async {
      demoSessionActive.value = true;
      final slowCourses = _SlowCourseRepo();
      final storage = await LocalStorageService.load();

      final container = ProviderContainer(
        overrides: [
          localStorageServiceProvider.overrideWithValue(storage),
          courseRepositoryProvider.overrideWithValue(slowCourses),
        ],
      );
      addTearDown(container.dispose);

      await container.read(courseStateNotifierProvider.notifier).init();
      slowCourses.skillGates['course_math_01'] = Completer<void>();
      slowCourses.skillGates['course_eng_01'] = Completer<void>();
      final notifier = container.read(courseStateNotifierProvider.notifier);

      final Future<bool> firstFuture = notifier.selectCourse('course_math_01');
      final Future<bool> secondFuture = notifier.selectCourse('course_eng_01');

      // Complete second (latest) request first, then first (stale) request
      slowCourses.skillGates['course_eng_01']!.complete();
      final bool secondOk = await secondFuture;
      slowCourses.skillGates['course_math_01']!.complete();
      final bool firstOk = await firstFuture;

      expect(secondOk, isTrue);
      expect(firstOk, isFalse);
      expect(
        container.read(courseStateNotifierProvider).activeCourse?.id,
        'course_eng_01',
      );
    });

    testWidgets('DashboardScreen does not push /onboarding when selectCourse fails', (tester) async {
      demoSessionActive.value = true;
      final storage = await LocalStorageService.load();
      final failingRepo = _FailingCourseSelectLearnerRepo();

      final container = ProviderContainer(
        overrides: [
          localStorageServiceProvider.overrideWithValue(storage),
          learnerRepositoryProvider.overrideWithValue(failingRepo),
        ],
      );
      addTearDown(container.dispose);

      await container.read(learnerStateNotifierProvider.notifier).loadProfile();
      await container.read(courseStateNotifierProvider.notifier).init();
      failingRepo.failSelectedCourseUpdate = true;

      final router = GoRouter(
        initialLocation: '/dashboard',
        routes: [
          GoRoute(
            path: '/dashboard',
            builder: (_, _) => const DashboardScreen(),
          ),
          GoRoute(
            path: '/onboarding',
            builder: (_, _) => const Scaffold(body: Text('ONBOARDING_DEST')),
          ),
        ],
      );
      addTearDown(router.dispose);

      await tester.pumpWidget(
        UncontrolledProviderScope(
          container: container,
          child: MaterialApp.router(
            theme: AppTheme.lightTheme,
            locale: const Locale('uz'),
            supportedLocales: AppStrings.supportedLocales,
            localizationsDelegates: AppStrings.localizationsDelegates,
            routerConfig: router,
          ),
        ),
      );
      await tester.pumpAndSettle();

      // Switch to "Barchasi" tab in DashboardScreen to see unstarted course_eng_01
      final mainScrollable = find.byType(Scrollable).first;
      final allTab = find.text(AppStrings.uz.tabAll);
      await tester.scrollUntilVisible(allTab, 300, scrollable: mainScrollable);
      await tester.tap(allTab);
      await tester.pumpAndSettle();

      final engCard = find.text('Ingliz tili').last;
      await tester.scrollUntilVisible(engCard, 300, scrollable: mainScrollable);
      await tester.tap(engCard);
      await tester.pumpAndSettle();

      expect(find.text('ONBOARDING_DEST'), findsNothing);
    });

    testWidgets('RoadmapScreen double-tap on lesson CTA pushes /lesson only once', (tester) async {
      demoSessionActive.value = true;
      final storage = await LocalStorageService.load();
      final container = ProviderContainer(
        overrides: [
          localStorageServiceProvider.overrideWithValue(storage),
        ],
      );
      addTearDown(container.dispose);

      await container.read(learnerStateNotifierProvider.notifier).loadProfile();
      await container.read(courseStateNotifierProvider.notifier).init();
      await container
          .read(roadmapStateNotifierProvider.notifier)
          .loadRoadmap('course_math_01');

      var lessonPushCount = 0;
      final router = GoRouter(
        initialLocation: '/roadmap',
        routes: [
          GoRoute(
            path: '/roadmap',
            builder: (_, _) => const RoadmapScreen(),
          ),
          GoRoute(
            path: '/lesson',
            builder: (_, _) {
              lessonPushCount++;
              return const Scaffold(body: Text('LESSON_DEST'));
            },
          ),
        ],
      );
      addTearDown(router.dispose);

      await tester.pumpWidget(
        UncontrolledProviderScope(
          container: container,
          child: MaterialApp.router(
            theme: AppTheme.lightTheme,
            locale: const Locale('uz'),
            supportedLocales: AppStrings.supportedLocales,
            localizationsDelegates: AppStrings.localizationsDelegates,
            routerConfig: router,
          ),
        ),
      );
      await tester.pumpAndSettle();

      final startBtn = find.text(AppStrings.uz.startNode).first;
      await tester.ensureVisible(startBtn);
      await tester.tap(startBtn);
      await tester.tap(startBtn);
      await tester.pumpAndSettle();

      expect(lessonPushCount, 1);
    });

    testWidgets('PlacementStateNotifier.loadQuestions surfaces error and PlacementTestScreen shows retry UI', (tester) async {
      demoSessionActive.value = true;
      final storage = await LocalStorageService.load();
      final container = ProviderContainer(
        overrides: [
          localStorageServiceProvider.overrideWithValue(storage),
          courseRepositoryProvider.overrideWithValue(
            _FailingPlacementCourseRepo(),
          ),
        ],
      );
      addTearDown(container.dispose);

      await container.read(courseStateNotifierProvider.notifier).init();

      await tester.pumpWidget(
        UncontrolledProviderScope(
          container: container,
          child: MaterialApp(
            theme: AppTheme.lightTheme,
            locale: const Locale('uz'),
            supportedLocales: AppStrings.supportedLocales,
            localizationsDelegates: AppStrings.localizationsDelegates,
            home: const PlacementTestScreen(),
          ),
        ),
      );
      await tester.pumpAndSettle();

      final placementState = container.read(placementStateNotifierProvider);
      expect(placementState.hasLoaded, isTrue);
      // Verify PlacementState exposes non-null error on loadQuestions failure
      expect(placementState.error, isNotNull);
      expect(placementState.error, isNotEmpty);
      expect(find.text(AppStrings.uz.retry), findsOneWidget);
    });
  });

  group('FIX-P1-39: Auth callback, Deep Links, Profile Name/Role, Active-Course Routing, SubjectType.other', () {
    test('AndroidManifest.xml registers /callback and SupabaseConfig allows uz.bilimyol.mobile://auth/callback', () {
      final manifest = _resolveMobileFile(
        'android/app/src/main/AndroidManifest.xml',
      ).readAsStringSync();
      expect(manifest, contains('android:path="/reset-password"'));
      expect(manifest, contains('android:path="/callback"'));

      expect(
        SupabaseConfig.isAllowedAuthRedirectUri(
          Uri.parse('uz.bilimyol.mobile://auth/callback?code=pkce_123'),
        ),
        isTrue,
      );
      expect(
        SupabaseConfig.isAllowedAuthRedirectUri(
          Uri.parse('uz.bilimyol.mobile://auth/callback'),
        ),
        isFalse,
      );
    });

    test('SupabaseAuthRepository.signUp passes emailRedirectTo + lastName and supports resendConfirmation', () async {
      SupabaseConfig.hasRemoteConfiguration = true;
      final storage = await LocalStorageService.load();
      Map<String, dynamic>? capturedSignUpBody;
      Uri? capturedSignUpUri;
      Map<String, dynamic>? capturedResendBody;
      Uri? capturedResendUri;

      final client = SupabaseClient(
        'https://testproj.supabase.co',
        'test-anon-key',
        authOptions: AuthClientOptions(
          autoRefreshToken: false,
          pkceAsyncStorage: _TestPkceStorage(),
        ),
        httpClient: MockClient((request) async {
          if (request.url.path.endsWith('/auth/v1/signup')) {
            capturedSignUpUri = request.url;
            capturedSignUpBody =
                jsonDecode(request.body) as Map<String, dynamic>;
            return http.Response(
              jsonEncode({
                'user': {
                  'id': 'new-user-1',
                  'aud': 'authenticated',
                  'role': 'authenticated',
                  'email': 'new@bilimyol.uz',
                  'created_at': '2026-01-01T00:00:00Z',
                },
                'session': null,
              }),
              200,
              request: request,
              headers: const {'content-type': 'application/json'},
            );
          }
          if (request.url.path.endsWith('/auth/v1/resend')) {
            capturedResendUri = request.url;
            capturedResendBody =
                jsonDecode(request.body) as Map<String, dynamic>;
            return http.Response(
              '{}',
              200,
              request: request,
              headers: const {'content-type': 'application/json'},
            );
          }
          return http.Response('{}', 200, request: request);
        }),
      );
      await SupabaseConfig.bindClientForTesting(client, storage: storage);

      final authRepo = SupabaseAuthRepository(storage: storage);
      await authRepo.signUp(
        email: 'new@bilimyol.uz',
        password: 'Password123!',
        firstName: 'Sardor',
        lastName: 'Karimov',
      );
      expect(capturedSignUpBody, isNotNull);
      expect(
        capturedSignUpUri?.queryParameters['redirect_to'] ??
            capturedSignUpBody!['redirect_to'] ??
            capturedSignUpBody!['email_redirect_to'],
        'uz.bilimyol.mobile://auth/callback',
      );
      final meta = capturedSignUpBody!['data'] as Map<String, dynamic>?;
      expect(meta?['first_name'], 'Sardor');
      expect(meta?['last_name'], 'Karimov');

      await authRepo.resendConfirmation('new@bilimyol.uz');
      expect(capturedResendBody?['email'], 'new@bilimyol.uz');
      expect(
        capturedResendUri?.queryParameters['redirect_to'] ??
            capturedResendBody?['redirect_to'],
        'uz.bilimyol.mobile://auth/callback',
      );
    });

    test('router.dart PKCE guard holds /reset-password and /auth/callback while callback is pending', () {
      expect(
        resolveAppRedirect(
          path: '/reset-password',
          uri: Uri.parse(
            'uz.bilimyol.mobile://auth/reset-password?code=pkce_xyz',
          ),
          recoveryActive: false,
          isRemoteConfigured: true,
          isLoggedIn: false,
          isDemoActive: false,
          isTourCompleted: true,
          hasStartedAnyCourse: false,
        ),
        isNull,
      );
      expect(
        resolveAppRedirect(
          path: '/auth/callback',
          uri: Uri.parse('uz.bilimyol.mobile://auth/callback?code=pkce_xyz'),
          recoveryActive: false,
          isRemoteConfigured: true,
          isLoggedIn: false,
          isDemoActive: false,
          isTourCompleted: true,
          hasStartedAnyCourse: false,
        ),
        isNull,
      );
    });

    test('SupabaseLearnerRepository selects role, preserves first_name/last_name/display_name, avoids fabricating course_math_01, and updates last_name', () async {
      SupabaseConfig.hasRemoteConfiguration = true;
      final storage = await LocalStorageService.load();
      String? profilesSelectQuery;
      Map<String, dynamic>? updatedProfilesPayload;

      final client = await _buildAuthedClient((request) async {
        final path = request.url.path;
        if (path.endsWith('/rest/v1/profiles')) {
          if (request.method == 'GET') {
            profilesSelectQuery = request.url.queryParameters['select'];
          } else if (request.method == 'PATCH') {
            updatedProfilesPayload =
                jsonDecode(request.body) as Map<String, dynamic>;
          }
          return http.Response(
            jsonEncode({
              'id': '00000000-0000-4000-8000-0000000004b2',
              'first_name': 'Ali',
              'last_name': 'Valiyev',
              'display_name': 'Ali Valiyev',
              'email': 'learner@bilimyol.uz',
              'role': 'admin',
            }),
            200,
            request: request,
            headers: const {'content-type': 'application/json'},
          );
        }
        if (path.endsWith('/rest/v1/learner_profiles')) {
          return http.Response(
            'null',
            200,
            request: request,
            headers: const {'content-type': 'application/json'},
          );
        }
        if (path.endsWith('/rest/v1/gamification_profiles')) {
          return http.Response(
            'null',
            200,
            request: request,
            headers: const {'content-type': 'application/json'},
          );
        }
        return http.Response(
          '[]',
          200,
          request: request,
          headers: const {'content-type': 'application/json'},
        );
      });
      await SupabaseConfig.bindClientForTesting(client, storage: storage);

      final repo = SupabaseLearnerRepository(storage: storage, client: client);
      final profile = await repo.getProfile();

      expect(profilesSelectQuery, contains('role'));
      expect(profile.selectedCourseId, '');
      expect(profile.name, 'Ali Valiyev');
      expect(profile.firstName, 'Ali');
      expect(profile.lastName, 'Valiyev');
      expect(profile.role, 'admin');
      expect(profile.isAdmin, isTrue);

      await repo.updateProfile(
        profile.copyWith(name: 'Sardor Karimov'),
        fields: const {LearnerProfileField.name},
      );
      expect(updatedProfilesPayload?['first_name'], 'Sardor');
      expect(updatedProfilesPayload?['last_name'], 'Karimov');
      expect(updatedProfilesPayload?['display_name'], 'Sardor Karimov');
    });

    testWidgets('resolveAppHasStartedCourse checks ACTIVE course (not any started course)', (tester) async {
      demoSessionActive.value = true;
      final storage = await LocalStorageService.load();
      final container = ProviderContainer(
        overrides: [
          localStorageServiceProvider.overrideWithValue(storage),
        ],
      );
      addTearDown(container.dispose);

      // User started course_math_01, then selected unstarted course_eng_01
      final repo = container.read(learnerRepositoryProvider);
      final base = await repo.getProfile();
      await repo.updateProfile(
        base.copyWith(
          selectedCourseId: 'course_eng_01',
          courseLevels: const {'course_math_01': InitialLevel.intermediate},
        ),
        fields: const {
          LearnerProfileField.selectedCourse,
          LearnerProfileField.courseLevels,
        },
      );
      await container.read(learnerStateNotifierProvider.notifier).loadProfile();
      await container.read(courseStateNotifierProvider.notifier).init();

      late bool startedActive;
      await tester.pumpWidget(
        UncontrolledProviderScope(
          container: container,
          child: MaterialApp(
            home: Builder(
              builder: (context) {
                startedActive = resolveAppHasStartedCourse(
                  context,
                  isSessionActive: true,
                  recoveryActive: false,
                );
                return const SizedBox.shrink();
              },
            ),
          ),
        ),
      );

      expect(startedActive, isFalse);
    });

    testWidgets('ProfileScreen renders Admin badge instead of Student badge for role == admin', (tester) async {
      SupabaseConfig.hasRemoteConfiguration = true;
      final storage = await LocalStorageService.load();
      final client = await _buildAuthedClient((request) async {
        final path = request.url.path;
        if (path.endsWith('/rest/v1/profiles')) {
          return http.Response(
            jsonEncode({
              'id': '00000000-0000-4000-8000-0000000004b2',
              'first_name': 'Admin',
              'last_name': 'User',
              'display_name': 'Admin User',
              'email': 'admin@bilimyol.uz',
              'role': 'admin',
            }),
            200,
            request: request,
            headers: const {'content-type': 'application/json'},
          );
        }
        if (path.endsWith('/rest/v1/learner_profiles')) {
          return http.Response(
            jsonEncode({
              'user_id': '00000000-0000-4000-8000-0000000004b2',
              'selected_course_id': 'course_math_01',
              'goal': 'mastery',
              'daily_minutes': 15,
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
              'user_id': '00000000-0000-4000-8000-0000000004b2',
              'xp': 0,
              'streak_days': 1,
            }),
            200,
            request: request,
            headers: const {'content-type': 'application/json'},
          );
        }
        return http.Response(
          '[]',
          200,
          request: request,
          headers: const {'content-type': 'application/json'},
        );
      });
      await SupabaseConfig.bindClientForTesting(client, storage: storage);

      final container = ProviderContainer(
        overrides: [
          localStorageServiceProvider.overrideWithValue(storage),
          courseRepositoryProvider.overrideWithValue(InMemoryCourseRepository()),
          lessonRepositoryProvider.overrideWithValue(InMemoryLessonRepository()),
        ],
      );
      addTearDown(container.dispose);

      await container.read(learnerStateNotifierProvider.notifier).loadProfile();

      await tester.pumpWidget(
        UncontrolledProviderScope(
          container: container,
          child: MaterialApp(
            theme: AppTheme.lightTheme,
            locale: const Locale('uz'),
            supportedLocales: AppStrings.supportedLocales,
            localizationsDelegates: AppStrings.localizationsDelegates,
            home: const ProfileScreen(),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text(AppStrings.uz.profileBadgeStudent), findsNothing);
      expect(find.text('Administrator'), findsOneWidget);
    });

    test('SupabaseCourseRepository maps unknown subject to SubjectType.other and filters is_archived rows', () async {
      SupabaseConfig.hasRemoteConfiguration = true;
      final storage = await LocalStorageService.load();
      final client = await _buildAuthedClient((request) async {
        final path = request.url.path;
        if (path.endsWith('/rest/v1/courses')) {
          return http.Response(
            jsonEncode([
              {
                'id': 'course_phys_01',
                'title': 'Fizika',
                'subject': 'physics',
                'description': 'Mexanika',
                'is_active': true,
                'is_archived': false,
              },
              {
                'id': 'course_archived_01',
                'title': 'Arxiv',
                'subject': 'math',
                'description': 'Old',
                'is_active': true,
                'is_archived': true,
              },
            ]),
            200,
            request: request,
            headers: const {'content-type': 'application/json'},
          );
        }
        return http.Response(
          '[]',
          200,
          request: request,
          headers: const {'content-type': 'application/json'},
        );
      });
      await SupabaseConfig.bindClientForTesting(client, storage: storage);

      final repo = SupabaseCourseRepository();
      final courses = await repo.getAllCourses();
      expect(courses.map((c) => c.id), ['course_phys_01']);
      expect(courses.single.subject, SubjectType.other);
      expect(AppStrings.uz.subjectBadgeLabel(SubjectType.other), 'Boshqa fan');

      // Admin router guard redirects student routes to /profile
      expect(
        resolveAppRedirect(
          path: '/dashboard',
          uri: Uri.parse('/dashboard'),
          recoveryActive: false,
          isRemoteConfigured: true,
          isLoggedIn: true,
          isDemoActive: false,
          isTourCompleted: true,
          hasStartedAnyCourse: true,
          isAdmin: true,
        ),
        '/profile',
      );
      expect(
        resolveAppRedirect(
          path: '/profile',
          uri: Uri.parse('/profile'),
          recoveryActive: false,
          isRemoteConfigured: true,
          isLoggedIn: true,
          isDemoActive: false,
          isTourCompleted: true,
          hasStartedAnyCourse: true,
          isAdmin: true,
        ),
        isNull,
      );
    });
  });

  group('FIX-P2-08: Online savePlacementAttempt & evaluatePlacementAnswer throw UnsupportedError', () {
    test('online SupabaseLearnerRepository rejects legacy placement RPCs while demo mode still works', () async {
      SupabaseConfig.hasRemoteConfiguration = true;
      final storage = await LocalStorageService.load();
      var legacyRpcCalled = false;
      final client = await _buildAuthedClient((request) async {
        if (request.url.path.contains('save_placement_attempt') ||
            request.url.path.contains('evaluate_placement_answer')) {
          legacyRpcCalled = true;
        }
        return http.Response('{}', 200, request: request);
      });
      await SupabaseConfig.bindClientForTesting(client, storage: storage);

      final repo = SupabaseLearnerRepository(storage: storage, client: client);
      await expectLater(
        () => repo.savePlacementAttempt(
          const PlacementAttemptData(
            courseId: 'course_math_01',
            score: 80,
            submissions: [],
          ),
        ),
        throwsA(isA<UnsupportedError>()),
      );
      await expectLater(
        () => repo.evaluatePlacementAnswer(
          courseId: 'course_math_01',
          questionId: 'q_math_1',
          selectedIndex: 0,
        ),
        throwsA(
          isA<UnsupportedError>().having(
            (e) => e.message,
            'message',
            'Use advance_placement session RPC in online mode',
          ),
        ),
      );
      expect(legacyRpcCalled, isFalse);

      // Demo fallback remains operational
      SupabaseConfig.hasRemoteConfiguration = false;
      demoSessionActive.value = true;
      final demoEval = await repo.evaluatePlacementAnswer(
        courseId: 'course_math_01',
        questionId: 'q_math_alg_01',
        selectedIndex: 0,
      );
      expect(demoEval, isA<PlacementAnswerEvaluation>());
    });
  });

  group('FIX-P1-39 UI: RegisterScreen lastName & confirmation resend cooldown', () {
    testWidgets('RegisterScreen sends lastName and shows resend confirmation UI when email confirmation is required', (tester) async {
      SupabaseConfig.hasRemoteConfiguration = true;
      final storage = await LocalStorageService.load();
      Map<String, dynamic>? signUpBody;
      var resendCalls = 0;

      final client = SupabaseClient(
        'https://testproj.supabase.co',
        'test-anon-key',
        authOptions: AuthClientOptions(
          autoRefreshToken: false,
          pkceAsyncStorage: _TestPkceStorage(),
        ),
        httpClient: MockClient((request) async {
          if (request.url.path.endsWith('/auth/v1/signup')) {
            signUpBody = jsonDecode(request.body) as Map<String, dynamic>;
            return http.Response(
              jsonEncode({
                'user': {
                  'id': 'pending-user-1',
                  'aud': 'authenticated',
                  'role': 'authenticated',
                  'email': 'pending@bilimyol.uz',
                  'created_at': '2026-01-01T00:00:00Z',
                },
                'session': null,
              }),
              200,
              request: request,
              headers: const {'content-type': 'application/json'},
            );
          }
          if (request.url.path.endsWith('/auth/v1/resend')) {
            resendCalls++;
            return http.Response(
              '{}',
              200,
              request: request,
              headers: const {'content-type': 'application/json'},
            );
          }
          return http.Response('{}', 200, request: request);
        }),
      );
      await SupabaseConfig.bindClientForTesting(client, storage: storage);

      final router = GoRouter(
        initialLocation: '/register',
        routes: [
          GoRoute(path: '/register', builder: (_, _) => const RegisterScreen()),
          GoRoute(
            path: '/login',
            builder: (_, _) => const Scaffold(body: Text('LOGIN_ROUTE')),
          ),
        ],
      );
      addTearDown(router.dispose);

      await tester.pumpWidget(
        ProviderScope(
          overrides: [localStorageServiceProvider.overrideWithValue(storage)],
          child: MaterialApp.router(
            theme: AppTheme.lightTheme,
            locale: const Locale('uz'),
            supportedLocales: AppStrings.supportedLocales,
            localizationsDelegates: AppStrings.localizationsDelegates,
            routerConfig: router,
          ),
        ),
      );
      await tester.pumpAndSettle();

      // Expect 5 fields: firstName, lastName, email, password, confirmPassword
      final fields = find.byType(TextField);
      expect(fields, findsNWidgets(5));
      await tester.enterText(fields.at(0), 'Sardor');
      await tester.enterText(fields.at(1), 'Karimov');
      await tester.enterText(fields.at(2), 'pending@bilimyol.uz');
      await tester.enterText(fields.at(3), 'Password123!');
      await tester.enterText(fields.at(4), 'Password123!');
      await tester.pumpAndSettle();

      final submitBtn = find.text(AppStrings.uz.createAccountAction);
      await tester.ensureVisible(submitBtn);
      await tester.tap(submitBtn);
      await tester.pumpAndSettle();

      expect((signUpBody?['data'] as Map?)?['last_name'], 'Karimov');
      expect(find.text(AppStrings.uz.registerEmailConfirmNotice), findsOneWidget);
      final resendBtn = find.text('Tasdiqlash xatini qayta yuborish');
      expect(resendBtn, findsOneWidget);

      await tester.tap(resendBtn);
      await tester.pumpAndSettle();
      expect(resendCalls, 1);
    });

    test('SupabaseCourseRepository.getPlacementQuestions omits is_archived query param on learner_questions view while defensively filtering archived rows', () async {
      SupabaseConfig.hasRemoteConfiguration = true;
      final storage = await LocalStorageService.load();
      Uri? capturedUri;

      final client = await _buildAuthedClient((request) async {
        if (request.url.path.endsWith('/rest/v1/learner_questions')) {
          capturedUri = request.url;
          return http.Response(
            jsonEncode([
              {
                'id': 'q_eng_place_1',
                'course_id': 'course_eng_01',
                'skill_id': 'skill_eng_grammar',
                'skill_domain': 'grammar',
                'cefr_level': 'A1',
                'topic': 'Present Simple',
                'question_type': 'multiple_choice',
                'text': 'She ___ to school every day.',
                'options': ['go', 'goes', 'going', 'gone'],
                'difficulty': 'easy',
                'is_placement': true,
              },
              {
                'id': 'q_eng_place_archived',
                'course_id': 'course_eng_01',
                'skill_id': 'skill_eng_grammar',
                'text': 'Archived question',
                'options': ['a', 'b'],
                'difficulty': 'easy',
                'is_placement': true,
                'is_archived': true,
              },
            ]),
            200,
            request: request,
            headers: const {'content-type': 'application/json'},
          );
        }
        return http.Response(
          '[]',
          200,
          request: request,
          headers: const {'content-type': 'application/json'},
        );
      });
      await SupabaseConfig.bindClientForTesting(client, storage: storage);

      final repo = SupabaseCourseRepository();
      final questions = await repo.getPlacementQuestions('course_eng_01');

      expect(capturedUri, isNotNull);
      expect(capturedUri!.queryParameters.containsKey('is_archived'), isFalse);
      expect(capturedUri!.query, isNot(contains('is_archived')));
      expect(questions.map((q) => q.id), ['q_eng_place_1']);
    });

    testWidgets('AuthCallbackScreen stops spinning and shows localized error + back-to-login after bounded timeout when ?code= stalls', (tester) async {
      final router = GoRouter(
        initialLocation: '/auth/callback?code=pkce_stalled',
        routes: [
          GoRoute(
            path: '/auth/callback',
            builder: (_, state) => AuthCallbackScreen(
              callbackUri: state.uri,
              isPending: true,
            ),
          ),
          GoRoute(
            path: '/login',
            builder: (_, _) => const Scaffold(body: Text('LOGIN_DEST')),
          ),
        ],
      );
      addTearDown(router.dispose);

      await tester.pumpWidget(
        MaterialApp.router(
          theme: AppTheme.lightTheme,
          locale: const Locale('uz'),
          supportedLocales: AppStrings.supportedLocales,
          localizationsDelegates: AppStrings.localizationsDelegates,
          routerConfig: router,
        ),
      );
      await tester.pump();

      expect(find.byType(CircularProgressIndicator), findsOneWidget);
      expect(find.text(AppStrings.uz.authCallbackLoading), findsOneWidget);
      expect(find.text(AppStrings.uz.backToLoginAction), findsNothing);

      await tester.pump(const Duration(seconds: 11));
      await tester.pump();

      expect(find.byType(CircularProgressIndicator), findsNothing);
      await tester.pumpAndSettle();
      expect(find.text(AppStrings.uz.authCallbackErrorTitle), findsOneWidget);
      expect(find.text(AppStrings.uz.authCallbackErrorBody), findsOneWidget);
      final backBtn = find.text(AppStrings.uz.backToLoginAction);
      expect(backBtn, findsOneWidget);

      await tester.tap(backBtn);
      await tester.pumpAndSettle();
      expect(find.text('LOGIN_DEST'), findsOneWidget);
    });

    testWidgets('AuthCallbackScreen respects custom timeout duration and localized Russian error copy', (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.lightTheme,
          locale: const Locale('ru'),
          supportedLocales: AppStrings.supportedLocales,
          localizationsDelegates: AppStrings.localizationsDelegates,
          home: AuthCallbackScreen(
            callbackUri: Uri.parse('uz.bilimyol.mobile://auth/callback?code=pkce_custom'),
            isPending: true,
            timeout: const Duration(milliseconds: 100),
          ),
        ),
      );
      await tester.pump();
      expect(find.byType(CircularProgressIndicator), findsOneWidget);
      expect(find.text(AppStrings.ru.authCallbackLoading), findsOneWidget);

      await tester.pump(const Duration(milliseconds: 120));
      await tester.pump();

      expect(find.byType(CircularProgressIndicator), findsNothing);
      expect(find.text(AppStrings.ru.authCallbackErrorTitle), findsOneWidget);
      expect(find.text(AppStrings.ru.authCallbackErrorBody), findsOneWidget);
      expect(find.text(AppStrings.ru.backToLoginAction), findsOneWidget);
    });

    testWidgets('AuthCallbackScreen disposes timeout timer cleanly when unmounted before timeout', (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.lightTheme,
          locale: const Locale('uz'),
          supportedLocales: AppStrings.supportedLocales,
          localizationsDelegates: AppStrings.localizationsDelegates,
          home: AuthCallbackScreen(
            callbackUri: Uri.parse('uz.bilimyol.mobile://auth/callback?code=pkce_dispose'),
            isPending: true,
          ),
        ),
      );
      await tester.pump();
      expect(find.byType(CircularProgressIndicator), findsOneWidget);

      // Unmount before timeout expires; any uncancelled Timer triggers Flutter test failure.
      await tester.pumpWidget(const MaterialApp(home: SizedBox.shrink()));
      await tester.pump();
    });
  });
}
