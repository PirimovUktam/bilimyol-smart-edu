import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:bilimyol_mobile/app/providers.dart';
import 'package:bilimyol_mobile/data/datasources/computer_literacy_curriculum.dart';
import 'package:bilimyol_mobile/data/repositories/in_memory_course_repository.dart';
import 'package:bilimyol_mobile/data/repositories/in_memory_learner_repository.dart';
import 'package:bilimyol_mobile/data/repositories/in_memory_lesson_repository.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  setUp(() => SharedPreferences.setMockInitialValues({}));

  test('module checkpoint with no simulator completes and persists at 80%', () async {
    final learner = InMemoryLearnerRepository();
    final container = ProviderContainer(overrides: [
      learnerRepositoryProvider.overrideWithValue(learner),
      lessonRepositoryProvider.overrideWithValue(InMemoryLessonRepository()),
      courseRepositoryProvider.overrideWithValue(InMemoryCourseRepository()),
    ]);
    addTearDown(container.dispose);
    await container.read(learnerStateNotifierProvider.notifier).loadProfile();
    await container.read(courseStateNotifierProvider.notifier).init();
    await container.read(courseStateNotifierProvider.notifier).selectCourse(computerLiteracyCourseId);
    final session = container.read(lessonSessionNotifierProvider.notifier);
    const lessonId = 'lesson_computer_00_99';
    await session.startLesson(lessonId, uiLocale: 'uz');
    final lesson = container.read(lessonSessionNotifierProvider).lesson!;
    var questionIndex = 0;
    for (var index = 0; index < lesson.steps.length - 1; index++) {
      final step = lesson.steps[index];
      final question = step.interactiveQuestion;
      if (question != null) {
        // Leave one answer incorrect: four distinct correct answers meet 80%.
        final answer = questionIndex++ == 0
            ? (question.correctIndex + 1) % question.options.length
            : question.correctIndex;
        session.selectOption(answer);
        await session.submitInteractiveQuiz(uiLocale: 'uz');
      }
      await session.nextStep(uiLocale: 'uz');
    }
    await session.nextStep(uiLocale: 'uz');
    expect(container.read(lessonSessionNotifierProvider).isCompleted, isTrue);
    final profile = await learner.getProfile();
    expect(profile.completedLessonIds, contains(lessonId));
    expect(profile.completedNodeIds, contains('node_computer_00_checkpoint'));
    final reloaded = await InMemoryLearnerRepository().getProfile();
    expect(reloaded.completedLessonIds, contains(lessonId));
  });
}
