import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:bilimyol_mobile/app/providers.dart';
import 'package:bilimyol_mobile/app/router.dart';
import 'package:bilimyol_mobile/core/auth/demo_session.dart';
import 'package:bilimyol_mobile/core/l10n/app_strings.dart';
import 'e2e_harness.dart';

void main() {
  for (final destination in ['register', 'login']) {
    testWidgets(
      'demo permits one lesson then opens /$destination from the gate',
      (tester) async {
        final recorder = await pumpBilimYolApp(
          tester,
          initialDemoSession: true,
          initialRoute: '/dashboard',
        );
        final container = ProviderScope.containerOf(
          tester.element(find.byType(MaterialApp)),
        );
        final session = container.read(lessonSessionNotifierProvider.notifier);
        await container
            .read(courseStateNotifierProvider.notifier)
            .selectCourse('course_computer_literacy_01');
        await session.startLesson('lesson_computer_00_01');
        appRouter.go('/lesson');
        await tester.pumpAndSettle();
        expect(
          container.read(lessonSessionNotifierProvider).lesson?.id,
          'lesson_computer_00_01',
        );

        await session.startLesson('lesson_computer_00_02');
        await tester.pumpAndSettle();
        expect(container.read(lessonSessionNotifierProvider).lesson, isNull);
        expect(find.text(AppStrings.uz.demoLessonGateTitle), findsOneWidget);

        await session.startLesson('lesson_computer_00_01');
        await tester.pumpAndSettle();
        expect(
          container.read(lessonSessionNotifierProvider).demoAccessRequired,
          isFalse,
        );
        expect(
          container.read(lessonSessionNotifierProvider).lesson?.id,
          'lesson_computer_00_01',
        );

        await session.startLesson('lesson_computer_00_02');
        await tester.pumpAndSettle();
        await tester.tap(
          find.text(
            destination == 'register'
                ? AppStrings.uz.demoLessonGateRegisterAction
                : AppStrings.uz.demoLessonGateLoginAction,
          ),
        );
        await tester.pumpAndSettle();
        expect(demoSessionActive.value, isFalse);
        expect(
          appRouter.routeInformationProvider.value.uri.path,
          '/$destination',
        );
        recorder.expectClean();
      },
    );
  }
}
