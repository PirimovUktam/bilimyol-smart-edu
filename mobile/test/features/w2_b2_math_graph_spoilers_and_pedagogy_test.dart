import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_math_fork/flutter_math.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:bilimyol_mobile/core/widgets/math_formula_widget.dart';
import 'package:bilimyol_mobile/data/datasources/lessons_data.dart';
import 'package:bilimyol_mobile/data/datasources/questions_data.dart';
import 'package:bilimyol_mobile/data/datasources/skills_data.dart';
import 'package:bilimyol_mobile/domain/entities/question.dart';
import 'package:bilimyol_mobile/features/lesson/math_function_graph_widget.dart';

final List<MapEntry<String, RegExp>> _spoilerLatexPatterns = [
  MapEntry('arrow spoiler', RegExp(r'\\implies|\\Rightarrow|=>|->|→')),
  MapEntry('worked placeholder', RegExp(r'=\s*\?')),
  MapEntry('discriminant giveaway', RegExp(r'\bD\s*=\s*b\^2\s*-\s*4ac', caseSensitive: false)),
  MapEntry('vertex giveaway', RegExp(r'x_0\s*=\s*-\\frac\{b\}\{2a\}', caseSensitive: false)),
  MapEntry('numeric substitution f(n) =', RegExp(r'\b[fg]\(\s*-?\d+\s*\)\s*=')),
  MapEntry('chained function equation', RegExp(r'\b[fg]\(x\)\s*=\s*[^=]+=\s*-?\d+')),
  MapEntry('pre-set x-intercept 0 = kx + b', RegExp(r'^\s*0\s*=\s*[-+]?\d*x')),
  MapEntry('pre-set line intersection', RegExp(r'^\s*2x\s*\+\s*1\s*=\s*-x\s*\+\s*4\s*$')),
  MapEntry('identity expansion giveaway', RegExp(r'a\^2\s*\+\s*b\^2\s*=\s*\(a\s*\+\s*b\)\^2')),
];

void _assertCleanLatex(String? latex, String label) {
  if (latex == null || latex.isEmpty) return;
  for (final rule in _spoilerLatexPatterns) {
    expect(
      rule.value.hasMatch(latex),
      isFalse,
      reason: '$label leaked ${rule.key} in formulaLatex: "$latex"',
    );
  }
}

void main() {
  group('W2-B2 — Mobile Math Graph, Anti-Spoilers, TeX Rendering, Evaluators & Placement Parity', () {
    testWidgets('FIX-P0-04: MathFunctionGraphWidget renders y = 2x - 4 dynamically and survives 360x800 @ 2.0x', (tester) async {
      tester.view.physicalSize = const Size(360 * 3, 800 * 3);
      tester.view.devicePixelRatio = 3.0;
      addTearDown(() {
        tester.view.resetPhysicalSize();
        tester.view.resetDevicePixelRatio();
      });

      final lesson03 = seedLessons['lesson_math_functions_03']!;
      final graphStep = lesson03.steps.firstWhere(
        (s) => s.visualModelData?.type == 'function_graph',
      );
      expect(graphStep.visualModelData?.functionExpr, 'y = 2x - 4');

      await tester.pumpWidget(
        MaterialApp(
          home: MediaQuery(
            data: const MediaQueryData(
              size: Size(360, 800),
              textScaler: TextScaler.linear(2.0),
            ),
            child: Scaffold(
              body: SingleChildScrollView(
                padding: const EdgeInsets.all(16),
                child: MathFunctionGraphWidget(
                  functionExpr: graphStep.visualModelData?.functionExpr,
                  points: graphStep.visualModelData?.points,
                ),
              ),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(tester.takeException(), isNull);
      expect(find.textContaining('y = 2x - 4'), findsWidgets);
      expect(find.textContaining('2x + 3'), findsNothing);
      expect(find.textContaining('(0, -4)'), findsOneWidget);
      expect(find.textContaining('(2, 0)'), findsOneWidget);
      expect(find.byType(Slider), findsOneWidget);

      // Backward-compatible no-arg fallback preserved for existing unit tests
      await tester.pumpWidget(
        const MaterialApp(
          home: Scaffold(
            body: MathFunctionGraphWidget(),
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('f(2.0) = 7.0'), findsOneWidget);

      // Fractional slopes, horizontal lines, steep slopes, and non-linear safety
      expect(parseLinearFunctionExpr(functionExpr: 'y = x/2 - 1').evaluate(0), -1.0);
      expect(parseLinearFunctionExpr(functionExpr: 'y = x/2 - 1').evaluate(2), 0.0);
      expect(parseLinearFunctionExpr(functionExpr: 'y = 1/2x + 3').evaluate(1), 3.5);
      expect(parseLinearFunctionExpr(functionExpr: 'y = (1/2)x - 1/4').evaluate(1), 0.25);
      expect(parseLinearFunctionExpr(functionExpr: 'y = -4').evaluate(3), -4.0);
      expect(parseLinearFunctionExpr(functionExpr: 'y = 10x - 20').evaluate(2), 0.0);
      expect(parseLinearFunctionExpr(functionExpr: 'y = x^2 - 4').displayExpr, 'f(x) = 2x + 3');

      await tester.pumpWidget(
        const MaterialApp(
          home: MediaQuery(
            data: MediaQueryData(
              size: Size(360, 800),
              textScaler: TextScaler.linear(2.0),
            ),
            child: Scaffold(
              body: SingleChildScrollView(
                child: Column(
                  children: [
                    MathFunctionGraphWidget(functionExpr: 'y = x/2 - 1'),
                    MathFunctionGraphWidget(functionExpr: 'y = 10x - 20'),
                    MathFunctionGraphWidget(functionExpr: 'y = -4'),
                  ],
                ),
              ),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
      expect(find.textContaining('y = x/2 - 1'), findsOneWidget);
      expect(find.textContaining('(0, -20)'), findsOneWidget);
    });

    test('FIX-P0-04 & FIX-P1-10: InteractiveLessonScreen wires visualModelData, MathFormulaWidget, and subject-neutral text_input hints', () {
      final lessonScreenSource = File('lib/features/lesson/interactive_lesson_screen.dart').readAsStringSync();
      expect(lessonScreenSource, contains('functionExpr: currentStep.visualModelData?.functionExpr'));
      expect(lessonScreenSource, contains('MathFormulaWidget('));
      expect(lessonScreenSource, contains('question.formulaLatex'));
      expect(lessonScreenSource, contains("lesson.courseId == 'course_eng_01'"));

      final placementSource = File('lib/features/placement/placement_test_screen.dart').readAsStringSync();
      expect(placementSource, contains('MathFormulaWidget('));

      final reinfSource = File('lib/features/reinforcement/reinforcement_sheet.dart').readAsStringSync();
      expect(reinfSource, contains('MathFormulaWidget('));
    });

    test('FIX-P0-05: seedLessons and placementQuestionsData contain zero formulaLatex or worked-example spoilers', () {
      for (final lesson in seedLessons.values) {
        for (final step in lesson.steps) {
          _assertCleanLatex(
            step.interactiveQuestion?.formulaLatex,
            'lesson ${lesson.id} step ${step.id}',
          );
        }
        _assertCleanLatex(
          lesson.reinforcementExercise.formulaLatex,
          'lesson ${lesson.id} reinforcement',
        );
        _assertCleanLatex(
          lesson.alternateExercise?.formulaLatex,
          'lesson ${lesson.id} alternate',
        );
      }

      for (final entry in placementQuestionsData.entries) {
        for (final q in entry.value) {
          _assertCleanLatex(q.formulaLatex, 'placement ${entry.key}:${q.id}');
        }
      }

      final lesson01Graph = seedLessons['lesson_math_functions_01']!.steps.firstWhere(
        (s) => s.visualModelData?.type == 'function_graph',
      );
      final leakedFour = (lesson01Graph.visualModelData?.points ?? []).any(
        (pt) => pt['x'] == 4 || pt['y'] == 11,
      );
      expect(leakedFour, isFalse);

      final graph03 = placementQuestionsData['course_math_01']!.firstWhere(
        (q) => q.id == 'q_math_graph_03',
      );
      expect(graph03.formulaLatex, isNull);
    });

    testWidgets('FIX-P1-10: MathFormulaWidget renders fractions and piecewise cases via flutter_math_fork without raw TeX leak', (tester) async {
      await tester.pumpWidget(
        const MaterialApp(
          home: Scaffold(
            body: Column(
              children: [
                MathFormulaWidget(latex: r'\frac{x^2 - 9}{x - 3}'),
                MathFormulaWidget(latex: r'\begin{cases} x + y = 10 \\ x - y = 4 \end{cases}'),
              ],
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(tester.takeException(), isNull);
      expect(find.byType(Math), findsNWidgets(2));
      expect(find.text(r'\frac{x^2 - 9}{x - 3}'), findsNothing);
      expect(find.textContaining(r'\begin{cases}'), findsNothing);
    });

    test('FIX-P1-10: Question.isTextAnswerCorrect supports numeric and code_exact evaluation modes + active recall items', () {
      const numericQ = Question(
        id: 'q_num',
        courseId: 'course_math_01',
        skillId: 'skill_math_equations',
        evaluationMode: 'numeric',
        mode: QuestionMode.textInput,
        text: 'Solve x',
        acceptedAnswers: ['-4', 'x = -4'],
        difficulty: QuestionDifficulty.medium,
        explanation: 'x = -4',
      );

      expect(numericQ.isTextAnswerCorrect('-4'), isTrue);
      expect(numericQ.isTextAnswerCorrect('−4'), isTrue);
      expect(numericQ.isTextAnswerCorrect(' -4.0 '), isTrue);
      expect(numericQ.isTextAnswerCorrect('x = -4'), isTrue);
      expect(numericQ.isTextAnswerCorrect('x=−4'), isTrue);
      expect(numericQ.isTextAnswerCorrect('4'), isFalse);
      expect(numericQ.isTextAnswerCorrect('1/0'), isFalse);

      expect(normalizeNumericAnswer('-0'), '0');
      expect(normalizeNumericAnswer('-0.00'), '0');
      expect(normalizeNumericAnswer('0/5'), '0');
      expect(normalizeNumericAnswer('-0/5'), '0');
      expect(normalizeNumericAnswer('-1/10000000000'), '0');
      expect(normalizeNumericAnswer('x = +4.0'), '4');
      expect(normalizeNumericAnswer('-1/2'), '-0.5');

      const codeQ = Question(
        id: 'q_code',
        courseId: 'course_it',
        skillId: 'skill_it_python',
        evaluationMode: 'code_exact',
        mode: QuestionMode.textInput,
        text: 'Python boolean?',
        acceptedAnswers: ['True'],
        difficulty: QuestionDifficulty.medium,
        explanation: 'True',
      );

      expect(codeQ.isTextAnswerCorrect('True'), isTrue);
      expect(codeQ.isTextAnswerCorrect('  True  '), isTrue);
      expect(codeQ.isTextAnswerCorrect('true'), isFalse);

      const commaCodeQ = Question(
        id: 'q_code_comma',
        courseId: 'course_it',
        skillId: 'skill_it_python',
        evaluationMode: 'code_exact',
        mode: QuestionMode.textInput,
        text: 'Sequence?',
        acceptedAnswers: ['0, 1, 2'],
        difficulty: QuestionDifficulty.medium,
        explanation: '0, 1, 2',
      );
      expect(commaCodeQ.isTextAnswerCorrect('0, 1, 2'), isTrue);
      expect(commaCodeQ.isTextAnswerCorrect('0 1 2'), isFalse);

      // PR #24 retired course_it; PR #9 replaced course_logic with the 12-lesson multiple-choice Logic track.
      expect(seedLessons.values.where((l) => l.courseId == 'course_it'), isEmpty);
      for (final courseId in ['course_math_01']) {
        final lessons = seedLessons.values.where((l) => l.courseId == courseId);
        final textItems = <Question>[];
        for (final l in lessons) {
          for (final s in l.steps) {
            if (s.interactiveQuestion?.mode == QuestionMode.textInput) {
              textItems.add(s.interactiveQuestion!);
            }
          }
          if (l.reinforcementExercise.mode == QuestionMode.textInput) {
            textItems.add(l.reinforcementExercise);
          }
        }
        expect(textItems, isNotEmpty, reason: '$courseId must have >= 1 text_input active-recall item');
      }
    });

    test('FIX-P1-15: Every skill across all 4 courses has easy, medium, and hard items in placementQuestionsData', () {
      for (final skill in seedSkills) {
        final items = (placementQuestionsData[skill.courseId] ?? [])
            .where((q) => q.skillId == skill.id)
            .toList();
        final diffs = items.map((q) => q.difficulty).toSet();
        expect(diffs.contains(QuestionDifficulty.easy), isTrue, reason: '${skill.id} missing easy');
        expect(diffs.contains(QuestionDifficulty.medium), isTrue, reason: '${skill.id} missing medium');
        expect(diffs.contains(QuestionDifficulty.hard), isTrue, reason: '${skill.id} missing hard');
      }

      // PR #24 retired course_it placement bank.
      expect(placementQuestionsData.containsKey('course_it'), isFalse);
      expect(placementQuestionsData['course_math_01']!.length, 21);
      expect(placementQuestionsData['course_logic'], isNotEmpty);
    });
  });
}
