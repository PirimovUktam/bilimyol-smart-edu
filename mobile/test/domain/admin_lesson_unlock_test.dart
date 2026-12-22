import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:bilimyol_mobile/app/providers.dart';
import 'package:bilimyol_mobile/data/datasources/computer_literacy_curriculum.dart';
import 'package:bilimyol_mobile/data/datasources/physics_curriculum.dart';
import 'package:bilimyol_mobile/data/datasources/roadmaps_data.dart';
import 'package:bilimyol_mobile/data/datasources/turkish_curriculum.dart';
import 'package:bilimyol_mobile/domain/entities/learner_profile.dart';
import 'package:bilimyol_mobile/domain/entities/learning_path_node.dart';
import 'package:bilimyol_mobile/domain/entities/lesson.dart';
import 'package:bilimyol_mobile/domain/personalization/learning_start.dart';
import 'package:bilimyol_mobile/domain/personalization/route_engine.dart';
import 'package:bilimyol_mobile/domain/repositories/i_learner_repository.dart';
import 'package:bilimyol_mobile/domain/repositories/i_lesson_repository.dart';
import 'package:bilimyol_mobile/domain/usecases/get_roadmap_use_case.dart';
import 'package:bilimyol_mobile/features/lesson/reading_position.dart';

LearnerProfile _buildProfile({
  String role = 'student',
  String accountStatus = 'active',
  List<String> completedNodeIds = const [],
  Map<String, InitialLevel> courseLevels = const {},
}) {
  return LearnerProfile(
    id: 'qa_user_1',
    name: 'QA',
    role: role,
    accountStatus: accountStatus,
    selectedCourseId: 'course_physics_01',
    goal: OnboardingGoal.mastery,
    dailyMinutes: 15,
    initialLevel: InitialLevel.beginner,
    courseLevels: courseLevels,
    xp: 0,
    streakDays: 0,
    lastActiveDate: '2026-12-22',
    scoresByCourse: const {},
    completedLessonIds: const [],
    completedNodeIds: completedNodeIds,
    completedReinforcementIds: const [],
    createdAt: 0,
  );
}

class _FakeLessonRepo implements ILessonRepository {
  final Map<String, List<LearningPathNode>> roadmaps;
  final Map<String, Lesson> lessons;

  _FakeLessonRepo({required this.roadmaps, this.lessons = const {}});

  @override
  Future<List<LearningPathNode>> getBaseRoadmapNodes(String courseId) async =>
      roadmaps[courseId] ?? const [];

  @override
  Future<Lesson?> getLessonById(String lessonId) async => lessons[lessonId];

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _FakeLearnerRepo implements ILearnerRepository {
  LearnerProfile profile;

  _FakeLearnerRepo(this.profile);

  @override
  Future<LearnerProfile> getProfile() async => profile;

  @override
  Future<List<LessonQuestionVariantState>> getLessonVariantState(
    String lessonId,
  ) async => const [];

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

void main() {
  final allRoadmaps = <String, List<LearningPathNode>>{
    ...seedRoadmapNodes,
    'course_physics_01': physicsRoadmapNodes,
    'course_turkish_01': turkishRoadmapNodes,
    'course_computer_literacy_01': computerLiteracyRoadmapNodes,
  };

  group('Admin & Super Admin unrestricted lesson unlock (Flutter)', () {
    test('hasFullLessonUnlock is true ONLY for active admin and super_admin', () {
      expect(_buildProfile(role: 'super_admin', accountStatus: 'active').hasFullLessonUnlock, isTrue);
      expect(_buildProfile(role: 'admin', accountStatus: 'active').hasFullLessonUnlock, isTrue);

      expect(_buildProfile(role: 'super_admin', accountStatus: 'suspended').hasFullLessonUnlock, isFalse);
      expect(_buildProfile(role: 'admin', accountStatus: 'suspended').hasFullLessonUnlock, isFalse);
      expect(_buildProfile(role: 'moderator', accountStatus: 'active').hasFullLessonUnlock, isFalse);
      expect(_buildProfile(role: 'teacher', accountStatus: 'active').hasFullLessonUnlock, isFalse);
      expect(_buildProfile(role: 'student', accountStatus: 'active').hasFullLessonUnlock, isFalse);
    });

    test('unlocks every roadmap node across all 6 courses for admin & super_admin', () async {
      for (final role in ['admin', 'super_admin']) {
        for (final entry in allRoadmaps.entries) {
          final courseId = entry.key;
          final baseNodes = entry.value;
          expect(baseNodes, isNotEmpty, reason: '$courseId roadmap must not be empty');
          final firstId = baseNodes.first.id;
          final profile = _buildProfile(
            role: role,
            accountStatus: 'active',
            completedNodeIds: [firstId],
          );

          final path = await GetRoadmapUseCase(
            _FakeLessonRepo(roadmaps: allRoadmaps),
            _FakeLearnerRepo(profile),
          ).execute(courseId);

          final locked = path.nodes.where((n) => n.status == NodeStatus.locked).toList();
          expect(locked, isEmpty, reason: '$role on $courseId must have 0 locked nodes');
          expect(
            path.nodes.firstWhere((n) => n.id == firstId).status,
            NodeStatus.completed,
          );
          for (final node in path.nodes) {
            expect(
              RouteEngine.canStartNode(
                node,
                profile.completedNodeIds,
                unlockAllNodes: true,
              ),
              isTrue,
            );
          }
        }
      }
    });

    test('unlocks server-mastery math nodes for admin/super_admin while locking students', () async {
      final masteryNodes = <LearningPathNode>[
        const LearningPathNode(
          id: 'math_m1',
          courseId: 'course_math_01',
          skillId: 's1',
          title: '1-mavzu',
          description: 'Asosiy',
          prerequisites: [],
          requiredScore: 80,
          status: NodeStatus.available,
          isReinforcement: false,
          targetLessonId: 'l1',
          estimatedMinutes: 10,
          order: 1,
          serverMastery: true,
        ),
        const LearningPathNode(
          id: 'math_m2',
          courseId: 'course_math_01',
          skillId: 's2',
          title: '2-mavzu',
          description: 'Keyingi',
          prerequisites: ['math_m1'],
          requiredScore: 80,
          status: NodeStatus.locked,
          isReinforcement: false,
          targetLessonId: 'l2',
          estimatedMinutes: 10,
          order: 2,
          serverMastery: true,
        ),
      ];

      final lessonRepo = _FakeLessonRepo(roadmaps: {'course_math_01': masteryNodes});

      final adminPath = await GetRoadmapUseCase(
        lessonRepo,
        _FakeLearnerRepo(_buildProfile(role: 'super_admin')),
      ).execute('course_math_01');
      expect(
        adminPath.nodes.firstWhere((n) => n.id == 'math_m2').status,
        NodeStatus.available,
      );

      final studentPath = await GetRoadmapUseCase(
        lessonRepo,
        _FakeLearnerRepo(_buildProfile(role: 'student')),
      ).execute('course_math_01');
      expect(
        studentPath.nodes.firstWhere((n) => n.id == 'math_m2').status,
        NodeStatus.locked,
      );
    });

    test('keeps downstream Physics lessons strictly locked for student, teacher, moderator, and suspended admin', () async {
      final lessonRepo = _FakeLessonRepo(roadmaps: allRoadmaps);
      final restricted = [
        _buildProfile(role: 'student', accountStatus: 'active'),
        _buildProfile(role: 'teacher', accountStatus: 'active'),
        _buildProfile(role: 'moderator', accountStatus: 'active'),
        _buildProfile(role: 'admin', accountStatus: 'suspended'),
        _buildProfile(role: 'super_admin', accountStatus: 'suspended'),
      ];

      for (final profile in restricted) {
        final path = await GetRoadmapUseCase(
          lessonRepo,
          _FakeLearnerRepo(profile),
        ).execute('course_physics_01');
        final lockedCount = path.nodes.where((n) => n.status == NodeStatus.locked).length;
        expect(
          lockedCount,
          greaterThan(0),
          reason: '${profile.role}/${profile.accountStatus} must keep downstream Physics nodes locked',
        );
      }
    });

    test('bypasses onboarding and foundation walls for active admin/super_admin only', () {
      final admin = _buildProfile(role: 'super_admin', accountStatus: 'active');
      final freshStudent = _buildProfile(role: 'student', accountStatus: 'active');
      final beginnerStudent = _buildProfile(
        role: 'student',
        accountStatus: 'active',
        courseLevels: const {'course_physics_01': InitialLevel.beginner},
      );

      expect(hasStartedCourse(physicsCourse, admin), isTrue);
      expect(pendingFoundationLesson(physicsCourse, admin), isNull);

      expect(hasStartedCourse(physicsCourse, freshStudent), isFalse);
      expect(pendingFoundationLesson(physicsCourse, beginnerStudent), isNotNull);
    });

    test('LessonSessionNotifier lets admin/super_admin jump straight to and past Physics Virtual Lab while gating students', () async {
      final labLesson = physicsLessons.values.firstWhere(
        (l) => l.steps.any((s) => s.physicsLab != null),
      );
      final labIndex = labLesson.steps.indexWhere((s) => s.physicsLab != null);
      expect(labIndex, greaterThanOrEqualTo(0));
      expect(labIndex, lessThan(labLesson.steps.length - 1));

      // Unrestricted reading position clamp check
      final lastStep = labLesson.steps.length - 1;
      expect(
        LessonReadingPositionStore.clampStepIndex(labLesson, lastStep, unrestricted: true),
        lastStep,
      );
      expect(
        LessonReadingPositionStore.clampStepIndex(labLesson, lastStep, unrestricted: false),
        lessThanOrEqualTo(labIndex),
      );

      // 1. Student blocked from jumping past uncompleted Physics Lab
      final studentRepo = _FakeLearnerRepo(_buildProfile(role: 'student'));
      final lessonRepo = _FakeLessonRepo(
        roadmaps: allRoadmaps,
        lessons: {labLesson.id: labLesson},
      );
      final studentContainer = ProviderContainer(
        overrides: [
          learnerRepositoryProvider.overrideWithValue(studentRepo),
          lessonRepositoryProvider.overrideWithValue(lessonRepo),
        ],
      );
      addTearDown(studentContainer.dispose);
      await studentContainer.read(learnerStateNotifierProvider.notifier).loadProfile();
      await studentContainer.read(lessonSessionNotifierProvider.notifier).startLesson(labLesson.id);
      studentContainer.read(lessonSessionNotifierProvider.notifier).jumpToStep(lastStep, uiLocale: 'uz');
      expect(studentContainer.read(lessonSessionNotifierProvider).currentStepIndex, isNot(lastStep));
      expect(studentContainer.read(lessonSessionNotifierProvider).answerError, isNotNull);

      // 2. Super admin jumps directly to lab and past lab freely
      final adminRepo = _FakeLearnerRepo(_buildProfile(role: 'super_admin'));
      final adminContainer = ProviderContainer(
        overrides: [
          learnerRepositoryProvider.overrideWithValue(adminRepo),
          lessonRepositoryProvider.overrideWithValue(lessonRepo),
        ],
      );
      addTearDown(adminContainer.dispose);
      await adminContainer.read(learnerStateNotifierProvider.notifier).loadProfile();
      await adminContainer.read(lessonSessionNotifierProvider.notifier).startLesson(labLesson.id);
      adminContainer.read(lessonSessionNotifierProvider.notifier).jumpToStep(labIndex, uiLocale: 'uz');
      expect(adminContainer.read(lessonSessionNotifierProvider).currentStepIndex, labIndex);
      await adminContainer.read(lessonSessionNotifierProvider.notifier).nextStep(uiLocale: 'uz');
      expect(adminContainer.read(lessonSessionNotifierProvider).currentStepIndex, labIndex + 1);
      expect(adminContainer.read(lessonSessionNotifierProvider).answerError, isNull);
    });
  });
}
