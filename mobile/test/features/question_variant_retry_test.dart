import 'package:bilimyol_mobile/app/providers.dart';
import 'package:bilimyol_mobile/core/storage/local_storage_service.dart';
import 'package:bilimyol_mobile/data/datasources/lessons_data.dart';
import 'package:bilimyol_mobile/data/datasources/physics_curriculum.dart';
import 'package:bilimyol_mobile/data/repositories/in_memory_learner_repository.dart';
import 'package:bilimyol_mobile/domain/repositories/i_learner_repository.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

class _CountingLearnerRepo extends InMemoryLearnerRepository {
  int variantCallCount = 0;
  final List<String> seenRequestKeys = [];

  _CountingLearnerRepo({super.storage});

  @override
  Future<RequestQuestionVariantResult> requestQuestionVariant({
    required String lessonId,
    required String baseQuestionId,
    required String requestKey,
    String? courseId,
    String? skillId,
  }) async {
    variantCallCount++;
    seenRequestKeys.add(requestKey);
    await Future<void>.delayed(const Duration(milliseconds: 20));
    return super.requestQuestionVariant(
      lessonId: lessonId,
      baseQuestionId: baseQuestionId,
      requestKey: requestKey,
      courseId: courseId,
      skillId: skillId,
    );
  }
}

ProviderContainer _makeContainer({
  required InMemoryLearnerRepository repo,
  LocalStorageService? storage,
}) {
  return ProviderContainer(
    overrides: [
      learnerRepositoryProvider.overrideWithValue(repo),
      if (storage != null)
        localStorageServiceProvider.overrideWithValue(storage),
    ],
  );
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  test(
    'T1 Math: wrong answer blocks resubmit, issues parametric variant, preserves skill/difficulty, and solves independently',
    () async {
      final storage = LocalStorageService();
      final repo = InMemoryLearnerRepository(storage: storage);
      final container = _makeContainer(repo: repo, storage: storage);
      addTearDown(container.dispose);

      const lessonId = 'lesson_math_equations_01';
      final seedLesson = seedLessons[lessonId]!;
      final quizStepIdx = seedLesson.steps.indexWhere(
        (s) => s.interactiveQuestion?.id == 'q_demo_math_equations_01_quiz',
      );
      expect(quizStepIdx, greaterThanOrEqualTo(0));
      final baseQ = seedLesson.steps[quizStepIdx].interactiveQuestion!;
      final wrongIdx = (baseQ.correctIndex + 1) % baseQ.options.length;

      final notifier = container.read(lessonSessionNotifierProvider.notifier);
      await notifier.startLesson(lessonId);
      notifier.jumpToStep(quizStepIdx);
      notifier.selectOption(wrongIdx);
      await notifier.submitInteractiveQuiz();

      expect(
        container.read(lessonSessionNotifierProvider).answerResult?.isCorrect,
        isFalse,
      );

      // Attempting to re-select and resubmit the same old question is blocked
      notifier.selectOption(baseQ.correctIndex);
      expect(
        container.read(lessonSessionNotifierProvider).selectedOptionIndex,
        wrongIdx,
      );
      await notifier.submitInteractiveQuiz();
      expect(
        container.read(lessonSessionNotifierProvider).answerResult?.isCorrect,
        isFalse,
      );

      // Request new variant
      final issued = await notifier.retryWithNewVariant();
      expect(issued?.status, RequestQuestionVariantStatus.issued);
      final vq = issued!.question!;
      expect(issued.variant!.kind, 'parametric');
      expect(issued.variant!.templateId, 'math_linear_eq');
      expect(vq.id, isNot(baseQ.id));
      expect(vq.text, isNot(baseQ.text));
      expect(vq.skillId, seedLesson.skillId);
      expect(vq.difficulty, baseQ.difficulty);
      // Strict client sanitization
      expect(vq.correctIndex, -1);
      expect(vq.explanation, '');
      expect(vq.acceptedAnswers, isEmpty);

      // Independently solve ax + b = c -> x = (c - b) / a
      final match = RegExp(
        r'(\d+)x\s*\+\s*(\d+)\s*=\s*(\d+)',
      ).firstMatch(vq.text);
      expect(match, isNotNull);
      final a = int.parse(match!.group(1)!);
      final b = int.parse(match.group(2)!);
      final cVal = int.parse(match.group(3)!);
      final expectedX = ((cVal - b) ~/ a).toString();
      final correctIdx = vq.options.indexOf(expectedX);
      expect(correctIdx, greaterThanOrEqualTo(0));

      notifier.selectOption(correctIdx);
      await notifier.submitInteractiveQuiz();
      expect(
        container.read(lessonSessionNotifierProvider).answerResult?.isCorrect,
        isTrue,
      );
      expect(notifier.passedQuestionIds, contains(baseQ.id));
      expect(notifier.passedQuestionIds, contains(vq.id));
    },
  );

  test(
    'T2 Physics: wrong answer on q_phys_01_01_02 issues parametric SI distance variant and verifies independent solution',
    () async {
      final storage = LocalStorageService();
      final repo = InMemoryLearnerRepository(storage: storage);
      final container = _makeContainer(repo: repo, storage: storage);
      addTearDown(container.dispose);

      const lessonId = 'lesson_phys_01_01';
      final seedLesson = physicsLessons[lessonId]!;
      final quizStepIdx = seedLesson.steps.indexWhere(
        (s) => s.interactiveQuestion?.id == 'q_phys_01_01_02',
      );
      expect(quizStepIdx, greaterThanOrEqualTo(0));
      final baseQ = seedLesson.steps[quizStepIdx].interactiveQuestion!;
      final wrongIdx = (baseQ.correctIndex + 1) % baseQ.options.length;

      final notifier = container.read(lessonSessionNotifierProvider.notifier);
      await notifier.startLesson(lessonId);
      // Mark any lab step before quiz completed so jumpToStep succeeds
      for (var i = 0; i < quizStepIdx; i++) {
        final step = seedLesson.steps[i];
        if (step.physicsLab != null || step.computerActivity != null) {
          notifier.markComputerActivityCompleted(step.id);
        }
      }
      notifier.jumpToStep(quizStepIdx);
      notifier.selectOption(wrongIdx);
      await notifier.submitInteractiveQuiz();

      expect(
        container.read(lessonSessionNotifierProvider).answerResult?.isCorrect,
        isFalse,
      );

      final issued = await notifier.retryWithNewVariant();
      expect(issued?.status, RequestQuestionVariantStatus.issued);
      final vq = issued!.question!;
      expect(issued.variant!.kind, 'parametric');
      expect(issued.variant!.templateId, 'phys_distance_si_kmh');
      expect(vq.id, isNot(baseQ.id));
      expect(vq.text, isNot(baseQ.text));
      expect(vq.skillId, seedLesson.skillId);
      expect(vq.difficulty, baseQ.difficulty);
      expect(vq.correctIndex, -1);
      expect(vq.explanation, '');

      final match = RegExp(
        r'(\d+)\s*km/soat.*?(\d+)\s*daqiqa',
      ).firstMatch(vq.text);
      expect(match, isNotNull);
      final vKmh = int.parse(match!.group(1)!);
      final tMin = int.parse(match.group(2)!);
      final expectedMeters = '${(vKmh * 1000 * tMin * 60) ~/ 3600} m';
      final correctIdx = vq.options.indexOf(expectedMeters);
      expect(correctIdx, greaterThanOrEqualTo(0));

      notifier.selectOption(correctIdx);
      await notifier.submitInteractiveQuiz();
      expect(
        container.read(lessonSessionNotifierProvider).answerResult?.isCorrect,
        isTrue,
      );
      expect(notifier.passedQuestionIds, contains(baseQ.id));
    },
  );

  test(
    'T3 English pool: wrong answer on lesson_eng_a1_u1_checkpoint issues pool sibling q_eng_a1_u1_cp_alt without keys',
    () async {
      final storage = LocalStorageService();
      final repo = InMemoryLearnerRepository(storage: storage);
      final container = _makeContainer(repo: repo, storage: storage);
      addTearDown(container.dispose);

      const lessonId = 'lesson_eng_a1_u1_checkpoint';
      final seedLesson = seedLessons[lessonId]!;
      final quizStepIdx = seedLesson.steps.indexWhere(
        (s) => s.interactiveQuestion?.id == 'q_eng_a1_u1_cp_main',
      );
      expect(quizStepIdx, greaterThanOrEqualTo(0));
      final baseQ = seedLesson.steps[quizStepIdx].interactiveQuestion!;
      final wrongIdx = (baseQ.correctIndex + 1) % baseQ.options.length;

      final notifier = container.read(lessonSessionNotifierProvider.notifier);
      await notifier.startLesson(lessonId);
      notifier.jumpToStep(quizStepIdx);
      notifier.selectOption(wrongIdx);
      await notifier.submitInteractiveQuiz();

      final issued = await notifier.retryWithNewVariant();
      expect(issued?.status, RequestQuestionVariantStatus.issued);
      final vq = issued!.question!;
      expect(issued.variant!.kind, 'pool');
      expect(
        vq.id == 'q_eng_a1_u1_cp_alt' ||
            vq.id == 'q_eng_a1_u1_cp_reinf' ||
            vq.id.startsWith('qv_ps_'),
        isTrue,
      );
      expect(vq.id, isNot(baseQ.id));
      expect(vq.text, isNot(baseQ.text));
      expect(vq.skillId, seedLesson.skillId);
      expect(vq.difficulty, baseQ.difficulty);
      expect(vq.cefrLevel, baseQ.cefrLevel);
      expect(vq.correctIndex, -1);
      expect(vq.explanation, '');
    },
  );

  test(
    'Reinforcement (reinf_*): wrong attempt issues dynamic variant and restores active_variant',
    () async {
      final storage = LocalStorageService();
      final repo = InMemoryLearnerRepository(storage: storage);
      const reinfNodeId = 'reinf_course_math_01_skill_math_equations';
      final seedLesson = seedLessons['lesson_math_equations_01']!;
      final baseReinf = seedLesson.reinforcementExercise;
      final wrongIdx = (baseReinf.correctIndex + 1) % baseReinf.options.length;

      final wrongRes = await repo.submitAnswerAttempt(
        courseId: 'course_math_01',
        skillId: 'skill_math_equations',
        lessonId: reinfNodeId,
        questionId: baseReinf.id,
        selectedIndex: wrongIdx,
        selectedAnswer: baseReinf.options[wrongIdx],
      );
      expect(wrongRes.isCorrect, isFalse);

      final issued = await repo.requestQuestionVariant(
        lessonId: reinfNodeId,
        baseQuestionId: baseReinf.id,
        requestKey: 'req_flutter_reinf_1',
        courseId: 'course_math_01',
        skillId: 'skill_math_equations',
      );
      expect(issued.status, RequestQuestionVariantStatus.issued);
      expect(issued.question!.id, isNot(baseReinf.id));
      expect(issued.question!.text, isNot(baseReinf.text));
      expect(issued.question!.correctIndex, -1);

      final state = await repo.getLessonVariantState(reinfNodeId);
      final match = state.where((s) => s.baseQuestionId == baseReinf.id).firstOrNull;
      expect(match?.state, LessonVariantStateKind.activeVariant);
    },
  );

  test(
    'T7 double-tap: concurrent retryWithNewVariant calls coalesce into 1 repo call and 1 requestKey',
    () async {
      final storage = LocalStorageService();
      final repo = _CountingLearnerRepo(storage: storage);
      final container = _makeContainer(repo: repo, storage: storage);
      addTearDown(container.dispose);

      const lessonId = 'lesson_math_equations_01';
      final seedLesson = seedLessons[lessonId]!;
      final quizStepIdx = seedLesson.steps.indexWhere(
        (s) => s.interactiveQuestion?.id == 'q_demo_math_equations_01_quiz',
      );
      final baseQ = seedLesson.steps[quizStepIdx].interactiveQuestion!;
      final wrongIdx = (baseQ.correctIndex + 1) % baseQ.options.length;

      final notifier = container.read(lessonSessionNotifierProvider.notifier);
      await notifier.startLesson(lessonId);
      notifier.jumpToStep(quizStepIdx);
      notifier.selectOption(wrongIdx);
      await notifier.submitInteractiveQuiz();

      final results = await Future.wait([
        notifier.retryWithNewVariant(),
        notifier.retryWithNewVariant(),
      ]);

      expect(repo.variantCallCount, 1);
      expect(repo.seenRequestKeys.length, 1);
      expect(results[0]?.status, RequestQuestionVariantStatus.issued);
      expect(results[1]?.status, RequestQuestionVariantStatus.issued);
      expect(results[0]?.question?.id, results[1]?.question?.id);
    },
  );

  test(
    'T8 refresh persistence: fresh repo/notifier restores active_variant and needs_variant blocks old resubmit',
    () async {
      final sharedStorage = LocalStorageService();
      final repo1 = InMemoryLearnerRepository(storage: sharedStorage);
      final c1 = _makeContainer(repo: repo1, storage: sharedStorage);
      addTearDown(c1.dispose);

      const lessonId = 'lesson_math_equations_01';
      final seedLesson = seedLessons[lessonId]!;
      final quizStepIdx = seedLesson.steps.indexWhere(
        (s) => s.interactiveQuestion?.id == 'q_demo_math_equations_01_quiz',
      );
      final baseQ = seedLesson.steps[quizStepIdx].interactiveQuestion!;
      final wrongIdx = (baseQ.correctIndex + 1) % baseQ.options.length;

      final n1 = c1.read(lessonSessionNotifierProvider.notifier);
      await n1.startLesson(lessonId);
      n1.jumpToStep(quizStepIdx);
      n1.selectOption(wrongIdx);
      await n1.submitInteractiveQuiz();

      // Reload BEFORE issuing a variant -> needs_variant gate active
      final repoNeeds = InMemoryLearnerRepository(storage: sharedStorage);
      final cNeeds = _makeContainer(repo: repoNeeds, storage: sharedStorage);
      addTearDown(cNeeds.dispose);
      final nNeeds = cNeeds.read(lessonSessionNotifierProvider.notifier);
      await nNeeds.startLesson(lessonId);
      nNeeds.jumpToStep(quizStepIdx);
      expect(
        cNeeds.read(lessonSessionNotifierProvider).needsVariantQuestionIds,
        contains(baseQ.id),
      );
      // Old option cannot be selected while needs_variant is active
      nNeeds.selectOption(baseQ.correctIndex);
      expect(
        cNeeds.read(lessonSessionNotifierProvider).selectedOptionIndex,
        isNull,
      );

      // Issue a variant, then reload again -> active_variant restored onto step
      final issued = await nNeeds.retryWithNewVariant();
      expect(issued?.status, RequestQuestionVariantStatus.issued);
      final issuedId = issued!.question!.id;

      final repoRestored = InMemoryLearnerRepository(storage: sharedStorage);
      final cRestored = _makeContainer(
        repo: repoRestored,
        storage: sharedStorage,
      );
      addTearDown(cRestored.dispose);
      final nRestored = cRestored.read(lessonSessionNotifierProvider.notifier);
      await nRestored.startLesson(lessonId);
      expect(
        cRestored
            .read(lessonSessionNotifierProvider)
            .lesson
            ?.steps[quizStepIdx]
            .interactiveQuestion
            ?.id,
        issuedId,
      );
    },
  );
}
