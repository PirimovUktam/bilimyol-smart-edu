import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';

const backend = vi.hoisted(() => ({
  configured: true,
  getUser: vi.fn(),
  from: vi.fn(),
  rpc: vi.fn(),
  invoke: vi.fn(),
}));

vi.mock('@/core/config/supabase', () => ({
  get isSupabaseConfigured() {
    return backend.configured;
  },
  supabase: {
    auth: { getUser: backend.getUser },
    from: backend.from,
    rpc: backend.rpc,
    functions: { invoke: backend.invoke },
  },
}));

vi.mock('zustand', async (importOriginal) => {
  const actual = await importOriginal<typeof import('zustand')>();
  const React = await import('react');
  return {
    ...actual,
    create: ((createState?: import('zustand').StateCreator<unknown>) => {
      if (!createState) return actual.create;
      const api = actual.create(createState);
      return Object.assign(
        (selector: (state: unknown) => unknown = (state) => state) =>
          React.useSyncExternalStore(
            api.subscribe,
            () => selector(api.getState()),
            () => selector(api.getState()),
          ),
        api,
      );
      // Runtime stand-in for the overloaded generic create(); the double cast is confined to this mock boundary.
    }) as unknown as typeof actual.create,
  };
});

import { AuthProvider } from '@/core/context/AuthContext';
import { setDemoRuntimeActive } from '@/core/runtime/demoRuntime';
import { resetAllSessionStores } from '@/core/runtime/sessionReset';
import { readTutorHistory, writeTutorHistory } from '@/core/runtime/tutorHistory';
import { DemoAITutorService } from '@/data/services/DemoAITutorService';
import { GeminiAITutorService } from '@/data/services/GeminiAITutorService';
import { InMemoryLearnerRepository } from '@/data/repositories/InMemoryLearnerRepository';
import { mapLearnerLesson, supabaseLessonRepository } from '@/data/repositories/SupabaseLessonRepository';
import { SubmitLessonAnswerUseCase } from '@/domain/usecases/SubmitLessonAnswerUseCase';
import type { ILearnerRepository } from '@/domain/repositories/ILearnerRepository';
import type { Lesson } from '@/domain/entities/Lesson';
import type { Question } from '@/domain/entities/Question';
import { useCourseStore } from '@/app/store/useCourseStore';
import { useLearnerStore } from '@/app/store/useLearnerStore';
import { useLessonStore } from '@/app/store/useLessonStore';
import { InteractiveLessonView } from '@/features/lesson/InteractiveLessonView';
import { FlashcardDeck } from '@/features/lesson/FlashcardDeck';

describe('W3-B1 Web Client Alignment: Provider Identity, Formative Boundary, Media Security & Cache Hygiene', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    backend.configured = true;
    backend.getUser.mockResolvedValue({ data: { user: { id: 'user-1' } }, error: null });
    setDemoRuntimeActive(false);
    useLessonStore.getState().clearSession();
    useLearnerStore.getState().clearSession();
    supabaseLessonRepository.clearRuntimeCache();
  });

  afterEach(() => {
    setDemoRuntimeActive(false);
    useLessonStore.getState().clearSession();
    useLearnerStore.getState().clearSession();
    supabaseLessonRepository.clearRuntimeCache();
    vi.restoreAllMocks();
  });

  it('FIX-P1-25: DemoAITutorService reports honest deterministic-fallback telemetry across all 5 methods', async () => {
    const demo = new DemoAITutorService();

    const exp = (await demo.explainMistake({
      courseId: 'course_math_01',
      skillId: 'skill_math_functions',
      questionId: 'q_unknown',
      questionText: '2+2?',
      selectedOption: '3',
      correctOption: '4',
    })) as unknown as Record<string, unknown>;
    expect(exp.provider).toBe('deterministic-fallback');
    expect(exp.model).toBe('deterministic-fallback');
    expect(exp.isFallback).toBe(true);
    expect(exp.isDeterministicFallback).toBe(true);
    expect(exp.status).toBe(200);
    expect(exp.latencyMs).toBe(0);
    expect(exp.errorCategory).toBe('unconfigured');

    const engExp = (await demo.explainMistake({
      courseId: 'course_eng_01',
      skillId: 'skill_eng_vocab',
      questionId: 'q_lesson_eng_starter_quiz',
      questionText: 'What is your name?',
      selectedOption: 'Sam',
      correctOption: "I'm Sam",
    })) as unknown as Record<string, unknown>;
    expect(engExp.provider).toBe('deterministic-fallback');
    expect(engExp.model).toBe('deterministic-fallback');
    expect(engExp.isFallback).toBe(true);

    const q = (await demo.generateQuestion({
      courseId: 'course_math_01',
      skillId: 'skill_math_functions',
      difficulty: 'medium',
    })) as unknown as Record<string, unknown>;
    expect(q.provider).toBe('deterministic-fallback');
    expect(q.model).toBe('deterministic-fallback');
    expect(q.isAiGenerated).toBe(false);
    expect(q.isFallback).toBe(true);
    expect(q.isDeterministicFallback).toBe(true);
    expect(q.isFormativeOnly).toBe(true);

    const reinf = (await demo.generateReinforcement({
      courseId: 'course_math_01',
      skillId: 'skill_math_functions',
    })) as unknown as Record<string, unknown>;
    expect(reinf.provider).toBe('deterministic-fallback');
    expect(reinf.model).toBe('deterministic-fallback');
    expect(reinf.isFallback).toBe(true);
    expect(reinf.isDeterministicFallback).toBe(true);

    const lesson = (await demo.generateLesson({
      courseId: 'course_math_01',
      skillId: 'skill_math_functions',
      topic: 'Funksiyalar',
    })) as unknown as Record<string, unknown>;
    expect(lesson.provider).toBe('deterministic-fallback');
    expect(lesson.model).toBe('deterministic-fallback');
    expect(lesson.isAiGenerated).toBe(false);
    expect(lesson.isFallback).toBe(true);
    expect(lesson.isDeterministicFallback).toBe(true);
    expect(lesson.isFormativeOnly).toBe(true);

    const chat = (await demo.askTutor({
      message: 'Funksiya nima?',
      courseId: 'course_eng_01',
    })) as unknown as Record<string, unknown>;
    expect(chat.provider).toBe('deterministic-fallback');
    expect(chat.model).toBe('deterministic-fallback');
    expect(chat.isAiGenerated).toBe(false);
    expect(chat.isFallback).toBe(true);
    expect(chat.isDeterministicFallback).toBe(true);
  });

  it('FIX-P1-25: GeminiAITutorService propagates provider/model/telemetry without defaulting missing model to gemini-3.6-flash', async () => {
    const service = new GeminiAITutorService();

    backend.invoke.mockResolvedValueOnce({
      data: {
        lessonId: 'ai_lesson_uuid_1',
        courseId: 'course_eng_01',
        skillId: 'skill_eng_vocab',
        topic: 'Greetings',
        level: 'A1',
        difficulty: 'easy',
        title: 'Greetings',
        summary: 'Summary',
        objective: 'Obj',
        estimatedMinutes: 10,
        steps: [{ id: 's1', stepNumber: 1, type: 'concept', title: 'T', content: 'C' }],
        questions: [{ id: 'ai_q_1', practiceItemId: 'ai_q_1', text: 'Q?', options: ['A', 'B'], difficulty: 'easy' }],
        isAiGenerated: true,
        isFallback: false,
        isDeterministicFallback: false,
        isFormativeOnly: true,
        provider: 'opencode',
        // intentionally omit model to verify it does NOT fabricate gemini-3.6-flash
        status: 200,
        latencyMs: 142,
        errorCategory: 'none',
      },
      error: null,
    });

    const lessonRes = (await service.generateLesson({
      courseId: 'course_eng_01',
      skillId: 'skill_eng_vocab',
    })) as unknown as Record<string, unknown>;
    expect(lessonRes.provider).toBe('opencode');
    expect(lessonRes.model).toBe('unknown');
    expect(lessonRes.model).not.toBe('gemini-3.6-flash');
    expect(lessonRes.latencyMs).toBe(142);
    expect(lessonRes.status).toBe(200);
    expect(lessonRes.errorCategory).toBe('none');
    expect(lessonRes.isFormativeOnly).toBe(true);

    backend.invoke.mockResolvedValueOnce({
      data: {
        id: 'ai_q_2',
        practiceItemId: 'ai_q_2',
        text: 'Pick A',
        options: ['A', 'B', 'C', 'D'],
        isAiGenerated: false,
        isFallback: true,
        isDeterministicFallback: true,
        isFormativeOnly: true,
        provider: 'deterministic-fallback',
        model: 'deterministic-fallback',
        status: 200,
        latencyMs: 55,
        errorCategory: 'upstream_5xx',
      },
      error: null,
    });
    const qRes = (await service.generateQuestion({
      courseId: 'course_eng_01',
      skillId: 'skill_eng_vocab',
      difficulty: 'medium',
    })) as unknown as Record<string, unknown>;
    expect(qRes.isDeterministicFallback).toBe(true);
    expect(qRes.isFallback).toBe(true);
    expect(qRes.practiceItemId).toBe('ai_q_2');
    expect(qRes.provider).toBe('deterministic-fallback');
    expect(qRes.errorCategory).toBe('upstream_5xx');

    // AbortSignal support in askTutor
    const controller = new AbortController();
    controller.abort();
    await expect(
      service.askTutor({ message: 'Salom', signal: controller.signal } as never),
    ).rejects.toThrow();
  });

  it('FIX-P0-18: mapLearnerLesson marks learner_generated_lessons as formative-only and preserves practiceItemId', () => {
    const mapped = mapLearnerLesson({
      id: 'ai_lesson_123',
      course_id: 'course_eng_01',
      skill_id: 'skill_eng_vocab',
      title: 'AI Lesson',
      generation_model: 'opencode/glm-5-free',
      provider: 'opencode',
      is_fallback: false,
      steps: [
        {
          id: 's1',
          stepNumber: 1,
          type: 'interactive_question',
          title: 'Q',
          content: 'C',
          interactiveQuestion: {
            id: 'ai_q_item_1',
            practiceItemId: 'ai_q_item_1',
            text: 'Choose',
            options: ['A', 'B'],
          },
        },
      ],
      questions: [
        {
          id: 'ai_q_item_1',
          practiceItemId: 'ai_q_item_1',
          text: 'Choose',
          options: ['A', 'B'],
        },
      ],
    }) as Lesson & { isFormativeOnly?: boolean };

    expect(mapped.isAiGenerated).toBe(true);
    expect(mapped.isDeterministicFallback).toBe(false);
    expect(mapped.isFormativeOnly).toBe(true);
    expect((mapped.steps[0].interactiveQuestion as Question & { practiceItemId?: string })?.practiceItemId).toBe('ai_q_item_1');
  });

  it('FIX-P0-18: live AI/formative lesson answers route to submit_ai_practice_attempt and NEVER call official submit_answer_attempt or complete_lesson', async () => {
    backend.invoke.mockResolvedValueOnce({
      data: {
        lessonId: 'lesson_ai_formative_1',
        courseId: 'course_eng_01',
        skillId: 'skill_eng_vocab',
        topic: 'Greetings',
        level: 'A1',
        difficulty: 'easy',
        title: 'Formative AI Lesson',
        summary: 'Summary',
        objective: 'Obj',
        estimatedMinutes: 10,
        steps: [
          {
            id: 'step_1',
            stepNumber: 1,
            type: 'interactive_question',
            title: 'Quiz',
            content: 'Answer',
          },
        ],
        questions: [
          {
            id: 'ai_q_uuid_1',
            practiceItemId: 'ai_q_uuid_1',
            courseId: 'course_eng_01',
            skillId: 'skill_eng_vocab',
            text: 'Hello?',
            options: ['Hi', 'Bye'],
            difficulty: 'easy',
          },
        ],
        isAiGenerated: true,
        isDeterministicFallback: false,
        isFormativeOnly: true,
        provider: 'gemini',
        model: 'gemini-3.6-flash',
      },
      error: null,
    });

    backend.rpc.mockImplementation(async (fnName: string) => {
      if (fnName === 'submit_ai_practice_attempt') {
        return {
          data: {
            item_id: 'ai_q_uuid_1',
            is_correct: true,
            formative_only: true,
            official_xp_awarded: 0,
            official_mastery_changed: false,
            explanation: 'Formative checked.',
          },
          error: null,
        };
      }
      throw new Error(`Unexpected official RPC: ${fnName}`);
    });

    const profileRow = {
      user_id: 'user-1',
      name: 'Ali',
      selected_course_id: 'course_eng_01',
      goal: 'mastery',
      daily_minutes: 15,
      initial_level: 'beginner',
      xp: 10,
      streak_days: 1,
      last_active_date: null,
      created_at: new Date().toISOString(),
    };
    const emptyQuery = {
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({ data: profileRow, error: null }),
      order: vi.fn().mockResolvedValue({ data: [], error: null }),
    };
    backend.from.mockImplementation((table: string) => {
      if (table === 'learner_profiles') {
        return emptyQuery;
      }
      return {
        select: vi.fn().mockReturnThis(),
        eq: vi.fn().mockResolvedValue({ data: [], error: null }),
      };
    });

    useLearnerStore.setState({
      profile: {
        id: 'user-1',
        name: 'Ali',
        selectedCourseId: 'course_eng_01',
        goal: 'mastery',
        dailyMinutes: 15,
        initialLevel: 'beginner',
        xp: 10,
        streakDays: 1,
        lastActiveDate: '',
        scoresByCourse: {},
        completedLessonIds: [],
        completedNodeIds: [],
        completedReinforcementIds: [],
        createdAt: 0,
      },
    });

    const generated = await useLessonStore
      .getState()
      .generateAILesson('course_eng_01', 'skill_eng_vocab', 'Greetings');
    expect(generated).toBeTruthy();

    const result = await useLessonStore.getState().submitAnswer(0);
    expect(result?.isCorrect).toBe(true);
    expect(result?.xpAwarded).toBe(0);
    expect(useLessonStore.getState().error).toBeNull();
    expect(useLessonStore.getState().isCompleted).toBe(true);

    expect(backend.rpc).toHaveBeenCalledWith('submit_ai_practice_attempt', {
      p_item_id: 'ai_q_uuid_1',
      p_selected_index: 0,
    });
    expect(backend.rpc).not.toHaveBeenCalledWith('submit_answer_attempt', expect.anything());
    expect(backend.rpc).not.toHaveBeenCalledWith('complete_lesson', expect.anything());
  });

  it('FIX-P0-18: Demo InMemoryLearnerRepository grants 0 XP, 0 mastery change, 0 streak, and 0 completedLessonIds for AI/formative practice while preserving curated progression', async () => {
    setDemoRuntimeActive(true);
    const demoAi = new DemoAITutorService();
    const repo = new InMemoryLearnerRepository();
    const aiLesson = await demoAi.generateLesson({
      courseId: 'course_math_01',
      skillId: 'skill_math_functions',
      topic: 'Funksiyalar',
    });
    const q = aiLesson.questions[0];

    const initialProfile = await repo.getProfile();
    expect(initialProfile.xp).toBe(0);
    expect(initialProfile.streakDays).toBe(0);

    const aiRepo = repo as unknown as {
      submitAIPracticeAttempt?: (req: {
        itemId: string;
        selectedIndex: number;
        courseId?: string;
        skillId?: string;
        lessonId?: string;
      }) => Promise<{ isCorrect: boolean; xpAwarded: number }>;
    };
    expect(typeof aiRepo.submitAIPracticeAttempt).toBe('function');

    const practiceResult = await aiRepo.submitAIPracticeAttempt!({
      itemId: q.id,
      selectedIndex: 0,
      courseId: q.courseId,
      skillId: q.skillId,
      lessonId: aiLesson.lessonId,
    });
    expect(practiceResult.xpAwarded).toBe(0);

    await repo.markLessonCompleted(aiLesson.lessonId, 'course_math_01');
    const afterAi = await repo.getProfile();
    expect(afterAi.xp).toBe(0);
    expect(afterAi.streakDays).toBe(0);
    expect(afterAi.scoresByCourse['course_math_01']).toBeUndefined();
    expect(afterAi.completedLessonIds).not.toContain(aiLesson.lessonId);

    // Also calling submitAnswerAttempt on an AI/fallback lesson must not award official XP/mastery/streak
    for (let i = 0; i < q.options.length; i++) {
      const res = await repo.submitAnswerAttempt({
        courseId: q.courseId,
        skillId: q.skillId,
        lessonId: aiLesson.lessonId,
        questionId: q.id,
        selectedIndex: i,
        selectedAnswer: q.options[i],
      });
      expect(res.xpAwarded).toBe(0);
    }
    const afterAttempts = await repo.getProfile();
    expect(afterAttempts.xp).toBe(0);
    expect(afterAttempts.streakDays).toBe(0);
    expect(afterAttempts.scoresByCourse['course_math_01']).toBeUndefined();

    // Curated seed lesson MUST still award official XP and completion
    await repo.markLessonCompleted('lesson_math_functions_01', 'course_math_01');
    const afterCurated = await repo.getProfile();
    expect(afterCurated.completedLessonIds).toContain('lesson_math_functions_01');
    expect(afterCurated.xp).toBeGreaterThan(0);
  });

  it('FIX-P0-18: SubmitLessonAnswerUseCase fails closed when a live repository lacks submitAnswerAttempt', async () => {
    setDemoRuntimeActive(false);
    backend.configured = true;
    const incompleteLiveRepo = {
      recordAnswerAttempt: vi.fn(),
    } as unknown as ILearnerRepository;
    const useCase = new SubmitLessonAnswerUseCase(incompleteLiveRepo);
    const q: Question = {
      id: 'q_live_1',
      courseId: 'course_math_01',
      skillId: 'skill_math_functions',
      text: '2+2?',
      options: ['4', '5'],
      difficulty: 'easy',
      explanation: '',
    };

    await expect(useCase.execute(q, 0, 'lesson_math_functions_01')).rejects.toThrow();
    expect(incompleteLiveRepo.recordAnswerAttempt).not.toHaveBeenCalled();
  });

  it('FIX-P1-45: useLessonStore.generateAILesson, InteractiveLessonView, and FlashcardDeck enforce approved-media sanitization', async () => {
    backend.invoke.mockResolvedValueOnce({
      data: {
        lessonId: 'ai_lesson_media_test',
        courseId: 'course_eng_01',
        skillId: 'skill_eng_vocab',
        topic: 'Media',
        level: 'A1',
        difficulty: 'easy',
        title: 'Media Test',
        summary: 'Summary',
        objective: 'Obj',
        estimatedMinutes: 10,
        steps: [
          {
            id: 'step_1',
            stepNumber: 1,
            type: 'flashcard',
            title: 'Cards',
            content: 'Review',
            media: {
              kind: 'image',
              title: 'Evil Beacon',
              language: 'en',
              reviewStatus: 'approved',
              source: 'http://169.254.169.254/beacon.png',
              alt: 'Evil',
            },
            flashcards: [
              {
                id: 'fc_1',
                front: 'Hello',
                backUz: 'Salom',
                backRu: 'Привет',
                example: 'Hello!',
                exampleUz: 'Salom!',
                exampleRu: 'Привет!',
                audioSrc: 'https://evil.example/audio.mp3',
                imageSrc: '/lesson-media/english/a1-starter-greeting.png',
                alt: 'Safe image',
              },
            ],
          },
          {
            id: 'step_2',
            stepNumber: 2,
            type: 'interactive_question',
            title: 'Quiz',
            content: 'Answer',
          },
        ],
        questions: [
          {
            id: 'ai_q_media_1',
            practiceItemId: 'ai_q_media_1',
            courseId: 'course_eng_01',
            skillId: 'skill_eng_vocab',
            text: 'Hello?',
            options: ['Hi', 'Bye'],
            difficulty: 'easy',
            media: {
              kind: 'image',
              title: 'Private IP',
              language: 'en',
              reviewStatus: 'approved',
              source: 'http://192.168.1.50/leak.png',
              alt: 'Leak',
            },
          },
        ],
        isAiGenerated: true,
        isDeterministicFallback: false,
        isFormativeOnly: true,
        provider: 'gemini',
        model: 'gemini-3.6-flash',
      },
      error: null,
    });

    const lesson = await useLessonStore
      .getState()
      .generateAILesson('course_eng_01', 'skill_eng_vocab', 'Media');

    expect(lesson).toBeTruthy();
    expect(lesson!.steps[0].media).toBeUndefined();
    expect(lesson!.steps[0].flashcards?.[0].audioSrc).toBeUndefined();
    expect(lesson!.steps[0].flashcards?.[0].imageSrc).toBe('/lesson-media/english/a1-starter-greeting.png');
    expect(lesson!.steps[1].interactiveQuestion?.media).toBeUndefined();

    // Defense-in-depth at component level even if unvalidated props are injected directly
    const deckHtml = renderToStaticMarkup(
      <FlashcardDeck
        cards={[
          {
            id: 'fc_evil',
            front: 'Test',
            backUz: 'Sinov',
            backRu: 'Тест',
            example: 'Test',
            exampleUz: 'Sinov',
            exampleRu: 'Тест',
            audioSrc: 'https://evil.example/track.mp3',
            imageSrc: 'http://127.0.0.1:8080/beacon.png',
            alt: 'Evil',
          },
        ]}
      />,
    );
    expect(deckHtml).not.toContain('127.0.0.1');
    expect(deckHtml).not.toContain('evil.example');

    // InteractiveLessonView defense-in-depth + formative notice
    setDemoRuntimeActive(true);
    await useCourseStore.getState().loadCourses();
    await useCourseStore.getState().selectCourseById('course_eng_01');
    useLessonStore.setState({
      currentLesson: {
        ...lesson!,
        steps: [
          {
            id: 'step_unsafe',
            stepNumber: 1,
            type: 'visual_example',
            title: 'Unsafe media step',
            content: 'Content',
            media: {
              kind: 'image',
              title: 'Injected',
              language: 'en',
              reviewStatus: 'approved',
              source: 'https://evil.example/injected.png',
              alt: 'Injected',
            },
          },
          lesson!.steps[1],
        ],
      },
      currentStepIndex: 0,
      isLoading: false,
      error: null,
    });
    const viewHtml = renderToStaticMarkup(
      <AuthProvider>
        <InteractiveLessonView
          lessonId={lesson!.id}
          onFinish={() => {}}
          onBackToRoadmap={() => {}}
        />
      </AuthProvider>,
    );
    expect(viewHtml).not.toContain('https://evil.example/injected.png');
    expect(viewHtml).toMatch(/0\s*XP|rasmiy.*o‘zgartirmaydi|formative/i);
  });

  it('FIX-P0-16: deterministic fallback lessons are NOT cached in liveRuntimeLessons and resetAllSessionStores clears tutorHistory', async () => {
    const saveSpy = vi.spyOn(supabaseLessonRepository, 'saveLesson');
    backend.invoke.mockResolvedValueOnce({
      data: {
        lessonId: 'lesson_fallback_skill_eng_vocab',
        courseId: 'course_eng_01',
        skillId: 'skill_eng_vocab',
        topic: 'Greetings',
        level: 'A1',
        difficulty: 'easy',
        title: 'Fallback Lesson',
        summary: 'Summary',
        objective: 'Obj',
        estimatedMinutes: 10,
        steps: [{ id: 's1', stepNumber: 1, type: 'interactive_question', title: 'Q', content: 'C' }],
        questions: [
          {
            id: 'ai_q_fb_123',
            practiceItemId: 'ai_q_fb_123',
            courseId: 'course_eng_01',
            skillId: 'skill_eng_vocab',
            text: 'Q?',
            options: ['A', 'B'],
            difficulty: 'easy',
          },
        ],
        isAiGenerated: false,
        isFallback: true,
        isDeterministicFallback: true,
        provider: 'deterministic-fallback',
        model: 'deterministic-fallback',
      },
      error: null,
    });

    const fallback = await useLessonStore
      .getState()
      .generateAILesson('course_eng_01', 'skill_eng_vocab', 'Greetings');
    expect(fallback?.isDeterministicFallback).toBe(true);
    expect(saveSpy).not.toHaveBeenCalled();

    // Even if saveLesson is called directly on liveRuntimeLessons, fallback lessons must not be cached
    await supabaseLessonRepository.saveLesson(fallback!);
    backend.from.mockImplementation(() => ({
      select: vi.fn().mockReturnThis(),
      eq: vi.fn().mockReturnThis(),
      maybeSingle: vi.fn().mockResolvedValue({ data: null, error: null }),
    }));
    const cached = await supabaseLessonRepository.getLessonById(fallback!.id);
    expect(cached).toBeNull();

    // tutorHistory cleared on session reset
    writeTutorHistory('user-1/course_eng_01', [
      { id: 'm1', sender: 'user', text: 'Salom', time: 1000 },
    ]);
    expect(readTutorHistory('user-1/course_eng_01')).toHaveLength(1);
    resetAllSessionStores();
    expect(readTutorHistory('user-1/course_eng_01')).toHaveLength(0);
  });

  it('FIX-P0-18: useLessonStore submitTextAnswer, submitStructuredAnswer, and submitSelfAssessment NEVER call submit_answer_attempt or complete_lesson on formative AI lessons', async () => {
    backend.rpc.mockImplementation(async (fnName: string) => {
      throw new Error(`Unexpected official RPC on formative lesson: ${fnName}`);
    });

    // 1) text_input formative AI lesson
    useLessonStore.setState({
      currentLesson: {
        id: 'lesson_ai_text_bypass',
        courseId: 'course_eng_01',
        skillId: 'skill_eng_vocab',
        title: 'AI Text Lesson',
        estimatedMinutes: 5,
        summary: 'Summary',
        isAiGenerated: true,
        isFormativeOnly: true,
        steps: [
          {
            id: 'step_text',
            stepNumber: 1,
            type: 'interactive_question',
            title: 'Type answer',
            content: 'Fill in',
            interactiveQuestion: {
              id: 'ai_q_text_1',
              courseId: 'course_eng_01',
              skillId: 'skill_eng_vocab',
              questionType: 'text_input',
              text: 'Type hello',
              options: [],
              acceptedAnswers: ['hello'],
              difficulty: 'easy',
              explanation: 'hello',
            },
          },
        ],
        reinforcementExercise: {
          id: 'ai_q_text_1',
          courseId: 'course_eng_01',
          skillId: 'skill_eng_vocab',
          questionType: 'text_input',
          text: 'Type hello',
          options: [],
          acceptedAnswers: ['hello'],
          difficulty: 'easy',
          explanation: 'hello',
        },
      },
      currentStepIndex: 0,
      isLoading: false,
      isCompleted: false,
    });

    const textRes = await useLessonStore.getState().submitTextAnswer('hello');
    expect(backend.rpc).not.toHaveBeenCalledWith('submit_answer_attempt', expect.anything());
    expect(backend.rpc).not.toHaveBeenCalledWith('complete_lesson', expect.anything());
    expect(textRes?.xpAwarded ?? 0).toBe(0);

    // 2) word_match formative AI lesson
    useLessonStore.setState({
      currentLesson: {
        id: 'lesson_ai_struct_bypass',
        courseId: 'course_eng_01',
        skillId: 'skill_eng_vocab',
        title: 'AI Structured Lesson',
        estimatedMinutes: 5,
        summary: 'Summary',
        isAiGenerated: true,
        isFormativeOnly: true,
        steps: [
          {
            id: 'step_struct',
            stepNumber: 1,
            type: 'interactive_question',
            title: 'Match',
            content: 'Match pairs',
            interactiveQuestion: {
              id: 'ai_q_match_1',
              courseId: 'course_eng_01',
              skillId: 'skill_eng_vocab',
              questionType: 'word_match',
              text: 'Match',
              options: [],
              matchPairs: [
                { id: 'p1', left: 'Hello', right: 'Salom' },
                { id: 'p2', left: 'Bye', right: 'Xayr' },
              ],
              difficulty: 'easy',
              explanation: 'Matched',
            },
          },
        ],
        reinforcementExercise: {
          id: 'ai_q_match_1',
          courseId: 'course_eng_01',
          skillId: 'skill_eng_vocab',
          questionType: 'word_match',
          text: 'Match',
          options: [],
          matchPairs: [
            { id: 'p1', left: 'Hello', right: 'Salom' },
            { id: 'p2', left: 'Bye', right: 'Xayr' },
          ],
          difficulty: 'easy',
          explanation: 'Matched',
        },
      },
      currentStepIndex: 0,
      isLoading: false,
      isCompleted: false,
      isEvaluatingAnswer: false,
    });

    const structRes = await useLessonStore
      .getState()
      .submitStructuredAnswer({ matchPairs: { p1: 'Salom', p2: 'Xayr' } });
    expect(backend.rpc).not.toHaveBeenCalledWith('submit_answer_attempt', expect.anything());
    expect(backend.rpc).not.toHaveBeenCalledWith('complete_lesson', expect.anything());
    expect(structRes?.xpAwarded ?? 0).toBe(0);

    // 3) writing_prompt self-assessment formative AI lesson
    useLessonStore.setState({
      currentLesson: {
        id: 'lesson_ai_self_bypass',
        courseId: 'course_eng_01',
        skillId: 'skill_eng_writing',
        title: 'AI Self Lesson',
        estimatedMinutes: 5,
        summary: 'Summary',
        isAiGenerated: true,
        isFormativeOnly: true,
        steps: [
          {
            id: 'step_self',
            stepNumber: 1,
            type: 'interactive_question',
            title: 'Write',
            content: 'Write a note',
            interactiveQuestion: {
              id: 'ai_q_self_1',
              courseId: 'course_eng_01',
              skillId: 'skill_eng_writing',
              questionType: 'writing_prompt',
              evaluationMode: 'self_assessed',
              text: 'Write two sentences',
              options: [],
              sampleResponse: 'Hello, I am Ali.',
              rubricCriteria: [{ id: 'c1', labelUz: 'Salomlashish', labelRu: 'Приветствие' }],
              difficulty: 'easy',
              explanation: 'Good',
            },
          },
        ],
        reinforcementExercise: {
          id: 'ai_q_self_1',
          courseId: 'course_eng_01',
          skillId: 'skill_eng_writing',
          questionType: 'writing_prompt',
          evaluationMode: 'self_assessed',
          text: 'Write two sentences',
          options: [],
          sampleResponse: 'Hello, I am Ali.',
          rubricCriteria: [{ id: 'c1', labelUz: 'Salomlashish', labelRu: 'Приветствие' }],
          difficulty: 'easy',
          explanation: 'Good',
        },
      },
      currentStepIndex: 0,
      isLoading: false,
      isCompleted: false,
      isEvaluatingAnswer: false,
    });

    const selfRes = await useLessonStore.getState().submitSelfAssessment('Hello! I am Ali.', ['c1']);
    expect(backend.rpc).not.toHaveBeenCalledWith('submit_answer_attempt', expect.anything());
    expect(backend.rpc).not.toHaveBeenCalledWith('complete_lesson', expect.anything());
    expect(selfRes?.xpAwarded ?? 0).toBe(0);
  });

  it('FIX-P0-18: InMemoryLearnerRepository blocks q_fallback_*, q_demo_*, q_ai_*, ai_lesson_*, lesson_gen_*, and formative reinforcement IDs while preserving curated scoring', async () => {
    setDemoRuntimeActive(true);
    const demoAi = new DemoAITutorService();
    const repo = new InMemoryLearnerRepository();
    const useCase = new SubmitLessonAnswerUseCase(repo);

    // 1) DemoAITutorService.generateQuestion -> q_fallback_* submitted via default lessonId
    const fallbackQ = await demoAi.generateQuestion({
      courseId: 'course_math_01',
      skillId: 'skill_math_functions',
      difficulty: 'medium',
    });
    const fbRes = await useCase.execute(fallbackQ as unknown as Question, 0);
    expect(fbRes.xpAwarded).toBe(0);

    // 2) q_demo_* submitted directly without lesson_ai_ prefix
    const demoLesson = await demoAi.generateLesson({
      courseId: 'course_math_01',
      skillId: 'skill_math_functions',
      topic: 'Funksiyalar',
    });
    const demoQ = demoLesson.questions[0];
    const demoQRes = await repo.submitAnswerAttempt({
      courseId: 'course_math_01',
      skillId: 'skill_math_functions',
      lessonId: 'lesson_general',
      questionId: demoQ.id,
      selectedIndex: 0,
      selectedAnswer: demoQ.options[0],
    });
    expect(demoQRes.xpAwarded).toBe(0);

    // 3) recordAnswerAttempt with q_ai_* or lesson_gen_*
    const recRes = await repo.recordAnswerAttempt({
      courseId: 'course_math_01',
      skillId: 'skill_math_functions',
      lessonId: 'lesson_general',
      questionId: 'q_ai_hack',
      selectedIndex: 0,
      selectedAnswer: '11',
      isCorrect: true,
    });
    expect(recRes.xpAwarded).toBe(0);

    const recGenRes = await repo.recordAnswerAttempt({
      courseId: 'course_eng_01',
      skillId: 'skill_eng_vocab',
      lessonId: 'lesson_gen_skill_eng_vocab',
      questionId: 'q_custom_1',
      selectedIndex: 0,
      selectedAnswer: 'Hi',
      isCorrect: true,
    });
    expect(recGenRes.xpAwarded).toBe(0);

    // 4) markLessonCompleted with ai_lesson_* and lesson_gen_*
    await repo.markLessonCompleted('ai_lesson_uuid_1', 'course_eng_01');
    await repo.markLessonCompleted('lesson_gen_skill_eng_vocab', 'course_eng_01');

    // 5) markReinforcementCompleted with formative lesson/question IDs
    await repo.markReinforcementCompleted('reinf_lesson_lesson_ai_123', {
      courseId: 'course_eng_01',
      skillId: 'skill_eng_vocab',
      questionId: 'q_ai_123',
      beforeScore: 0,
      afterScore: 50,
      xpAwarded: 15,
    });
    await repo.markReinforcementCompleted('reinf_lesson_lesson_fallback_skill_math', {
      courseId: 'course_math_01',
      skillId: 'skill_math_functions',
      questionId: 'q_fallback_skill_math_functions_easy',
      beforeScore: 0,
      afterScore: 50,
      xpAwarded: 15,
    });

    const profileAfterFormative = await repo.getProfile();
    expect(profileAfterFormative.xp).toBe(0);
    expect(profileAfterFormative.streakDays).toBe(0);
    expect(profileAfterFormative.scoresByCourse['course_math_01']).toBeUndefined();
    expect(profileAfterFormative.scoresByCourse['course_eng_01']).toBeUndefined();
    expect(profileAfterFormative.completedLessonIds).toEqual([]);
    expect(profileAfterFormative.completedReinforcementIds).toEqual([]);

    // Curated reinforcement & lesson completion MUST still award official XP
    await repo.markReinforcementCompleted('reinf_lesson_lesson_eng_starter', {
      courseId: 'course_eng_01',
      skillId: 'skill_eng_vocab',
      questionId: 'q_lesson_eng_starter_practice',
      beforeScore: 50,
      afterScore: 70,
      xpAwarded: 15,
    });
    const profileAfterCurated = await repo.getProfile();
    expect(profileAfterCurated.xp).toBe(15);
    expect(profileAfterCurated.completedReinforcementIds).toContain('reinf_lesson_lesson_eng_starter');
  });

  it('GeminiAITutorService.askTutor respects timeoutMs even when an un-aborted signal is also provided', async () => {
    vi.useFakeTimers();
    try {
      const service = new GeminiAITutorService();
      const externalController = new AbortController();
      backend.invoke.mockImplementationOnce(() => new Promise(() => {}));

      let settled = false;
      const pending = service
        .askTutor({
          message: 'Salom',
          signal: externalController.signal,
          timeoutMs: 25,
        })
        .catch((err) => {
          settled = true;
          throw err;
        });

      const expectReject = expect(pending).rejects.toThrow();
      await vi.advanceTimersByTimeAsync(50);
      await expectReject;
      expect(settled).toBe(true);

      // External signal abort still works when timeoutMs is large
      const controller2 = new AbortController();
      backend.invoke.mockImplementationOnce(() => new Promise(() => {}));
      let settled2 = false;
      const pending2 = service
        .askTutor({
          message: 'Salom 2',
          signal: controller2.signal,
          timeoutMs: 60000,
        })
        .catch((err) => {
          settled2 = true;
          throw err;
        });
      const expectReject2 = expect(pending2).rejects.toThrow();
      controller2.abort();
      await expectReject2;
      expect(settled2).toBe(true);
    } finally {
      vi.useRealTimers();
    }
  });
});
