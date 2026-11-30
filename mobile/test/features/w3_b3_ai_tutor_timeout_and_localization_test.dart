import 'dart:async';
import 'dart:io';

import 'package:bilimyol_mobile/app/providers.dart';
import 'package:bilimyol_mobile/core/config/supabase_config.dart';
import 'package:bilimyol_mobile/core/l10n/app_strings.dart';
import 'package:bilimyol_mobile/core/theme/app_theme.dart';
import 'package:bilimyol_mobile/data/services/i_ai_tutor_service.dart';
import 'package:bilimyol_mobile/data/services/supabase_ai_tutor_service.dart';
import 'package:bilimyol_mobile/features/ai_tutor/ai_tutor_screen.dart';
import 'package:bilimyol_mobile/features/ai_tutor/yolchi_ai_sheet.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

class _StubFailingAITutorService implements IAITutorService {
  final Object errorToThrow;

  _StubFailingAITutorService(this.errorToThrow);

  @override
  Future<AskTutorResponse> askTutor(AskTutorRequest request) async {
    throw errorToThrow;
  }

  @override
  Future<AIExplanationResponse> explainMistake(
    AIExplanationRequest request,
  ) async {
    throw errorToThrow;
  }

  @override
  Future<GeneratedLessonResponse> generateLesson(
    GenerateLessonRequest request,
  ) async {
    throw errorToThrow;
  }
}

void _expectNoUzbekLeak(String text) {
  final lower = text.toLowerCase();
  const uzbekMarkers = [
    'xatoni',
    'siz tanlagan',
    'mavzuni',
    'keling',
    'interaktiv dars',
    'dars kontenti',
    'internetni',
    'qayta urinib',
    'hozircha',
    'ulanib',
    'sessiya',
    'ruxsat',
    'soniya',
  ];
  for (final marker in uzbekMarkers) {
    expect(
      lower,
      isNot(contains(marker)),
      reason: 'Unexpected Uzbek substring "$marker" found in RU text: "$text"',
    );
  }
  expect(
    RegExp(r'[а-яА-ЯёЁ]').hasMatch(text),
    isTrue,
    reason: 'Expected Cyrillic Russian characters in: "$text"',
  );
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  GoogleFonts.config.allowRuntimeFetching = false;

  late bool previousRemoteConfig;
  late bool? previousProdOverride;

  setUp(() {
    SharedPreferences.setMockInitialValues({});
    previousRemoteConfig = SupabaseConfig.hasRemoteConfiguration;
    previousProdOverride = SupabaseConfig.isProductionEnvOverride;
    SupabaseConfig.hasRemoteConfiguration = true;
    SupabaseConfig.isProductionEnvOverride = false;
  });

  tearDown(() {
    SupabaseConfig.hasRemoteConfiguration = previousRemoteConfig;
    SupabaseConfig.isProductionEnvOverride = previousProdOverride;
  });

  group('FIX-P1-27: SupabaseAITutorService DI, 25s timeout & error mapping', () {
    test(
      'default constructor stays lazy without Supabase.initialize and exposes 25s default timeout',
      () {
        final service = SupabaseAITutorService();
        expect(service, isA<IAITutorService>());
        expect(
          SupabaseAITutorService.defaultRequestTimeout,
          const Duration(milliseconds: 25000),
        );
      },
    );

    test(
      'all 3 methods enforce requestTimeout and throw localized TimeoutException error without internet masking',
      () async {
        final service = SupabaseAITutorService(
          requestTimeout: const Duration(milliseconds: 25),
          invokeFunction: (functionName, {body, headers}) {
            return Completer<FunctionResponse>().future;
          },
        );

        for (final lang in ['uz', 'ru']) {
          // 1. explainMistake
          try {
            await service.explainMistake(
              AIExplanationRequest(
                courseId: 'course_math_01',
                skillId: 'skill_math_algebra',
                questionId: 'q_1',
                questionText: '2+2=?',
                selectedOption: '5',
                correctOption: '4',
                language: lang,
              ),
            );
            fail('Expected AITutorUnavailableException for explainMistake ($lang)');
          } on AITutorUnavailableException catch (e) {
            expect(e.message.toLowerCase(), isNot(contains('internet')));
            expect(e.message.toLowerCase(), isNot(contains('интернет')));
            if (lang == 'ru') _expectNoUzbekLeak(e.message);
          }

          // 2. generateLesson
          try {
            await service.generateLesson(
              GenerateLessonRequest(
                courseId: 'course_math_01',
                skillId: 'skill_math_algebra',
                language: lang,
              ),
            );
            fail('Expected AITutorUnavailableException for generateLesson ($lang)');
          } on AITutorUnavailableException catch (e) {
            expect(e.message.toLowerCase(), isNot(contains('internet')));
            expect(e.message.toLowerCase(), isNot(contains('интернет')));
            if (lang == 'ru') _expectNoUzbekLeak(e.message);
          }

          // 3. askTutor
          try {
            await service.askTutor(
              AskTutorRequest(
                message: 'Explain',
                courseId: 'course_math_01',
                language: lang,
              ),
            );
            fail('Expected AITutorUnavailableException for askTutor ($lang)');
          } on AITutorUnavailableException catch (e) {
            expect(e.message.toLowerCase(), isNot(contains('internet')));
            expect(e.message.toLowerCase(), isNot(contains('интернет')));
            if (lang == 'ru') _expectNoUzbekLeak(e.message);
          }
        }
      },
    );

    test(
      'FunctionException status codes 401, 403, 429, 503, 400, 422, 500 map to distinct localized messages across all 3 methods',
      () async {
        final testCases = <({int status, dynamic details, String mustContain})>[
          (status: 401, details: null, mustContain: '401'),
          (status: 403, details: {'error': 'Forbidden'}, mustContain: '403'),
          (
            status: 429,
            details: {'retryAfterSeconds': 42, 'error': 'Rate limited'},
            mustContain: '42',
          ),
          (status: 503, details: null, mustContain: '503'),
          (status: 400, details: null, mustContain: '400'),
          (status: 422, details: null, mustContain: '422'),
          (status: 500, details: null, mustContain: '500'),
        ];

        for (final tc in testCases) {
          final service = SupabaseAITutorService(
            invokeFunction: (functionName, {body, headers}) async {
              throw FunctionsHttpException(
                status: tc.status,
                details: tc.details,
              );
            },
          );

          for (final lang in ['uz', 'ru']) {
            Future<void> verifyThrows(Future<Object?> Function() call) async {
              try {
                await call();
                fail('Expected AITutorUnavailableException for ${tc.status} ($lang)');
              } on AITutorUnavailableException catch (e) {
                expect(e.message, contains(tc.mustContain));
                expect(e.message.toLowerCase(), isNot(contains('internet')));
                expect(e.message.toLowerCase(), isNot(contains('интернет')));
                expect(e.message, isNot(contains('Forbidden')));
                if (lang == 'ru') _expectNoUzbekLeak(e.message);
              }
            }

            await verifyThrows(
              () => service.explainMistake(
                AIExplanationRequest(
                  courseId: 'course_math_01',
                  skillId: 'skill_math_algebra',
                  questionId: 'q_1',
                  questionText: '2+2=?',
                  selectedOption: '5',
                  correctOption: '4',
                  language: lang,
                ),
              ),
            );
            await verifyThrows(
              () => service.generateLesson(
                GenerateLessonRequest(
                  courseId: 'course_math_01',
                  skillId: 'skill_math_algebra',
                  language: lang,
                ),
              ),
            );
            await verifyThrows(
              () => service.askTutor(
                AskTutorRequest(
                  message: 'Explain',
                  courseId: 'course_math_01',
                  language: lang,
                ),
              ),
            );
          }
        }
      },
    );

    test(
      '403 preserves localized server detail when language matches',
      () async {
        const ruDetail = 'Сначала отправьте ответ на этот вопрос.';
        final service = SupabaseAITutorService(
          invokeFunction: (functionName, {body, headers}) async {
            throw const FunctionsHttpException(
              status: 403,
              details: {'error': ruDetail},
            );
          },
        );

        await expectLater(
          service.explainMistake(
            const AIExplanationRequest(
              courseId: 'course_math_01',
              skillId: 'skill_math_algebra',
              questionId: 'q_1',
              questionText: '2+2=?',
              selectedOption: '5',
              correctOption: '4',
              language: 'ru',
            ),
          ),
          throwsA(
            isA<AITutorUnavailableException>().having(
              (e) => e.message,
              'message',
              ruDetail,
            ),
          ),
        );
      },
    );

    test(
      'network SocketException and FunctionsFetchException map to localized connection guidance',
      () async {
        for (final networkErr in <Object>[
          const SocketException('No route to host'),
          const FunctionsFetchException(details: 'Failed host lookup'),
        ]) {
          final service = SupabaseAITutorService(
            invokeFunction: (functionName, {body, headers}) async {
              throw networkErr;
            },
          );

          try {
            await service.askTutor(
              const AskTutorRequest(message: 'Hi', language: 'uz'),
            );
            fail('Expected AITutorUnavailableException');
          } on AITutorUnavailableException catch (e) {
            expect(e.message.toLowerCase(), contains('internet'));
          }

          try {
            await service.askTutor(
              const AskTutorRequest(message: 'Hi', language: 'ru'),
            );
            fail('Expected AITutorUnavailableException');
          } on AITutorUnavailableException catch (e) {
            expect(e.message.toLowerCase(), contains('интернет'));
            _expectNoUzbekLeak(e.message);
          }
        }
      },
    );

    test(
      'passes X-Tutor-Language header matching normalized language across all 3 methods',
      () async {
        final recordedHeaders = <Map<String, String>?>[];
        final recordedBodies = <Map<String, dynamic>?>[];

        final service = SupabaseAITutorService(
          invokeFunction: (functionName, {body, headers}) async {
            recordedHeaders.add(headers);
            recordedBodies.add(body);
            final action = body?['action'];
            if (action == 'diagnose_mistake') {
              return const FunctionResponse(
                status: 200,
                data: {'title': 'Разбор', 'explanation': 'Детали'},
              );
            }
            if (action == 'generate_lesson') {
              return const FunctionResponse(
                status: 200,
                data: {
                  'title': 'Урок',
                  'steps': <Object?>[],
                  'questions': <Object?>[],
                },
              );
            }
            return const FunctionResponse(
              status: 200,
              data: {
                'isAiGenerated': true,
                'isDeterministicFallback': false,
                'answer': 'Ответ',
              },
            );
          },
        );

        await service.explainMistake(
          const AIExplanationRequest(
            courseId: 'c1',
            skillId: 's1',
            questionId: 'q1',
            questionText: 'Q',
            selectedOption: 'A',
            correctOption: 'B',
            language: 'ru',
          ),
        );
        await service.generateLesson(
          const GenerateLessonRequest(
            courseId: 'c1',
            skillId: 's1',
            language: 'ru',
          ),
        );
        await service.askTutor(
          const AskTutorRequest(message: 'Привет', language: 'ru'),
        );

        expect(recordedHeaders, hasLength(3));
        for (var i = 0; i < 3; i++) {
          expect(recordedHeaders[i]?['X-Tutor-Language'], 'ru');
          expect(recordedBodies[i]?['language'], 'ru');
        }
      },
    );
  });

  group('FIX-P1-26: Mobile RU localization in SupabaseAITutorService', () {
    test(
      'explainMistake uses Russian fallback defaults when response omits optional text fields',
      () async {
        final service = SupabaseAITutorService(
          invokeFunction: (functionName, {body, headers}) async {
            return const FunctionResponse(status: 200, data: <String, dynamic>{});
          },
        );

        final res = await service.explainMistake(
          const AIExplanationRequest(
            courseId: 'course_math_01',
            skillId: 'skill_math_algebra',
            questionId: 'q_1',
            questionText: '2+2=?',
            selectedOption: '5',
            correctOption: '4',
            language: 'ru',
          ),
        );

        _expectNoUzbekLeak(res.title);
        _expectNoUzbekLeak(res.explanation);
        _expectNoUzbekLeak(res.remediationStep);
        _expectNoUzbekLeak(res.suggestedAction);
      },
    );

    test(
      'explainMistake and generateLesson throw Russian AITutorUnavailableException when payload is null/unusable',
      () async {
        final service = SupabaseAITutorService(
          invokeFunction: (functionName, {body, headers}) async {
            return const FunctionResponse(status: 200, data: null);
          },
        );

        try {
          await service.explainMistake(
            const AIExplanationRequest(
              courseId: 'c1',
              skillId: 's1',
              questionId: 'q1',
              questionText: 'Q',
              selectedOption: 'A',
              correctOption: 'B',
              language: 'ru',
            ),
          );
          fail('Expected AITutorUnavailableException');
        } on AITutorUnavailableException catch (e) {
          _expectNoUzbekLeak(e.message);
        }

        try {
          await service.generateLesson(
            const GenerateLessonRequest(
              courseId: 'c1',
              skillId: 's1',
              language: 'ru',
            ),
          );
          fail('Expected AITutorUnavailableException');
        } on AITutorUnavailableException catch (e) {
          _expectNoUzbekLeak(e.message);
        }
      },
    );

    test(
      'generateLesson uses Russian default title when title is empty string',
      () async {
        final service = SupabaseAITutorService(
          invokeFunction: (functionName, {body, headers}) async {
            return const FunctionResponse(
              status: 200,
              data: <String, dynamic>{
                'lessonId': 'lesson_ru_1',
                'title': '',
                'steps': <dynamic>[],
                'questions': <dynamic>[],
              },
            );
          },
        );

        final res = await service.generateLesson(
          const GenerateLessonRequest(
            courseId: 'course_math_01',
            skillId: 'skill_math_algebra',
            language: 'ru',
          ),
        );

        _expectNoUzbekLeak(res.title);
      },
    );
  });

  group('FIX-P1-27: UI & Provider error propagation', () {
    test(
      'startGeneratedLesson surfaces AITutorUnavailableException.message in lessonError',
      () async {
        const expectedError =
            'Превышен лимит запросов к Yo‘lchi AI. Повторите попытку через 30 с (429).';
        final container = ProviderContainer(
          overrides: [
            authSessionUserIdProvider.overrideWithValue('user_w3_b3_test'),
            aiTutorServiceProvider.overrideWithValue(
              _StubFailingAITutorService(
                const AITutorUnavailableException(expectedError),
              ),
            ),
          ],
        );
        addTearDown(container.dispose);

        final lesson = await container
            .read(lessonSessionNotifierProvider.notifier)
            .startGeneratedLesson(
              courseId: 'course_math_01',
              skillId: 'skill_math_algebra',
              uiLocale: 'ru',
            );

        expect(lesson, isNull);
        final sessionState = container.read(lessonSessionNotifierProvider);
        expect(sessionState.lessonError, expectedError);
      },
    );

    testWidgets(
      'YolchiAiSheet surfaces AITutorUnavailableException.message from snapshot.error',
      (tester) async {
        const specificRateLimitMsg =
            'Yo‘lchi AI so‘rovlar limiti tugadi. 25 soniyadan keyin qayta urinib ko‘ring (429).';

        await tester.pumpWidget(
          MaterialApp(
            theme: AppTheme.lightTheme,
            locale: const Locale('uz'),
            supportedLocales: AppStrings.supportedLocales,
            localizationsDelegates: AppStrings.localizationsDelegates,
            home: Scaffold(
              body: YolchiAiSheet(
                loadExplanation: () async {
                  throw const AITutorUnavailableException(specificRateLimitMsg);
                },
                onStartReinforcement: () {},
              ),
            ),
          ),
        );
        await tester.pumpAndSettle();

        expect(find.text(specificRateLimitMsg), findsOneWidget);
        expect(find.text(AppStrings.uz.yolchiExplanationLoadFailed), findsNothing);
      },
    );

    testWidgets(
      'YolchiAiSheet preserves generic fallback for non-AITutorUnavailableException errors',
      (tester) async {
        await tester.pumpWidget(
          MaterialApp(
            theme: AppTheme.lightTheme,
            locale: const Locale('uz'),
            supportedLocales: AppStrings.supportedLocales,
            localizationsDelegates: AppStrings.localizationsDelegates,
            home: Scaffold(
              body: YolchiAiSheet(
                loadExplanation: () async {
                  throw StateError('unexpected failure');
                },
                onStartReinforcement: () {},
              ),
            ),
          ),
        );
        await tester.pumpAndSettle();

        expect(
          find.text(AppStrings.uz.yolchiExplanationLoadFailed),
          findsOneWidget,
        );
      },
    );

    testWidgets(
      'AITutorScreen surfaces specific localized lessonError SnackBar when AI Practice Lesson hits 429 rate limit under ru and uz locales',
      (tester) async {
        SupabaseConfig.hasRemoteConfiguration = false;
        for (final locale in const [Locale('ru'), Locale('uz')]) {
          SharedPreferences.setMockInitialValues({});
          final service = SupabaseAITutorService(
            invokeFunction: (functionName, {body, headers}) async {
              throw const FunctionsHttpException(
                status: 429,
                details: {'retryAfterSeconds': 42, 'error': 'Rate limited'},
              );
            },
          );
          final container = ProviderContainer(
            overrides: [
              authSessionUserIdProvider.overrideWithValue('user_w3_b3_test'),
              aiTutorServiceProvider.overrideWithValue(service),
            ],
          );
          addTearDown(container.dispose);

          await container.read(learnerStateNotifierProvider.notifier).loadProfile();
          await container.read(courseStateNotifierProvider.notifier).init();
          await container
              .read(courseStateNotifierProvider.notifier)
              .selectCourse('course_eng_01');

          await tester.pumpWidget(
            UncontrolledProviderScope(
              container: container,
              child: MaterialApp(
                theme: AppTheme.lightTheme,
                locale: locale,
                supportedLocales: AppStrings.supportedLocales,
                localizationsDelegates: AppStrings.localizationsDelegates,
                home: const AITutorScreen(),
              ),
            ),
          );
          await tester.pumpAndSettle();

          final practiceBtn = find.byIcon(Icons.auto_stories_rounded);
          expect(
            practiceBtn,
            findsOneWidget,
            reason: 'Expected AI Practice Lesson button for ${locale.languageCode}',
          );
          await tester.tap(practiceBtn);
          await tester.pumpAndSettle();

          final lessonError =
              container.read(lessonSessionNotifierProvider).lessonError;
          expect(lessonError, isNotNull);
          expect(lessonError, contains('42'));

          expect(
            find.descendant(
              of: find.byType(SnackBar),
              matching: find.textContaining('42'),
            ),
            findsOneWidget,
            reason:
                'Expected SnackBar to display specific 42s lessonError for ${locale.languageCode}',
          );
          expect(
            find.text(
              locale.languageCode == 'ru'
                  ? 'Не удалось создать практический урок.'
                  : 'AI amaliy darsni yaratib bo‘lmadi.',
            ),
            findsNothing,
          );
          if (locale.languageCode == 'ru') {
            _expectNoUzbekLeak(lessonError!);
          }
        }
      },
    );

    testWidgets(
      'AITutorScreen falls back to generic localized SnackBar when lessonError is empty under ru and uz locales',
      (tester) async {
        SupabaseConfig.hasRemoteConfiguration = false;
        for (final locale in const [Locale('ru'), Locale('uz')]) {
          SharedPreferences.setMockInitialValues({});
          final container = ProviderContainer(
            overrides: [
              authSessionUserIdProvider.overrideWithValue('user_w3_b3_test'),
              aiTutorServiceProvider.overrideWithValue(
                _StubFailingAITutorService(
                  const AITutorUnavailableException('   '),
                ),
              ),
            ],
          );
          addTearDown(container.dispose);

          await container.read(learnerStateNotifierProvider.notifier).loadProfile();
          await container.read(courseStateNotifierProvider.notifier).init();
          await container
              .read(courseStateNotifierProvider.notifier)
              .selectCourse('course_eng_01');

          await tester.pumpWidget(
            UncontrolledProviderScope(
              container: container,
              child: MaterialApp(
                theme: AppTheme.lightTheme,
                locale: locale,
                supportedLocales: AppStrings.supportedLocales,
                localizationsDelegates: AppStrings.localizationsDelegates,
                home: const AITutorScreen(),
              ),
            ),
          );
          await tester.pumpAndSettle();

          await tester.tap(find.byIcon(Icons.auto_stories_rounded));
          await tester.pumpAndSettle();

          final expectedFallback = locale.languageCode == 'ru'
              ? 'Не удалось создать практический урок.'
              : 'AI amaliy darsni yaratib bo‘lmadi.';
          expect(
            find.descendant(
              of: find.byType(SnackBar),
              matching: find.text(expectedFallback),
            ),
            findsOneWidget,
          );
        }
      },
    );
  });
}
