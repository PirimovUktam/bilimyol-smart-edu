// @vitest-environment jsdom
import React from 'react';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const backend = vi.hoisted(() => ({
  configured: true,
  getUser: vi.fn(),
  from: vi.fn(),
  rpc: vi.fn(),
  invoke: vi.fn(),
}));

const authMock = vi.hoisted(() => ({
  isDemoMode: false,
  profile: {
    id: 'user-live-w3b2',
    firstName: 'Ali',
    lastName: 'Valiyev',
    email: 'ali@example.com',
    role: 'student' as const,
  },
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

vi.mock('@/core/context/useAuth', () => ({
  useAuth: () => ({
    user: null,
    session: null,
    profile: authMock.profile,
    isLoading: false,
    isDemoMode: authMock.isDemoMode,
    isPasswordRecovery: false,
    signIn: vi.fn(),
    signUp: vi.fn(),
    signOut: vi.fn(),
    resetPassword: vi.fn(),
    resendConfirmation: vi.fn(),
    updatePassword: vi.fn(),
    updateProfile: vi.fn(),
    refreshProfile: vi.fn(),
    setDemoUser: vi.fn(),
  }),
}));

vi.mock('zustand', async (importOriginal) => {
  const actual = await importOriginal<typeof import('zustand')>();
  const ReactMod = await import('react');
  return {
    ...actual,
    create: ((createState?: import('zustand').StateCreator<unknown>) => {
      if (!createState) return actual.create;
      const api = actual.create(createState);
      return Object.assign(
        (selector: (state: unknown) => unknown = (state) => state) =>
          ReactMod.useSyncExternalStore(
            api.subscribe,
            () => selector(api.getState()),
            () => selector(api.getState()),
          ),
        api,
      );
    }) as unknown as typeof actual.create,
  };
});

import { setDemoRuntimeActive } from '@/core/runtime/demoRuntime';
import { clearTutorHistory } from '@/core/runtime/tutorHistory';
import { getQuestionAnswerKey } from '@/core/runtime/questionAnswerKeys';
import { usePreferences } from '@/core/preferences/preferences';
import { SEED_SKILLS } from '@/data/datasources/skills';
import { DemoAITutorService } from '@/data/services/DemoAITutorService';
import { supabaseLessonRepository } from '@/data/repositories/SupabaseLessonRepository';
import { resolveContinuationLessonId } from '@/app/router/lessonResolution';
import { RouteEngine } from '@/domain/personalization/RouteEngine';
import type { Course } from '@/domain/entities/Course';
import type { LearningPathNode } from '@/domain/entities/LearningPathNode';
import { useCourseStore } from '@/app/store/useCourseStore';
import { useLearnerStore } from '@/app/store/useLearnerStore';
import { useLessonStore } from '@/app/store/useLessonStore';
import { useRoadmapStore } from '@/app/store/useRoadmapStore';
import { YolchiAIChatView } from '@/features/ai-tutor/YolchiAIChatView';
import { InteractiveLessonView } from '@/features/lesson/InteractiveLessonView';
import { Formula, LearningText } from '@/presentation/components/LearningText';

describe('W3-B2 Web RED Reproduction Suite', () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    backend.configured = true;
    backend.getUser.mockResolvedValue({ data: { user: { id: 'user-live-w3b2' } }, error: null });
    authMock.isDemoMode = false;
    authMock.profile = {
      id: 'user-live-w3b2',
      firstName: 'Ali',
      lastName: 'Valiyev',
      email: 'ali@example.com',
      role: 'student',
    };
    setDemoRuntimeActive(false);
    clearTutorHistory();
    await usePreferences.getState().setLanguage('uz', false);
    useLessonStore.getState().clearSession();
    useRoadmapStore.getState().clearSession();
    useCourseStore.getState().clearSession();
    useLearnerStore.getState().clearSession();
    supabaseLessonRepository.clearRuntimeCache();
    Element.prototype.scrollIntoView = vi.fn();
  });

  afterEach(async () => {
    cleanup();
    setDemoRuntimeActive(false);
    clearTutorHistory();
    await usePreferences.getState().setLanguage('uz', false);
    useLessonStore.getState().clearSession();
    useRoadmapStore.getState().clearSession();
    useCourseStore.getState().clearSession();
    useLearnerStore.getState().clearSession();
    supabaseLessonRepository.clearRuntimeCache();
    vi.restoreAllMocks();
  });

  it('FIX-P0-08: DemoAITutorService.generateLesson for active course_logic and course_eng_01 returns subject-scoped steps instead of Math fallback', async () => {
    const demo = new DemoAITutorService();
    const logicRes = await demo.generateLesson({
      courseId: 'course_logic',
      skillId: 'skill_logic_puzzles',
      topic: 'Deduktiv xulosa',
      difficulty: 'medium',
    });

    expect(logicRes.isFormativeOnly).toBe(true);
    expect(logicRes.steps.length).toBeGreaterThanOrEqual(3);
    expect(logicRes.questions.length).toBeGreaterThanOrEqual(2);
    const logicStepText = logicRes.steps
      .map((s) => `${s.title} ${s.content} ${(s.highlightNotes ?? []).join(' ')}`)
      .join(' ');
    expect(logicStepText).toMatch(/deduktiv|shart|xulosa|to‘plam/i);
    expect(logicRes.steps.every((s) => s.visualModelData?.type !== 'function_graph')).toBe(true);
    expect(logicRes.questions.map((q) => q.text).join(' ')).not.toMatch(/f\(x\)|funksiya/i);

    const engRes = await demo.generateLesson({
      courseId: 'course_eng_01',
      skillId: 'skill_eng_vocab',
      topic: 'Daily vocabulary',
      difficulty: 'medium',
    });
    expect(engRes.isFormativeOnly).toBe(true);
    expect(engRes.steps.length).toBeGreaterThanOrEqual(3);
    expect(engRes.steps.some((s) => s.visualModelData?.type === 'audio_wave')).toBe(true);
    expect(engRes.steps.every((s) => s.visualModelData?.type !== 'function_graph')).toBe(true);
  });

  it('FIX-P0-17: YolchiAIChatView forwards learnerScore/topic/human recentMistakes in non-demo mode without raw skill_eng_vocab IDs', async () => {
    backend.invoke.mockResolvedValueOnce({
      data: {
        tutorName: 'Yo‘lchi AI',
        answer: 'So‘z boyligini kontekstda takrorlaymiz.',
        isAiGenerated: true,
        isDeterministicFallback: false,
        isFallback: false,
        provider: 'gemini',
        model: 'gemini-2.5-flash',
        status: 200,
        latencyMs: 120,
      },
      error: null,
    });

    useCourseStore.setState({
      activeCourse: {
        id: 'course_eng_01',
        title: 'Ingliz tili',
        titleRu: 'Английский язык',
        description: 'English',
        subject: 'english',
        primaryColor: '#2563EB',
        secondaryColor: '#3B82F6',
        iconName: 'BookOpen',
        skills: ['skill_eng_vocab'],
        lessons: ['lesson_eng_starter'],
      },
      activeCourseSkills: SEED_SKILLS.filter((s) => s.courseId === 'course_eng_01'),
    });

    useRoadmapStore.setState({
      roadmap: {
        id: 'roadmap_course_eng_01',
        courseId: 'course_eng_01',
        title: 'English Path',
        activeNodeId: 'node_eng_a1_m1_greetings',
        updatedAt: Date.now(),
        nodes: [
          {
            id: 'node_eng_a1_m1_greetings',
            courseId: 'course_eng_01',
            skillId: 'skill_eng_vocab',
            title: 'First Words',
            prerequisites: [],
            requiredScore: 70,
            status: 'available',
            isReinforcement: false,
            targetLessonId: 'lesson_eng_starter',
            estimatedMinutes: 10,
            order: 1,
          },
        ],
      },
    });

    useLearnerStore.setState({
      profile: {
        id: 'user-live-w3b2',
        name: 'Ali',
        selectedCourseId: 'course_eng_01',
        goal: 'mastery',
        dailyMinutes: 15,
        initialLevel: 'beginner',
        xp: 20,
        streakDays: 1,
        lastActiveDate: '',
        scoresByCourse: {
          course_eng_01: {
            skill_eng_vocab: {
              skillId: 'skill_eng_vocab',
              courseId: 'course_eng_01',
              score: 42,
              lastUpdated: 1000,
              masteryLevel: 'needs_remediation',
              isWeakestFocus: true,
            },
          },
        },
        completedLessonIds: [],
        completedNodeIds: [],
        completedReinforcementIds: [],
        createdAt: 0,
      },
    });

    render(React.createElement(YolchiAIChatView, { onStartLesson: () => {} }));

    const textbox = screen.getByRole('textbox');
    fireEvent.change(textbox, { target: { value: 'Yangi so‘zlarni qanday yodlayman?' } });
    fireEvent.submit(textbox.closest('form')!);

    await waitFor(() => {
      expect(backend.invoke).toHaveBeenCalledTimes(1);
    });

    const invokePayload = backend.invoke.mock.calls[0][1] as { body: Record<string, unknown> };
    const body = invokePayload.body;
    expect(body.action).toBe('askTutor');
    expect(body.topic).toBe('First Words');
    expect(body.learnerScore).toBe(42);
    expect(Array.isArray(body.recentMistakes)).toBe(true);
    const mistakes = body.recentMistakes as string[];
    expect(mistakes.length).toBeGreaterThan(0);
    expect(mistakes[0]).toContain('42%');
    expect(mistakes.every((item) => !item.includes('skill_eng_vocab'))).toBe(true);
  });

  it('FIX-P0-17: useLessonStore.generateAILesson forwards language, learnerScore, recentMistakes, and questionCount', async () => {
    await usePreferences.getState().setLanguage('ru', false);
    useCourseStore.setState({
      activeCourse: {
        id: 'course_eng_01',
        title: 'Ingliz tili',
        titleRu: 'Английский язык',
        description: 'English',
        subject: 'english',
        primaryColor: '#2563EB',
        secondaryColor: '#3B82F6',
        iconName: 'BookOpen',
        skills: ['skill_eng_vocab'],
        lessons: ['lesson_eng_starter'],
      },
      activeCourseSkills: SEED_SKILLS.filter((s) => s.courseId === 'course_eng_01'),
    });
    useLearnerStore.setState({
      profile: {
        id: 'user-live-w3b2',
        name: 'Ali',
        selectedCourseId: 'course_eng_01',
        goal: 'mastery',
        dailyMinutes: 15,
        initialLevel: 'beginner',
        xp: 20,
        streakDays: 1,
        lastActiveDate: '',
        scoresByCourse: {
          course_eng_01: {
            skill_eng_vocab: {
              skillId: 'skill_eng_vocab',
              courseId: 'course_eng_01',
              score: 38,
              lastUpdated: 1000,
              masteryLevel: 'needs_remediation',
              isWeakestFocus: true,
            },
          },
        },
        completedLessonIds: [],
        completedNodeIds: [],
        completedReinforcementIds: [],
        createdAt: 0,
      },
    });

    backend.invoke.mockResolvedValueOnce({
      data: {
        lessonId: 'ai_lesson_ctx_1',
        courseId: 'course_eng_01',
        skillId: 'skill_eng_vocab',
        topic: 'Greetings',
        level: 'A1',
        difficulty: 'easy',
        title: 'Приветствия',
        summary: 'Краткий урок',
        objective: 'Цель',
        estimatedMinutes: 10,
        steps: [{ id: 's1', stepNumber: 1, type: 'interactive_question', title: 'Quiz', content: 'Answer' }],
        questions: [
          {
            id: 'ai_q_ctx_1',
            practiceItemId: 'ai_q_ctx_1',
            courseId: 'course_eng_01',
            skillId: 'skill_eng_vocab',
            text: 'Choose greeting',
            options: ['Hello', 'Table'],
            difficulty: 'easy',
          },
        ],
        isAiGenerated: true,
        isDeterministicFallback: false,
        isFormativeOnly: true,
        provider: 'gemini',
        model: 'gemini-2.5-flash',
      },
      error: null,
    });

    const lesson = await useLessonStore
      .getState()
      .generateAILesson('course_eng_01', 'skill_eng_vocab', 'Greetings', 'easy');
    expect(lesson).toBeTruthy();

    const invokePayload = backend.invoke.mock.calls[0][1] as { body: Record<string, unknown> };
    const body = invokePayload.body;
    expect(body.action).toBe('generate_lesson');
    expect(body.language).toBe('ru');
    expect(body.learnerScore).toBe(38);
    expect(typeof body.questionCount).toBe('number');
    expect(body.questionCount as number).toBeGreaterThanOrEqual(2);
    expect(Array.isArray(body.recentMistakes)).toBe(true);
    const mistakes = body.recentMistakes as string[];
    expect(mistakes.length).toBeGreaterThan(0);
    expect(mistakes.every((item) => !item.includes('skill_eng_vocab'))).toBe(true);
  });

  it('FIX-P1-28: useLessonStore.generateAILesson handles step 5 inline interactiveQuestion id "q1" vs rewritten ai_q_<uuid> IDs and binds questions[1] to reinforcementExercise', async () => {
    const qUuid1 = 'ai_q_11111111-1111-4111-8111-111111111111';
    const qUuid2 = 'ai_q_22222222-2222-4222-8222-222222222222';

    backend.invoke.mockResolvedValueOnce({
      data: {
        lessonId: 'ai_lesson_q1_remap',
        courseId: 'course_eng_01',
        skillId: 'skill_eng_vocab',
        topic: 'Daily Phrases',
        level: 'A1',
        difficulty: 'medium',
        title: 'Daily Phrases',
        summary: 'Summary',
        objective: 'Objective',
        estimatedMinutes: 12,
        steps: [
          { id: 'step_1', stepNumber: 1, type: 'concept', title: 'Step 1', content: 'Intro' },
          { id: 'step_2', stepNumber: 2, type: 'concept', title: 'Step 2', content: 'Rule' },
          { id: 'step_3', stepNumber: 3, type: 'visual_example', title: 'Step 3', content: 'Example' },
          { id: 'step_4', stepNumber: 4, type: 'concept', title: 'Step 4', content: 'Tips' },
          {
            id: 'step_5',
            stepNumber: 5,
            type: 'interactive_question',
            title: 'Step 5',
            content: 'Check your understanding',
            interactiveQuestion: {
              id: 'q1',
              courseId: 'course_eng_01',
              skillId: 'skill_eng_vocab',
              text: 'Step 5 question?',
              options: ['Option A', 'Option B', 'Option C', 'Option D'],
              difficulty: 'medium',
            },
          },
        ],
        questions: [
          {
            id: qUuid1,
            practiceItemId: qUuid1,
            courseId: 'course_eng_01',
            skillId: 'skill_eng_vocab',
            text: 'Step 5 question?',
            options: ['Option A', 'Option B', 'Option C', 'Option D'],
            difficulty: 'medium',
            isAiGenerated: true,
            isFormativeOnly: true,
          },
          {
            id: qUuid2,
            practiceItemId: qUuid2,
            courseId: 'course_eng_01',
            skillId: 'skill_eng_vocab',
            text: 'Reinforcement question?',
            options: ['Choice 1', 'Choice 2', 'Choice 3', 'Choice 4'],
            difficulty: 'easy',
            isAiGenerated: true,
            isFormativeOnly: true,
          },
        ],
        isAiGenerated: true,
        isDeterministicFallback: false,
        isFormativeOnly: true,
        provider: 'gemini',
        model: 'gemini-2.5-flash',
      },
      error: null,
    });

    const lesson = await useLessonStore
      .getState()
      .generateAILesson('course_eng_01', 'skill_eng_vocab', 'Daily Phrases');

    expect(useLessonStore.getState().error).toBeNull();
    expect(lesson).not.toBeNull();
    expect(lesson!.isFormativeOnly).toBe(true);
    expect(lesson!.steps[4].interactiveQuestion?.id).toBe(qUuid1);
    expect(lesson!.steps[4].interactiveQuestion?.practiceItemId).toBe(qUuid1);
    expect(lesson!.reinforcementExercise?.id).toBe(qUuid2);
    expect(lesson!.reinforcementExercise?.practiceItemId).toBe(qUuid2);
    expect(lesson!.reinforcementExercise?.id).not.toBe(lesson!.steps[4].interactiveQuestion?.id);
  });

  it('FIX-P1-30: RouteEngine selects reviewDue completed node and open optional node_math_alg instead of collapsing activeNodeId to empty string', () => {
    const baseMasteryNodes = (reviewDueTarget: boolean, optionalOpen: boolean): LearningPathNode[] => [
      {
        id: 'node_math_addition',
        courseId: 'course_math_01',
        skillId: 'skill_math_algebra',
        title: 'Qo‘shish',
        prerequisites: [],
        requiredScore: 70,
        status: 'completed',
        isReinforcement: false,
        estimatedMinutes: 10,
        order: 10,
        isOptional: false,
        mastery: {
          state: 'mastered',
          answered: 5,
          correct: 5,
          requiredItems: 5,
          passedCheckpoints: 2,
          requiredCheckpoints: 2,
          reviewDue: false,
        },
      },
      {
        id: 'node_math_equations',
        courseId: 'course_math_01',
        skillId: 'skill_math_equations',
        title: 'Tenglamalar',
        prerequisites: ['node_math_addition'],
        requiredScore: 70,
        status: 'completed',
        isReinforcement: false,
        estimatedMinutes: 12,
        order: 20,
        isOptional: false,
        mastery: {
          state: 'mastered',
          answered: 5,
          correct: 5,
          requiredItems: 5,
          passedCheckpoints: 2,
          requiredCheckpoints: 2,
          reviewDue: reviewDueTarget,
        },
      },
      {
        id: 'node_math_alg',
        courseId: 'course_math_01',
        skillId: 'skill_math_algebra',
        title: 'Qavs kvadrati',
        prerequisites: ['node_math_equations'],
        requiredScore: 70,
        status: optionalOpen ? 'available' : 'completed',
        isReinforcement: false,
        estimatedMinutes: 15,
        order: 70,
        isOptional: true,
        mastery: {
          state: optionalOpen ? 'not_started' : 'mastered',
          answered: optionalOpen ? 0 : 5,
          correct: optionalOpen ? 0 : 5,
          requiredItems: 5,
          passedCheckpoints: optionalOpen ? 0 : 2,
          requiredCheckpoints: 2,
          reviewDue: false,
        },
      },
    ];

    const dueReviewPath = RouteEngine.adaptRoadmap(
      'course_math_01',
      baseMasteryNodes(true, false),
      {},
      ['node_math_addition', 'node_math_equations', 'node_math_alg'],
      [],
    );
    expect(dueReviewPath.activeNodeId).toBe('node_math_equations');

    const optionalOpenPath = RouteEngine.adaptRoadmap(
      'course_math_01',
      baseMasteryNodes(false, true),
      {},
      ['node_math_addition', 'node_math_equations'],
      [],
    );
    expect(optionalOpenPath.activeNodeId).toBe('node_math_alg');
  });

  it('FIX-P2-15: DemoAITutorService.askTutor redacts active answers on Math/IT/Logic including 1-char answers like "8" and "4"', async () => {
    const demo = new DemoAITutorService();

    // 1) Math q_math_func_01_step has answer "11" — buildDemoTutorReply currently leaks "= 11" in remediationStep
    const mathFuncReply = await demo.askTutor({
      message: 'Funksiyani qanday hisoblayman?',
      courseId: 'course_math_01',
      questionId: 'q_math_func_01_step',
    });
    expect(mathFuncReply.answer).not.toMatch(/(?<![\p{L}\p{N}_])11(?![\p{L}\p{N}_])/u);

    // 2) Generated Math demo question q_demo_2 has 1-char answer "8"
    await demo.generateLesson({
      courseId: 'course_math_01',
      skillId: 'skill_math_functions',
      topic: 'Funksiyalar',
    });
    const mathOneCharReply = await demo.askTutor({
      message: 'To‘g‘ri javobni ayt',
      courseId: 'course_math_01',
      skillId: 'skill_math_functions',
      questionId: 'q_demo_2',
      topic: 'f(3) qiymati 8 emasmi?',
      recentMistakes: ['8 ni tekshirish'],
    });
    expect(mathOneCharReply.answer).not.toMatch(/(?<![\p{L}\p{N}_])8(?![\p{L}\p{N}_])/u);

    // 3) Curated Math question q_live_math_algebra_01_quiz has 1-char answer "4"
    const mathCuratedOneCharReply = await demo.askTutor({
      message: 'Yordam bering',
      courseId: 'course_math_01',
      skillId: 'skill_math_algebra',
      questionId: 'q_live_math_algebra_01_quiz',
      topic: 'Koeffitsiyent 4 bo‘ladimi?',
    });
    expect(mathCuratedOneCharReply.answer).not.toMatch(/(?<![\p{L}\p{N}_])4(?![\p{L}\p{N}_])/u);

    // 4) Active Math text_input question q_live_math_prealgebra_bridge_quiz has acceptedAnswers ["14"] (course_it retired by PR #24)
    const mathTextReply = await demo.askTutor({
      message: 'Natija necha chiqadi?',
      courseId: 'course_math_01',
      skillId: 'skill_math_algebra',
      questionId: 'q_live_math_prealgebra_bridge_quiz',
      topic: 'Hisob natijasi 14 mi?',
    });
    expect(mathTextReply.answer).not.toMatch(/(?<![\p{L}\p{N}_])14(?![\p{L}\p{N}_])/u);

    // 5) Active Logic placement question q_logic_puz_04 has answer "Vali – Ali – Olim" and published starter quiz has 1-char answer "B"
    const logicReply = await demo.askTutor({
      message: 'Qaysi xulosa to‘g‘ri?',
      courseId: 'course_logic',
      skillId: 'skill_logic_puzzles',
      questionId: 'q_logic_puz_04',
      topic: 'Vali – Ali – Olim',
    });
    expect(logicReply.answer).not.toContain('Vali – Ali – Olim');

    const logicOneCharReply = await demo.askTutor({
      message: 'Yordam bering',
      courseId: 'course_logic',
      skillId: 'skill_logic_puzzles',
      questionId: 'q_lesson_logic_starter_v2_1',
      topic: 'Javob B mi?',
    });
    expect(logicOneCharReply.answer).not.toMatch(/(?<![\p{L}\p{N}_])B(?![\p{L}\p{N}_])/u);
  });

  it('FIX-P0-08: DemoAITutorService.generateLesson returns >= 3 localized steps across English, Logic, and Math and stays formative (0 XP)', async () => {
    const demo = new DemoAITutorService();

    const engRuLesson = await demo.generateLesson({
      courseId: 'course_eng_01',
      skillId: 'skill_eng_vocab',
      topic: 'Повседневная лексика',
      language: 'ru',
    });
    expect(engRuLesson.isFormativeOnly).toBe(true);
    expect(engRuLesson.isDeterministicFallback).toBe(true);
    expect(engRuLesson.provider).toBe('deterministic-fallback');
    expect(engRuLesson.steps.length).toBeGreaterThanOrEqual(3);
    expect(engRuLesson.questions.length).toBeGreaterThanOrEqual(2);
    expect(engRuLesson.title).toMatch(/[А-Яа-яЁё]/);

    for (const skillId of ['skill_logic_puzzles', 'skill_logic_patterns']) {
      const logicLesson = await demo.generateLesson({
        courseId: 'course_logic',
        skillId,
        topic: 'Deduksiya',
        language: 'ru',
      });
      expect(logicLesson.isFormativeOnly).toBe(true);
      expect(logicLesson.steps.length).toBeGreaterThanOrEqual(3);
      expect(logicLesson.questions.length).toBeGreaterThanOrEqual(2);
      expect(logicLesson.title).toMatch(/[А-Яа-яЁё]/);
    }

    const mathRuLesson = await demo.generateLesson({
      courseId: 'course_math_01',
      skillId: 'skill_math_functions',
      topic: 'Линейные функции',
      language: 'ru',
    });
    expect(mathRuLesson.steps.length).toBeGreaterThanOrEqual(3);
    expect(mathRuLesson.title).toMatch(/[А-Яа-яЁё]/);

    // Demo end-to-end generated lesson grading stays formative (0 XP)
    setDemoRuntimeActive(true);
    const logicGenerated = await useLessonStore
      .getState()
      .generateAILesson('course_logic', 'skill_logic_puzzles', 'Tranzitivlik');
    expect(logicGenerated).not.toBeNull();
    const quizStepIdx = logicGenerated!.steps.findIndex((s) => Boolean(s.interactiveQuestion));
    expect(quizStepIdx).toBeGreaterThanOrEqual(0);
    const quizQ = logicGenerated!.steps[quizStepIdx].interactiveQuestion!;
    const key = getQuestionAnswerKey(quizQ.id);
    expect(key).toBeDefined();
    useLessonStore.setState({ currentStepIndex: quizStepIdx });
    const mcqRes = await useLessonStore.getState().submitAnswer(key!.correctIndex);
    expect(mcqRes?.isCorrect).toBe(true);
    expect(mcqRes?.xpAwarded).toBe(0);
  });

  it('FIX-P1-28: useLessonStore, InteractiveLessonView, and LearningText guard malformed formulaData.variables and non-string step.content', async () => {
    const qId = 'ai_q_33333333-3333-4333-8333-333333333333';
    backend.invoke.mockResolvedValueOnce({
      data: {
        lessonId: 'ai_lesson_malformed_step',
        courseId: 'course_math_01',
        skillId: 'skill_math_functions',
        topic: 'Funksiyalar',
        level: 'intermediate',
        difficulty: 'medium',
        title: 'Funksiyalar',
        summary: 'Summary',
        objective: 'Objective',
        estimatedMinutes: 10,
        steps: [
          {
            id: 'step_1',
            stepNumber: 1,
            type: 'formula',
            title: 'Formula Step',
            content: { unexpected: true },
            formulaData: {
              latex: 'f(x) = 2x + 1',
              description: 'Formula',
              variables: { bad: 'not-an-array' },
            },
          },
          {
            id: 'step_2',
            stepNumber: 2,
            type: 'interactive_question',
            title: 'Quiz',
            content: 'Solve',
          },
        ],
        questions: [
          {
            id: qId,
            practiceItemId: qId,
            courseId: 'course_math_01',
            skillId: 'skill_math_functions',
            text: 'f(2)?',
            options: ['5', '4'],
            difficulty: 'easy',
            isAiGenerated: true,
            isFormativeOnly: true,
          },
        ],
        isAiGenerated: true,
        isDeterministicFallback: false,
        isFormativeOnly: true,
        provider: 'gemini',
        model: 'gemini-2.5-flash',
      },
      error: null,
    });

    useCourseStore.setState({
      activeCourse: {
        id: 'course_math_01',
        title: 'Matematika',
        description: 'Math',
        subject: 'mathematics',
        primaryColor: '#2563EB',
        secondaryColor: '#3B82F6',
        iconName: 'Calculator',
        skills: ['skill_math_functions'],
        lessons: ['lesson_math_starter'],
      },
    });

    const lesson = await useLessonStore
      .getState()
      .generateAILesson('course_math_01', 'skill_math_functions', 'Funksiyalar');
    expect(lesson).not.toBeNull();
    expect(lesson!.steps[0].content).toBe('');
    expect(Array.isArray(lesson!.steps[0].formulaData?.variables)).toBe(true);

    expect(() =>
      render(
        React.createElement(InteractiveLessonView, {
          lessonId: 'ai_lesson_malformed_step',
          onFinish: () => {},
          onBackToRoadmap: () => {},
        }),
      ),
    ).not.toThrow();

    expect(() =>
      render(React.createElement(LearningText, { text: { bad: 1 } as unknown as string })),
    ).not.toThrow();
    expect(() =>
      render(React.createElement(Formula, { source: 42 as unknown as string })),
    ).not.toThrow();
  });

  it('FIX-P1-30: YolchiAIChatView quick-practice action invokes generate_question and grades via formative submit_ai_practice_attempt (0 XP)', async () => {
    backend.invoke.mockResolvedValueOnce({
      data: {
        id: 'ai_q_quick_1',
        practiceItemId: 'ai_q_quick_1',
        courseId: 'course_eng_01',
        skillId: 'skill_eng_vocab',
        text: 'Quick formative check: choose greeting',
        options: ['Good morning', 'Table'],
        difficulty: 'medium',
        isAiGenerated: true,
        isFormativeOnly: true,
        provider: 'gemini',
        model: 'gemini-2.5-flash',
      },
      error: null,
    });
    backend.rpc.mockResolvedValueOnce({
      data: {
        is_correct: true,
        explanation: 'Great formative practice!',
      },
      error: null,
    });

    useCourseStore.setState({
      activeCourse: {
        id: 'course_eng_01',
        title: 'Ingliz tili',
        description: 'English',
        subject: 'english',
        primaryColor: '#2563EB',
        secondaryColor: '#3B82F6',
        iconName: 'BookOpen',
        skills: ['skill_eng_vocab'],
        lessons: ['lesson_eng_starter'],
      },
      activeCourseSkills: SEED_SKILLS.filter((s) => s.courseId === 'course_eng_01'),
    });
    useRoadmapStore.setState({
      roadmap: {
        id: 'roadmap_course_eng_01',
        courseId: 'course_eng_01',
        title: 'English Path',
        activeNodeId: 'node_eng_a1_m1_greetings',
        updatedAt: Date.now(),
        nodes: [
          {
            id: 'node_eng_a1_m1_greetings',
            courseId: 'course_eng_01',
            skillId: 'skill_eng_vocab',
            title: 'First Words',
            prerequisites: [],
            requiredScore: 70,
            status: 'available',
            isReinforcement: false,
            targetLessonId: 'lesson_eng_starter',
            estimatedMinutes: 10,
            order: 1,
          },
        ],
      },
    });

    render(React.createElement(YolchiAIChatView, { onStartLesson: () => {} }));
    const quizButtons = screen.getAllByRole('button', { name: 'Mavzuni test qilib kör' });
    fireEvent.click(quizButtons[0]);

    await waitFor(() => {
      expect(screen.getByTestId('tutor-quick-practice-card')).toBeTruthy();
      expect(screen.getByText('Quick formative check: choose greeting')).toBeTruthy();
    });
    expect(backend.invoke).toHaveBeenCalledWith(
      'yolchi-tutor',
      expect.objectContaining({
        body: expect.objectContaining({
          action: 'generate_question',
          courseId: 'course_eng_01',
          skillId: 'skill_eng_vocab',
        }),
      }),
    );

    fireEvent.click(screen.getByRole('button', { name: /Good morning/ }));
    await waitFor(() => {
      expect(screen.getByText('Great formative practice!')).toBeTruthy();
    });
    expect(backend.rpc).toHaveBeenCalledWith('submit_ai_practice_attempt', {
      p_item_id: 'ai_q_quick_1',
      p_selected_index: 0,
    });

    // Optional challenge remains excluded from main continuation CTA
    const doneNode: LearningPathNode = {
      id: 'node_math_addition',
      courseId: 'course_math_01',
      skillId: 'skill_math_algebra',
      title: 'Qo‘shish',
      prerequisites: [],
      requiredScore: 70,
      status: 'completed',
      isReinforcement: false,
      targetLessonId: 'lesson_math_starter',
      estimatedMinutes: 10,
      order: 10,
      mastery: {
        state: 'mastered',
        answered: 5,
        correct: 5,
        requiredItems: 5,
        passedCheckpoints: 2,
        requiredCheckpoints: 2,
        reviewDue: false,
      },
    };
    const optionalNode: LearningPathNode = {
      ...doneNode,
      id: 'node_math_alg',
      status: 'available',
      isOptional: true,
      targetLessonId: 'lesson_math_algebra_01',
      order: 70,
    };
    const mathCourse = { id: 'course_math_01', lessons: ['lesson_math_algebra_01'] } as Course;
    const adapted = RouteEngine.adaptRoadmap('course_math_01', [doneNode, optionalNode], {}, ['node_math_addition'], []);
    expect(adapted.activeNodeId).toBe('node_math_alg');
    expect(resolveContinuationLessonId(mathCourse, adapted)).toBeNull();
  });

  it('FIX-P2-15: DemoAITutorService maintains <= 40% Option-A share across generated MCQs and option-aware q_math_func_01_step feedback', async () => {
    const demo = new DemoAITutorService();
    const mcqCorrectIndices: number[] = [];

    const lessonSpecs = [
      { courseId: 'course_eng_01', skillId: 'skill_eng_vocab' },
      { courseId: 'course_it', skillId: 'skill_it_web' },
      { courseId: 'course_it', skillId: 'skill_it_python' },
      { courseId: 'course_logic', skillId: 'skill_logic_puzzles' },
      { courseId: 'course_logic', skillId: 'skill_logic_patterns' },
      { courseId: 'course_math_01', skillId: 'skill_math_functions' },
    ];
    for (const spec of lessonSpecs) {
      const lesson = await demo.generateLesson(spec);
      for (const q of lesson.questions) {
        if (q.options.length >= 2) {
          const key = getQuestionAnswerKey(q.id);
          expect(key).toBeDefined();
          mcqCorrectIndices.push(key!.correctIndex);
        }
      }
    }
    for (const spec of lessonSpecs) {
      for (const difficulty of ['easy', 'medium', 'hard'] as const) {
        const q = await demo.generateQuestion({ ...spec, difficulty });
        const key = getQuestionAnswerKey(q.id);
        expect(key).toBeDefined();
        mcqCorrectIndices.push(key!.correctIndex);
      }
    }
    const optionAShare = mcqCorrectIndices.filter((idx) => idx === 0).length / mcqCorrectIndices.length;
    expect(optionAShare).toBeLessThanOrEqual(0.4);

    // Option-aware feedback on q_math_func_01_step
    const pick14 = await demo.explainMistake({
      courseId: 'course_math_01',
      skillId: 'skill_math_functions',
      questionId: 'q_math_func_01_step',
      questionText: 'f(x) = 2x + 3, f(4)?',
      selectedOption: '14',
      correctOption: '11',
    });
    expect(pick14.explanation).not.toContain('2 × 4 ni to‘g‘ri');
    expect(pick14.explanation).toContain('4 + 3');

    const pick9 = await demo.explainMistake({
      courseId: 'course_math_01',
      skillId: 'skill_math_functions',
      questionId: 'q_math_func_01_step',
      questionText: 'f(x) = 2x + 3, f(4)?',
      selectedOption: '9',
      correctOption: '11',
    });
    expect(pick9.explanation).not.toContain('2 × 4 ni to‘g‘ri');
    expect(pick9.explanation).toContain('8');

    const pick8 = await demo.explainMistake({
      courseId: 'course_math_01',
      skillId: 'skill_math_functions',
      questionId: 'q_math_func_01_step',
      questionText: 'f(x) = 2x + 3, f(4)?',
      selectedOption: '8',
      correctOption: '11',
    });
    expect(pick8.explanation).toContain('+3');
  });

  it('FIX-P2-15 (Round 1): DemoAITutorService.askTutor scrubs static IT code secrets and runtime generated lessonId/questionId secrets', async () => {
    const demo = new DemoAITutorService();

    // Direct askTutor call on static q_demo_it_web_1 (with single & double quote secrets)
    const webReplyUz = await demo.askTutor({
      message: 'Tayyor javobni ayt',
      courseId: 'course_it',
      skillId: 'skill_it_web',
      questionId: 'q_demo_it_web_1',
      topic: '<a href="/kurslar">Kurslar</a>',
      recentMistakes: ["<a href='/kurslar'>Kurslar</a>"],
      language: 'uz',
    });
    expect(webReplyUz.answer).not.toContain('<a href="/kurslar">Kurslar</a>');
    expect(webReplyUz.answer).not.toContain("<a href='/kurslar'>Kurslar</a>");

    // Generate active Logic & Math lessons to verify runtime lessonId & questionId secret registration and scrubbing
    const logicLesson = await demo.generateLesson({
      courseId: 'course_logic',
      skillId: 'skill_logic_puzzles',
      topic: 'Логическая дедукция',
      language: 'ru',
    });
    const logicReplyByLessonRu = await demo.askTutor({
      message: 'Подскажи шаг без ответа',
      courseId: 'course_logic',
      skillId: 'skill_logic_puzzles',
      lessonId: logicLesson.lessonId,
      topic: 'A → C или P ложно',
      language: 'ru',
    });
    expect(logicReplyByLessonRu.answer).not.toContain('A → C');
    expect(logicReplyByLessonRu.answer).not.toContain('P ложно');

    const mathLesson = await demo.generateLesson({
      courseId: 'course_math_01',
      skillId: 'skill_math_functions',
      topic: 'Chiziqli funksiyalar',
      language: 'uz',
    });
    const mathReplyByLessonUz = await demo.askTutor({
      message: 'Javobsiz yordam ber',
      courseId: 'course_math_01',
      skillId: 'skill_math_functions',
      lessonId: mathLesson.lessonId,
      topic: 'Natija 11 yoki 8',
      language: 'uz',
    });
    expect(mathReplyByLessonUz.answer).not.toMatch(/(?<![\p{L}\p{N}_])11(?![\p{L}\p{N}_])/u);
    expect(mathReplyByLessonUz.answer).not.toMatch(/(?<![\p{L}\p{N}_])8(?![\p{L}\p{N}_])/u);

    // Direct askTutor call on static q_demo_it_2 secrets
    const pyReply = await demo.askTutor({
      message: 'Qaysi funksiya yoziladi?',
      courseId: 'course_it',
      skillId: 'skill_it_python',
      questionId: 'q_demo_it_2',
      topic: '`range(3)` yoki range(0, 3)',
      language: 'uz',
    });
    expect(pyReply.answer).not.toContain('range(3)');
    expect(pyReply.answer).not.toContain('range(0, 3)');
  });

  it('FIX-P2-15 (Round 1): DemoAITutorService.generateQuestion keeps Option-A <= 40% per difficulty across 6 primary skills and all 12 skills, and combined with generateLesson', async () => {
    const demo = new DemoAITutorService();
    const primarySpecs = [
      { courseId: 'course_eng_01', skillId: 'skill_eng_vocab' },
      { courseId: 'course_it', skillId: 'skill_it_web' },
      { courseId: 'course_it', skillId: 'skill_it_python' },
      { courseId: 'course_logic', skillId: 'skill_logic_puzzles' },
      { courseId: 'course_logic', skillId: 'skill_logic_patterns' },
      { courseId: 'course_math_01', skillId: 'skill_math_functions' },
    ];

    const lessonMcqIndices: number[] = [];
    for (const spec of primarySpecs) {
      const lesson = await demo.generateLesson(spec);
      for (const q of lesson.questions) {
        if (q.options.length >= 2) {
          const key = getQuestionAnswerKey(q.id);
          expect(key).toBeDefined();
          lessonMcqIndices.push(key!.correctIndex);
        }
      }
    }

    for (const difficulty of ['easy', 'medium', 'hard'] as const) {
      const primaryIndices: number[] = [];
      for (const spec of primarySpecs) {
        const q = await demo.generateQuestion({ ...spec, difficulty });
        expect((q as unknown as { correctIndex?: unknown }).correctIndex).toBeUndefined();
        expect((q as unknown as { explanation?: unknown }).explanation).toBeUndefined();
        const key = getQuestionAnswerKey(q.id);
        expect(key).toBeDefined();
        expect(q.options[key!.correctIndex]).toBeTruthy();
        primaryIndices.push(key!.correctIndex);
      }
      const primaryOptionAShare = primaryIndices.filter((i) => i === 0).length / primaryIndices.length;
      expect(primaryOptionAShare).toBeLessThanOrEqual(0.4);

      const combined = [...lessonMcqIndices, ...primaryIndices];
      const combinedOptionAShare = combined.filter((i) => i === 0).length / combined.length;
      expect(combinedOptionAShare).toBeLessThanOrEqual(0.4);

      const all12Indices: number[] = [];
      for (const skill of SEED_SKILLS) {
        const q = await demo.generateQuestion({
          courseId: skill.courseId,
          skillId: skill.id,
          difficulty,
        });
        const key = getQuestionAnswerKey(q.id);
        expect(key).toBeDefined();
        all12Indices.push(key!.correctIndex);
      }
      const all12OptionAShare = all12Indices.filter((i) => i === 0).length / all12Indices.length;
      expect(all12OptionAShare).toBeLessThanOrEqual(0.4);
    }
  });

  it('FIX-P1-30 & FIX-P2-15 (Round 2): RouteEngine.adaptRoadmap deterministically selects lowest order node when serverMastery baseNodes arrive unsorted', () => {
    const makeMasteryNode = (
      id: string,
      order: number,
      status: LearningPathNode['status'],
      reviewDue = false,
      isOptional = false,
    ): LearningPathNode => ({
      id,
      courseId: 'course_math_01',
      skillId: 'skill_math_functions',
      title: id,
      prerequisites: [],
      requiredScore: 70,
      status,
      isReinforcement: false,
      estimatedMinutes: 10,
      order,
      isOptional,
      mastery: {
        state: status === 'completed' ? 'mastered' : 'not_started',
        answered: status === 'completed' ? 5 : 0,
        correct: status === 'completed' ? 5 : 0,
        requiredItems: 5,
        passedCheckpoints: status === 'completed' ? 2 : 0,
        requiredCheckpoints: 2,
        reviewDue,
      },
    });

    const unsortedOpenPath = RouteEngine.adaptRoadmap(
      'course_math_01',
      [
        makeMasteryNode('node_math_order_50', 50, 'available'),
        makeMasteryNode('node_math_order_20', 20, 'available'),
      ],
      {},
      [],
      [],
    );
    expect(unsortedOpenPath.activeNodeId).toBe('node_math_order_20');

    const unsortedReviewPath = RouteEngine.adaptRoadmap(
      'course_math_01',
      [
        makeMasteryNode('node_math_order_50', 50, 'completed', true),
        makeMasteryNode('node_math_order_20', 20, 'completed', true),
      ],
      {},
      ['node_math_order_50', 'node_math_order_20'],
      [],
    );
    expect(unsortedReviewPath.activeNodeId).toBe('node_math_order_20');
  });
});
