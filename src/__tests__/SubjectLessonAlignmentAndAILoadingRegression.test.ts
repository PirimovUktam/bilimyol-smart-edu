import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { InMemoryCourseRepository } from '../data/repositories/InMemoryCourseRepository';
import { InMemoryLessonRepository } from '../data/repositories/InMemoryLessonRepository';
import { supabaseLessonRepository } from '../data/repositories/SupabaseLessonRepository';
import { DemoAITutorService } from '../data/services/DemoAITutorService';
import { GeminiAIServiceError, GeminiAITutorService } from '../data/services/GeminiAITutorService';
import type { GeneratedLessonResponse } from '../domain/services/IAITutorService';
import { useLessonStore } from '../app/store/useLessonStore';

describe('Subject-Lesson Alignment & AI Loading Regression Suite', () => {
  let courseRepo: InMemoryCourseRepository;
  let lessonRepo: InMemoryLessonRepository;
  let demoAIService: DemoAITutorService;

  beforeEach(() => {
    courseRepo = new InMemoryCourseRepository();
    lessonRepo = new InMemoryLessonRepository();
    demoAIService = new DemoAITutorService();
    useLessonStore.getState().resetLessonState();
    useLessonStore.getState().clearError();
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  // 1. Ingliz tili tanlaş -> ingliz tili mazmuni va töğri course ID
  it('1. Selecting English course provides English lessons and never returns math content', async () => {
    const englishCourse = await courseRepo.getCourseById('course_eng_01');
    expect(englishCourse).toBeDefined();
    expect(englishCourse?.id).toBe('course_eng_01');
    expect(englishCourse?.subject).toBe('english');
    expect(englishCourse?.lessons.length).toBeGreaterThan(0);

    const firstLessonId = englishCourse!.lessons[0];
    const lesson = await lessonRepo.getLessonById(firstLessonId);
    expect(lesson).toBeDefined();
    expect(lesson?.courseId).toBe('course_eng_01');
    expect(lesson?.title).toContain('Listening');
    expect(lesson?.title).not.toContain('Matematika');
    expect(lesson?.title).not.toContain('Kasrlar');

    // Verify approved English audio media step is present for English listening
    const audioStep = lesson?.steps.find((s) => s.media?.kind === 'audio');
    expect(audioStep).toBeDefined();
    expect(audioStep?.title).toContain('Audio');
    expect(audioStep?.media?.language).toBe('en');
    expect(audioStep?.media?.source).toBe('/lesson-media/english/a1-listening-lecture-time.m4a');
    expect(audioStep?.media?.transcript).toContain('in the afternoon');
  });

  // 2. Matematika tanlaş -> matematika mazmuni
  it('2. Selecting Mathematics course provides Math lessons with formulas and theorems', async () => {
    const mathCourse = await courseRepo.getCourseById('course_math_01');
    expect(mathCourse).toBeDefined();
    expect(mathCourse?.id).toBe('course_math_01');
    expect(mathCourse?.subject).toBe('mathematics');
    expect(mathCourse?.lessons.length).toBeGreaterThan(0);

    expect(mathCourse?.lessons).toContain('lesson_math_functions_01');
    const lesson = await lessonRepo.getLessonById('lesson_math_functions_01');
    expect(lesson).toBeDefined();
    expect(lesson?.courseId).toBe('course_math_01');
    expect(lesson?.title).toContain('Funksiya');
    expect(lesson?.title).not.toContain('Listening');

    const formulaStep = lesson?.steps.find((s) => s.type === 'formula');
    expect(formulaStep).toBeDefined();
  });

  it('3. IT and logic open their own published lessons and missing IDs stay missing', async () => {
    for (const courseId of ['course_computer_literacy_01', 'course_logic']) {
      const course = await courseRepo.getCourseById(courseId);
      expect(course?.lessons.length).toBeGreaterThan(0);
      for (const lessonId of course?.lessons ?? []) {
        expect((await lessonRepo.getLessonById(lessonId))?.courseId).toBe(courseId);
      }
    }
    const nonExistentLesson = await lessonRepo.getLessonById('lesson_it_missing');
    expect(nonExistentLesson).toBeNull();
  });

  // 4. AI dars yaratişi muvaffaqiyatli -> haqiqiy lessonId bilan dars oçiladi
  it('4. AI lesson generation creates subject-accurate lessons with real lessonId and saves to repository', async () => {
    // English generation
    const engResponse = await demoAIService.generateLesson({
      courseId: 'course_eng_01',
      skillId: 'skill_eng_listening',
      topic: 'Conversational Greetings',
      difficulty: 'medium',
    });

    expect(engResponse.lessonId).toBeDefined();
    expect(engResponse.courseId).toBe('course_eng_01');
    expect(engResponse.title.toLowerCase()).toContain('ingliz tili');
    expect(engResponse.steps.some((s) => s.visualModelData?.type === 'audio_wave')).toBe(true);

    // Logic generation
    const logicResponse = await demoAIService.generateLesson({
      courseId: 'course_logic',
      skillId: 'skill_logic_puzzles',
      topic: 'Mantiqiy xulosalar',
      difficulty: 'easy',
    });

    expect(logicResponse.courseId).toBe('course_logic');
    expect(logicResponse.title).toContain('Mantiqiy');
    expect(logicResponse.questions.every((question) => question.courseId === 'course_logic')).toBe(true);
  });

  // 5. AI xatolik qaytarganda (401/403/429/500) -> loading tugaydi, foydali xabar körinadi
  it('5. When AI lesson generation fails with 401/403/429/500, loading terminates and a user-friendly error message is displayed', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const failures = [
      { status: 401, key: 'tutor.unauthorized' },
      { status: 403, key: 'tutor.forbidden' },
      { status: 429, key: 'tutor.rateLimit' },
      { status: 500, key: 'tutor.unavailable' },
    ] as const;

    for (const { status, key } of failures) {
      const failure = new GeminiAIServiceError(key, String(status), { status, language: 'uz' });
      const generateSpy = vi
        .spyOn(GeminiAITutorService.prototype, 'generateLesson')
        .mockRejectedValueOnce(failure);

      // Real store path: useLessonStore.generateAILesson -> GeminiAITutorService.generateLesson.
      const result = await useLessonStore
        .getState()
        .generateAILesson('course_eng_01', 'skill_eng_listening', 'Conversational Greetings', 'medium');

      expect(generateSpy).toHaveBeenCalledOnce();
      const state = useLessonStore.getState();
      expect(result, `status ${status}`).toBeNull();
      expect(state.isLoading, `status ${status}`).toBe(false);
      expect(state.isGeneratingAI, `status ${status}`).toBe(false);
      expect(state.currentLesson, `status ${status}`).toBeNull();
      expect(state.error, `status ${status}`).toContain('AI dars yaratişda xatolik');
      expect(state.error, `status ${status}`).toContain(failure.message);
      expect(state.error, `status ${status}`).not.toMatch(/\bat\s+\S+\s+\(|Error:\s/);
      generateSpy.mockRestore();
    }

    // A missing lesson id still resolves to a clean, specific error.
    await useLessonStore.getState().loadLesson('invalid_missing_lesson_id_999');
    const stateAfterMissingLoad = useLessonStore.getState();
    expect(stateAfterMissingLoad.isLoading).toBe(false);
    expect(stateAfterMissingLoad.currentLesson).toBeNull();
    expect(stateAfterMissingLoad.error).toContain('Dars topilmadi');
    expect(stateAfterMissingLoad.error).toContain('invalid_missing_lesson_id_999');
  });

  // 6. Notöğri JSON yoki böş response -> çeksiz loading bölmaydi
  it('6. Malformed or empty AI lesson response terminates loading immediately without freezing at 85%', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const emptyResponse: GeneratedLessonResponse = {
      lessonId: '',
      courseId: 'course_eng_01',
      skillId: 'skill_eng_listening',
      topic: 'Conversational Greetings',
      level: 'beginner',
      difficulty: 'medium',
      title: '',
      summary: '',
      objective: '',
      estimatedMinutes: 0,
      steps: [],
      questions: [],
      isAiGenerated: true,
    };
    const mismatchedSubject: GeneratedLessonResponse = {
      ...emptyResponse,
      lessonId: 'lesson_ai_math_leak',
      courseId: 'course_math_01',
      skillId: 'skill_math_functions',
      title: 'Chiziqli funksiyalar',
      steps: [{ id: 's1', stepNumber: 1, type: 'concept', title: 'Funksiya', content: 'y = kx + b' }],
    };
    const cases = [
      { response: emptyResponse, expected: 'AI xizmatidan yaroqli dars ma’lumotlari kelmadi.' },
      { response: mismatchedSubject, expected: 'Yaratilgan dars tanlangan fan yoki könikmaga mos kelmadi.' },
    ];

    for (const { response, expected } of cases) {
      const generateSpy = vi
        .spyOn(GeminiAITutorService.prototype, 'generateLesson')
        .mockResolvedValueOnce(response);
      const result = await useLessonStore
        .getState()
        .generateAILesson('course_eng_01', 'skill_eng_listening', 'Conversational Greetings', 'medium');

      expect(generateSpy).toHaveBeenCalledOnce();
      const state = useLessonStore.getState();
      expect(result).toBeNull();
      expect(state.isLoading).toBe(false);
      expect(state.isGeneratingAI).toBe(false);
      expect(state.currentLesson).toBeNull();
      expect(state.error).toContain(expected);
      generateSpy.mockRestore();
    }

    // An empty lesson id is rejected without hanging either.
    await useLessonStore.getState().loadLesson('');
    const state = useLessonStore.getState();
    expect(state.isLoading).toBe(false);
    expect(state.currentLesson).toBeNull();
    expect(state.error).not.toBeNull();
  });

  // 7. Timeout va qayta uriniş -> state buzilmaydi
  it('7. Error state can be cleared, and retry succeeds without corrupting store state', async () => {
    const store = useLessonStore.getState();

    // Cause an error
    await store.loadLesson('non_existent_lesson');
    expect(useLessonStore.getState().error).not.toBeNull();

    // Clear error
    store.clearError();
    expect(useLessonStore.getState().error).toBeNull();

    // Retry with valid English lesson
    await store.loadLesson('lesson_eng_listening_01');
    const state = useLessonStore.getState();
    expect(state.isLoading).toBe(false);
    expect(state.error).toBeNull();
    expect(state.currentLesson).not.toBeNull();
    expect(state.currentLesson?.courseId).toBe('course_eng_01');
    expect(state.currentLesson?.title).toContain('Listening');
    expect(state.currentLesson?.title).not.toContain('Matematika');
  });

  // 8. Yangi yaratilgan dars InteractiveLessonView içida boşqa dars bilan almaştirilmaydi
  it('8. Loaded generated lesson is preserved and not overwritten when re-invoking loadLesson with same ID', async () => {
    const store = useLessonStore.getState();

    // Load English lesson
    await store.loadLesson('lesson_eng_listening_01');
    const initialLesson = useLessonStore.getState().currentLesson;
    expect(initialLesson).not.toBeNull();
    expect(initialLesson?.id).toBe('lesson_eng_listening_01');

    // Simulate router or re-render triggering loadLesson with the same ID
    await store.loadLesson('lesson_eng_listening_01');
    const preservedLesson = useLessonStore.getState().currentLesson;

    expect(preservedLesson).toBe(initialLesson); // Same instance preserved
    expect(useLessonStore.getState().isLoading).toBe(false);
    expect(useLessonStore.getState().error).toBeNull();
  });

  // 9. Repository caching ensures saved generated lesson is retrieved accurately
  it('9. saveLesson persists runtime lessons so getLessonById retrieves them without falling back to math', async () => {
    const customLesson = {
      id: 'lesson_ai_generated_custom_101',
      courseId: 'course_eng_01',
      skillId: 'skill_eng_vocab',
      title: 'Advanced Oxford Vocabulary Mastery',
      estimatedMinutes: 20,
      summary: 'Custom English Lesson Generated by Yolchi AI',
      steps: [
        {
          id: 'step_1',
          lessonId: 'lesson_ai_generated_custom_101',
          stepNumber: 1,
          type: 'concept' as const,
          title: 'Oxford 3000 Words',
          content: 'Essential words for fluency.',
          orderIndex: 0,
        },
      ],
      reinforcementExercise: {
        id: 'q_custom_reinf',
        courseId: 'course_eng_01',
        skillId: 'skill_eng_vocab',
        text: 'Oxford vocabulary check',
        options: ['Yes', 'No'],
        correctIndex: 0,
        difficulty: 'easy' as const,
        explanation: 'Well done',
      },
    };

    await supabaseLessonRepository.saveLesson(customLesson);

    const retrieved = await supabaseLessonRepository.getLessonById('lesson_ai_generated_custom_101');
    expect(retrieved).not.toBeNull();
    expect(retrieved?.id).toBe('lesson_ai_generated_custom_101');
    expect(retrieved?.courseId).toBe('course_eng_01');
    expect(retrieved?.title).toBe('Advanced Oxford Vocabulary Mastery');
  });
});
