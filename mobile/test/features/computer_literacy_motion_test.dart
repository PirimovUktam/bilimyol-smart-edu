import 'package:bilimyol_mobile/core/theme/app_semantic_colors.dart';
import 'package:bilimyol_mobile/features/lesson/computer_literacy_motion_widget.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  testWidgets('motion controls advance, pause, reset, and honor reduced motion', (tester) async {
    expect(computerMotionSequences, hasLength(9));
    await tester.pumpWidget(MaterialApp(
      theme: ThemeData(extensions: const [AppSemanticColors.light]),
      home: MediaQuery(
        data: const MediaQueryData(disableAnimations: true),
        child: const Scaffold(body: SingleChildScrollView(
          child: ComputerLiteracyMotionWidget(lessonId: 'lesson_computer_03_01'),
        )),
      ),
    ));
    final currentStep = find.byKey(const ValueKey('computer_boot_step'));
    expect(tester.widget<Text>(currentStep).data, contains('1/5. Quvvat beriladi'));
    final next = find.byKey(const ValueKey('computer_boot_next'));
    await tester.ensureVisible(next);
    await tester.tap(next);
    await tester.pump();
    expect(tester.widget<Text>(currentStep).data, contains('2/5. Asosiy qismlar tekshiriladi'));
    expect(tester.widget<AnimatedAlign>(find.byKey(const ValueKey('computer_boot_indicator'))).duration, Duration.zero);
    final play = find.byKey(const ValueKey('computer_boot_play'));
    expect(tester.widget<OutlinedButton>(play).onPressed, isNull);
    await tester.pump(const Duration(milliseconds: 2200));
    expect(tester.widget<Text>(currentStep).data, contains('2/5. Asosiy qismlar tekshiriladi'));
    await tester.tap(find.byKey(const ValueKey('computer_boot_reset')));
    await tester.pump();
    expect(tester.widget<Text>(currentStep).data, contains('1/5. Quvvat beriladi'));
  });

  testWidgets('auto-play advances and pauses when reduced motion is off', (tester) async {
    await tester.pumpWidget(MaterialApp(
      theme: ThemeData(extensions: const [AppSemanticColors.light]),
      home: const Scaffold(body: SingleChildScrollView(
        child: ComputerLiteracyMotionWidget(lessonId: 'lesson_computer_03_01'),
      )),
    ));
    final currentStep = find.byKey(const ValueKey('computer_boot_step'));
    final play = find.byKey(const ValueKey('computer_boot_play'));
    await tester.ensureVisible(play);
    await tester.tap(play);
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 2200));
    expect(tester.widget<Text>(currentStep).data, contains('2/5. Asosiy qismlar tekshiriladi'));
    await tester.tap(play);
    await tester.pump();
    await tester.pump(const Duration(seconds: 3));
    expect(tester.widget<Text>(currentStep).data, contains('2/5. Asosiy qismlar tekshiriladi'));
  });
}
