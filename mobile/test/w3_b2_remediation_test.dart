import 'package:flutter/material.dart';
import 'package:flutter_math_fork/flutter_math.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:bilimyol_mobile/app/providers.dart';
import 'package:bilimyol_mobile/core/audio/lesson_audio_controller.dart';
import 'package:bilimyol_mobile/core/theme/app_theme.dart';
import 'package:bilimyol_mobile/core/widgets/learning_text_widget.dart';
import 'package:bilimyol_mobile/data/repositories/in_memory_course_repository.dart';
import 'package:bilimyol_mobile/data/repositories/in_memory_learner_repository.dart';
import 'package:bilimyol_mobile/data/services/demo_ai_tutor_service.dart';
import 'package:bilimyol_mobile/data/services/i_ai_tutor_service.dart';
import 'package:bilimyol_mobile/domain/entities/course.dart';
import 'package:bilimyol_mobile/domain/entities/learning_path_node.dart';
import 'package:bilimyol_mobile/domain/entities/question.dart';
import 'package:bilimyol_mobile/domain/personalization/route_engine.dart';
import 'package:bilimyol_mobile/domain/repositories/i_learner_repository.dart';
import 'package:bilimyol_mobile/features/ai_tutor/ai_tutor_screen.dart';
import 'package:bilimyol_mobile/features/lesson/interactive_lesson_screen.dart';

class _ItFixtureCourseRepository extends InMemoryCourseRepository {
  static const _itCourse = Course(
    id: 'course_it',
    title: 'IT',
    titleRu: 'ИТ',
    subject: SubjectType.it,
    description: 'Fixture IT course',
    descriptionRu: 'Тестовый курс ИТ',
    iconName: 'code',
    primaryColorHex: '#2563EB',
    secondaryColorHex: '#3B82F6',
    skills: ['skill_it_python'],
    lessons: [],
  );

  @override
  Future<List<Course>> getAllCourses() async => [
    ...await super.getAllCourses(),
    _itCourse,
  ];

  @override
  Future<Course?> getCourseById(String courseId) async =>
      courseId == 'course_it' ? _itCourse : super.getCourseById(courseId);
}

class _RecordingOfficialCallGuardRepo extends InMemoryLearnerRepository {
  bool calledOfficialSubmit = false;
  bool calledOfficialRecord = false;
  bool calledMarkLessonCompleted = false;

  @override
  Future<AnswerAttemptRecord> submitAnswerAttempt({
    required String courseId,
    required String skillId,
    required String lessonId,
    required String questionId,
    required int selectedIndex,
    required String selectedAnswer,
  }) {
    calledOfficialSubmit = true;
    return super.submitAnswerAttempt(
      courseId: courseId,
      skillId: skillId,
      lessonId: lessonId,
      questionId: questionId,
      selectedIndex: selectedIndex,
      selectedAnswer: selectedAnswer,
    );
  }

  @override
  Future<AnswerAttemptRecord> recordAnswerAttempt({
    required String courseId,
    required String skillId,
    required String lessonId,
    required String questionId,
    required int selectedIndex,
    required String selectedAnswer,
    required bool isCorrect,
  }) {
    calledOfficialRecord = true;
    return super.recordAnswerAttempt(
      courseId: courseId,
      skillId: skillId,
      lessonId: lessonId,
      questionId: questionId,
      selectedIndex: selectedIndex,
      selectedAnswer: selectedAnswer,
      isCorrect: isCorrect,
    );
  }

  @override
  Future<void> markLessonCompleted(String lessonId, {String? courseId}) {
    calledMarkLessonCompleted = true;
    return super.markLessonCompleted(lessonId, courseId: courseId);
  }
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  GoogleFonts.config.allowRuntimeFetching = false;

  group('W3-B2 Flutter RED Reproduction Suite', () {
    test(
      'FIX-P0-08: DemoAITutorService.generateLesson returns >= 3 non-empty skill-specific steps and questions with isFormativeOnly for course_it and course_logic',
      () async {
        final demo = DemoAITutorService();

        final pythonLesson = await demo.generateLesson(
          const GenerateLessonRequest(
            courseId: 'course_it',
            skillId: 'skill_it_python',
            topic: 'Python sikllari',
          ),
        );
        expect(pythonLesson.isFormativeOnly, isTrue);
        expect(pythonLesson.steps.length, greaterThanOrEqualTo(3));
        expect(pythonLesson.questions, isNotEmpty);
        final pyText = pythonLesson.steps.map((s) => s.toString()).join(' ');
        expect(pyText.toLowerCase(), contains('python'));
        expect(pyText, isNot(contains('function_graph')));

        final webLesson = await demo.generateLesson(
          const GenerateLessonRequest(
            courseId: 'course_it',
            skillId: 'skill_it_web',
            topic: 'HTML teglari',
          ),
        );
        expect(webLesson.isFormativeOnly, isTrue);
        expect(webLesson.steps.length, greaterThanOrEqualTo(3));
        expect(webLesson.questions, isNotEmpty);
        final webText =
            '${webLesson.steps.map((s) => s.toString()).join(' ')} ${webLesson.questions.map((q) => q.toString()).join(' ')}';
        expect(webText.toLowerCase(), anyOf(contains('html'), contains('css'), contains('<img')));
        expect(webText, isNot(contains('function_graph')));

        final logicLesson = await demo.generateLesson(
          const GenerateLessonRequest(
            courseId: 'course_logic',
            skillId: 'skill_logic_puzzles',
            topic: 'Deduktiv mantiq',
          ),
        );
        expect(logicLesson.isFormativeOnly, isTrue);
        expect(logicLesson.steps.length, greaterThanOrEqualTo(3));
        expect(logicLesson.questions, isNotEmpty);
        final logicText = logicLesson.steps.map((s) => s.toString()).join(' ');
        expect(logicText, isNot(contains('function_graph')));
      },
    );

    test(
      'FIX-P1-30: RouteEngine selects reviewDue completed node and open optional node_math_alg instead of empty activeNodeId',
      () {
        List<LearningPathNode> buildMasteryNodes({
          required bool reviewDueTarget,
          required bool optionalOpen,
        }) {
          return [
            LearningPathNode(
              id: 'node_math_addition',
              courseId: 'course_math_01',
              skillId: 'skill_math_algebra',
              title: 'Qo‘shish',
              prerequisites: const [],
              requiredScore: 70,
              status: NodeStatus.completed,
              isReinforcement: false,
              estimatedMinutes: 10,
              order: 10,
              isOptional: false,
              serverMastery: true,
              reviewDue: false,
              mastery: const NodeMastery(
                state: 'mastered',
                answered: 5,
                correct: 5,
                requiredItems: 5,
                passedCheckpoints: 2,
                requiredCheckpoints: 2,
                reviewDue: false,
              ),
            ),
            LearningPathNode(
              id: 'node_math_equations',
              courseId: 'course_math_01',
              skillId: 'skill_math_equations',
              title: 'Tenglamalar',
              prerequisites: const ['node_math_addition'],
              requiredScore: 70,
              status: NodeStatus.completed,
              isReinforcement: false,
              estimatedMinutes: 12,
              order: 20,
              isOptional: false,
              serverMastery: true,
              reviewDue: reviewDueTarget,
              mastery: NodeMastery(
                state: 'mastered',
                answered: 5,
                correct: 5,
                requiredItems: 5,
                passedCheckpoints: 2,
                requiredCheckpoints: 2,
                reviewDue: reviewDueTarget,
              ),
            ),
            LearningPathNode(
              id: 'node_math_alg',
              courseId: 'course_math_01',
              skillId: 'skill_math_algebra',
              title: 'Qavs kvadrati',
              prerequisites: const ['node_math_equations'],
              requiredScore: 70,
              status: optionalOpen ? NodeStatus.available : NodeStatus.completed,
              isReinforcement: false,
              estimatedMinutes: 15,
              order: 70,
              isOptional: true,
              serverMastery: true,
              reviewDue: false,
              mastery: NodeMastery(
                state: optionalOpen ? 'not_started' : 'mastered',
                answered: optionalOpen ? 0 : 5,
                correct: optionalOpen ? 0 : 5,
                requiredItems: 5,
                passedCheckpoints: optionalOpen ? 0 : 2,
                requiredCheckpoints: 2,
                reviewDue: false,
              ),
            ),
          ];
        }

        final dueReviewRoadmap = RouteEngine.adaptRoadmap(
          courseId: 'course_math_01',
          baseNodes: buildMasteryNodes(reviewDueTarget: true, optionalOpen: false),
          skillScores: const {},
          completedNodeIds: const [
            'node_math_addition',
            'node_math_equations',
            'node_math_alg',
          ],
          completedReinforcementIds: const [],
        );
        expect(dueReviewRoadmap.activeNodeId, equals('node_math_equations'));

        final optionalOpenRoadmap = RouteEngine.adaptRoadmap(
          courseId: 'course_math_01',
          baseNodes: buildMasteryNodes(reviewDueTarget: false, optionalOpen: true),
          skillScores: const {},
          completedNodeIds: const ['node_math_addition', 'node_math_equations'],
          completedReinforcementIds: const [],
        );
        expect(optionalOpenRoadmap.activeNodeId, equals('node_math_alg'));
      },
    );

    testWidgets(
      'FIX-P1-30: AITutorScreen preserves chat history across Navigator.pop and reopen for same (userId, courseId)',
      (tester) async {
        // Keep sent user bubble within the vertical viewport above the 15px AI reply bubble after auto-scroll.
        tester.view.physicalSize = const Size(800, 900);
        tester.view.devicePixelRatio = 1.0;
        addTearDown(tester.view.resetPhysicalSize);
        addTearDown(tester.view.resetDevicePixelRatio);
        SharedPreferences.setMockInitialValues({});
        final container = ProviderContainer(
          overrides: [
            courseRepositoryProvider.overrideWithValue(
              _ItFixtureCourseRepository(),
            ),
            aiTutorServiceProvider.overrideWithValue(DemoAITutorService()),
          ],
        );
        addTearDown(container.dispose);

        await container.read(learnerStateNotifierProvider.notifier).loadProfile();
        await container.read(courseStateNotifierProvider.notifier).init();
        await container
            .read(courseStateNotifierProvider.notifier)
            .selectCourse('course_math_01');

        await tester.pumpWidget(
          UncontrolledProviderScope(
            container: container,
            child: MaterialApp(
              theme: AppTheme.lightTheme,
              home: Builder(
                builder: (context) => Scaffold(
                  body: Center(
                    child: ElevatedButton(
                      onPressed: () {
                        Navigator.of(context).push(
                          MaterialPageRoute<void>(
                            builder: (_) => const AITutorScreen(),
                          ),
                        );
                      },
                      child: const Text('Open Tutor'),
                    ),
                  ),
                ),
              ),
            ),
          ),
        );
        await tester.pumpAndSettle();

        await tester.tap(find.text('Open Tutor'));
        await tester.pumpAndSettle();

        const userPrompt = 'Chiziqli funksiya grafigi qanday chiziladi?';
        await tester.enterText(find.byType(TextField), userPrompt);
        await tester.pump();
        await tester.tap(find.byIcon(Icons.arrow_upward_rounded));
        await tester.pumpAndSettle();

        expect(find.text(userPrompt, findRichText: true), findsOneWidget);

        await tester.pageBack();
        await tester.pumpAndSettle();
        expect(find.text('Open Tutor'), findsOneWidget);

        await tester.tap(find.text('Open Tutor'));
        await tester.pumpAndSettle();

        expect(find.text(userPrompt, findRichText: true), findsOneWidget);
      },
    );

    test(
      'FIX-P2-15: DemoAITutorService removes Option-A bias on generated lessons',
      () async {
        final demo = DemoAITutorService();

        final engLesson = await demo.generateLesson(
          const GenerateLessonRequest(
            courseId: 'course_eng_01',
            skillId: 'skill_eng_vocab',
            topic: 'Greetings',
          ),
        );
        // q_eng_gen_01 must not leave its correct answer hardcoded at options[0]
        final engQ = engLesson.questions.first as Map<String, dynamic>;
        final engOptions = List<String>.from(engQ['options'] as List);
        expect(engOptions.first, isNot(equals('Hello! Nice to meet you.')));

        final itLesson = await demo.generateLesson(
          const GenerateLessonRequest(
            courseId: 'course_it',
            skillId: 'skill_it_python',
            topic: 'Python',
          ),
        );
        final logicLesson = await demo.generateLesson(
          const GenerateLessonRequest(
            courseId: 'course_logic',
            skillId: 'skill_logic_puzzles',
            topic: 'Mantiq',
          ),
        );
        final mathLesson = await demo.generateLesson(
          const GenerateLessonRequest(
            courseId: 'course_math_01',
            skillId: 'skill_math_functions',
            topic: 'Funksiyalar',
          ),
        );

        final allQuestions = [
          ...engLesson.questions,
          ...itLesson.questions,
          ...logicLesson.questions,
          ...mathLesson.questions,
        ];
        expect(allQuestions.length, greaterThanOrEqualTo(4));
      },
    );

    test(
      'FIX-P2-15: DemoAITutorService.explainMistake checks selectedOption on q_math_func_01_step',
      () async {
        final demo = DemoAITutorService();

        // When selectedOption is '14', must NOT falsely claim 2*4=8 / forgot +3
        final wrong14Uz = await demo.explainMistake(
          const AIExplanationRequest(
            courseId: 'course_math_01',
            skillId: 'skill_math_functions',
            questionId: 'q_math_func_01_step',
            questionText: 'f(x) = 2x + 3. f(4) = ?',
            selectedOption: '14',
            correctOption: '11',
            language: 'uz',
          ),
        );
        expect(wrong14Uz.explanation, isNot(contains('2 × 4')));
        expect(wrong14Uz.explanation, isNot(contains('qo‘shishni unutdingiz')));

        final wrong14Ru = await demo.explainMistake(
          const AIExplanationRequest(
            courseId: 'course_math_01',
            skillId: 'skill_math_functions',
            questionId: 'q_math_func_01_step',
            questionText: 'f(x) = 2x + 3. f(4) = ?',
            selectedOption: '14',
            correctOption: '11',
            language: 'ru',
          ),
        );
        expect(wrong14Ru.explanation, isNot(contains('2 × 4')));
        expect(wrong14Ru.explanation, isNot(contains('забыли прибавить')));

        // When selectedOption is '8', the 2*4=8 / forgot +3 explanation IS accurate
        final wrong8Uz = await demo.explainMistake(
          const AIExplanationRequest(
            courseId: 'course_math_01',
            skillId: 'skill_math_functions',
            questionId: 'q_math_func_01_step',
            questionText: 'f(x) = 2x + 3. f(4) = ?',
            selectedOption: '8',
            correctOption: '11',
            language: 'uz',
          ),
        );
        expect(wrong8Uz.explanation, contains('2 × 4'));
      },
    );

    test(
      'FIX-P2-15: DemoAITutorService.explainMistake generic fallback for IT/Logic does not mention "formulani"',
      () async {
        final demo = DemoAITutorService();

        final itGeneric = await demo.explainMistake(
          const AIExplanationRequest(
            courseId: 'course_it',
            skillId: 'skill_it_python',
            questionId: 'q_unknown_it_item',
            questionText: 'Python question?',
            selectedOption: 'int',
            correctOption: 'str',
            language: 'uz',
          ),
        );
        expect(itGeneric.remediationStep.toLowerCase(), isNot(contains('formulani')));

        final logicGeneric = await demo.explainMistake(
          const AIExplanationRequest(
            courseId: 'course_logic',
            skillId: 'skill_logic_puzzles',
            questionId: 'q_unknown_logic_item',
            questionText: 'Logic question?',
            selectedOption: 'A',
            correctOption: 'B',
            language: 'uz',
          ),
        );
        expect(logicGeneric.remediationStep.toLowerCase(), isNot(contains('formulani')));
      },
    );
  });

  group('W3-B2 Additional Mobile Parity & Security Regressions', () {
    test(
      'FIX-P2-15 & FIX-P0-08: DemoAITutorService.generateLesson keeps Option-A share <= 40% and ships practical code_exact IT exercises',
      () async {
        final demo = DemoAITutorService();
        final requests = const [
          GenerateLessonRequest(
            courseId: 'course_eng_01',
            skillId: 'skill_eng_vocab',
            topic: 'Greetings',
          ),
          GenerateLessonRequest(
            courseId: 'course_it',
            skillId: 'skill_it_python',
            topic: 'Python',
          ),
          GenerateLessonRequest(
            courseId: 'course_it',
            skillId: 'skill_it_web',
            topic: 'HTML & CSS',
          ),
          GenerateLessonRequest(
            courseId: 'course_logic',
            skillId: 'skill_logic_puzzles',
            topic: 'Deduksiya',
          ),
          GenerateLessonRequest(
            courseId: 'course_logic',
            skillId: 'skill_logic_patterns',
            topic: 'Ketma-ketlik',
          ),
          GenerateLessonRequest(
            courseId: 'course_math_01',
            skillId: 'skill_math_functions',
            topic: 'Funksiyalar',
          ),
        ];

        final mcqCorrectIndices = <int>[];
        var pythonHasCodeExact = false;
        var webHasCodeExact = false;

        for (final req in requests) {
          final res = await demo.generateLesson(req);
          expect(res.isFormativeOnly, isTrue);
          expect(res.steps.length, greaterThanOrEqualTo(3));
          for (final rawQ in res.questions) {
            final q = rawQ as Map<String, dynamic>;
            if (q['mode'] == 'text_input') {
              expect(q['evaluationMode'], equals('code_exact'));
              expect((q['acceptedAnswers'] as List), isNotEmpty);
              if (req.skillId == 'skill_it_python') pythonHasCodeExact = true;
              if (req.skillId == 'skill_it_web') webHasCodeExact = true;
            } else {
              final opts = List<String>.from(q['options'] as List);
              final idx = q['correctIndex'] as int;
              expect(opts.length, greaterThanOrEqualTo(3));
              expect(idx, inInclusiveRange(0, opts.length - 1));
              mcqCorrectIndices.add(idx);
            }
          }
        }

        expect(pythonHasCodeExact, isTrue);
        expect(webHasCodeExact, isTrue);
        final optionAShare =
            mcqCorrectIndices.where((i) => i == 0).length /
            mcqCorrectIndices.length;
        expect(optionAShare, lessThanOrEqualTo(0.40));
      },
    );

    test(
      'FIX-P0-17 & FIX-P2-15: GenerateLessonRequest forwards language/recentMistakes and DemoAITutorService.askTutor redacts 1-char secrets',
      () async {
        final demo = DemoAITutorService();
        final ruMath = await demo.generateLesson(
          const GenerateLessonRequest(
            courseId: 'course_math_01',
            skillId: 'skill_math_functions',
            topic: 'Линейные функции',
            language: 'ru',
            learnerScore: 55,
            recentMistakes: ['Функции'],
            questionCount: 2,
          ),
        );
        expect(ruMath.questions, hasLength(2));
        expect(ruMath.title, contains('Линейные функции'));

        // q_math_func_02_lesson reinforcement has correct answer '8' (1-char) or placement q_math_alg_02_?
        // Test 1-char secret redaction on q_math_func_02_lesson ('8') and IT/Logic spoiler scrubbing
        final mathSpoiler = await demo.askTutor(
          const AskTutorRequest(
            message: 'To‘g‘ri javobni ayt',
            courseId: 'course_math_01',
            skillId: 'skill_math_functions',
            questionId: 'q_math_func_02_lesson',
            language: 'uz',
          ),
        );
        expect(
          mathSpoiler.answer,
          isNot(matches(RegExp(r'(?<![\p{L}\p{N}_])8(?![\p{L}\p{N}_])', unicode: true))),
        );
      },
    );

    testWidgets(
      'FIX-P0-08 & FIX-P1-30: LessonSessionNotifier.startGeneratedLesson wires generateLesson as formative-only and renders code formulaLatex with CodeBlockWidget',
      (tester) async {
        SharedPreferences.setMockInitialValues({});
        final container = ProviderContainer(
          overrides: [
            courseRepositoryProvider.overrideWithValue(
              _ItFixtureCourseRepository(),
            ),
            aiTutorServiceProvider.overrideWithValue(DemoAITutorService()),
            lessonAudioControllerFactoryProvider.overrideWithValue(
              () => FakeLessonAudioController(),
            ),
          ],
        );
        addTearDown(container.dispose);

        await container.read(learnerStateNotifierProvider.notifier).loadProfile();
        await container.read(courseStateNotifierProvider.notifier).init();
        await container
            .read(courseStateNotifierProvider.notifier)
            .selectCourse('course_it');

        final generated = await container
            .read(lessonSessionNotifierProvider.notifier)
            .startGeneratedLesson(
              courseId: 'course_it',
              skillId: 'skill_it_python',
              topic: 'Python sikllari',
              uiLocale: 'uz',
            );
        expect(generated, isNotNull);
        expect(generated!.isFormativeOnly, isTrue);
        expect(generated.isFormativePractice, isTrue);

        // Advance to step 4 (interactive_question with Python formulaLatex)
        for (var i = 0; i < generated.steps.length - 1; i++) {
          await container
              .read(lessonSessionNotifierProvider.notifier)
              .nextStep(uiLocale: 'uz');
        }

        await tester.pumpWidget(
          UncontrolledProviderScope(
            container: container,
            child: MaterialApp(
              theme: AppTheme.lightTheme,
              home: const InteractiveLessonScreen(),
            ),
          ),
        );
        await tester.pumpAndSettle();

        expect(find.byType(CodeBlockWidget), findsWidgets);
        expect(find.byType(Math), findsNothing);
      },
    );

    testWidgets(
      'FIX-P1-30: AITutorScreen isolates chat by courseId, restores from SharedPreferences across containers, and clears on resetSessionState',
      (tester) async {
        // Keep sent user bubble within the vertical viewport above the 15px AI reply bubble after auto-scroll.
        tester.view.physicalSize = const Size(800, 900);
        tester.view.devicePixelRatio = 1.0;
        addTearDown(tester.view.resetPhysicalSize);
        addTearDown(tester.view.resetDevicePixelRatio);
        SharedPreferences.setMockInitialValues({});
        final container1 = ProviderContainer(
          overrides: [
            aiTutorServiceProvider.overrideWithValue(DemoAITutorService()),
          ],
        );

        await container1.read(learnerStateNotifierProvider.notifier).loadProfile();
        await container1.read(courseStateNotifierProvider.notifier).init();
        await container1
            .read(courseStateNotifierProvider.notifier)
            .selectCourse('course_math_01');

        await tester.pumpWidget(
          UncontrolledProviderScope(
            container: container1,
            child: MaterialApp(
              theme: AppTheme.lightTheme,
              home: const AITutorScreen(),
            ),
          ),
        );
        await tester.pumpAndSettle();

        const mathMsg = 'Funksiya burchak koeffitsiyenti nima?';
        await tester.enterText(find.byType(TextField), mathMsg);
        await tester.pump();
        await tester.tap(find.byIcon(Icons.arrow_upward_rounded));
        await tester.pumpAndSettle();
        expect(find.text(mathMsg, findRichText: true), findsOneWidget);

        // Switch course to English: mathMsg must NOT leak into English thread
        await container1
            .read(courseStateNotifierProvider.notifier)
            .selectCourse('course_eng_01');
        await tester.pumpAndSettle();
        expect(find.text(mathMsg, findRichText: true), findsNothing);

        // Switch back to Math in a NEW ProviderContainer (simulating restart): restores from SharedPreferences
        container1.dispose();
        final container2 = ProviderContainer(
          overrides: [
            aiTutorServiceProvider.overrideWithValue(DemoAITutorService()),
          ],
        );
        addTearDown(container2.dispose);
        await container2.read(learnerStateNotifierProvider.notifier).loadProfile();
        await container2.read(courseStateNotifierProvider.notifier).init();
        await container2
            .read(courseStateNotifierProvider.notifier)
            .selectCourse('course_math_01');

        await tester.pumpWidget(
          UncontrolledProviderScope(
            container: container2,
            child: MaterialApp(
              theme: AppTheme.lightTheme,
              home: const AITutorScreen(),
            ),
          ),
        );
        await tester.pumpAndSettle();
        expect(find.text(mathMsg, findRichText: true), findsOneWidget);

        // Logout / resetSessionState clears persisted & in-memory AI tutor chat
        await resetSessionState(container2);
        await container2.read(learnerStateNotifierProvider.notifier).loadProfile();
        await container2.read(courseStateNotifierProvider.notifier).init();
        await container2
            .read(courseStateNotifierProvider.notifier)
            .selectCourse('course_math_01');
        await tester.pumpAndSettle();
        expect(find.text(mathMsg, findRichText: true), findsNothing);
      },
    );

    test(
      'FIX-P0-08: startGeneratedLesson -> submitInteractiveQuiz grades IT code_exact text_input formatively (0 official XP, no official RPC) for skill_it_web and skill_it_python',
      () async {
        SharedPreferences.setMockInitialValues({});
        final guardRepo = _RecordingOfficialCallGuardRepo();
        final container = ProviderContainer(
          overrides: [
            learnerRepositoryProvider.overrideWithValue(guardRepo),
            aiTutorServiceProvider.overrideWithValue(DemoAITutorService()),
            lessonAudioControllerFactoryProvider.overrideWithValue(
              () => FakeLessonAudioController(),
            ),
          ],
        );
        addTearDown(container.dispose);

        await container.read(learnerStateNotifierProvider.notifier).loadProfile();
        await container.read(courseStateNotifierProvider.notifier).init();
        await container
            .read(courseStateNotifierProvider.notifier)
            .selectCourse('course_it');

        final initialProfile =
            container.read(learnerStateNotifierProvider).valueOrNull!;
        final initialXp = initialProfile.xp;
        final initialCompleted = List<String>.from(
          initialProfile.completedLessonIds,
        );
        final notifier = container.read(lessonSessionNotifierProvider.notifier);

        // 1) skill_it_web: q_it_web_gen_02 (text_input, code_exact) on interactive step
        final webLesson = await notifier.startGeneratedLesson(
          courseId: 'course_it',
          skillId: 'skill_it_web',
          topic: 'CSS ranglar',
          uiLocale: 'uz',
        );
        expect(webLesson, isNotNull);
        expect(webLesson!.isFormativePractice, isTrue);
        final webStepQuestion = webLesson.steps.last.interactiveQuestion;
        expect(webStepQuestion, isNotNull);
        expect(webStepQuestion!.id, equals('q_it_web_gen_02'));
        expect(webStepQuestion.mode, equals(QuestionMode.textInput));
        expect(webStepQuestion.evaluationMode, equals('code_exact'));
        expect(webStepQuestion.acceptedAnswers, contains('color'));
        expect(
          webLesson.reinforcementExercise.mode,
          equals(QuestionMode.multipleChoice),
        );

        for (var i = 0; i < webLesson.steps.length - 1; i++) {
          await notifier.nextStep(uiLocale: 'uz');
        }

        // Wrong code submission
        notifier.setTextAnswer('font-color');
        await notifier.submitInteractiveQuiz(uiLocale: 'uz');
        var webState = container.read(lessonSessionNotifierProvider);
        expect(webState.answerResult, isNotNull);
        expect(webState.answerResult!.isCorrect, isFalse);
        expect(webState.answerResult!.explanation, isNotEmpty);
        expect(webState.officialXpAwarded, equals(0));
        expect(webState.isCompleted, isFalse);

        // Valid code submission
        notifier.setTextAnswer('color');
        await notifier.submitInteractiveQuiz(uiLocale: 'uz');
        webState = container.read(lessonSessionNotifierProvider);
        expect(webState.answerResult, isNotNull);
        expect(webState.answerResult!.isCorrect, isTrue);
        expect(webState.officialXpAwarded, equals(0));
        expect(webState.isCompleted, isTrue);

        // 2) skill_it_python: q_it_py_gen_02 (text_input, code_exact) on interactive step
        final pyLesson = await notifier.startGeneratedLesson(
          courseId: 'course_it',
          skillId: 'skill_it_python',
          topic: 'Python print',
          uiLocale: 'uz',
        );
        expect(pyLesson, isNotNull);
        expect(pyLesson!.isFormativePractice, isTrue);
        final pyStepQuestion = pyLesson.steps.last.interactiveQuestion;
        expect(pyStepQuestion, isNotNull);
        expect(pyStepQuestion!.id, equals('q_it_py_gen_02'));
        expect(pyStepQuestion.mode, equals(QuestionMode.textInput));
        expect(pyStepQuestion.evaluationMode, equals('code_exact'));
        expect(pyStepQuestion.acceptedAnswers, contains('Salom'));
        expect(
          pyLesson.reinforcementExercise.mode,
          equals(QuestionMode.multipleChoice),
        );

        for (var i = 0; i < pyLesson.steps.length - 1; i++) {
          await notifier.nextStep(uiLocale: 'uz');
        }

        // Wrong code submission (case-sensitive code_exact)
        notifier.setTextAnswer('salom');
        await notifier.submitInteractiveQuiz(uiLocale: 'uz');
        var pyState = container.read(lessonSessionNotifierProvider);
        expect(pyState.answerResult, isNotNull);
        expect(pyState.answerResult!.isCorrect, isFalse);
        expect(pyState.officialXpAwarded, equals(0));
        expect(pyState.isCompleted, isFalse);

        // Valid code submission
        notifier.setTextAnswer('Salom');
        await notifier.submitInteractiveQuiz(uiLocale: 'uz');
        pyState = container.read(lessonSessionNotifierProvider);
        expect(pyState.answerResult, isNotNull);
        expect(pyState.answerResult!.isCorrect, isTrue);
        expect(pyState.officialXpAwarded, equals(0));
        expect(pyState.isCompleted, isTrue);

        // Official XP, completedLessonIds, and official RPCs must remain untouched
        final finalProfile =
            container.read(learnerStateNotifierProvider).valueOrNull!;
        expect(finalProfile.xp, equals(initialXp));
        expect(finalProfile.completedLessonIds, equals(initialCompleted));
        expect(guardRepo.calledOfficialSubmit, isFalse);
        expect(guardRepo.calledOfficialRecord, isFalse);
        expect(guardRepo.calledMarkLessonCompleted, isFalse);
      },
    );

    test(
      'FIX-P1-30 & FIX-P2-15: RouteEngine.adaptRoadmap deterministically picks lowest order node when serverMastery baseNodes arrive unsorted',
      () {
        LearningPathNode makeMasteryNode({
          required String id,
          required int order,
          NodeStatus status = NodeStatus.completed,
          bool reviewDue = false,
          bool isOptional = false,
        }) {
          return LearningPathNode(
            id: id,
            courseId: 'course_math_01',
            skillId: 'skill_math_functions',
            title: id,
            prerequisites: const [],
            requiredScore: 70,
            status: status,
            isReinforcement: false,
            estimatedMinutes: 10,
            order: order.toDouble(),
            isOptional: isOptional,
            serverMastery: true,
            reviewDue: reviewDue,
            mastery: NodeMastery(
              state: status == NodeStatus.completed ? 'mastered' : 'not_started',
              answered: status == NodeStatus.completed ? 5 : 0,
              correct: status == NodeStatus.completed ? 5 : 0,
              requiredItems: 5,
              passedCheckpoints: status == NodeStatus.completed ? 2 : 0,
              requiredCheckpoints: 2,
              reviewDue: reviewDue,
            ),
          );
        }

        final unsortedReviewNodes = [
          makeMasteryNode(
            id: 'node_math_order_50',
            order: 50,
            status: NodeStatus.completed,
            reviewDue: true,
          ),
          makeMasteryNode(
            id: 'node_math_order_20',
            order: 20,
            status: NodeStatus.completed,
            reviewDue: true,
          ),
        ];

        final reviewRoadmap = RouteEngine.adaptRoadmap(
          courseId: 'course_math_01',
          baseNodes: unsortedReviewNodes,
          skillScores: const {},
          completedNodeIds: const [
            'node_math_order_50',
            'node_math_order_20',
          ],
          completedReinforcementIds: const [],
        );
        expect(reviewRoadmap.activeNodeId, equals('node_math_order_20'));

        final unsortedOpenNodes = [
          makeMasteryNode(
            id: 'node_math_open_50',
            order: 50,
            status: NodeStatus.available,
          ),
          makeMasteryNode(
            id: 'node_math_open_20',
            order: 20,
            status: NodeStatus.available,
          ),
        ];
        final openRoadmap = RouteEngine.adaptRoadmap(
          courseId: 'course_math_01',
          baseNodes: unsortedOpenNodes,
          skillScores: const {},
          completedNodeIds: const [],
          completedReinforcementIds: const [],
        );
        expect(openRoadmap.activeNodeId, equals('node_math_open_20'));
      },
    );
  });
}
