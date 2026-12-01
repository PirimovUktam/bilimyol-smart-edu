import 'package:bilimyol_mobile/app/app.dart';
import 'package:bilimyol_mobile/app/providers.dart';
import 'package:bilimyol_mobile/app/router.dart';
import 'package:bilimyol_mobile/core/notifications/native_notifications.dart';
import 'package:bilimyol_mobile/core/notifications/notification_target.dart';
import 'package:bilimyol_mobile/features/lesson/interactive_lesson_screen.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

import 'e2e_harness.dart';

class _NotificationTap extends ChangeNotifier implements NativeNotifications {
  @override
  NotificationTarget? pendingTarget;

  void tap(NotificationTarget target) {
    pendingTarget = target;
    notifyListeners();
  }

  @override
  void consume(NotificationTarget value) {
    if (pendingTarget == value) pendingTarget = null;
  }

  @override
  void refresh() {}

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

const logicReminder = NotificationTarget(
  id: 'reminder-1',
  recipient: 'account',
  courseId: 'course_logic',
  lessonId: 'lesson_logic_starter',
);

void main() {
  testWidgets('a tap from another course loads the exact notification lesson', (
    tester,
  ) async {
    final notifications = _NotificationTap();
    await pumpBilimYolApp(
      tester,
      initialDemoSession: true,
      initialRoute: '/courses',
      overrides: [nativeNotificationsProvider.overrideWithValue(notifications)],
    );
    await selectCourse(tester, 'Matematika');
    final container = ProviderScope.containerOf(
      tester.element(find.byType(BilimYolApp)),
    );
    expect(
      container.read(courseStateNotifierProvider).activeCourse?.id,
      isNot('course_logic'),
    );

    notifications.tap(logicReminder);
    await tester.pumpAndSettle();

    expect(
      container.read(courseStateNotifierProvider).activeCourse?.id,
      'course_logic',
    );
    expect(
      container.read(lessonSessionNotifierProvider).lesson?.id,
      'lesson_logic_starter',
    );
    expect(find.byType(InteractiveLessonScreen), findsOneWidget);
    expect(notifications.pendingTarget, isNull);
  });

  testWidgets('notification tapped before app mount opens its lesson', (
    tester,
  ) async {
    final notifications = _NotificationTap()..pendingTarget = logicReminder;
    await pumpBilimYolApp(
      tester,
      initialDemoSession: true,
      initialRoute: '/courses',
      overrides: [nativeNotificationsProvider.overrideWithValue(notifications)],
    );

    expect(appRouter.routeInformationProvider.value.uri.path, '/lesson');
    expect(find.byType(InteractiveLessonScreen), findsOneWidget);
    expect(notifications.pendingTarget, isNull);
  });
}
