import 'dart:convert';

import 'package:bilimyol_mobile/app/providers.dart';
import 'package:bilimyol_mobile/core/audio/lesson_audio_controller.dart';
import 'package:bilimyol_mobile/core/auth/demo_session.dart';
import 'package:bilimyol_mobile/core/config/supabase_config.dart';
import 'package:bilimyol_mobile/core/l10n/app_strings.dart';
import 'package:bilimyol_mobile/core/storage/local_storage_service.dart';
import 'package:bilimyol_mobile/core/theme/app_theme.dart';
import 'package:bilimyol_mobile/data/repositories/in_memory_course_repository.dart';
import 'package:bilimyol_mobile/data/repositories/in_memory_learner_repository.dart';
import 'package:bilimyol_mobile/data/repositories/in_memory_lesson_repository.dart';
import 'package:bilimyol_mobile/data/repositories/supabase_learner_repository.dart';
import 'package:bilimyol_mobile/data/services/supabase_ai_tutor_service.dart';
import 'package:bilimyol_mobile/domain/entities/learning_path_node.dart';
import 'package:bilimyol_mobile/domain/entities/learner_profile.dart';
import 'package:bilimyol_mobile/domain/entities/lesson.dart';
import 'package:bilimyol_mobile/domain/entities/lesson_media.dart';
import 'package:bilimyol_mobile/domain/entities/skill.dart';
import 'package:bilimyol_mobile/domain/entities/skill_score.dart';
import 'package:bilimyol_mobile/domain/repositories/i_auth_repository.dart';
import 'package:bilimyol_mobile/domain/repositories/i_learner_repository.dart';
import 'package:bilimyol_mobile/domain/services/i_ai_tutor_service.dart';
import 'package:bilimyol_mobile/domain/usecases/get_knowledge_map_use_case.dart';
import 'package:bilimyol_mobile/features/ai_tutor/ai_tutor_screen.dart';
import 'package:bilimyol_mobile/features/dashboard/dashboard_screen.dart';
import 'package:bilimyol_mobile/features/knowledge_map/knowledge_map_screen.dart';
import 'package:bilimyol_mobile/features/lesson/flashcard_deck_widget.dart';
import 'package:bilimyol_mobile/features/lesson/lesson_media_widget.dart';
import 'package:bilimyol_mobile/features/profile/notification_settings.dart';
import 'package:bilimyol_mobile/features/profile/profile_screen.dart';
import 'package:bilimyol_mobile/features/progress/progress_screen.dart';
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

Future<SupabaseClient> _buildAuthedClient(
  Future<http.Response> Function(http.Request request) handler, {
  String userId = '00000000-0000-4000-8000-0000000004b3',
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
              'user_metadata': {'first_name': 'Aziz'},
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

String _tashkentDate([int daysAgo = 0]) {
  return DateTime.now()
      .toUtc()
      .add(const Duration(hours: 5))
      .subtract(Duration(days: daysAgo))
      .toIso8601String()
      .split('T')
      .first;
}

class _SpyLearnerRepo extends InMemoryLearnerRepository {
  int getAnswerAttemptsCalls = 0;
  List<DailyActivitySummary>? activityOverride;
  bool? lastReminderSet;

  @override
  Future<List<AnswerAttemptRecord>> getAnswerAttempts([int limit = 10]) {
    getAnswerAttemptsCalls++;
    return super.getAnswerAttempts(limit);
  }

  @override
  Future<List<DailyActivitySummary>> getDailyActivity([int days = 7]) async {
    if (activityOverride != null) {
      return activityOverride!.take(days).toList();
    }
    return super.getDailyActivity(days);
  }

  @override
  Future<bool> setLearningReminders(bool enabled) {
    lastReminderSet = enabled;
    return super.setLearningReminders(enabled);
  }
}

class _FakeAuthRepo implements IAuthRepository {
  String? resetEmailCalledWith;
  int signOutGlobalCalls = 0;
  int signOutLocallyCalls = 0;

  @override
  String? get configurationError => null;

  @override
  String? get currentUserEmail => 'student@bilimyol.uz';

  @override
  String? get currentUserId => 'user-4b3';

  @override
  bool get hasRemoteConfiguration => true;

  @override
  bool get isClientAvailable => true;

  @override
  bool get isDemoModeActive => false;

  @override
  bool get isDemoModeAllowed => true;

  @override
  bool get isProductionEnv => false;

  @override
  Future<bool> ensureReady() async => true;

  @override
  Future<void> cancelPasswordRecoveryAndSignOut() async {}

  @override
  Future<void> completePasswordRecoveryAndSignOut(String newPassword) async {}

  @override
  Future<void> resendConfirmation(String email) async {}

  @override
  Future<void> resetPasswordForEmail(String email) async {
    resetEmailCalledWith = email;
  }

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
  Future<void> signOutGlobal() async {
    signOutGlobalCalls++;
  }

  @override
  Future<void> signOutLocally() async {
    signOutLocallyCalls++;
  }
}

class _SpyAITutorService implements IAITutorService {
  AskTutorRequest? lastRequest;

  @override
  Future<AskTutorResponse> askTutor(AskTutorRequest request) async {
    lastRequest = request;
    return const AskTutorResponse(
      tutorName: 'Yo‘lchi AI',
      answer: 'Test javob',
      isAiGenerated: true,
      provider: 'gemini',
      model: 'gemini-2.5-flash',
    );
  }

  @override
  Future<AIExplanationResponse> explainMistake(AIExplanationRequest request) {
    throw UnimplementedError();
  }

  @override
  Future<GeneratedLessonResponse> generateLesson(GenerateLessonRequest request) {
    throw UnimplementedError();
  }
}

class _MultiNodeLessonRepo extends InMemoryLessonRepository {
  final List<LearningPathNode> nodes;

  _MultiNodeLessonRepo(this.nodes);

  @override
  Future<List<LearningPathNode>> getBaseRoadmapNodes(String courseId) async {
    if (courseId == 'course_eng_01') return nodes;
    return super.getBaseRoadmapNodes(courseId);
  }
}

Widget _wrapApp({
  required ProviderContainer container,
  required Widget child,
  String localeCode = 'uz',
}) {
  return UncontrolledProviderScope(
    container: container,
    child: MaterialApp(
      theme: AppTheme.lightTheme,
      locale: Locale(localeCode),
      supportedLocales: AppStrings.supportedLocales,
      localizationsDelegates: AppStrings.localizationsDelegates,
      home: child,
    ),
  );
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

  group('FIX-P1-03: Default streak=0, UTC+5 date, & Dashboard Bugungi maqsad', () {
    test('InMemoryLearnerRepository default profile starts with streakDays == 0 and lastActiveDate == empty', () async {
      final repo = InMemoryLearnerRepository();
      final profile = await repo.getProfile();
      expect(profile.streakDays, 0);
      expect(profile.lastActiveDate, '');

      final firstStreak = await repo.recordDailyActivity();
      expect(firstStreak, 1);
    });

    test('SupabaseLearnerRepository defaults missing streak_days to 0 and lastActiveDate to UTC+5', () async {
      SupabaseConfig.hasRemoteConfiguration = true;
      final storage = await LocalStorageService.load();
      final client = await _buildAuthedClient((request) async {
        final path = request.url.path;
        if (path.endsWith('/rest/v1/profiles')) {
          return http.Response(
            jsonEncode({
              'id': '00000000-0000-4000-8000-0000000004b3',
              'first_name': 'Aziz',
              'last_name': 'Karimov',
              'display_name': 'Aziz Karimov',
              'email': 'learner@bilimyol.uz',
              'role': 'student',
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
        return http.Response('[]', 200, request: request);
      });
      await SupabaseConfig.bindClientForTesting(client, storage: storage);

      final repo = SupabaseLearnerRepository(storage: storage, client: client);
      final profile = await repo.getProfile();
      expect(profile.streakDays, 0);
      expect(profile.lastActiveDate, _tashkentDate());
    });

    testWidgets('DashboardScreen Bugungi maqsad binds to todayActiveMinutes / dailyMinutes', (tester) async {
      tester.view.physicalSize = const Size(360, 800) * 2.0;
      tester.view.devicePixelRatio = 2.0;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);

      demoSessionActive.value = true;
      final storage = await LocalStorageService.load();
      final spyRepo = _SpyLearnerRepo()
        ..activityOverride = [
          DailyActivitySummary(
            date: _tashkentDate(1),
            activeMinutes: 20,
            xpEarned: 30,
            lessonsCompleted: 1,
          ),
          DailyActivitySummary(
            date: _tashkentDate(0),
            activeMinutes: 15,
            xpEarned: 20,
            lessonsCompleted: 1,
          ),
        ];

      final base = await spyRepo.getProfile();
      await spyRepo.updateProfile(
        base.copyWith(
          selectedCourseId: 'course_math_01',
          dailyMinutes: 30,
          completedLessonIds: const ['lesson_math_alg_01'],
        ),
        fields: const {
          LearnerProfileField.selectedCourse,
          LearnerProfileField.dailyMinutes,
        },
      );

      final container = ProviderContainer(
        overrides: [
          localStorageServiceProvider.overrideWithValue(storage),
          learnerRepositoryProvider.overrideWithValue(spyRepo),
          courseRepositoryProvider.overrideWithValue(InMemoryCourseRepository()),
          lessonRepositoryProvider.overrideWithValue(InMemoryLessonRepository()),
        ],
      );
      addTearDown(container.dispose);

      await container.read(learnerStateNotifierProvider.notifier).loadProfile();
      await container.read(courseStateNotifierProvider.notifier).init();

      await tester.pumpWidget(
        _wrapApp(container: container, child: const DashboardScreen()),
      );
      await tester.pumpAndSettle();

      expect(tester.takeException(), isNull);
      expect(find.text('15 / 30 daq'), findsOneWidget);
      expect(find.text('50%'), findsOneWidget);
    });
  });

  group('FIX-P1-33: Unassessed skills neutrality in KnowledgeMap & Progress', () {
    testWidgets('KnowledgeMapScreen renders neutral Hali baholanmagan and dash without red 0%', (tester) async {
      demoSessionActive.value = true;
      final storage = await LocalStorageService.load();
      final container = ProviderContainer(
        overrides: [
          localStorageServiceProvider.overrideWithValue(storage),
          learnerRepositoryProvider.overrideWithValue(InMemoryLearnerRepository()),
          courseRepositoryProvider.overrideWithValue(InMemoryCourseRepository()),
          lessonRepositoryProvider.overrideWithValue(InMemoryLessonRepository()),
        ],
      );
      addTearDown(container.dispose);

      await container.read(learnerStateNotifierProvider.notifier).loadProfile();
      await container.read(courseStateNotifierProvider.notifier).init();
      await container
          .read(courseStateNotifierProvider.notifier)
          .selectCourse('course_eng_01');

      await tester.pumpWidget(
        _wrapApp(container: container, child: const KnowledgeMapScreen()),
      );
      await tester.pumpAndSettle();

      expect(find.text('Hali baholanmagan'), findsWidgets);
      expect(find.text('—'), findsWidgets);
      expect(find.byIcon(Icons.warning_amber_rounded), findsNothing);
    });

    testWidgets('ProgressScreen renders neutral Hali baholanmagan in SubjectBars when unassessed', (tester) async {
      demoSessionActive.value = true;
      final storage = await LocalStorageService.load();
      final container = ProviderContainer(
        overrides: [
          localStorageServiceProvider.overrideWithValue(storage),
          learnerRepositoryProvider.overrideWithValue(InMemoryLearnerRepository()),
          courseRepositoryProvider.overrideWithValue(InMemoryCourseRepository()),
          lessonRepositoryProvider.overrideWithValue(InMemoryLessonRepository()),
        ],
      );
      addTearDown(container.dispose);

      await container.read(learnerStateNotifierProvider.notifier).loadProfile();
      await container.read(courseStateNotifierProvider.notifier).init();

      await tester.pumpWidget(
        _wrapApp(container: container, child: const ProgressScreen()),
      );
      await tester.pumpAndSettle();

      expect(find.text('Hali baholanmagan'), findsWidgets);
      expect(find.text('0%'), findsNothing);
    });
  });

  group('FIX-P1-41: AI Tutor fallback, no wasted query, Progress 0-min chart + accuracy + 7d streak', () {
    test('SupabaseAITutorService.askTutor accepts 200 deterministic fallback and omits manual Authorization override', () async {
      Map<String, String>? capturedHeaders;
      final service = SupabaseAITutorService(
        invokeFunction: (String name, {Map<String, dynamic>? body, Map<String, String>? headers}) async {
          capturedHeaders = headers;
          return FunctionResponse(
            status: 200,
            data: {
              'tutorName': 'Yo‘lchi AI',
              'answer': 'Deterministic fallback javobi',
              'isAiGenerated': false,
              'isFallback': true,
              'isDeterministicFallback': true,
              'provider': 'deterministic-fallback',
              'model': 'deterministic-fallback',
            },
          );
        },
      );

      final response = await service.askTutor(
        const AskTutorRequest(message: 'Kvadrat tenglama nima?'),
      );
      expect(response.answer, 'Deterministic fallback javobi');
      expect(response.isDeterministicFallback, isTrue);
      expect(response.isFallback, isTrue);
      expect(capturedHeaders?.containsKey('Authorization'), isFalse);
    });

    testWidgets('AITutorScreen derives recentMistakes from in-memory scoresByCourse without calling getAnswerAttempts', (tester) async {
      demoSessionActive.value = true;
      final storage = await LocalStorageService.load();
      final spyRepo = _SpyLearnerRepo();
      final spyTutor = _SpyAITutorService();
      final base = await spyRepo.getProfile();
      await spyRepo.updateProfile(
        base.copyWith(selectedCourseId: 'course_math_01'),
        fields: const {LearnerProfileField.selectedCourse},
      );
      await spyRepo.saveSkillScores('course_math_01', {
        'skill_math_algebra': SkillScore(
          skillId: 'skill_math_algebra',
          courseId: 'course_math_01',
          score: 42,
          lastUpdated: DateTime.now().millisecondsSinceEpoch,
          masteryLevel: MasteryLevel.needsRemediation,
          isWeakestFocus: true,
        ),
      });

      final container = ProviderContainer(
        overrides: [
          localStorageServiceProvider.overrideWithValue(storage),
          learnerRepositoryProvider.overrideWithValue(spyRepo),
          aiTutorServiceProvider.overrideWithValue(spyTutor),
          courseRepositoryProvider.overrideWithValue(InMemoryCourseRepository()),
          lessonRepositoryProvider.overrideWithValue(InMemoryLessonRepository()),
        ],
      );
      addTearDown(container.dispose);

      await container.read(learnerStateNotifierProvider.notifier).loadProfile();
      await container.read(courseStateNotifierProvider.notifier).init();

      await tester.pumpWidget(
        _wrapApp(container: container, child: const AITutorScreen()),
      );
      await tester.pumpAndSettle();

      await tester.enterText(find.byType(TextField), 'Yordam bering');
      await tester.tap(find.byIcon(Icons.arrow_upward_rounded));
      await tester.pumpAndSettle();

      expect(spyRepo.getAnswerAttemptsCalls, 0);
      expect(spyTutor.lastRequest, isNotNull);
      expect(spyTutor.lastRequest!.recentMistakes, isNotEmpty);
      expect(spyTutor.lastRequest!.recentMistakes.first, contains('42%'));
    });

    testWidgets('ProgressScreen renders 0-min weekly bars, Accuracy summary, and 7-day streak threshold', (tester) async {
      tester.view.physicalSize = const Size(360, 800) * 2.0;
      tester.view.devicePixelRatio = 2.0;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);

      demoSessionActive.value = true;
      final storage = await LocalStorageService.load();
      final spyRepo = _SpyLearnerRepo()
        ..activityOverride = List.generate(
          7,
          (i) => DailyActivitySummary(
            date: _tashkentDate(6 - i),
            activeMinutes: 0,
            xpEarned: 0,
            lessonsCompleted: 0,
            questionsAnswered: i == 6 ? 10 : 0,
            correctAnswers: i == 6 ? 8 : 0,
            accuracyPercent: i == 6 ? 80 : 0,
          ),
        );
      final base = await spyRepo.getProfile();
      await spyRepo.updateProfile(
        base.copyWith(streakDays: 3),
      );

      final container = ProviderContainer(
        overrides: [
          localStorageServiceProvider.overrideWithValue(storage),
          learnerRepositoryProvider.overrideWithValue(spyRepo),
          courseRepositoryProvider.overrideWithValue(InMemoryCourseRepository()),
          lessonRepositoryProvider.overrideWithValue(InMemoryLessonRepository()),
        ],
      );
      addTearDown(container.dispose);

      await container.read(learnerStateNotifierProvider.notifier).loadProfile();
      await container.read(courseStateNotifierProvider.notifier).init();

      await tester.pumpWidget(
        _wrapApp(container: container, child: const ProgressScreen()),
      );
      await tester.pumpAndSettle();

      expect(tester.takeException(), isNull);
      // 0-min chart bars are rendered alongside empty activity caption
      expect(find.text('0.0'), findsNWidgets(7));
      expect(find.text(AppStrings.uz.progressEmptyActivity), findsOneWidget);
      // Accuracy summary is rendered (80% from 8/10)
      expect(find.text('80%'), findsOneWidget);
      // 3-day streak no longer unlocks 7-day streak badge
      expect(find.text('0/4 Olingan'), findsOneWidget);
    });
  });

  group('FIX-P2-12: KnowledgeMap multi-node aggregation', () {
    testWidgets('KnowledgeMapScreen aggregates all non-reinforcement nodes per skillId', (tester) async {
      demoSessionActive.value = true;
      final storage = await LocalStorageService.load();
      final repo = InMemoryLearnerRepository();
      final base = await repo.getProfile();
      await repo.updateProfile(
        base.copyWith(
          selectedCourseId: 'course_eng_01',
          completedLessonIds: const ['lesson_eng_vocab_1'],
          completedNodeIds: const ['node_eng_vocab_1'],
        ),
      );
      await repo.saveSkillScores('course_eng_01', {
        'skill_eng_vocab': SkillScore(
          skillId: 'skill_eng_vocab',
          courseId: 'course_eng_01',
          score: 80,
          lastUpdated: DateTime.now().millisecondsSinceEpoch,
          masteryLevel: MasteryLevel.proficient,
        ),
      });

      final multiNodes = [
        const LearningPathNode(
          id: 'node_eng_vocab_1',
          courseId: 'course_eng_01',
          skillId: 'skill_eng_vocab',
          title: 'Vocab A1',
          description: 'A1',
          status: NodeStatus.completed,
          targetLessonId: 'lesson_eng_vocab_1',
          estimatedMinutes: 10,
          prerequisites: [],
          requiredScore: 60,
          isReinforcement: false,
          order: 1,
        ),
        const LearningPathNode(
          id: 'node_eng_vocab_2',
          courseId: 'course_eng_01',
          skillId: 'skill_eng_vocab',
          title: 'Vocab A2',
          description: 'A2',
          status: NodeStatus.available,
          targetLessonId: 'lesson_eng_vocab_2',
          estimatedMinutes: 10,
          prerequisites: ['node_eng_vocab_1'],
          requiredScore: 60,
          isReinforcement: false,
          order: 2,
        ),
      ];

      final container = ProviderContainer(
        overrides: [
          localStorageServiceProvider.overrideWithValue(storage),
          learnerRepositoryProvider.overrideWithValue(repo),
          courseRepositoryProvider.overrideWithValue(InMemoryCourseRepository()),
          lessonRepositoryProvider.overrideWithValue(_MultiNodeLessonRepo(multiNodes)),
        ],
      );
      addTearDown(container.dispose);

      await container.read(learnerStateNotifierProvider.notifier).loadProfile();
      await container.read(courseStateNotifierProvider.notifier).init();
      await container
          .read(roadmapStateNotifierProvider.notifier)
          .loadRoadmap('course_eng_01');

      await tester.pumpWidget(
        _wrapApp(container: container, child: const KnowledgeMapScreen()),
      );
      await tester.pumpAndSettle();

      expect(find.text('1/2 dars'), findsOneWidget);
    });
  });

  group('FIX-P2-20: .svg image support & FlashcardDeckWidget sanitization', () {
    test('LessonMedia.tryParse and sanitizeImageSource allow .svg paths', () {
      expect(
        LessonMedia.sanitizeImageSource('/lesson-media/english/a1-starter-greeting.svg'),
        '/lesson-media/english/a1-starter-greeting.svg',
      );
      final parsed = LessonMedia.tryParse({
        'id': 'media_svg_1',
        'kind': 'image',
        'language': 'en',
        'source': '/lesson-media/english/a1-starter-greeting.svg',
        'title': 'Greeting',
        'alt': 'Two learners greeting',
        'reviewStatus': 'approved',
      });
      expect(parsed, isNotNull);
    });

    testWidgets('FlashcardDeckWidget sanitizes imageSrc/audioSrc and maps .svg to .png', (tester) async {
      const badCard = LessonFlashcard(
        id: 'fc_bad',
        front: 'Bad media',
        backUz: 'Yomon',
        backRu: 'Плохой',
        example: 'Example',
        imageSrc: '/lesson-media/english/a1-starter-dialogue.mp3',
        audioSrc: '/lesson-media/english/a1-starter-greeting.png',
      );
      const svgCard = LessonFlashcard(
        id: 'fc_svg',
        front: 'Hello',
        backUz: 'Salom',
        backRu: 'Привет',
        example: 'Hello!',
        imageSrc: '/lesson-media/english/a1-starter-greeting.svg',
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
                flashcards: [badCard],
                courseId: 'course_eng_01',
              ),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      // Bad extensions are rejected: no Image widget, no audio button
      expect(find.byType(Image), findsNothing);
      expect(find.byIcon(Icons.volume_up_rounded), findsNothing);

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
                flashcards: [svgCard],
                courseId: 'course_eng_01',
              ),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      final img = tester.widget<Image>(find.byType(Image));
      final assetImg = img.image as AssetImage;
      expect(assetImg.assetName, 'assets/lesson_media/english/a1-starter-greeting.png');
    });

    testWidgets('LessonMediaWidget maps .svg image source to bundled .png asset', (tester) async {
      final svgMedia = LessonMedia.tryParse({
        'id': 'media_svg_widget',
        'kind': 'image',
        'language': 'en',
        'source': '/lesson-media/english/a1-starter-greeting.svg',
        'title': 'Greeting',
        'alt': 'Greeting illustration',
        'reviewStatus': 'approved',
      });
      expect(svgMedia, isNotNull);

      await tester.pumpWidget(
        ProviderScope(
          child: MaterialApp(
            home: Scaffold(
              body: SingleChildScrollView(
                child: LessonMediaWidget(media: svgMedia!),
              ),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      final img = tester.widget<Image>(find.byType(Image));
      final assetImg = img.image as AssetImage;
      expect(assetImg.assetName, 'assets/lesson_media/english/a1-starter-greeting.png');
    });

    test('recordSessionHeartbeat & learningReminders work in InMemoryLearnerRepository and SupabaseLearnerRepository', () async {
      // 1. InMemoryLearnerRepository
      final inMem = InMemoryLearnerRepository();
      await inMem.recordSessionHeartbeat(
        sessionId: 'sess-1',
        courseId: 'course_math_01',
        lessonId: 'lesson_math_alg_01',
        platform: 'android',
      );
      // 2 more ticks (30s + 30s = 60s = 1 activeMinute)
      await inMem.recordSessionHeartbeat(
        sessionId: 'sess-1',
        courseId: 'course_math_01',
        lessonId: 'lesson_math_alg_01',
        platform: 'android',
      );
      await inMem.recordSessionHeartbeat(
        sessionId: 'sess-1',
        courseId: 'course_math_01',
        lessonId: 'lesson_math_alg_01',
        platform: 'android',
      );
      final activity = await inMem.getDailyActivity(7);
      expect(activity.last.activeMinutes, 1);

      expect(await inMem.getLearningReminders(), isTrue);
      expect(await inMem.setLearningReminders(false), isFalse);
      expect(await inMem.getLearningReminders(), isFalse);

      await inMem.resetAll();
      expect(await inMem.getLearningReminders(), isTrue);
      expect((await inMem.getDailyActivity(7)).last.activeMinutes, 0);

      // 2. SupabaseLearnerRepository RPC calls
      SupabaseConfig.hasRemoteConfiguration = true;
      final storage = await LocalStorageService.load();
      Map<String, dynamic>? heartbeatParams;
      Map<String, dynamic>? remindersParams;
      final client = await _buildAuthedClient((request) async {
        final path = request.url.path;
        if (path.endsWith('/rest/v1/rpc/record_session_heartbeat')) {
          heartbeatParams = jsonDecode(request.body) as Map<String, dynamic>;
          return http.Response('{"added_active_seconds": 30}', 200, request: request);
        }
        if (path.endsWith('/rest/v1/rpc/set_learning_reminders')) {
          remindersParams = jsonDecode(request.body) as Map<String, dynamic>;
          return http.Response('false', 200, request: request);
        }
        if (path.endsWith('/rest/v1/user_preferences')) {
          return http.Response(
            '{"notifications_enabled": false}',
            200,
            request: request,
            headers: const {'content-type': 'application/json'},
          );
        }
        return http.Response('[]', 200, request: request);
      });
      await SupabaseConfig.bindClientForTesting(client, storage: storage);

      final supaRepo = SupabaseLearnerRepository(storage: storage, client: client);
      await supaRepo.recordSessionHeartbeat(
        sessionId: '00000000-0000-4000-8000-000000000001',
        courseId: 'course_math_01',
        lessonId: null,
        platform: 'ios',
      );
      expect(heartbeatParams, {
        'p_session_id': '00000000-0000-4000-8000-000000000001',
        'p_course_id': 'course_math_01',
        'p_lesson_id': null,
        'p_platform': 'ios',
      });
      expect(await supaRepo.setLearningReminders(false), isFalse);
      expect(remindersParams, {'p_enabled': false});
      expect(await supaRepo.getLearningReminders(), isFalse);
    });

    test('GetKnowledgeMapUseCase computes strongestSkill accurately', () {
      final useCase = GetKnowledgeMapUseCase(
        InMemoryCourseRepository(),
        InMemoryLearnerRepository(),
      );
      final data = useCase.buildFromLoadedState(
        courseId: 'course_eng_01',
        skills: const [
          Skill(id: 's1', courseId: 'course_eng_01', name: 'Grammar', code: 'GRAM', description: 'G', order: 1, iconName: 'book'),
          Skill(id: 's2', courseId: 'course_eng_01', name: 'Vocab', code: 'VOC', description: 'V', order: 2, iconName: 'book'),
          Skill(id: 's3', courseId: 'course_eng_01', name: 'Reading', code: 'READ', description: 'R', order: 3, iconName: 'book'),
        ],
        profile: LearnerProfile(
          id: 'u1',
          name: 'Aziz',
          selectedCourseId: 'course_eng_01',
          goal: OnboardingGoal.mastery,
          dailyMinutes: 15,
          initialLevel: InitialLevel.intermediate,
          xp: 100,
          streakDays: 2,
          lastActiveDate: _tashkentDate(),
          scoresByCourse: {
            'course_eng_01': {
              's1': SkillScore(
                skillId: 's1',
                courseId: 'course_eng_01',
                score: 50,
                lastUpdated: 1000,
                masteryLevel: MasteryLevel.developing,
              ),
              's2': SkillScore(
                skillId: 's2',
                courseId: 'course_eng_01',
                score: 90,
                lastUpdated: 1000,
                masteryLevel: MasteryLevel.mastered,
              ),
              's3': SkillScore(
                skillId: 's3',
                courseId: 'course_eng_01',
                score: 70,
                lastUpdated: 1000,
                masteryLevel: MasteryLevel.proficient,
              ),
            },
          },
          completedLessonIds: const [],
          completedNodeIds: const [],
          completedReinforcementIds: const [],
          createdAt: 1000,
        ),
      );
      expect(data.weakestSkill?.skillId, 's1');
      expect(data.strongestSkill?.skillId, 's2');
      expect(data.strongestSkill?.score, 90);
    });

    testWidgets('ProfileScreen supports reminders toggle, inline study-plan edit, password reset, and signOutGlobal', (tester) async {
      tester.view.physicalSize = const Size(360, 800) * 2.0;
      tester.view.devicePixelRatio = 2.0;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);

      final spyRepo = _SpyLearnerRepo();
      final fakeAuth = _FakeAuthRepo();
      final storage = await LocalStorageService.load();

      final container = ProviderContainer(
        overrides: [
          localStorageServiceProvider.overrideWithValue(storage),
          learnerRepositoryProvider.overrideWithValue(spyRepo),
          authRepositoryProvider.overrideWithValue(fakeAuth),
          courseRepositoryProvider.overrideWithValue(InMemoryCourseRepository()),
          lessonRepositoryProvider.overrideWithValue(InMemoryLessonRepository()),
        ],
      );
      addTearDown(container.dispose);

      await container.read(learnerStateNotifierProvider.notifier).loadProfile();
      await container.read(courseStateNotifierProvider.notifier).init();

      final router = GoRouter(
        initialLocation: '/profile',
        routes: [
          GoRoute(path: '/profile', builder: (_, _) => const ProfileScreen()),
          GoRoute(path: '/onboarding', builder: (_, _) => const Scaffold(body: Text('ONBOARDING_PAGE'))),
          GoRoute(path: '/login', builder: (_, _) => const Scaffold(body: Text('LOGIN_PAGE'))),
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
      expect(tester.takeException(), isNull);

      // PR #16 redesigned ProfileScreen:
      // 1. Study plan link opens /onboarding from the learning section
      final studyPlanBtn = find.text(AppStrings.uz.studyPlanTitle);
      await tester.ensureVisible(studyPlanBtn);
      await tester.tap(studyPlanBtn);
      await tester.pumpAndSettle();
      expect(find.text('ONBOARDING_PAGE'), findsOneWidget);
      router.pop();
      await tester.pumpAndSettle();

      // 2. NotificationSettings panel is rendered for signed-in learners
      expect(find.byType(NotificationSettings), findsOneWidget);

      // 3. Password reset CTA opens confirmation dialog and triggers email reset
      final resetBtn = find.text(AppStrings.uz.profileResetPassword);
      await tester.ensureVisible(resetBtn);
      await tester.tap(resetBtn);
      await tester.pumpAndSettle();
      final confirmResetBtn = find.descendant(
        of: find.byType(AlertDialog),
        matching: find.text(AppStrings.uz.sendResetLinkAction),
      );
      await tester.tap(confirmResetBtn);
      await tester.pumpAndSettle();
      expect(fakeAuth.resetEmailCalledWith, 'student@bilimyol.uz');
      expect(
        find.text(AppStrings.uz.resetLinkSentBody('student@bilimyol.uz')),
        findsOneWidget,
      );

      // 4. Global sign out with confirmation dialog
      final logoutAllBtn = find.text(AppStrings.uz.logoutAllAction);
      await tester.ensureVisible(logoutAllBtn);
      await tester.tap(logoutAllBtn);
      await tester.pumpAndSettle();

      expect(find.text(AppStrings.uz.logoutAllConfirmTitle), findsOneWidget);
      final confirmBtn = find.descendant(
        of: find.byType(AlertDialog),
        matching: find.text(AppStrings.uz.logout),
      );
      await tester.tap(confirmBtn);
      await tester.pumpAndSettle();

      expect(fakeAuth.signOutGlobalCalls, 1);
      expect(find.text('LOGIN_PAGE'), findsOneWidget);
    });

    testWidgets('ProfileScreen hides learner-only study-plan editor & reminders toggle for non-demo Admin', (tester) async {
      final storage = await LocalStorageService.load();
      final adminRepo = _SpyLearnerRepo();
      final base = await adminRepo.getProfile();
      await adminRepo.updateProfile(base.copyWith(role: 'admin'));

      final container = ProviderContainer(
        overrides: [
          localStorageServiceProvider.overrideWithValue(storage),
          learnerRepositoryProvider.overrideWithValue(adminRepo),
          authRepositoryProvider.overrideWithValue(_FakeAuthRepo()),
          courseRepositoryProvider.overrideWithValue(InMemoryCourseRepository()),
          lessonRepositoryProvider.overrideWithValue(InMemoryLessonRepository()),
        ],
      );
      addTearDown(container.dispose);

      await container.read(learnerStateNotifierProvider.notifier).loadProfile();
      await container.read(courseStateNotifierProvider.notifier).init();

      await tester.pumpWidget(
        _wrapApp(container: container, child: const ProfileScreen()),
      );
      await tester.pumpAndSettle();

      expect(find.text(AppStrings.uz.profileBadgeAdmin), findsOneWidget);
      expect(find.text(AppStrings.uz.studyPlanTitle), findsNothing);
      expect(find.text(AppStrings.uz.learningRemindersTitle), findsNothing);
      expect(find.byType(Switch), findsNothing);
      expect(find.text(AppStrings.uz.logoutAllAction), findsOneWidget);
    });
  });
}
