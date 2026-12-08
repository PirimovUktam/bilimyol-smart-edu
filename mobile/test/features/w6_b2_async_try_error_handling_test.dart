// W6-B2 Round 3 regression tests for `unawaited_return_in_try_block`.
//
// Flutter 3.47.9 (Dart 3.13.7) flags `return future;` inside a `try` block
// because an async error from that future bypasses the surrounding `catch`.
// These tests pin the async error-handling contract after switching the three
// call sites to `return await ...`:
//   * SupabaseLearnerRepository.recordAnswerAttempt — server RPC failures and
//     async validation errors propagate to the caller (never a local success).
//   * SupabaseAITutorService.explainMistake / generateLesson — deterministic
//     fallback errors now flow through the `catch` block, HTTP server errors
//     stay mapped to localized AITutorUnavailableException, and production /
//     remote mode never silently uses the deterministic fallback.
import 'dart:convert';

import 'package:bilimyol_mobile/core/auth/demo_session.dart';
import 'package:bilimyol_mobile/core/config/supabase_config.dart';
import 'package:bilimyol_mobile/core/storage/local_storage_service.dart';
import 'package:bilimyol_mobile/data/repositories/supabase_learner_repository.dart';
import 'package:bilimyol_mobile/data/services/demo_ai_tutor_service.dart';
import 'package:bilimyol_mobile/data/services/i_ai_tutor_service.dart';
import 'package:bilimyol_mobile/data/services/supabase_ai_tutor_service.dart';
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

typedef _Handler = Future<http.Response> Function(http.Request request);

class _Backend {
  _Backend(this.handler);

  final _Handler handler;
  final List<http.Request> requests = [];

  late final SupabaseClient client = SupabaseClient(
    'https://w6b2-r3.supabase.co',
    'w6b2-r3-anon-key',
    authOptions: const AuthClientOptions(autoRefreshToken: false),
    httpClient: MockClient((request) async {
      requests.add(request);
      return handler(request);
    }),
  );

  Iterable<http.Request> path(String p) =>
      requests.where((r) => r.url.path == p);
}

http.Response _json(http.Request request, Object body, [int status = 200]) =>
    http.Response(
      jsonEncode(body),
      status,
      request: request,
      headers: const {'content-type': 'application/json'},
    );

Future<_Backend> _bind(
  _Handler handler, {
  String? signedInUser,
  bool demo = false,
}) async {
  SharedPreferences.setMockInitialValues({});
  SupabaseConfig.isProductionEnvOverride = false;
  SupabaseConfig.hasRemoteConfiguration = true;
  demoSessionActive.value = demo;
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

/// Deterministic fallback that records how often it is called and can be
/// forced to fail, so the async error path through `catch` is observable.
class _CountingFallback extends DemoAITutorService {
  _CountingFallback({this.failWith});

  final Object? failWith;
  int explainCalls = 0;
  int lessonCalls = 0;

  @override
  Future<AIExplanationResponse> explainMistake(
    AIExplanationRequest request,
  ) async {
    explainCalls++;
    final error = failWith;
    if (error != null) throw error;
    return super.explainMistake(request);
  }

  @override
  Future<GeneratedLessonResponse> generateLesson(
    GenerateLessonRequest request,
  ) async {
    lessonCalls++;
    final error = failWith;
    if (error != null) throw error;
    return super.generateLesson(request);
  }
}

const _tutorPath = '/functions/v1/yolchi-tutor';

AIExplanationRequest _explainRequest(String lang) => AIExplanationRequest(
  courseId: 'course_math_01',
  skillId: 'skill_math_algebra',
  questionId: 'q_1',
  questionText: '2+2=?',
  selectedOption: '5',
  correctOption: '4',
  language: lang,
);

GenerateLessonRequest _lessonRequest(String lang) => GenerateLessonRequest(
  courseId: 'course_math_01',
  skillId: 'skill_math_algebra',
  language: lang,
);

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  late bool previousRemoteConfig;
  late bool? previousProdOverride;

  setUp(() {
    previousRemoteConfig = SupabaseConfig.hasRemoteConfiguration;
    previousProdOverride = SupabaseConfig.isProductionEnvOverride;
  });

  tearDown(() {
    SupabaseConfig.hasRemoteConfiguration = previousRemoteConfig;
    SupabaseConfig.isProductionEnvOverride = previousProdOverride;
    demoSessionActive.value = false;
  });

  group('W6-B2 R3: recordAnswerAttempt awaits the server RPC inside try', () {
    test(
      'server RPC 500 propagates as PostgrestException and is never turned into a local success',
      () async {
        final backend = await _bind((request) async {
          if (request.url.path == '/rest/v1/rpc/submit_answer_attempt') {
            return _json(request, {
              'code': 'XX000',
              'message': 'submit_answer_attempt exploded',
            }, 500);
          }
          return _json(request, {'message': 'unexpected'}, 404);
        }, signedInUser: 'learner-r3');

        await expectLater(
          SupabaseLearnerRepository().recordAnswerAttempt(
            courseId: 'course_math_01',
            skillId: 'skill_math_algebra',
            lessonId: 'lesson_math_01',
            questionId: 'q_1',
            selectedIndex: 1,
            selectedAnswer: '4',
            isCorrect: true,
          ),
          throwsA(
            isA<PostgrestException>().having(
              (e) => e.message,
              'message',
              'submit_answer_attempt exploded',
            ),
          ),
        );
        final rpcCalls = backend.path('/rest/v1/rpc/submit_answer_attempt');
        expect(rpcCalls, hasLength(1));
        final params = jsonDecode(rpcCalls.single.body) as Map<String, dynamic>;
        expect(params['p_user_id'], 'learner-r3');
        expect(params['p_question_id'], 'q_1');
      },
    );

    test(
      'async validation error from the awaited RPC helper is rethrown and no RPC is sent',
      () async {
        final backend = await _bind(
          (request) async => _json(request, {'message': 'unexpected'}, 404),
          signedInUser: 'learner-r3',
        );

        await expectLater(
          SupabaseLearnerRepository().recordAnswerAttempt(
            courseId: 'course_math_01',
            skillId: 'skill_math_algebra',
            lessonId: 'lesson_math_01',
            questionId: 'q_1',
            selectedIndex: 0,
            selectedAnswer: 'x' * 4001,
            isCorrect: false,
          ),
          throwsA(isA<ArgumentError>()),
        );
        expect(backend.path('/rest/v1/rpc/submit_answer_attempt'), isEmpty);
      },
    );

    test('signed-out learner gets an auth error and no RPC is sent', () async {
      final backend = await _bind(
        (request) async => _json(request, {'message': 'unexpected'}, 404),
      );

      await expectLater(
        SupabaseLearnerRepository().recordAnswerAttempt(
          courseId: 'course_math_01',
          skillId: 'skill_math_algebra',
          lessonId: 'lesson_math_01',
          questionId: 'q_1',
          selectedIndex: 0,
          selectedAnswer: '4',
          isCorrect: true,
        ),
        throwsA(
          isA<Exception>().having(
            (e) => e.toString(),
            'message',
            contains('Autentifikatsiyadan o‘tilmagan.'),
          ),
        ),
      );
      expect(backend.path('/rest/v1/rpc/submit_answer_attempt'), isEmpty);
    });
  });

  group('W6-B2 R3: AI tutor awaits the deterministic fallback inside try', () {
    test(
      'demo no-payload explainMistake returns the deterministic fallback exactly once',
      () async {
        final backend = await _bind(
          (request) async => _json(request, <Object>[]),
          demo: true,
        );
        final fallback = _CountingFallback();
        final service = SupabaseAITutorService(fallbackService: fallback);

        final res = await service.explainMistake(_explainRequest('uz'));

        expect(res.explanation, isNotEmpty);
        expect(fallback.explainCalls, 1);
        expect(backend.path(_tutorPath), hasLength(1));
      },
    );

    test(
      'demo no-payload generateLesson returns the deterministic fallback exactly once',
      () async {
        final backend = await _bind(
          (request) async => _json(request, <String, Object?>{}),
          demo: true,
        );
        final fallback = _CountingFallback();
        final service = SupabaseAITutorService(fallbackService: fallback);

        final res = await service.generateLesson(_lessonRequest('ru'));

        expect(res.title, isNotEmpty);
        expect(fallback.lessonCalls, 1);
        expect(backend.path(_tutorPath), hasLength(1));
      },
    );

    test(
      'deterministic fallback error in explainMistake is routed through catch and surfaces to the caller',
      () async {
        await _bind(
          (request) async => _json(request, <Object>[]),
          demo: true,
        );
        final fallback = _CountingFallback(
          failWith: StateError('fallback explain failed'),
        );
        final service = SupabaseAITutorService(fallbackService: fallback);

        await expectLater(
          service.explainMistake(_explainRequest('uz')),
          throwsA(
            isA<StateError>().having(
              (e) => e.message,
              'message',
              'fallback explain failed',
            ),
          ),
        );
        // 1st call: no-payload branch inside try (now awaited, so its error
        // reaches catch). 2nd call: demo recovery inside catch. Before the
        // fix the error escaped the try and the fallback ran only once.
        expect(fallback.explainCalls, 2);
      },
    );

    test(
      'deterministic fallback error in generateLesson is routed through catch and surfaces to the caller',
      () async {
        await _bind(
          (request) async => _json(request, <String, Object?>{}),
          demo: true,
        );
        final fallback = _CountingFallback(
          failWith: StateError('fallback lesson failed'),
        );
        final service = SupabaseAITutorService(fallbackService: fallback);

        await expectLater(
          service.generateLesson(_lessonRequest('uz')),
          throwsA(
            isA<StateError>().having(
              (e) => e.message,
              'message',
              'fallback lesson failed',
            ),
          ),
        );
        expect(fallback.lessonCalls, 2);
      },
    );

    test(
      'demo transport failure (no HTTP status) recovers with the deterministic fallback once',
      () async {
        await _bind(
          (request) async => throw http.ClientException('offline', request.url),
          demo: true,
        );
        final fallback = _CountingFallback();
        final service = SupabaseAITutorService(fallbackService: fallback);

        final explain = await service.explainMistake(_explainRequest('uz'));
        final lesson = await service.generateLesson(_lessonRequest('uz'));

        expect(explain.explanation, isNotEmpty);
        expect(lesson.title, isNotEmpty);
        expect(fallback.explainCalls, 1);
        expect(fallback.lessonCalls, 1);
      },
    );

    test(
      'demo HTTP server error keeps localized error mapping and never uses the fallback',
      () async {
        await _bind(
          (request) async => _json(request, {'error': 'boom'}, 500),
          demo: true,
        );
        final fallback = _CountingFallback();
        final service = SupabaseAITutorService(fallbackService: fallback);

        await expectLater(
          service.explainMistake(_explainRequest('uz')),
          throwsA(
            isA<AITutorUnavailableException>().having(
              (e) => e.message,
              'message',
              contains('500'),
            ),
          ),
        );
        await expectLater(
          service.generateLesson(_lessonRequest('ru')),
          throwsA(
            isA<AITutorUnavailableException>().having(
              (e) => e.message,
              'message',
              allOf(contains('500'), contains('Ошибка сервера')),
            ),
          ),
        );
        expect(fallback.explainCalls, 0);
        expect(fallback.lessonCalls, 0);
      },
    );

    test(
      'remote (non-demo) no-payload and 503 responses throw localized errors without the fallback',
      () async {
        var status = 200;
        await _bind((request) async {
          if (status == 200) return _json(request, <Object>[]);
          return _json(request, {'error': 'unavailable'}, status);
        });
        final fallback = _CountingFallback();
        final service = SupabaseAITutorService(fallbackService: fallback);

        await expectLater(
          service.explainMistake(_explainRequest('uz')),
          throwsA(
            isA<AITutorUnavailableException>().having(
              (e) => e.message,
              'message',
              contains('javob bera olmadi'),
            ),
          ),
        );
        await expectLater(
          service.generateLesson(_lessonRequest('uz')),
          throwsA(
            isA<AITutorUnavailableException>().having(
              (e) => e.message,
              'message',
              contains('Dars kontenti hozircha yuklanmadi'),
            ),
          ),
        );

        status = 503;
        await expectLater(
          service.explainMistake(_explainRequest('uz')),
          throwsA(
            isA<AITutorUnavailableException>().having(
              (e) => e.message,
              'message',
              contains('503'),
            ),
          ),
        );
        expect(fallback.explainCalls, 0);
        expect(fallback.lessonCalls, 0);
      },
    );
  });
}
