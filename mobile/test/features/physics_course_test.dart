import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:bilimyol_mobile/app/providers.dart';
import 'package:bilimyol_mobile/data/datasources/physics_curriculum.dart';
import 'package:bilimyol_mobile/data/repositories/in_memory_course_repository.dart';
import 'package:bilimyol_mobile/data/repositories/in_memory_learner_repository.dart';
import 'package:bilimyol_mobile/data/repositories/in_memory_lesson_repository.dart';
import 'package:bilimyol_mobile/data/repositories/supabase_lesson_repository.dart';
import 'package:bilimyol_mobile/domain/entities/course.dart';
import 'package:bilimyol_mobile/domain/entities/learning_path_node.dart';
import 'package:bilimyol_mobile/domain/entities/question.dart';
import 'package:bilimyol_mobile/features/lesson/interactive_lesson_screen.dart';
import 'package:bilimyol_mobile/features/lesson/physics_lab_widget.dart';
import 'package:bilimyol_mobile/features/lesson/reading_position.dart';
import 'package:bilimyol_mobile/features/roadmap/roadmap_screen.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  setUp(() => SharedPreferences.setMockInitialValues({}));

  test('physics curriculum has 8 modules, 42 virtual labs, 51 nodes, 17-step lessons, and 24-item multi-domain Mock Exam', () {
    expect(physicsCourse.id, physicsCourseId);
    expect(physicsCourse.subject, SubjectType.physics);
    expect(physicsTeachingLessonIds.length, 42);
    expect(physicsCourse.lessons.length, 51);
    expect(physicsCourse.skills.length, 8);
    expect(physicsSkills.length, 8);
    expect(physicsCourse.foundationLessonIds, [
      'lesson_phys_01_01',
      'lesson_phys_01_02',
      'lesson_phys_01_03',
    ]);
    expect(physicsLessons.keys.toSet(), physicsCourse.lessons.toSet());
    expect(physicsRoadmapNodes.length, 51);
    expect(physicsPlacementQuestions, hasLength(24));

    final simKinds = <String>{};
    for (final lessonId in physicsTeachingLessonIds) {
      final lesson = physicsLessons[lessonId]!;
      expect(lesson.courseId, physicsCourseId);
      expect(lesson.requiresMastery, isFalse);
      expect(lesson.steps, hasLength(17), reason: lessonId);

      // Step 10 must be visible Mustahkamlash mashqlari interactive step
      final reinfStep = lesson.steps[9];
      expect(reinfStep.stepNumber, 10, reason: lessonId);
      expect(
        reinfStep.title,
        startsWith('10. Mustahkamlash mashqlari'),
        reason: lessonId,
      );
      expect(
        reinfStep.interactiveQuestion?.id,
        lesson.reinforcementExercise.id,
        reason: lessonId,
      );

      final visuals = lesson.steps.where((s) => s.physicsVisual != null).toList();
      final labs = lesson.steps.where((s) => s.physicsLab != null).toList();
      final flashcards = lesson.steps.where((s) => (s.flashcards?.length ?? 0) == 3).toList();
      final questions = lesson.steps
          .map((s) => s.interactiveQuestion)
          .whereType<Question>()
          .toList();

      expect(visuals, hasLength(1), reason: lessonId);
      expect(labs, hasLength(1), reason: lessonId);
      expect(flashcards, hasLength(1), reason: lessonId);
      expect(questions, hasLength(6), reason: lessonId);
      simKinds.add(labs.single.physicsLab!.simKind);

      for (final q in questions) {
        expect(q.options, hasLength(4), reason: q.id);
        expect(q.correctIndex, inInclusiveRange(0, 3), reason: q.id);
        expect(q.mistakeFeedbackByOption.length, 3, reason: q.id);
        expect(q.skillDomain, lesson.moduleId, reason: q.id);
      }
    }
    expect(simKinds.length, 42);
    expect(simKinds, allPhysicsSimKindsDart.toSet());

    // Verify all 42 virtual lab models evaluate finite curves at default, min, and max bounds.
    for (final kind in allPhysicsSimKindsDart) {
      final sliders = getPhysicsSliders(kind);
      expect(sliders.length, greaterThanOrEqualTo(2), reason: kind);
      final defOut = evaluatePhysicsSimulationDart(kind, const {}, timeSeconds: 1.5);
      final minOut = evaluatePhysicsSimulationDart(
        kind,
        {for (final s in sliders) s.id: s.min},
        timeSeconds: 0,
      );
      final maxOut = evaluatePhysicsSimulationDart(
        kind,
        {for (final s in sliders) s.id: s.max},
        timeSeconds: 3.0,
      );
      for (final out in [defOut, minOut, maxOut]) {
        expect(out.readouts, isNotEmpty, reason: kind);
        expect(out.scene, isNotEmpty, reason: '$kind must expose non-empty scene parameters for _PhysicsApparatusPainter');
        for (final value in out.scene.values) {
          expect(value.isFinite, isTrue, reason: '$kind:scene');
        }
        for (final ro in out.readouts) {
          expect(ro.rawValue.isFinite, isTrue, reason: '$kind:${ro.symbol}');
        }
        expect(out.graph.points.length, greaterThanOrEqualTo(8), reason: kind);
        expect(out.graph.activePoint.dx.isFinite, isTrue, reason: kind);
        expect(out.graph.activePoint.dy.isFinite, isTrue, reason: kind);
      }
    }

    final checkpoints = physicsRoadmapNodes
        .where((n) => n.nodeKind == LearningNodeKind.unitCheckpoint)
        .toList();
    final finalMock = physicsRoadmapNodes
        .where((n) => n.nodeKind == LearningNodeKind.levelAssessment)
        .toList();
    expect(checkpoints, hasLength(8));
    expect(finalMock, hasLength(1));
    expect(finalMock.single.targetLessonId, 'lesson_phys_09_01');

    final mockLesson = physicsLessons['lesson_phys_09_01']!;
    final mockQuestions = mockLesson.steps
        .map((s) => s.interactiveQuestion)
        .whereType<Question>()
        .toList();
    expect(mockQuestions, hasLength(24));
    for (var m = 1; m <= 8; m++) {
      final dom = 'phys_m0$m';
      expect(
        mockQuestions.where((q) => q.skillDomain == dom),
        hasLength(3),
        reason: dom,
      );
    }

    for (final (idx, node) in physicsRoadmapNodes.indexed) {
      expect(node.requiredScore, 80);
      if (idx == 0) {
        expect(node.prerequisites, isEmpty);
      } else {
        expect(node.prerequisites, [physicsRoadmapNodes[idx - 1].id]);
      }
    }
  });

  testWidgets('PhysicsVisualDiagramWidget and PhysicsVirtualLabWidget paint apparatus across all 42 labs and enforce experiment lifecycle', (tester) async {
    // Verify custom apparatus painter renders cleanly across ALL 42 teaching lessons
    for (final lessonId in physicsTeachingLessonIds) {
      final l = physicsLessons[lessonId]!;
      final vis = l.steps.firstWhere((s) => s.physicsVisual != null).physicsVisual!;
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: SingleChildScrollView(
              child: PhysicsVisualDiagramWidget(visual: vis),
            ),
          ),
        ),
      );
      expect(
        find.byKey(const ValueKey('physics_visual_apparatus_canvas')),
        findsOneWidget,
        reason: lessonId,
      );
      expect(tester.takeException(), isNull, reason: lessonId);
    }

    final lesson = physicsLessons['lesson_phys_01_01']!;
    final visual = lesson.steps.firstWhere((s) => s.physicsVisual != null).physicsVisual!;
    final lab = lesson.steps.firstWhere((s) => s.physicsLab != null).physicsLab!;

    var completed = false;
    var resetCount = 0;

    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: StatefulBuilder(
            builder: (context, setState) => SingleChildScrollView(
              child: Column(
                children: [
                  PhysicsVisualDiagramWidget(visual: visual),
                  PhysicsVirtualLabWidget(
                    lab: lab,
                    completed: completed,
                    onCompleted: () => setState(() => completed = true),
                    onReset: () => setState(() {
                      completed = false;
                      resetCount++;
                    }),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );

    expect(find.text(visual.title), findsOneWidget);
    expect(find.text(lab.title), findsOneWidget);
    expect(find.byKey(const ValueKey('physics_lab_apparatus_canvas')), findsOneWidget);
    expect(find.byKey(const ValueKey('physics_lab_formula_panel')), findsOneWidget);
    expect(find.byKey(const ValueKey('physics_lab_instructions_panel')), findsOneWidget);

    // Before selecting prediction, complete button is gated.
    final completeFinder = find.byKey(const ValueKey('physics_lab_complete_button'));
    await tester.ensureVisible(completeFinder);
    await tester.tap(completeFinder);
    await tester.pump();
    expect(completed, isFalse);

    // Select prediction hypothesis #0 — still gated until learner interacts with experiment!
    final pred0 = find.byKey(const ValueKey('physics_prediction_0'));
    await tester.ensureVisible(pred0);
    await tester.tap(pred0);
    await tester.pump();
    await tester.ensureVisible(completeFinder);
    await tester.tap(completeFinder);
    await tester.pump();
    expect(completed, isFalse);

    // Record a trial measurement (or adjust slider / play).
    final recordBtn = find.byKey(const ValueKey('physics_lab_record_button'));
    await tester.ensureVisible(recordBtn);
    await tester.tap(recordBtn);
    await tester.pump();
    expect(find.textContaining('1 ta o‘lchov'), findsOneWidget);

    // Confirm experiment conclusion.
    await tester.ensureVisible(completeFinder);
    await tester.tap(completeFinder);
    await tester.pump();
    expect(completed, isTrue);

    // Reset resets state and triggers onReset.
    final resetBtn = find.byKey(const ValueKey('physics_lab_reset_button'));
    await tester.ensureVisible(resetBtn);
    await tester.tap(resetBtn);
    await tester.pump();
    expect(completed, isFalse);
    expect(resetCount, 1);
  });

  test('physics lesson gates virtual lab step, enforces 80% threshold (5/6), and completes 24-item A+ Final Mock (20/24)', () async {
    final learner = InMemoryLearnerRepository();
    final container = ProviderContainer(overrides: [
      learnerRepositoryProvider.overrideWithValue(learner),
      lessonRepositoryProvider.overrideWithValue(InMemoryLessonRepository()),
      courseRepositoryProvider.overrideWithValue(InMemoryCourseRepository()),
    ]);
    addTearDown(container.dispose);

    await container.read(learnerStateNotifierProvider.notifier).loadProfile();
    await container.read(courseStateNotifierProvider.notifier).init();
    await container.read(courseStateNotifierProvider.notifier).selectCourse(physicsCourseId);
    expect(
      await InMemoryCourseRepository().getPlacementQuestions(physicsCourseId),
      hasLength(24),
    );

    final session = container.read(lessonSessionNotifierProvider.notifier);
    await session.startLesson('lesson_phys_01_01', uiLocale: 'uz');
    final lesson = container.read(lessonSessionNotifierProvider).lesson!;

    var questionIdx = 0;
    for (var i = 0; i < lesson.steps.length - 1; i++) {
      final step = lesson.steps[i];
      if (step.physicsLab != null) {
        // Advancing before completing virtual lab must be blocked!
        await session.nextStep(uiLocale: 'uz');
        expect(container.read(lessonSessionNotifierProvider).currentStepIndex, i);
        expect(container.read(lessonSessionNotifierProvider).answerError, isNotNull);
        session.markComputerActivityCompleted(step.id);
      }
      if (step.interactiveQuestion != null) {
        final q = step.interactiveQuestion!;
        // Answer 5 out of 6 right (83.3% >= 80%).
        final choice = questionIdx++ == 0 ? (q.correctIndex + 1) % 4 : q.correctIndex;
        session.selectOption(choice);
        await session.submitInteractiveQuiz(uiLocale: 'uz');
      }
      await session.nextStep(uiLocale: 'uz');
    }
    await session.nextStep(uiLocale: 'uz');
    expect(container.read(lessonSessionNotifierProvider).isCompleted, isTrue);

    final profile = await learner.getProfile();
    expect(profile.completedLessonIds, contains('lesson_phys_01_01'));
    expect(profile.completedNodeIds, contains('node_phys_01_01'));

    // Also verify 24-question multi-domain Final Mock Exam (lesson_phys_09_01) completes at >=80% (20/24 = 83.3%).
    await session.startLesson('lesson_phys_09_01', uiLocale: 'uz');
    final mockLesson = container.read(lessonSessionNotifierProvider).lesson!;
    var mockQ = 0;
    for (var i = 0; i < mockLesson.steps.length - 1; i++) {
      final q = mockLesson.steps[i].interactiveQuestion;
      if (q != null) {
        final choice = mockQ++ < 4 ? (q.correctIndex + 1) % 4 : q.correctIndex;
        session.selectOption(choice);
        await session.submitInteractiveQuiz(uiLocale: 'uz');
      }
      await session.nextStep(uiLocale: 'uz');
    }
    await session.nextStep(uiLocale: 'uz');
    expect(container.read(lessonSessionNotifierProvider).isCompleted, isTrue);
    expect((await learner.getProfile()).completedLessonIds, contains('lesson_phys_09_01'));
  });

  testWidgets('InteractiveLessonScreen renders certificate grade band and 8-module domain breakdown on Final Mock Exam', (tester) async {
    final learner = InMemoryLearnerRepository();
    final container = ProviderContainer(overrides: [
      learnerRepositoryProvider.overrideWithValue(learner),
      lessonRepositoryProvider.overrideWithValue(InMemoryLessonRepository()),
      courseRepositoryProvider.overrideWithValue(InMemoryCourseRepository()),
    ]);
    addTearDown(container.dispose);

    await container.read(learnerStateNotifierProvider.notifier).loadProfile();
    await container.read(courseStateNotifierProvider.notifier).init();
    await container.read(courseStateNotifierProvider.notifier).selectCourse(physicsCourseId);

    final session = container.read(lessonSessionNotifierProvider.notifier);
    await session.startLesson('lesson_phys_09_01', uiLocale: 'uz');
    final mockLesson = container.read(lessonSessionNotifierProvider).lesson!;

    // Jump straight to final Error Analysis step
    session.jumpToStep(mockLesson.steps.length - 1, uiLocale: 'uz');

    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: container,
        child: const MaterialApp(
          home: InteractiveLessonScreen(),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.byKey(const ValueKey('physics_error_analysis_card')), findsOneWidget);
    expect(find.byKey(const ValueKey('physics_certificate_band_card')), findsOneWidget);
    expect(find.byKey(const ValueKey('physics_domain_breakdown_card')), findsOneWidget);
    expect(find.textContaining('1-modul · Fizika asoslari'), findsOneWidget);
    expect(find.textContaining('8-modul · Kvant va yadro fizikasi'), findsOneWidget);

    // Also verify Step 10 visible Mustahkamlash mashqi badge + reading position clamp + Roadmap SRS Flashcard Hub
    await session.startLesson('lesson_phys_01_01', uiLocale: 'uz');
    final physLesson = container.read(lessonSessionNotifierProvider).lesson!;
    expect(LessonReadingPositionStore.clampStepIndex(physLesson, 9), 6);
    session.markComputerActivityCompleted(physLesson.steps[6].id);
    session.jumpToStep(9, uiLocale: 'uz');
    await tester.pumpAndSettle();
    expect(find.text('Mustahkamlash mashqi'), findsOneWidget);

    await tester.pumpWidget(
      UncontrolledProviderScope(
        container: container,
        child: const MaterialApp(
          home: RoadmapScreen(),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.byKey(const ValueKey('physics_srs_flashcard_hub')), findsOneWidget);
    expect(find.textContaining('126 ta flashcard'), findsOneWidget);
  });

  test('verifies Dart simulation edge cases, 10 new physics models, and SupabaseLessonRepository checkpoint/tier/domain hydration', () {
    final zeroCharge = evaluatePhysicsSimulationDart(
      'coulomb_electric_field',
      const {'q1': 0, 'q2': 5, 'distCm': 20},
    );
    expect(zeroCharge.readouts.firstWhere((r) => r.symbol == 'F').rawValue, 0);
    expect(zeroCharge.statusText, contains('F = 0 N'));

    final mirrorFocus = evaluatePhysicsSimulationDart(
      'spherical_mirror_lab',
      const {'radiusCm': 24, 'objDistCm': 12, 'objHeightCm': 4},
    );
    expect(mirrorFocus.scene['atFocus'], 1.0);
    expect(mirrorFocus.statusText, contains('parallel dasta'));
    final plate = evaluatePhysicsSimulationDart(
      'thin_lens_optics',
      const {'focalCm': 0, 'objDistCm': 20, 'objHeightCm': 4},
    );
    expect(plate.readouts.firstWhere((r) => r.symbol == 'D').rawValue, 0);
    expect(plate.readouts.firstWhere((r) => r.symbol == 'Γ').rawValue, 1);

    final kirch = evaluatePhysicsSimulationDart(
      'kirchhoff_networks',
      const {'E1': 20, 'E2': 6, 'R3': 4},
    );
    expect(kirch.readouts.firstWhere((r) => r.symbol == 'I₁').rawValue, closeTo(2.75, 1e-6));
    expect(kirch.readouts.firstWhere((r) => r.symbol == 'I₂').rawValue, closeTo(-0.5, 1e-6));
    expect(kirch.readouts.firstWhere((r) => r.symbol == 'I₃').rawValue, closeTo(2.25, 1e-6));

    final mirror = evaluatePhysicsSimulationDart(
      'spherical_mirror_lab',
      const {'radiusCm': 24, 'objDistCm': 36, 'objHeightCm': 4},
    );
    expect(mirror.readouts.firstWhere((r) => r.symbol == 'F').rawValue, closeTo(12, 1e-6));
    expect(mirror.readouts.firstWhere((r) => r.symbol == 'f').rawValue, closeTo(18, 1e-6));

    final reactor = evaluatePhysicsSimulationDart(
      'nuclear_fission_fusion',
      const {'rodPct': 50, 'fuelMassG': 2.35, 'generations': 6},
    );
    expect(reactor.readouts.firstWhere((r) => r.symbol == 'k').rawValue, closeTo(1.0, 1e-6));
    expect(reactor.readouts.firstWhere((r) => r.symbol == 'E_to‘l').rawValue, closeTo(192, 1e-3));

    final damp = evaluatePhysicsSimulationDart(
      'resonance_damping',
      const {'omega0': 2, 'omega': 1, 'beta': 3},
    );
    final aCur = damp.readouts.firstWhere((r) => r.symbol == 'A(ω)').rawValue;
    final aRez = damp.readouts.firstWhere((r) => r.symbol == 'A_rez').rawValue;
    expect(aCur, lessThanOrEqualTo(aRez + 1e-9));

    final rel = evaluatePhysicsSimulationDart(
      'relativistic_energy',
      const {'beta': 0.98, 'E0': 10},
    );
    expect(rel.graph.xMax, closeTo(0.98, 1e-6));
    expect(rel.graph.activePoint.dx, closeTo(0.98, 1e-6));

    final cpNode = SupabaseLessonRepository.parseRoadmapNode({
      'id': 'node_phys_01_checkpoint',
      'course_id': 'course_physics_01',
      'skill_id': 'skill_phys_01',
      'title': '1-modul sinovi: o‘lchash va ko‘chish',
      'description': 'To‘g‘ri chiziqli harakat bo‘yicha 80% mezonli nazorat.',
      'node_kind': 'unit_checkpoint',
      'is_checkpoint': true,
      'required_score': 80,
      'target_lesson_id': 'lesson_phys_01_99',
      'order_index': 50,
    });
    expect(cpNode.nodeKind, LearningNodeKind.unitCheckpoint);
    expect(cpNode.isCheckpoint, isTrue);
    expect(cpNode.title, contains('o‘lchash va ko‘chish'));

    final parsedLesson = SupabaseLessonRepository.parseLearnerLesson({
      'id': 'lesson_phys_01_01',
      'course_id': 'course_physics_01',
      'skill_id': 'skill_phys_01',
      'title': 'Fizik kattaliklar va o‘lchash',
      'summary': 'SI tizimi asoslari.',
      'estimated_minutes': 18,
      'steps': [
        {
          'id': 'lesson_phys_01_01_step_12',
          'stepNumber': 12,
          'type': 'interactive_question',
          'title': '12. Bilim tekshiruvi',
          'content': 'Savol',
          'masteryCheckpoint': 'retrieval',
          'interactiveQuestion': {
            'id': 'q_phys_01_01_01',
            'courseId': 'course_physics_01',
            'skillId': 'skill_phys_01',
            'skillDomain': 'phys_m01',
            'text': 'SI birliklarini tanlang:',
            'options': ['A', 'B', 'C', 'D'],
            'difficulty': 'easy',
            'physicsTier': 'aplus_challenge',
          },
        },
      ],
      'reinforcement_exercise': {
        'id': 'q_phys_01_01_reinf',
        'courseId': 'course_physics_01',
        'skillId': 'skill_phys_01',
        'skillDomain': 'phys_m01',
        'text': 'Mustahkamlash',
        'options': ['A', 'B', 'C', 'D'],
        'difficulty': 'easy',
      },
    });
    expect(parsedLesson.requiresMastery, isFalse);
    expect(
      parsedLesson.steps.single.interactiveQuestion?.physicsTier,
      'aplus_challenge',
    );
    expect(
      parsedLesson.steps.single.interactiveQuestion?.skillDomain,
      'phys_m01',
    );
  });
}
