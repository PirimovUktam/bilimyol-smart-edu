import 'package:flutter/material.dart';
import 'package:flutter_math_fork/flutter_math.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:bilimyol_mobile/app/providers.dart';
import 'package:bilimyol_mobile/core/l10n/app_strings.dart';
import 'package:bilimyol_mobile/core/theme/app_theme.dart';
import 'package:bilimyol_mobile/core/widgets/math_text.dart';
import 'package:bilimyol_mobile/data/datasources/physics_curriculum.dart';
import 'package:bilimyol_mobile/data/repositories/in_memory_course_repository.dart';
import 'package:bilimyol_mobile/data/repositories/in_memory_learner_repository.dart';
import 'package:bilimyol_mobile/data/repositories/in_memory_lesson_repository.dart';
import 'package:bilimyol_mobile/domain/entities/lesson.dart';
import 'package:bilimyol_mobile/domain/entities/question.dart';
import 'package:bilimyol_mobile/features/lesson/interactive_lesson_screen.dart';
import 'package:bilimyol_mobile/features/lesson/math_function_graph_widget.dart';
import 'package:bilimyol_mobile/features/lesson/physics_lab_widget.dart';

class _SingleLessonRepository extends InMemoryLessonRepository {
  _SingleLessonRepository(this.lesson);
  final Lesson lesson;

  @override
  Future<Lesson?> getLessonById(String lessonId) async {
    if (lessonId == lesson.id) return lesson;
    return super.getLessonById(lessonId);
  }
}

void main() {
  setUpAll(() {
    GoogleFonts.config.allowRuntimeFetching = false;
  });

  setUp(() {
    SharedPreferences.setMockInitialValues({});
  });

  group('WS3 #7 LaTeX MathText rendering', () {
    test('parseMathTextSegments splits inline, display, and standalone \\frac/\\sqrt', () {
      final plain = parseMathTextSegments('Oddiy matn va 100 so‘m.');
      expect(plain, hasLength(1));
      expect(plain.first.kind, MathSegmentKind.text);

      final inline = parseMathTextSegments(
        r'Energiya $E_k = \frac{1}{2}mv^2$ ga teng.',
      );
      expect(
        inline.where((s) => s.kind == MathSegmentKind.inlineMath),
        hasLength(1),
      );
      expect(
        inline.firstWhere((s) => s.kind == MathSegmentKind.inlineMath).value,
        r'E_k = \frac{1}{2}mv^2',
      );

      final block = parseMathTextSegments(
        r'Formula: $$\frac{1000\text{ m}}{3600\text{ s}}$$',
      );
      expect(
        block.where((s) => s.kind == MathSegmentKind.blockMath),
        hasLength(1),
      );

      final standalone = parseMathTextSegments(
        r'Tezlik \frac{1000\text{ m}}{3600\text{ s}} va \sqrt{v_0^2 + 2as}',
      );
      final mathSegs = standalone
          .where((s) => s.kind != MathSegmentKind.text)
          .toList();
      expect(mathSegs, hasLength(2));
      expect(mathSegs[0].value, r'\frac{1000\text{ m}}{3600\text{ s}}');
      expect(mathSegs[1].value, r'\sqrt{v_0^2 + 2as}');
    });

    testWidgets(
      'MathText renders flutter_math_fork Math widgets and falls back gracefully on invalid LaTeX',
      (tester) async {
        await tester.pumpWidget(
          MaterialApp(
            theme: AppTheme.lightTheme,
            home: const Scaffold(
              body: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  MathText(r'Kinetik energiya $E_k = \frac{1}{2}mv^2$'),
                  MathText(r'$$\frac{1000\text{ m}}{3600\text{ s}}$$'),
                  MathText(r'Ildiz: \sqrt{16}'),
                  MathText(r'Xato formula: $\frac{1$'),
                ],
              ),
            ),
          ),
        );
        await tester.pumpAndSettle();

        expect(find.byType(Math), findsAtLeastNWidgets(3));
        expect(find.textContaining(r'\frac{1'), findsOneWidget);
        expect(tester.takeException(), isNull);
      },
    );

    testWidgets(
      'PhysicsVirtualLabWidget renders lab.formulaLatex using MathText / Math',
      (tester) async {
        final lesson = physicsLessons['lesson_phys_01_02']!;
        final lab = lesson.steps
            .firstWhere((s) => s.physicsLab != null)
            .physicsLab!;

        await tester.pumpWidget(
          MaterialApp(
            theme: AppTheme.lightTheme,
            home: Scaffold(
              body: SingleChildScrollView(
                child: PhysicsVirtualLabWidget(
                  lab: lab,
                  completed: false,
                  onCompleted: () {},
                  onReset: () {},
                ),
              ),
            ),
          ),
        );
        await tester.pumpAndSettle();

        expect(
          find.descendant(
            of: find.byKey(const ValueKey('physics_lab_formula_panel')),
            matching: find.byType(Math),
          ),
          findsAtLeastNWidgets(1),
        );
        expect(tester.takeException(), isNull);
      },
    );
  });

  group('WS3 #8 Dynamic MathFunctionGraphWidget', () {
    test('parseMathFunction evaluates linear, quadratic, and point-based data', () {
      final linear = parseMathFunction(
        const LessonVisualModelData(
          type: 'function_graph',
          functionExpr: 'y = 2x - 4',
        ),
      );
      expect(linear.evaluate(0), closeTo(-4, 1e-6));
      expect(linear.evaluate(2), closeTo(0, 1e-6));
      expect(linear.evaluate(4), closeTo(4, 1e-6));

      final negativeSlope = parseMathFunction(
        const LessonVisualModelData(
          type: 'function_graph',
          functionExpr: 'y = -3x + 6',
        ),
      );
      expect(negativeSlope.evaluate(0), closeTo(6, 1e-6));
      expect(negativeSlope.evaluate(2), closeTo(0, 1e-6));

      final quadratic = parseMathFunction(
        const LessonVisualModelData(
          type: 'function_graph',
          functionExpr: 'f(x) = x^2 - 4x + 1',
        ),
      );
      expect(quadratic.evaluate(3), closeTo(-2, 1e-6));
      expect(quadratic.evaluate(0), closeTo(1, 1e-6));

      final fromPoints = parseMathFunction(
        const LessonVisualModelData(
          type: 'function_graph',
          points: [
            {'x': 0, 'y': -4},
            {'x': 2, 'y': 0},
            {'x': 4, 'y': 4},
          ],
        ),
      );
      expect(fromPoints.evaluate(0), closeTo(-4, 1e-6));
      expect(fromPoints.evaluate(2), closeTo(0, 1e-6));
    });

    testWidgets(
      'MathFunctionGraphWidget plots y = 2x - 4 dynamically (not hardcoded 2x + 3)',
      (tester) async {
        await tester.pumpWidget(
          MaterialApp(
            theme: AppTheme.lightTheme,
            home: const Scaffold(
              body: MathFunctionGraphWidget(
                visualModelData: LessonVisualModelData(
                  type: 'function_graph',
                  functionExpr: 'y = 2x - 4',
                  points: [
                    {'x': 0, 'y': -4},
                    {'x': 2, 'y': 0},
                  ],
                ),
              ),
            ),
          ),
        );
        await tester.pumpAndSettle();

        expect(find.textContaining('2x - 4'), findsOneWidget);
        expect(find.text('f(2.0) = 0.0'), findsOneWidget);
        expect(find.text('f(2.0) = 7.0'), findsNothing);
        expect(tester.takeException(), isNull);
      },
    );
  });

  group('WS3 #10 RU AI-перевод badge & LessonScreen LaTeX/Graph wiring', () {
    testWidgets(
      'InteractiveLessonScreen renders AI-перевод badge in RU, MathText for formulas, and dynamic visualModelData graph',
      (tester) async {
        const testLesson = Lesson(
          id: 'lesson_ws3_test_math',
          courseId: 'course_math_01',
          skillId: 'skill_math_functions',
          title: 'Funksiya',
          titleRu: 'Функция y = 2x - 4',
          estimatedMinutes: 5,
          summary: 'Summary',
          summaryRu: 'Краткое описание',
          translationSource: 'ai',
          steps: [
            LessonStep(
              id: 's1',
              stepNumber: 1,
              type: LessonStepType.visualExample,
              title: 'Grafik',
              titleRu: 'График функции',
              content: r'Formula: $\frac{2x - 4}{1}$',
              contentRu: r'Формула: $\frac{2x - 4}{1}$',
              visualModelData: LessonVisualModelData(
                type: 'function_graph',
                functionExpr: 'y = 2x - 4',
              ),
            ),
          ],
          reinforcementExercise: Question(
            id: 'q_ws3_reinf',
            courseId: 'course_math_01',
            skillId: 'skill_math_functions',
            text: r'Hisoblang: $\frac{4}{2}$',
            textRu: r'Вычислите: $\frac{4}{2}$',
            options: [r'$\frac{2}{1}$', '4'],
            correctIndex: 0,
            difficulty: QuestionDifficulty.easy,
            explanation: r'$\frac{4}{2} = 2$',
          ),
        );

        final container = ProviderContainer(
          overrides: [
            lessonRepositoryProvider.overrideWithValue(
              _SingleLessonRepository(testLesson),
            ),
            courseRepositoryProvider.overrideWithValue(
              InMemoryCourseRepository(),
            ),
            learnerRepositoryProvider.overrideWithValue(
              InMemoryLearnerRepository(),
            ),
            initialAppSettingsProvider.overrideWithValue(
              const AppSettingsState(localeCode: 'ru'),
            ),
          ],
        );
        addTearDown(container.dispose);

        await container.read(courseStateNotifierProvider.notifier).init();
        await container
            .read(lessonSessionNotifierProvider.notifier)
            .startLesson(testLesson.id, uiLocale: 'ru');

        await tester.pumpWidget(
          UncontrolledProviderScope(
            container: container,
            child: MaterialApp(
              theme: AppTheme.lightTheme,
              locale: const Locale('ru'),
              supportedLocales: AppStrings.supportedLocales,
              localizationsDelegates: AppStrings.localizationsDelegates,
              home: const InteractiveLessonScreen(),
            ),
          ),
        );
        await tester.pumpAndSettle();

        expect(find.byKey(const Key('ai_translation_badge')), findsOneWidget);
        expect(find.text('AI-перевод'), findsOneWidget);
        expect(find.byType(Math), findsAtLeastNWidgets(1));
        expect(find.text('f(2.0) = 0.0'), findsOneWidget);
        expect(tester.takeException(), isNull);
      },
    );
  });
}
