import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useLearnerStore } from '@/app/store/useLearnerStore';
import { usePlacementStore } from '@/app/store/usePlacementStore';
import { supabaseLearnerRepository, SupabaseLearnerRepository } from '@/data/repositories/SupabaseLearnerRepository';
import {
  parsePlacementDifficulty,
  resolvePlacementDifficulty,
} from '@/domain/placement/placementDifficulty';
import { AdaptiveQuestionSelector } from '@/domain/personalization/AdaptiveQuestionSelector';
import { SkillScoringEngine } from '@/domain/personalization/SkillScoringEngine';

const backend = vi.hoisted(() => ({ rpc: vi.fn() }));

vi.mock('@/core/config/supabase', () => ({
  isSupabaseConfigured: true,
  supabase: { rpc: backend.rpc, auth: { getUser: vi.fn() } },
}));

vi.mock('@/core/runtime/demoRuntime', () => ({
  isDemoRuntimeActive: () => false,
  setDemoRuntimeActive: vi.fn(),
}));

const fixture = JSON.parse(
  readFileSync(new URL('../../content/placement-difficulty-contract-fixtures.json', import.meta.url), 'utf8'),
) as {
  parseCases: Array<{ input: string | null; expected: 'easy' | 'medium' | 'hard' | null }>;
  resolveCases: Array<{
    id: string;
    server?: string | null;
    serverMissing?: boolean;
    local: 'easy' | 'medium' | 'hard' | null;
    localIdMatch: boolean;
    expected: 'easy' | 'medium' | 'hard' | null;
  }>;
};

function payload(difficulty: unknown, id = 'q_server_only_physics', includeDifficulty = true) {
  const question: Record<string, unknown> = {
    id,
    course_id: 'course_physics_01',
    skill_id: 'skill_phys_01',
    text: 'Savol',
    options: ['A', 'B', 'C', 'D'],
    cefr_level: null,
  };
  if (includeDifficulty) question.difficulty = difficulty;
  return {
    session_id: '11111111-1111-1111-1111-111111111111',
    question_number: 1,
    total_questions: 4,
    reset: false,
    can_retake: false,
    question,
    result: null,
  };
}

describe('placement difficulty contract', () => {
  const repo = new SupabaseLearnerRepository();

  beforeEach(() => {
    backend.rpc.mockReset();
    vi.restoreAllMocks();
    usePlacementStore.getState().resetPlacement();
  });

  it.each(fixture.parseCases)('parses $input as $expected', ({ input, expected }) => {
    expect(parsePlacementDifficulty(input)).toBe(expected);
  });

  it('treats a missing field as unknown', () => {
    expect(parsePlacementDifficulty(undefined)).toBeNull();
  });

  it.each(fixture.resolveCases)('resolves case $id to $expected', (row) => {
    const server = row.serverMissing ? undefined : row.server;
    expect(resolvePlacementDifficulty(server, row.localIdMatch ? row.local : null)).toBe(row.expected);
  });

  it('keeps a canonical server difficulty on the mapped question', async () => {
    backend.rpc.mockResolvedValueOnce({ data: payload('HARD'), error: null });
    const session = await repo.advancePlacement('course_physics_01');
    expect(session.question?.difficulty).toBe('hard');
  });

  it('does not map an unknown server difficulty to medium', async () => {
    backend.rpc.mockResolvedValueOnce({ data: payload('expert'), error: null });
    const session = await repo.advancePlacement('course_physics_01');
    expect(session.question?.difficulty).not.toBe('medium');
    expect(parsePlacementDifficulty(session.question?.difficulty)).toBeNull();
  });

  it('uses the exact local bank difficulty when the server value is unknown', async () => {
    backend.rpc.mockResolvedValueOnce({
      data: payload(null, 'q_live_phys_01_hard'),
      error: null,
    });
    vi.spyOn(supabaseLearnerRepository, 'supportsServerPlacementPersistence', 'get').mockReturnValue(true);
    vi.spyOn(supabaseLearnerRepository, 'advancePlacement').mockImplementation((courseId) => repo.advancePlacement(courseId));

    await usePlacementStore.getState().initPlacement('course_physics_01');
    expect(usePlacementStore.getState().currentQuestion?.id).toBe('q_live_phys_01_hard');
    expect(usePlacementStore.getState().currentQuestion?.difficulty).toBe('hard');
    expect(usePlacementStore.getState().error).toBeNull();
  });

  it('stops active placement when difficulty stays unknown and keeps the session', async () => {
    backend.rpc.mockResolvedValueOnce({ data: payload('expert'), error: null });
    vi.spyOn(supabaseLearnerRepository, 'supportsServerPlacementPersistence', 'get').mockReturnValue(true);
    vi.spyOn(supabaseLearnerRepository, 'advancePlacement').mockImplementation((courseId) => repo.advancePlacement(courseId));

    await usePlacementStore.getState().initPlacement('course_physics_01');
    const state = usePlacementStore.getState();
    expect(state.currentQuestion).toBeNull();
    expect(state.sessionId).toBe('11111111-1111-1111-1111-111111111111');
    expect(state.error).toBeTruthy();
    expect(state.history).toEqual([]);
    expect(state.submissions).toEqual([]);
  });

  it('does not submit an active question whose difficulty is unknown', async () => {
    usePlacementStore.setState({
      currentQuestion: {
        id: 'q_server_only_physics',
        courseId: 'course_physics_01',
        skillId: 'skill_phys_01',
        text: 'Savol',
        options: ['A', 'B'],
        difficulty: undefined,
        explanation: '',
      },
      sessionId: '11111111-1111-1111-1111-111111111111',
      totalQuestionsToAsk: 4,
      questionNumber: 1,
    });
    const submitted = await usePlacementStore.getState().submitAnswer(0);
    expect(submitted).toBe(false);
    expect(usePlacementStore.getState().history).toEqual([]);
    expect(usePlacementStore.getState().submissions).toEqual([]);
    expect(usePlacementStore.getState().sessionId).toBe('11111111-1111-1111-1111-111111111111');
  });

  it('keeps a completed review readable when review difficulty is unknown', async () => {
    backend.rpc.mockResolvedValueOnce({
      data: {
        session_id: '11111111-1111-1111-1111-111111111111',
        question_number: 4,
        total_questions: 4,
        reset: false,
        can_retake: true,
        question: null,
        result: {
          attempt_id: 'plc_1',
          weakest_skill_id: 'skill_phys_01',
          completed_at: '2026-12-23T00:00:00.000Z',
          answers: [{
            question_id: 'q_server_only_physics',
            selected_index: 0,
            is_correct: true,
            time_spent_seconds: 4,
            question_text: 'Savol',
            selected_option: 'A',
            correct_option: 'A',
            explanation: 'Izoh',
            skill_id: 'skill_phys_01',
            difficulty: 'expert',
          }],
        },
      },
      error: null,
    });
    const session = await repo.advancePlacement('course_physics_01');
    expect(session.result?.review?.[0]?.questionText).toBe('Savol');
    expect(session.result?.review?.[0]?.difficulty).toBeUndefined();
    expect(session.result?.submissions).toHaveLength(1);
  });

  it('does not choose the next adaptive question from a coerced medium history item', () => {
    const bank = [
      { id: 'e', courseId: 'course_physics_01', skillId: 'skill_phys_01', difficulty: 'easy' as const, text: '', options: [], explanation: '' },
      { id: 'm', courseId: 'course_physics_01', skillId: 'skill_phys_01', difficulty: 'medium' as const, text: '', options: [], explanation: '' },
      { id: 'h', courseId: 'course_physics_01', skillId: 'skill_phys_01', difficulty: 'hard' as const, text: '', options: [], explanation: '' },
    ];
    const afterHard = AdaptiveQuestionSelector.getNextQuestion(
      bank,
      ['skill_phys_01'],
      [{ questionId: 'h', skillId: 'skill_phys_01', difficulty: 'hard', isCorrect: false }],
      2,
    );
    const afterMedium = AdaptiveQuestionSelector.getNextQuestion(
      bank,
      ['skill_phys_01'],
      [{ questionId: 'h', skillId: 'skill_phys_01', difficulty: 'medium', isCorrect: false }],
      2,
    );
    expect(afterHard?.difficulty).toBe('medium');
    expect(afterMedium?.difficulty).toBe('easy');
  });

  it.each(['easy', 'medium', 'hard'] as const)('keeps a real %s difficulty on completed scoring questions', async (difficulty) => {
    const scoreSpy = vi.spyOn(SkillScoringEngine, 'computePlacementScores');
    await startFinishedPlacement('course_physics_01', [{
      questionId: 'q_server_only_physics',
      skillId: 'skill_phys_01',
      difficulty,
    }]);
    expect(scoreSpy.mock.calls[0]?.[1]?.[0]?.difficulty).toBe(difficulty);
    expect(usePlacementStore.getState().assessmentResult?.review?.[0]?.difficulty).toBe(difficulty);
    expect(usePlacementStore.getState().assessmentResult?.overallScore).toBe(100);
    expect(usePlacementStore.getState().assessmentResult?.computedScores.skill_phys_01?.score).toBe(100);
  });

  it('does not turn a null completed-review difficulty into medium', async () => {
    const scoreSpy = vi.spyOn(SkillScoringEngine, 'computePlacementScores');
    await startFinishedPlacement('course_physics_01', [{
      questionId: 'q_server_only_physics',
      skillId: 'skill_phys_01',
      difficulty: null,
    }]);
    const state = usePlacementStore.getState();
    expect(state.hasFinished).toBe(true);
    expect(state.assessmentResult?.review?.[0]?.questionText).toBe('Savol');
    expect(state.assessmentResult?.review?.[0]?.difficulty).toBeUndefined();
    expect(scoreSpy.mock.calls[0]?.[1]?.[0]?.difficulty).toBeUndefined();
    expect(state.assessmentResult?.overallScore).toBe(100);
    expect(state.assessmentResult?.computedScores.skill_phys_01?.score).toBe(100);
  });

  it('keeps a missing completed-review difficulty unknown', async () => {
    const scoreSpy = vi.spyOn(SkillScoringEngine, 'computePlacementScores');
    await startFinishedPlacement('course_physics_01', [{
      questionId: 'q_server_only_physics',
      skillId: 'skill_phys_01',
    }]);
    expect(usePlacementStore.getState().hasFinished).toBe(true);
    expect(usePlacementStore.getState().assessmentResult?.review?.[0]?.difficulty).toBeUndefined();
    expect(scoreSpy.mock.calls[0]?.[1]?.[0]?.difficulty).toBeUndefined();
  });

  it('uses the exact local English difficulty when the completed review omits difficulty', async () => {
    const scoreSpy = vi.spyOn(SkillScoringEngine, 'computePlacementScores');
    await startFinishedPlacement('course_eng_01', [{
      questionId: 'q_eng_place_vocab_a1',
      skillId: 'skill_eng_vocab',
      cefrLevel: 'A1',
      difficulty: null,
    }]);
    expect(scoreSpy.mock.calls[0]?.[1]?.[0]?.difficulty).toBe('easy');
    expect(usePlacementStore.getState().assessmentResult?.placementCefr).toBe('A1');
    expect(usePlacementStore.getState().assessmentResult?.computedScores.skill_eng_vocab?.score).toBe(100);
  });

  it('does not invent medium for an English review question with no local match', async () => {
    const scoreSpy = vi.spyOn(SkillScoringEngine, 'computePlacementScores');
    const cefrSpy = vi.spyOn(
      await import('@/domain/personalization/EnglishCefrPlacement'),
      'computeEnglishPlacementCefr',
    );
    await startFinishedPlacement('course_eng_01', [{
      questionId: 'q_server_only_english',
      skillId: 'skill_eng_reading',
      cefrLevel: 'B1',
      difficulty: null,
    }]);
    expect(scoreSpy.mock.calls[0]?.[1]?.[0]?.difficulty).toBeUndefined();
    expect(cefrSpy.mock.calls[0]?.[0]?.[0]?.difficulty).toBeUndefined();
    expect(usePlacementStore.getState().assessmentResult?.placementCefr).toBe('B1');
    expect(usePlacementStore.getState().assessmentResult?.overallScore).toBe(100);
  });

  it('uses the exact local Turkish difficulty when the completed review omits difficulty', async () => {
    const cefrSpy = vi.spyOn(
      await import('@/domain/personalization/TurkishCefrPlacement'),
      'computeTurkishPlacementCefr',
    );
    await startFinishedPlacement('course_turkish_01', [{
      questionId: 'q_tr_place_01',
      skillId: 'skill_tr_speaking',
      cefrLevel: 'A1',
      difficulty: null,
    }]);
    expect(cefrSpy.mock.calls[0]?.[0]?.[0]?.difficulty).toBe('easy');
    const unknownCefr = usePlacementStore.getState().assessmentResult?.placementCefr;
    const unknownScore = usePlacementStore.getState().assessmentResult?.computedScores.skill_tr_speaking?.score;
    await startFinishedPlacement('course_turkish_01', [{
      questionId: 'q_tr_place_01',
      skillId: 'skill_tr_speaking',
      cefrLevel: 'A1',
      difficulty: 'medium',
    }]);
    expect(usePlacementStore.getState().assessmentResult?.placementCefr).toBe(unknownCefr);
    expect(unknownScore).toBe(100);
    expect(usePlacementStore.getState().assessmentResult?.computedScores.skill_tr_speaking?.score).toBe(100);
  });

  it('keeps English CEFR and skill score unchanged when review difficulty is unknown', async () => {
    await startFinishedPlacement('course_eng_01', [{
      questionId: 'q_eng_place_vocab_a1',
      skillId: 'skill_eng_vocab',
      cefrLevel: 'A1',
      difficulty: 'medium',
    }]);
    const withMedium = usePlacementStore.getState().assessmentResult;
    await startFinishedPlacement('course_eng_01', [{
      questionId: 'q_eng_place_vocab_a1',
      skillId: 'skill_eng_vocab',
      cefrLevel: 'A1',
      difficulty: null,
    }]);
    const withUnknown = usePlacementStore.getState().assessmentResult;
    expect(withUnknown?.placementCefr).toBe(withMedium?.placementCefr);
    expect(withUnknown?.overallScore).toBe(withMedium?.overallScore);
    expect(withUnknown?.computedScores.skill_eng_vocab?.score).toBe(withMedium?.computedScores.skill_eng_vocab?.score);
  });
});

async function startFinishedPlacement(
  courseId: string,
  answers: Array<{
    questionId: string;
    skillId: string;
    cefrLevel?: string;
    difficulty?: string | null;
  }>,
) {
  const profile = {
    id: 'learner_difficulty_review',
    name: 'Review',
    selectedCourseId: courseId,
    goal: 'mastery' as const,
    dailyMinutes: 15 as const,
    initialLevel: 'beginner' as const,
    xp: 0,
    streakDays: 0,
    lastActiveDate: '',
    scoresByCourse: {},
    completedLessonIds: [],
    completedNodeIds: [],
    completedReinforcementIds: [],
    createdAt: Date.now(),
  };
  useLearnerStore.setState({ profile, isLoading: false });
  vi.spyOn(useLearnerStore.getState(), 'loadProfile').mockResolvedValue(undefined);
  vi.spyOn(supabaseLearnerRepository, 'updateProfile').mockResolvedValue(profile);
  vi.spyOn(supabaseLearnerRepository, 'supportsServerPlacementPersistence', 'get').mockReturnValue(true);
  const finishedRepo = new SupabaseLearnerRepository();
  vi.spyOn(supabaseLearnerRepository, 'advancePlacement').mockImplementation((id) => finishedRepo.advancePlacement(id));
  backend.rpc.mockResolvedValueOnce({
    data: {
      session_id: '11111111-1111-1111-1111-111111111111',
      question_number: answers.length,
      total_questions: answers.length,
      reset: false,
      can_retake: true,
      question: null,
      result: {
        attempt_id: 'plc_difficulty_review',
        weakest_skill_id: answers[0]?.skillId ?? '',
        completed_at: '2026-12-23T00:00:00.000Z',
        answers: answers.map((answer) => ({
          question_id: answer.questionId,
          selected_index: 0,
          is_correct: true,
          time_spent_seconds: 4,
          question_text: 'Savol',
          selected_option: 'A',
          correct_option: 'A',
          explanation: 'Izoh',
          skill_id: answer.skillId,
          cefr_level: answer.cefrLevel ?? null,
          ...(answer.difficulty !== undefined ? { difficulty: answer.difficulty } : {}),
        })),
      },
    },
    error: null,
  });
  await usePlacementStore.getState().initPlacement(courseId);
}
