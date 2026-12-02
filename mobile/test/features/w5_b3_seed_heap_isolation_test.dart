import 'package:bilimyol_mobile/app/providers.dart';
import 'package:bilimyol_mobile/core/auth/demo_session.dart';
import 'package:bilimyol_mobile/core/config/supabase_config.dart';
import 'package:bilimyol_mobile/core/l10n/app_strings.dart';
import 'package:bilimyol_mobile/core/storage/local_storage_service.dart';
import 'package:bilimyol_mobile/app/curriculum_catalog.dart'
    show SeedLessonCatalog;
import 'package:bilimyol_mobile/data/datasources/seed_lesson_tracker.dart'
    show SeedLessonMaterializationTracker;
import 'package:bilimyol_mobile/data/repositories/in_memory_learner_repository.dart';
import 'package:bilimyol_mobile/domain/entities/course.dart';
import 'package:bilimyol_mobile/domain/entities/learning_path_node.dart';
import 'package:bilimyol_mobile/domain/entities/lesson.dart';
import 'package:bilimyol_mobile/domain/entities/question.dart';
import 'package:bilimyol_mobile/domain/entities/skill.dart';
import 'package:bilimyol_mobile/domain/repositories/i_auth_repository.dart';
import 'package:bilimyol_mobile/domain/repositories/i_course_repository.dart';
import 'package:bilimyol_mobile/domain/repositories/i_lesson_repository.dart';
import 'package:bilimyol_mobile/domain/services/i_ai_tutor_service.dart';
import 'package:bilimyol_mobile/features/ai_tutor/ai_tutor_screen.dart';
import 'package:bilimyol_mobile/features/auth/welcome_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

class _LiveAuthRepo implements IAuthRepository {
  @override
  bool get isProductionEnv => false;

  @override
  bool get hasRemoteConfiguration => true;

  @override
  bool get isDemoModeAllowed => true;

  @override
  bool get isDemoModeActive => false;

  @override
  bool get isClientAvailable => true;

  @override
  String? get configurationError => null;

  @override
  String? get currentUserEmail => 'live.student@bilimyol.uz';

  @override
  String? get currentUserId => 'user_live_w5_b3';

  @override
  Future<bool> ensureReady() async => true;

  @override
  Future<void> signInWithPassword({
    required String email,
    required String password,
  }) async {}

  @override
  Future<AuthSignUpResult> signUp({
    required String email,
    required String password,
    required String firstName,
    String lastName = '',
  }) async => const AuthSignUpResult(hasActiveSession: true);

  @override
  Future<void> resendConfirmation(String email) async {}

  @override
  Future<void> resetPasswordForEmail(String email) async {}

  @override
  Future<void> completePasswordRecoveryAndSignOut(String newPassword) async {}

  @override
  Future<void> cancelPasswordRecoveryAndSignOut() async {}

  @override
  Future<void> signOutLocally() async {}

  @override
  Future<void> signOutGlobal() async {}
}

class _LiveCourseRepo implements ICourseRepository {
  static const Course englishCourse = Course(
    id: 'course_eng_01',
    title: 'Ingliz tili',
    titleRu: 'Английский язык',
    subject: SubjectType.english,
    description: 'CEFR A1–B1',
    iconName: 'language',
    primaryColorHex: '#4F46E5',
    secondaryColorHex: '#818CF8',
    skills: ['skill_eng_grammar'],
    lessons: ['lesson_eng_a1_m1_greetings'],
  );

  static const Skill grammarSkill = Skill(
    id: 'skill_eng_grammar',
    courseId: 'course_eng_01',
    code: 'ENG_GRAMMAR',
    name: 'Grammatika',
    nameRu: 'Грамматика',
    description: 'CEFR Grammar',
    iconName: 'spellcheck',
    order: 1,
  );

  @override
  Future<List<Course>> getAllCourses() async => const [englishCourse];

  @override
  Future<Course?> getCourseById(String courseId) async =>
      courseId == englishCourse.id ? englishCourse : null;

  @override
  Future<List<Skill>> getSkillsByCourseId(String courseId) async =>
      courseId == englishCourse.id ? const [grammarSkill] : const [];

  @override
  Future<List<Question>> getPlacementQuestions(String courseId) async =>
      const [];
}

class _LiveLessonRepo implements ILessonRepository {
  @override
  Future<Lesson?> getLessonById(String lessonId) async => null;

  @override
  Future<Lesson?> getLessonByCourseAndSkill(
    String courseId,
    String skillId,
  ) async => null;

  @override
  Future<List<LearningPathNode>> getBaseRoadmapNodes(String courseId) async {
    if (courseId != 'course_eng_01') return const [];
    return const [
      LearningPathNode(
        id: 'node_eng_a1_m1_greetings',
        courseId: 'course_eng_01',
        skillId: 'skill_eng_grammar',
        title: 'Salomlashish va tanishuv',
        titleRu: 'Приветствие и знакомство',
        description: 'A1 greetings',
        prerequisites: [],
        requiredScore: 70,
        status: NodeStatus.available,
        isReinforcement: false,
        targetLessonId: 'lesson_eng_a1_m1_greetings',
        estimatedMinutes: 8,
        order: 1,
      ),
    ];
  }
}

class _SpyLiveAITutorService implements IAITutorService {
  AskTutorRequest? lastAskRequest;

  @override
  Future<AskTutorResponse> askTutor(AskTutorRequest request) async {
    lastAskRequest = request;
    return const AskTutorResponse(
      tutorName: 'Yo‘lchi AI',
      answer: 'Salomlashishda «Hello» va «Good morning» iboralari ishlatiladi.',
      isAiGenerated: true,
      provider: 'gemini',
      model: 'gemini-3.6-flash',
    );
  }

  @override
  Future<AIExplanationResponse> explainMistake(
    AIExplanationRequest request,
  ) async => throw UnimplementedError();

  @override
  Future<GeneratedLessonResponse> generateLesson(
    GenerateLessonRequest request,
  ) async => throw UnimplementedError();
}

void main() {
  tearDown(() {
    demoSessionActive.value = false;
    SupabaseConfig.hasRemoteConfiguration = false;
    SupabaseConfig.isConfigured = false;
  });

  testWidgets(
    'FIX-P2-28: WelcomeScreen cold boot and Live-mode AITutorScreen do NOT materialize 58 offline seedLessons',
    (tester) async {
      SharedPreferences.setMockInitialValues({'product_tour_completed': false});
      await LocalStorageService.load();
      SupabaseConfig.hasRemoteConfiguration = true;
      demoSessionActive.value = false;

      // Fresh isolate: 0 offline seedLessons materialized before boot
      expect(SeedLessonMaterializationTracker.permutedCount, equals(0));

      // 1. Cold boot WelcomeScreen + swipe to Slide 2 mini-quiz + answer '6'
      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            authRepositoryProvider.overrideWithValue(_LiveAuthRepo()),
          ],
          child: MaterialApp(
            localizationsDelegates: AppStrings.localizationsDelegates,
            supportedLocales: AppStrings.supportedLocales,
            locale: const Locale('uz'),
            home: const WelcomeScreen(),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(
        SeedLessonMaterializationTracker.permutedCount,
        equals(0),
        reason:
            'WelcomeScreen cold boot must NOT eagerly materialize 58 offline seedLessons.',
      );

      await tester.tap(find.text('Keyingi'));
      await tester.pumpAndSettle();
      final sixthOption = find.text('6').last;
      await tester.ensureVisible(sixthOption);
      await tester.tap(sixthOption);
      await tester.pumpAndSettle();
      expect(
        find.text('4 ta va 2 ta qalamni birlashtiramiz. 4 + 2 = 6.'),
        findsOneWidget,
      );
      expect(SeedLessonMaterializationTracker.permutedCount, equals(0));

      // 2. Live Supabase mode AITutorScreen with activeNode.targetLessonId != null
      final spyTutor = _SpyLiveAITutorService();
      final container = ProviderContainer(
        overrides: [
          authRepositoryProvider.overrideWithValue(_LiveAuthRepo()),
          authSessionUserIdProvider.overrideWithValue('user_live_w5_b3'),
          courseRepositoryProvider.overrideWithValue(_LiveCourseRepo()),
          lessonRepositoryProvider.overrideWithValue(_LiveLessonRepo()),
          learnerRepositoryProvider.overrideWithValue(
            InMemoryLearnerRepository(),
          ),
          aiTutorServiceProvider.overrideWithValue(spyTutor),
        ],
      );
      addTearDown(container.dispose);

      await container.read(learnerStateNotifierProvider.notifier).loadProfile();
      await container.read(courseStateNotifierProvider.notifier).init();
      await container
          .read(courseStateNotifierProvider.notifier)
          .selectCourse('course_eng_01');
      await container
          .read(roadmapStateNotifierProvider.notifier)
          .loadRoadmap('course_eng_01');

      await tester.pumpWidget(
        UncontrolledProviderScope(
          container: container,
          child: MaterialApp(
            localizationsDelegates: AppStrings.localizationsDelegates,
            supportedLocales: AppStrings.supportedLocales,
            locale: const Locale('uz'),
            home: const AITutorScreen(),
          ),
        ),
      );
      await tester.pumpAndSettle();

      await tester.enterText(
        find.byType(TextField).first,
        'Salomlashish qoidasini tushuntiring',
      );
      await tester.pump();
      await tester.tap(find.byIcon(Icons.arrow_upward_rounded).last);
      await tester.pump(const Duration(milliseconds: 250));
      await tester.pumpAndSettle();

      expect(spyTutor.lastAskRequest, isNotNull);
      expect(spyTutor.lastAskRequest!.courseId, equals('course_eng_01'));
      expect(spyTutor.lastAskRequest!.skillId, equals('skill_eng_grammar'));
      expect(
        spyTutor.lastAskRequest!.lessonId,
        equals('lesson_eng_a1_m1_greetings'),
      );
      expect(
        spyTutor.lastAskRequest!.topic,
        equals('Salomlashish va tanishuv'),
      );
      expect(
        SeedLessonMaterializationTracker.permutedCount,
        equals(0),
        reason:
            'Live-mode AITutorScreen must NOT materialize offline seedLessons.',
      );

      // 3. Unknown lesson lookup permutes 0 lessons; repeated single-key lookup caches (permutes once)
      expect(SeedLessonCatalog.byId('lesson_non_existent_xyz'), isNull);
      expect(SeedLessonMaterializationTracker.permutedCount, equals(0));

      final singleLesson = SeedLessonCatalog.byId('lesson_eng_a1_m1_greetings');
      expect(singleLesson, isNotNull);
      expect(SeedLessonMaterializationTracker.permutedCount, equals(1));
      expect(
        identical(
          SeedLessonCatalog.byId('lesson_eng_a1_m1_greetings'),
          singleLesson,
        ),
        isTrue,
      );
      expect(SeedLessonMaterializationTracker.permutedCount, equals(1));
    },
  );
}
