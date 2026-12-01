import 'package:bilimyol_mobile/core/notifications/notification_target.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  const lesson = {
    'notificationId': 'reminder-1',
    'recipient': '6ac6f02a-5230-4bcc-a91f-dc14c001be63',
    'kind': 'lesson',
    'courseId': 'course_logic',
    'lessonId': 'logic_lesson_1',
  };

  test(
    'a lesson notification opens the exact course and lesson for its recipient',
    () {
      final target = NotificationTarget.parse(lesson)!;
      expect(target.courseId, 'course_logic');
      expect(target.lessonId, 'logic_lesson_1');
      expect(target.belongsTo(lesson['recipient']), isTrue);
      expect(target.belongsTo(null), isFalse);
      expect(target.belongsTo('6ac6f02a-5230-4bcc-a91f-dc14c001be64'), isFalse);
    },
  );

  test('roadmap may target the current course or explicitly name one', () {
    final target = NotificationTarget.parse({...lesson, 'kind': 'roadmap'})!;
    expect(target.courseId, 'course_logic');
    expect(target.lessonId, isNull);
    expect(
      NotificationTarget.parse({
        ...lesson,
        'kind': 'roadmap',
        'courseId': null,
      })!.courseId,
      isNull,
    );
  });

  test('rejects custom paths, missing identifiers, and malformed targets', () {
    for (final overrides in <Map<String, dynamic>>[
      {'kind': 'profile'},
      {'kind': 'https://example.test'},
      {'lessonId': 'lesson/1'},
      {'lessonId': null},
      {'courseId': null},
      {'notificationId': 123},
      {'recipient': ''},
    ]) {
      expect(NotificationTarget.parse({...lesson, ...overrides}), isNull);
    }
  });
}
