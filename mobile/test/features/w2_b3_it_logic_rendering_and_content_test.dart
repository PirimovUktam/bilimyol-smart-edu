import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:bilimyol_mobile/core/theme/app_theme.dart';
import 'package:bilimyol_mobile/core/widgets/learning_text_widget.dart';
import 'package:bilimyol_mobile/data/datasources/courses_data.dart';
import 'package:bilimyol_mobile/data/datasources/lessons_data.dart';
import 'package:bilimyol_mobile/data/datasources/questions_data.dart';
import 'package:bilimyol_mobile/data/datasources/roadmaps_data.dart';
import 'package:bilimyol_mobile/data/datasources/skills_data.dart';
import 'package:bilimyol_mobile/features/ai_tutor/yolchi_bubble.dart';

List<List<T>> _permutations<T>(List<T> items) {
  if (items.length <= 1) return [items];
  final result = <List<T>>[];
  for (var i = 0; i < items.length; i++) {
    final rest = [...items.sublist(0, i), ...items.sublist(i + 1)];
    for (final tail in _permutations(rest)) {
      result.add([items[i], ...tail]);
    }
  }
  return result;
}

void main() {
  group('W2-B3 — Mobile Code Block Rendering, Logic Proofs, Accuracy & Track Completion', () {
    testWidgets(
      'FIX-P0-07: LearningTextWidget renders fenced Python/HTML blocks with indentation, horizontal scroll, inline code, and zero raw backticks at 360x800 @ 2.0x',
      (tester) async {
        tester.view.physicalSize = const Size(360 * 3, 800 * 3);
        tester.view.devicePixelRatio = 3.0;
        addTearDown(() {
          tester.view.resetPhysicalSize();
          tester.view.resetDevicePixelRatio();
        });

        const sample = '''Quyidagi `for` sikli natijasini tekshiring:
```python
for i in range(3):
    if i % 2 == 0:
        print(i * 2)
```
Endi `<h1>` va `<p>` HTML misoli:
```html
<main>
  <h1>Salom, dunyo!</h1>
  <p>Bu mening birinchi sahifam.</p>
</main>
```''';

        await tester.pumpWidget(
          MaterialApp(
            theme: AppTheme.lightTheme,
            home: MediaQuery(
              data: const MediaQueryData(
                size: Size(360, 800),
                textScaler: TextScaler.linear(2.0),
              ),
              child: const Scaffold(
                body: SingleChildScrollView(
                  padding: EdgeInsets.all(16),
                  child: LearningTextWidget(text: sample),
                ),
              ),
            ),
          ),
        );
        await tester.pumpAndSettle();

        expect(tester.takeException(), isNull);
        expect(find.textContaining('```', findRichText: true), findsNothing);
        expect(find.textContaining('`', findRichText: true), findsNothing);
        expect(find.textContaining('    if i % 2 == 0:'), findsOneWidget);
        expect(find.textContaining('        print(i * 2)'), findsOneWidget);
        expect(find.textContaining('  <h1>Salom, dunyo!</h1>'), findsOneWidget);
        expect(find.byType(SingleChildScrollView), findsAtLeastNWidgets(2));
      },
    );

    testWidgets(
      'FIX-P0-07: YolchiBubble renders fenced Python code without raw backticks or overflow',
      (tester) async {
        await tester.pumpWidget(
          MaterialApp(
            theme: AppTheme.lightTheme,
            home: const Scaffold(
              body: SingleChildScrollView(
                child: YolchiBubble(
                  id: 'msg_code_1',
                  message: 'Misol kod:\n```python\nx = 5\nif x > 3:\n    print("Katta")\n```\nNatija: `Katta`.',
                  isYolchi: true,
                  time: '10:00',
                ),
              ),
            ),
          ),
        );
        await tester.pumpAndSettle();

        expect(tester.takeException(), isNull);
        expect(find.textContaining('```', findRichText: true), findsNothing);
        expect(find.textContaining('`', findRichText: true), findsNothing);
        expect(find.textContaining('    print("Katta")'), findsOneWidget);
      },
    );

    testWidgets(
      'FIX-P0-06 & FIX-P0-07: isCodeLikeContent detects Python/HTML/CSS without math false positives, handles CRLF/unclosed fences & wrongFeedback backticks',
      (tester) async {
        expect(isCodeLikeContent('def add(a, b):\n    return a + b'), isTrue);
        expect(isCodeLikeContent('import math'), isTrue);
        expect(isCodeLikeContent('from math import sqrt'), isTrue);
        expect(isCodeLikeContent('while count < 5:\n    count += 1'), isTrue);
        expect(isCodeLikeContent('elif score >= 60:'), isTrue);
        expect(isCodeLikeContent('a = 5 + 3\nb = 5 * 3\nc = 5 / 3'), isTrue);
        expect(isCodeLikeContent('<textarea rows="3">'), isTrue);
        expect(isCodeLikeContent(r'y = 2x - 4, \quad k < 0'), isFalse);
        expect(isCodeLikeContent('f(x) = 2x + 3'), isFalse);
        expect(isCodeLikeContent(r'\frac{x^2 - 9}{x - 3}'), isFalse);

        // Verify wrongFeedback with inline backticks and CRLF / unclosed fences render cleanly
        const crlfAndWrongFeedback =
            '`int("12")` satrni `12` butun soniga aylantiradi.\r\n```python\r\nfor i in range(2):\r\n    print(i)';
        await tester.pumpWidget(
          MaterialApp(
            theme: AppTheme.lightTheme,
            home: const Scaffold(
              body: SingleChildScrollView(
                child: LearningTextWidget(text: crlfAndWrongFeedback),
              ),
            ),
          ),
        );
        await tester.pumpAndSettle();
        expect(tester.takeException(), isNull);
        expect(find.textContaining('```', findRichText: true), findsNothing);
        expect(find.textContaining('`', findRichText: true), findsNothing);
        expect(find.textContaining('    print(i)'), findsOneWidget);

        // Confirm interactive_lesson_screen.dart wires wrongFeedback through LearningTextWidget
        final lessonScreenSrc =
            File('lib/features/lesson/interactive_lesson_screen.dart')
                .readAsStringSync();
        expect(
          RegExp(r'LearningTextWidget\(\s+text:\s*wrongFeedback').hasMatch(lessonScreenSrc),
          isTrue,
        );
      },
    );

    test('FIX-P0-06 & FIX-P0-07: IT lessons use multi-line fenced code blocks and zero formulaData', () {
      final itLessons = seedLessons.values.where((l) => l.courseId == 'course_it').toList();
      expect(itLessons.length, greaterThanOrEqualTo(6));

      for (final lesson in itLessons) {
        for (final step in lesson.steps) {
          expect(step.formulaData, isNull, reason: 'IT lesson ${lesson.id} must not use formulaData');
        }
      }

      final web01 = seedLessons['lesson_it_web_01']!;
      final webExample = web01.steps.firstWhere((s) => s.stepNumber == 2);
      expect(webExample.content, contains('```html'));
      expect(webExample.content, contains('<h1>'));

      final py01 = seedLessons['lesson_it_python_01']!;
      final pyExample = py01.steps.firstWhere((s) => s.stepNumber == 2);
      expect(pyExample.content, contains('```python'));
    });

    test('FIX-P0-09: Mobile q_logic_puz_04 has full stem and unique valid permutation', () {
      final q = placementQuestionsData['course_logic']!
          .firstWhere((item) => item.id == 'q_logic_puz_04');

      expect(q.text, contains('Uch do‘st'));
      expect(q.text, contains('Ali eng oldinda emas'));
      expect(q.text, contains('Ali eng oxirida ham emas'));
      expect(q.text, isNot(contains('Vali eng oxirida ham emas')));

      final perms = _permutations(['Ali', 'Vali', 'Olim']);
      final valid = perms.where((order) {
        final posAli = order.indexOf('Ali') + 1;
        final posVali = order.indexOf('Vali') + 1;
        final posOlim = order.indexOf('Olim') + 1;
        return posAli != 1 && posAli != 3 && posOlim > posVali;
      }).toList();

      expect(valid.length, 1);
      expect(valid.single.join(' – '), 'Vali – Ali – Olim');
      expect(q.options[q.correctIndex], 'Vali – Ali – Olim');
    });

    test('FIX-P1-11 & FIX-P1-22: >= 2 lessons per skill, unquoted ababab, zero teg’i/Teqlar, and clean IT/Logic tracks', () {
      final lessonsBySkill = <String, List<String>>{};
      for (final lesson in seedLessons.values) {
        lessonsBySkill.putIfAbsent(lesson.skillId, () => []).add(lesson.id);
      }

      for (final skill in seedSkills) {
        final mapped = lessonsBySkill[skill.id] ?? const [];
        expect(
          mapped.length,
          greaterThanOrEqualTo(2),
          reason: 'Mobile skill ${skill.id} has only ${mapped.length} mapped lessons',
        );
      }

      // Every course in seedCourses registers all seedLessons for that course
      for (final course in seedCourses) {
        final expectedIds = seedLessons.values
            .where((l) => l.courseId == course.id)
            .map((l) => l.id);
        for (final id in expectedIds) {
          expect(course.lessons, contains(id), reason: 'seedCourses ${course.id} missing $id');
        }
      }

      // Parallel track invariant preserved (FIX-P1-07)
      final itWebNode = seedRoadmapNodes['course_it']!.firstWhere((n) => n.id == 'node_it_web');
      final logicPatNode = seedRoadmapNodes['course_logic']!.firstWhere((n) => n.id == 'node_logic_patterns');
      expect(itWebNode.prerequisites, isEmpty);
      expect(logicPatNode.prerequisites, isEmpty);

      // q_it_py_02 unquoted stdout
      final py02 = placementQuestionsData['course_it']!.firstWhere((q) => q.id == 'q_it_py_02');
      expect(py02.options[py02.correctIndex], 'ababab');
      expect(py02.options.every((opt) => !opt.startsWith('"')), isTrue);

      // Zero "teg’i" / "Teqlar" typos in Dart datasources
      final qSrc = File('lib/data/datasources/questions_data.dart').readAsStringSync();
      final lSrc = File('lib/data/datasources/lessons_data.dart').readAsStringSync();
      expect(RegExp(r'\bteqlar\b', caseSensitive: false).hasMatch(qSrc + lSrc), isFalse);
      expect(RegExp(r"\bteg[’'`]i\b", caseSensitive: false).hasMatch(qSrc + lSrc), isFalse);
    });
  });
}
