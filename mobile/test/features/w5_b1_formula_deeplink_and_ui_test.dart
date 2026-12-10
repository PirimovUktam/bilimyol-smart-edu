import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';

import 'package:bilimyol_mobile/app/providers.dart';
import 'package:bilimyol_mobile/app/router.dart';
import 'package:bilimyol_mobile/core/l10n/app_strings.dart';
import 'package:bilimyol_mobile/core/theme/app_theme.dart';
import 'package:bilimyol_mobile/core/widgets/app_button.dart';
import 'package:bilimyol_mobile/core/widgets/app_card.dart';
import 'package:bilimyol_mobile/core/widgets/edtech_reveal.dart';
import 'package:bilimyol_mobile/core/widgets/edtech_section_header.dart';
import 'package:bilimyol_mobile/core/widgets/math_formula_widget.dart';
import 'package:bilimyol_mobile/data/datasources/courses_data.dart';
import 'package:bilimyol_mobile/data/datasources/skills_data.dart';
import 'package:bilimyol_mobile/data/repositories/in_memory_course_repository.dart';
import 'package:bilimyol_mobile/data/repositories/in_memory_learner_repository.dart';
import 'package:bilimyol_mobile/data/repositories/in_memory_lesson_repository.dart';
import 'package:bilimyol_mobile/domain/entities/learner_profile.dart';
import 'package:bilimyol_mobile/domain/entities/lesson.dart';
import 'package:bilimyol_mobile/domain/entities/question.dart';
import 'package:bilimyol_mobile/features/dashboard/dashboard_screen.dart';
import 'package:bilimyol_mobile/features/lesson/interactive_lesson_screen.dart';

Lesson _makeMathFormulaLesson() {
  const quizQuestion = Question(
    id: 'q_w5_b1_formula_test',
    courseId: 'course_math_01',
    skillId: 'skill_math_functions',
    text: 'Berilgan funksiyaning x = 3 dagi qiymatini toping:',
    formulaLatex: r'f(x) = 2x - 4',
    options: ['0', '2', '4', '6'],
    correctIndex: 1,
    difficulty: QuestionDifficulty.easy,
    explanation: 'f(3) = 2(3) - 4 = 2.',
  );
  return const Lesson(
    id: 'lesson_w5_b1_formula',
    courseId: 'course_math_01',
    skillId: 'skill_math_functions',
    title: 'Chiziqli funksiya',
    estimatedMinutes: 8,
    summary: 'Formula bilan interaktiv sinov.',
    steps: [
      LessonStep(
        id: 'step_quiz',
        stepNumber: 1,
        type: LessonStepType.interactiveQuestion,
        title: 'Nazorat savoli',
        content: 'Quyidagi formuladan foydalaning.',
        interactiveQuestion: quizQuestion,
      ),
    ],
    reinforcementExercise: quizQuestion,
  );
}

class _CustomLessonRepo extends InMemoryLessonRepository {
  final Map<String, Lesson> extras;

  _CustomLessonRepo(this.extras);

  @override
  Future<Lesson?> getLessonById(String lessonId) async {
    return extras[lessonId] ?? await super.getLessonById(lessonId);
  }
}

void main() {
  group('W5-B1 Mobile Formula UX, Deep Link & EdTech Design System', () {
    testWidgets(
      'FIX-P0-20: InteractiveLessonScreen renders question.formulaLatex via MathFormulaWidget',
      (tester) async {
        final lesson = _makeMathFormulaLesson();
        final lessonRepo = _CustomLessonRepo({lesson.id: lesson});
        final learnerRepo = InMemoryLearnerRepository();
        final courseRepo = InMemoryCourseRepository();

        final container = ProviderContainer(
          overrides: [
            lessonRepositoryProvider.overrideWithValue(lessonRepo),
            learnerRepositoryProvider.overrideWithValue(learnerRepo),
            courseRepositoryProvider.overrideWithValue(courseRepo),
          ],
        );
        addTearDown(container.dispose);

        await container.read(courseStateNotifierProvider.notifier).init();
        await container
            .read(courseStateNotifierProvider.notifier)
            .selectCourse('course_math_01');
        await container
            .read(lessonSessionNotifierProvider.notifier)
            .startLesson(lesson.id, uiLocale: 'uz');

        await tester.pumpWidget(
          UncontrolledProviderScope(
            container: container,
            child: MaterialApp(
              theme: AppTheme.lightTheme,
              localizationsDelegates: AppStrings.localizationsDelegates,
              supportedLocales: AppStrings.supportedLocales,
              locale: const Locale('uz'),
              home: const InteractiveLessonScreen(),
            ),
          ),
        );
        await tester.pumpAndSettle();

        final formulaFinder = find.byType(MathFormulaWidget);
        expect(formulaFinder, findsOneWidget);
        final formulaWidget = tester.widget<MathFormulaWidget>(formulaFinder);
        expect(formulaWidget.latex, equals(r'f(x) = 2x - 4'));
        // WCAG 1.1.1 / 4.1.2: formula exposes readable semantics label
        final semanticsHandle = tester.ensureSemantics();
        try {
          expect(
            find.bySemanticsLabel(RegExp(r'f\(x\)\s*=\s*2x\s*-\s*4')),
            findsOneWidget,
          );
        } finally {
          semanticsHandle.dispose();
        }
      },
    );

    testWidgets(
      'FIX-P1-32: production /lesson?lessonId=<id> route builder automatically loads the requested lesson',
      (tester) async {
        final lesson = _makeMathFormulaLesson();
        final lessonRepo = _CustomLessonRepo({lesson.id: lesson});
        final learnerRepo = InMemoryLearnerRepository();
        final courseRepo = InMemoryCourseRepository();

        final container = ProviderContainer(
          overrides: [
            lessonRepositoryProvider.overrideWithValue(lessonRepo),
            learnerRepositoryProvider.overrideWithValue(learnerRepo),
            courseRepositoryProvider.overrideWithValue(courseRepo),
          ],
        );
        addTearDown(container.dispose);

        await container.read(courseStateNotifierProvider.notifier).init();
        await container
            .read(courseStateNotifierProvider.notifier)
            .selectCourse('course_math_01');

        final lessonRoute = appRouter.configuration.routes
            .whereType<GoRoute>()
            .firstWhere((r) => r.path == '/lesson');

        final router = GoRouter(
          initialLocation: '/lesson?lessonId=${lesson.id}',
          routes: [
            GoRoute(
              path: '/lesson',
              builder: lessonRoute.builder,
            ),
            GoRoute(
              path: '/roadmap',
              builder: (context, state) =>
                  const Scaffold(body: Text('Roadmap')),
            ),
          ],
        );
        addTearDown(router.dispose);

        await tester.pumpWidget(
          UncontrolledProviderScope(
            container: container,
            child: MaterialApp.router(
              theme: AppTheme.lightTheme,
              localizationsDelegates: AppStrings.localizationsDelegates,
              supportedLocales: AppStrings.supportedLocales,
              locale: const Locale('uz'),
              routerConfig: router,
            ),
          ),
        );
        await tester.pumpAndSettle();

        expect(
          container.read(lessonSessionNotifierProvider).lesson?.id,
          equals(lesson.id),
        );
        expect(find.text('Chiziqli funksiya'), findsWidgets);
        expect(find.byType(MathFormulaWidget), findsOneWidget);
      },
    );

    testWidgets(
      'FIX-P2-16: AppCard and AppButton paint decorations on Ink inside Material so InkWell ripples remain visible',
      (tester) async {
        var cardTapped = false;
        var buttonTapped = false;

        await tester.pumpWidget(
          MaterialApp(
            theme: AppTheme.lightTheme,
            home: Scaffold(
              body: Column(
                children: [
                  AppCard(
                    onTap: () => cardTapped = true,
                    child: const Text('Tappable Card'),
                  ),
                  AppButton(
                    text: 'Primary Action',
                    onPressed: () => buttonTapped = true,
                  ),
                ],
              ),
            ),
          ),
        );
        await tester.pumpAndSettle();

        final cardInk = find.descendant(
          of: find.byType(AppCard),
          matching: find.byType(Ink),
        );
        expect(cardInk, findsOneWidget);
        final cardInkWell = find.descendant(
          of: cardInk,
          matching: find.byType(InkWell),
        );
        expect(cardInkWell, findsOneWidget);
        final opaqueInsideCardInkWell = find.descendant(
          of: cardInkWell,
          matching: find.byType(AnimatedContainer),
        );
        expect(opaqueInsideCardInkWell, findsNothing);

        final buttonInk = find.descendant(
          of: find.byType(AppButton),
          matching: find.byType(Ink),
        );
        expect(buttonInk, findsOneWidget);
        final buttonInkWell = find.descendant(
          of: buttonInk,
          matching: find.byType(InkWell),
        );
        expect(buttonInkWell, findsOneWidget);
        final opaqueInsideBtnInkWell = find.descendant(
          of: buttonInkWell,
          matching: find.byType(AnimatedContainer),
        );
        expect(opaqueInsideBtnInkWell, findsNothing);

        await tester.tap(find.text('Tappable Card'));
        await tester.tap(find.text('Primary Action'));
        await tester.pumpAndSettle();
        expect(cardTapped, isTrue);
        expect(buttonTapped, isTrue);
      },
    );

    testWidgets(
      'FIX-P2-16: EdTechReveal(index: 2) holds opacity == 0 at t = 50ms (true start delay) and respects disableAnimations',
      (tester) async {
        await tester.pumpWidget(
          const MaterialApp(
            home: Scaffold(
              body: EdTechReveal(
                index: 2,
                child: Text('Staggered Card'),
              ),
            ),
          ),
        );

        await tester.pump(const Duration(milliseconds: 50));
        expect(find.byType(Opacity), findsNothing);
        final earlyFade = tester.widget<FadeTransition>(
          find.descendant(
            of: find.byType(EdTechReveal),
            matching: find.byType(FadeTransition),
          ),
        );
        expect(
          earlyFade.opacity.value,
          equals(0.0),
          reason:
              'EdTechReveal(index: 2) must delay start instead of fading immediately at 50ms',
        );

        await tester.pumpAndSettle();
        expect(find.byType(Opacity), findsNothing);
        final finalFade = tester.widget<FadeTransition>(
          find.descendant(
            of: find.byType(EdTechReveal),
            matching: find.byType(FadeTransition),
          ),
        );
        expect(finalFade.opacity.value, equals(1.0));

        await tester.pumpWidget(
          const MaterialApp(
            home: MediaQuery(
              data: MediaQueryData(disableAnimations: true),
              child: Scaffold(
                body: EdTechReveal(
                  index: 2,
                  child: Text('Instant Card'),
                ),
              ),
            ),
          ),
        );
        expect(find.byType(Opacity), findsNothing);
        expect(find.text('Instant Card'), findsOneWidget);
      },
    );

    testWidgets(
      'FIX-P2-16: Mobile DashboardScreen applies EdTechSectionHeader and 3-tier course cards without overflow at 320x568',
      (tester) async {
        tester.view.physicalSize = const Size(320, 568);
        tester.view.devicePixelRatio = 1.0;
        addTearDown(() {
          tester.view.resetPhysicalSize();
          tester.view.resetDevicePixelRatio();
        });

        final learnerRepo = InMemoryLearnerRepository();
        final courseRepo = InMemoryCourseRepository();
        final lessonRepo = InMemoryLessonRepository();
        await learnerRepo.updateProfile(
          LearnerProfile(
            id: 'student_dash_w5',
            name: 'Dilnoza',
            selectedCourseId: 'course_math_01',
            goal: OnboardingGoal.mastery,
            dailyMinutes: 20,
            initialLevel: InitialLevel.intermediate,
            courseLevels: const {'course_math_01': InitialLevel.intermediate},
            scoresByCourse: const {},
            completedLessonIds: const ['lesson_math_starter'],
            completedNodeIds: const [],
            completedReinforcementIds: const [],
            xp: 80,
            streakDays: 2,
            lastActiveDate: '2026-12-01',
            createdAt: 1767225600000,
          ),
        );

        final container = ProviderContainer(
          overrides: [
            learnerRepositoryProvider.overrideWithValue(learnerRepo),
            courseRepositoryProvider.overrideWithValue(courseRepo),
            lessonRepositoryProvider.overrideWithValue(lessonRepo),
          ],
        );
        addTearDown(container.dispose);

        await container.read(learnerStateNotifierProvider.notifier).loadProfile();
        await container.read(courseStateNotifierProvider.notifier).init();
        await container
            .read(courseStateNotifierProvider.notifier)
            .selectCourse(seedCourses.first.id);
        expect(seedSkills, isNotEmpty);

        await tester.pumpWidget(
          UncontrolledProviderScope(
            container: container,
            child: MaterialApp(
              theme: AppTheme.lightTheme,
              localizationsDelegates: AppStrings.localizationsDelegates,
              supportedLocales: AppStrings.supportedLocales,
              locale: const Locale('uz'),
              home: const DashboardScreen(),
            ),
          ),
        );
        await tester.pumpAndSettle();

        await tester.scrollUntilVisible(
          find.byType(EdTechSectionHeader),
          300,
          scrollable: find.byType(Scrollable).first,
        );
        await tester.pumpAndSettle();

        expect(find.byType(EdTechSectionHeader), findsWidgets);
        // 3-tier course card includes localized course description
        await tester.scrollUntilVisible(
          find.textContaining(seedCourses.first.description),
          250,
          scrollable: find.byType(Scrollable).first,
        );
        await tester.pumpAndSettle();
        expect(find.textContaining(seedCourses.first.description), findsWidgets);
        expect(tester.takeException(), isNull);
      },
    );

    testWidgets(
      'FIX-P1-32: InteractiveLessonScreen offers 1-tap switch-course CTA on cross-course mismatch',
      (tester) async {
        const engReinforcement = Question(
          id: 'q_eng_w5_b1_mismatch',
          courseId: 'course_eng_01',
          skillId: 'skill_eng_vocab',
          text: 'Choose the greeting:',
          options: ['Hello', 'Table'],
          correctIndex: 0,
          difficulty: QuestionDifficulty.easy,
          explanation: 'Hello is a greeting.',
        );
        const englishLesson = Lesson(
          id: 'lesson_eng_w5_b1_mismatch',
          courseId: 'course_eng_01',
          skillId: 'skill_eng_vocab',
          title: 'English Greeting Basics',
          estimatedMinutes: 6,
          summary: 'Cross-course recovery test.',
          steps: [
            LessonStep(
              id: 'step_1',
              stepNumber: 1,
              type: LessonStepType.concept,
              title: 'Hello',
              content: 'Basic greeting.',
            ),
          ],
          reinforcementExercise: engReinforcement,
        );
        final lessonRepo = _CustomLessonRepo({englishLesson.id: englishLesson});
        final learnerRepo = InMemoryLearnerRepository();
        final courseRepo = InMemoryCourseRepository();

        final container = ProviderContainer(
          overrides: [
            lessonRepositoryProvider.overrideWithValue(lessonRepo),
            learnerRepositoryProvider.overrideWithValue(learnerRepo),
            courseRepositoryProvider.overrideWithValue(courseRepo),
          ],
        );
        addTearDown(container.dispose);

        await container.read(courseStateNotifierProvider.notifier).init();
        await container
            .read(courseStateNotifierProvider.notifier)
            .selectCourse('course_math_01');
        await container
            .read(lessonSessionNotifierProvider.notifier)
            .startLesson(englishLesson.id, uiLocale: 'uz');

        await tester.pumpWidget(
          UncontrolledProviderScope(
            container: container,
            child: MaterialApp(
              theme: AppTheme.lightTheme,
              localizationsDelegates: AppStrings.localizationsDelegates,
              supportedLocales: AppStrings.supportedLocales,
              locale: const Locale('uz'),
              home: const InteractiveLessonScreen(),
            ),
          ),
        );
        await tester.pumpAndSettle();

        final switchBtn = find.textContaining('Ingliz tili');
        expect(switchBtn, findsOneWidget);
        await tester.tap(switchBtn);
        await tester.pumpAndSettle();

        expect(
          container.read(courseStateNotifierProvider).activeCourse?.id,
          equals('course_eng_01'),
        );
        expect(find.text('English Greeting Basics'), findsWidgets);
      },
    );

    testWidgets(
      'FIX-P0-19 / FIX-P2-16: AppButton & AppCard meet tap-target and labeled-tap guidelines with semantic button roles',
      (tester) async {
        final handle = tester.ensureSemantics();
        try {
          await tester.pumpWidget(
            MaterialApp(
              theme: AppTheme.lightTheme,
              home: Scaffold(
                body: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    AppButton(
                      text: 'Davom etish',
                      onPressed: () {},
                    ),
                    const SizedBox(height: 12),
                    const AppButton(
                      text: 'Nofaol tugma',
                      onPressed: null,
                    ),
                    const SizedBox(height: 12),
                    AppCard(
                      onTap: () {},
                      semanticSelected: true,
                      child: const Text('Matematika kursi'),
                    ),
                  ],
                ),
              ),
            ),
          );
          await tester.pumpAndSettle();

          await expectLater(tester, meetsGuideline(androidTapTargetGuideline));
          await expectLater(tester, meetsGuideline(iOSTapTargetGuideline));
          await expectLater(tester, meetsGuideline(labeledTapTargetGuideline));
        } finally {
          handle.dispose();
        }
      },
    );
  });
}
