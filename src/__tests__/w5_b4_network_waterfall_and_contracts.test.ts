// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SupabaseLearnerRepository, supabaseLearnerRepository } from '@/data/repositories/SupabaseLearnerRepository';
import { useLearnerStore } from '@/app/store/useLearnerStore';
import { useLessonStore } from '@/app/store/useLessonStore';
import { SubmitReinforcementUseCase } from '@/domain/usecases/SubmitReinforcementUseCase';
import { GetRoadmapUseCase } from '@/domain/usecases/GetRoadmapUseCase';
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
    supabaseLearnerRepository.clearSessionState();
    vi.restoreAllMocks();
  });

  it('FIX-P1-50: non-final lesson quiz submission executes 1 RPC RTT with 0 redundant getProfile() or auth.getUser() network calls', async () => {
    const initialProfile = await supabaseLearnerRepository.getProfile();
    useLearnerStore.setState({ profile: initialProfile, isLoading: false, error: null });

    const q1: Question = {
      id: 'q_eng_1',
      courseId: 'course_eng_01',
      skillId: 'skill_eng_vocab',
      text: 'Choose greeting',
      options: ['Bye', 'Hello'],
      difficulty: 'easy',
    };
    const q2: Question = {
      id: 'q_eng_2',
      courseId: 'course_eng_01',
      skillId: 'skill_eng_vocab',
      text: 'Choose farewell',
      options: ['Hello', 'Goodbye'],
      difficulty: 'easy',
    };
    const multiStepLesson: Lesson = {
      id: 'lesson_eng_w5b4',
      courseId: 'course_eng_01',
      skillId: 'skill_eng_vocab',
      title: 'Greetings',
      summary: 'Summary',
      difficulty: 'easy',
      estimatedMinutes: 5,
      steps: [
        { id: 'step_1', type: 'interactive_question', title: 'Q1', content: '', interactiveQuestion: q1 },
        { id: 'step_2', type: 'interactive_question', title: 'Q2', content: '', interactiveQuestion: q2 },
      ],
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

  it('FIX-P1-50: wrong reinforcement attempt with hydrated profile executes 1 submit_answer_attempt RPC and 0 getProfile() waterfalls', async () => {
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
});
