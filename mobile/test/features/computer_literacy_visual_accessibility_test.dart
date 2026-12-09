import 'package:bilimyol_mobile/core/theme/app_semantic_colors.dart';
import 'package:bilimyol_mobile/data/datasources/computer_literacy_curriculum.dart';
import 'package:bilimyol_mobile/features/lesson/computer_literacy_practice_widget.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  testWidgets('computer lesson visual exposes authored alt text to semantics', (
    tester,
  ) async {
    final lesson = computerLiteracyLessons['lesson_computer_00_01']!;
    final visual = lesson.steps
        .firstWhere((step) => step.computerVisual != null)
        .computerVisual!;

    expect(visual.altText, isNotEmpty);
    expect(visual.altText, contains(visual.title));

    final semantics = tester.ensureSemantics();
    await tester.pumpWidget(
      MaterialApp(
        theme: ThemeData(extensions: const [AppSemanticColors.light]),
        home: Scaffold(body: ComputerLiteracyVisualWidget(visual: visual)),
      ),
    );

    final visualNode = tester.getSemantics(
      find.byKey(const ValueKey('computer_literacy_visual_semantics')),
    );
    expect(visualNode.label, visual.altText);
    expect(visualNode.flagsCollection.isImage, isTrue);
    semantics.dispose();
  });
}
