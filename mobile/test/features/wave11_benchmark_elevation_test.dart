import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:bilimyol_mobile/app/providers.dart';
import 'package:bilimyol_mobile/core/audio/lesson_audio_controller.dart';
import 'package:bilimyol_mobile/core/l10n/app_strings.dart';
import 'package:bilimyol_mobile/core/theme/app_theme.dart';
import 'package:bilimyol_mobile/data/repositories/in_memory_course_repository.dart';
import 'package:bilimyol_mobile/data/repositories/in_memory_learner_repository.dart';
import 'package:bilimyol_mobile/data/repositories/in_memory_lesson_repository.dart';
import 'package:bilimyol_mobile/data/services/demo_ai_tutor_service.dart';
import 'package:bilimyol_mobile/data/services/i_ai_tutor_service.dart';
import 'package:bilimyol_mobile/domain/entities/lesson.dart';
import 'package:bilimyol_mobile/domain/entities/question.dart';
import 'package:bilimyol_mobile/domain/repositories/i_learner_repository.dart';
import 'package:bilimyol_mobile/features/ai_tutor/ai_tutor_screen.dart';
import 'package:bilimyol_mobile/features/dashboard/dashboard_screen.dart';
import 'package:bilimyol_mobile/features/lesson/interactive_lesson_screen.dart';

class _CapturingTutorService extends DemoAITutorService {
  final List<AskTutorRequest> captured = [];

  @override
  Future<AskTutorResponse> askTutor(AskTutorRequest request) {
    captured.add(request);
    return super.askTutor(request);
  }
}

class _SingleLessonRepo extends InMemoryLessonRepository {
  _SingleLessonRepo(this.lesson);
  final Lesson lesson;

  @override
  Future<Lesson?> getLessonById(String lessonId) async {
    if (lessonId == lesson.id) return lesson;
    return super.getLessonById(lessonId);
  }
}

class _FixedActivityLearnerRepo extends InMemoryLearnerRepository {
  _FixedActivityLearnerRepo(this.todayMinutes);
  final int todayMinutes;

  @override
  Future<List<DailyActivitySummary>> getDailyActivity([int days = 7]) async {
    final today = DateTime.now().toIso8601String().split('T').first;
    return [
      DailyActivitySummary(
        date: today,
        activeMinutes: todayMinutes,
        xpEarned: todayMinutes * 2,
        lessonsCompleted: todayMinutes >= 15 ? 1 : 0,
      ),
    ];
  }
}

Lesson _buildMultiQuizMathLesson() {
  const q1 = Question(
    id: 'q_w11_1',
    courseId: 'course_math_01',
    skillId: 'skill_math_functions',
    text: '2x = 10 bölsa, x nechaga teng?',
    options: ['5', '6', '8'],
    correctIndex: 0,
    explanation: '10 / 2 = 5.',
  );
  const q2 = Question(
    id: 'q_w11_2',
    courseId: 'course_math_01',
    skillId: 'skill_math_functions',
    text: '3x = 12 bölsa, x nechaga teng?',
    options: ['3', '4', '6'],
    correctIndex: 1,
    explanation: '12 / 3 = 4.',
  );
  return const Lesson(
    id: 'lesson_wave11_combo',
    courseId: 'course_math_01',
    skillId: 'skill_math_functions',
    title: 'Wave 11 Test Lesson',
    estimatedMinutes: 5,
    summary: 'Combo and hint test lesson',
    steps: [
      LessonStep(
        id: 'w11_step_1',
        stepNumber: 1,
        type: LessonStepType.interactiveQuestion,
        title: '1-savol',
        content: 'Tenglamani yeçing.',
        interactiveQuestion: q1,
      ),
      LessonStep(
        id: 'w11_step_2',
        stepNumber: 2,
        type: LessonStepType.interactiveQuestion,
        title: '2-savol',
        content: 'Ikkinçi tenglamani yeçing.',
        interactiveQuestion: q2,
      ),
      LessonStep(
        id: 'w11_step_3',
        stepNumber: 3,
        type: LessonStepType.concept,
        title: 'Yakun',
        content: 'Barça savollar yakunlandi.',
      ),
    ],
    reinforcementExercise: q1,
  );
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  setUp(() {
    SharedPreferences.setMockInitialValues({});
  });

  group('Wave 11 AppStrings localization & Uzbek alphabet hygiene', () {
    final legacyUzPattern = RegExp(r"[oOgG][‘ʻ]|BilimYo[‘ʻ']l|[šŠčČ]");
    const courses = [
      'course_math_01',
      'course_physics_01',
      'course_eng_01',
      'course_computer_literacy_01',
      'course_logic',
      'course_turkish_01',
    ];

    test('all Wave 11 getters return non-empty localized strings in uz, ru, en', () {
      for (final s in [AppStrings.uz, AppStrings.ru, AppStrings.en]) {
        final values = <String>[
          s.hintButton,
          s.hintTitle,
          s.hintFallback,
          s.comboLabel(3),
          s.socraticToggle,
          s.socraticActiveHint,
          s.socraticPromptPrefix,
          s.todayMinutesProgress(10, 15),
          s.todayGoalMet,
          for (final id in courses) ...s.aiTutorSubjectStarterChips(id),
        ];
        for (final v in values) {
          expect(v.trim(), isNotEmpty, reason: 'Empty string in ${s.languageCode}');
        }
        for (final id in courses) {
          final expectedCount = id == 'course_turkish_01' ? 4 : 3;
          expect(
            s.aiTutorSubjectStarterChips(id),
            hasLength(expectedCount),
            reason: 'Expected $expectedCount starter chips for $id in ${s.languageCode}',
          );
        }
        expect(s.aiTutorSubjectStarterChips(null), isEmpty);
      }

      // Distinct localizations across languages
      expect(AppStrings.uz.socraticToggle, isNot(equals(AppStrings.ru.socraticToggle)));
      expect(AppStrings.en.socraticToggle, isNot(equals(AppStrings.uz.socraticToggle)));
      expect(AppStrings.uz.todayGoalMet, isNot(equals(AppStrings.en.todayGoalMet)));
    });

    test('Uzbek Wave 11 strings contain zero legacy digraphs or carons', () {
      final uz = AppStrings.uz;
      final uzValues = <String>[
        uz.hintButton,
        uz.hintTitle,
        uz.hintFallback,
        uz.comboLabel(2),
        uz.socraticToggle,
        uz.socraticActiveHint,
        uz.socraticPromptPrefix,
        uz.todayMinutesProgress(12, 15),
        uz.todayGoalMet,
        for (final id in courses) ...uz.aiTutorSubjectStarterChips(id),
      ];
      for (final v in uzValues) {
        expect(
          legacyUzPattern.hasMatch(v),
          isFalse,
          reason: 'Legacy Uzbek characters found in: $v',
        );
      }
    });
  });

  group('Wave 11 AITutorScreen Socratic toggle & subject-aware chips', () {
    testWidgets(
      'shows subject-aware chips for Math, toggles Socratic mode, prepends prefix to backend request while keeping visible chat bubble clean',
      (tester) async {
        tester.view.physicalSize = const Size(420, 860);
        tester.view.devicePixelRatio = 1.0;
        addTearDown(tester.view.resetPhysicalSize);
        addTearDown(tester.view.resetDevicePixelRatio);

        final tutor = _CapturingTutorService();
        final container = ProviderContainer(
          overrides: [
            learnerRepositoryProvider.overrideWithValue(InMemoryLearnerRepository()),
            courseRepositoryProvider.overrideWithValue(InMemoryCourseRepository()),
            lessonRepositoryProvider.overrideWithValue(InMemoryLessonRepository()),
            aiTutorServiceProvider.overrideWithValue(tutor),
          ],
        );
        addTearDown(container.dispose);

        await container.read(learnerStateNotifierProvider.notifier).loadProfile();
        await container.read(courseStateNotifierProvider.notifier).init();
        await container
            .read(courseStateNotifierProvider.notifier)
            .selectCourse('course_math_01');

        await tester.pumpWidget(
          UncontrolledProviderScope(
            container: container,
            child: MaterialApp(
              theme: AppTheme.lightTheme,
              locale: const Locale('uz'),
              supportedLocales: AppStrings.supportedLocales,
              localizationsDelegates: AppStrings.localizationsDelegates,
              home: const AITutorScreen(),
            ),
          ),
        );
        await tester.pumpAndSettle();

        // Math subject-aware starter chip visible
        final mathChips = AppStrings.uz.aiTutorSubjectStarterChips('course_math_01');
        expect(find.text(mathChips.first), findsOneWidget);

        // Socratic toggle exists with >= 44 tap height & initially inactive
        final socraticToggle = find.byKey(const Key('ai_socratic_toggle'));
        expect(socraticToggle, findsOneWidget);
        expect(tester.getSize(socraticToggle).height, greaterThanOrEqualTo(44.0));
        expect(find.byKey(const Key('ai_socratic_active_hint')), findsNothing);

        // Enable Socratic mode
        await tester.tap(socraticToggle);
        await tester.pumpAndSettle();
        expect(find.byKey(const Key('ai_socratic_active_hint')), findsOneWidget);
        expect(find.text(AppStrings.uz.socraticActiveHint), findsOneWidget);

        // Send a message while Socratic mode is active
        const userText = '2x + 6 = 18 ni tuşuntir';
        await tester.enterText(find.byType(TextField), userText);
        await tester.tap(find.byIcon(Icons.arrow_upward_rounded));
        await tester.pumpAndSettle();

        expect(tutor.captured, hasLength(1));
        expect(
          tutor.captured.single.message,
          startsWith(AppStrings.uz.socraticPromptPrefix),
        );
        expect(tutor.captured.single.message, contains(userText));

        // Visible chat bubble keeps clean user text without prefix
        expect(find.text(userText), findsOneWidget);
        expect(find.textContaining(AppStrings.uz.socraticPromptPrefix), findsNothing);
        expect(tester.takeException(), isNull);
      },
    );

    testWidgets('preserves Turkish roleplay chips for course_turkish_01', (tester) async {
      final container = ProviderContainer(
        overrides: [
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
          .selectCourse('course_turkish_01');

      await tester.pumpWidget(
        UncontrolledProviderScope(
          container: container,
          child: MaterialApp(
            theme: AppTheme.darkTheme,
            locale: const Locale('uz'),
            supportedLocales: AppStrings.supportedLocales,
            localizationsDelegates: AppStrings.localizationsDelegates,
            home: const AITutorScreen(),
          ),
        ),
      );
      await tester.pumpAndSettle();

      final trChips = AppStrings.uz.aiTutorSubjectStarterChips('course_turkish_01');
      expect(find.text(trChips.first), findsOneWidget);
      expect(tester.takeException(), isNull);
    });
  });

  group('Wave 11 InteractiveLessonScreen rail, pre-answer hint & combo pill', () {
    testWidgets(
      'renders segmented step rail, expands pre-answer hint, and shows 2x combo pill after 2 consecutive correct answers',
      (tester) async {
        final lesson = _buildMultiQuizMathLesson();
        final container = ProviderContainer(
          overrides: [
            learnerRepositoryProvider.overrideWithValue(InMemoryLearnerRepository()),
            courseRepositoryProvider.overrideWithValue(InMemoryCourseRepository()),
            lessonRepositoryProvider.overrideWithValue(_SingleLessonRepo(lesson)),
            lessonAudioControllerFactoryProvider.overrideWithValue(
              () => FakeLessonAudioController(),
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

        await tester.pumpWidget(
          UncontrolledProviderScope(
            container: container,
            child: MaterialApp(
              theme: AppTheme.lightTheme,
              locale: const Locale('uz'),
              supportedLocales: AppStrings.supportedLocales,
              localizationsDelegates: AppStrings.localizationsDelegates,
              builder: (context, child) => MediaQuery(
                data: MediaQuery.of(context).copyWith(disableAnimations: true),
                child: child!,
              ),
              home: const InteractiveLessonScreen(),
            ),
          ),
        );
        await tester.pumpAndSettle();

        // Segmented step rail present
        expect(find.byKey(const Key('lesson_step_rail')), findsOneWidget);
        expect(find.byKey(const Key('lesson_combo_pill')), findsNothing);

        // Pre-answer hint button expands soft hint panel
        final hintBtn = find.byKey(const Key('lesson_hint_button'));
        expect(hintBtn, findsOneWidget);
        expect(tester.getSize(hintBtn).height, greaterThanOrEqualTo(44.0));
        expect(find.byKey(const Key('lesson_hint_panel')), findsNothing);

        await tester.tap(hintBtn);
        await tester.pumpAndSettle();
        expect(find.byKey(const Key('lesson_hint_panel')), findsOneWidget);
        expect(find.text(AppStrings.uz.hintFallback), findsOneWidget);

        // Answer Question 1 correctly -> advances to Step 2
        await tester.ensureVisible(find.text('5'));
        await tester.tap(find.text('5'));
        await tester.pumpAndSettle();
        await tester.tap(find.text(AppStrings.uz.checkAnswer));
        await tester.pumpAndSettle();

        expect(find.text('Qadam 2 / 3'), findsOneWidget);
        expect(find.byKey(const Key('lesson_combo_pill')), findsNothing);

        // Answer Question 2 correctly -> 2x combo pill appears on Step 3
        await tester.ensureVisible(find.text('4'));
        await tester.tap(find.text('4'));
        await tester.pumpAndSettle();
        await tester.tap(find.text(AppStrings.uz.checkAnswer));
        await tester.pumpAndSettle();

        expect(find.text('Qadam 3 / 3'), findsOneWidget);
        expect(find.byKey(const Key('lesson_combo_pill')), findsOneWidget);
        expect(find.text(AppStrings.uz.comboLabel(2)), findsOneWidget);
        expect(tester.takeException(), isNull);
      },
    );
  });

  group('Wave 11 DashboardScreen daily study minutes ring', () {
    testWidgets(
      'displays circular daily minutes ring, progress copy, and goal-met chip when achieved',
      (tester) async {
        final repo = _FixedActivityLearnerRepo(15);
        final container = ProviderContainer(
          overrides: [
            learnerRepositoryProvider.overrideWithValue(repo),
            courseRepositoryProvider.overrideWithValue(InMemoryCourseRepository()),
            lessonRepositoryProvider.overrideWithValue(InMemoryLessonRepository()),
          ],
        );
        addTearDown(container.dispose);

        await container.read(learnerStateNotifierProvider.notifier).loadProfile();
        await container.read(courseStateNotifierProvider.notifier).init();
        await container
            .read(courseStateNotifierProvider.notifier)
            .selectCourse('course_math_01');

        await tester.pumpWidget(
          UncontrolledProviderScope(
            container: container,
            child: MaterialApp(
              theme: AppTheme.lightTheme,
              locale: const Locale('uz'),
              supportedLocales: AppStrings.supportedLocales,
              localizationsDelegates: AppStrings.localizationsDelegates,
              home: const DashboardScreen(),
            ),
          ),
        );
        await tester.pumpAndSettle();

        expect(find.byKey(const Key('dashboard_daily_minutes_ring')), findsOneWidget);
        expect(
          find.text(AppStrings.uz.todayMinutesProgress(15, 15)),
          findsOneWidget,
        );
        expect(find.byKey(const Key('dashboard_today_goal_met')), findsOneWidget);
        expect(find.text(AppStrings.uz.todayGoalMet), findsOneWidget);
        expect(tester.takeException(), isNull);
      },
    );
  });
}
