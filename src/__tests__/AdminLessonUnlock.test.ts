import { describe, expect, it, beforeEach } from 'vitest';
import { RouteEngine } from '@/domain/personalization/RouteEngine';
import { GetRoadmapUseCase } from '@/domain/usecases/GetRoadmapUseCase';
import { isAdminLessonUnlockRole, type LearnerProfile } from '@/domain/entities/LearnerProfile';
import { hasStartedCourse, pendingFoundationLessons } from '@/domain/personalization/learningStart';
import { readLessonPosition, saveLessonPosition, clearLessonPosition } from '@/features/lesson/readingPosition';
import { SEED_ROADMAP_NODES } from '@/data/datasources/roadmaps';
import { PHYSICS_ROADMAP, PHYSICS_LESSONS } from '@/data/datasources/physics';
import { TURKISH_ROADMAP } from '@/data/datasources/turkish';
import { COMPUTER_LITERACY_ROADMAP } from '@/data/datasources/computerLiteracy';
import { SEED_COURSES } from '@/data/datasources/courses';
import { useLearnerStore } from '@/app/store/useLearnerStore';
import { useLessonStore } from '@/app/store/useLessonStore';
import type { ILessonRepository } from '@/domain/repositories/ILessonRepository';
import type { ILearnerRepository } from '@/domain/repositories/ILearnerRepository';
import type { LearningPathNode } from '@/domain/entities/LearningPathNode';

const ALL_COURSE_ROADMAPS: Record<string, LearningPathNode[]> = {
  ...SEED_ROADMAP_NODES,
  course_physics_01: PHYSICS_ROADMAP,
  course_turkish_01: TURKISH_ROADMAP,
  course_computer_literacy_01: COMPUTER_LITERACY_ROADMAP,
};

function buildProfile(overrides: Partial<LearnerProfile> = {}): LearnerProfile {
  return {
    id: 'user-qa-1',
    name: 'Test',
    firstName: 'Test',
    lastName: 'User',
    email: 'test@bilimyol.uz',
    role: 'student',
    accountStatus: 'active',
    selectedCourseId: 'course_physics_01',
    goal: 'mastery',
    dailyMinutes: 15,
    initialLevel: 'beginner',
    courseLevels: {},
    xp: 0,
    streakDays: 0,
    lastActiveDate: '',
    scoresByCourse: {},
    completedLessonIds: [],
    completedNodeIds: [],
    completedReinforcementIds: [],
    createdAt: 0,
    ...overrides,
  };
}

describe('Admin & Super Admin unrestricted lesson unlock (Web)', () => {
  beforeEach(() => {
    useLessonStore.getState().clearSession();
    useLearnerStore.getState().clearSession();
  });

  it('grants full lesson unlock ONLY to active admin and super_admin roles', () => {
    expect(isAdminLessonUnlockRole('super_admin', 'active')).toBe(true);
    expect(isAdminLessonUnlockRole('admin', 'active')).toBe(true);
    expect(isAdminLessonUnlockRole('admin', undefined)).toBe(true);

    expect(isAdminLessonUnlockRole('super_admin', 'suspended')).toBe(false);
    expect(isAdminLessonUnlockRole('admin', 'suspended')).toBe(false);
    expect(isAdminLessonUnlockRole('moderator', 'active')).toBe(false);
    expect(isAdminLessonUnlockRole('teacher', 'active')).toBe(false);
    expect(isAdminLessonUnlockRole('student', 'active')).toBe(false);
    expect(isAdminLessonUnlockRole(undefined, 'active')).toBe(false);
  });

  it('unlocks every roadmap node across all 6 courses for admin and super_admin while preserving completed state', async () => {
    const courseIds = Object.keys(ALL_COURSE_ROADMAPS);
    expect(courseIds).toContain('course_math_01');
    expect(courseIds).toContain('course_physics_01');
    expect(courseIds).toContain('course_eng_01');
    expect(courseIds).toContain('course_turkish_01');
    expect(courseIds).toContain('course_computer_literacy_01');
    expect(courseIds).toContain('course_logic');

    for (const role of ['admin', 'super_admin'] as const) {
      for (const courseId of courseIds) {
        const baseNodes = ALL_COURSE_ROADMAPS[courseId];
        expect(baseNodes.length, `${courseId} roadmap must not be empty`).toBeGreaterThan(0);
        const firstNodeId = baseNodes[0]?.id;
        const profile = buildProfile({
          role,
          accountStatus: 'active',
          completedNodeIds: firstNodeId ? [firstNodeId] : [],
        });
        const lessonRepo = {
          getBaseRoadmapNodes: async () => baseNodes,
        } as unknown as ILessonRepository;
        const learnerRepo = {
          getProfile: async () => profile,
        } as unknown as ILearnerRepository;

        const path = await new GetRoadmapUseCase(lessonRepo, learnerRepo).execute(courseId);
        const lockedNodes = path.nodes.filter((n) => n.status === 'locked');
        expect(lockedNodes, `${role} on ${courseId} must have 0 locked nodes`).toHaveLength(0);
        if (firstNodeId) {
          expect(path.nodes.find((n) => n.id === firstNodeId)?.status).toBe('completed');
        }
        for (const node of path.nodes) {
          expect(RouteEngine.canStartNode(node, profile.completedNodeIds, true)).toBe(true);
        }
      }
    }
  });

  it('unlocks server-mastery math nodes when admin/super_admin profile is active, and keeps them locked for non-admins', async () => {
    const masteryNodes: LearningPathNode[] = [
      {
        id: 'node_math_1',
        courseId: 'course_math_01',
        skillId: 'skill_1',
        title: '1-mavzu',
        description: 'Asosiy',
        prerequisites: [],
        requiredScore: 80,
        status: 'available',
        targetLessonId: 'lesson_math_1',
        estimatedMinutes: 10,
        order: 1,
        mastery: {
          state: 'not_started',
          answered: 0,
          correct: 0,
          requiredItems: 4,
          requiredScore: 80,
          passedCheckpoints: 0,
          requiredCheckpoints: 2,
          reviewDue: false,
        },
      },
      {
        id: 'node_math_2',
        courseId: 'course_math_01',
        skillId: 'skill_2',
        title: '2-mavzu',
        description: 'Keyingi',
        prerequisites: ['node_math_1'],
        requiredScore: 80,
        status: 'locked',
        targetLessonId: 'lesson_math_2',
        estimatedMinutes: 10,
        order: 2,
        mastery: {
          state: 'not_started',
          answered: 0,
          correct: 0,
          requiredItems: 4,
          requiredScore: 80,
          passedCheckpoints: 0,
          requiredCheckpoints: 2,
          reviewDue: false,
        },
      },
    ];

    const lessonRepo = {
      getBaseRoadmapNodes: async () => masteryNodes,
    } as unknown as ILessonRepository;

    const superAdminPath = await new GetRoadmapUseCase(lessonRepo, {
      getProfile: async () => buildProfile({ role: 'super_admin', accountStatus: 'active' }),
    } as unknown as ILearnerRepository).execute('course_math_01');
    expect(superAdminPath.nodes.find((n) => n.id === 'node_math_2')?.status).toBe('available');

    const studentPath = await new GetRoadmapUseCase(lessonRepo, {
      getProfile: async () => buildProfile({ role: 'student', accountStatus: 'active' }),
    } as unknown as ILearnerRepository).execute('course_math_01');
    expect(studentPath.nodes.find((n) => n.id === 'node_math_2')?.status).toBe('locked');
  });

  it('keeps downstream Physics lessons strictly locked for student, teacher, moderator, and suspended admin', async () => {
    const lessonRepo = {
      getBaseRoadmapNodes: async () => PHYSICS_ROADMAP,
    } as unknown as ILessonRepository;

    const restrictedProfiles = [
      buildProfile({ role: 'student', accountStatus: 'active' }),
      buildProfile({ role: 'teacher', accountStatus: 'active' }),
      buildProfile({ role: 'moderator', accountStatus: 'active' }),
      buildProfile({ role: 'admin', accountStatus: 'suspended' }),
      buildProfile({ role: 'super_admin', accountStatus: 'suspended' }),
    ];

    for (const profile of restrictedProfiles) {
      const path = await new GetRoadmapUseCase(lessonRepo, {
        getProfile: async () => profile,
      } as unknown as ILearnerRepository).execute('course_physics_01');
      const lockedCount = path.nodes.filter((n) => n.status === 'locked').length;
      expect(lockedCount, `${profile.role}/${profile.accountStatus} must remain locked`).toBeGreaterThan(0);
    }
  });

  it('bypasses onboarding and foundation lesson walls for admin/super_admin without affecting students', () => {
    const physicsCourse = SEED_COURSES.find((c) => c.id === 'course_physics_01')!;
    const freshAdmin = buildProfile({ role: 'super_admin', accountStatus: 'active', courseLevels: {} });
    const freshStudent = buildProfile({
      role: 'student',
      accountStatus: 'active',
      courseLevels: { course_physics_01: 'beginner' },
    });

    expect(hasStartedCourse(physicsCourse, freshAdmin)).toBe(true);
    expect(pendingFoundationLessons(physicsCourse, freshAdmin, 'beginner')).toEqual([]);

    expect(hasStartedCourse(physicsCourse, buildProfile({ role: 'student' }))).toBe(false);
    expect(pendingFoundationLessons(physicsCourse, freshStudent, 'beginner').length).toBeGreaterThan(0);
  });

  it('allows admin/super_admin to advance freely past Physics virtual lab steps while gating students', async () => {
    const physicsLessonWithLab = Object.values(PHYSICS_LESSONS).find(
      (l) => l.courseId === 'course_physics_01' && l.steps.some((s) => Boolean(s.physicsLab)),
    )!;
    expect(physicsLessonWithLab).toBeDefined();
    const labStepIndex = physicsLessonWithLab.steps.findIndex((s) => Boolean(s.physicsLab));
    expect(labStepIndex).toBeGreaterThanOrEqual(0);
    expect(labStepIndex).toBeLessThan(physicsLessonWithLab.steps.length - 1);

    // 1. Student stays gated at the uncompleted Physics Virtual Lab step
    useLearnerStore.setState({ profile: buildProfile({ role: 'student', accountStatus: 'active' }) });
    useLessonStore.setState({
      currentLesson: physicsLessonWithLab,
      currentStepIndex: labStepIndex,
      completedPracticeStepIds: [],
      error: null,
    });
    await useLessonStore.getState().nextStep();
    expect(useLessonStore.getState().currentStepIndex).toBe(labStepIndex);
    expect(useLessonStore.getState().error).toBeTruthy();

    // 2. Active super_admin advances past the lab step freely without being blocked
    useLearnerStore.setState({ profile: buildProfile({ role: 'super_admin', accountStatus: 'active' }) });
    useLessonStore.setState({ error: null });
    await useLessonStore.getState().nextStep();
    expect(useLessonStore.getState().currentStepIndex).toBe(labStepIndex + 1);
    expect(useLessonStore.getState().error).toBeNull();

    // 3. Reading position restores unrestricted for admin, clamped for student
    const memStorage = new Map<string, string>();
    const prevSessionStorage = (globalThis as { sessionStorage?: Storage }).sessionStorage;
    Object.defineProperty(globalThis, 'sessionStorage', {
      configurable: true,
      value: {
        getItem: (k: string) => memStorage.get(k) ?? null,
        setItem: (k: string, v: string) => { memStorage.set(k, v); },
        removeItem: (k: string) => { memStorage.delete(k); },
      },
    });
    try {
      clearLessonPosition('admin-1', physicsLessonWithLab);
      const targetStep = physicsLessonWithLab.steps.length - 1;
      saveLessonPosition('admin-1', physicsLessonWithLab, targetStep, true);
      expect(readLessonPosition('admin-1', physicsLessonWithLab, true)).toBe(targetStep);
      expect(readLessonPosition('admin-1', physicsLessonWithLab, false)).toBeLessThanOrEqual(labStepIndex);
      clearLessonPosition('admin-1', physicsLessonWithLab);
    } finally {
      Object.defineProperty(globalThis, 'sessionStorage', {
        configurable: true,
        value: prevSessionStorage,
      });
    }
  });
});
