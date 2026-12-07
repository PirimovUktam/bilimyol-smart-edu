// W6-B1 FIX-P1-43: mock-HTTP unit tests for the online Supabase*Repository
// classes (previously 0 data-layer tests). A real SupabaseClient is wired to a
// package:http MockClient so PostgREST query building, auth gating, error
// propagation and row mapping are exercised without a running backend.
import 'dart:convert';

import 'package:bilimyol_mobile/core/auth/demo_session.dart';
import 'package:bilimyol_mobile/core/config/supabase_config.dart';
import 'package:bilimyol_mobile/core/storage/local_storage_service.dart';
import 'package:bilimyol_mobile/data/repositories/supabase_course_repository.dart';
import 'package:bilimyol_mobile/data/repositories/supabase_learner_repository.dart';
import 'package:bilimyol_mobile/data/repositories/supabase_lesson_repository.dart';
import 'package:bilimyol_mobile/domain/entities/course.dart';
import 'package:bilimyol_mobile/domain/entities/learner_profile.dart';
import 'package:bilimyol_mobile/domain/entities/lesson.dart';
import 'package:bilimyol_mobile/domain/entities/question.dart';
import 'package:bilimyol_mobile/domain/repositories/i_learner_repository.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

String _b64(Map<String, Object?> json) =>
    base64Url.encode(utf8.encode(jsonEncode(json))).replaceAll('=', '');

Session _session(String userId) {
  final exp = DateTime.now().millisecondsSinceEpoch ~/ 1000 + 3600;
  final token =
      '${_b64({'alg': 'HS256', 'typ': 'JWT'})}.'
      '${_b64({'sub': userId, 'exp': exp, 'role': 'authenticated', 'aud': 'authenticated'})}.sig';
  return Session(
    accessToken: token,
    refreshToken: 'refresh-$userId',
    expiresIn: 3600,
    tokenType: 'bearer',
    user: User(
      id: userId,
      appMetadata: const {},
      userMetadata: const {},
      aud: 'authenticated',
      createdAt: '2026-01-01T00:00:00Z',
      email: '$userId@example.test',
    ),
  );
}

typedef _Handler = http.Response Function(http.Request request);

class _Backend {
  _Backend(this.handler);

  final _Handler handler;
  final List<http.Request> requests = [];

  late final SupabaseClient client = SupabaseClient(
    'https://w6b1-repo.supabase.co',
    'w6b1-anon-key',
    authOptions: const AuthClientOptions(autoRefreshToken: false),
    httpClient: MockClient((request) async {
      requests.add(request);
      return handler(request);
    }),
  );

  Iterable<http.Request> rest(String table) =>
      requests.where((r) => r.url.path == '/rest/v1/$table');
}

http.Response _json(http.Request request, Object body, [int status = 200]) =>
    http.Response(
      jsonEncode(body),
      status,
      request: request,
      headers: const {'content-type': 'application/json'},
    );

Future<_Backend> _bind(_Handler handler, {String? signedInUser}) async {
  SharedPreferences.setMockInitialValues({});
  SupabaseConfig.hasRemoteConfiguration = true;
  demoSessionActive.value = false;
  final storage = await LocalStorageService.load();
  final backend = _Backend(handler);
  addTearDown(() async {
    await SupabaseConfig.bindClientForTesting(null);
    backend.client.dispose();
  });
  await SupabaseConfig.bindClientForTesting(backend.client, storage: storage);
  if (signedInUser != null) {
    await backend.client.auth.setInitialSession(
      jsonEncode(_session(signedInUser).toJson()),
    );
  }
  return backend;
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  tearDown(() {
    SupabaseConfig.hasRemoteConfiguration = false;
    demoSessionActive.value = false;
  });

  group('SupabaseCourseRepository (mock HTTP)', () {
    test(
      'getAllCourses filters active/non-archived courses with the learner JWT and maps rows',
      () async {
        final backend = await _bind((request) {
          switch (request.url.path) {
            case '/rest/v1/courses':
              return _json(request, [
                {
                  'id': 'course_eng_01',
                  'title': 'Ingliz tili',
                  'title_ru': 'Английский',
                  'subject': 'english',
                  'description': 'English',
                  'icon_name': 'Headphones',
                  'primary_color_hex': '#EC4899',
                  'starter_lesson_id': 'lesson_eng_starter',
                  'foundation_lesson_ids': ['lesson_eng_starter', 'lesson_unpublished'],
                  'is_archived': false,
                },
                {
                  'id': 'course_math_01',
                  'title': 'Matematika',
                  'subject': 'matematika',
                  'starter_lesson_id': 'lesson_not_visible',
                  'is_archived': false,
                },
              ]);
            case '/rest/v1/learner_lessons':
              return _json(request, [
                {'id': 'lesson_eng_starter', 'course_id': 'course_eng_01'},
                {'id': 'lesson_eng_a1_m1', 'course_id': 'course_eng_01'},
              ]);
          }
          return _json(request, {'message': 'unexpected ${request.url.path}'}, 404);
        }, signedInUser: 'learner-1');

        final courses = await SupabaseCourseRepository().getAllCourses();

        expect(courses.map((c) => c.id), ['course_eng_01', 'course_math_01']);
        final english = courses.first;
        expect(english.subject, SubjectType.english);
        expect(english.titleRu, 'Английский');
        expect(english.lessons, ['lesson_eng_starter', 'lesson_eng_a1_m1']);
        expect(english.starterLessonId, 'lesson_eng_starter');
        expect(
          english.foundationLessonIds,
          ['lesson_eng_starter'],
          reason: 'foundation ids must be limited to lessons the learner can open',
        );
        final math = courses.last;
        expect(math.subject, SubjectType.mathematics);
        expect(math.lessons, isEmpty);
        expect(math.starterLessonId, isNull);

        final courseQuery = backend.rest('courses').single.url.queryParameters;
        expect(courseQuery['is_active'], 'eq.true');
        expect(courseQuery['is_archived'], 'eq.false');
        for (final request in backend.requests.where((r) => r.url.path.startsWith('/rest/'))) {
          expect(request.headers['Authorization'], startsWith('Bearer '));
          expect(request.headers['Authorization'], isNot('Bearer w6b1-anon-key'));
        }
      },
    );

    test('refuses to read content without an authenticated session', () async {
      final backend = await _bind((request) => _json(request, []));

      await expectLater(
        SupabaseCourseRepository().getAllCourses(),
        throwsA(isA<StateError>()),
      );
      expect(backend.requests.where((r) => r.url.path.startsWith('/rest/')), isEmpty);
    });

    test('surfaces a PostgREST 500 instead of silently returning seed courses', () async {
      await _bind(
        (request) => _json(request, {
          'code': 'XX000',
          'message': 'internal error',
          'details': null,
          'hint': null,
        }, 500),
        signedInUser: 'learner-1',
      );

      await expectLater(
        SupabaseCourseRepository().getAllCourses(),
        throwsA(isA<PostgrestException>()),
      );
    });

    test('getSkillsByCourseId scopes the query to the course and maps skill rows', () async {
      final backend = await _bind((request) {
        if (request.url.path == '/rest/v1/skills') {
          return _json(request, [
            {
              'id': 'skill_eng_vocab',
              'course_id': 'course_eng_01',
              'name': 'Lug‘at',
              'name_ru': 'Словарь',
              'code': 'ENG_VOCAB',
              'order_index': 2,
              'icon_name': 'BookOpen',
            },
          ]);
        }
        return _json(request, [], 404);
      }, signedInUser: 'learner-1');

      final skills = await SupabaseCourseRepository().getSkillsByCourseId('course_eng_01');

      expect(skills, hasLength(1));
      expect(skills.single.id, 'skill_eng_vocab');
      expect(skills.single.nameRu, 'Словарь');
      expect(skills.single.order, 2);
      final query = backend.rest('skills').single.url.queryParameters;
      expect(query['course_id'], 'eq.course_eng_01');
      expect(query['is_archived'], 'eq.false');
    });
  });

  group('SupabaseLessonRepository (mock HTTP)', () {
    test(
      'getLessonById checks curated then generated learner views and returns null when neither has the row',
      () async {
        final backend = await _bind((request) {
          final accept = request.headers['Accept'] ?? request.headers['accept'] ?? '';
          if (accept.contains('vnd.pgrst.object')) {
            return _json(request, {
              'code': 'PGRST116',
              'details': 'The result contains 0 rows',
              'hint': null,
              'message': 'JSON object requested, multiple (or no) rows returned',
            }, 406);
          }
          return _json(request, []);
        }, signedInUser: 'learner-1');

        final lesson = await SupabaseLessonRepository().getLessonById('lesson_missing');

        expect(lesson, isNull);
        final tables = backend.requests
            .where((r) => r.url.path.startsWith('/rest/v1/'))
            .map((r) => r.url.path.replaceFirst('/rest/v1/', ''))
            .toList();
        expect(tables, ['learner_lessons', 'learner_generated_lessons']);
        for (final request in backend.requests.where((r) => r.url.path.startsWith('/rest/'))) {
          expect(request.url.queryParameters['id'], 'eq.lesson_missing');
        }
      },
    );

    test('getLessonById maps a curated learner_lessons row without hitting generated view and masks answer keys', () async {
      final backend = await _bind((request) {
        if (request.url.path == '/rest/v1/learner_lessons') {
          return _json(request, {
            'id': 'lesson_eng_starter',
            'course_id': 'course_eng_01',
            'skill_id': 'skill_eng_vocab',
            'title': 'Birinchi inglizcha so‘zlar',
            'title_ru': 'Первые английские слова',
            'summary': 'Salomlashish',
            'estimated_minutes': 5,
            'is_locked': false,
            'steps': [
              {
                'id': 'step_1',
                'stepNumber': 1,
                'type': 'concept',
                'title': 'Asosiy tushuncha',
                'content': 'Hello = salom',
              },
              {
                'id': 'step_2',
                'stepNumber': 2,
                'type': 'interactive_question',
                'title': 'Mashq',
                'content': 'Tanishtiring',
                'interactiveQuestion': {
                  'id': 'q_lesson_eng_starter_quiz',
                  'questionType': 'text_input',
                  'text': 'Introduce yourself as Sam.',
                  'options': <String>[],
                  'difficulty': 'easy',
                },
              },
            ],
            'reinforcement_exercise': {
              'id': 'q_lesson_eng_starter_practice',
              'text': 'Reply politely',
              'options': ['Goodbye.', 'Nice to meet you.'],
              'difficulty': 'easy',
            },
          });
        }
        return _json(request, {'message': 'unexpected ${request.url.path}'}, 404);
      }, signedInUser: 'learner-1');

      final lesson = await SupabaseLessonRepository().getLessonById('lesson_eng_starter');

      expect(lesson, isNotNull);
      expect(lesson!.id, 'lesson_eng_starter');
      expect(lesson.courseId, 'course_eng_01');
      expect(lesson.titleRu, 'Первые английские слова');
      expect(lesson.steps, hasLength(2));
      expect(lesson.steps.first.type, LessonStepType.concept);
      expect(lesson.steps.last.interactiveQuestion?.id, 'q_lesson_eng_starter_quiz');
      expect(lesson.steps.last.interactiveQuestion?.mode, QuestionMode.textInput);
      expect(lesson.reinforcementExercise.correctIndex, -1);
      expect(backend.rest('learner_lessons'), hasLength(1));
      expect(backend.rest('learner_generated_lessons'), isEmpty);
    });

    test('getLessonById propagates PostgREST 500 instead of falling back to seed lessons', () async {
      await _bind(
        (request) => _json(request, {
          'code': 'XX000',
          'message': 'database failure',
          'details': null,
          'hint': null,
        }, 500),
        signedInUser: 'learner-1',
      );

      await expectLater(
        SupabaseLessonRepository().getLessonById('lesson_eng_starter'),
        throwsA(isA<PostgrestException>()),
      );
    });

    test('getLessonById requires an authenticated session', () async {
      final backend = await _bind((request) => _json(request, []));

      await expectLater(
        SupabaseLessonRepository().getLessonById('lesson_eng_starter'),
        throwsA(isA<StateError>()),
      );
      expect(backend.requests.where((r) => r.url.path.startsWith('/rest/')), isEmpty);
    });
  });

  group('SupabaseLearnerRepository (mock HTTP)', () {
    test('getProfile maps first_name, last_name, display_name fallback, and role authoritatively', () async {
      Map<String, Object?> activeProfileRow = {
        'id': 'learner-1',
        'first_name': 'Flutter',
        'last_name': 'Sinov',
        'display_name': '',
        'email': 'learner-1@example.test',
        'avatar_url': '',
        'role': 'student',
      };
      final backend = await _bind((request) {
        switch (request.url.path) {
          case '/rest/v1/profiles':
            return _json(request, activeProfileRow);
          case '/rest/v1/learner_profiles':
            return _json(request, {
              'user_id': 'learner-1',
              'selected_course_id': 'course_eng_01',
              'goal': 'mastery',
              'daily_minutes': 20,
              'initial_level': 'beginner',
              'course_levels': {'course_eng_01': 'beginner'},
            });
          case '/rest/v1/gamification_profiles':
            return _json(request, {
              'user_id': 'learner-1',
              'xp': 28,
              'streak_days': 2,
            });
          case '/rest/v1/learner_skill_scores':
          case '/rest/v1/lesson_progress':
          case '/rest/v1/reinforcement_attempts':
          case '/rest/v1/rpc/get_completed_roadmap_node_ids':
            return _json(request, <Object?>[]);
        }
        return _json(request, {'message': 'unexpected ${request.url.path}'}, 404);
      }, signedInUser: 'learner-1');

      final composed = await SupabaseLearnerRepository().getProfile();
      expect(composed.name, 'Flutter Sinov');
      expect(composed.firstName, 'Flutter');
      expect(composed.lastName, 'Sinov');
      expect(composed.role, 'student');
      expect(composed.xp, 28);
      for (final request in backend.requests.where((r) => r.url.path.startsWith('/rest/'))) {
        expect(request.headers['Authorization'], startsWith('Bearer '));
        expect(request.headers['Authorization'], isNot('Bearer w6b1-anon-key'));
      }

      activeProfileRow = {
        'id': 'learner-1',
        'first_name': 'Ali',
        'last_name': 'Valiyev',
        'display_name': 'Ustoz Ali',
        'email': 'learner-1@example.test',
        'avatar_url': '',
        'role': '  ADMIN  ',
      };
      final adminProfile = await SupabaseLearnerRepository().getProfile();
      expect(adminProfile.name, 'Ustoz Ali');
      expect(adminProfile.firstName, 'Ali');
      expect(adminProfile.lastName, 'Valiyev');
      expect(adminProfile.role, 'admin');

      activeProfileRow = {
        'id': 'learner-1',
        'first_name': 'Dilnoza',
        'last_name': '',
        'display_name': null,
        'email': 'learner-1@example.test',
        'avatar_url': '',
        'role': 'superadmin',
      };
      final coerced = await SupabaseLearnerRepository().getProfile();
      expect(coerced.name, 'Dilnoza');
      expect(coerced.firstName, 'Dilnoza');
      expect(coerced.lastName, '');
      expect(coerced.role, 'student');
    });

    test('savePlacementAttempt throws UnsupportedError in online mode (must use advance_placement)', () async {
      final backend = await _bind((request) => _json(request, {}), signedInUser: 'learner-1');

      await expectLater(
        SupabaseLearnerRepository().savePlacementAttempt(
          const PlacementAttemptData(
            courseId: 'course_eng_01',
            score: 50,
            weakestSkillId: 'skill_eng_vocab',
            submissions: [],
          ),
        ),
        throwsA(isA<UnsupportedError>()),
      );
      expect(backend.requests.where((r) => r.url.path.startsWith('/rest/')), isEmpty);
    });

    test('setLearningReminders calls set_learning_reminders RPC with authenticated JWT and returns bool', () async {
      final backend = await _bind((request) {
        if (request.url.path == '/rest/v1/rpc/set_learning_reminders') {
          final body = jsonDecode(request.body) as Map<String, dynamic>;
          expect(body['p_enabled'], isFalse);
          return _json(request, false);
        }
        return _json(request, {'message': 'unexpected ${request.url.path}'}, 404);
      }, signedInUser: 'learner-1');

      final enabled = await SupabaseLearnerRepository().setLearningReminders(false);

      expect(enabled, isFalse);
      final rpcCall = backend.requests.singleWhere(
        (r) => r.url.path == '/rest/v1/rpc/set_learning_reminders',
      );
      expect(rpcCall.headers['Authorization'], startsWith('Bearer '));
      expect(rpcCall.headers['Authorization'], isNot('Bearer w6b1-anon-key'));
    });

    test('setLearningReminders rejects unauthenticated callers without hitting network', () async {
      final backend = await _bind((request) => _json(request, false));

      await expectLater(
        SupabaseLearnerRepository().setLearningReminders(true),
        throwsA(isA<StateError>()),
      );
      expect(backend.requests.where((r) => r.url.path.startsWith('/rest/')), isEmpty);
    });

    test('saveCourseLearningPlan forwards mapped RPC params with learner JWT and propagates PostgREST errors', () async {
      Map<String, dynamic>? capturedParams;
      String? capturedAuth;
      await _bind((request) {
        if (request.url.path == '/rest/v1/rpc/save_course_learning_plan') {
          capturedParams = jsonDecode(request.body) as Map<String, dynamic>;
          capturedAuth = request.headers['Authorization'];
          return _json(request, {
            'code': '42501',
            'message': 'row-level security policy violation',
            'details': null,
            'hint': null,
          }, 403);
        }
        return _json(request, {'message': 'unexpected ${request.url.path}'}, 404);
      }, signedInUser: 'learner-1');

      await expectLater(
        SupabaseLearnerRepository().saveCourseLearningPlan(
          courseId: 'course_eng_01',
          goal: OnboardingGoal.examPrep,
          dailyMinutes: 30,
          initialLevel: InitialLevel.intermediate,
        ),
        throwsA(isA<PostgrestException>()),
      );
      expect(capturedParams, {
        'p_course_id': 'course_eng_01',
        'p_goal': 'exam_prep',
        'p_daily_minutes': 30,
        'p_level': 'intermediate',
      });
      expect(capturedAuth, startsWith('Bearer '));
      expect(capturedAuth, isNot('Bearer w6b1-anon-key'));
    });

    test('saveCourseLearningPlan rejects unauthenticated callers without hitting network', () async {
      final backend = await _bind((request) => _json(request, {}));

      await expectLater(
        SupabaseLearnerRepository().saveCourseLearningPlan(
          courseId: 'course_eng_01',
          goal: OnboardingGoal.mastery,
          dailyMinutes: 15,
          initialLevel: InitialLevel.beginner,
        ),
        throwsA(isA<StateError>()),
      );
      expect(backend.requests.where((r) => r.url.path.startsWith('/rest/')), isEmpty);
    });
  });
}
