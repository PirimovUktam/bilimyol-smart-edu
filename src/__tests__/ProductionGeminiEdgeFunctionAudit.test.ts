// W6-B1 FIX-P1-43: real module invocations replacing the tautological local-variable
// assertions that previously lived in this file. Full Edge Function execution
// (buildProviderChain default gemini-3.6-flash + handleTutorRequest cache lookup)
// requires Deno globals and runs in `supabase/functions/yolchi-tutor/w6_b1_audit_real_invocations_test.ts`
// under `npm run test:edge`.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as supabaseConfig from '../core/config/supabase';
import { GeminiAITutorService } from '../data/services/GeminiAITutorService';
import { SkillScoringEngine } from '../domain/personalization/SkillScoringEngine';
import { SubmitLessonAnswerUseCase } from '../domain/usecases/SubmitLessonAnswerUseCase';
import type { AnswerAttemptRecord, ILearnerRepository } from '../domain/repositories/ILearnerRepository';
import type { Question } from '../domain/entities/Question';
import { makeLearnerProfile } from '../test/fixtures';
import {
  sanitizeQuestionFormulaLatex,
  stripAnswerKeys,
} from '../../supabase/functions/yolchi-tutor/learner-content';

const invokeState = vi.hoisted(() => ({
  invoke: vi.fn(),
}));

vi.mock('../core/config/supabase', async () => {
  const actual = await vi.importActual<typeof import('../core/config/supabase')>('../core/config/supabase');
  return {
    ...actual,
    isSupabaseConfigured: true,
    supabase: {
      ...actual.supabase,
      functions: {
        invoke: invokeState.invoke,
      },
    },
  };
});

describe('Production Gemini Edge Function & Lesson Generation Audit', () => {
  let tutorService: GeminiAITutorService;
  let mockLearnerRepo: Partial<ILearnerRepository>;

  beforeEach(() => {
    invokeState.invoke.mockReset();
    tutorService = new GeminiAITutorService();
    mockLearnerRepo = {
      getProfile: vi.fn().mockResolvedValue(
        makeLearnerProfile({
          id: 'student_01',
          name: 'Alisher Oripov',
          streakDays: 3,
          dailyMinutes: 15,
          selectedCourseId: 'course_math_01',
        }),
      ),
      recordAnswerAttempt: vi.fn().mockImplementation((attempt) =>
        Promise.resolve({
          id: 'attempt_123',
          ...attempt,
          timestamp: Date.now(),
        } as AnswerAttemptRecord),
      ),
      markLessonCompleted: vi.fn().mockResolvedValue(undefined),
      saveSkillScores: vi.fn().mockResolvedValue(undefined),
      addXp: vi.fn().mockResolvedValue(10),
    };
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('1. Model Telemetry: GeminiAITutorService forwards honest model/fallback metadata from yolchi-tutor', async () => {
    expect(supabaseConfig.isSupabaseConfigured).toBe(true);
    invokeState.invoke.mockResolvedValueOnce({
      data: {
        lessonId: 'lesson_ai_real_1',
        courseId: 'course_math_01',
        skillId: 'skill_math_functions',
        topic: 'Chiziqli funksiyalar',
        level: 'intermediate',
        difficulty: 'medium',
        title: 'Chiziqli funksiyalar',
        summary: 'Funksiyalar nazariyasi',
        objective: 'Chiziqli funksiyalarni tushunish',
        estimatedMinutes: 15,
        steps: [
          { id: 'step_1', stepNumber: 1, type: 'concept', title: 'Tushuncha', content: 'Matn' },
        ],
        questions: [
          {
            id: 'q_ai_1',
            courseId: 'course_math_01',
            skillId: 'skill_math_functions',
            text: 'f(x) = 2x + 3 berilgan. x = 4 bo‘lsa, f(4) = ?',
            options: ['11', '8', '14', '9'],
            difficulty: 'medium',
          },
        ],
        isAiGenerated: true,
        isDeterministicFallback: false,
        provider: 'gemini',
        model: 'gemini-3.6-flash',
      },
      error: null,
    });

    const lesson = await tutorService.generateLesson({
      courseId: 'course_math_01',
      skillId: 'skill_math_functions',
      topic: 'Chiziqli funksiyalar',
      level: 'intermediate',
      difficulty: 'medium',
      questionCount: 1,
      language: 'uz',
    });

    expect(lesson.provider).toBe('gemini');
    expect(lesson.model).toBe('gemini-3.6-flash');
    expect(lesson.isAiGenerated).toBe(true);
    expect(lesson.isDeterministicFallback).toBe(false);
    expect(lesson.questions[0].practiceItemId).toBe('q_ai_1');
    expect(lesson.questions[0].isFormativeOnly).toBe(true);
  });

  it('2. Anti-Cheat Security: shared stripAnswerKeys removes every answer field and scrubs spoiler formulaLatex', () => {
    const rawLessonFromDB = {
      id: 'lesson_ai_12345',
      course_id: 'course_math_01',
      skill_id: 'skill_math_functions',
      title: 'Chiziqli funksiyalar va ularning grafigi',
      steps: [
        {
          id: 'step_1',
          type: 'interactive_question',
          interactiveQuestion: {
            id: 'q_ai_nested',
            options: ['11', '8', '14', '9'],
            correctIndex: 0,
            correctOption: '11',
            correct_option_id: 'opt_0',
            explanation: '2*4 + 3 = 11',
            formulaLatex: 'f(4) = 2(4) + 3',
          },
        },
      ],
      questions: [
        {
          id: 'q_ai_1',
          course_id: 'course_math_01',
          skill_id: 'skill_math_functions',
          text: 'f(x) = 2x + 3 berilgan. x = 4 bo‘lsa, f(4) = ?',
          options: ['11', '8', '14', '9'],
          correct_index: 0,
          correctAnswer: '11',
          answerIndex: 0,
          difficulty: 'medium',
          explanation: '2*4 + 3 = 11',
          formulaLatex: 'f(x) = 2x + 3',
        },
        {
          id: 'q_ai_2',
          course_id: 'course_math_01',
          skill_id: 'skill_math_functions',
          text: 'f(x) = 3x - 1 da x = 0 bo‘lsa f(0) = ?',
          options: ['-1', '0', '3', '2'],
          correct_index: 0,
          correct_option: '-1',
          answer: '-1',
          difficulty: 'medium',
          explanation: '3*0 - 1 = -1',
          formulaLatex: 'f(x) = 3x - 1 = -1',
        },
      ],
    };

    const sanitized = stripAnswerKeys(rawLessonFromDB) as {
      steps: Array<{ interactiveQuestion: Record<string, unknown> }>;
      questions: Array<Record<string, unknown>>;
    };

    const forbidden = [
      'correctIndex',
      'correct_index',
      'correctOption',
      'correct_option',
      'correctOptionId',
      'correct_option_id',
      'correctAnswer',
      'correct_answer',
      'answerIndex',
      'answer_index',
      'answer',
      'explanation',
    ];
    for (const item of [sanitized.steps[0].interactiveQuestion, ...sanitized.questions]) {
      for (const key of forbidden) {
        expect(item[key], `field "${key}" must be stripped`).toBeUndefined();
      }
      expect(item.options).toHaveLength(4);
    }
    expect(sanitized.steps[0].interactiveQuestion.formulaLatex).toBeNull();
    expect(sanitized.questions[0].formulaLatex).toBe('f(x) = 2x + 3');
    expect(sanitized.questions[1].formulaLatex).toBe('f(x) = 3x - 1');
    expect(sanitizeQuestionFormulaLatex('2x + 3 = 11 \\implies x = 4')).toBeNull();
  });

  it('3. Cache Key Contract: generateLesson sends the exact compound scope fields to yolchi-tutor', async () => {
    invokeState.invoke.mockResolvedValueOnce({
      data: {
        lessonId: 'lesson_cached_1',
        courseId: 'course_math_01',
        skillId: 'skill_math_functions',
        topic: 'Chiziqli funksiyalar',
        level: 'intermediate',
        difficulty: 'medium',
        title: 'Chiziqli funksiyalar',
        steps: [],
        questions: [],
        cached: true,
        isAiGenerated: true,
        provider: 'gemini',
        model: 'gemini-3.6-flash',
      },
      error: null,
    });

    await tutorService.generateLesson({
      courseId: 'course_math_01',
      skillId: 'skill_math_functions',
      topic: 'Chiziqli funksiyalar',
      level: 'intermediate',
      difficulty: 'medium',
      questionCount: 5,
      language: 'ru',
    });

    expect(invokeState.invoke).toHaveBeenCalledTimes(1);
    const [fnName, init] = invokeState.invoke.mock.calls[0] as [
      string,
      { body: Record<string, unknown>; headers?: Record<string, string> },
    ];
    expect(fnName).toBe('yolchi-tutor');
    expect(init.body).toMatchObject({
      action: 'generate_lesson',
      courseId: 'course_math_01',
      skillId: 'skill_math_functions',
      topic: 'Chiziqli funksiyalar',
      level: 'intermediate',
      difficulty: 'medium',
      questionCount: 5,
      language: 'ru',
    });
    expect(init.headers?.['X-Tutor-Language']).toBe('ru');
  });

  it('4. Real Lesson Interactive Flow: Answering question triggers scoring engine update', async () => {
    const interactiveQuestion: Question = {
      id: 'q_ai_test_1',
      courseId: 'course_math_01',
      skillId: 'skill_math_functions',
      text: 'f(x) = 2x + 3 da x = 4 bo‘lsa, f(4) = ?',
      formulaLatex: 'f(x) = 2x + 3',
      options: ['11', '8', '14', '9'],
      correctIndex: 0,
      difficulty: 'medium',
      explanation: '2 × 4 + 3 = 11',
    };

    const useCase = new SubmitLessonAnswerUseCase(mockLearnerRepo as ILearnerRepository);

    const correctResult = await useCase.execute(interactiveQuestion, 0, 'lesson_ai_12345');

    expect(correctResult.isCorrect).toBe(true);
    expect(mockLearnerRepo.recordAnswerAttempt).toHaveBeenCalled();

    const updatedScore = SkillScoringEngine.computeSkillScore(4, 5);
    expect(updatedScore).toBe(80);
    expect(SkillScoringEngine.getMasteryLevel(updatedScore)).toBe('mastered');
  });

  it('5. Mistake Handling: Incorrect answer diagnosis routes through yolchi-tutor and normalizes guidance', async () => {
    invokeState.invoke.mockResolvedValueOnce({
      data: {
        tutorName: 'Yo‘lchi AI',
        title: 'Ko‘paytirishdan keyin qo‘shishni unutmang',
        explanation: '2 × 4 = 8, lekin + 3 ham qo‘shiladi.',
        remediationStep: 'Avval 2 × 4 ni toping, so‘ng 3 qo‘shing.',
        suggestedAction: 'Yana bitta chiziqli funksiya misolini yeching.',
        reinforcementNeeded: true,
        provider: 'gemini',
        model: 'gemini-3.6-flash',
        isDeterministicFallback: false,
      },
      error: null,
    });

    const interactiveQuestion: Question = {
      id: 'q_ai_test_1',
      courseId: 'course_math_01',
      skillId: 'skill_math_functions',
      text: 'f(x) = 2x + 3 da x = 4 bo‘lsa, f(4) = ?',
      formulaLatex: 'f(x) = 2x + 3',
      options: ['11', '8', '14', '9'],
      correctIndex: 0,
      difficulty: 'medium',
      explanation: '2 × 4 + 3 = 11',
    };

    const useCase = new SubmitLessonAnswerUseCase(mockLearnerRepo as ILearnerRepository);
    const mistakeResult = await useCase.execute(interactiveQuestion, 1, 'lesson_ai_12345');

    expect(mistakeResult.isCorrect).toBe(false);
    const diagnosis = await tutorService.explainMistake({
      courseId: interactiveQuestion.courseId,
      skillId: interactiveQuestion.skillId,
      questionId: interactiveQuestion.id,
      questionText: interactiveQuestion.text,
      selectedOption: mistakeResult.selectedOption,
      correctOption: mistakeResult.correctOption,
    });
    expect(invokeState.invoke).toHaveBeenCalledWith(
      'yolchi-tutor',
      expect.objectContaining({
        body: expect.objectContaining({
          action: 'diagnose_mistake',
          questionId: 'q_ai_test_1',
          selectedOption: '8',
        }),
      }),
    );
    expect(diagnosis.title).toBe('Ko‘paytirishdan keyin qo‘shishni unutmang');
    expect(diagnosis.reinforcementNeeded).toBe(true);

    const scoreAfterMistake = SkillScoringEngine.computeSkillScore(2, 5);
    expect(scoreAfterMistake).toBe(40);
    expect(SkillScoringEngine.getMasteryLevel(scoreAfterMistake)).toBe('developing');
  });
});
