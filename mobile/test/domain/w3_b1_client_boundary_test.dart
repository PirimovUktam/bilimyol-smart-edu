import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:bilimyol_mobile/app/providers.dart';
import 'package:bilimyol_mobile/core/theme/app_theme.dart';
import 'package:bilimyol_mobile/data/repositories/in_memory_learner_repository.dart';
import 'package:bilimyol_mobile/data/repositories/supabase_lesson_repository.dart';
import 'package:bilimyol_mobile/data/services/demo_ai_tutor_service.dart';
import 'package:bilimyol_mobile/data/services/i_ai_tutor_service.dart';
import 'package:bilimyol_mobile/domain/entities/learning_path_node.dart';
import 'package:bilimyol_mobile/domain/entities/lesson.dart';
import 'package:bilimyol_mobile/domain/entities/question.dart';
import 'package:bilimyol_mobile/domain/repositories/i_learner_repository.dart';
import 'package:bilimyol_mobile/domain/repositories/i_lesson_repository.dart';
import 'package:bilimyol_mobile/domain/usecases/submit_lesson_answer_use_case.dart';
import 'package:bilimyol_mobile/features/ai_tutor/ai_tutor_screen.dart';
import 'package:bilimyol_mobile/features/ai_tutor/yolchi_ai_sheet.dart';
import 'package:bilimyol_mobile/features/lesson/interactive_lesson_screen.dart';
import 'package:bilimyol_mobile/features/reinforcement/reinforcement_sheet.dart';

class _RecordingOfficialVsFormativeRepo extends InMemoryLearnerRepository {
  bool calledOfficialSubmit = false;
  bool calledOfficialRecord = false;
  bool calledAIPractice = false;
  final List<String> completedLessons = [];

  @override
  Future<AnswerAttemptRecord> submitAnswerAttempt({
    required String courseId,
    required String skillId,
    required String lessonId,
    required String questionId,
    required int selectedIndex,
    required String selectedAnswer,
  }) async {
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
  }) async {
    calledOfficialRecord = true;
    final serverGradedCorrect =
        lessonId == 'lesson_math_functions_01' ? selectedIndex == 0 : isCorrect;
    return super.recordAnswerAttempt(
      courseId: courseId,
      skillId: skillId,
      lessonId: lessonId,
      questionId: questionId,
      selectedIndex: selectedIndex,
      selectedAnswer: selectedAnswer,
      isCorrect: serverGradedCorrect,
    );
  }

  @override
  Future<AnswerAttemptRecord> submitAIPracticeAttempt({
    required String itemId,
    required int selectedIndex,
    String courseId = '',
    String skillId = '',
    String lessonId = '',
    String selectedAnswer = '',
  }) async {
    calledAIPractice = true;
    return super.submitAIPracticeAttempt(
      itemId: itemId,
      selectedIndex: selectedIndex,
      courseId: courseId,
      skillId: skillId,
      lessonId: lessonId,
      selectedAnswer: selectedAnswer,
    );
  }

  @override
  Future<void> markLessonCompleted(String lessonId, {String? courseId}) async {
    completedLessons.add(lessonId);
    return super.markLessonCompleted(lessonId, courseId: courseId);
  }
}

class _StaticLessonRepo implements ILessonRepository {
  final Map<String, Lesson> lessons;
  _StaticLessonRepo(this.lessons);

  @override
  Future<Lesson?> getLessonById(String lessonId) async => lessons[lessonId];

  @override
  Future<Lesson?> getLessonByCourseAndSkill(String courseId, String skillId) async =>
      lessons.values.where((l) => l.courseId == courseId && l.skillId == skillId).firstOrNull;

  @override
  Future<List<LearningPathNode>> getBaseRoadmapNodes(String courseId) async => const [];
}

class _RecordingFormativeRepo extends InMemoryLearnerRepository {
  String? lastPracticeItemId;
  int? lastPracticeSelectedIndex;
  bool calledOfficialSubmit = false;
  bool calledOfficialRecord = false;

  @override
  Future<AnswerAttemptRecord> submitAIPracticeAttempt({
    required String itemId,
    required int selectedIndex,
    String courseId = '',
    String skillId = '',
    String lessonId = '',
    String selectedAnswer = '',
  }) async {
    lastPracticeItemId = itemId;
    lastPracticeSelectedIndex = selectedIndex;
    return AnswerAttemptRecord(
      id: 'ai_pr_test_1',
      courseId: courseId,
      skillId: skillId,
      lessonId: lessonId,
      questionId: itemId,
      selectedIndex: selectedIndex,
      selectedAnswer: selectedAnswer,
      isCorrect: selectedIndex == 1,
      timestamp: DateTime.now().millisecondsSinceEpoch,
      explanation: 'Server formative explanation',
      xpAwarded: 0,
      alreadyProcessed: false,
    );
  }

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
    throw StateError('Must not call submitAnswerAttempt for AI formative practice');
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
    throw StateError('Must not call recordAnswerAttempt for AI formative practice');
  }
}

class _OpenCodeStubTutorService implements IAITutorService {
  @override
  Future<AIExplanationResponse> explainMistake(AIExplanationRequest request) async =>
      const AIExplanationResponse(
        tutorName: 'Yo‘lchi AI',
        title: 'AI Tahlil',
        explanation: 'OpenCode hint',
        remediationStep: 'Review step',
        suggestedAction: 'Try again',
        isDeterministicFallback: false,
        isFallback: false,
        provider: 'opencode',
        model: 'glm-5-free',
        status: 200,
        latencyMs: 180,
      );

  @override
  Future<GeneratedLessonResponse> generateLesson(GenerateLessonRequest request) =>
      throw UnimplementedError();

  @override
  Future<AskTutorResponse> askTutor(AskTutorRequest request) async =>
      const AskTutorResponse(
        tutorName: 'Yo‘lchi AI',
        answer: 'OpenCode explanation step by step.',
        isAiGenerated: true,
        isFallback: false,
        isDeterministicFallback: false,
        provider: 'opencode',
        model: 'glm-5-free',
        status: 200,
        latencyMs: 145,
      );
}

void main() {
  group('W3-B1 Flutter Client Alignment (P0-18, P1-25, P1-45)', () {
    test('FIX-P1-25: DemoAITutorService English lesson also reports deterministic-fallback without gemini-3.6-flash', () async {
      final demo = DemoAITutorService();
      final eng = await demo.generateLesson(
        const GenerateLessonRequest(
          courseId: 'course_eng_01',
          skillId: 'skill_eng_vocab',
          topic: 'Greetings',
        ),
      );
      expect(eng.isAiGenerated, isFalse);
      expect(eng.model, equals('deterministic-fallback'));
      expect(eng.model, isNot(equals('gemini-3.6-flash')));
    });

    test('FIX-P1-45: SupabaseLessonRepository.parseLearnerLesson pre-filters unsafe flashcard audioSrc and imageSrc', () {
      final lesson = SupabaseLessonRepository.parseLearnerLesson({
        'id': 'ai_lesson_fc_1',
        'course_id': 'course_eng_01',
        'skill_id': 'skill_eng_vocab',
        'title': 'AI Flashcard Lesson',
        'generation_model': 'opencode/glm-5-free',
        'is_fallback': false,
        'steps': [
          {
            'id': 'step_fc',
            'stepNumber': 1,
            'type': 'flashcard',
            'title': 'Cards',
            'content': 'Practice',
            'flashcards': [
              {
                'id': 'fc_safe',
                'front': 'Hello',
                'backUz': 'Salom',
                'backRu': 'Привет',
                'example': 'Hello there!',
                'audioSrc': '/lesson-media/english/a1-starter-whats-your-name.wav',
                'imageSrc': '/lesson-media/english/a1-starter-greeting.png',
              },
              {
                'id': 'fc_evil',
                'front': 'Evil',
                'backUz': 'Yomon',
                'backRu': 'Плохо',
                'example': 'Evil test',
                'audioSrc': 'https://evil.example/track.mp3',
                'imageSrc': 'http://169.254.169.254/beacon.png',
              },
            ],
          },
          {
            'id': 'step_q',
            'stepNumber': 2,
            'type': 'interactive_question',
            'title': 'Quiz',
            'content': 'Answer',
            'interactiveQuestion': {
              'id': 'ai_q_1',
              'text': 'Choose',
              'options': ['A', 'B'],
            },
          },
        ],
      });

      final cards = lesson.steps.first.flashcards!;
      expect(cards, hasLength(2));
      expect(cards[0].audioSrc, equals('/lesson-media/english/a1-starter-whats-your-name.wav'));
      expect(cards[0].imageSrc, equals('/lesson-media/english/a1-starter-greeting.png'));
      expect(cards[1].audioSrc, isNull);
      expect(cards[1].imageSrc, isNull);
    });

    test('FIX-P0-18: InMemoryLearnerRepository never awards official XP or completion for AI/fallback lessons', () async {
      SharedPreferences.setMockInitialValues({});
      final repo = InMemoryLearnerRepository();
      final before = await repo.getProfile();
      await repo.markLessonCompleted('lesson_ai_123', courseId: 'course_eng_01');
      await repo.markLessonCompleted('lesson_fallback_skill_eng_vocab', courseId: 'course_eng_01');

      final profile = await repo.getProfile();
      expect(profile.xp, equals(before.xp));
      expect(profile.completedLessonIds, equals(before.completedLessonIds));
      expect(profile.completedLessonIds, isNot(contains('lesson_ai_123')));
      expect(profile.completedLessonIds, isNot(contains('lesson_fallback_skill_eng_vocab')));
      expect(profile.streakDays, equals(before.streakDays));
    });

    test('FIX-P0-18: SubmitLessonAnswerUseCase.executeAIPractice routes to submitAIPracticeAttempt without touching official attempts', () async {
      SharedPreferences.setMockInitialValues({});
      final repo = _RecordingFormativeRepo();
      final useCase = SubmitLessonAnswerUseCase(repo);
      const question = Question(
        id: 'ai_q_local_1',
        practiceItemId: 'ai_item_uuid_99',
        courseId: 'course_eng_01',
        skillId: 'skill_eng_vocab',
        topic: 'Greetings',
        text: 'Choose greeting',
        options: ['Bye', 'Hello'],
        correctIndex: -1,
        difficulty: QuestionDifficulty.medium,
        explanation: 'Local fallback note',
      );

      final res = await useCase.executeAIPractice(
        question: question,
        lessonId: 'lesson_ai_1',
        selectedIndex: 1,
      );

      expect(res.isCorrect, isTrue);
      expect(res.explanation, equals('Server formative explanation'));
      expect(repo.lastPracticeItemId, equals('ai_item_uuid_99'));
      expect(repo.lastPracticeSelectedIndex, equals(1));
      expect(repo.calledOfficialSubmit, isFalse);
      expect(repo.calledOfficialRecord, isFalse);
    });

    testWidgets('FIX-P1-25: AITutorScreen displays honest OpenCode provider/model status without hardcoding Gemini', (tester) async {
      SharedPreferences.setMockInitialValues({});
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            aiTutorServiceProvider.overrideWithValue(_OpenCodeStubTutorService()),
          ],
          child: const MaterialApp(
            home: AITutorScreen(),
          ),
        ),
      );
      await tester.pumpAndSettle();

      await tester.enterText(find.byType(TextField), 'Salom, misol tushuntiring');
      await tester.pump();
      await tester.tap(find.byIcon(Icons.arrow_upward_rounded));
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 100));

      expect(find.textContaining('OpenCode · glm-5-free'), findsOneWidget);
      expect(find.textContaining('Gemini'), findsNothing);
    });

    test('FIX-P0-18 REGRESSION: parseLearnerLesson keeps curated learner_lessons official while learner_generated_lessons remain formative', () async {
      SharedPreferences.setMockInitialValues({});
      final mathCurated = SupabaseLessonRepository.parseLearnerLesson({
        'id': 'lesson_math_functions_01',
        'course_id': 'course_math_01',
        'skill_id': 'skill_math_functions',
        'title': 'Chiziqli funksiya',
        'summary': 'Summary',
        'estimated_minutes': 10,
        'steps': [
          {
            'id': 'step_math_1',
            'stepNumber': 1,
            'type': 'interactive_question',
            'title': 'Quiz',
            'content': 'Solve f(x)=2x+1 at x=1',
            'interactiveQuestion': {
              'id': 'q_math_func_01',
              'text': 'f(1)?',
              'options': ['3', '2'],
              'correctIndex': 0,
            },
          },
        ],
        'reinforcement_exercise': {
          'id': 'q_math_func_reinf',
          'text': 'f(2)?',
          'options': ['5', '4'],
          'correctIndex': 0,
        },
      });
      expect(mathCurated.isFormativeOnly, isFalse);
      expect(mathCurated.isAiGenerated, isFalse);
      expect(mathCurated.isDeterministicFallback, isFalse);
      expect(mathCurated.isFormativePractice, isFalse);

      final engCurated = SupabaseLessonRepository.parseLearnerLesson({
        'id': 'lesson_eng_starter',
        'course_id': 'course_eng_01',
        'skill_id': 'skill_eng_vocab',
        'title': 'Starter',
        'summary': 'Summary',
        'estimated_minutes': 8,
        'steps': [
          {
            'id': 'step_eng_1',
            'stepNumber': 1,
            'type': 'interactive_question',
            'title': 'Quiz',
            'content': 'Choose greeting',
            'interactiveQuestion': {
              'id': 'q_lesson_eng_starter_quiz',
              'text': 'Greeting?',
              'options': ['Hello', 'Bye'],
              'correctIndex': 0,
            },
          },
        ],
        'reinforcement_exercise': {
          'id': 'q_lesson_eng_starter_practice',
          'text': 'Greeting 2?',
          'options': ['Hi', 'No'],
          'correctIndex': 0,
        },
      });
      expect(engCurated.isFormativeOnly, isFalse);
      expect(engCurated.isAiGenerated, isFalse);
      expect(engCurated.isFormativePractice, isFalse);

      // Generated rows with provider set (even if generation_model omitted) MUST be formative
      final genWithProvider = SupabaseLessonRepository.parseLearnerLesson({
        'id': 'gen_uuid_provider_only',
        'course_id': 'course_eng_01',
        'skill_id': 'skill_eng_vocab',
        'title': 'Generated with provider',
        'provider': 'opencode',
        'is_fallback': false,
        'steps': [
          {
            'id': 'step_g1',
            'stepNumber': 1,
            'type': 'interactive_question',
            'title': 'Quiz',
            'content': 'Choose',
            'interactiveQuestion': {
              'id': 'ai_item_1',
              'text': 'Pick?',
              'options': ['A', 'B'],
            },
          },
        ],
      });
      expect(genWithProvider.isAiGenerated, isTrue);
      expect(genWithProvider.isFormativeOnly, isTrue);
      expect(genWithProvider.isFormativePractice, isTrue);

      // Generated fallback rows MUST be formative and NOT isAiGenerated
      final genFallback = SupabaseLessonRepository.parseLearnerLesson({
        'id': 'gen_uuid_fallback',
        'course_id': 'course_eng_01',
        'skill_id': 'skill_eng_vocab',
        'title': 'Fallback Generated',
        'generation_model': 'deterministic-fallback',
        'is_fallback': true,
        'steps': [
          {
            'id': 'step_gf1',
            'stepNumber': 1,
            'type': 'interactive_question',
            'title': 'Quiz',
            'content': 'Choose',
            'interactiveQuestion': {
              'id': 'ai_item_fb_1',
              'text': 'Pick?',
              'options': ['A', 'B'],
            },
          },
        ],
      });
      expect(genFallback.isDeterministicFallback, isTrue);
      expect(genFallback.isAiGenerated, isFalse);
      expect(genFallback.isFormativeOnly, isTrue);
      expect(genFallback.isFormativePractice, isTrue);

      // LessonSessionNotifier on curated math lesson MUST call official recordAnswerAttempt & markLessonCompleted
      final recordingRepo = _RecordingOfficialVsFormativeRepo();
      final container = ProviderContainer(
        overrides: [
          learnerRepositoryProvider.overrideWithValue(recordingRepo),
          lessonRepositoryProvider.overrideWithValue(
            _StaticLessonRepo({'lesson_math_functions_01': mathCurated}),
          ),
        ],
      );
      addTearDown(container.dispose);

      final notifier = container.read(lessonSessionNotifierProvider.notifier);
      await notifier.startLesson('lesson_math_functions_01');
      notifier.selectOption(0);
      await notifier.submitInteractiveQuiz(uiLocale: 'uz');

      expect(recordingRepo.calledAIPractice, isFalse);
      expect(recordingRepo.calledOfficialRecord, isTrue);
      expect(recordingRepo.completedLessons, contains('lesson_math_functions_01'));
    });

    test('FIX-P0-18: InMemoryLearnerRepository blocks lesson_gen_*, ai_lesson_*, q_ai_*, q_fallback_*, and formative reinforcement IDs while preserving curated q_demo_math_equations_01_quiz', () async {
      SharedPreferences.setMockInitialValues({});
      final repo = InMemoryLearnerRepository();
      final before = await repo.getProfile();

      final recAi = await repo.recordAnswerAttempt(
        courseId: 'course_eng_01',
        skillId: 'skill_eng_vocab',
        lessonId: 'lesson_gen_skill_eng_vocab',
        questionId: 'q_ai_hack_1',
        selectedIndex: 0,
        selectedAnswer: 'Hi',
        isCorrect: true,
      );
      expect(recAi.xpAwarded, equals(0));

      final recFallbackQ = await repo.recordAnswerAttempt(
        courseId: 'course_math_01',
        skillId: 'skill_math_functions',
        lessonId: 'lesson_general',
        questionId: 'q_fallback_skill_math_functions_medium',
        selectedIndex: 0,
        selectedAnswer: '8',
        isCorrect: true,
      );
      expect(recFallbackQ.xpAwarded, equals(0));

      await repo.markLessonCompleted('ai_lesson_uuid_1', courseId: 'course_eng_01');
      await repo.markLessonCompleted('lesson_gen_skill_eng_vocab', courseId: 'course_eng_01');

      await repo.markReinforcementCompleted(
        reinforcementId: 'reinf_lesson_lesson_ai_123',
        courseId: 'course_eng_01',
        skillId: 'skill_eng_vocab',
        questionId: 'q_ai_123',
        beforeScore: 0,
        afterScore: 50,
        xpAwarded: 15,
      );
      await repo.markReinforcementCompleted(
        reinforcementId: 'reinf_lesson_lesson_fallback_skill_math',
        courseId: 'course_math_01',
        skillId: 'skill_math_functions',
        questionId: 'q_fallback_skill_math_easy',
        beforeScore: 0,
        afterScore: 50,
        xpAwarded: 15,
      );

      final afterFormative = await repo.getProfile();
      expect(afterFormative.xp, equals(before.xp));
      expect(afterFormative.scoresByCourse, isEmpty);
      expect(afterFormative.completedLessonIds, isEmpty);
      expect(afterFormative.completedReinforcementIds, isEmpty);

      // Curated seed question q_demo_math_equations_01_quiz MUST still award official XP
      final curatedRec = await repo.recordAnswerAttempt(
        courseId: 'course_math_01',
        skillId: 'skill_math_equations',
        lessonId: 'lesson_math_equations_01',
        questionId: 'q_demo_math_equations_01_quiz',
        selectedIndex: 0,
        selectedAnswer: '7',
        isCorrect: true,
      );
      expect(curatedRec.xpAwarded, equals(2));
      final afterCurated = await repo.getProfile();
      expect(afterCurated.xp, equals(before.xp + 2));
    });

    testWidgets('FIX-P0-18 & FIX-P1-25: InteractiveLessonScreen blocks ReinforcementSheet on formative AI lessons and YolchiAiSheet shows fallback badge for provider deterministic-fallback', (tester) async {
      SharedPreferences.setMockInitialValues({});
      final formativeLesson = Lesson(
        id: 'lesson_ai_ui_guard_1',
        courseId: 'course_eng_01',
        skillId: 'skill_eng_vocab',
        title: 'AI Formative Guard',
        estimatedMinutes: 5,
        summary: 'Summary',
        isAiGenerated: true,
        isFormativeOnly: true,
        steps: const [
          LessonStep(
            id: 'step_concept',
            stepNumber: 1,
            type: LessonStepType.visualExample,
            title: 'Worked Example',
            content: 'Example explanation',
          ),
          LessonStep(
            id: 'step_quiz',
            stepNumber: 2,
            type: LessonStepType.interactiveQuestion,
            title: 'Quiz',
            content: 'Pick',
            interactiveQuestion: Question(
              id: 'ai_q_ui_1',
              courseId: 'course_eng_01',
              skillId: 'skill_eng_vocab',
              text: 'Hello means?',
              options: ['Salom', 'Xayr'],
              correctIndex: 0,
              difficulty: QuestionDifficulty.easy,
              explanation: 'Salom',
            ),
          ),
        ],
        reinforcementExercise: const Question(
          id: 'ai_q_ui_reinf',
          courseId: 'course_eng_01',
          skillId: 'skill_eng_vocab',
          text: 'Reinf?',
          options: ['A', 'B'],
          correctIndex: 0,
          difficulty: QuestionDifficulty.easy,
          explanation: 'A',
        ),
      );

      final repo = _RecordingOfficialVsFormativeRepo();
      final container = ProviderContainer(
        overrides: [
          learnerRepositoryProvider.overrideWithValue(repo),
          lessonRepositoryProvider.overrideWithValue(
            _StaticLessonRepo({'lesson_ai_ui_guard_1': formativeLesson}),
          ),
          aiTutorServiceProvider.overrideWithValue(DemoAITutorService()),
        ],
      );
      addTearDown(container.dispose);

      await container
          .read(courseStateNotifierProvider.notifier)
          .selectCourse('course_eng_01');
      final notifier = container.read(lessonSessionNotifierProvider.notifier);
      await notifier.startLesson('lesson_ai_ui_guard_1');
      await notifier.nextStep(uiLocale: 'uz');
      notifier.selectOption(1); // wrong option
      await notifier.submitInteractiveQuiz(uiLocale: 'uz');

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

      // Wrong-answer card must NOT expose Mavzuni mustahkamlash CTA on formative lessons
      expect(find.text('Mavzuni mustahkamlash'), findsNothing);
      expect(find.text('Namuna misolni ko‘rish'), findsOneWidget);

      await tester.ensureVisible(find.text('Namuna misolni ko‘rish'));
      await tester.tap(find.text('Namuna misolni ko‘rish'));
      await tester.pumpAndSettle();
      expect(find.byType(ReinforcementSheet), findsNothing);
      expect(container.read(lessonSessionNotifierProvider).currentStepIndex, equals(0));

      // Verify YolchiAiSheet CTA on formative lesson routes to reviewWorkedExample (never ReinforcementSheet)
      await notifier.nextStep(uiLocale: 'uz');
      notifier.selectOption(1);
      await notifier.submitInteractiveQuiz(uiLocale: 'uz');
      await tester.pumpAndSettle();

      await tester.ensureVisible(find.text('Yo‘lchi AI tahlili'));
      await tester.tap(find.text('Yo‘lchi AI tahlili'));
      await tester.pumpAndSettle();
      expect(find.byType(YolchiAiSheet), findsOneWidget);
      final sheetAction = find.descendant(
        of: find.byType(YolchiAiSheet),
        matching: find.text('Namuna misolni ko‘rish'),
      );
      expect(sheetAction, findsOneWidget);
      await tester.ensureVisible(sheetAction);
      await tester.tap(sheetAction);
      await tester.pumpAndSettle();
      expect(find.byType(ReinforcementSheet), findsNothing);
      expect(container.read(lessonSessionNotifierProvider).currentStepIndex, equals(0));

      // Verify YolchiAiSheet treats isFallback: true / provider: 'deterministic-fallback' as ready explanation
      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.lightTheme,
          home: Scaffold(
            body: YolchiAiSheet(
              loadExplanation: () async => const AIExplanationResponse(
                tutorName: 'Yo‘lchi AI',
                title: 'Offline tahlil',
                explanation: 'Fallback body',
                remediationStep: 'Step',
                suggestedAction: 'Action',
                isDeterministicFallback: false,
                isFallback: true,
                provider: 'deterministic-fallback',
                model: 'deterministic-fallback',
              ),
              onStartReinforcement: () {},
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('Tayyor izoh'), findsOneWidget);
      expect(find.text('Yo‘lchi AI izohi'), findsNothing);
    });
  });
}
