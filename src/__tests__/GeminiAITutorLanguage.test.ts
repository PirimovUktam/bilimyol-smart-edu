import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const backend = vi.hoisted(() => ({
  configured: true,
  invoke: vi.fn(),
}));

vi.mock('../core/config/supabase', () => ({
  get isSupabaseConfigured() {
    return backend.configured;
  },
  supabase: {
    functions: { invoke: backend.invoke },
  },
}));

import { setDemoRuntimeActive } from '@/core/runtime/demoRuntime';
import { GeminiAITutorService } from '@/data/services/GeminiAITutorService';

describe('GeminiAITutorService EN/RU/UZ language handling (F-AI-02)', () => {
  beforeEach(() => {
    backend.configured = true;
    backend.invoke.mockReset();
    setDemoRuntimeActive(false);
  });

  afterEach(() => {
    setDemoRuntimeActive(false);
  });

  it('sends language="en" and preserves English words without Uzbek normalization across all 5 methods', async () => {
    const service = new GeminiAITutorService();

    // 1. explainMistake
    backend.invoke.mockResolvedValueOnce({
      data: {
        tutorName: 'Yölçi AI',
        title: 'Short approach review',
        explanation: 'Use a short method to teach and check each step.',
        remediationStep: 'Check the sign before choosing the final value.',
        suggestedAction: 'Try a short practice challenge next.',
        motivation: 'Each short check strengthens your intuition.',
        isDeterministicFallback: false,
      },
      error: null,
    });
    const mistake = await service.explainMistake({
      courseId: 'course_math_01',
      skillId: 'skill_math_algebra',
      questionId: 'q_1',
      questionText: '2x = 6',
      selectedOption: '4',
      correctOption: '3',
      language: 'en',
    });
    expect(mistake.title).toBe('Short approach review');
    expect(mistake.explanation).toBe('Use a short method to teach and check each step.');
    expect(mistake.explanation).not.toContain('şort');
    expect(mistake.explanation).not.toContain('teaç');
    expect(mistake.suggestedAction).not.toContain('şort');
    expect(backend.invoke).toHaveBeenLastCalledWith('yolchi-tutor', {
      body: expect.objectContaining({ action: 'diagnose_mistake', language: 'en' }),
    });

    // 2. generateQuestion
    backend.invoke.mockResolvedValueOnce({
      data: {
        id: 'q_en_1',
        text: 'Which short approach solves 3x = 12?',
        options: ['Divide both sides by 3', 'Add 3', 'Multiply by 3', 'Subtract 12'],
        isAiGenerated: true,
      },
      error: null,
    });
    const question = await service.generateQuestion({
      courseId: 'course_math_01',
      skillId: 'skill_math_equations',
      difficulty: 'medium',
      language: 'en',
    });
    expect(question.text).toBe('Which short approach solves 3x = 12?');
    expect(question.text).not.toContain('şort');
    expect(question.text).not.toContain('approaç');
    expect(backend.invoke).toHaveBeenLastCalledWith('yolchi-tutor', {
      body: expect.objectContaining({ action: 'generate_question', language: 'en' }),
    });

    // 3. generateReinforcement
    backend.invoke.mockResolvedValueOnce({
      data: {
        id: 'q_reinf_en_1',
        text: 'Choose a short check to verify x = 4 in 2x + 1 = 9.',
        options: ['2(4) + 1 = 9', '2 + 4 = 6', '4 - 1 = 3', '9 - 4 = 5'],
        isAiGenerated: true,
      },
      error: null,
    });
    const reinforcement = await service.generateReinforcement({
      courseId: 'course_math_01',
      skillId: 'skill_math_equations',
      language: 'en',
    });
    expect(reinforcement.text).toContain('short check');
    expect(reinforcement.text).not.toContain('şort');
    expect(backend.invoke).toHaveBeenLastCalledWith('yolchi-tutor', {
      body: expect.objectContaining({ action: 'generate_reinforcement', language: 'en' }),
    });

    // 4. generateLesson
    backend.invoke.mockResolvedValueOnce({
      data: {
        lessonId: 'lesson_en_1',
        courseId: 'course_math_01',
        skillId: 'skill_math_functions',
        topic: 'Short functions guide',
        level: 'intermediate',
        difficulty: 'medium',
        title: 'Short guide to checking functions',
        summary: 'Teach a short approach to check function outputs.',
        objective: 'Check each input-output pair.',
        estimatedMinutes: 12,
        steps: [
          {
            id: 'step_1',
            stepNumber: 1,
            type: 'concept',
            title: 'Short overview',
            content: 'Teach and check every short step.',
          },
        ],
        questions: [],
        isAiGenerated: true,
        model: 'gemini-3.6-flash',
      },
      error: null,
    });
    const lesson = await service.generateLesson({
      courseId: 'course_math_01',
      skillId: 'skill_math_functions',
      topic: 'Functions',
      language: 'en',
    });
    expect(lesson.title).toBe('Short guide to checking functions');
    expect(lesson.summary).not.toContain('şort');
    expect(lesson.summary).not.toContain('Teaç');
    expect(lesson.steps[0].content).not.toContain('şort');
    expect(backend.invoke).toHaveBeenLastCalledWith('yolchi-tutor', {
      body: expect.objectContaining({ action: 'generate_lesson', language: 'en' }),
    });

    // 5. askTutor
    backend.invoke.mockResolvedValueOnce({
      data: {
        tutorName: 'Yölçi AI',
        answer: 'A short way to teach this is to check each step in order.',
        isAiGenerated: true,
        isDeterministicFallback: false,
      },
      error: null,
    });
    const chat = await service.askTutor({
      message: 'Give me a short hint',
      courseId: 'course_math_01',
      language: 'en',
    });
    expect(chat.answer).toBe('A short way to teach this is to check each step in order.');
    expect(chat.answer).not.toContain('şort');
    expect(chat.answer).not.toContain('teaç');
    expect(backend.invoke).toHaveBeenLastCalledWith('yolchi-tutor', {
      body: expect.objectContaining({ action: 'askTutor', language: 'en' }),
    });
  });

  it('uses clean EN/RU fallback copy and still normalizes Uzbek when language="uz"', async () => {
    const service = new GeminiAITutorService();

    // Empty message fallback in EN
    const emptyEn = await service.askTutor({ message: '   ', language: 'en' });
    expect(emptyEn.answer).toBe('Please enter your question.');

    // Partial explainMistake response uses EN fallback strings (not Uzbek)
    backend.invoke.mockResolvedValueOnce({
      data: { isDeterministicFallback: true },
      error: null,
    });
    const fallbackEn = await service.explainMistake({
      courseId: 'course_math_01',
      skillId: 'skill_math_algebra',
      questionId: 'q_1',
      questionText: '2 + 2 = ?',
      selectedOption: '5',
      correctOption: '4',
      language: 'en',
    });
    expect(fallbackEn.title).toBe('Mistake review');
    expect(fallbackEn.suggestedAction).toContain('short practice exercise');
    expect(fallbackEn.suggestedAction).not.toContain('şort');

    // Uzbek still normalizes old orthography -> new orthography
    backend.invoke.mockResolvedValueOnce({
      data: {
        tutorName: 'Yo‘lchi AI',
        answer: 'O‘quvchi uchun shartni tushunish muhim.',
        isAiGenerated: true,
        isDeterministicFallback: false,
      },
      error: null,
    });
    const uzChat = await service.askTutor({
      message: 'Savol',
      courseId: 'course_math_01',
      language: 'uz',
    });
    expect(uzChat.tutorName).toBe('Yölçi AI');
    expect(uzChat.answer).toBe('Öquvçi uçun şartni tuşuniş muhim.');
  });

  it('DemoAITutorService.explainMistake returns clean English for Turkish and Physics courses', async () => {
    const { demoAITutorService } = await import('@/data/services/DemoAITutorService');
    const trEn = await demoAITutorService.explainMistake({
      courseId: 'course_turkish_01',
      skillId: 'skill_tr_grammar',
      questionId: 'q_tr_custom_en',
      questionText: 'Select the locative suffix',
      selectedOption: 'İstanbul’de',
      correctOption: 'İstanbul’da',
      language: 'en',
    });
    expect(trEn.title).toContain('Turkish');
    expect(trEn.explanation).toContain('vowel harmony');
    expect(trEn.explanation).not.toContain('Siz aytgan');

    const physEn = await demoAITutorService.explainMistake({
      courseId: 'course_physics_01',
      skillId: 'skill_phys_02',
      questionId: 'q_phys_custom_en',
      questionText: 'Find acceleration a = F/m',
      selectedOption: '80 m/s²',
      correctOption: '5 m/s²',
      language: 'en',
    });
    expect(physEn.title).toContain('Physics');
    expect(physEn.remediationStep).toContain('base SI units');
    expect(physEn.explanation).not.toContain('Siz tanlagan');
  });
});
