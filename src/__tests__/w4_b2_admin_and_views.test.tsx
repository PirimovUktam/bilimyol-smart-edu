// @vitest-environment jsdom
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('canvas-confetti', () => ({
  default: vi.fn(),
}));

const mockBackend = vi.hoisted(() => ({
  configured: true,
  requests: [] as Array<{ url: string; method: string; body: unknown }>,
  rpcCalls: [] as Array<{ fn: string; args: Record<string, unknown> }>,
  courseRows: [] as Array<Record<string, unknown>>,
  skillRows: [] as Array<Record<string, unknown>>,
  lessonRows: [] as Array<Record<string, unknown>>,
  questionRows: [] as Array<Record<string, unknown>>,
  getUser: vi.fn(),
}));

function makeSupabaseResponse(urlStr: string, method: string, body: unknown): Response {
  const url = new URL(urlStr);
  if (url.pathname.startsWith('/rest/v1/rpc/')) {
    const fn = url.pathname.replace('/rest/v1/rpc/', '');
    const parsedBody = typeof body === 'string' && body ? (JSON.parse(body) as Record<string, unknown>) : {};
    mockBackend.rpcCalls.push({ fn, args: parsedBody });
    if (fn === 'admin_archive_course') {
      return Response.json({ id: parsedBody.p_course_id, is_archived: parsedBody.p_archived ?? true, is_active: !(parsedBody.p_archived ?? true) });
    }
    if (fn === 'admin_archive_skill') {
      return Response.json({ id: parsedBody.p_skill_id, course_id: 'course_math_01', is_archived: parsedBody.p_archived ?? true });
    }
    if (fn === 'admin_archive_lesson') {
      return Response.json({ id: parsedBody.p_lesson_id, course_id: 'course_math_01', is_archived: parsedBody.p_archived ?? true });
    }
    if (fn === 'admin_archive_question') {
      return Response.json({ id: parsedBody.p_question_id, course_id: 'course_math_01', is_archived: parsedBody.p_archived ?? true });
    }
    return Response.json({ saved: true });
  }

  if (url.pathname === '/rest/v1/courses') {
    const isArchivedParam = url.searchParams.get('is_archived');
    const idParam = url.searchParams.get('id');
    let rows = mockBackend.courseRows;
    if (isArchivedParam === 'eq.false') {
      rows = rows.filter((r) => r.is_archived !== true);
    }
    if (idParam?.startsWith('eq.')) {
      const targetId = idParam.slice(3);
      rows = rows.filter((r) => r.id === targetId);
      const accept = '';
      void accept;
      if (url.searchParams.get('select') === '*' && idParam) {
        return Response.json(rows[0] ?? null);
      }
    }
    return Response.json(rows);
  }

  if (url.pathname === '/rest/v1/learner_lessons') {
    return Response.json(mockBackend.lessonRows);
  }

  if (url.pathname === '/rest/v1/skills') {
    const isArchivedParam = url.searchParams.get('is_archived');
    let rows = mockBackend.skillRows;
    if (isArchivedParam === 'eq.false') {
      rows = rows.filter((r) => r.is_archived !== true);
    }
    return Response.json(rows);
  }

  if (url.pathname === '/rest/v1/learner_questions') {
    return Response.json(mockBackend.questionRows.filter((r) => r.is_archived !== true));
  }

  if (url.pathname === '/rest/v1/admin_lessons') {
    return Response.json(mockBackend.lessonRows);
  }

  if (url.pathname === '/rest/v1/admin_questions') {
    return Response.json(mockBackend.questionRows);
  }

  return Response.json([]);
}

vi.mock('@/core/config/supabase', async () => {
  const { createClient } = await vi.importActual<typeof import('@supabase/supabase-js')>('@supabase/supabase-js');
  const client = createClient('http://127.0.0.1:54321', 'w4b2-test-anon-key', {
    global: {
      fetch: async (input, init) => {
        const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
        const method = init?.method ?? (input instanceof Request ? input.method : 'GET');
        const body = init?.body ?? null;
        mockBackend.requests.push({ url, method, body });
        return makeSupabaseResponse(url, method, body);
      },
    },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return {
    get isSupabaseConfigured() {
      return mockBackend.configured;
    },
    supabase: client,
  };
});

import { supabase } from '@/core/config/supabase';
import { adminContentService, clearAdminDemoStores } from '@/data/services/AdminContentService';
import { supabaseCourseRepository } from '@/data/repositories/SupabaseCourseRepository';
import { AdminDashboardView } from '@/features/admin/AdminDashboardView';
import { InteractiveLessonView } from '@/features/lesson/InteractiveLessonView';
import { ProgressView } from '@/features/progress/ProgressView';
import { RoadmapView } from '@/features/roadmap/RoadmapView';
import { ProfileView } from '@/features/profile/ProfileView';
import { AuthProvider } from '@/core/context/AuthContext';
import { useCourseStore } from '@/app/store/useCourseStore';
import { useLearnerStore } from '@/app/store/useLearnerStore';
import { useLessonStore } from '@/app/store/useLessonStore';
import { useRoadmapStore } from '@/app/store/useRoadmapStore';
import { setDemoRuntimeActive } from '@/core/runtime/demoRuntime';
import { usePreferences } from '@/core/preferences/preferences';
import type { Course } from '@/domain/entities/Course';
import type { LearnerProfile } from '@/domain/entities/LearnerProfile';
import type { Lesson } from '@/domain/entities/Lesson';
import type { LearningPath } from '@/domain/entities/LearningPathNode';

function deferred<T>() {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
}

const makeCourse = (id: string, title: string, subject: Course['subject']): Course => ({
  id,
  title,
  subject,
  description: `${title} description`,
  iconName: 'BookOpen',
  primaryColor: '#4F46E5',
  secondaryColor: '#818CF8',
  skills: [],
  lessons: [],
  isActive: true,
});

const makeProfile = (courseId = 'course_math_01'): LearnerProfile => ({
  id: 'learner-w4b2-views',
  name: 'Aziza',
  firstName: 'Aziza',
  lastName: 'Karimova',
  selectedCourseId: courseId,
  goal: 'mastery',
  dailyMinutes: 15,
  initialLevel: 'intermediate',
  courseLevels: { [courseId]: 'intermediate' },
  xp: 120,
  streakDays: 3,
  lastActiveDate: '2026-11-30',
  scoresByCourse: {},
  completedLessonIds: [],
  completedNodeIds: [],
  completedReinforcementIds: [],
  createdAt: 1000,
});

describe('W4-B2 Admin CMS Soft Archival & Learner Views Sync', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    setDemoRuntimeActive(false);
    clearAdminDemoStores();
    mockBackend.configured = true;
    mockBackend.requests = [];
    mockBackend.rpcCalls = [];
    mockBackend.courseRows = [
      {
        id: 'course_math_01',
        title: 'Matematika',
        subject: 'mathematics',
        description: 'Matematika',
        is_active: true,
        is_archived: false,
      },
      {
        id: 'course_archived_01',
        title: 'Arxivlangan Fan',
        subject: 'other',
        description: 'Hidden archived',
        is_active: false,
        is_archived: true,
      },
    ];
    mockBackend.skillRows = [
      {
        id: 'skill_math_functions',
        course_id: 'course_math_01',
        name: 'Funksiyalar',
        code: 'MATH_FUNC',
        description: 'Funksiyalar',
        order_index: 1,
        icon_name: 'Target',
        is_archived: false,
      },
      {
        id: 'skill_math_archived',
        course_id: 'course_math_01',
        name: 'Arxiv Ko‘nikma',
        code: 'MATH_ARCH',
        description: 'Arxiv',
        order_index: 2,
        icon_name: 'Target',
        is_archived: true,
      },
    ];
    mockBackend.lessonRows = [
      {
        id: 'lesson_math_functions_01',
        course_id: 'course_math_01',
        skill_id: 'skill_math_functions',
        title: 'Funksiya',
        estimated_minutes: 10,
        summary: 'Summary',
        is_published: true,
        is_archived: false,
      },
    ];
    mockBackend.questionRows = [
      {
        id: 'q_math_active',
        course_id: 'course_math_01',
        skill_id: 'skill_math_functions',
        text: 'Active question?',
        options: ['A', 'B', 'C', 'D'],
        correct_index: 0,
        difficulty: 'easy',
        explanation: 'Exp',
        is_placement: true,
        is_archived: false,
      },
      {
        id: 'q_math_archived',
        course_id: 'course_math_01',
        skill_id: 'skill_math_functions',
        text: 'Archived question?',
        options: ['A', 'B', 'C', 'D'],
        correct_index: 1,
        difficulty: 'easy',
        explanation: 'Exp',
        is_placement: true,
        is_archived: true,
      },
    ];
    vi.spyOn(supabase.auth, 'getUser').mockResolvedValue({
      data: { user: { id: 'admin-w4b2-1', email: 'admin@bilimyol.uz' } as never },
      error: null,
    });
    localStorage.clear();
    sessionStorage.clear();
    useLearnerStore.getState().clearSession();
    useCourseStore.getState().clearSession();
    useRoadmapStore.getState().clearSession();
    useLessonStore.getState().clearSession();
    await usePreferences.getState().setLanguage('uz', false);
    window.scrollTo = vi.fn();
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
    setDemoRuntimeActive(false);
    clearAdminDemoStores();
  });

  // =========================================================================
  // FIX-P1-49: AdminContentService soft-archival + SupabaseCourseRepository
  // =========================================================================
  describe('FIX-P1-49: AdminContentService soft-archival & SupabaseCourseRepository filtering', () => {
    it('archives courses, skills, lessons, and questions via Migration #41 admin_archive_* RPCs without hard-deleting', async () => {
      await adminContentService.deleteCourse('course_math_01');
      await adminContentService.deleteSkill('skill_math_functions');
      await adminContentService.deleteLesson('lesson_math_functions_01');
      await adminContentService.deleteQuestion('q_math_active');

      expect(mockBackend.rpcCalls).toEqual([
        { fn: 'admin_archive_course', args: { p_course_id: 'course_math_01', p_archived: true } },
        { fn: 'admin_archive_skill', args: { p_skill_id: 'skill_math_functions', p_archived: true } },
        { fn: 'admin_archive_lesson', args: { p_lesson_id: 'lesson_math_functions_01', p_archived: true } },
        { fn: 'admin_archive_question', args: { p_question_id: 'q_math_active', p_archived: true } },
      ]);
      expect(mockBackend.requests.filter((r) => r.method === 'DELETE')).toHaveLength(0);

      // Restore toggles use the same RPCs with p_archived: false
      mockBackend.rpcCalls = [];
      await adminContentService.toggleCourseArchive('course_math_01', false);
      await adminContentService.toggleSkillArchive('skill_math_functions', false);
      await adminContentService.toggleLessonArchive('lesson_math_functions_01', false);
      await adminContentService.toggleQuestionArchive('q_math_active', false);

      expect(mockBackend.rpcCalls).toEqual([
        { fn: 'admin_archive_course', args: { p_course_id: 'course_math_01', p_archived: false } },
        { fn: 'admin_archive_skill', args: { p_skill_id: 'skill_math_functions', p_archived: false } },
        { fn: 'admin_archive_lesson', args: { p_lesson_id: 'lesson_math_functions_01', p_archived: false } },
        { fn: 'admin_archive_question', args: { p_question_id: 'q_math_active', p_archived: false } },
      ]);

      // Admin CMS projections preserve isArchived across courses, skills, lessons, questions
      const courses = await adminContentService.getCourses();
      expect(courses.find((c) => c.id === 'course_archived_01')?.isArchived).toBe(true);
      expect(courses.find((c) => c.id === 'course_math_01')?.isArchived).toBe(false);

      const skills = await adminContentService.getSkills('course_math_01');
      expect(skills.rows.find((s) => s.id === 'skill_math_archived')?.isArchived).toBe(true);
      expect(skills.rows.find((s) => s.id === 'skill_math_functions')?.isArchived).toBe(false);

      const questions = await adminContentService.getQuestions('course_math_01');
      expect(questions.rows.find((q) => q.id === 'q_math_archived')?.isArchived).toBe(true);
      expect(questions.rows.find((q) => q.id === 'q_math_active')?.isArchived).toBe(false);
    });

    it('excludes archived courses, skills, and placement questions in SupabaseCourseRepository', async () => {
      const courses = await supabaseCourseRepository.getAllCourses();
      expect(courses.map((c) => c.id)).toEqual(['course_math_01']);

      const archivedCourse = await supabaseCourseRepository.getCourseById('course_archived_01');
      expect(archivedCourse).toBeNull();

      const skills = await supabaseCourseRepository.getSkillsByCourseId('course_math_01');
      expect(skills.map((s) => s.id)).toEqual(['skill_math_functions']);

      const placement = await supabaseCourseRepository.getPlacementQuestions('course_math_01');
      expect(placement.map((q) => q.id)).toEqual(['q_math_active']);

      const courseUrl = new URL(
        mockBackend.requests.find((r) => r.url.includes('/rest/v1/courses'))!.url,
      );
      expect(courseUrl.searchParams.get('is_archived')).toBe('eq.false');

      const skillsUrl = new URL(
        mockBackend.requests.find((r) => r.url.includes('/rest/v1/skills'))!.url,
      );
      expect(skillsUrl.searchParams.get('is_archived')).toBe('eq.false');
    });

    it('renders archive/restore controls across courses, skills, lessons, and questions in AdminDashboardView without violating W4-B1 architecture boundaries', async () => {
      const adminViewSrc = fs.readFileSync(
        path.resolve(process.cwd(), 'src/features/admin/AdminDashboardView.tsx'),
        'utf8',
      );
      expect(adminViewSrc).not.toMatch(/from\s+['"](?:@\/|\.\.\/)+(?:data\/|core\/config\/supabase)/);

      setDemoRuntimeActive(true);
      mockBackend.configured = false;
      await adminContentService.getCourses();

      render(<AdminDashboardView />);

      // Courses tab has archive toggle button and shows Archived badge after toggle
      const courseArchiveBtns = await screen.findAllByRole(
        'button',
        { name: /Arxivga joylash|Arxivdan chiqarish/i },
        { timeout: 5000 },
      );
      expect(courseArchiveBtns.length).toBeGreaterThan(0);
      fireEvent.click(courseArchiveBtns[0]);
      await waitFor(() => {
        expect(screen.getAllByText('Arxivlangan').length).toBeGreaterThan(0);
      });

      // Skills tab has archive toggle button
      fireEvent.click(screen.getByRole('button', { name: /Ko‘nikmalar/i }));
      const skillArchiveBtns = await screen.findAllByRole('button', { name: /Arxivga joylash|Arxivdan chiqarish/i });
      expect(skillArchiveBtns.length).toBeGreaterThan(0);
      fireEvent.click(skillArchiveBtns[0]);
      await waitFor(() => {
        expect(screen.getAllByText('Arxivlangan').length).toBeGreaterThan(0);
      });

      // Questions tab has archive toggle button
      fireEvent.click(screen.getByRole('button', { name: /Test Savollari/i }));
      const questionArchiveBtns = await screen.findAllByRole('button', { name: /Arxivga joylash|Arxivdan chiqarish/i });
      expect(questionArchiveBtns.length).toBeGreaterThan(0);
      fireEvent.click(questionArchiveBtns[0]);
      await waitFor(() => {
        expect(screen.getAllByText('Arxivlangan').length).toBeGreaterThan(0);
      });
    });
  });

  // =========================================================================
  // FIX-P1-38: Learner Views Sync, Stale Course Guard & Write Failure UI
  // =========================================================================
  describe('FIX-P1-38: InteractiveLessonView, ProgressView, RoadmapView, and ProfileView sync', () => {
    it('InteractiveLessonView ReinforcementModal onSuccess refreshes both useLearnerStore.loadProfile and useRoadmapStore.loadRoadmap', async () => {
      setDemoRuntimeActive(true);
      mockBackend.configured = false;

      const mathCourse = makeCourse('course_math_01', 'Matematika', 'mathematics');
      const lesson: Lesson = {
        id: 'lesson_math_reinf_sync',
        courseId: 'course_math_01',
        skillId: 'skill_math_algebra',
        title: 'Kvadrat tenglama',
        estimatedMinutes: 10,
        summary: 'Summary',
        steps: [
          {
            id: 'step_1',
            stepNumber: 1,
            type: 'concept',
            title: 'Tushuncha',
            content: 'Matn',
          },
        ],
        reinforcementExercise: {
          id: 'q_reinf_sync_1',
          courseId: 'course_math_01',
          skillId: 'skill_math_algebra',
          text: '2 + 2 nechiga teng?',
          options: ['3', '4', '5', '6'],
          correctIndex: 1,
          difficulty: 'easy',
          explanation: '2 + 2 = 4',
        },
      };

      useCourseStore.setState({ activeCourse: mathCourse, activeCourseSkills: [] });
      useLearnerStore.setState({ profile: makeProfile('course_math_01'), isLoading: false });
      useLessonStore.setState({
        currentLesson: lesson,
        currentStepIndex: 0,
        isLoading: false,
        showReinforcementModal: true,
        loadLesson: vi.fn().mockResolvedValue(undefined),
        clearSession: vi.fn(),
      });

      const loadProfileSpy = vi.fn().mockResolvedValue(undefined);
      const loadRoadmapSpy = vi.fn().mockResolvedValue(undefined);
      const completeReinforcementSpy = vi.fn().mockResolvedValue({
        isCorrect: true,
        oldScore: 40,
        newScore: 70,
        xpAwarded: 15,
        updatedRoadmap: {
          id: 'roadmap_course_math_01',
          courseId: 'course_math_01',
          title: 'Matematika',
          activeNodeId: 'node_1',
          updatedAt: Date.now(),
          nodes: [],
        },
      });
      useLearnerStore.setState({ loadProfile: loadProfileSpy });
      useRoadmapStore.setState({
        loadRoadmap: loadRoadmapSpy,
        completeReinforcement: completeReinforcementSpy,
      });

      const onFinish = vi.fn();
      localStorage.setItem(
        'bilimyol_auth_session',
        JSON.stringify({
          isDemoMode: true,
          profile: {
            id: 'learner-w4b2-views',
            email: 'aziza@bilimyol.uz',
            firstName: 'Aziza',
            lastName: 'Karimova',
            role: 'student',
          },
        }),
      );
      render(
        <AuthProvider>
          <InteractiveLessonView
            lessonId="lesson_math_reinf_sync"
            onFinish={onFinish}
            onBackToRoadmap={vi.fn()}
          />
        </AuthProvider>,
      );

      const optionBtn = await screen.findByRole('button', { name: /B\s*4/i }, { timeout: 5000 });
      fireEvent.click(optionBtn);
      fireEvent.click(screen.getByRole('button', { name: /Tekshirish/i }));

      const continueBtn = await screen.findByRole('button', { name: /Davom etish/i });
      fireEvent.click(continueBtn);

      expect(onFinish).toHaveBeenCalledTimes(1);
      await waitFor(() => {
        expect(loadProfileSpy).toHaveBeenCalledTimes(1);
        expect(loadRoadmapSpy).toHaveBeenCalledWith('course_math_01');
      });
    });

    it('ProgressView loads useRoadmapStore.loadRoadmap(courseId) on mount (F5) for non-Math courses (course_eng_01, course_it)', async () => {
      setDemoRuntimeActive(true);
      mockBackend.configured = false;

      const engCourse = makeCourse('course_eng_01', 'Ingliz tili', 'english');
      const itCourse = makeCourse('course_it', 'IT va Kodlash', 'it');
      const loadRoadmapSpy = vi.fn().mockResolvedValue(undefined);

      useCourseStore.setState({
        courses: [engCourse, itCourse],
        activeCourse: engCourse,
        activeCourseSkills: [],
      });
      useLearnerStore.setState({
        profile: makeProfile('course_eng_01'),
        getDailyActivity: vi.fn().mockResolvedValue([]),
      });
      useRoadmapStore.setState({
        roadmap: null,
        loadRoadmap: loadRoadmapSpy,
      });

      const { unmount } = render(
        <ProgressView
          onContinueLesson={vi.fn()}
          onOpenRoadmap={vi.fn()}
          onOpenKnowledgeMap={vi.fn()}
        />,
      );

      await waitFor(() => {
        expect(loadRoadmapSpy).toHaveBeenCalledWith('course_eng_01');
      });
      unmount();

      loadRoadmapSpy.mockClear();
      useCourseStore.setState({ activeCourse: itCourse });
      useLearnerStore.setState({ profile: makeProfile('course_it') });
      useRoadmapStore.setState({ roadmap: null, loadRoadmap: loadRoadmapSpy });

      render(
        <ProgressView
          onContinueLesson={vi.fn()}
          onOpenRoadmap={vi.fn()}
          onOpenKnowledgeMap={vi.fn()}
        />,
      );

      await waitFor(() => {
        expect(loadRoadmapSpy).toHaveBeenCalledWith('course_it');
      });
    });

    it('RoadmapView loadPractice ignores stale resolvePracticeLesson results after switching courses', async () => {
      setDemoRuntimeActive(true);
      mockBackend.configured = false;

      const mathCourse = makeCourse('course_math_01', 'Matematika', 'mathematics');
      const engCourse = makeCourse('course_eng_01', 'Ingliz tili', 'english');

      const mathRoadmap: LearningPath = {
        id: 'roadmap_course_math_01',
        courseId: 'course_math_01',
        title: 'Matematika',
        activeNodeId: 'reinf_node_math_1',
        updatedAt: 1000,
        nodes: [
          {
            id: 'node_math_1',
            courseId: 'course_math_01',
            skillId: 'skill_math_algebra',
            title: 'Algebra',
            description: 'Algebra',
            prerequisites: [],
            requiredScore: 70,
            status: 'available',
            isReinforcement: false,
            targetLessonId: 'lesson_math_algebra_01',
            estimatedMinutes: 10,
            order: 1,
          },
          {
            id: 'reinf_node_math_1',
            courseId: 'course_math_01',
            skillId: 'skill_math_algebra',
            title: 'Algebra mashqi',
            description: 'Mashq',
            prerequisites: [],
            requiredScore: 70,
            status: 'reinforcement',
            isReinforcement: true,
            targetLessonId: 'lesson_math_algebra_01',
            estimatedMinutes: 5,
            order: 2,
          },
        ],
      };

      const engRoadmap: LearningPath = {
        id: 'roadmap_course_eng_01',
        courseId: 'course_eng_01',
        title: 'Ingliz tili',
        activeNodeId: 'node_eng_1',
        updatedAt: 1000,
        nodes: [
          {
            id: 'node_eng_1',
            courseId: 'course_eng_01',
            skillId: 'skill_eng_vocab',
            title: 'Greetings',
            description: 'Greetings',
            prerequisites: [],
            requiredScore: 70,
            status: 'available',
            isReinforcement: false,
            targetLessonId: 'lesson_eng_vocab_01',
            estimatedMinutes: 8,
            order: 1,
          },
        ],
      };

      const practiceDeferred = deferred<Lesson | null>();
      const resolvePracticeLessonSpy = vi.fn().mockReturnValueOnce(practiceDeferred.promise);
      const loadRoadmapSpy = vi.fn().mockImplementation(async (cid: string) => {
        useRoadmapStore.setState({
          roadmap: cid === 'course_eng_01' ? engRoadmap : mathRoadmap,
        });
      });

      useCourseStore.setState({ activeCourse: mathCourse, activeCourseSkills: [] });
      useLearnerStore.setState({ profile: makeProfile('course_math_01') });
      useRoadmapStore.setState({
        roadmap: mathRoadmap,
        loadRoadmap: loadRoadmapSpy,
        resolvePracticeLesson: resolvePracticeLessonSpy,
      });

      render(
        <RoadmapView
          onStartLesson={vi.fn()}
          onOpenKnowledgeMap={vi.fn()}
          onChooseCourse={vi.fn()}
          onConfigure={vi.fn()}
        />,
      );

      const startBtn = await screen.findByRole('button', { name: /Mashqni boshlash/i });
      fireEvent.click(startBtn);
      expect(resolvePracticeLessonSpy).toHaveBeenCalledWith('course_math_01', 'skill_math_algebra', 'lesson_math_algebra_01');

      // User switches course while resolvePracticeLesson is still in flight
      await act(async () => {
        useCourseStore.setState({ activeCourse: engCourse });
        useLearnerStore.setState({ profile: makeProfile('course_eng_01') });
      });

      // Stale math lesson resolves late
      await act(async () => {
        practiceDeferred.resolve({
          id: 'lesson_math_algebra_01',
          courseId: 'course_math_01',
          skillId: 'skill_math_algebra',
          title: 'Stale Math Lesson',
          estimatedMinutes: 10,
          summary: '',
          steps: [],
          reinforcementExercise: {
            id: 'q_stale_math',
            courseId: 'course_math_01',
            skillId: 'skill_math_algebra',
            text: 'STALE MATH QUESTION SHOULD NOT OPEN',
            options: ['A', 'B', 'C', 'D'],
            correctIndex: 0,
            difficulty: 'easy',
            explanation: '',
          },
        });
      });

      expect(screen.queryByText('STALE MATH QUESTION SHOULD NOT OPEN')).not.toBeInTheDocument();
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    it('ProfileView renders an error alert and never shows green saved status when saveStudyPreferences rejects', async () => {
      setDemoRuntimeActive(true);
      mockBackend.configured = false;

      const saveStudyPreferencesSpy = vi.fn().mockRejectedValue(new Error('DB write rejected'));
      useCourseStore.setState({ activeCourse: makeCourse('course_math_01', 'Matematika', 'mathematics') });
      useLearnerStore.setState({
        profile: makeProfile('course_math_01'),
        saveStudyPreferences: saveStudyPreferencesSpy,
        getLearningReminders: vi.fn().mockResolvedValue(true),
      });

      localStorage.setItem(
        'bilimyol_auth_session',
        JSON.stringify({
          isDemoMode: true,
          profile: {
            id: 'learner-w4b2-views',
            email: 'aziza@bilimyol.uz',
            firstName: 'Aziza',
            lastName: 'Karimova',
            role: 'student',
          },
        }),
      );

      render(
        <AuthProvider>
          <ProfileView
            onSignOut={vi.fn()}
            onChooseSubject={vi.fn()}
            onOpenLearningPlan={vi.fn()}
          />
        </AuthProvider>,
      );

      const saveBtn = await screen.findByRole('button', { name: /Sozlamalarni saqlash/i }, { timeout: 5000 });
      fireEvent.click(saveBtn);

      await waitFor(() => {
        expect(screen.getByRole('alert')).toHaveTextContent('O‘rganish sozlamalarini saqlab bo‘lmadi.');
      });
      expect(screen.queryByText('O‘rganish sozlamalari saqlandi.')).not.toBeInTheDocument();
    });
  });
});
