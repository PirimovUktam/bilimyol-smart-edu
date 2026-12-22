import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:bilimyol_mobile/core/theme/app_semantic_colors.dart';
import 'package:bilimyol_mobile/data/datasources/computer_literacy_curriculum.dart';
import 'package:bilimyol_mobile/domain/entities/lesson.dart';
import 'package:bilimyol_mobile/features/lesson/computer_literacy_practice_widget.dart';
import 'package:bilimyol_mobile/features/lesson/computer_literacy_simulator_resolver.dart';

void main() {
  group('WS3 #16 Computer Literacy lessonId binding & _sources removal', () {
    test('no computer literacy lesson includes redundant _sources step', () {
      for (final lesson in computerLiteracyLessons.values) {
        expect(
          lesson.steps.any((step) => step.id.endsWith('_sources')),
          isFalse,
          reason: '${lesson.id} still contains redundant _sources step',
        );
        expect(
          lesson.steps.any((step) => step.title == 'Foydalanilgan manbalar'),
          isFalse,
          reason: '${lesson.id} still contains Foydalanilgan manbalar step',
        );
      }
    });

    test('every one of 50 teaching lessons maps explicitly by lessonId', () {
      expect(computerLiteracyTeachingLessonIds, hasLength(50));
      for (final lessonId in computerLiteracyTeachingLessonIds) {
        expect(
          computerSimulatorVariantByLessonId.containsKey(lessonId),
          isTrue,
          reason: 'Missing explicit lessonId simulator mapping for $lessonId',
        );
      }
    });

    testWidgets(
      'lessonId binds shortcuts simulator even when activity.task is translated/rewritten',
      (tester) async {
        var completed = 0;
        const translatedActivity = ComputerLessonActivity(
          kind: 'keyboard',
          goal: 'Проверьте сочетания клавиш.',
          instructions: ['Нажмите сочетания клавиш.'],
          task: 'Completely rewritten Russian text with zero Uzbek keywords.',
        );

        await tester.pumpWidget(
          MaterialApp(
            theme: ThemeData(extensions: const [AppSemanticColors.light]),
            home: Scaffold(
              body: ComputerLiteracyPracticeWidget(
                lessonId: 'lesson_computer_02_03',
                activity: translatedActivity,
                uiLocale: 'ru',
                onCompleted: () => completed++,
                onReset: () {},
              ),
            ),
          ),
        );

        expect(
          find.byKey(const ValueKey('computer_keyboard_save')),
          findsOneWidget,
        );
        expect(
          find.byKey(const ValueKey('computer_keyboard_lock')),
          findsOneWidget,
        );
        expect(
          find.byKey(const ValueKey('computer_keyboard_alt_tab')),
          findsOneWidget,
        );
        expect(completed, 0);
      },
    );

    testWidgets(
      'lessonId binds 5-expense spreadsheet SUM/AVERAGE simulator without task substrings',
      (tester) async {
        const translatedActivity = ComputerLessonActivity(
          kind: 'spreadsheet',
          goal: 'Вычислите сумму и среднее.',
          instructions: ['Введите 5 расходов.'],
          task: 'Calculate total and average for five entries in Russian.',
        );

        await tester.pumpWidget(
          MaterialApp(
            theme: ThemeData(extensions: const [AppSemanticColors.light]),
            home: Scaffold(
              body: ComputerLiteracyPracticeWidget(
                lessonId: 'lesson_computer_08_05',
                activity: translatedActivity,
                uiLocale: 'ru',
                onCompleted: () {},
                onReset: () {},
              ),
            ),
          ),
        );

        expect(find.text('SUM ni hisoblash'), findsOneWidget);
        expect(find.text('AVERAGE ni hisoblash'), findsOneWidget);
      },
    );
  });
}
