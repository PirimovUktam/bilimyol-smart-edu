import { beforeEach, describe, expect, it, vi } from 'vitest';

const { rpcMock, invokeMock, getUserMock } = vi.hoisted(() => ({
  rpcMock: vi.fn(),
  invokeMock: vi.fn(),
  getUserMock: vi.fn(),
}));

vi.mock('@/core/runtime/demoRuntime', () => ({
  isDemoRuntimeActive: () => false,
  setDemoRuntimeActive: vi.fn(),
}));

vi.mock('@/core/config/supabase', () => ({
  isSupabaseConfigured: true,
  supabase: {
    rpc: rpcMock,
    functions: { invoke: invokeMock },
    auth: { getUser: getUserMock },
  },
}));

vi.mock('@/core/utils/authenticatedUser', () => ({
  requireAuthenticatedUser: async () => ({ id: '00000000-0000-0000-0000-0000000000aa' }),
}));

import { SupabaseLearnerRepository } from '@/data/repositories/SupabaseLearnerRepository';

describe('SupabaseLearnerRepository — requestQuestionVariant & getLessonVariantState', () => {
  let repo: SupabaseLearnerRepository;

  beforeEach(() => {
    repo = new SupabaseLearnerRepository();
    rpcMock.mockReset();
    invokeMock.mockReset();
    getUserMock.mockReset();
  });

  it('returns sanitized issued variant with zero answer keys leaked', async () => {
    rpcMock.mockResolvedValueOnce({
      data: {
        status: 'issued',
        replayed: false,
        reused: false,
        question: {
          id: 'qv_abc123',
          courseId: 'course_math_01',
          skillId: 'skill_math_add_sub',
          text: '45 + 37 = ?',
          textRu: '45 + 37 = ?',
          options: ['72', '82', '92', '83'],
          correctIndex: 1,
          correct_index: 1,
          acceptedAnswers: ['82'],
          explanation: 'SECRET_EXPLANATION',
          explanationRu: 'SECRET_RU',
          mistakeFeedbackByOption: { '72': { uz: 'secret', ru: 'secret' } },
          difficulty: 'easy',
          questionType: 'multiple_choice',
        },
        variant: {
          issueId: 'iss_1',
          baseQuestionId: 'q_pilot_lesson_math_add_sub_01_1',
          variantQuestionId: 'qv_abc123',
          kind: 'parametric',
          templateId: 'math_add_2digit',
          attemptNo: 1,
        },
      },
      error: null,
    });

    const res = await repo.requestQuestionVariant(
      'lesson_math_add_sub_01',
      'q_pilot_lesson_math_add_sub_01_1',
      'req_key_1',
    );

    expect(res.status).toBe('issued');
    if (res.status !== 'issued') return;
    expect(res.question.id).toBe('qv_abc123');
    expect(res.question.correctIndex).toBeUndefined();
    expect((res.question as unknown as Record<string, unknown>).correct_index).toBeUndefined();
    expect(res.question.acceptedAnswers).toBeUndefined();
    expect(res.question.mistakeFeedbackByOption).toBeUndefined();
    expect(res.question.explanation).toBe('');
    expect(res.question.explanationRu).toBeUndefined();
    expect(res.variant.kind).toBe('parametric');
    expect(invokeMock).not.toHaveBeenCalled();
  });

  it('returns not_needed directly when RPC says no variant is needed', async () => {
    rpcMock.mockResolvedValueOnce({
      data: { status: 'not_needed' },
      error: null,
    });

    const res = await repo.requestQuestionVariant('lesson_phys_01_01', 'q_phys_01_01_02', 'req_key_2');
    expect(res).toEqual({ status: 'not_needed' });
    expect(invokeMock).not.toHaveBeenCalled();
  });

  it('falls through to yolchi-tutor Edge Function on needs_generation and sanitizes AI variant', async () => {
    rpcMock.mockResolvedValueOnce({
      data: {
        status: 'needs_generation',
        baseQuestionId: 'q_phys_05_01_01',
        courseId: 'course_physics_01',
        skillId: 'skill_phys_oscillations',
      },
      error: null,
    });
    invokeMock.mockResolvedValueOnce({
      data: {
        status: 'issued',
        question: {
          id: 'qv_ai_998877',
          courseId: 'course_physics_01',
          skillId: 'skill_phys_oscillations',
          text: 'Yangi fizik savol matni?',
          options: ['10 Hz', '20 Hz', '30 Hz', '40 Hz'],
          correctIndex: 2,
          explanation: 'LEAKED_IF_NOT_SANITIZED',
          difficulty: 'medium',
          questionType: 'multiple_choice',
        },
        variant: {
          issueId: 'iss_ai_1',
          baseQuestionId: 'q_phys_05_01_01',
          variantQuestionId: 'qv_ai_998877',
          kind: 'ai',
          templateId: null,
          attemptNo: 1,
        },
      },
      error: null,
    });

    const res = await repo.requestQuestionVariant(
      'lesson_phys_05_01',
      'q_phys_05_01_01',
      'req_key_3',
      { courseId: 'course_physics_01', skillId: 'skill_phys_oscillations' },
    );

    expect(invokeMock).toHaveBeenCalledWith('yolchi-tutor', {
      body: {
        action: 'generate_question_variant',
        lessonId: 'lesson_phys_05_01',
        questionId: 'q_phys_05_01_01',
        requestKey: 'req_key_3',
        courseId: 'course_physics_01',
        skillId: 'skill_phys_oscillations',
      },
    });
    expect(res.status).toBe('issued');
    if (res.status !== 'issued') return;
    expect(res.question.id).toBe('qv_ai_998877');
    expect(res.question.correctIndex).toBeUndefined();
    expect(res.question.explanation).toBe('');
    expect(res.variant.kind).toBe('ai');
  });

  it('degrades to exhausted when yolchi-tutor Edge Function fails or returns unavailable', async () => {
    rpcMock.mockResolvedValueOnce({
      data: { status: 'needs_generation', baseQuestionId: 'q_cl_1' },
      error: null,
    });
    invokeMock.mockResolvedValueOnce({
      data: { status: 'unavailable' },
      error: null,
    });

    const res1 = await repo.requestQuestionVariant('lesson_computer_01', 'q_cl_1', 'req_key_4');
    expect(res1).toEqual({ status: 'exhausted' });

    rpcMock.mockResolvedValueOnce({
      data: { status: 'needs_generation', baseQuestionId: 'q_cl_1' },
      error: null,
    });
    invokeMock.mockRejectedValueOnce(new Error('Edge timeout'));

    const res2 = await repo.requestQuestionVariant('lesson_computer_01', 'q_cl_1', 'req_key_5');
    expect(res2).toEqual({ status: 'exhausted' });
  });

  it('throws a retryable error on PGRST202 / RPC errors instead of silently faking exhausted', async () => {
    rpcMock.mockResolvedValueOnce({
      data: null,
      error: { code: 'PGRST202', message: 'Could not find the function public.issue_question_variant' },
    });

    await expect(
      repo.requestQuestionVariant('lesson_math_add_sub_01', 'q_pilot_lesson_math_add_sub_01_1', 'req_key_6'),
    ).rejects.toMatchObject({
      code: 'PGRST202',
      retryable: true,
    });
  });

  it('parses getLessonVariantState entries and strips keys from activeVariant', async () => {
    rpcMock.mockResolvedValueOnce({
      data: [
        {
          baseQuestionId: 'q_1',
          state: 'active_variant',
          activeVariant: {
            status: 'issued',
            question: {
              id: 'qv_1',
              courseId: 'course_math_01',
              skillId: 'skill_math_add_sub',
              text: '55 + 14 = ?',
              options: ['59', '69', '79', '70'],
              correctIndex: 1,
              explanation: 'NO_LEAK',
              difficulty: 'easy',
            },
            variant: {
              issueId: 'iss_9',
              baseQuestionId: 'q_1',
              variantQuestionId: 'qv_1',
              kind: 'parametric',
              attemptNo: 1,
            },
          },
        },
        { baseQuestionId: 'q_2', state: 'needs_variant' },
        { baseQuestionId: 'q_3', state: 'mastered' },
      ],
      error: null,
    });

    const states = await repo.getLessonVariantState('lesson_math_add_sub_01');
    expect(states).toHaveLength(3);
    expect(states[0].state).toBe('active_variant');
    expect(states[0].activeVariant?.question.id).toBe('qv_1');
    expect(states[0].activeVariant?.question.correctIndex).toBeUndefined();
    expect(states[0].activeVariant?.question.explanation).toBe('');
    expect(states[1]).toEqual({ baseQuestionId: 'q_2', state: 'needs_variant' });
    expect(states[2]).toEqual({ baseQuestionId: 'q_3', state: 'mastered' });
  });
});
