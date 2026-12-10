// @vitest-environment jsdom
import React from 'react';
import { act, cleanup, render, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SupabaseLearnerRepository, supabaseLearnerRepository } from '@/data/repositories/SupabaseLearnerRepository';
import { useCourseStore } from '@/app/store/useCourseStore';
import { useLearnerStore } from '@/app/store/useLearnerStore';
import { useLessonStore } from '@/app/store/useLessonStore';
import { useRoadmapStore } from '@/app/store/useRoadmapStore';
import { AppRouter } from '@/app/router/AppRouter';
import {
  clearWorkspaceBootstrap,
  getPreloadedInteractiveLessonView,
  loadInteractiveLessonViewModule,
} from '@/app/router/routePrefetch';
import * as UseAuthModule from '@/core/context/useAuth';
import { activeLearningTracker } from '@/core/services/ActiveLearningTracker';
import { SubmitReinforcementUseCase } from '@/domain/usecases/SubmitReinforcementUseCase';
import { GetRoadmapUseCase } from '@/domain/usecases/GetRoadmapUseCase';
import { learningDate } from '@/core/utils/learningDate';
import type { Lesson } from '@/domain/entities/Lesson';
import type { Question } from '@/domain/entities/Question';
import type { ILessonRepository } from '@/domain/repositories/ILessonRepository';

const mockBackend = vi.hoisted(() => ({
  getSession: vi.fn(),
  getUser: vi.fn(),
  from: vi.fn(),
  rpc: vi.fn(),
  tableQueries: [] as { table: string; op: string; filters: string[] }[],
  rpcCalls: [] as { fn: string; args: Record<string, unknown> }[],
}));

vi.mock('@/core/config/supabase', () => ({
  isSupabaseConfigured: true,
  supabase: {
    auth: {
      getSession: mockBackend.getSession,
      getUser: mockBackend.getUser,
    },
    from: mockBackend.from,
    rpc: mockBackend.rpc,
  },
  getSupabaseClient: async () => ({
    auth: {
      getSession: mockBackend.getSession,
      getUser: mockBackend.getUser,
    },
    from: mockBackend.from,
    rpc: mockBackend.rpc,
  }),
}));

vi.mock('@/core/runtime/demoRuntime', () => ({
  isDemoRuntimeActive: () => false,
  isWebDemoModeAllowed: () => false,
  setDemoRuntimeActive: vi.fn(),
}));

function buildPostgrestTableMock(
  table: string,
  opts: {
    completedLessonCount?: number;
    lastActivityDate?: string | null;
    streakDays?: number;
  } = {},
) {
  const filters: string[] = [];
  const completedCount = opts.completedLessonCount ?? 2;

  const resolveRows = () => {
    if (table === 'profiles') {
      return {
        data: {
          id: 'user-w5b4',
          first_name: 'Aziza',
          last_name: 'Karimova',
          display_name: 'Aziza Karimova',
          email: 'aziza@example.invalid',
          avatar_url: null,
          created_at: '2026-12-01T00:00:00Z',
          updated_at: '2026-12-01T00:00:00Z',
        },
        error: null,
      };
    }
    if (table === 'learner_profiles') {
      return {
        data: {
          user_id: 'user-w5b4',
          selected_course_id: 'course_eng_01',
          learning_goal: 'career',
          daily_minutes: 15,
          initial_level: 'beginner',
          reminders_enabled: true,
          flashcard_srs_by_course: {},
          placement_score_by_course: {},
          placement_cefr_by_course: {},
          placement_skill_scores_by_course: {},
          learning_plan_by_course: {},
        },
        error: null,
      };
    }
    if (table === 'gamification_profiles') {
      return {
        data: {
          user_id: 'user-w5b4',
          xp: 120,
          streak_days: opts.streakDays ?? 5,
          last_activity_date: opts.lastActivityDate ?? new Date().toISOString().slice(0, 10),
        },
        error: null,
      };
    }
    if (table === 'learner_skill_scores') {
      return {
        data: [
          {
            id: 1,
            course_id: 'course_eng_01',
            skill_id: 'skill_eng_vocab',
            score: 45,
            last_updated: '2026-12-01T00:00:00Z',
            mastery_level: 'practicing',
            is_weakest_focus: true,
            attempt_count: 2,
          },
        ],
        error: null,
      };
    }
    if (table === 'lesson_progress') {
      const allLessons = Array.from({ length: completedCount }, (_, idx) => ({
        lesson_id: `lesson_bulk_${idx + 1}`,
        status: 'completed',
      }));
      return { data: allLessons, error: null };
    }
    if (table === 'reinforcement_attempts') {
      return { data: [], error: null };
    }
    if (table === 'roadmap_nodes') {
      return {
        data: [
          { id: 'node_eng_1', target_lesson_id: 'lesson_bulk_1' },
          { id: 'node_eng_500', target_lesson_id: 'lesson_bulk_500' },
        ],
        error: null,
      };
    }
    return { data: [], error: null };
  };

  const builder: Record<string, unknown> = {
    select: (cols: string) => {
      mockBackend.tableQueries.push({ table, op: `select(${cols})`, filters });
      return builder;
    },
    eq: (col: string, val: unknown) => {
      filters.push(`eq:${col}=${String(val)}`);
      return builder;
    },
    in: (col: string, vals: unknown[]) => {
      filters.push(`in:${col}[${vals.length}]`);
      return builder;
    },
    order: () => builder,
    range: (from: number, to: number) => {
      const res = resolveRows();
      const arr = Array.isArray(res.data) ? res.data.slice(from, to + 1) : [];
      return Promise.resolve({ data: arr, error: null });
    },
    maybeSingle: () => Promise.resolve(resolveRows()),
    single: () => Promise.resolve(resolveRows()),
    upsert: (payload: unknown) => {
      mockBackend.tableQueries.push({ table, op: 'upsert', filters: [JSON.stringify(payload)] });
      return Promise.resolve({ error: null });
    },
    update: () => ({
      eq: () => Promise.resolve({ error: null }),
    }),
  };
  return builder;
}

describe('W5-B4 FIX-P1-50 & FIX-P2-26 Web Network Waterfall & Contract Regression', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
    sessionStorage.clear();
    mockBackend.tableQueries = [];
    mockBackend.rpcCalls = [];
    supabaseLearnerRepository.clearSessionState();

    mockBackend.getSession.mockResolvedValue({
      data: {
        session: {
          access_token: 'jwt-w5b4',
          user: {
            id: 'user-w5b4',
            email: 'aziza@example.invalid',
            user_metadata: { first_name: 'Aziza', last_name: 'Karimova' },
          },
        },
      },
      error: null,
    });
    mockBackend.getUser.mockResolvedValue({
      data: {
        user: {
          id: 'user-w5b4',
          email: 'aziza@example.invalid',
          user_metadata: { first_name: 'Aziza', last_name: 'Karimova' },
        },
      },
      error: null,
    });
    mockBackend.from.mockImplementation((table: string) => buildPostgrestTableMock(table));
    mockBackend.rpc.mockImplementation((fn: string, args: Record<string, unknown> = {}) => {
      mockBackend.rpcCalls.push({ fn, args });
      if (fn === 'get_completed_roadmap_node_ids') {
        return Promise.resolve({
          data: ['node_eng_1', 'node_eng_500'],
          error: null,
        });
      }
      if (fn === 'submit_answer_attempt') {
        return Promise.resolve({
          data: {
            is_correct: args.p_selected_index === 1,
            new_skill_score: args.p_selected_index === 1 ? 68 : 38,
            xp_awarded: args.p_selected_index === 1 ? 10 : 0,
            total_xp: args.p_selected_index === 1 ? 130 : 120,
            explanation: 'Explanation',
            correct_option: 'Hello',
          },
          error: null,
        });
      }
      return Promise.resolve({ data: null, error: null });
    });
  });

  afterEach(() => {
    cleanup();
    clearWorkspaceBootstrap();
    supabaseLearnerRepository.clearSessionState();
    vi.restoreAllMocks();
  });

  it('FIX-P1-50: non-final lesson quiz submission executes 1 RPC RTT with 0 redundant getProfile() or auth.getUser() network calls', async () => {
    const initialProfile = await supabaseLearnerRepository.getProfile();
    useLearnerStore.setState({ profile: initialProfile, isLoading: false });

    const q1: Question = {
      id: 'q_eng_1',
      courseId: 'course_eng_01',
      skillId: 'skill_eng_vocab',
      text: 'Choose greeting',
      options: ['Bye', 'Hello'],
      difficulty: 'easy',
      explanation: '',
    };
    const q2: Question = {
      id: 'q_eng_2',
      courseId: 'course_eng_01',
      skillId: 'skill_eng_vocab',
      text: 'Choose farewell',
      options: ['Hello', 'Goodbye'],
      difficulty: 'easy',
      explanation: '',
    };
    const multiStepLesson: Lesson = {
      id: 'lesson_eng_w5b4',
      courseId: 'course_eng_01',
      skillId: 'skill_eng_vocab',
      title: 'Greetings',
      summary: 'Summary',
      estimatedMinutes: 5,
      steps: [
        { id: 'step_1', stepNumber: 1, type: 'interactive_question', title: 'Q1', content: '', interactiveQuestion: q1 },
        { id: 'step_2', stepNumber: 2, type: 'interactive_question', title: 'Q2', content: '', interactiveQuestion: q2 },
      ],
      reinforcementExercise: {
        id: 'q_reinf_w5b4_multistep',
        courseId: 'course_eng_01',
        skillId: 'skill_eng_vocab',
        text: 'Reinforce greeting',
        options: ['Wrong', 'Hello'],
        difficulty: 'easy',
        explanation: '',
      },
    };

    useLessonStore.setState({
      currentLesson: multiStepLesson,
      currentStepIndex: 0,
      isCompleted: false,
      isEvaluatingAnswer: false,
      answeredQuestionIds: [],
      correctAnswerCount: 0,
      consecutiveMistakes: 0,
      consecutiveMistakeSkillId: null,
      lastAnswerResult: null,
      error: null,
    });

    // Clear initial hydration counters
    mockBackend.tableQueries = [];
    mockBackend.rpcCalls = [];
    mockBackend.getUser.mockClear();

    await useLessonStore.getState().submitAnswer(1);

    expect(mockBackend.rpcCalls.map((c) => c.fn)).toEqual(['submit_answer_attempt']);
    expect(mockBackend.tableQueries).toHaveLength(0);
    expect(mockBackend.getUser).not.toHaveBeenCalled();

    // Verify local LearnerStore & repository cachedProfile updated ONCE (no double-counted attemptCount or XP)
    const patchedProfile = useLearnerStore.getState().profile;
    expect(patchedProfile?.xp).toBe(130);
    expect(patchedProfile?.scoresByCourse.course_eng_01?.skill_eng_vocab?.score).toBe(68);
    expect(patchedProfile?.scoresByCourse.course_eng_01?.skill_eng_vocab?.attemptCount).toBe(3);
    expect(
      supabaseLearnerRepository.getCachedProfile()?.scoresByCourse.course_eng_01?.skill_eng_vocab?.attemptCount,
    ).toBe(3);
  });

  it('FIX-P1-50: idempotent already_processed replay and missing total_xp never double-increment attemptCount or xpAwarded, and completion invalidates cachedProfile', async () => {
    const repo = new SupabaseLearnerRepository();
    await repo.getProfile();

    mockBackend.rpc.mockImplementationOnce(async (fn: string, args: Record<string, unknown> = {}) => {
      mockBackend.rpcCalls.push({ fn, args });
      return {
        data: {
          is_correct: true,
          new_skill_score: 72,
          xp_awarded: 2,
          // total_xp intentionally omitted to verify single-application of xp_awarded
          explanation: 'Good',
          already_processed: false,
        },
        error: null,
      };
    });

    const firstRes = await repo.submitAnswerAttempt({
      courseId: 'course_eng_01',
      skillId: 'skill_eng_vocab',
      lessonId: 'lesson_eng_w5b4',
      questionId: 'q_eng_1',
      selectedIndex: 1,
      selectedAnswer: 'Hello',
      idempotencyKey: 'idem-single-once',
    });
    // Calling applyAnswerAttemptDelta again with same idempotencyKey must be a no-op
    repo.applyAnswerAttemptDelta('course_eng_01', 'skill_eng_vocab', {
      ...firstRes,
      idempotencyKey: 'idem-single-once',
    });

    expect(repo.getCachedProfile()?.xp).toBe(122);
    expect(repo.getCachedProfile()?.scoresByCourse.course_eng_01?.skill_eng_vocab?.attemptCount).toBe(3);

    // Replay with already_processed: true must NOT increment attemptCount or xp
    mockBackend.rpc.mockImplementationOnce(async (fn: string, args: Record<string, unknown> = {}) => {
      mockBackend.rpcCalls.push({ fn, args });
      return {
        data: {
          is_correct: true,
          new_skill_score: 72,
          xp_awarded: 0,
          explanation: 'Already recorded',
          already_processed: true,
        },
        error: null,
      };
    });
    await repo.submitAnswerAttempt({
      courseId: 'course_eng_01',
      skillId: 'skill_eng_vocab',
      lessonId: 'lesson_eng_w5b4',
      questionId: 'q_eng_1',
      selectedIndex: 1,
      selectedAnswer: 'Hello',
      idempotencyKey: 'idem-replay-key',
    });
    expect(repo.getCachedProfile()?.xp).toBe(122);
    expect(repo.getCachedProfile()?.scoresByCourse.course_eng_01?.skill_eng_vocab?.attemptCount).toBe(3);

    // Completing a lesson invalidates cachedProfile so subsequent reads re-hydrate completedLessonIds
    mockBackend.rpc.mockImplementationOnce(async () => ({ data: { completed: true, xp_awarded: 20 }, error: null }));
    await repo.markLessonCompleted('lesson_eng_w5b4', 'course_eng_01');
    expect(repo.getCachedProfile()).toBeNull();
  });

  it('FIX-P1-50: 10 consecutive flashcard swipes after hydration perform 0 remote getProfile() SELECT waterfalls (only 1 upsert per swipe)', async () => {
    const repo = new SupabaseLearnerRepository();
    await repo.getProfile();

    mockBackend.tableQueries = [];
    mockBackend.rpcCalls = [];
    const getProfileSpy = vi.spyOn(repo, 'getProfile');

    for (let i = 1; i <= 10; i++) {
      await repo.recordFlashcardSrs('course_eng_01', `card_${i}`, i % 2 === 0 ? 'remembered' : 'need_practice');
    }

    expect(getProfileSpy).not.toHaveBeenCalled();
    const selectQueries = mockBackend.tableQueries.filter((q) => q.op.startsWith('select'));
    const upserts = mockBackend.tableQueries.filter((q) => q.op === 'upsert' && q.table === 'learner_profiles');
    expect(selectQueries).toHaveLength(0);
    expect(upserts).toHaveLength(10);
  });

  it('FIX-P1-50: getProfile() with 520 completed lessons uses server-side get_completed_roadmap_node_ids RPC and emits 0 .in(target_lesson_id) queries (eliminating HTTP 414)', async () => {
    mockBackend.from.mockImplementation((table: string) =>
      buildPostgrestTableMock(table, { completedLessonCount: 520 }),
    );
    const repo = new SupabaseLearnerRepository();
    const profile = await repo.getProfile();

    const inQueries = mockBackend.tableQueries.filter((q) =>
      q.filters.some((f) => f.startsWith('in:target_lesson_id')),
    );
    expect(inQueries).toHaveLength(0);
    expect(mockBackend.rpcCalls.some((c) => c.fn === 'get_completed_roadmap_node_ids')).toBe(true);
    expect(profile.completedLessonIds).toHaveLength(520);
    expect(profile.completedNodeIds).toContain('node_eng_1');
    expect(profile.completedNodeIds).toContain('node_eng_500');
  });

  it('FIX-P1-50: concurrent getProfile() calls coalesce into 1 in-flight network burst and GetRoadmapUseCase parallelizes nodes + profile', async () => {
    const repo = new SupabaseLearnerRepository();
    const [p1, p2, p3] = await Promise.all([repo.getProfile(), repo.getProfile(), repo.getProfile()]);

    expect(p1.id).toBe('user-w5b4');
    expect(p2.id).toBe('user-w5b4');
    expect(p3.id).toBe('user-w5b4');
    const profileTableSelects = mockBackend.tableQueries.filter((q) => q.table === 'profiles');
    expect(profileTableSelects).toHaveLength(1);

    // Parallel GetRoadmapUseCase check
    let baseNodesResolved = false;
    let getProfileStartedBeforeNodesResolved = false;
    const mockLessonRepo = {
      getBaseRoadmapNodes: vi.fn(async () => {
        await new Promise((r) => setTimeout(r, 25));
        baseNodesResolved = true;
        return [
          {
            id: 'node_1',
            courseId: 'course_eng_01',
            skillId: 'skill_eng_vocab',
            title: 'Vocab',
            description: 'Desc',
            prerequisites: [],
            type: 'lesson',
            status: 'available',
            requiredScore: 60,
            targetLessonId: 'lesson_1',
            isReinforcement: false,
          },
        ];
      }),
    } as unknown as ILessonRepository;

    const parallelLearnerRepo = {
      getProfile: vi.fn(async () => {
        if (!baseNodesResolved) {
          getProfileStartedBeforeNodesResolved = true;
        }
        return p1;
      }),
    } as unknown as SupabaseLearnerRepository;

    const roadmapUseCase = new GetRoadmapUseCase(mockLessonRepo, parallelLearnerRepo);
    await roadmapUseCase.execute('course_eng_01');
    expect(getProfileStartedBeforeNodesResolved).toBe(true);
  });

  it('FIX-P1-50: wrong reinforcement attempt with hydrated profile executes 2 RPCs (submit_answer_attempt + get_mistake_feedback) and 0 getProfile() waterfalls', async () => {
    const repo = new SupabaseLearnerRepository();
    await repo.getProfile();

    mockBackend.tableQueries = [];
    mockBackend.rpcCalls = [];
    const getProfileSpy = vi.spyOn(repo, 'getProfile');

    const mockLessonRepo = {
      getBaseRoadmapNodes: vi.fn(async () => []),
    } as unknown as ILessonRepository;

    const useCase = new SubmitReinforcementUseCase(repo, mockLessonRepo);
    const reinfQ: Question = {
      id: 'q_reinf_1',
      courseId: 'course_eng_01',
      skillId: 'skill_eng_vocab',
      text: 'Choose greeting',
      options: ['Wrong', 'Hello'],
      difficulty: 'easy',
      explanation: '',
    };

    const res = await useCase.execute('course_eng_01', 'skill_eng_vocab', 'reinf_node_1', reinfQ, 0);

    expect(res.isCorrect).toBe(false);
    expect(res.newScore).toBe(38);
    expect(getProfileSpy).not.toHaveBeenCalled();
    expect(mockBackend.rpcCalls.map((c) => c.fn)).toEqual([
      'submit_answer_attempt',
      'get_mistake_feedback',
    ]);
    expect(mockBackend.tableQueries).toHaveLength(0);
  });

  it('FIX-P2-26: getProfile() decays stale multi-day streak_days to 0 on read when last_activity_date is older than yesterday', async () => {
    mockBackend.from.mockImplementation((table: string) =>
      buildPostgrestTableMock(table, {
        lastActivityDate: '2026-01-01',
        streakDays: 11,
      }),
    );
    const repo = new SupabaseLearnerRepository();
    const profile = await repo.getProfile();
    expect(profile.streakDays).toBe(0);
  });

  it('ADV-CRIT-01 & DB-MAJ-03: cross-account session switch & clearSessionState isolate cachedProfile/localStorage, abort stale SRS/updateProfile writes, and prevent pre-completion inFlightProfile coalescing', async () => {
    const repo = new SupabaseLearnerRepository();

    // 1. Slow User A getProfile() started before clearSessionState + User B login must NEVER write localStorage or poison cachedProfile
    let releaseUserA!: () => void;
    const gateUserA = new Promise<void>((r) => {
      releaseUserA = r;
    });

    mockBackend.from.mockImplementationOnce((table: string) => {
      if (table === 'profiles') {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => {
                await gateUserA;
                return {
                  data: {
                    id: 'user-w5b4',
                    first_name: 'Aziza',
                    last_name: 'A',
                    display_name: 'Aziza A',
                    email: 'a@example.invalid',
                    avatar_url: null,
                    created_at: '2026-12-01T00:00:00Z',
                    updated_at: '2026-12-01T00:00:00Z',
                  },
                  error: null,
                };
              },
            }),
          }),
        };
      }
      return buildPostgrestTableMock(table);
    });

    const staleUserAPromise = repo.getProfile().catch((e: unknown) => e);

    // Switch account to user-B and clear session state while User A is suspended
    repo.clearSessionState();
    mockBackend.getSession.mockResolvedValue({
      data: {
        session: {
          access_token: 'jwt-user-B',
          user: {
            id: 'user-B',
            email: 'b@example.invalid',
            user_metadata: { first_name: 'Bobur', last_name: 'B' },
          },
        },
      },
      error: null,
    });
    mockBackend.from.mockImplementation((table: string) => {
      if (table === 'profiles') {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: {
                  id: 'user-B',
                  first_name: 'Bobur',
                  last_name: 'B',
                  display_name: 'Bobur B',
                  email: 'b@example.invalid',
                  avatar_url: null,
                  created_at: '2026-12-01T00:00:00Z',
                  updated_at: '2026-12-01T00:00:00Z',
                },
                error: null,
              }),
            }),
          }),
        };
      }
      if (table === 'learner_profiles') {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => ({
                data: {
                  user_id: 'user-B',
                  selected_course_id: 'course_it',
                  daily_minutes: 30,
                  initial_level: 'intermediate',
                  flashcard_srs_by_course: { course_it: { card_b: { cardId: 'card_b', box: 2, nextReviewAt: '2026-12-10T00:00:00Z', lastReviewedAt: '2026-12-01T00:00:00Z', reviewCount: 1, lapseCount: 0 } } },
                  placement_score_by_course: { course_it: 75 },
                  placement_cefr_by_course: {},
                  placement_skill_scores_by_course: {},
                },
                error: null,
              }),
            }),
          }),
          upsert: (payload: unknown) => {
            mockBackend.tableQueries.push({ table, op: 'upsert', filters: [JSON.stringify(payload)] });
            return Promise.resolve({ error: null });
          },
        };
      }
      return buildPostgrestTableMock(table);
    });

    const profileB = await repo.getProfile();
    expect(profileB.id).toBe('user-B');
    useLearnerStore.setState({ profile: profileB, isLoading: false });

    // Now let stale User A finish — must NOT overwrite cachedProfile or write User A localStorage
    releaseUserA();
    await staleUserAPromise;
    expect(repo.getCachedProfile()?.id).toBe('user-B');
    expect(localStorage.getItem('bilimyol_srs:user-w5b4')).toBeNull();
    expect(localStorage.getItem('bilimyol_placement:user-w5b4')).toBeNull();

    // 2. useLearnerStore.recordFlashcardSrs must NEVER overwrite state.profile if updatedProfile belongs to another user
    const fakeMismatchRepo = vi
      .spyOn(supabaseLearnerRepository, 'recordFlashcardSrs')
      .mockResolvedValueOnce({ ...profileB, id: 'foreign-user-X', name: 'Intruder' });
    await useLearnerStore.getState().recordFlashcardSrs('course_it', 'card_1', 'remembered');
    expect(useLearnerStore.getState().profile?.id).toBe('user-B');
    expect(useLearnerStore.getState().profile?.name).toBe('Bobur');
    fakeMismatchRepo.mockRestore();

    // 2b. Repository recordFlashcardSrs (cachedProfile === null) must abort BEFORE localStorage/upsert if session switches mid-await
    const srsRaceRepo = new SupabaseLearnerRepository();
    let releaseSrsRead!: () => void;
    const srsReadGate = new Promise<void>((r) => {
      releaseSrsRead = r;
    });
    mockBackend.getSession.mockResolvedValue({
      data: {
        session: {
          access_token: 'jwt-user-A',
          user: { id: 'user-A-srs', email: 'a@example.invalid', user_metadata: { first_name: 'A' } },
        },
      },
      error: null,
    });
    mockBackend.from.mockImplementationOnce((table: string) => {
      if (table === 'profiles') {
        return {
          select: () => ({
            eq: () => ({
              maybeSingle: async () => {
                await srsReadGate;
                return {
                  data: {
                    id: 'user-A-srs',
                    first_name: 'A',
                    last_name: '',
                    display_name: 'A',
                    email: 'a@example.invalid',
                    avatar_url: null,
                    created_at: '2026-12-01T00:00:00Z',
                    updated_at: '2026-12-01T00:00:00Z',
                  },
                  error: null,
                };
              },
            }),
          }),
        };
      }
      return buildPostgrestTableMock(table);
    });
    mockBackend.tableQueries.length = 0;
    const staleSrsPromise = srsRaceRepo
      .recordFlashcardSrs('course_eng_01', 'card_stale', 'remembered')
      .catch((e: unknown) => e);
    await new Promise((r) => setTimeout(r, 10));
    srsRaceRepo.clearSessionState();
    mockBackend.getSession.mockResolvedValue({
      data: {
        session: {
          access_token: 'jwt-user-B',
          user: { id: 'user-B', email: 'b@example.invalid', user_metadata: { first_name: 'Bobur' } },
        },
      },
      error: null,
    });
    releaseSrsRead();
    const staleSrsErr = await staleSrsPromise;
    expect(staleSrsErr).toBeInstanceOf(Error);
    expect(localStorage.getItem('bilimyol_srs:user-A-srs')).toBeNull();
    expect(mockBackend.tableQueries.filter((q) => q.table === 'learner_profiles' && q.op === 'upsert')).toHaveLength(0);

    // 2c. Repository updateProfile(skipPreRead: true) must re-check sessionEpoch AFTER upsert and never overwrite cachedProfile for new user
    let releaseUpsert!: () => void;
    const upsertGate = new Promise<void>((r) => {
      releaseUpsert = r;
    });
    mockBackend.from.mockImplementationOnce((table: string) => {
      if (table === 'learner_profiles') {
        return {
          upsert: async () => {
            await upsertGate;
            return { error: null };
          },
        };
      }
      return buildPostgrestTableMock(table);
    });
    const staleUpdatePromise = srsRaceRepo
      .updateProfile(
        { selectedCourseId: 'course_math_01' },
        { skipPreRead: true, baseProfile: profileB },
      )
      .catch((e: unknown) => e);
    await new Promise((r) => setTimeout(r, 10));
    srsRaceRepo.clearSessionState();
    releaseUpsert();
    const staleUpdateErr = await staleUpdatePromise;
    expect(staleUpdateErr).toBeInstanceOf(Error);
    expect(srsRaceRepo.getCachedProfile()).toBeNull();

    // 3. Concurrent pre-completion getProfile() + markLessonCompleted() must NOT coalesce onto stale pre-completion promise
    let releasePreCompletionRead!: () => void;
    const preCompletionGate = new Promise<void>((r) => {
      releasePreCompletionRead = r;
    });
    let lessonCompletedOnServer = false;

    mockBackend.from.mockImplementation((table: string) => {
      if (table === 'lesson_progress') {
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                order: () => ({
                  range: async () => {
                    if (!lessonCompletedOnServer) {
                      await preCompletionGate;
                      return { data: [], error: null };
                    }
                    return {
                      data: [{ lesson_id: 'lesson_it_done', status: 'completed' }],
                      error: null,
                    };
                  },
                }),
              }),
            }),
          }),
        };
      }
      return buildPostgrestTableMock(table);
    });
    mockBackend.getSession.mockResolvedValue({
      data: {
        session: {
          access_token: 'jwt-w5b4',
          user: { id: 'user-w5b4', email: 'aziza@example.invalid', user_metadata: { first_name: 'Aziza' } },
        },
      },
      error: null,
    });

    const raceRepo = new SupabaseLearnerRepository();
    const preCompletionRead = raceRepo.getProfile();
    // Wait a tick so preCompletionRead enters lesson_progress await
    await new Promise((r) => setTimeout(r, 10));

    mockBackend.rpc.mockImplementationOnce(async () => {
      lessonCompletedOnServer = true;
      return { data: { completed: true, xp_awarded: 20 }, error: null };
    });
    await raceRepo.markLessonCompleted('lesson_it_done', 'course_it');

    // Fresh getProfile() right after markLessonCompleted MUST NOT coalesce onto preCompletionRead!
    const postCompletionProfile = await raceRepo.getProfile();
    expect(postCompletionProfile.completedLessonIds).toContain('lesson_it_done');

    // Release slow pre-completion read — must NOT overwrite cachedProfile with empty completedLessonIds
    releasePreCompletionRead();
    await preCompletionRead;
    expect(raceRepo.getCachedProfile()?.completedLessonIds).toContain('lesson_it_done');
  });

  it('CODE-MAJ-04: empty [] get_completed_roadmap_node_ids() incurs 0 fallback roadmap_nodes queries, and error fallback filters is_archived=false', async () => {
    mockBackend.from.mockImplementation((table: string) =>
      buildPostgrestTableMock(table, { completedLessonCount: 1 }),
    );
    mockBackend.rpc.mockImplementation(async (fn: string, args: Record<string, unknown> = {}) => {
      mockBackend.rpcCalls.push({ fn, args });
      if (fn === 'get_completed_roadmap_node_ids') {
        return { data: [], error: null };
      }
      return { data: null, error: null };
    });

    const repo = new SupabaseLearnerRepository();
    const starterProfile = await repo.getProfile();
    expect(starterProfile.completedLessonIds).toHaveLength(1);
    const roadmapQueriesOnEmptySuccess = mockBackend.tableQueries.filter((q) => q.table === 'roadmap_nodes');
    expect(roadmapQueriesOnEmptySuccess).toHaveLength(0);

    // When RPC fails, fallback MUST filter eq:is_archived=false
    repo.clearSessionState();
    mockBackend.tableQueries = [];
    mockBackend.rpc.mockImplementation(async (fn: string, args: Record<string, unknown> = {}) => {
      mockBackend.rpcCalls.push({ fn, args });
      if (fn === 'get_completed_roadmap_node_ids') {
        return { data: null, error: { message: 'function missing' } };
      }
      return { data: null, error: null };
    });
    await repo.getProfile();
    const fallbackNodeQueries = mockBackend.tableQueries.filter((q) => q.table === 'roadmap_nodes');
    expect(fallbackNodeQueries.length).toBeGreaterThanOrEqual(1);
    expect(fallbackNodeQueries[0].filters).toContain('eq:is_archived=false');
  });

  it('CODE-MAJ-03 & ADV-MAJ-01: applyAnswerAttemptDelta updates streak/lastActiveDate, preserves post-placement attemptCount >= 2, keeps <4-attempt >=80 score at proficient, and recomputes isWeakestFocus', async () => {
    const yesterday = learningDate(1);
    const today = learningDate(0);
    mockBackend.from.mockImplementation((table: string) => {
      if (table === 'learner_skill_scores') {
        return {
          select: () => ({
            eq: () => ({
              order: () => ({
                range: async () => ({
                  data: [
                    {
                      id: 1,
                      course_id: 'course_eng_01',
                      skill_id: 'skill_eng_vocab',
                      score: 45,
                      last_updated: '2026-12-01T00:00:00Z',
                      mastery_level: 'developing',
                      is_weakest_focus: true,
                      attempt_count: 2,
                    },
                    {
                      id: 2,
                      course_id: 'course_eng_01',
                      skill_id: 'skill_eng_grammar',
                      score: 62,
                      last_updated: '2026-12-01T00:00:00Z',
                      mastery_level: 'proficient',
                      is_weakest_focus: false,
                      attempt_count: 2,
                    },
                  ],
                  error: null,
                }),
              }),
            }),
          }),
        };
      }
      return buildPostgrestTableMock(table, { lastActivityDate: yesterday, streakDays: 5 });
    });

    const repo = new SupabaseLearnerRepository();
    await repo.getProfile();

    // First post-placement lesson answer returns total_attempts: 1 and new_skill_score: 85 (still < 4 attempts!)
    mockBackend.rpc.mockImplementationOnce(async () => ({
      data: {
        is_correct: true,
        new_skill_score: 85,
        xp_awarded: 2,
        total_xp: 122,
        total_attempts: 1,
        effective_attempt_count: 2,
        explanation: 'Correct',
        already_processed: false,
      },
      error: null,
    }));

    await repo.submitAnswerAttempt({
      courseId: 'course_eng_01',
      skillId: 'skill_eng_vocab',
      lessonId: 'lesson_eng_a1_1',
      questionId: 'q_eng_1',
      selectedIndex: 1,
      selectedAnswer: 'Hello',
      idempotencyKey: 'idem-post-placement-1',
    });

    const patched = repo.getCachedProfile()!;
    // Streak advances 5 -> 6 on yesterday -> today
    expect(patched.streakDays).toBe(6);
    expect(patched.lastActiveDate.slice(0, 10)).toBe(today);
    // Post-placement attemptCount must NOT regress 2 -> 1, and masteryLevel at score 85 with <4 attempts must be 'proficient'
    const vocab = patched.scoresByCourse.course_eng_01.skill_eng_vocab;
    const grammar = patched.scoresByCourse.course_eng_01.skill_eng_grammar;
    expect(vocab.attemptCount).toBe(2);
    expect(vocab.masteryLevel).toBe('proficient');
    // Weakest focus shifts from vocab (85) to grammar (62 < 80)
    expect(vocab.isWeakestFocus).toBe(false);
    expect(grammar.isWeakestFocus).toBe(true);
  });

  it('CODE-MAJ-01 & CODE-MAJ-02: useRoadmapStore.completeReinforcement syncs useLearnerStore on wrong & correct attempts without duplicate getProfile() waterfalls', async () => {
    const initial = await supabaseLearnerRepository.getProfile();
    useLearnerStore.setState({ profile: initial, isLoading: false });
    useRoadmapStore.setState({
      roadmap: {
        id: 'roadmap_course_eng_01',
        courseId: 'course_eng_01',
        title: 'Ingliz tili',
        activeNodeId: 'reinf_node_eng_1',
        updatedAt: Date.now(),
        nodes: [
          {
            id: 'node_eng_1',
            courseId: 'course_eng_01',
            skillId: 'skill_eng_vocab',
            title: 'Greetings',
            description: 'Greetings',
            prerequisites: [],
            requiredScore: 70,
            status: 'reinforcement',
            isReinforcement: false,
            targetLessonId: 'lesson_eng_1',
            estimatedMinutes: 5,
            order: 1,
          },
          {
            id: 'reinf_node_eng_1',
            courseId: 'course_eng_01',
            skillId: 'skill_eng_vocab',
            title: 'Greetings Practice',
            description: 'Practice',
            prerequisites: [],
            requiredScore: 70,
            status: 'reinforcement',
            isReinforcement: true,
            targetLessonId: 'lesson_eng_1',
            estimatedMinutes: 5,
            order: 2,
          },
        ],
      },
      selectedNode: null,
      isLoading: false,
      isUpdating: false,
      error: null,
    });

    const reinfQ: Question = {
      id: 'q_reinf_store_1',
      courseId: 'course_eng_01',
      skillId: 'skill_eng_vocab',
      text: 'Choose greeting',
      options: ['Wrong', 'Hello'],
      difficulty: 'easy',
      explanation: '',
    };

    mockBackend.tableQueries = [];
    mockBackend.rpcCalls = [];

    // 1. Wrong attempt: 0 getProfile SELECTs, 0 roadmap_nodes SELECTs, and useLearnerStore.profile synced immediately!
    const wrongRes = await useRoadmapStore
      .getState()
      .completeReinforcement('course_eng_01', 'skill_eng_vocab', 'reinf_node_eng_1', reinfQ, 0);
    expect(wrongRes.isCorrect).toBe(false);
    expect(mockBackend.tableQueries).toHaveLength(0);
    expect(useLearnerStore.getState().profile?.scoresByCourse.course_eng_01?.skill_eng_vocab?.score).toBe(38);

    // 2. Correct attempt + loadProfile({ preferCached: true }): 1x getProfile total (never 2x!)
    mockBackend.tableQueries = [];
    mockBackend.rpcCalls = [];
    mockBackend.rpc.mockImplementation(async (fn: string, args: Record<string, unknown> = {}) => {
      mockBackend.rpcCalls.push({ fn, args });
      if (fn === 'submit_answer_attempt') {
        return {
          data: {
            is_correct: true,
            new_skill_score: 70,
            xp_awarded: 2,
            total_xp: 122,
            explanation: 'Great',
          },
          error: null,
        };
      }
      if (fn === 'complete_reinforcement') {
        return {
          data: {
            old_score: 38,
            new_score: 72,
            xp_awarded: 15,
            already_processed: false,
          },
          error: null,
        };
      }
      if (fn === 'get_completed_roadmap_node_ids') {
        return { data: ['node_eng_1'], error: null };
      }
      return { data: null, error: null };
    });

    const correctRes = await useRoadmapStore
      .getState()
      .completeReinforcement('course_eng_01', 'skill_eng_vocab', 'reinf_node_eng_1', reinfQ, 1);
    expect(correctRes.isCorrect).toBe(true);

    // Simulate RoadmapView / InteractiveLessonView onSuccess calling loadProfile({ preferCached: true })
    await useLearnerStore.getState().loadProfile({ preferCached: true });

    const profileTableReads = mockBackend.tableQueries.filter((q) => q.table === 'profiles');
    expect(profileTableReads).toHaveLength(1);
    expect(mockBackend.tableQueries.filter((q) => q.table === 'roadmap_nodes')).toHaveLength(0);
  });

  it('ADV-CRIT-01b: in-flight recordFlashcardSrs upsert never clobbers newer same-user applyAnswerAttemptDelta or post-completion cache invalidation', async () => {
    const repo = new SupabaseLearnerRepository();
    await repo.getProfile();

    // Case A: submitAnswerAttempt completes while recordFlashcardSrs upsert is in flight
    let releaseSrsUpsert1!: () => void;
    const srsUpsertGate1 = new Promise<void>((r) => {
      releaseSrsUpsert1 = r;
    });
    mockBackend.from.mockImplementationOnce((table: string) => {
      if (table === 'learner_profiles') {
        return {
          upsert: async (payload: unknown) => {
            mockBackend.tableQueries.push({ table, op: 'upsert', filters: [JSON.stringify(payload)] });
            await srsUpsertGate1;
            return { error: null };
          },
        };
      }
      return buildPostgrestTableMock(table);
    });

    const srsPromise1 = repo.recordFlashcardSrs('course_eng_01', 'card_race_1', 'remembered');
    await new Promise((r) => setTimeout(r, 10));

    await repo.submitAnswerAttempt({
      courseId: 'course_eng_01',
      skillId: 'skill_eng_vocab',
      lessonId: 'lesson_eng_w5b4',
      questionId: 'q_eng_1',
      selectedIndex: 1,
      selectedAnswer: 'Hello',
      idempotencyKey: 'idem-concurrent-srs-quiz',
    });
    expect(repo.getCachedProfile()?.xp).toBe(130);
    expect(repo.getCachedProfile()?.scoresByCourse.course_eng_01?.skill_eng_vocab?.score).toBe(68);

    releaseSrsUpsert1();
    const srsResult1 = await srsPromise1;

    // Must preserve newer xp=130 & score=68 AND merge card_race_1 SRS!
    expect(repo.getCachedProfile()?.xp).toBe(130);
    expect(repo.getCachedProfile()?.scoresByCourse.course_eng_01?.skill_eng_vocab?.score).toBe(68);
    expect(repo.getCachedProfile()?.flashcardSrsByCourse?.course_eng_01?.card_race_1?.status).toBe('remembered');
    expect(repo.getCachedProfile()?.flashcardSrsByCourse?.course_eng_01?.card_race_1?.reviewCount).toBe(1);
    expect(srsResult1.xp).toBe(130);

    // Case B: markLessonCompleted invalidates cache while recordFlashcardSrs upsert is in flight
    let releaseSrsUpsert2!: () => void;
    const srsUpsertGate2 = new Promise<void>((r) => {
      releaseSrsUpsert2 = r;
    });
    mockBackend.from.mockImplementationOnce((table: string) => {
      if (table === 'learner_profiles') {
        return {
          upsert: async () => {
            await srsUpsertGate2;
            return { error: null };
          },
        };
      }
      return buildPostgrestTableMock(table);
    });

    const srsPromise2 = repo.recordFlashcardSrs('course_eng_01', 'card_race_2', 'remembered');
    await new Promise((r) => setTimeout(r, 10));

    mockBackend.rpc.mockImplementationOnce(async () => ({ data: { completed: true, xp_awarded: 20 }, error: null }));
    await repo.markLessonCompleted('lesson_eng_w5b4', 'course_eng_01');
    expect(repo.getCachedProfile()).toBeNull();

    releaseSrsUpsert2();
    await srsPromise2;
    expect(repo.getCachedProfile()).toBeNull();
  });

  it('FIX-P1-50 (Round 3): mounting AppRouter lesson while getPreloadedInteractiveLessonView() is null, resolving loadInteractiveLessonViewModule(), and calling syncProfileSnapshot never unmounts InteractiveLessonView or re-calls loadLesson', async () => {
    expect(getPreloadedInteractiveLessonView()).toBeNull();

    const startTrackerSpy = vi.spyOn(activeLearningTracker, 'start').mockImplementation(() => {});
    const stopTrackerSpy = vi.spyOn(activeLearningTracker, 'stop').mockImplementation(() => {});
    const setLessonTrackerSpy = vi.spyOn(activeLearningTracker, 'setLesson').mockImplementation(() => {});

    const initialProfile = await supabaseLearnerRepository.getProfile();
    const startedProfile = {
      ...initialProfile,
      selectedCourseId: 'course_eng_01',
      courseLevels: { course_eng_01: 'beginner' as const },
    };
    useLearnerStore.setState({ profile: startedProfile, isLoading: false });
    useCourseStore.setState({
      courses: [
        {
          id: 'course_eng_01',
          title: 'Ingliz tili',
          description: 'English',
          subject: 'english',
          iconName: 'BookOpen',
          primaryColor: '#4F46E5',
          secondaryColor: '#818CF8',
          skills: [],
          lessons: [],
        },
      ],
      activeCourse: {
        id: 'course_eng_01',
        title: 'Ingliz tili',
        description: 'English',
        subject: 'english',
        iconName: 'BookOpen',
        primaryColor: '#4F46E5',
        secondaryColor: '#818CF8',
        skills: [],
        lessons: [],
      },
      activeCourseSkills: [],
      isLoading: false,
      error: null,
    });

    vi.spyOn(useCourseStore.getState(), 'loadCourses').mockResolvedValue(undefined);
    vi.spyOn(useLearnerStore.getState(), 'loadProfile').mockImplementation(async () => {
      useLearnerStore.setState({ profile: startedProfile, isLoading: false });
    });
    useRoadmapStore.setState({
      roadmap: null,
      selectedNode: null,
      isLoading: false,
      isUpdating: false,
      error: null,
    });
    vi.spyOn(useRoadmapStore.getState(), 'loadRoadmap').mockResolvedValue(undefined);

    const q1: Question = {
      id: 'q_eng_router_1',
      courseId: 'course_eng_01',
      skillId: 'skill_eng_vocab',
      text: 'Choose greeting',
      options: ['Bye', 'Hello'],
      difficulty: 'easy',
      explanation: '',
    };
    const routerLesson: Lesson = {
      id: 'lesson_eng_router_stability',
      courseId: 'course_eng_01',
      skillId: 'skill_eng_vocab',
      title: 'Router Stability Lesson',
      summary: 'Summary',
      estimatedMinutes: 5,
      steps: [
        { id: 'step_1', stepNumber: 1, type: 'interactive_question', title: 'Q1', content: '', interactiveQuestion: q1 },
      ],
      reinforcementExercise: {
        id: 'q_reinf_w5b4_router',
        courseId: 'course_eng_01',
        skillId: 'skill_eng_vocab',
        text: 'Reinforce greeting',
        options: ['Wrong', 'Hello'],
        difficulty: 'easy',
        explanation: '',
      },
    };

    const loadLessonSpy = vi.fn(async (id: string) => {
      useLessonStore.setState({
        currentLesson: { ...routerLesson, id },
        currentStepIndex: 0,
        isLoading: false,
        isGeneratingAI: false,
        isCompleted: false,
        error: null,
      });
    });
    const clearSessionSpy = vi.fn();
    useLessonStore.setState({
      loadLesson: loadLessonSpy,
      clearSession: clearSessionSpy,
      currentLesson: null,
      currentStepIndex: 0,
      isLoading: false,
      isGeneratingAI: false,
      isCompleted: false,
      error: null,
    });

    vi.spyOn(UseAuthModule, 'useAuth').mockReturnValue({
      user: { id: 'user-w5b4', email: 'aziza@example.invalid' } as never,
      session: { access_token: 'jwt-w5b4', user: { id: 'user-w5b4' } } as never,
      profile: {
        id: 'user-w5b4',
        firstName: 'Aziza',
        lastName: 'Karimova',
        email: 'aziza@example.invalid',
        role: 'student',
      },
      isLoading: false,
      isDemoMode: false,
      isPasswordRecovery: false,
      signIn: vi.fn(),
      signUp: vi.fn(),
      signOut: vi.fn(),
      resetPassword: vi.fn(),
      resendConfirmation: vi.fn(),
      updatePassword: vi.fn(),
      updateProfile: vi.fn(),
      refreshProfile: vi.fn(),
      completeAuthCallback: vi.fn(),
      setDemoUser: vi.fn(),
    });

    // 1. Boot on course-selection workspace surface so readyLearner settles WITHOUT preloading InteractiveLessonView
    window.history.replaceState({}, '', '/?view=course-selection');
    const view = render(React.createElement(AppRouter));

    await waitFor(
      () => {
        expect(view.container.textContent).not.toContain('Sahifa yuklanmoqda');
      },
      { timeout: 10000 },
    );
    expect(getPreloadedInteractiveLessonView()).toBeNull();

    // 2. Navigate in-SPA to lesson while getPreloadedInteractiveLessonView() is still null
    act(() => {
      window.history.pushState({}, '', '/?view=lesson&lessonId=lesson_eng_router_stability');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });

    await waitFor(
      () => {
        expect(loadLessonSpy).toHaveBeenCalledTimes(1);
      },
      { timeout: 10000 },
    );
    await loadInteractiveLessonViewModule();
    expect(getPreloadedInteractiveLessonView()).not.toBeNull();
    expect(clearSessionSpy).toHaveBeenCalledTimes(0);

    // 3. Simulate non-final quiz submission syncing learner profile -> triggers AppRouter re-render
    act(() => {
      useLearnerStore.getState().syncProfileSnapshot({
        ...startedProfile,
        xp: startedProfile.xp + 10,
      });
    });

    // Must NOT unmount/remount InteractiveLessonView or fire a second loadLesson fetch!
    expect(clearSessionSpy).toHaveBeenCalledTimes(0);
    expect(loadLessonSpy).toHaveBeenCalledTimes(1);

    // 4. Navigating to a second lesson AFTER preloadedInteractiveLessonView is populated renders synchronously in 1 commit (0 Suspense RouteFallback delay — W5-B3 FIX-P1-52 preserved)
    act(() => {
      window.history.pushState({}, '', '/?view=lesson&lessonId=lesson_eng_router_second');
      window.dispatchEvent(new PopStateEvent('popstate'));
    });
    expect(clearSessionSpy).toHaveBeenCalledTimes(1);
    expect(loadLessonSpy).toHaveBeenCalledTimes(2);
    expect(loadLessonSpy).toHaveBeenLastCalledWith('lesson_eng_router_second');

    startTrackerSpy.mockRestore();
    stopTrackerSpy.mockRestore();
    setLessonTrackerSpy.mockRestore();
  });

  it('ADV-R2-MIN-03: authoritative streakDays and lastActiveDate sync immediately on dropped-response first-of-day already_processed retry while omitted replay fields never double-increment', async () => {
    const yesterday = learningDate(1);
    const today = learningDate(0);
    mockBackend.from.mockImplementation((table: string) =>
      buildPostgrestTableMock(table, { lastActivityDate: yesterday, streakDays: 5 }),
    );

    const repo = new SupabaseLearnerRepository();
    const baseProfile = await repo.getProfile();
    expect(baseProfile.streakDays).toBe(5);
    expect(baseProfile.lastActiveDate).toBe(yesterday);

    // 1. Dropped-response retry: server already committed streak=6 & today, returns already_processed: true with authoritative streak_days & last_activity_date
    mockBackend.rpc.mockImplementationOnce(async () => ({
      data: {
        is_correct: true,
        new_skill_score: 68,
        xp_awarded: 0,
        total_xp: 122,
        effective_attempt_count: 3,
        streak_days: 6,
        last_activity_date: today,
        explanation: 'Already recorded',
        already_processed: true,
      },
      error: null,
    }));

    await repo.submitAnswerAttempt({
      courseId: 'course_eng_01',
      skillId: 'skill_eng_vocab',
      lessonId: 'lesson_eng_w5b4',
      questionId: 'q_eng_1',
      selectedIndex: 1,
      selectedAnswer: 'Hello',
      idempotencyKey: 'idem-first-of-day-retry',
    });

    expect(repo.getCachedProfile()?.xp).toBe(122);
    expect(repo.getCachedProfile()?.streakDays).toBe(6);
    expect(repo.getCachedProfile()?.lastActiveDate).toBe(today);

    // 2. SubmitReinforcementUseCase wrong-attempt retry when getCachedProfile is unavailable also honors authoritative streakDays/lastActiveDate on already_processed: true
    const statelessLearnerRepo = {
      supportsServerReinforcementPersistence: true,
      getProfile: vi.fn(async () => baseProfile),
      submitAnswerAttempt: vi.fn(async () => ({
        isCorrect: false,
        newSkillScore: 38,
        xpAwarded: 0,
        totalXp: 120,
        effectiveAttemptCount: 3,
        streakDays: 6,
        lastActiveDate: today,
        alreadyProcessed: true,
        explanation: 'Retry explanation',
      })),
    } as unknown as SupabaseLearnerRepository;
    const mockLessonRepo = {
      getBaseRoadmapNodes: vi.fn(async () => []),
    } as unknown as ILessonRepository;
    const reinfUseCase = new SubmitReinforcementUseCase(statelessLearnerRepo, mockLessonRepo);
    const reinfRes = await reinfUseCase.execute(
      'course_eng_01',
      'skill_eng_vocab',
      'reinf_node_1',
      {
        id: 'q_reinf_retry',
        courseId: 'course_eng_01',
        skillId: 'skill_eng_vocab',
        text: 'Choose greeting',
        options: ['Wrong', 'Hello'],
        difficulty: 'easy',
        explanation: '',
      },
      0,
    );
    expect(reinfRes.updatedProfile?.streakDays).toBe(6);
    expect(reinfRes.updatedProfile?.lastActiveDate).toBe(today);

    // 3. SubmitReinforcementUseCase wrong-attempt fallback also syncs authoritative totalXp when it differs from baseProfile.xp
    const statelessDiffXpRepo = {
      supportsServerReinforcementPersistence: true,
      getProfile: vi.fn(async () => baseProfile),
      submitAnswerAttempt: vi.fn(async () => ({
        isCorrect: false,
        newSkillScore: 38,
        xpAwarded: 0,
        totalXp: 135,
        effectiveAttemptCount: 3,
        streakDays: 6,
        lastActiveDate: today,
        alreadyProcessed: true,
        explanation: 'Retry explanation with updated totalXp',
      })),
    } as unknown as SupabaseLearnerRepository;
    const reinfDiffXpRes = await new SubmitReinforcementUseCase(
      statelessDiffXpRepo,
      mockLessonRepo,
    ).execute(
      'course_eng_01',
      'skill_eng_vocab',
      'reinf_node_1',
      {
        id: 'q_reinf_retry',
        courseId: 'course_eng_01',
        skillId: 'skill_eng_vocab',
        text: 'Choose greeting',
        options: ['Wrong', 'Hello'],
        difficulty: 'easy',
        explanation: '',
      },
      0,
    );
    expect(reinfDiffXpRes.updatedProfile?.xp).toBe(135);
  });

  it('FIX-P1-50 (Round 3 Hardening): InteractiveLessonView ReinforcementModal never unmounts on syncProfileSnapshot when initially lazy-mounted, StableNavbarSlot stays single-mounted across /profile -> /dashboard -> /lesson -> /roadmap, and useLearnerStore.recordFlashcardSrs preserves newer per-card SRS entries', async () => {
    // Part A: Production first-open simulation where preloadedReinforcementModal starts null in InteractiveLessonView
    vi.resetModules();
    let resolveModalChunk!: (mod: {
      ReinforcementModal: React.ComponentType<{ isOpen: boolean }>;
    }) => void;
    let modalMounts = 0;
    let modalUnmounts = 0;
    const TrackedReinforcementModal: React.ComponentType<{ isOpen: boolean }> = () => {
      const [draftNote] = React.useState('wrong-feedback-preserved');
      React.useEffect(() => {
        modalMounts += 1;
        return () => {
          modalUnmounts += 1;
        };
      }, []);
      return React.createElement('div', { 'data-testid': 'tracked-reinf-modal' }, draftNote);
    };
    vi.doMock('@/features/reinforcement/ReinforcementModal', () => {
      return new Promise<{ ReinforcementModal: React.ComponentType<{ isOpen: boolean }> }>((r) => {
        resolveModalChunk = r;
      });
    });

    let resolveNavbarChunk!: (mod: { Navbar: React.ComponentType<{ currentView: string }> }) => void;
    let navbarMounts = 0;
    let navbarUnmounts = 0;
    const TrackedNavbar: React.ComponentType<{ currentView: string }> = ({ currentView }) => {
      React.useEffect(() => {
        navbarMounts += 1;
        return () => {
          navbarUnmounts += 1;
        };
      }, []);
      return React.createElement('nav', { 'data-testid': 'tracked-navbar' }, `nav:${currentView}`);
    };
    vi.doMock('@/presentation/components/Navbar', () => {
      return new Promise<{ Navbar: React.ComponentType<{ currentView: string }> }>((r) => {
        resolveNavbarChunk = r;
      });
    });

    try {
      const ReactIso = (await import('react')).default;
      const { InteractiveLessonView: IsolatedLessonView } = await import(
        '@/features/lesson/InteractiveLessonView'
      );
      const { useLearnerStore: isolatedLearnerStore } = await import('@/app/store/useLearnerStore');
      const { useCourseStore: isolatedCourseStore } = await import('@/app/store/useCourseStore');
      const { useLessonStore: isolatedLessonStore } = await import('@/app/store/useLessonStore');
      const { useRoadmapStore: isolatedRoadmapStore } = await import('@/app/store/useRoadmapStore');
      const AuthCtxIso = await import('@/core/context/useAuth');
      const { AppRouter: IsolatedAppRouter } = await import('@/app/router/AppRouter');
      const {
        clearWorkspaceBootstrap: isolatedClearBootstrap,
        getPreloadedNavbar: isolatedGetPreloadedNavbar,
      } = await import('@/app/router/routePrefetch');
      const { activeLearningTracker: isolatedTracker } = await import(
        '@/core/services/ActiveLearningTracker'
      );

      const startIsoSpy = vi.spyOn(isolatedTracker, 'start').mockImplementation(() => {});
      const stopIsoSpy = vi.spyOn(isolatedTracker, 'stop').mockImplementation(() => {});
      const setLessonIsoSpy = vi.spyOn(isolatedTracker, 'setLesson').mockImplementation(() => {});

      const today = learningDate(0);
      const baseLearner = {
        id: 'user-w5b4',
        name: 'Aziza',
        firstName: 'Aziza',
        lastName: 'Karimova',
        email: 'aziza@example.invalid',
        avatarUrl: '',
        xp: 120,
        streakDays: 3,
        lastActiveDate: today,
        selectedCourseId: 'course_eng_01',
        goal: 'mastery' as const,
        dailyMinutes: 15 as const,
        initialLevel: 'beginner' as const,
        createdAt: 0,
        completedNodeIds: ['node_eng_1'],
        completedReinforcementIds: [],
        completedLessonIds: ['lesson_eng_starter'],
        courseLevels: { course_eng_01: 'beginner' as const },
        courseLearningPlans: {
          course_eng_01: {
            goal: 'mastery' as const,
            dailyMinutes: 15 as const,
            initialLevel: 'beginner' as const,
          },
        },
        placementScoreByCourse: {},
        placementCefrByCourse: {},
        placementSkillScoresByCourse: {},
        scoresByCourse: {},
        flashcardSrsByCourse: {},
      };

      vi.spyOn(AuthCtxIso, 'useAuth').mockReturnValue({
        user: { id: 'user-w5b4', email: 'aziza@example.invalid' } as never,
        session: { access_token: 'jwt-w5b4', user: { id: 'user-w5b4' } } as never,
        profile: {
          id: 'user-w5b4',
          firstName: 'Aziza',
          lastName: 'Karimova',
          email: 'aziza@example.invalid',
          role: 'student',
        },
        isLoading: false,
        isDemoMode: false,
        isPasswordRecovery: false,
        signIn: vi.fn(),
        signUp: vi.fn(),
        signOut: vi.fn(),
        resetPassword: vi.fn(),
        resendConfirmation: vi.fn(),
        updatePassword: vi.fn(),
        updateProfile: vi.fn(),
        refreshProfile: vi.fn(),
        completeAuthCallback: vi.fn(),
        setDemoUser: vi.fn(),
      });

      const engCourse = {
        id: 'course_eng_01',
        title: 'Ingliz tili',
        description: 'English',
        subject: 'english' as const,
        iconName: 'BookOpen',
        primaryColor: '#4F46E5',
        secondaryColor: '#818CF8',
        skills: [],
        lessons: [],
      };
      isolatedCourseStore.setState({
        courses: [engCourse],
        activeCourse: engCourse,
        activeCourseSkills: [],
        isLoading: false,
        error: null,
      });
      vi.spyOn(isolatedCourseStore.getState(), 'loadCourses').mockResolvedValue(undefined);
      isolatedLearnerStore.setState({ profile: baseLearner, isLoading: false });
      vi.spyOn(isolatedLearnerStore.getState(), 'loadProfile').mockImplementation(async () => {
        isolatedLearnerStore.setState({ profile: baseLearner, isLoading: false });
      });
      vi.spyOn(isolatedRoadmapStore.getState(), 'loadRoadmap').mockResolvedValue(undefined);

      const lessonWithReinf: Lesson = {
        id: 'lesson_reinf_stability',
        courseId: 'course_eng_01',
        skillId: 'skill_eng_vocab',
        title: 'Reinforcement Modal Stability',
        summary: 'Summary',
        estimatedMinutes: 5,
        steps: [
          {
            id: 'step_1',
            stepNumber: 1,
            type: 'interactive_question',
            title: 'Q1',
            content: '',
            interactiveQuestion: {
              id: 'q_step_1',
              courseId: 'course_eng_01',
              skillId: 'skill_eng_vocab',
              text: 'Pick greeting',
              options: ['Bye', 'Hello'],
              difficulty: 'easy',
              explanation: '',
            },
          },
        ],
        reinforcementExercise: {
          id: 'q_reinf_1',
          courseId: 'course_eng_01',
          skillId: 'skill_eng_vocab',
          text: 'Reinforce greeting',
          options: ['Wrong', 'Hello'],
          difficulty: 'easy',
          explanation: '',
        },
      };

      isolatedLessonStore.setState({
        currentLesson: lessonWithReinf,
        currentStepIndex: 0,
        isLoading: false,
        isGeneratingAI: false,
        isCompleted: false,
        showReinforcementModal: true,
        error: null,
        loadLesson: vi.fn(async () => {}),
        clearSession: vi.fn(),
      });

      const modalView = render(
        ReactIso.createElement(IsolatedLessonView, {
          lessonId: 'lesson_reinf_stability',
          onFinish: () => {},
          onBackToRoadmap: () => {},
        }),
      );

      // Modal opened while preloadedReinforcementModal was null -> resolve dynamic chunk now
      await act(async () => {
        resolveModalChunk({ ReinforcementModal: TrackedReinforcementModal });
      });
      await waitFor(() => {
        expect(modalMounts).toBe(1);
      });
      expect(modalUnmounts).toBe(0);

      // Wrong reinforcement attempt calls syncProfileSnapshot -> must NOT unmount/remount open ReinforcementModal!
      act(() => {
        isolatedLearnerStore.getState().syncProfileSnapshot({
          ...baseLearner,
          xp: baseLearner.xp + 5,
        });
      });
      expect(modalUnmounts).toBe(0);
      expect(modalMounts).toBe(1);
      expect(modalView.container.textContent).toContain('wrong-feedback-preserved');
      modalView.unmount();
      cleanup();

      // Part B: StableNavbarSlot transitions across /profile (getPreloadedNavbar() === null) -> /?view=dashboard -> /?view=lesson -> /?view=roadmap
      isolatedClearBootstrap();
      expect(isolatedGetPreloadedNavbar()).toBeNull();
      window.history.replaceState({}, '', '/?view=profile');
      const routerView = render(ReactIso.createElement(IsolatedAppRouter));
      expect(navbarMounts).toBe(0);

      await act(async () => {
        resolveNavbarChunk({ Navbar: TrackedNavbar });
      });
      await waitFor(() => {
        expect(navbarMounts).toBe(1);
      });
      expect(navbarUnmounts).toBe(0);
      expect(routerView.getByTestId('tracked-navbar').textContent).toBe('nav:profile');

      // Navigate /profile -> /?view=dashboard: Navbar stays mounted without double-mounting
      act(() => {
        window.history.pushState({}, '', '/?view=dashboard');
        window.dispatchEvent(new PopStateEvent('popstate'));
      });
      await waitFor(() => {
        expect(routerView.getByTestId('tracked-navbar').textContent).toBe('nav:dashboard');
      });
      expect(navbarMounts).toBe(1);
      expect(navbarUnmounts).toBe(0);

      // Navigate /?view=dashboard -> /?view=lesson: Navbar unmounts cleanly on full-screen lesson
      act(() => {
        window.history.pushState({}, '', '/?view=lesson&lessonId=lesson_reinf_stability');
        window.dispatchEvent(new PopStateEvent('popstate'));
      });
      expect(navbarUnmounts).toBe(1);

      // Navigate /?view=lesson -> /?view=roadmap: preloaded Navbar mounts synchronously in 1 commit (0 skeleton stickiness)
      act(() => {
        window.history.pushState({}, '', '/?view=roadmap');
        window.dispatchEvent(new PopStateEvent('popstate'));
      });
      expect(navbarMounts).toBe(2);
      expect(routerView.getByTestId('tracked-navbar').textContent).toBe('nav:roadmap');
      routerView.unmount();
      cleanup();

      startIsoSpy.mockRestore();
      stopIsoSpy.mockRestore();
      setLessonIsoSpy.mockRestore();
    } finally {
      vi.doUnmock('@/features/reinforcement/ReinforcementModal');
      vi.doUnmock('@/presentation/components/Navbar');
      vi.resetModules();
    }

    // Part C: useLearnerStore.recordFlashcardSrs preserves newer per-card SRS entries in state.profile instead of clobbering them with stale deck entries
    const { supabaseLearnerRepository: activeRepo } = await import(
      '@/data/repositories/SupabaseLearnerRepository'
    );
    const { useLearnerStore: freshLearnerStore } = await import('@/app/store/useLearnerStore');
    const staleCardBObj = {
      cardId: 'card_B',
      status: 'need_practice' as const,
      bucket: 'need_practice' as const,
      reviewCount: 1,
      intervalDays: 0,
      lastReviewedAt: '2026-12-07T10:00:00.000Z',
      nextReviewAt: '2026-12-07T10:00:00.000Z',
    };
    const newerCardBObj = {
      cardId: 'card_B',
      status: 'remembered' as const,
      bucket: 'review' as const,
      reviewCount: 3,
      intervalDays: 3,
      lastReviewedAt: '2026-12-07T12:00:00.000Z',
      nextReviewAt: '2026-12-10T12:00:00.000Z',
    };
    const newCardAObj = {
      cardId: 'card_A',
      status: 'remembered' as const,
      bucket: 'learning' as const,
      reviewCount: 1,
      intervalDays: 1,
      lastReviewedAt: '2026-12-07T12:01:00.000Z',
      nextReviewAt: '2026-12-08T12:01:00.000Z',
    };

    const srsBaseProfile = {
      id: 'user-w5b4',
      name: 'Aziza',
      firstName: 'Aziza',
      lastName: 'Karimova',
      email: 'aziza@example.invalid',
      avatarUrl: '',
      xp: 120,
      streakDays: 3,
      lastActiveDate: learningDate(0),
      selectedCourseId: 'course_eng_01',
      goal: 'mastery' as const,
      dailyMinutes: 15 as const,
      initialLevel: 'beginner' as const,
      createdAt: 0,
      completedNodeIds: [],
      completedReinforcementIds: [],
      completedLessonIds: [],
      courseLevels: {},
      courseLearningPlans: {},
      placementScoreByCourse: {},
      placementCefrByCourse: {},
      placementSkillScoresByCourse: {},
      scoresByCourse: {},
      flashcardSrsByCourse: {
        course_eng_01: {
          card_B: newerCardBObj,
        },
      },
    };
    freshLearnerStore.setState({ profile: srsBaseProfile, isLoading: false });
    const recordSrsSpy = vi.spyOn(activeRepo, 'recordFlashcardSrs').mockResolvedValueOnce({
      ...srsBaseProfile,
      flashcardSrsByCourse: {
        course_eng_01: {
          card_A: newCardAObj,
          card_B: staleCardBObj,
        },
      },
    });
    await freshLearnerStore.getState().recordFlashcardSrs('course_eng_01', 'card_A', 'remembered');
    recordSrsSpy.mockRestore();

    expect(
      freshLearnerStore.getState().profile?.flashcardSrsByCourse?.course_eng_01?.card_A?.status,
    ).toBe('remembered');
    expect(
      freshLearnerStore.getState().profile?.flashcardSrsByCourse?.course_eng_01?.card_B,
    ).toEqual(newerCardBObj);
  });
});
