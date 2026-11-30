import 'dart:async';

import 'package:bilimyol_mobile/app/providers.dart';
import 'package:bilimyol_mobile/core/audio/lesson_audio_controller.dart';
import 'package:bilimyol_mobile/core/auth/demo_session.dart';
import 'package:bilimyol_mobile/core/l10n/app_strings.dart';
import 'package:bilimyol_mobile/core/theme/app_theme.dart';
import 'package:bilimyol_mobile/data/repositories/in_memory_learner_repository.dart';
import 'package:bilimyol_mobile/data/repositories/in_memory_lesson_repository.dart';
import 'package:bilimyol_mobile/domain/entities/lesson.dart';
import 'package:bilimyol_mobile/domain/entities/question.dart';
import 'package:bilimyol_mobile/domain/repositories/i_learner_repository.dart';
import 'package:bilimyol_mobile/features/lesson/interactive_lesson_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:shared_preferences/shared_preferences.dart';

class _FakeLessonAudioController implements LessonAudioController {
  final StreamController<LessonAudioState> _stream =
      StreamController<LessonAudioState>.broadcast();
  LessonAudioState _state = const LessonAudioState();

  @override
  LessonAudioState get state => _state;

  @override
  Stream<LessonAudioState> get stateStream => _stream.stream;

  @override
  Future<void> dispose() async {
    await _stream.close();
  }

  @override
  Future<void> loadAsset(String assetPath, {Duration? fallbackDuration}) async {
    _state = LessonAudioState(
      status: LessonAudioStatus.ready,
      assetPath: assetPath,
      duration: fallbackDuration ?? const Duration(seconds: 5),
    );
    _stream.add(_state);
  }

  @override
  Future<void> pause() async {
    _state = _state.copyWith(status: LessonAudioStatus.paused);
    _stream.add(_state);
  }

  @override
  Future<void> play() async {
    _state = _state.copyWith(status: LessonAudioStatus.playing);
    _stream.add(_state);
  }

  @override
  Future<void> replay() async {
    _state = _state.copyWith(
      status: LessonAudioStatus.playing,
      position: Duration.zero,
    );
    _stream.add(_state);
  }

  @override
  Future<void> seek(Duration position) async {
    _state = _state.copyWith(position: position);
    _stream.add(_state);
  }

  @override
  Future<void> setSpeed(double speed) async {
    _state = _state.copyWith(speed: speed);
    _stream.add(_state);
  }

  @override
  Future<void> stop() async {
    _state = const LessonAudioState();
    _stream.add(_state);
  }
}

class _HeartbeatCall {
  final String sessionId;
  final String courseId;
  final String? lessonId;
  final String platform;

  const _HeartbeatCall({
    required this.sessionId,
    required this.courseId,
    required this.lessonId,
    required this.platform,
  });
}

class _SpyLearnerRepo extends InMemoryLearnerRepository {
  final List<_HeartbeatCall> heartbeatCalls = [];
  int getDailyActivityCalls = 0;

  @override
  Future<void> recordSessionHeartbeat({
    required String sessionId,
    required String courseId,
    String? lessonId,
    required String platform,
  }) {
    heartbeatCalls.add(
      _HeartbeatCall(
        sessionId: sessionId,
        courseId: courseId,
        lessonId: lessonId,
        platform: platform,
      ),
    );
    return super.recordSessionHeartbeat(
      sessionId: sessionId,
      courseId: courseId,
      lessonId: lessonId,
      platform: platform,
    );
  }

  @override
  Future<List<DailyActivitySummary>> getDailyActivity([int days = 7]) {
    getDailyActivityCalls++;
    return super.getDailyActivity(days);
  }
}

class _SpyLessonRepo extends InMemoryLessonRepository {
  final Map<String, Lesson> customLessons;

  _SpyLessonRepo(this.customLessons);

  @override
  Future<Lesson?> getLessonById(String lessonId) async {
    return customLessons[lessonId] ?? await super.getLessonById(lessonId);
  }
}

Lesson _buildMultiStepQuizLesson({bool isFormativePractice = false}) {
  return Lesson(
    id: isFormativePractice
        ? 'lesson_ai_formative_stage2'
        : 'lesson_stage2_multistep',
    courseId: 'course_math_01',
    skillId: 'skill_math_algebra',
    title: 'Bosqichli test darsi',
    titleRu: 'Пошаговый тестовый урок',
    estimatedMinutes: 5,
    summary: 'Ikki bosqichli interaktiv dars.',
    summaryRu: 'Двухшаговый интерактивный урок.',
    isFormativeOnly: isFormativePractice,
    steps: const [
      LessonStep(
        id: 'step_1_quiz',
        stepNumber: 1,
        type: LessonStepType.interactiveQuestion,
        title: '1-savol',
        titleRu: 'Вопрос 1',
        content: 'Birinchi tenglamani yeching.',
        contentRu: 'Решите первое уравнение.',
        interactiveQuestion: Question(
          id: 'q_stage2_step1',
          courseId: 'course_math_01',
          skillId: 'skill_math_algebra',
          text: '2 + 3 nechiga teng?',
          textRu: 'Сколько будет 2 + 3?',
          options: ['4', '5', '6', '7'],
          correctIndex: 1,
          difficulty: QuestionDifficulty.easy,
          explanation: 'To‘g‘ri! 2 ga 3 ni qo‘shsak 5 hosil bo‘ladi.',
          explanationRu: 'Верно! Если прибавить 3 к 2, получится 5.',
        ),
      ),
      LessonStep(
        id: 'step_2_quiz',
        stepNumber: 2,
        type: LessonStepType.interactiveQuestion,
        title: '2-savol',
        titleRu: 'Вопрос 2',
        content: 'Yakuniy tenglamani yeching.',
        contentRu: 'Решите итоговое уравнение.',
        interactiveQuestion: Question(
          id: 'q_stage2_step2',
          courseId: 'course_math_01',
          skillId: 'skill_math_algebra',
          text: '10 − 4 nechiga teng?',
          textRu: 'Сколько будет 10 − 4?',
          options: ['5', '6', '7', '8'],
          correctIndex: 1,
          difficulty: QuestionDifficulty.easy,
          explanation: 'Ajoyib! 10 dan 4 ni ayirsak 6 qoladi.',
          explanationRu: 'Отлично! 10 минус 4 равно 6.',
        ),
      ),
    ],
    reinforcementExercise: const Question(
      id: 'q_stage2_reinf',
      courseId: 'course_math_01',
      skillId: 'skill_math_algebra',
      text: '3 + 4 nechiga teng?',
      textRu: 'Сколько будет 3 + 4?',
      options: ['6', '7', '8', '9'],
      correctIndex: 1,
      difficulty: QuestionDifficulty.easy,
      explanation: '3 + 4 = 7.',
      explanationRu: '3 + 4 = 7.',
    ),
  );
}

GoRouter _buildStage2Router() {
  return GoRouter(
    initialLocation: '/lesson',
    routes: [
      GoRoute(
        path: '/lesson',
        builder: (_, _) => const InteractiveLessonScreen(),
      ),
      GoRoute(
        path: '/roadmap',
        builder: (_, _) => const Scaffold(
          body: Center(child: Text('ROADMAP_DESTINATION')),
        ),
      ),
    ],
  );
}

void main() {
  setUpAll(() {
    GoogleFonts.config.allowRuntimeFetching = false;
  });

  setUp(() {
    SharedPreferences.setMockInitialValues({});
    demoSessionActive.value = true;
  });

  tearDown(() {
    demoSessionActive.value = false;
  });

  group('W4-B3 Mobile Stage 2 — FIX-P1-03 Lesson Heartbeat', () {
    testWidgets(
      'InteractiveLessonScreen emits recordSessionHeartbeat on mount, 30s timer, lifecycle pause, and dispose, and invalidates dailyActivityProvider',
      (tester) async {
        final spyRepo = _SpyLearnerRepo();
        final lesson = _buildMultiStepQuizLesson();
        final lessonRepo = _SpyLessonRepo({lesson.id: lesson});

        final container = ProviderContainer(
          overrides: [
            learnerRepositoryProvider.overrideWithValue(spyRepo),
            lessonRepositoryProvider.overrideWithValue(lessonRepo),
            lessonAudioControllerFactoryProvider.overrideWithValue(
              () => _FakeLessonAudioController(),
            ),
          ],
        );
        addTearDown(container.dispose);

        await container.read(learnerStateNotifierProvider.notifier).loadProfile();
        await container.read(courseStateNotifierProvider.notifier).init();
        await container
            .read(courseStateNotifierProvider.notifier)
            .selectCourse('course_math_01');
        // Watch dailyActivityProvider(7) so we can verify invalidation triggers reload.
        final sub = container.listen(dailyActivityProvider(7), (_, _) {});
        addTearDown(sub.close);
        await container.read(dailyActivityProvider(7).future);
        final initialActivityReads = spyRepo.getDailyActivityCalls;

        await container
            .read(lessonSessionNotifierProvider.notifier)
            .startLesson(lesson.id);

        final router = _buildStage2Router();
        await tester.pumpWidget(
          UncontrolledProviderScope(
            container: container,
            child: MaterialApp.router(
              theme: AppTheme.light,
              locale: const Locale('uz'),
              localizationsDelegates: AppStrings.localizationsDelegates,
              supportedLocales: AppStrings.supportedLocales,
              routerConfig: router,
            ),
          ),
        );
        await tester.pumpAndSettle();

        expect(
          spyRepo.heartbeatCalls,
          isNotEmpty,
          reason: 'Mount must emit an initial recordSessionHeartbeat call',
        );
        final firstCall = spyRepo.heartbeatCalls.first;
        expect(
          firstCall.sessionId,
          matches(
            RegExp(
              r'^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$',
            ),
          ),
        );
        expect(firstCall.courseId, 'course_math_01');
        expect(firstCall.lessonId, lesson.id);
        expect(firstCall.platform, anyOf('android', 'ios'));

        final countAfterMount = spyRepo.heartbeatCalls.length;
        await tester.pump(const Duration(seconds: 30));
        await tester.pump();
        expect(
          spyRepo.heartbeatCalls.length,
          greaterThan(countAfterMount),
          reason: '30s timer must emit periodic heartbeat',
        );
        expect(spyRepo.heartbeatCalls.last.sessionId, firstCall.sessionId);

        // Ensure dailyActivityProvider was invalidated and re-fetched.
        await container.read(dailyActivityProvider(7).future);
        expect(
          spyRepo.getDailyActivityCalls,
          greaterThan(initialActivityReads),
        );

        final countBeforePause = spyRepo.heartbeatCalls.length;
        tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.paused);
        await tester.pump();
        expect(
          spyRepo.heartbeatCalls.length,
          greaterThan(countBeforePause),
          reason: 'AppLifecycleState.paused must flush heartbeat',
        );

        final countBeforeDispose = spyRepo.heartbeatCalls.length;
        tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
        await tester.pumpWidget(const SizedBox.shrink());
        await tester.pump();
        expect(
          spyRepo.heartbeatCalls.length,
          greaterThan(countBeforeDispose),
          reason: 'dispose() must flush final heartbeat without ref errors',
        );
        expect(tester.takeException(), isNull);
      },
    );

    testWidgets(
      'Formative AI practice lesson passes lessonId: null in recordSessionHeartbeat',
      (tester) async {
        final spyRepo = _SpyLearnerRepo();
        final formative = _buildMultiStepQuizLesson(isFormativePractice: true);
        final lessonRepo = _SpyLessonRepo({formative.id: formative});

        final container = ProviderContainer(
          overrides: [
            learnerRepositoryProvider.overrideWithValue(spyRepo),
            lessonRepositoryProvider.overrideWithValue(lessonRepo),
            lessonAudioControllerFactoryProvider.overrideWithValue(
              () => _FakeLessonAudioController(),
            ),
          ],
        );
        addTearDown(container.dispose);

        await container.read(learnerStateNotifierProvider.notifier).loadProfile();
        await container.read(courseStateNotifierProvider.notifier).init();
        await container
            .read(courseStateNotifierProvider.notifier)
            .selectCourse('course_math_01');
        await container
            .read(lessonSessionNotifierProvider.notifier)
            .startLesson(formative.id);

        final router = _buildStage2Router();
        await tester.pumpWidget(
          UncontrolledProviderScope(
            container: container,
            child: MaterialApp.router(
              theme: AppTheme.light,
              locale: const Locale('uz'),
              localizationsDelegates: AppStrings.localizationsDelegates,
              supportedLocales: AppStrings.supportedLocales,
              routerConfig: router,
            ),
          ),
        );
        await tester.pumpAndSettle();

        expect(spyRepo.heartbeatCalls, isNotEmpty);
        expect(spyRepo.heartbeatCalls.first.lessonId, isNull);
        expect(spyRepo.heartbeatCalls.first.courseId, 'course_math_01');
      },
    );
  });

  group('W4-B3 Mobile Stage 2 — FIX-P1-33 Lesson & Reinforcement UX', () {
    testWidgets(
      'Non-final correct answer stays on step, keeps green explanation visible, and advances only on Keyingi qadam tap',
      (tester) async {
        final spyRepo = _SpyLearnerRepo();
        final lesson = _buildMultiStepQuizLesson();
        final lessonRepo = _SpyLessonRepo({lesson.id: lesson});

        final container = ProviderContainer(
          overrides: [
            learnerRepositoryProvider.overrideWithValue(spyRepo),
            lessonRepositoryProvider.overrideWithValue(lessonRepo),
            lessonAudioControllerFactoryProvider.overrideWithValue(
              () => _FakeLessonAudioController(),
            ),
          ],
        );
        addTearDown(container.dispose);

        await container.read(learnerStateNotifierProvider.notifier).loadProfile();
        await container.read(courseStateNotifierProvider.notifier).init();
        await container
            .read(courseStateNotifierProvider.notifier)
            .selectCourse('course_math_01');
        await container
            .read(lessonSessionNotifierProvider.notifier)
            .startLesson(lesson.id);

        final router = _buildStage2Router();
        await tester.pumpWidget(
          UncontrolledProviderScope(
            container: container,
            child: MaterialApp.router(
              theme: AppTheme.light,
              locale: const Locale('uz'),
              localizationsDelegates: AppStrings.localizationsDelegates,
              supportedLocales: AppStrings.supportedLocales,
              routerConfig: router,
            ),
          ),
        );
        await tester.pumpAndSettle();

        await tester.tap(find.text('5'));
        await tester.pumpAndSettle();
        await tester.tap(find.text('TEKSHIRISH'));
        await tester.pumpAndSettle();
        await tester.pump(const Duration(seconds: 2));
        await tester.pumpAndSettle();

        // Step index MUST stay 0 until user taps Keyingi qadam!
        expect(
          container.read(lessonSessionNotifierProvider).currentStepIndex,
          0,
        );
        // Correct explanation card remains visible!
        expect(
          find.text('To‘g‘ri! 2 ga 3 ni qo‘shsak 5 hosil bo‘ladi.'),
          findsOneWidget,
        );
        expect(find.text('Keyingi qadam'), findsOneWidget);

        await tester.tap(find.text('Keyingi qadam'));
        await tester.pumpAndSettle();

        expect(
          container.read(lessonSessionNotifierProvider).currentStepIndex,
          1,
        );
        expect(find.text('10 − 4 nechiga teng?'), findsOneWidget);
      },
    );

    testWidgets(
      'Final-step completion shows completion modal dialog with XP summary and navigates to /roadmap only on CTA tap',
      (tester) async {
        final spyRepo = _SpyLearnerRepo();
        final lesson = _buildMultiStepQuizLesson();
        final lessonRepo = _SpyLessonRepo({lesson.id: lesson});

        final container = ProviderContainer(
          overrides: [
            learnerRepositoryProvider.overrideWithValue(spyRepo),
            lessonRepositoryProvider.overrideWithValue(lessonRepo),
            lessonAudioControllerFactoryProvider.overrideWithValue(
              () => _FakeLessonAudioController(),
            ),
          ],
        );
        addTearDown(container.dispose);

        await container.read(learnerStateNotifierProvider.notifier).loadProfile();
        await container.read(courseStateNotifierProvider.notifier).init();
        await container
            .read(courseStateNotifierProvider.notifier)
            .selectCourse('course_math_01');
        await container
            .read(lessonSessionNotifierProvider.notifier)
            .startLesson(lesson.id);

        final router = _buildStage2Router();
        await tester.pumpWidget(
          UncontrolledProviderScope(
            container: container,
            child: MaterialApp.router(
              theme: AppTheme.light,
              locale: const Locale('uz'),
              localizationsDelegates: AppStrings.localizationsDelegates,
              supportedLocales: AppStrings.supportedLocales,
              routerConfig: router,
            ),
          ),
        );
        await tester.pumpAndSettle();

        // Step 1
        await tester.tap(find.text('5'));
        await tester.pumpAndSettle();
        await tester.tap(find.text('TEKSHIRISH'));
        await tester.pumpAndSettle();
        await tester.tap(find.text('Keyingi qadam'));
        await tester.pumpAndSettle();

        // Final step
        await tester.tap(find.text('6'));
        await tester.pumpAndSettle();
        await tester.tap(find.text('TEKSHIRISH'));
        await tester.pumpAndSettle();

        // Must show completion modal dialog on /lesson, NOT immediately jump to /roadmap
        expect(find.byType(AlertDialog), findsOneWidget);
        expect(find.text('ROADMAP_DESTINATION'), findsNothing);
        expect(
          find.textContaining('XP', findRichText: true),
          findsWidgets,
        );

        final ctaFinder = find.descendant(
          of: find.byType(AlertDialog),
          matching: find.text('Yo‘l xaritasiga qaytish'),
        );
        expect(ctaFinder, findsOneWidget);
        await tester.tap(ctaFinder);
        await tester.pumpAndSettle();

        expect(find.text('ROADMAP_DESTINATION'), findsOneWidget);
      },
    );

    testWidgets(
      'Mid-lesson ReinforcementSheet shows Darsga qaytish / Вернуться к уроку and pops back to active InteractiveLessonScreen',
      (tester) async {
        Future<void> verifyLocale(Locale locale, String expectedLabel) async {
          SharedPreferences.setMockInitialValues({});
          final spyRepo = _SpyLearnerRepo();
          final lessonRepo = InMemoryLessonRepository();

          final container = ProviderContainer(
            overrides: [
              learnerRepositoryProvider.overrideWithValue(spyRepo),
              lessonRepositoryProvider.overrideWithValue(lessonRepo),
              lessonAudioControllerFactoryProvider.overrideWithValue(
                () => _FakeLessonAudioController(),
              ),
            ],
          );
          addTearDown(container.dispose);

          await container
              .read(learnerStateNotifierProvider.notifier)
              .loadProfile();
          await container.read(courseStateNotifierProvider.notifier).init();
          await container
              .read(courseStateNotifierProvider.notifier)
              .selectCourse('course_math_01');
          await container
              .read(lessonSessionNotifierProvider.notifier)
              .startLesson(
                'lesson_math_starter',
                uiLocale: locale.languageCode,
              );

          final router = _buildStage2Router();
          await tester.pumpWidget(
            UncontrolledProviderScope(
              container: container,
              child: MaterialApp.router(
                theme: AppTheme.light,
                locale: locale,
                localizationsDelegates: AppStrings.localizationsDelegates,
                supportedLocales: AppStrings.supportedLocales,
                routerConfig: router,
              ),
            ),
          );
          await tester.pumpAndSettle();

          final nextLabel = locale.languageCode == 'ru'
              ? 'Следующий шаг'
              : 'Keyingi qadam';
          await tester.tap(find.text(nextLabel));
          await tester.pumpAndSettle();
          await tester.tap(find.text(nextLabel));
          await tester.pumpAndSettle();

          // Submit wrong answer on Step 2 ('2' instead of '6')
          await tester.tap(find.text('2'));
          await tester.pumpAndSettle();
          await tester.tap(
            find.text(locale.languageCode == 'ru' ? 'Проверить' : 'TEKSHIRISH'),
          );
          await tester.pumpAndSettle();

          final reinforceBtn = find.text(
            locale.languageCode == 'ru'
                ? 'Закрепить тему'
                : 'Mavzuni mustahkamlash',
          );
          await tester.ensureVisible(reinforceBtn);
          await tester.tap(reinforceBtn);
          await tester.pumpAndSettle();

          // Solve reinforcement sheet ('4' is correct for q_lesson_math_starter_practice)
          final sheetScope = find.byType(BottomSheet).last;
          final reinfOpt = find.descendant(
            of: sheetScope,
            matching: find.text('4'),
          );
          await tester.ensureVisible(reinfOpt);
          await tester.tap(reinfOpt);
          await tester.pumpAndSettle();
          final reinfSubmit = find.descendant(
            of: sheetScope,
            matching: find.text(
              locale.languageCode == 'ru'
                  ? 'Проверить ответ'
                  : 'Javobni Tekshirish',
            ),
          );
          await tester.ensureVisible(reinfSubmit);
          await tester.tap(reinfSubmit);
          await tester.pumpAndSettle();

          expect(find.text(expectedLabel), findsOneWidget);
          expect(find.text('Dashboardga O‘tish'), findsNothing);
          expect(find.text('Перейти на главную'), findsNothing);

          await tester.ensureVisible(find.text(expectedLabel));
          await tester.tap(find.text(expectedLabel));
          await tester.pumpAndSettle();

          expect(find.byType(InteractiveLessonScreen), findsOneWidget);
          expect(find.text('ROADMAP_DESTINATION'), findsNothing);
        }

        await verifyLocale(const Locale('uz'), 'Darsga qaytish');
        await verifyLocale(const Locale('ru'), 'Вернуться к уроку');
      },
    );
  });
}
