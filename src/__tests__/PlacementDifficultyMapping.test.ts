import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useLearnerStore } from '@/app/store/useLearnerStore';
import { usePlacementStore } from '@/app/store/usePlacementStore';
import { supabaseLearnerRepository, SupabaseLearnerRepository } from '@/data/repositories/SupabaseLearnerRepository';
import type { PlacementSession } from '@/domain/entities/Assessment';
import type { DifficultyLevel } from '@/core/types/common';
import { englishQuestionCefrRank } from '@/domain/personalization/EnglishCefrPlacement';
import { AdaptiveQuestionSelector } from '@/domain/personalization/AdaptiveQuestionSelector';
import turkishPlacement from '../../content/turkish/placement-questions.json';
import turkishPublished from '../../content/turkish/published.json';

const backend = vi.hoisted(() => ({ rpc: vi.fn() }));

vi.mock('@/core/config/supabase', () => ({
  isSupabaseConfigured: true,
  supabase: { rpc: backend.rpc, auth: { getUser: vi.fn() } },
}));

vi.mock('@/core/runtime/demoRuntime', () => ({
  isDemoRuntimeActive: () => false,
  setDemoRuntimeActive: vi.fn(),
}));

const COURSES = ['course_eng_01', 'course_physics_01', 'course_logic', 'course_turkish_01'] as const;

function placementQuestion(courseId: string, difficulty: string, id = `q_${courseId}_${difficulty}`) {
  return {
    id,
    course_id: courseId,
    skill_id: 'skill_sample',
    text: 'Savol',
    options: ['A', 'B', 'C', 'D'],
    difficulty,
    cefr_level: 'A2',
    correct_index: 1,
    explanation: 'secret',
  };
}

function placementPayload(courseId: string, difficulty: string, number = 1, id?: string) {
  return {
    session_id: '11111111-1111-1111-1111-111111111111',
    question_number: number,
    total_questions: 4,
    reset: false,
    can_retake: false,
    question: placementQuestion(courseId, difficulty, id),
    result: null,
  };
}

describe('placement difficulty mapping', () => {
  const repo = new SupabaseLearnerRepository();

  beforeEach(() => {
    backend.rpc.mockReset();
    vi.restoreAllMocks();
    usePlacementStore.getState().resetPlacement();
  });

  it.each(COURSES)('keeps an easy RPC difficulty for %s', async (courseId) => {
    backend.rpc.mockResolvedValueOnce({ data: placementPayload(courseId, 'easy'), error: null });
    const session = await repo.advancePlacement(courseId);
    expect(session.question?.difficulty).toBe('easy');
    expect(session.question).not.toHaveProperty('correctIndex');
    expect(session.question?.explanation).toBe('');
  });

  it.each(COURSES)('keeps a medium RPC difficulty for %s', async (courseId) => {
    backend.rpc.mockResolvedValueOnce({ data: placementPayload(courseId, 'medium'), error: null });
    const session = await repo.advancePlacement(courseId);
    expect(session.question?.difficulty).toBe('medium');
  });

  it.each(COURSES)('keeps a hard RPC difficulty for %s', async (courseId) => {
    backend.rpc.mockResolvedValueOnce({ data: placementPayload(courseId, 'hard'), error: null });
    const session = await repo.advancePlacement(courseId);
    expect(session.question?.difficulty).toBe('hard');
  });

  it('keeps the English CEFR level returned by the RPC', async () => {
    backend.rpc.mockResolvedValueOnce({
      data: placementPayload('course_eng_01', 'medium', 1, 'q_eng_place_vocab_a2'),
      error: null,
    });
    const session = await repo.advancePlacement('course_eng_01');
    expect(session.question?.cefrLevel).toBe('A2');
  });

  it('keeps review CEFR and difficulty from a finished English placement result', async () => {
    backend.rpc.mockResolvedValueOnce({
      data: {
        session_id: '11111111-1111-1111-1111-111111111111',
        question_number: 12,
        total_questions: 12,
        reset: false,
        can_retake: true,
        question: null,
        result: {
          attempt_id: 'plc_1',
          weakest_skill_id: 'skill_eng_vocab',
          completed_at: '2026-12-23T00:00:00.000Z',
          answers: [{
            question_id: 'q_server_only_english',
            selected_index: 0,
            is_correct: true,
            time_spent_seconds: 4,
            question_text: 'Savol',
            selected_option: 'A',
            correct_option: 'A',
            explanation: 'Izoh',
            cefr_level: 'C1',
            difficulty: 'hard',
          }],
        },
      },
      error: null,
    });
    const session = await repo.advancePlacement('course_eng_01');
    expect(session.result?.review?.[0]).toMatchObject({
      questionId: 'q_server_only_english',
      cefrLevel: 'C1',
      difficulty: 'hard',
    });
  });

  it('leaves CEFR empty when the RPC returns no CEFR level', async () => {
    const payload = placementPayload('course_physics_01', 'hard');
    payload.question.cefr_level = null as unknown as string;
    backend.rpc.mockResolvedValueOnce({ data: payload, error: null });
    const session = await repo.advancePlacement('course_physics_01');
    expect(session.question?.cefrLevel).toBeUndefined();
  });

  it('maps a server CEFR level through to placement state when the question is absent from the local bank', async () => {
    const payload = placementPayload('course_eng_01', 'hard', 1, 'q_server_only_english');
    payload.question.cefr_level = 'C1';
    backend.rpc.mockResolvedValueOnce({ data: payload, error: null });
    vi.spyOn(supabaseLearnerRepository, 'supportsServerPlacementPersistence', 'get').mockReturnValue(true);
    vi.spyOn(supabaseLearnerRepository, 'advancePlacement').mockImplementation((courseId) => repo.advancePlacement(courseId));

    await usePlacementStore.getState().initPlacement('course_eng_01');
    expect(usePlacementStore.getState().currentQuestion?.id).toBe('q_server_only_english');
    expect(usePlacementStore.getState().currentQuestion?.cefrLevel).toBe('C1');
    expect(usePlacementStore.getState().currentQuestion?.difficulty).toBe('hard');
  });

  it('keeps a server CEFR level when the question is not in the local bank', async () => {
    vi.spyOn(supabaseLearnerRepository, 'supportsServerPlacementPersistence', 'get').mockReturnValue(true);
    vi.spyOn(supabaseLearnerRepository, 'advancePlacement').mockResolvedValue({
      id: '11111111-1111-1111-1111-111111111111',
      number: 1,
      total: 12,
      wasReset: false,
      canRetake: false,
      question: {
        id: 'q_server_only_english',
        courseId: 'course_eng_01',
        skillId: 'skill_eng_reading',
        text: 'Savol',
        options: ['A', 'B'],
        difficulty: 'hard',
        cefrLevel: 'C1',
        explanation: '',
      },
      result: null,
    });

    await usePlacementStore.getState().initPlacement('course_eng_01');
    expect(usePlacementStore.getState().currentQuestion?.id).toBe('q_server_only_english');
    expect(usePlacementStore.getState().currentQuestion?.cefrLevel).toBe('C1');
  });

  it('does not let local bank hydration replace the server CEFR level', async () => {
    vi.spyOn(supabaseLearnerRepository, 'supportsServerPlacementPersistence', 'get').mockReturnValue(true);
    vi.spyOn(supabaseLearnerRepository, 'advancePlacement').mockResolvedValue({
      id: '11111111-1111-1111-1111-111111111111',
      number: 1,
      total: 12,
      wasReset: false,
      canRetake: false,
      question: {
        id: 'q_eng_place_vocab_a1',
        courseId: 'course_eng_01',
        skillId: 'skill_eng_vocab',
        text: 'Savol',
        options: ['A', 'B'],
        difficulty: 'easy',
        cefrLevel: 'C2',
        explanation: '',
      },
      result: null,
    });

    await usePlacementStore.getState().initPlacement('course_eng_01');
    expect(usePlacementStore.getState().currentQuestion?.cefrLevel).toBe('C2');
  });

  it('leaves an unknown RPC difficulty unset instead of calling it medium', async () => {
    backend.rpc.mockResolvedValueOnce({
      data: placementPayload('course_physics_01', 'expert'),
      error: null,
    });
    const session = await repo.advancePlacement('course_physics_01');
    expect(session.question?.difficulty).toBeUndefined();
  });

  it('throws the existing safe error when the RPC fails', async () => {
    backend.rpc.mockResolvedValueOnce({
      data: null,
      error: { code: '42501', message: 'Diagnostika sessiyasini qayta yuklang.' },
    });
    await expect(repo.advancePlacement('course_eng_01')).rejects.toThrow('Diagnostika sessiyasini qayta yuklang.');
  });

  it('throws when the RPC response has neither a question nor a result', async () => {
    backend.rpc.mockResolvedValueOnce({
      data: { session_id: '11111111-1111-1111-1111-111111111111', question: null, result: null },
      error: null,
    });
    await expect(repo.advancePlacement('course_logic')).rejects.toThrow('Diagnostika bilan boğlanib bölmadi. Qayta urinib köring.');
  });

  it('does not let local bank hydration replace the server difficulty', async () => {
    vi.spyOn(supabaseLearnerRepository, 'supportsServerPlacementPersistence', 'get').mockReturnValue(true);
    vi.spyOn(supabaseLearnerRepository, 'advancePlacement').mockResolvedValue({
      id: '11111111-1111-1111-1111-111111111111',
      number: 1,
      total: 12,
      wasReset: false,
      canRetake: false,
      question: {
        id: 'q_eng_place_vocab_a1',
        courseId: 'course_eng_01',
        skillId: 'skill_eng_vocab',
        text: 'Savol',
        options: ['A', 'B'],
        difficulty: 'hard',
        explanation: '',
      },
      result: null,
    });

    await usePlacementStore.getState().initPlacement('course_eng_01');
    expect(usePlacementStore.getState().currentQuestion?.id).toBe('q_eng_place_vocab_a1');
    expect(usePlacementStore.getState().currentQuestion?.difficulty).toBe('hard');
  });

  it('keeps each server difficulty across consecutive placement questions', async () => {
    const difficulties: DifficultyLevel[] = ['medium', 'hard', 'easy'];
    vi.spyOn(supabaseLearnerRepository, 'supportsServerPlacementPersistence', 'get').mockReturnValue(true);
    const advance = vi.spyOn(supabaseLearnerRepository, 'advancePlacement');
    difficulties.forEach((difficulty, index) => {
      const session: PlacementSession = {
        id: '11111111-1111-1111-1111-111111111111',
        number: index + 1,
        total: 4,
        wasReset: false,
        canRetake: false,
        question: {
          id: `q_step_${index + 1}`,
          courseId: 'course_turkish_01',
          skillId: 'skill_tr_vocab',
          text: 'Savol',
          options: ['A', 'B'],
          difficulty,
          explanation: '',
        },
        result: null,
      };
      advance.mockResolvedValueOnce(session);
    });

    await usePlacementStore.getState().initPlacement('course_turkish_01');
    expect(usePlacementStore.getState().currentQuestion?.difficulty).toBe('medium');

    await usePlacementStore.getState().submitAnswer(0);
    expect(usePlacementStore.getState().currentQuestion?.difficulty).toBe('hard');

    await usePlacementStore.getState().submitAnswer(0);
    expect(usePlacementStore.getState().currentQuestion?.difficulty).toBe('easy');
  });

  it.each(COURSES)('keeps the review skill_id returned by the RPC for %s', async (courseId) => {
    backend.rpc.mockResolvedValueOnce({
      data: finishedReviewPayload(courseId, `q_${courseId}_known`, `skill_${courseId}`),
      error: null,
    });
    const session = await repo.advancePlacement(courseId);
    expect(session.result?.review?.[0]).toMatchObject({
      questionId: `q_${courseId}_known`,
      skillId: `skill_${courseId}`,
    });
  });

  it('keeps the server skill_id on the current question after hydration', async () => {
    const payload = placementPayload('course_eng_01', 'easy', 1, 'q_eng_place_vocab_a1');
    payload.question.skill_id = 'skill_eng_vocab';
    backend.rpc.mockResolvedValueOnce({ data: payload, error: null });
    vi.spyOn(supabaseLearnerRepository, 'supportsServerPlacementPersistence', 'get').mockReturnValue(true);
    vi.spyOn(supabaseLearnerRepository, 'advancePlacement').mockImplementation((courseId) => repo.advancePlacement(courseId));

    await usePlacementStore.getState().initPlacement('course_eng_01');
    expect(usePlacementStore.getState().currentQuestion?.skillId).toBe('skill_eng_vocab');
  });

  it('keeps the review skill_id for a question that is also in the local English bank', async () => {
    backend.rpc.mockResolvedValueOnce({
      data: finishedReviewPayload('course_eng_01', 'q_eng_place_vocab_a1', 'skill_eng_vocab'),
      error: null,
    });
    const session = await repo.advancePlacement('course_eng_01');
    expect(session.result?.review?.[0]).toMatchObject({
      questionId: 'q_eng_place_vocab_a1',
      skillId: 'skill_eng_vocab',
    });
  });

  it('keeps a review skill_id when the question is absent from the local bank', async () => {
    backend.rpc.mockResolvedValueOnce({
      data: finishedReviewPayload('course_eng_01', 'q_server_only_item', 'skill_eng_reading'),
      error: null,
    });
    const session = await repo.advancePlacement('course_eng_01');
    expect(session.result?.review?.[0]).toMatchObject({
      questionId: 'q_server_only_item',
      skillId: 'skill_eng_reading',
    });
  });

  it('does not invent a review skill_id when the RPC value is missing', async () => {
    const payload = finishedReviewPayload('course_physics_01', 'q_live_phys_01_easy', 'skill_phys_01');
    payload.result.answers[0].skill_id = null;
    backend.rpc.mockResolvedValueOnce({ data: payload, error: null });
    const session = await repo.advancePlacement('course_physics_01');
    expect(session.result?.review?.[0]).not.toHaveProperty('skillId');
  });

  it('scores an unknown English review question with the server skill_id', async () => {
    const profile = {
      id: 'learner_skill_review',
      name: 'Review',
      selectedCourseId: 'course_eng_01',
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
    vi.spyOn(supabaseLearnerRepository, 'advancePlacement').mockImplementation((courseId) => repo.advancePlacement(courseId));
    backend.rpc.mockResolvedValueOnce({
      data: finishedReviewPayload('course_eng_01', 'q_server_only_item', 'skill_eng_reading'),
      error: null,
    });

    await usePlacementStore.getState().initPlacement('course_eng_01');
    expect(usePlacementStore.getState().assessmentResult?.computedScores.skill_eng_reading?.score).toBe(100);
    expect(usePlacementStore.getState().assessmentResult?.computedScores.skill_eng_vocab).toBeUndefined();
  });

  it('scores a local-bank English question from the bank skill when the server omits skill_id', async () => {
    await startFinishedEnglishPlacement([
      reviewAnswer('q_eng_place_vocab_a1', null, true, 'A1'),
    ]);
    expect(usePlacementStore.getState().assessmentResult?.computedScores.skill_eng_vocab?.score).toBe(100);
  });

  it('does not assign an unknown English question without skill_id to vocabulary', async () => {
    await startFinishedEnglishPlacement([
      reviewAnswer('q_server_only_item', null, true, null),
    ]);
    const result = usePlacementStore.getState().assessmentResult;
    expect(result?.computedScores.skill_eng_vocab).toBeUndefined();
    expect(result?.submissions).toHaveLength(1);
    expect(result?.submissions[0]?.isCorrect).toBe(true);
    expect(result?.overallScore).toBe(100);
  });

  it('does not infer reading from an unknown question id that contains read', async () => {
    await startFinishedEnglishPlacement([
      reviewAnswer('q_server_read_only', null, false, null),
    ]);
    const result = usePlacementStore.getState().assessmentResult;
    expect(result?.computedScores.skill_eng_reading).toBeUndefined();
    expect(result?.computedScores.skill_eng_vocab).toBeUndefined();
    expect(result?.submissions[0]?.isCorrect).toBe(false);
    expect(result?.overallScore).toBe(0);
  });

  it('does not raise English CEFR from an unknown question id that contains _c2', async () => {
    await startFinishedEnglishPlacement([
      reviewAnswer('q_eng_place_vocab_a1', 'skill_eng_vocab', true, 'A1'),
      reviewAnswer('q_server_only_c2', null, true, null),
    ]);
    const result = usePlacementStore.getState().assessmentResult;
    expect(result?.placementCefr).toBe('A1');
    expect(result?.computedScores.skill_eng_vocab?.score).toBe(100);
    expect(result?.submissions).toHaveLength(2);
  });

  it('prefers the server skill_id when it disagrees with the local bank', async () => {
    await startFinishedEnglishPlacement([
      reviewAnswer('q_eng_place_vocab_a1', 'skill_eng_reading', true, 'A1'),
    ]);
    const scores = usePlacementStore.getState().assessmentResult?.computedScores;
    expect(scores?.skill_eng_reading?.score).toBe(100);
    expect(scores?.skill_eng_vocab).toBeUndefined();
  });

  it('keeps a known skill score when another answered question has no skill', async () => {
    await startFinishedEnglishPlacement([
      reviewAnswer('q_eng_place_grammar_a1', 'skill_eng_grammar', true, 'A1'),
      reviewAnswer('q_server_only_item', null, false, null),
    ]);
    const result = usePlacementStore.getState().assessmentResult;
    expect(result?.computedScores.skill_eng_grammar?.score).toBe(100);
    expect(result?.computedScores.skill_eng_vocab).toBeUndefined();
    expect(result?.submissions.map((item) => item.isCorrect)).toEqual([true, false]);
    expect(result?.overallScore).toBe(50);
  });

  it('scores case A from all four known answers', async () => {
    await startFinishedEnglishPlacement([
      reviewAnswer('q_eng_place_vocab_a1', 'skill_eng_vocab', true, 'A1'),
      reviewAnswer('q_eng_place_grammar_a1', 'skill_eng_grammar', true, 'A1'),
      reviewAnswer('q_eng_place_listening_a1', 'skill_eng_listening', false, 'A1'),
      reviewAnswer('q_eng_place_reading_a1', 'skill_eng_reading', true, 'A1'),
    ]);
    const result = usePlacementStore.getState().assessmentResult;
    expect(result?.submissions).toHaveLength(4);
    expect(result?.submissions.filter((item) => item.isCorrect)).toHaveLength(3);
    expect(result?.overallScore).toBe(75);
    expect(result?.computedScores.skill_eng_listening?.score).toBe(0);
    expect(result?.placementCefr).toBe('A1');
  });

  it('scores case B from every answer when no skill is known', async () => {
    await startFinishedEnglishPlacement([
      reviewAnswer('q_server_only_1', null, true, null),
      reviewAnswer('q_server_only_2', null, true, null),
      reviewAnswer('q_server_only_3', null, false, null),
    ]);
    const result = usePlacementStore.getState().assessmentResult;
    expect(result?.submissions).toHaveLength(3);
    expect(result?.overallScore).toBe(67);
    expect(result?.computedScores).toEqual({});
    expect(result?.placementCefr).toBeUndefined();
  });

  it('scores case C from all four answers when only half have a skill', async () => {
    await startFinishedEnglishPlacement([
      reviewAnswer('q_eng_place_vocab_a1', 'skill_eng_vocab', true, 'A1'),
      reviewAnswer('q_eng_place_grammar_a1', 'skill_eng_grammar', true, 'A1'),
      reviewAnswer('q_server_only_1', null, true, null),
      reviewAnswer('q_server_only_2', null, false, null),
    ]);
    const result = usePlacementStore.getState().assessmentResult;
    expect(result?.overallScore).toBe(75);
    expect(result?.computedScores.skill_eng_vocab?.score).toBe(100);
    expect(result?.computedScores.skill_eng_grammar?.score).toBe(100);
    expect(Object.keys(result?.computedScores ?? {})).toHaveLength(2);
  });

  it('scores case D with known correct answers and unknown wrong answers', async () => {
    await startFinishedEnglishPlacement([
      reviewAnswer('q_eng_place_vocab_a1', 'skill_eng_vocab', true, 'A1'),
      reviewAnswer('q_eng_place_grammar_a1', 'skill_eng_grammar', true, 'A1'),
      reviewAnswer('q_server_only_1', null, false, null),
      reviewAnswer('q_server_only_2', null, false, null),
    ]);
    const result = usePlacementStore.getState().assessmentResult;
    expect(result?.overallScore).toBe(50);
    expect(result?.computedScores.skill_eng_vocab?.score).toBe(100);
    expect(result?.submissions.filter((item) => item.isCorrect)).toHaveLength(2);
  });

  it('scores case E with known wrong answers and unknown correct answers', async () => {
    await startFinishedEnglishPlacement([
      reviewAnswer('q_eng_place_vocab_a1', 'skill_eng_vocab', false, 'A1'),
      reviewAnswer('q_eng_place_grammar_a1', 'skill_eng_grammar', false, 'A1'),
      reviewAnswer('q_server_only_1', null, true, null),
      reviewAnswer('q_server_only_2', null, true, null),
    ]);
    const result = usePlacementStore.getState().assessmentResult;
    expect(result?.overallScore).toBe(50);
    expect(result?.computedScores.skill_eng_vocab?.score).toBe(0);
    expect(result?.placementCefr).toBe('Pre-A1');
  });

  it('does not present earlier course skill scores as the current placement result', async () => {
    await startFinishedEnglishPlacement([
      reviewAnswer('q_server_only_1', null, true, null),
      reviewAnswer('q_server_only_2', null, false, null),
    ], {
      skill_eng_vocab: {
        skillId: 'skill_eng_vocab',
        courseId: 'course_eng_01',
        score: 88,
        lastUpdated: Date.now(),
        masteryLevel: 'mastered',
      },
    });
    const result = usePlacementStore.getState().assessmentResult;
    expect(result?.computedScores).toEqual({});
    expect(result?.overallScore).toBe(50);
    expect(useLearnerStore.getState().profile?.scoresByCourse.course_eng_01?.skill_eng_vocab?.score).toBe(88);
  });

  it.each(['course_physics_01', 'course_logic', 'course_turkish_01'] as const)(
    'restores the current %s placement attempt instead of earlier profile scores',
    async (courseId) => {
      const skillId = courseId === 'course_physics_01'
        ? 'skill_phys_01'
        : courseId === 'course_logic'
          ? 'skill_logic_patterns'
          : 'skill_tr_vocab';
      await startFinishedCoursePlacement(courseId, [
        reviewAnswer(`q_${courseId}_attempt`, skillId, true, null),
      ], {
        [skillId]: {
          skillId,
          courseId,
          score: 90,
          lastUpdated: Date.now(),
          masteryLevel: 'mastered',
        },
      });
      const first = usePlacementStore.getState().assessmentResult;
      expect(first?.computedScores[skillId]?.score).toBe(100);
      expect(first?.submissions).toHaveLength(1);

      usePlacementStore.getState().resetPlacement();
      await startFinishedCoursePlacement(courseId, [
        reviewAnswer(`q_${courseId}_attempt`, skillId, true, null),
      ], {
        [skillId]: {
          skillId,
          courseId,
          score: 90,
          lastUpdated: Date.now(),
          masteryLevel: 'mastered',
        },
      });
      const restored = usePlacementStore.getState().assessmentResult;
      expect(restored?.computedScores[skillId]?.score).toBe(100);
      expect(restored?.computedScores[skillId]?.score).not.toBe(90);
      expect(useLearnerStore.getState().profile?.scoresByCourse[courseId]?.[skillId]?.score).toBe(90);
    },
  );

  it('does not show profile scores when the restored attempt has no skill id', async () => {
    await startFinishedCoursePlacement('course_physics_01', [
      reviewAnswer('q_phys_unknown', null, true, null),
    ], {
      skill_phys_01: {
        skillId: 'skill_phys_01',
        courseId: 'course_physics_01',
        score: 90,
        lastUpdated: Date.now(),
        masteryLevel: 'mastered',
      },
    });
    expect(usePlacementStore.getState().assessmentResult?.computedScores).toEqual({});
    expect(useLearnerStore.getState().profile?.scoresByCourse.course_physics_01?.skill_phys_01?.score).toBe(90);
  });

  it('uses a question CEFR level instead of its hard difficulty', async () => {
    await startFinishedEnglishPlacement([
      reviewAnswer('q_eng_place_vocab_c2', 'skill_eng_vocab', true, 'C2'),
    ]);
    expect(usePlacementStore.getState().assessmentResult?.placementCefr).toBe('C2');
  });

  it('restores Turkish CEFR from the local bank when the server question has no cefr_level', async () => {
    await startFinishedCoursePlacement('course_turkish_01', [
      reviewAnswer('q_tr_place_01', 'skill_tr_speaking', true, null),
    ]);
    expect(usePlacementStore.getState().assessmentResult?.placementCefr).toBeDefined();
  });

  it('does not guess Turkish CEFR from difficulty when neither the server nor the local bank has a CEFR level', async () => {
    await startFinishedCoursePlacement('course_turkish_01', [
      { ...reviewAnswer('q_tr_server_only', 'skill_tr_speaking', true, null), difficulty: 'hard' },
    ]);
    expect(usePlacementStore.getState().assessmentResult?.placementCefr).toBeUndefined();
  });

  it('does not guess English CEFR from hard difficulty when cefr_level is missing', async () => {
    await startFinishedEnglishPlacement([
      { ...reviewAnswer('q_server_hard_no_cefr', 'skill_eng_vocab', true, null), difficulty: 'hard' },
    ]);
    expect(usePlacementStore.getState().assessmentResult?.placementCefr).toBeUndefined();
  });

  it('scores case H from every answer when skill question counts differ', async () => {
    await startFinishedEnglishPlacement([
      reviewAnswer('q_eng_place_vocab_a1', 'skill_eng_vocab', true, 'A1'),
      reviewAnswer('q_eng_place_vocab_a2', 'skill_eng_vocab', true, 'A2'),
      reviewAnswer('q_eng_place_listening_a1', 'skill_eng_listening', false, 'A1'),
    ]);
    const result = usePlacementStore.getState().assessmentResult;
    expect(result?.overallScore).toBe(67);
    expect(result?.computedScores.skill_eng_vocab?.score).toBe(100);
    expect(result?.computedScores.skill_eng_listening?.score).toBe(0);
  });

  it('uses the question CEFR rank when cefrLevel is present', () => {
    expect(englishQuestionCefrRank({
      id: 'q', courseId: 'course_eng_01', skillId: 'skill_eng_vocab', cefrLevel: 'C2',
      difficulty: 'hard', text: '', options: [], explanation: '',
    })).toBe(6);
  });

  it('falls back from a missing CEFR level to difficulty ranks 1, 2, and 3', () => {
    const base = { id: 'q', courseId: 'course_eng_01', skillId: 'skill_eng_vocab', text: '', options: [], explanation: '' };
    expect(englishQuestionCefrRank({ ...base, difficulty: 'easy' })).toBe(1);
    expect(englishQuestionCefrRank({ ...base, difficulty: 'medium' })).toBe(2);
    expect(englishQuestionCefrRank({ ...base, difficulty: 'hard' })).toBe(3);
  });

  it('keeps every Turkish placement id and CEFR level aligned between the local bank and published catalog', () => {
    const published = new Map<string, string>();
    const walk = (node: unknown) => {
      if (Array.isArray(node)) node.forEach(walk);
      else if (node && typeof node === 'object') {
        const row = node as { id?: string; cefrLevel?: string };
        if (row.id?.startsWith('q_tr_place_') && row.cefrLevel) published.set(row.id, row.cefrLevel);
        Object.values(node).forEach(walk);
      }
    };
    walk(turkishPublished);
    expect(turkishPlacement).toHaveLength(36);
    for (const question of turkishPlacement as Array<{ id: string; cefrLevel?: string }>) {
      expect(question.cefrLevel).toBeTruthy();
      expect(published.get(question.id)).toBe(question.cefrLevel);
    }
  });

  it('reopens a completed placement result without changing the attempt scores', async () => {
    const answers = [reviewAnswer('q_live_phys_01_easy', 'skill_phys_01', true, null)];
    await startFinishedCoursePlacement('course_physics_01', answers, {
      skill_phys_01: {
        skillId: 'skill_phys_01', courseId: 'course_physics_01', score: 40,
        lastUpdated: Date.now(), masteryLevel: 'mastered',
      },
    });
    const first = usePlacementStore.getState();
    usePlacementStore.getState().resetPlacement();
    await startFinishedCoursePlacement('course_physics_01', answers, {
      skill_phys_01: {
        skillId: 'skill_phys_01', courseId: 'course_physics_01', score: 40,
        lastUpdated: Date.now(), masteryLevel: 'mastered',
      },
    });
    const second = usePlacementStore.getState();
    expect(second.sessionId).toBe(first.sessionId);
    expect(second.assessmentResult?.computedScores.skill_phys_01?.score).toBe(100);
    expect(second.assessmentResult?.submissions).toHaveLength(1);
    expect(second.currentQuestion).toBeNull();
  });

  it('does not let a missing English CEFR change the adaptive ladder when the bank question has a CEFR level', () => {
    const bank = [
      { id: 'q_eng_place_vocab_a2', courseId: 'course_eng_01', skillId: 'skill_eng_vocab', cefrLevel: 'A2' as const, difficulty: 'medium' as const, text: '', options: [], explanation: '' },
      { id: 'q_eng_place_vocab_b2', courseId: 'course_eng_01', skillId: 'skill_eng_vocab', cefrLevel: 'B2' as const, difficulty: 'hard' as const, text: '', options: [], explanation: '' },
      { id: 'q_eng_place_vocab_c2', courseId: 'course_eng_01', skillId: 'skill_eng_vocab', cefrLevel: 'C2' as const, difficulty: 'hard' as const, text: '', options: [], explanation: '' },
    ];
    const next = AdaptiveQuestionSelector.getNextQuestion(
      bank,
      ['skill_eng_vocab'],
      [{ questionId: 'q_eng_place_vocab_a2', skillId: 'skill_eng_vocab', difficulty: 'medium', isCorrect: true }],
      3,
    );
    expect(next?.cefrLevel).toBe('B2');
  });
});

async function startFinishedCoursePlacement(
  courseId: string,
  answers: ReturnType<typeof reviewAnswer>[],
  skillScores: Record<string, { skillId: string; courseId: string; score: number; lastUpdated: number; masteryLevel: 'mastered' }> = {},
) {
  const profile = {
    id: 'learner_skill_review',
    name: 'Review',
    selectedCourseId: courseId,
    goal: 'mastery' as const,
    dailyMinutes: 15 as const,
    initialLevel: 'beginner' as const,
    xp: 0,
    streakDays: 0,
    lastActiveDate: '',
    scoresByCourse: Object.keys(skillScores).length > 0 ? { [courseId]: skillScores } : {},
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
        attempt_id: 'plc_skill_review',
        weakest_skill_id: '',
        completed_at: '2026-12-23T00:00:00.000Z',
        answers,
      },
    },
    error: null,
  });
  await usePlacementStore.getState().initPlacement(courseId);
}

async function startFinishedEnglishPlacement(
  answers: ReturnType<typeof reviewAnswer>[],
  scoresByCourse: Record<string, Record<string, { skillId: string; courseId: string; score: number; lastUpdated: number; masteryLevel: 'mastered' }>> = {},
) {
  const profile = {
    id: 'learner_skill_review',
    name: 'Review',
    selectedCourseId: 'course_eng_01',
    goal: 'mastery' as const,
    dailyMinutes: 15 as const,
    initialLevel: 'beginner' as const,
    xp: 0,
    streakDays: 0,
    lastActiveDate: '',
    scoresByCourse: scoresByCourse.skill_eng_vocab ? { course_eng_01: scoresByCourse } : {},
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
  vi.spyOn(supabaseLearnerRepository, 'advancePlacement').mockImplementation((courseId) => finishedRepo.advancePlacement(courseId));
  backend.rpc.mockResolvedValueOnce({
    data: {
      session_id: '11111111-1111-1111-1111-111111111111',
      question_number: answers.length,
      total_questions: answers.length,
      reset: false,
      can_retake: true,
      question: null,
      result: {
        attempt_id: 'plc_skill_review',
        weakest_skill_id: '',
        completed_at: '2026-12-23T00:00:00.000Z',
        answers,
      },
    },
    error: null,
  });
  await usePlacementStore.getState().initPlacement('course_eng_01');
}

function reviewAnswer(questionId: string, skillId: string | null, isCorrect: boolean, cefrLevel: string | null) {
  return {
    question_id: questionId,
    selected_index: 0,
    is_correct: isCorrect,
    time_spent_seconds: 4,
    question_text: 'Savol',
    selected_option: 'A',
    correct_option: 'A',
    explanation: 'Izoh',
    skill_id: skillId,
    cefr_level: cefrLevel,
    difficulty: 'medium',
  };
}

function finishedReviewPayload(courseId: string, questionId: string, skillId: string | null) {
  return {
    session_id: '11111111-1111-1111-1111-111111111111',
    question_number: 1,
    total_questions: 1,
    reset: false,
    can_retake: true,
    question: null,
    result: {
      attempt_id: 'plc_skill_review',
      weakest_skill_id: skillId ?? '',
      completed_at: '2026-12-23T00:00:00.000Z',
      answers: [{
        question_id: questionId,
        selected_index: 0,
        is_correct: true,
        time_spent_seconds: 4,
        question_text: 'Savol',
        selected_option: 'A',
        correct_option: 'A',
        explanation: 'Izoh',
        skill_id: skillId,
        cefr_level: courseId === 'course_eng_01' ? 'B1' : null,
        difficulty: 'medium',
      }],
    },
  };
}
