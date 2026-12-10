import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:bilimyol_mobile/core/auth/demo_session.dart';
import 'package:bilimyol_mobile/core/storage/local_storage_service.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  test('guest can start one lesson and only revisit that lesson', () {
    expect(
      canStartGuestDemoLesson(
        lessonId: 'first', startedLessonId: null,
      ),
      isTrue,
    );
    expect(
      canStartGuestDemoLesson(
        lessonId: 'any-first-choice', startedLessonId: null,
      ),
      isTrue,
    );
    expect(
      canStartGuestDemoLesson(
        lessonId: 'second', startedLessonId: 'first',
      ),
      isFalse,
    );
    expect(
      canStartGuestDemoLesson(
        lessonId: 'first', startedLessonId: 'first',
      ),
      isTrue,
    );
  });

  test('reservation persists across storage service instances', () async {
    SharedPreferences.setMockInitialValues({});
    final storage = await LocalStorageService.load();
    expect(await storage.reserveDemoLesson('first'), isTrue);
    expect(await storage.reserveDemoLesson('second'), isFalse);
    final reloaded = await LocalStorageService.load();
    expect(await reloaded.reserveDemoLesson('first'), isTrue);
    expect(await reloaded.reserveDemoLesson('second'), isFalse);
  });
}
