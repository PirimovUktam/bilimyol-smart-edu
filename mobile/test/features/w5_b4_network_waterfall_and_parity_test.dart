import 'dart:convert';

import 'package:bilimyol_mobile/app/providers.dart';
import 'package:bilimyol_mobile/core/auth/demo_session.dart';
import 'package:bilimyol_mobile/core/config/supabase_config.dart';
import 'package:bilimyol_mobile/core/storage/local_storage_service.dart';
import 'package:bilimyol_mobile/data/repositories/in_memory_course_repository.dart';
import 'package:bilimyol_mobile/data/repositories/in_memory_lesson_repository.dart';
import 'package:bilimyol_mobile/data/repositories/supabase_learner_repository.dart';
import 'package:bilimyol_mobile/domain/entities/learner_profile.dart';
import 'package:bilimyol_mobile/domain/entities/lesson.dart';
import 'package:bilimyol_mobile/domain/entities/question.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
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
  String userId = '00000000-0000-4000-8000-0000000005b4',
  String email = 'w5b4@bilimyol.uz',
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
              'user_metadata': {'first_name': 'Aziza'},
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

class _TwoStepLessonRepository extends InMemoryLessonRepository {
  final Lesson customLesson;
  _TwoStepLessonRepository(this.customLesson);

  @override
  Future<Lesson?> getLessonById(String lessonId) async {
    if (lessonId == customLesson.id) return customLesson;
    return super.getLessonById(lessonId);
  }
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  const userId = '00000000-0000-4000-8000-0000000005b4';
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
    SupabaseConfig.hasRemoteConfiguration = true;
    SupabaseConfig.isConfigured = true;
    demoSessionActive.value = false;
  });

  tearDown(() async {
    await SupabaseConfig.bindClientForTesting(null);
    SupabaseConfig.hasRemoteConfiguration = prevRemote;
    SupabaseConfig.isConfigured = prevConfigured;
    SupabaseConfig.isProductionEnvOverride = prevProd;
    demoSessionActive.value = prevDemo;
  });

  http.Response jsonResp(http.Request req, Object body, {int status = 200}) {
    return http.Response(
      jsonEncode(body),
      status,
      request: req,
      headers: const {'content-type': 'application/json'},
    );
  }

  Future<http.Response> Function(http.Request) buildRestHandler(
    List<http.Request> recordedRequests, {
    int completedLessonCount = 2,
    String? lastActivityDate,
    int streakDays = 6,
  }) {
    final todayStr = DateTime.now()
        .toUtc()
        .add(const Duration(hours: 5))
        .toIso8601String()
        .split('T')
        .first;
    return (http.Request req) async {
      recordedRequests.add(req);
      final path = req.url.path;

      if (path.endsWith('/rest/v1/profiles')) {
        return jsonResp(req, {
          'id': userId,
          'first_name': 'Aziza',
          'last_name': 'Karimova',
          'display_name': 'Aziza Karimova',
          'email': 'w5b4@bilimyol.uz',
          'avatar_url': null,
          'role': 'student',
        });
      }
      if (path.endsWith('/rest/v1/learner_profiles')) {
        if (req.method == 'POST' || req.method == 'PATCH') {
          return jsonResp(req, <Object>[]);
        }
        return jsonResp(req, {
          'user_id': userId,
          'selected_course_id': 'course_eng_01',
          'goal': 'mastery',
          'daily_minutes': 15,
          'initial_level': 'beginner',
          'flashcard_srs_by_course': <String, Object>{},
          'placement_score_by_course': <String, Object>{},
          'placement_cefr_by_course': <String, Object>{},
          'placement_skill_scores_by_course': <String, Object>{},
          'course_levels': <String, Object>{},
          'course_learning_plans': <String, Object>{},
        });
      }
      if (path.endsWith('/rest/v1/gamification_profiles')) {
        return jsonResp(req, {
          'user_id': userId,
          'xp': 120,
          'streak_days': streakDays,
          'last_activity_date': lastActivityDate ?? todayStr,
        });
      }
      if (path.endsWith('/rest/v1/learner_skill_scores')) {
        return jsonResp(req, [
          {
            'id': 1,
            'course_id': 'course_eng_01',
            'skill_id': 'skill_eng_vocab',
            'score': 45,
            'last_updated': '2026-12-01T00:00:00Z',
            'mastery_level': 'developing',
            'is_weakest_focus': true,
            'attempt_count': 2,
          },
        ]);
      }
      if (path.endsWith('/rest/v1/lesson_progress')) {
        final qOffset = int.tryParse(req.url.queryParameters['offset'] ?? '');
        final qLimit = int.tryParse(req.url.queryParameters['limit'] ?? '');
        int start;
        int endInclusive;
        if (qOffset != null || qLimit != null) {
          start = qOffset ?? 0;
          endInclusive = start + (qLimit ?? 1000) - 1;
        } else {
          final rangeHeader = req.headers['range'] ?? '0-999';
          final parts = rangeHeader.replaceAll('bytes=', '').split('-');
          start = int.tryParse(parts.first) ?? 0;
          endInclusive = parts.length > 1 ? (int.tryParse(parts[1]) ?? 999) : 999;
        }
        final all = List.generate(
          completedLessonCount,
          (i) => {'lesson_id': 'lesson_bulk_${i + 1}'},
        );
        final slice = start >= all.length
            ? <Map<String, Object>>[]
            : all.sublist(
                start,
                (endInclusive + 1) > all.length ? all.length : (endInclusive + 1),
              );
        return jsonResp(req, slice);
      }
      if (path.endsWith('/rest/v1/reinforcement_attempts')) {
        return jsonResp(req, <Object>[]);
      }
      if (path.endsWith('/rest/v1/roadmap_nodes')) {
        return jsonResp(req, [
          {'id': 'node_eng_1', 'target_lesson_id': 'lesson_bulk_1'},
          {'id': 'node_eng_500', 'target_lesson_id': 'lesson_bulk_500'},
        ]);
      }
      if (path.endsWith('/rest/v1/rpc/get_completed_roadmap_node_ids')) {
        return jsonResp(req, ['node_eng_1', 'node_eng_500']);
      }
      if (path.endsWith('/rest/v1/rpc/submit_answer_attempt')) {
        final body = jsonDecode(req.body) as Map<String, dynamic>;
        final idx = (body['p_selected_index'] as num?)?.toInt() ?? 0;
        final ok = idx == 1;
        return jsonResp(req, {
          'is_correct': ok,
          'new_skill_score': ok ? 68 : 38,
          'xp_awarded': ok ? 10 : 0,
          'total_xp': ok ? 130 : 120,
          'explanation': 'Server explanation',
          'correct_option': 'Hello',
        });
      }
      return jsonResp(req, <Object>[]);
    };
  }

  test(
    'FIX-P1-50 (Flutter): non-final submitInteractiveQuiz makes 1 RPC HTTP request with 0 getProfile/loadRoadmap waterfalls and updates XP/skill score locally',
    () async {
      final recorded = <http.Request>[];
      final client = await _buildAuthedClient(buildRestHandler(recorded));
      await SupabaseConfig.bindClientForTesting(client);
      final prefs = await SharedPreferences.getInstance();
      final storage = LocalStorageService(prefs: prefs);
      final learnerRepo = SupabaseLearnerRepository(
        storage: storage,
        client: client,
      );

      const q1 = Question(
        id: 'q_eng_1',
        courseId: 'course_eng_01',
        skillId: 'skill_eng_vocab',
        text: 'Choose greeting',
        options: ['Bye', 'Hello'],
        correctIndex: -1,
        difficulty: QuestionDifficulty.easy,
        explanation: '',
      );
      const q2 = Question(
        id: 'q_eng_2',
        courseId: 'course_eng_01',
        skillId: 'skill_eng_vocab',
        text: 'Choose farewell',
        options: ['Hello', 'Goodbye'],
        correctIndex: -1,
        difficulty: QuestionDifficulty.easy,
        explanation: '',
      );
      const twoStepLesson = Lesson(
        id: 'lesson_w5b4_two_step',
        courseId: 'course_eng_01',
        skillId: 'skill_eng_vocab',
        title: 'Greetings',
        estimatedMinutes: 5,
        summary: 'Summary',
        reinforcementExercise: q1,
        steps: [
          LessonStep(
            id: 's1',
            stepNumber: 1,
            type: LessonStepType.interactiveQuestion,
            title: 'Step 1',
            content: 'Pick one',
            interactiveQuestion: q1,
          ),
          LessonStep(
            id: 's2',
            stepNumber: 2,
            type: LessonStepType.interactiveQuestion,
            title: 'Step 2',
            content: 'Pick two',
            interactiveQuestion: q2,
          ),
        ],
      );

      final container = ProviderContainer(
        overrides: [
          localStorageServiceProvider.overrideWithValue(storage),
          authSessionUserIdProvider.overrideWithValue(userId),
          learnerRepositoryProvider.overrideWithValue(learnerRepo),
          courseRepositoryProvider.overrideWithValue(InMemoryCourseRepository()),
          lessonRepositoryProvider.overrideWithValue(
            _TwoStepLessonRepository(twoStepLesson),
          ),
        ],
      );
      addTearDown(container.dispose);

      await container.read(learnerStateNotifierProvider.notifier).loadProfile();
      await container
          .read(lessonSessionNotifierProvider.notifier)
          .startLesson(twoStepLesson.id);
      await pumpEventQueue();

      recorded.clear();

      container.read(lessonSessionNotifierProvider.notifier).selectOption(1);
      await container
          .read(lessonSessionNotifierProvider.notifier)
          .submitInteractiveQuiz();

      expect(
        recorded.map((r) => r.url.path).toList(),
        equals(['/rest/v1/rpc/submit_answer_attempt']),
      );
      expect(
        container.read(lessonSessionNotifierProvider).isSubmittingAnswer,
        isFalse,
      );
      expect(
        container.read(lessonSessionNotifierProvider).answerResult?.isCorrect,
        isTrue,
      );

      final updatedProfile = container
          .read(learnerStateNotifierProvider)
          .valueOrNull;
      expect(updatedProfile?.xp, equals(130));
      expect(
        updatedProfile?.scoresByCourse['course_eng_01']?['skill_eng_vocab']
            ?.score,
        equals(68),
      );
      // Must increment attemptCount once (2 -> 3), never double-counting (+2) across repo + notifier
      expect(
        updatedProfile?.scoresByCourse['course_eng_01']?['skill_eng_vocab']
            ?.attemptCount,
        equals(3),
      );
      expect(
        learnerRepo.cachedProfile
            ?.scoresByCourse['course_eng_01']?['skill_eng_vocab']
            ?.attemptCount,
        equals(3),
      );
    },
  );

  test(
    'FIX-P1-50 (Flutter): 10 consecutive recordFlashcardReview swipes perform 0 GET/getProfile HTTP requests (only 1 upsert POST per swipe)',
    () async {
      final recorded = <http.Request>[];
      final client = await _buildAuthedClient(buildRestHandler(recorded));
      await SupabaseConfig.bindClientForTesting(client);
      final prefs = await SharedPreferences.getInstance();
      final storage = LocalStorageService(prefs: prefs);
      final learnerRepo = SupabaseLearnerRepository(
        storage: storage,
        client: client,
      );

      await learnerRepo.getProfile();
      recorded.clear();

      for (var i = 1; i <= 10; i++) {
        await learnerRepo.recordFlashcardReview(
          courseId: 'course_eng_01',
          cardId: 'card_$i',
          remembered: i.isEven,
        );
      }

      final getRequests = recorded.where((r) => r.method == 'GET').toList();
      final postUpserts = recorded
          .where(
            (r) =>
                r.method == 'POST' &&
                r.url.path.endsWith('/rest/v1/learner_profiles'),
          )
          .toList();

      expect(getRequests, isEmpty);
      expect(postUpserts.length, equals(10));
    },
  );

  test(
    'FIX-P1-50 & FIX-P2-26 (Flutter): getProfile() with 520 completed lessons uses get_completed_roadmap_node_ids (0 target_lesson_id=in URLs), coalesces concurrent calls, and decays stale streak',
    () async {
      final recorded = <http.Request>[];
      final client = await _buildAuthedClient(
        buildRestHandler(
          recorded,
          completedLessonCount: 520,
          lastActivityDate: '2026-01-01',
          streakDays: 14,
        ),
      );
      await SupabaseConfig.bindClientForTesting(client);
      final prefs = await SharedPreferences.getInstance();
      final storage = LocalStorageService(prefs: prefs);
      final learnerRepo = SupabaseLearnerRepository(
        storage: storage,
        client: client,
      );

      final results = await Future.wait<LearnerProfile>([
        learnerRepo.getProfile(),
        learnerRepo.getProfile(),
        learnerRepo.getProfile(),
      ]);

      final profile = results.first;
      expect(profile.completedLessonIds.length, equals(520));
      expect(profile.completedNodeIds, containsAll(['node_eng_1', 'node_eng_500']));
      expect(profile.streakDays, equals(0));

      final inFilterRequests = recorded
          .where((r) => r.url.query.contains('target_lesson_id=in.'))
          .toList();
      expect(inFilterRequests, isEmpty);

      final rpcRequests = recorded
          .where(
            (r) => r.url.path.endsWith('/rest/v1/rpc/get_completed_roadmap_node_ids'),
          )
          .toList();
      expect(rpcRequests.length, equals(1));

      final profileTableRequests = recorded
          .where((r) => r.url.path.endsWith('/rest/v1/profiles'))
          .toList();
      expect(profileTableRequests.length, equals(1));
    },
  );
}
