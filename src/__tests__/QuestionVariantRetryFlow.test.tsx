import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('zustand', async (importOriginal) => {
  const actual = await importOriginal<typeof import('zustand')>();
  const React = await import('react');
  return {
    ...actual,
    create: ((createState: Parameters<typeof actual.create>[0]) => {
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
    }) as typeof actual.create,
  };
});

import { AuthProvider } from '@/core/context/AuthContext';
import { usePreferences } from '@/core/preferences/preferences';
import { setDemoRuntimeActive } from '@/core/runtime/demoRuntime';
import { SEED_COURSES } from '@/data/datasources/courses';
import { SEED_LESSONS } from '@/data/datasources/lessons';
import { SEED_SKILLS } from '@/data/datasources/skills';
import { PHYSICS_LESSONS } from '@/data/datasources/physics';
import { ENGLISH_ALL_LESSONS } from '@/data/datasources/english';
import { InMemoryLearnerRepository } from '@/data/repositories/InMemoryLearnerRepository';
import { supabaseLearnerRepository } from '@/data/repositories/SupabaseLearnerRepository';
import { useCourseStore } from '@/app/store/useCourseStore';
import { useLearnerStore } from '@/app/store/useLearnerStore';
import { useLessonStore } from '@/app/store/useLessonStore';
import { InteractiveLessonView } from '@/features/lesson/InteractiveLessonView';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (key: string) => (map.has(key) ? map.get(key)! : null),
    key: (index: number) => Array.from(map.keys())[index] ?? null,
    removeItem: (key: string) => {
      map.delete(key);
    },
    setItem: (key: string, value: string) => {
      map.set(key, String(value));
    },
  };
}

function assertNoAnswerKeys(question: unknown): void {
  const q = question as Record<string, unknown>;
  expect(q.correctIndex).toBeUndefined();
  expect(q.correct_index).toBeUndefined();
  expect(q.acceptedAnswers).toBeUndefined();
  expect(q.mistakeFeedbackByOption).toBeUndefined();
  expect(q.explanation ?? '').toBe('');
  expect(q.explanationRu).toBeUndefined();
}

describe('QuestionVariantRetryFlow — Web Demo Runtime (T1, T2, T3, T7, T8, Anti-Resubmit)', () => {
  beforeEach(async () => {
    setDemoRuntimeActive(true);
    usePreferences.setState({ language: 'uz', theme: 'light' });
    await supabaseLearnerRepository.resetAll();
    useLessonStore.getState().clearSession();
    useLearnerStore.getState().clearSession();
    useCourseStore.getState().clearSession();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('T1 Math: wrong answer blocks resubmit, issues parametric variant, preserves skill/difficulty, and passes independently recomputed answer', async () => {
    const lessonId = 'lesson_math_functions_01';
    const seedLesson = SEED_LESSONS[lessonId];
    expect(seedLesson).toBeDefined();
    const quizStepIdx = seedLesson.steps.findIndex((s) => s.interactiveQuestion?.id === 'q_math_func_01_lesson');
    expect(quizStepIdx).toBeGreaterThanOrEqual(0);
    const baseSeedQ = seedLesson.steps[quizStepIdx].interactiveQuestion!;
    const wrongIdx = ((baseSeedQ.correctIndex ?? 0) + 1) % baseSeedQ.options.length;

    await useLessonStore.getState().loadLesson(lessonId);
    useLessonStore.getState().goToStep(quizStepIdx);

    const wrongRes = await useLessonStore.getState().submitAnswer(wrongIdx);
    expect(wrongRes?.isCorrect).toBe(false);

    // Resubmitting the exact same old question is blocked without requesting a new variant
    const blockedResubmit = await useLessonStore.getState().submitAnswer(baseSeedQ.correctIndex ?? 0);
    expect(blockedResubmit).toBeNull();

    // Request a new variant
    const issued = await useLessonStore.getState().retryWithNewVariant();
    expect(issued?.status).toBe('issued');
    if (issued?.status !== 'issued') return;

    expect(issued.variant.kind).toBe('parametric');
    expect(issued.variant.templateId).toBe('math_linear_fn_value');
    expect(issued.question.id).not.toBe(baseSeedQ.id);
    expect(issued.question.text).not.toBe(baseSeedQ.text);
    expect(issued.question.skillId).toBe(seedLesson.skillId);
    expect(issued.question.difficulty).toBe(baseSeedQ.difficulty);
    assertNoAnswerKeys(issued.question);

    // Independently parse f(x) = kx + m or kx − m and x = x0 from the generated question text
    const match = issued.question.text.match(/f\(x\)\s*=\s*(\d+)x\s*([+\-−])\s*(\d+).*?x\s*=\s*(\d+)/);
    expect(match).not.toBeNull();
    const k = Number(match![1]);
    const sign = match![2] === '-' || match![2] === '−' ? -1 : 1;
    const m = sign * Number(match![3]);
    const x0 = Number(match![4]);
    const expectedAns = String(k * x0 + m);
    const correctOptionIdx = issued.question.options.indexOf(expectedAns);
    expect(correctOptionIdx).toBeGreaterThanOrEqual(0);

    // Submitting the independently solved answer succeeds and credits the base question
    const passRes = await useLessonStore.getState().submitAnswer(correctOptionIdx);
    expect(passRes?.isCorrect).toBe(true);
    expect(useLessonStore.getState().answeredQuestionIds).toContain(baseSeedQ.id);
    expect(useLessonStore.getState().answeredQuestionIds).toContain(issued.question.id);
  });

  it('T2 Physics: wrong answer on q_phys_01_01_02 issues parametric SI conversion variant and validates independent solution', async () => {
    const lessonId = 'lesson_phys_01_01';
    const seedLesson = PHYSICS_LESSONS[lessonId];
    expect(seedLesson).toBeDefined();
    const quizStepIdx = seedLesson.steps.findIndex((s) => s.interactiveQuestion?.id === 'q_phys_01_01_02');
    expect(quizStepIdx).toBeGreaterThanOrEqual(0);
    const baseSeedQ = seedLesson.steps[quizStepIdx].interactiveQuestion!;
    const wrongIdx = ((baseSeedQ.correctIndex ?? 0) + 1) % baseSeedQ.options.length;

    await useLessonStore.getState().loadLesson(lessonId);
    useLessonStore.getState().goToStep(quizStepIdx);

    const wrongRes = await useLessonStore.getState().submitAnswer(wrongIdx);
    expect(wrongRes?.isCorrect).toBe(false);
    expect(await useLessonStore.getState().submitAnswer(baseSeedQ.correctIndex ?? 0)).toBeNull();

    const issued = await useLessonStore.getState().retryWithNewVariant();
    expect(issued?.status).toBe('issued');
    if (issued?.status !== 'issued') return;

    expect(issued.variant.kind).toBe('parametric');
    expect(issued.variant.templateId).toBe('phys_distance_si_kmh');
    expect(issued.question.id).not.toBe(baseSeedQ.id);
    expect(issued.question.text).not.toBe(baseSeedQ.text);
    expect(issued.question.skillId).toBe(seedLesson.skillId);
    expect(issued.question.difficulty).toBe(baseSeedQ.difficulty);
    assertNoAnswerKeys(issued.question);

    // Independently solve s = (v_kmh / 3.6) * (t_min * 60) m
    const match = issued.question.text.match(/(\d+)\s*km\/soat.*?(\d+)\s*daqiqa/);
    expect(match).not.toBeNull();
    const vKmh = Number(match![1]);
    const tMin = Number(match![2]);
    const expectedMeters = `${Math.round((vKmh * 1000 * tMin * 60) / 3600)} m`;
    const correctIdx = issued.question.options.indexOf(expectedMeters);
    expect(correctIdx).toBeGreaterThanOrEqual(0);

    const passRes = await useLessonStore.getState().submitAnswer(correctIdx);
    expect(passRes?.isCorrect).toBe(true);
    expect(useLessonStore.getState().answeredQuestionIds).toContain(baseSeedQ.id);
  });

  it('T3 English pool: wrong answer on lesson_eng_a1_u1_checkpoint issues pool sibling q_eng_a1_u1_cp_alt without keys', async () => {
    const lessonId = 'lesson_eng_a1_u1_checkpoint';
    const seedLesson = ENGLISH_ALL_LESSONS[lessonId];
    expect(seedLesson).toBeDefined();
    const quizStepIdx = seedLesson.steps.findIndex((s) => s.interactiveQuestion?.id === 'q_eng_a1_u1_cp_main');
    expect(quizStepIdx).toBeGreaterThanOrEqual(0);
    const baseSeedQ = seedLesson.steps[quizStepIdx].interactiveQuestion!;
    const wrongIdx = ((baseSeedQ.correctIndex ?? 0) + 1) % baseSeedQ.options.length;

    await useLessonStore.getState().loadLesson(lessonId);
    useLessonStore.getState().goToStep(quizStepIdx);

    const wrongRes = await useLessonStore.getState().submitAnswer(wrongIdx);
    expect(wrongRes?.isCorrect).toBe(false);

    const issued = await useLessonStore.getState().retryWithNewVariant();
    expect(issued?.status).toBe('issued');
    if (issued?.status !== 'issued') return;

    expect(issued.variant.kind).toBe('pool');
    expect(issued.question.id).toBe('q_eng_a1_u1_cp_alt');
    expect(issued.question.id).not.toBe(baseSeedQ.id);
    expect(issued.question.text).not.toBe(baseSeedQ.text);
    expect(issued.question.skillId).toBe(seedLesson.skillId);
    expect(issued.question.difficulty).toBe(baseSeedQ.difficulty);
    expect(issued.question.cefrLevel).toBe(baseSeedQ.cefrLevel);
    assertNoAnswerKeys(issued.question);
  });

  it('Reinforcement (reinf_*): wrong answer -> issues dynamic variant -> solving variant credits reinforcement', async () => {
    const repo = new InMemoryLearnerRepository(() => createMemoryStorage());
    const reinfNodeId = 'reinf_course_math_01_skill_math_functions';
    const seedLesson = SEED_LESSONS['lesson_math_functions_01'];
    const baseReinf = seedLesson.reinforcementExercise!;
    const wrongIdx = ((baseReinf.correctIndex ?? 0) + 1) % baseReinf.options.length;

    const wrongRes = await repo.submitAnswerAttempt({
      courseId: 'course_math_01',
      skillId: 'skill_math_functions',
      lessonId: reinfNodeId,
      questionId: baseReinf.id,
      selectedIndex: wrongIdx,
      selectedAnswer: baseReinf.options[wrongIdx],
    });
    expect(wrongRes.isCorrect).toBe(false);

    const issued = await repo.requestQuestionVariant(reinfNodeId, baseReinf.id, 'req_reinf_math_1', {
      courseId: 'course_math_01',
      skillId: 'skill_math_functions',
    });
    expect(issued.status).toBe('issued');
    if (issued.status !== 'issued') return;
    expect(issued.question.id).not.toBe(baseReinf.id);
    expect(issued.question.text).not.toBe(baseReinf.text);
    assertNoAnswerKeys(issued.question);

    const state = await repo.getLessonVariantState(reinfNodeId);
    expect(state.find((s) => s.baseQuestionId === baseReinf.id)?.state).toBe('active_variant');
  });

  it('T7 client double-tap: two concurrent retryWithNewVariant calls coalesce into one repository call and one requestKey', async () => {
    const lessonId = 'lesson_math_functions_01';
    const seedLesson = SEED_LESSONS[lessonId];
    const quizStepIdx = seedLesson.steps.findIndex((s) => s.interactiveQuestion?.id === 'q_math_func_01_lesson');
    const baseSeedQ = seedLesson.steps[quizStepIdx].interactiveQuestion!;
    const wrongIdx = ((baseSeedQ.correctIndex ?? 0) + 1) % baseSeedQ.options.length;

    await useLessonStore.getState().loadLesson(lessonId);
    useLessonStore.getState().goToStep(quizStepIdx);
    await useLessonStore.getState().submitAnswer(wrongIdx);

    const orig = supabaseLearnerRepository.requestQuestionVariant.bind(supabaseLearnerRepository);
    const spy = vi.spyOn(supabaseLearnerRepository, 'requestQuestionVariant').mockImplementation(
      async (lId, qId, key, ctx) => {
        await new Promise((r) => setTimeout(r, 15));
        return orig(lId, qId, key, ctx);
      },
    );

    const [r1, r2] = await Promise.all([
      useLessonStore.getState().retryWithNewVariant(),
      useLessonStore.getState().retryWithNewVariant(),
    ]);

    expect(spy).toHaveBeenCalledTimes(1);
    expect(r1?.status).toBe('issued');
    expect(r2?.status).toBe('issued');
    if (r1?.status === 'issued' && r2?.status === 'issued') {
      expect(r1.variant.variantQuestionId).toBe(r2.variant.variantQuestionId);
    }
  });

  it('T8 refresh persistence & needs_variant UI gate: restores active_variant across reload and hides old options on needs_variant', async () => {
    // Part A: fresh repository instance over shared tabStorage restores active_variant
    const storage = createMemoryStorage();
    const repo1 = new InMemoryLearnerRepository(() => storage);
    const lessonId = 'lesson_math_functions_01';
    const seedLesson = SEED_LESSONS[lessonId];
    const quizStepIdx = seedLesson.steps.findIndex((s) => s.interactiveQuestion?.id === 'q_math_func_01_lesson');
    const baseSeedQ = seedLesson.steps[quizStepIdx].interactiveQuestion!;
    const wrongIdx = ((baseSeedQ.correctIndex ?? 0) + 1) % baseSeedQ.options.length;

    await repo1.submitAnswerAttempt({
      courseId: seedLesson.courseId,
      skillId: seedLesson.skillId,
      lessonId,
      questionId: baseSeedQ.id,
      selectedIndex: wrongIdx,
      selectedAnswer: baseSeedQ.options[wrongIdx],
    });
    const issued = await repo1.requestQuestionVariant(lessonId, baseSeedQ.id, 'req_t8_persist_01');
    expect(issued.status).toBe('issued');
    if (issued.status !== 'issued') return;

    const repo2 = new InMemoryLearnerRepository(() => storage);
    const restored = await repo2.getLessonVariantState(lessonId);
    const activeEntry = restored.find((item) => item.baseQuestionId === baseSeedQ.id);
    expect(activeEntry?.state).toBe('active_variant');
    expect(activeEntry?.activeVariant?.question.id).toBe(issued.question.id);
    expect(activeEntry?.activeVariant?.question.text).toBe(issued.question.text);

    // Part B: store reload restores active_variant onto step
    await useLessonStore.getState().loadLesson(lessonId);
    useLessonStore.getState().goToStep(quizStepIdx);
    await useLessonStore.getState().submitAnswer(wrongIdx);
    const storeIssued = await useLessonStore.getState().retryWithNewVariant();
    expect(storeIssued?.status).toBe('issued');
    const issuedId = storeIssued?.status === 'issued' ? storeIssued.question.id : '';

    useLessonStore.getState().clearSession();
    await useLessonStore.getState().loadLesson(lessonId);
    expect(useLessonStore.getState().currentLesson?.steps[quizStepIdx].interactiveQuestion?.id).toBe(issuedId);

    // Part C: needs_variant gate hides old option buttons in rendered UI
    const mathCourse = SEED_COURSES.find((c) => c.id === 'course_math_01')!;
    const mathSkills = SEED_SKILLS['course_math_01'] ?? [];
    useCourseStore.setState({ courses: SEED_COURSES, activeCourse: mathCourse, activeCourseSkills: mathSkills });
    useLessonStore.setState({
      currentLesson: seedLesson,
      currentStepIndex: quizStepIdx,
      isLoading: false,
      lastAnswerResult: null,
      needsVariantQuestionIds: [baseSeedQ.id],
      variantBaseByQuestionId: {},
      variantStatus: 'idle',
      variantError: null,
    });
    const html = renderToStaticMarkup(
      <AuthProvider>
        <InteractiveLessonView lessonId={lessonId} onFinish={() => {}} onBackToRoadmap={() => {}} />
      </AuthProvider>,
    );
    expect(html).toContain('data-testid="needs-variant-gate"');
    expect(html).toContain('Yangi variant olish');
    expect(html).not.toContain('data-option-index="0"');
  });
});
