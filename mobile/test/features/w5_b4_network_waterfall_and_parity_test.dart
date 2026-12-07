import 'dart:async';
import 'dart:convert';

import 'package:bilimyol_mobile/app/providers.dart';
import 'package:bilimyol_mobile/core/auth/demo_session.dart';
import 'package:bilimyol_mobile/core/config/supabase_config.dart';
import 'package:bilimyol_mobile/core/storage/local_storage_service.dart';
import 'package:bilimyol_mobile/data/repositories/in_memory_course_repository.dart';
import 'package:bilimyol_mobile/data/repositories/in_memory_learner_repository.dart';
import 'package:bilimyol_mobile/data/repositories/in_memory_lesson_repository.dart';
import 'package:bilimyol_mobile/data/repositories/supabase_learner_repository.dart';
import 'package:bilimyol_mobile/domain/entities/learner_profile.dart';
import 'package:bilimyol_mobile/domain/entities/learning_path_node.dart';
import 'package:bilimyol_mobile/domain/entities/lesson.dart';
import 'package:bilimyol_mobile/domain/entities/question.dart';
import 'package:bilimyol_mobile/domain/entities/skill_score.dart';
import 'package:bilimyol_mobile/domain/repositories/i_learner_repository.dart';
import 'package:bilimyol_mobile/domain/usecases/submit_reinforcement_use_case.dart';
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

  test(
    'ADV-CRIT-01 & DB-MAJ-03 (Flutter): cachedProfile guards active currentUser.id and concurrent getProfile() + markLessonCompleted() bumps _cacheEpoch without coalescing onto pre-completion future',
    () async {
      final recorded = <http.Request>[];
      final preCompletionGate = Completer<void>();
      var completedOnServer = false;

      final client = await _buildAuthedClient((req) async {
        recorded.add(req);
        final path = req.url.path;
        if (path.endsWith('/rest/v1/lesson_progress')) {
          if (!completedOnServer) {
            await preCompletionGate.future;
            return jsonResp(req, <Object>[]);
          }
          return jsonResp(req, [
            {'lesson_id': 'lesson_done_1'},
          ]);
        }
        if (path.endsWith('/rest/v1/rpc/complete_lesson')) {
          completedOnServer = true;
          return jsonResp(req, {'completed': true, 'xp_awarded': 20});
        }
        if (path.endsWith('/rest/v1/rpc/get_completed_roadmap_node_ids')) {
          return jsonResp(req, completedOnServer ? ['node_done_1'] : <String>[]);
        }
        return buildRestHandler(<http.Request>[])(req);
      });
      await SupabaseConfig.bindClientForTesting(client);
      final prefs = await SharedPreferences.getInstance();
      final storage = LocalStorageService(prefs: prefs);
      final learnerRepo = SupabaseLearnerRepository(
        storage: storage,
        client: client,
      );

      final preReadFuture = learnerRepo.getProfile();
      await pumpEventQueue();

      await learnerRepo.markLessonCompleted(
        'lesson_done_1',
        courseId: 'course_eng_01',
      );

      // Post-completion getProfile() MUST NOT coalesce onto preReadFuture!
      final postProfile = await learnerRepo.getProfile();
      expect(postProfile.completedLessonIds, contains('lesson_done_1'));

      // Now let slow pre-completion read finish — must NOT overwrite _cachedProfile!
      preCompletionGate.complete();
      await preReadFuture;
      expect(
        learnerRepo.cachedProfile?.completedLessonIds,
        contains('lesson_done_1'),
      );

      // Signing out invalidates currentUser -> cachedProfile getter MUST return null!
      await client.auth.signOut(scope: SignOutScope.local);
      expect(learnerRepo.cachedProfile, isNull);
    },
  );

  test(
    'CODE-MAJ-04 & CODE-MAJ-03 (Flutter): empty [] get_completed_roadmap_node_ids incurs 0 roadmap_nodes GETs, and brand-new user (streakDays=0, lastActiveDate=today) advances streak 0 -> 1 + recomputes isWeakestFocus & preserves attemptCount >= 2',
    () async {
      final recorded = <http.Request>[];
      final client = await _buildAuthedClient((req) async {
        recorded.add(req);
        final path = req.url.path;
        if (path.endsWith('/rest/v1/gamification_profiles')) {
          // Brand-new provisioned user: null last_activity_date, streak_days = 0
          return jsonResp(req, {
            'user_id': userId,
            'xp': 0,
            'streak_days': 0,
            'last_activity_date': null,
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
            {
              'id': 2,
              'course_id': 'course_eng_01',
              'skill_id': 'skill_eng_grammar',
              'score': 64,
              'last_updated': '2026-12-01T00:00:00Z',
              'mastery_level': 'proficient',
              'is_weakest_focus': false,
              'attempt_count': 2,
            },
          ]);
        }
        if (path.endsWith('/rest/v1/rpc/get_completed_roadmap_node_ids')) {
          // Starter lesson completed, 0 roadmap nodes completed -> empty []
          return jsonResp(req, <String>[]);
        }
        if (path.endsWith('/rest/v1/rpc/submit_answer_attempt')) {
          return jsonResp(req, {
            'is_correct': true,
            'new_skill_score': 85,
            'xp_awarded': 2,
            'total_xp': 2,
            'total_attempts': 1,
            'explanation': 'Correct',
          });
        }
        return buildRestHandler(<http.Request>[], completedLessonCount: 1)(req);
      });
      await SupabaseConfig.bindClientForTesting(client);
      final prefs = await SharedPreferences.getInstance();
      final storage = LocalStorageService(prefs: prefs);
      final learnerRepo = SupabaseLearnerRepository(
        storage: storage,
        client: client,
      );

      final initial = await learnerRepo.getProfile();
      expect(initial.streakDays, equals(0));
      expect(
        recorded.where((r) => r.url.path.endsWith('/rest/v1/roadmap_nodes')),
        isEmpty,
      );

      await learnerRepo.submitAnswerAttempt(
        courseId: 'course_eng_01',
        skillId: 'skill_eng_vocab',
        lessonId: 'lesson_eng_a1_1',
        questionId: 'q_eng_1',
        selectedIndex: 1,
        selectedAnswer: 'Hello',
      );

      final patched = learnerRepo.cachedProfile!;
      expect(patched.streakDays, equals(1));
      final vocab = patched.scoresByCourse['course_eng_01']!['skill_eng_vocab']!;
      final grammar =
          patched.scoresByCourse['course_eng_01']!['skill_eng_grammar']!;
      expect(vocab.attemptCount, equals(2));
      expect(vocab.masteryLevel, equals(MasteryLevel.proficient));
      expect(vocab.isWeakestFocus, isFalse);
      expect(grammar.isWeakestFocus, isTrue);
    },
  );

  test(
    'CODE-MAJ-01 & ADV-MAJ-02 (Flutter): standalone reinforcement executes 0 getProfile on wrong / 1x on correct (preserving roadmap state on wrong), formative practice skips getProfile, and non-completed lesson exit refreshes roadmap',
    () async {
      final recorded = <http.Request>[];
      var getMathProgressionCalls = 0;
      final client = await _buildAuthedClient((req) async {
        recorded.add(req);
        final path = req.url.path;
        if (path.endsWith('/rest/v1/rpc/complete_reinforcement')) {
          return jsonResp(req, {
            'old_score': 38,
            'new_score': 72,
            'xp_awarded': 15,
            'already_processed': false,
          });
        }
        if (path.endsWith('/rest/v1/rpc/submit_ai_practice_attempt')) {
          return jsonResp(req, {
            'is_correct': true,
            'explanation': 'Formative feedback',
          });
        }
        if (path.endsWith('/rest/v1/rpc/get_math_progression')) {
          getMathProgressionCalls++;
          return jsonResp(req, [
            {
              'id': 'node_math_addition',
              'course_id': 'course_math_01',
              'skill_id': 'skill_math_addition',
              'title': 'Qo‘shish',
              'description': 'Asoslar',
              'prerequisites': <String>[],
              'target_lesson_id': 'lesson_math_starter',
              'estimated_minutes': 8,
              'order_index': 1,
              'status': 'completed',
              'mastery_state': 'mastered',
              'answered': 5,
              'correct': 5,
              'required_items': 5,
              'required_score': 80,
              'passed_checkpoints': 2,
              'required_checkpoints': 2,
              'review_due': false,
              'is_optional': false,
            },
          ]);
        }
        return buildRestHandler(<http.Request>[])(req);
      });
      await SupabaseConfig.bindClientForTesting(client);
      final prefs = await SharedPreferences.getInstance();
      final storage = LocalStorageService(prefs: prefs);
      final learnerRepo = SupabaseLearnerRepository(
        storage: storage,
        client: client,
      );

      const reinfQ = Question(
        id: 'q_reinf_1',
        courseId: 'course_eng_01',
        skillId: 'skill_eng_vocab',
        text: 'Choose greeting',
        options: ['Bye', 'Hello'],
        correctIndex: -1,
        difficulty: QuestionDifficulty.easy,
        explanation: '',
      );
      const aiQ = Question(
        id: 'ai_q_formative_1',
        practiceItemId: 'ai_q_formative_1',
        courseId: 'course_eng_01',
        skillId: 'skill_eng_vocab',
        text: 'Practice item',
        options: ['A', 'B'],
        correctIndex: -1,
        difficulty: QuestionDifficulty.easy,
        explanation: '',
      );
      const formativeLesson = Lesson(
        id: 'lesson_ai_formative_1',
        courseId: 'course_eng_01',
        skillId: 'skill_eng_vocab',
        title: 'AI Practice',
        estimatedMinutes: 5,
        summary: 'Formative',
        isFormativeOnly: true,
        reinforcementExercise: aiQ,
        steps: [
          LessonStep(
            id: 's_ai_1',
            stepNumber: 1,
            type: LessonStepType.interactiveQuestion,
            title: 'Practice',
            content: '',
            interactiveQuestion: aiQ,
          ),
        ],
      );
      const twoStepCurated = Lesson(
        id: 'lesson_eng_exit_sync',
        courseId: 'course_eng_01',
        skillId: 'skill_eng_vocab',
        title: 'Two Step',
        estimatedMinutes: 5,
        summary: 'Curated',
        reinforcementExercise: reinfQ,
        steps: [
          LessonStep(
            id: 's_c_1',
            stepNumber: 1,
            type: LessonStepType.interactiveQuestion,
            title: 'Step 1',
            content: '',
            interactiveQuestion: reinfQ,
          ),
          LessonStep(
            id: 's_c_2',
            stepNumber: 2,
            type: LessonStepType.interactiveQuestion,
            title: 'Step 2',
            content: '',
            interactiveQuestion: reinfQ,
          ),
        ],
      );

      final customLessonRepo = _MultiCustomLessonRepository([
        formativeLesson,
        twoStepCurated,
      ]);

      final container = ProviderContainer(
        overrides: [
          localStorageServiceProvider.overrideWithValue(storage),
          authSessionUserIdProvider.overrideWithValue(userId),
          learnerRepositoryProvider.overrideWithValue(learnerRepo),
          courseRepositoryProvider.overrideWithValue(InMemoryCourseRepository()),
          lessonRepositoryProvider.overrideWithValue(customLessonRepo),
        ],
      );
      addTearDown(container.dispose);

      await container.read(learnerStateNotifierProvider.notifier).loadProfile();
      await pumpEventQueue();
      final preloadedRoadmap = LearningPath(
        id: 'roadmap_course_eng_01',
        courseId: 'course_eng_01',
        title: 'Ingliz tili',
        activeNodeId: 'reinf_node_eng_1',
        updatedAt: 1,
        nodes: const [
          LearningPathNode(
            id: 'node_eng_1',
            courseId: 'course_eng_01',
            skillId: 'skill_eng_vocab',
            title: 'Greetings',
            description: 'Greetings',
            prerequisites: [],
            requiredScore: 70,
            isReinforcement: false,
            estimatedMinutes: 5,
            order: 1,
            status: NodeStatus.reinforcement,
            targetLessonId: 'lesson_eng_exit_sync',
          ),
          LearningPathNode(
            id: 'reinf_node_eng_1',
            courseId: 'course_eng_01',
            skillId: 'skill_eng_vocab',
            title: 'Greetings Practice',
            description: 'Practice',
            prerequisites: [],
            requiredScore: 70,
            estimatedMinutes: 5,
            order: 2,
            isReinforcement: true,
            status: NodeStatus.reinforcement,
            targetLessonId: 'lesson_eng_exit_sync',
          ),
        ],
      );
      container
          .read(roadmapStateNotifierProvider.notifier)
          .updateRoadmapDirect(preloadedRoadmap);

      // 1. Wrong standalone reinforcement: 0 GET/getProfile calls, roadmap state NOT overwritten, LearnerStateNotifier synced!
      recorded.clear();
      final wrongRes = await container
          .read(roadmapStateNotifierProvider.notifier)
          .submitStandaloneReinforcement(
            courseId: 'course_eng_01',
            skillId: 'skill_eng_vocab',
            reinforcementNodeId: 'reinf_node_eng_1',
            question: reinfQ,
            selectedIndex: 0,
          );
      expect(wrongRes?.isCorrect, isFalse);
      expect(
        recorded.where((r) => r.url.path.endsWith('/rest/v1/profiles')),
        isEmpty,
      );
      expect(
        identical(
          container.read(roadmapStateNotifierProvider).valueOrNull,
          preloadedRoadmap,
        ),
        isTrue,
      );
      expect(
        container
            .read(learnerStateNotifierProvider)
            .valueOrNull
            ?.scoresByCourse['course_eng_01']?['skill_eng_vocab']
            ?.score,
        equals(38),
      );

      // 2. Correct standalone reinforcement: 1x getProfile (never 2x!)
      recorded.clear();
      final rightRes = await container
          .read(roadmapStateNotifierProvider.notifier)
          .submitStandaloneReinforcement(
            courseId: 'course_eng_01',
            skillId: 'skill_eng_vocab',
            reinforcementNodeId: 'reinf_node_eng_1',
            question: reinfQ,
            selectedIndex: 1,
          );
      expect(rightRes?.isCorrect, isTrue);
      expect(
        recorded.where((r) => r.url.path.endsWith('/rest/v1/profiles')).length,
        equals(1),
      );

      // 3. Formative AI practice lesson (1 step -> final step completion): 0 getProfile HTTP GETs!
      await container
          .read(lessonSessionNotifierProvider.notifier)
          .startLesson(formativeLesson.id);
      await pumpEventQueue();
      recorded.clear();

      container.read(lessonSessionNotifierProvider.notifier).selectOption(0);
      await container
          .read(lessonSessionNotifierProvider.notifier)
          .submitInteractiveQuiz();
      expect(
        recorded.where((r) => r.url.path.endsWith('/rest/v1/profiles')),
        isEmpty,
      );
      expect(container.read(lessonSessionNotifierProvider).isCompleted, isTrue);

      // 4. Non-completed curated lesson exit after >=1 server attempt refreshes roadmap!
      await container
          .read(lessonSessionNotifierProvider.notifier)
          .startLesson(twoStepCurated.id);
      await pumpEventQueue();
      customLessonRepo.baseRoadmapNodesCalls = 0;

      // Answer step 1 wrong (drops vocab score to 38 < 50% -> needs reinf_ node on roadmap!)
      container.read(lessonSessionNotifierProvider.notifier).selectOption(0);
      await container
          .read(lessonSessionNotifierProvider.notifier)
          .submitInteractiveQuiz();
      expect(customLessonRepo.baseRoadmapNodesCalls, equals(0));

      // Exiting /lesson without completing triggers roadmap refresh with 0 extra getProfile GETs!
      recorded.clear();
      await container
          .read(lessonSessionNotifierProvider.notifier)
          .syncRoadmapOnLessonExitIfNeeded();
      expect(customLessonRepo.baseRoadmapNodesCalls, equals(1));
      expect(
        recorded.where((r) => r.url.path.endsWith('/rest/v1/profiles')),
        isEmpty,
      );
      expect(getMathProgressionCalls, equals(0));

      // 5. In-lesson wrong reinforcement attempt (with 0 regular step quiz attempts) MUST also refresh roadmap on lesson exit!
      await container
          .read(lessonSessionNotifierProvider.notifier)
          .startLesson(twoStepCurated.id);
      await pumpEventQueue();
      customLessonRepo.baseRoadmapNodesCalls = 0;

      container.read(lessonSessionNotifierProvider.notifier).openReinforcement();
      final inLessonWrongReinf = await container
          .read(lessonSessionNotifierProvider.notifier)
          .submitReinforcement(0);
      expect(inLessonWrongReinf?.isCorrect, isFalse);
      expect(customLessonRepo.baseRoadmapNodesCalls, equals(0));

      await container
          .read(lessonSessionNotifierProvider.notifier)
          .syncRoadmapOnLessonExitIfNeeded();
      expect(customLessonRepo.baseRoadmapNodesCalls, equals(1));
    },
  );

  test(
    'ADV-CRIT-01b (Flutter): in-flight recordFlashcardReview upsert never clobbers newer applyAnswerAttemptDelta or resurrects invalidated post-completion cache',
    () async {
      final recorded = <http.Request>[];
      Completer<void>? srsUpsertGate;
      final client = await _buildAuthedClient((req) async {
        recorded.add(req);
        final path = req.url.path;
        if (req.method == 'POST' && path.endsWith('/rest/v1/learner_profiles')) {
          final gate = srsUpsertGate;
          if (gate != null && !gate.isCompleted) {
            await gate.future;
          }
          return jsonResp(req, <Object>[]);
        }
        if (path.endsWith('/rest/v1/rpc/complete_lesson')) {
          return jsonResp(req, {'completed': true, 'xp_awarded': 20});
        }
        return buildRestHandler(<http.Request>[])(req);
      });
      await SupabaseConfig.bindClientForTesting(client);
      final prefs = await SharedPreferences.getInstance();
      final storage = LocalStorageService(prefs: prefs);
      final learnerRepo = SupabaseLearnerRepository(
        storage: storage,
        client: client,
      );

      await learnerRepo.getProfile();

      // Case A: submitAnswerAttempt resolves while recordFlashcardReview upsert is in flight
      srsUpsertGate = Completer<void>();
      final srsFuture1 = learnerRepo.recordFlashcardReview(
        courseId: 'course_eng_01',
        cardId: 'card_race_1',
        remembered: true,
      );
      await pumpEventQueue();

      await learnerRepo.submitAnswerAttempt(
        courseId: 'course_eng_01',
        skillId: 'skill_eng_vocab',
        lessonId: 'lesson_eng_w5b4',
        questionId: 'q_eng_1',
        selectedIndex: 1,
        selectedAnswer: 'Hello',
      );
      expect(learnerRepo.cachedProfile?.xp, equals(130));
      expect(
        learnerRepo.cachedProfile
            ?.scoresByCourse['course_eng_01']?['skill_eng_vocab']
            ?.score,
        equals(68),
      );

      srsUpsertGate.complete();
      final srsRes1 = await srsFuture1;

      expect(learnerRepo.cachedProfile?.xp, equals(130));
      expect(
        learnerRepo.cachedProfile
            ?.scoresByCourse['course_eng_01']?['skill_eng_vocab']
            ?.score,
        equals(68),
      );
      expect(
        learnerRepo.cachedProfile
            ?.flashcardSrsByCourse['course_eng_01']?['card_race_1'],
        isNotNull,
      );
      expect(srsRes1.xp, equals(130));

      // Case B: markLessonCompleted invalidates cache while recordFlashcardReview upsert is in flight
      srsUpsertGate = Completer<void>();
      final srsFuture2 = learnerRepo.recordFlashcardReview(
        courseId: 'course_eng_01',
        cardId: 'card_race_2',
        remembered: true,
      );
      await pumpEventQueue();

      await learnerRepo.markLessonCompleted(
        'lesson_eng_w5b4',
        courseId: 'course_eng_01',
      );
      expect(learnerRepo.cachedProfile, isNull);

      srsUpsertGate.complete();
      await srsFuture2;
      expect(learnerRepo.cachedProfile, isNull);
    },
  );

  test(
    'MINOR-NEW-01 & ADV-R2-MIN-03 (Flutter): LearnerStateNotifier.recordFlashcardReview guards cross-user updates & merges flashcardSrsByCourse without clobbering newer state, and already_processed retry syncs authoritative streakDays/lastActiveDate',
    () async {
      final nowTashkent = DateTime.now().toUtc().add(const Duration(hours: 5));
      final today = nowTashkent.toIso8601String().split('T').first;
      final yesterday = nowTashkent
          .subtract(const Duration(days: 1))
          .toIso8601String()
          .split('T')
          .first;

      // Part 1: ADV-R2-MIN-03 — dropped-response first-of-day retry (already_processed: true with authoritative streak_days=6 & last_activity_date=today)
      final recorded = <http.Request>[];
      final client = await _buildAuthedClient((req) async {
        final path = req.url.path;
        if (path.endsWith('/rest/v1/rpc/submit_answer_attempt')) {
          return jsonResp(req, {
            'is_correct': true,
            'new_skill_score': 68,
            'xp_awarded': 0,
            'total_xp': 122,
            'effective_attempt_count': 3,
            'streak_days': 6,
            'last_activity_date': today,
            'explanation': 'Already recorded',
            'already_processed': true,
          });
        }
        return buildRestHandler(
          recorded,
          lastActivityDate: yesterday,
          streakDays: 5,
        )(req);
      });
      await SupabaseConfig.bindClientForTesting(client);
      final prefs = await SharedPreferences.getInstance();
      final storage = LocalStorageService(prefs: prefs);
      final learnerRepo = SupabaseLearnerRepository(
        storage: storage,
        client: client,
      );

      final hydrated = await learnerRepo.getProfile();
      expect(hydrated.streakDays, equals(5));
      expect(hydrated.lastActiveDate, equals(yesterday));

      await learnerRepo.submitAnswerAttemptIdempotent(
        courseId: 'course_eng_01',
        skillId: 'skill_eng_vocab',
        lessonId: 'lesson_eng_w5b4',
        questionId: 'q_eng_1',
        selectedIndex: 1,
        selectedAnswer: 'Hello',
        idempotencyKey: 'idem-flutter-first-of-day-retry',
      );
      expect(learnerRepo.cachedProfile?.xp, equals(122));
      expect(learnerRepo.cachedProfile?.streakDays, equals(6));
      expect(learnerRepo.cachedProfile?.lastActiveDate, equals(today));

      // Part 2: MINOR-NEW-01 & standalone LearnerStateNotifier.applyAnswerAttemptDelta
      final fakeRepo = _ControlledSrsLearnerRepository(
        initialProfile: hydrated,
      );
      final container = ProviderContainer(
        overrides: [
          authSessionUserIdProvider.overrideWithValue(hydrated.id),
          learnerRepositoryProvider.overrideWithValue(fakeRepo),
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
      expect(
        container.read(learnerStateNotifierProvider).valueOrNull?.streakDays,
        equals(5),
      );

      // Standalone notifier applyAnswerAttemptDelta (non-LearnerProfileCacheCapable repo) also honors authoritative streakDays on alreadyProcessed: true
      container
          .read(learnerStateNotifierProvider.notifier)
          .applyAnswerAttemptDelta(
            courseId: 'course_eng_01',
            skillId: 'skill_eng_vocab',
            newSkillScore: 70,
            xpAwarded: 0,
            totalXp: 145,
            effectiveAttemptCount: 3,
            streakDays: 6,
            lastActiveDate: today,
            alreadyProcessed: true,
            idempotencyKey: 'idem-notifier-retry',
          );
      expect(
        container.read(learnerStateNotifierProvider).valueOrNull?.xp,
        equals(145),
      );
      expect(
        container.read(learnerStateNotifierProvider).valueOrNull?.streakDays,
        equals(6),
      );
      expect(
        container
            .read(learnerStateNotifierProvider)
            .valueOrNull
            ?.lastActiveDate,
        equals(today),
      );

      // Start an in-flight loadProfile() + in-flight recordFlashcardReview(), update notifier state mid-flight, and verify:
      // a) recordFlashcardReview merges flashcardSrsByCourse onto newer state (preserving xp=160, streakDays=6)
      // b) recordFlashcardReview bumps _loadGeneration so the older in-flight loadProfile() cannot overwrite it
      // c) cross-user recordFlashcardReview response is rejected
      fakeRepo.profileGate = Completer<LearnerProfile>();
      final staleLoadFuture = container
          .read(learnerStateNotifierProvider.notifier)
          .loadProfile();
      await pumpEventQueue();

      fakeRepo.srsGate = Completer<LearnerProfile>();
      final srsFuture = container
          .read(learnerStateNotifierProvider.notifier)
          .recordFlashcardReview(
            courseId: 'course_eng_01',
            cardId: 'card_notifier_merge',
            remembered: true,
          );
      await pumpEventQueue();

      // Newer snapshot arrives while recordFlashcardReview is awaiting
      final newerSnapshot = container
          .read(learnerStateNotifierProvider)
          .valueOrNull!
          .copyWith(xp: 160);
      container
          .read(learnerStateNotifierProvider.notifier)
          .syncProfileSnapshot(newerSnapshot);

      // Resolve recordFlashcardReview with older xp=120 + new SRS deck
      fakeRepo.srsGate!.complete(
        hydrated.copyWith(
          xp: 120,
          flashcardSrsByCourse: {
            'course_eng_01': {
              'card_notifier_merge': const FlashcardSrsRecord(
                cardId: 'card_notifier_merge',
                status: 'remembered',
                reviewCount: 1,
                intervalDays: 1,
              ),
            },
          },
        ),
      );
      await srsFuture;

      final afterMerge =
          container.read(learnerStateNotifierProvider).valueOrNull!;
      expect(afterMerge.xp, equals(160));
      expect(afterMerge.streakDays, equals(6));
      expect(
        afterMerge
            .flashcardSrsByCourse['course_eng_01']?['card_notifier_merge']
            ?.status,
        equals('remembered'),
      );

      // Older loadProfile finishes after recordFlashcardReview — must NOT clobber merged SRS or xp=160
      fakeRepo.profileGate!.complete(hydrated);
      await staleLoadFuture;
      expect(
        container.read(learnerStateNotifierProvider).valueOrNull?.xp,
        equals(160),
      );
      expect(
        container
            .read(learnerStateNotifierProvider)
            .valueOrNull
            ?.flashcardSrsByCourse['course_eng_01']?['card_notifier_merge']
            ?.status,
        equals('remembered'),
      );

      // Foreign-user recordFlashcardReview result must be ignored
      fakeRepo.srsGate = Completer<LearnerProfile>()
        ..complete(
          hydrated.copyWith(
            id: 'foreign-user-intruder',
            name: 'Intruder',
            flashcardSrsByCourse: {
              'course_eng_01': {
                'intruder_card': const FlashcardSrsRecord(
                  cardId: 'intruder_card',
                  status: 'remembered',
                ),
              },
            },
          ),
        );
      await container
          .read(learnerStateNotifierProvider.notifier)
          .recordFlashcardReview(
            courseId: 'course_eng_01',
            cardId: 'intruder_card',
            remembered: true,
          );
      expect(
        container.read(learnerStateNotifierProvider).valueOrNull?.id,
        equals(hydrated.id),
      );
      expect(
        container
            .read(learnerStateNotifierProvider)
            .valueOrNull
            ?.flashcardSrsByCourse['course_eng_01']?['intruder_card'],
        isNull,
      );
    },
  );

  test(
    'Round 3 Hardening (Flutter): SubmitReinforcementUseCase wrong-attempt patches delta when cacheCapable is unavailable, recordFlashcardReview preserves newer per-card SRS entries, and AsyncLoading notifier blocks foreign sessionScope syncProfileSnapshot',
    () async {
      final nowTashkent = DateTime.now().toUtc().add(const Duration(hours: 5));
      final today = nowTashkent.toIso8601String().split('T').first;
      final yesterday = nowTashkent
          .subtract(const Duration(days: 1))
          .toIso8601String()
          .split('T')
          .first;

      final template = await InMemoryLearnerRepository().getProfile();
      final seededProfile = template.copyWith(
        id: 'user-b-scoped',
        name: 'Aziza',
        firstName: 'Aziza',
        lastName: 'Karimova',
        xp: 120,
        streakDays: 5,
        lastActiveDate: yesterday,
        selectedCourseId: 'course_eng_01',
        scoresByCourse: {
          'course_eng_01': {
            'skill_eng_vocab': const SkillScore(
              skillId: 'skill_eng_vocab',
              courseId: 'course_eng_01',
              score: 55,
              lastUpdated: 1000,
              masteryLevel: MasteryLevel.developing,
              isWeakestFocus: true,
              attemptCount: 2,
              confidence: ConfidenceLevel.low,
            ),
          },
        },
      );

      // Part 1: Non-LearnerProfileCacheCapable server-authoritative repository on wrong reinforcement attempt
      final statelessRepo = _StatelessServerReinforcementLearnerRepository(
        initialProfile: seededProfile,
        gradedAttempt: AnswerAttemptRecord(
          id: 'att_reinf_stateless',
          courseId: 'course_eng_01',
          skillId: 'skill_eng_vocab',
          lessonId: 'reinf_node_eng_1',
          questionId: 'q_reinf_stateless',
          selectedIndex: 0,
          selectedAnswer: 'Wrong',
          isCorrect: false,
          timestamp: 2000,
          explanation: 'Retry explanation',
          newSkillScore: 38,
          xpAwarded: 0,
          totalXp: 135,
          effectiveAttemptCount: 3,
          streakDays: 6,
          lastActiveDate: today,
          alreadyProcessed: true,
          idempotencyKey: 'idem-reinf-stateless',
        ),
      );
      final useCase = SubmitReinforcementUseCase(
        statelessRepo,
        InMemoryLessonRepository(),
      );
      final reinfRes = await useCase.execute(
        courseId: 'course_eng_01',
        skillId: 'skill_eng_vocab',
        reinforcementNodeId: 'reinf_node_eng_1',
        reinforcementQuestion: const Question(
          id: 'q_reinf_stateless',
          courseId: 'course_eng_01',
          skillId: 'skill_eng_vocab',
          text: 'Choose greeting',
          options: ['Wrong', 'Hello'],
          correctIndex: 1,
          difficulty: QuestionDifficulty.easy,
          explanation: '',
        ),
        selectedIndex: 0,
        baseNodes: const [
          LearningPathNode(
            id: 'node_eng_1',
            courseId: 'course_eng_01',
            skillId: 'skill_eng_vocab',
            title: 'Greetings',
            description: 'Greetings',
            prerequisites: [],
            requiredScore: 70,
            isReinforcement: false,
            estimatedMinutes: 5,
            order: 1,
            status: NodeStatus.available,
            targetLessonId: 'lesson_eng_starter',
          ),
        ],
      );
      expect(statelessRepo.getProfileCalls, equals(1));
      expect(reinfRes.newScore, equals(38));
      expect(reinfRes.updatedProfile?.xp, equals(135));
      expect(reinfRes.updatedProfile?.streakDays, equals(6));
      expect(reinfRes.updatedProfile?.lastActiveDate, equals(today));
      expect(
        reinfRes.updatedProfile
            ?.scoresByCourse['course_eng_01']?['skill_eng_vocab']
            ?.score,
        equals(38),
      );

      // Part 2: AsyncLoading notifier (state.valueOrNull == null) blocks foreign-user syncProfileSnapshot via sessionScope
      final loadingGateRepo = _ControlledSrsLearnerRepository(
        initialProfile: seededProfile,
      )..profileGate = Completer<LearnerProfile>();
      final container = ProviderContainer(
        overrides: [
          authSessionUserIdProvider.overrideWithValue('user-b-scoped'),
          learnerRepositoryProvider.overrideWithValue(loadingGateRepo),
          courseRepositoryProvider.overrideWithValue(
            InMemoryCourseRepository(),
          ),
          lessonRepositoryProvider.overrideWithValue(
            InMemoryLessonRepository(),
          ),
        ],
      );
      addTearDown(container.dispose);

      expect(
        container.read(learnerStateNotifierProvider).valueOrNull,
        isNull,
      );
      container
          .read(learnerStateNotifierProvider.notifier)
          .syncProfileSnapshot(
            seededProfile.copyWith(id: 'user-a-stale', name: 'Stale User A'),
          );
      expect(
        container.read(learnerStateNotifierProvider).valueOrNull,
        isNull,
      );

      // Complete initial load for user-b-scoped with a newer card_B SRS entry
      const newerCardB = FlashcardSrsRecord(
        cardId: 'card_B',
        status: 'remembered',
        bucket: 'review',
        reviewCount: 3,
        intervalDays: 3,
        intervalBucket: 2,
        lastReviewedAt: '2026-12-07T12:00:00.000Z',
        nextReviewBucket: '3_days',
        nextReviewAt: '2026-12-10T12:00:00.000Z',
      );
      const staleCardB = FlashcardSrsRecord(
        cardId: 'card_B',
        status: 'need_practice',
        bucket: 'need_practice',
        reviewCount: 1,
        intervalDays: 0,
        intervalBucket: 0,
        lastReviewedAt: '2026-12-07T10:00:00.000Z',
        nextReviewBucket: 'session_next',
        nextReviewAt: '2026-12-07T10:00:00.000Z',
      );
      const newCardA = FlashcardSrsRecord(
        cardId: 'card_A',
        status: 'remembered',
        bucket: 'learning',
        reviewCount: 1,
        intervalDays: 1,
        intervalBucket: 1,
        lastReviewedAt: '2026-12-07T12:01:00.000Z',
        nextReviewBucket: 'daily',
        nextReviewAt: '2026-12-08T12:01:00.000Z',
      );

      loadingGateRepo.profileGate!.complete(
        seededProfile.copyWith(
          flashcardSrsByCourse: {
            'course_eng_01': {'card_B': newerCardB},
          },
        ),
      );
      await pumpEventQueue();
      expect(
        container.read(learnerStateNotifierProvider).valueOrNull?.id,
        equals('user-b-scoped'),
      );

      // Part 3: recordFlashcardReview returning stale card_B alongside new card_A must NOT regress card_B
      loadingGateRepo.srsGate = Completer<LearnerProfile>()
        ..complete(
          seededProfile.copyWith(
            flashcardSrsByCourse: {
              'course_eng_01': {
                'card_A': newCardA,
                'card_B': staleCardB,
              },
            },
          ),
        );
      await container
          .read(learnerStateNotifierProvider.notifier)
          .recordFlashcardReview(
            courseId: 'course_eng_01',
            cardId: 'card_A',
            remembered: true,
          );

      final mergedDeck = container
          .read(learnerStateNotifierProvider)
          .valueOrNull
          ?.flashcardSrsByCourse['course_eng_01'];
      expect(mergedDeck?['card_A']?.status, equals('remembered'));
      expect(mergedDeck?['card_B']?.status, equals('remembered'));
      expect(mergedDeck?['card_B']?.reviewCount, equals(3));
      expect(
        mergedDeck?['card_B']?.lastReviewedAt,
        equals('2026-12-07T12:00:00.000Z'),
      );

      // Part 4: Real Demo Mode (demoSessionActive = true -> authSessionUserIdProvider == 'demo' while profile.id == 'learner_mobile_01') must NOT drop recordFlashcardReview or syncProfileSnapshot updates
      demoSessionActive.value = true;
      addTearDown(() => demoSessionActive.value = false);
      final demoContainer = ProviderContainer();
      addTearDown(demoContainer.dispose);
      expect(demoContainer.read(authSessionUserIdProvider), equals('demo'));
      await demoContainer
          .read(learnerStateNotifierProvider.notifier)
          .loadProfile();
      expect(
        demoContainer.read(learnerStateNotifierProvider).valueOrNull?.id,
        equals('learner_mobile_01'),
      );
      await demoContainer
          .read(learnerStateNotifierProvider.notifier)
          .recordFlashcardReview(
            courseId: 'course_eng_01',
            cardId: 'card_demo_scope_check',
            remembered: true,
          );
      expect(
        demoContainer
            .read(learnerStateNotifierProvider)
            .valueOrNull
            ?.flashcardSrsByCourse['course_eng_01']?['card_demo_scope_check']
            ?.status,
        equals('remembered'),
      );
    },
  );
}

class _MultiCustomLessonRepository extends InMemoryLessonRepository {
  final List<Lesson> customLessons;
  int baseRoadmapNodesCalls = 0;

  _MultiCustomLessonRepository(this.customLessons);

  @override
  Future<Lesson?> getLessonById(String lessonId) async {
    for (final l in customLessons) {
      if (l.id == lessonId) return l;
    }
    return super.getLessonById(lessonId);
  }

  @override
  Future<List<LearningPathNode>> getBaseRoadmapNodes(String courseId) async {
    baseRoadmapNodesCalls++;
    if (courseId == 'course_eng_01') {
      return const [
        LearningPathNode(
          id: 'node_eng_1',
          courseId: 'course_eng_01',
          skillId: 'skill_eng_vocab',
          title: 'Greetings',
          description: 'Greetings',
          prerequisites: [],
          requiredScore: 70,
          isReinforcement: false,
          estimatedMinutes: 5,
          order: 1,
          status: NodeStatus.available,
          targetLessonId: 'lesson_eng_exit_sync',
        ),
      ];
    }
    return super.getBaseRoadmapNodes(courseId);
  }
}

class _ControlledSrsLearnerRepository extends InMemoryLearnerRepository {
  final LearnerProfile initialProfile;
  Completer<LearnerProfile>? profileGate;
  Completer<LearnerProfile>? srsGate;

  _ControlledSrsLearnerRepository({required this.initialProfile});

  @override
  bool get supportsServerPlacementPersistence => true;

  @override
  Future<LearnerProfile> getProfile() async {
    final gate = profileGate;
    if (gate != null) {
      return gate.future;
    }
    return initialProfile;
  }

  @override
  Future<LearnerProfile> recordFlashcardReview({
    required String courseId,
    required String cardId,
    required bool remembered,
  }) async {
    final gate = srsGate;
    if (gate != null) {
      return gate.future;
    }
    return initialProfile;
  }
}

class _StatelessServerReinforcementLearnerRepository
    extends InMemoryLearnerRepository {
  final LearnerProfile initialProfile;
  final AnswerAttemptRecord gradedAttempt;
  int getProfileCalls = 0;

  _StatelessServerReinforcementLearnerRepository({
    required this.initialProfile,
    required this.gradedAttempt,
  });

  @override
  bool get supportsServerReinforcementPersistence => true;

  @override
  Future<LearnerProfile> getProfile() async {
    getProfileCalls += 1;
    return initialProfile;
  }

  @override
  Future<AnswerAttemptRecord> submitAnswerAttemptIdempotent({
    required String courseId,
    required String skillId,
    required String lessonId,
    required String questionId,
    required int selectedIndex,
    String? selectedAnswer,
    String? idempotencyKey,
  }) async {
    return gradedAttempt;
  }
}
