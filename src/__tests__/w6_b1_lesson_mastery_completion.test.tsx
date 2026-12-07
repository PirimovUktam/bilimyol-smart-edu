// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

const backend = vi.hoisted(() => ({
  loadLesson: vi.fn(),
  saveLesson: vi.fn(),
  submitAnswerAttempt: vi.fn(),
  markLessonCompleted: vi.fn(),
  getProfile: vi.fn(),
}));

vi.mock('canvas-confetti', () => ({ default: vi.fn() }));
vi.mock('@/data/repositories/SupabaseLessonRepository', () => ({
  supabaseLessonRepository: {
    getLessonById: backend.loadLesson,
    saveLesson: backend.saveLesson,
  },
}));
vi.mock('@/data/repositories/SupabaseLearnerRepository', () => ({
  supabaseLearnerRepository: {
    submitAnswerAttempt: backend.submitAnswerAttempt,
    markLessonCompleted: backend.markLessonCompleted,
    getProfile: backend.getProfile,
    getCachedProfile: () => null,
    supportsServerReinforcementPersistence: false,
  },
}));

import { InteractiveLessonView } from '@/features/lesson/InteractiveLessonView';
import { AuthProvider } from '@/core/context/AuthContext';
import { AuthContext, type AuthContextType } from '@/core/context/authContextValue';
import { setDemoRuntimeActive } from '@/core/runtime/demoRuntime';
import {
  readPersistedAnsweredQuestionIds,
  readPersistedAttemptedQuestionIds,
  writePersistedAnsweredQuestionIds,
  writePersistedAttemptedQuestionIds,
} from '@/features/lesson/lessonRecoveryStorage';
import { usePreferences } from '@/core/preferences/preferences';
import { useCourseStore } from '@/app/store/useCourseStore';
import { useLearnerStore } from '@/app/store/useLearnerStore';
import { useRoadmapStore } from '@/app/store/useRoadmapStore';
import { useLessonStore } from '@/app/store/useLessonStore';
import { SEED_COURSES } from '@/data/datasources/courses';
import { SEED_SKILLS } from '@/data/datasources/skills';
import type { LearnerProfile } from '@/domain/entities/LearnerProfile';
import type { Lesson, LessonStep } from '@/domain/entities/Lesson';
import type { Question } from '@/domain/entities/Question';

function makeQuestion(id: string, prompt: string, options: string[]): Question {
  return {
    id,
    courseId: 'course_math_01',
    skillId: 'skill_math_addition',
    text: prompt,
    options,
    difficulty: 'easy',
    explanation: '',
  };
}

function makeMasteryLesson(id = 'lesson_math_mastery_80'): Lesson {
  const quizSteps: LessonStep[] = [
    {
      id: `${id}_q1`,
      stepNumber: 2,
      type: 'interactive_question',
      title: 'Mustaqil mashq 1',
      content: 'Savol 1',
      masteryCheckpoint: 'application',
      interactiveQuestion: makeQuestion('q_mastery_1', '4 + 3 = ?', ['7', '1', '12']),
    },
    {
      id: `${id}_q2`,
      stepNumber: 3,
      type: 'interactive_question',
      title: 'Mustaqil mashq 2',
      content: 'Savol 2',
      masteryCheckpoint: 'application',
      interactiveQuestion: makeQuestion('q_mastery_2', '9 - 4 = ?', ['13', '4', '5']),
    },
    {
      id: `${id}_q3`,
      stepNumber: 4,
      type: 'interactive_question',
      title: 'Mustaqil mashq 3',
      content: 'Savol 3',
      masteryCheckpoint: 'application',
      interactiveQuestion: makeQuestion('q_mastery_3', '6 + 2 = ?', ['4', '8', '12']),
    },
    {
      id: `${id}_q4`,
      stepNumber: 5,
      type: 'interactive_question',
      title: 'Eslab qo‘llang 4',
      content: 'Savol 4',
      masteryCheckpoint: 'retrieval',
      interactiveQuestion: makeQuestion('q_mastery_4', '11 - 3 = ?', ['14', '7', '8']),
    },
    {
      id: `${id}_q5`,
      stepNumber: 6,
      type: 'interactive_question',
      title: 'Eslab qo‘llang 5',
      content: 'Savol 5',
      masteryCheckpoint: 'retrieval',
      interactiveQuestion: makeQuestion('q_mastery_5', '5 + 4 = ?', ['9', '1', '10']),
    },
  ];
  return {
    id,
    courseId: 'course_math_01',
    skillId: 'skill_math_addition',
    title: 'Qo‘shish va ayirishdan boshlaymiz',
    summary: 'Math mastery 80% completion contract',
    estimatedMinutes: 8,
    requiresMastery: true,
    steps: [
      {
        id: `${id}_intro`,
        stepNumber: 1,
        type: 'concept',
        title: 'Asosiy tushuncha',
        content: 'Tushuntirish.',
      },
      ...quizSteps,
      {
        id: `${id}_finish`,
        stepNumber: 7,
        type: 'concept',
        title: 'Yakunlash',
        content: 'Natijani saqlang.',
      },
    ],
    reinforcementExercise: makeQuestion('q_mastery_reinf', '2 + 2 = ?', ['4', '5']),
  };
}

function makeStandardLesson(id = 'lesson_non_mastery_strict'): Lesson {
  return {
    id,
    courseId: 'course_math_01',
    skillId: 'skill_math_addition',
    title: 'Standard strict lesson',
    summary: 'Non-mastery lessons require every question to be answered correctly.',
    estimatedMinutes: 5,
    requiresMastery: false,
    steps: [
      {
        id: `${id}_q1`,
        stepNumber: 1,
        type: 'interactive_question',
        title: 'Savol 1',
        content: 'Birinchi savol',
        interactiveQuestion: makeQuestion('q_std_1', '1 + 1 = ?', ['2', '3']),
      },
      {
        id: `${id}_q2`,
        stepNumber: 2,
        type: 'interactive_question',
        title: 'Savol 2',
        content: 'Ikkinchi savol',
        interactiveQuestion: makeQuestion('q_std_2', '2 + 3 = ?', ['5', '6']),
      },
      {
        id: `${id}_finish`,
        stepNumber: 3,
        type: 'concept',
        title: 'Yakunlash',
        content: 'Yakuniy qadam.',
      },
    ],
    reinforcementExercise: makeQuestion('q_std_reinf', '3 + 3 = ?', ['6', '7']),
  };
}

function makeEnglishExitExamLesson(): Lesson {
  const mkEngQ = (id: string, skillId: string, prompt: string, options: string[]): Question => ({
    id,
    courseId: 'course_eng_01',
    skillId,
    text: prompt,
    options,
    difficulty: 'medium',
    explanation: '',
  });
  return {
    id: 'lesson_eng_a1_exit',
    courseId: 'course_eng_01',
    skillId: 'skill_eng_reading',
    skillDomain: 'integrated',
    communicativeFocus: 'exit_assessment',
    title: 'A1 Yakuniy sinov',
    summary: '4-question CEFR A1 exit exam',
    estimatedMinutes: 10,
    requiresMastery: true,
    steps: [
      {
        id: 'lesson_eng_a1_exit_step_1',
        stepNumber: 1,
        type: 'concept',
        title: '1. Tinglash',
        content: 'Suhbatni o‘qing.',
      },
      {
        id: 'lesson_eng_a1_exit_step_2',
        stepNumber: 2,
        type: 'interactive_question',
        title: '2. Tinglab tushunish savoli',
        content: 'Savol 1',
        interactiveQuestion: mkEngQ('q_eng_a1_exit_listen', 'skill_eng_listening', 'When does it close?', ['20:30', '08:30']),
      },
      {
        id: 'lesson_eng_a1_exit_step_3',
        stepNumber: 3,
        type: 'interactive_question',
        title: '3. Grammatika',
        content: 'Savol 2',
        interactiveQuestion: mkEngQ('q_eng_a1_exit_fill', 'skill_eng_grammar', 'The cafe ___ at 9.', ['opens', 'open']),
      },
      {
        id: 'lesson_eng_a1_exit_step_4',
        stepNumber: 4,
        type: 'interactive_question',
        title: '4. Gap tuzish',
        content: 'Savol 3',
        interactiveQuestion: mkEngQ('q_eng_a1_exit_order', 'skill_eng_grammar', 'Order:', ['I drink tea.', 'Tea drink I.']),
      },
      {
        id: 'lesson_eng_a1_exit_step_5',
        stepNumber: 5,
        type: 'interactive_question',
        title: '5. O‘qish',
        content: 'Savol 4',
        interactiveQuestion: mkEngQ('q_eng_a1_exit_read', 'skill_eng_reading', 'Free tea?', ['Yes', 'No']),
      },
    ],
    reinforcementExercise: mkEngQ('q_eng_a1_exit_reinf', 'skill_eng_reading', 'Hello?', ['Hi', 'Bye']),
  };
}

function makeSignedInAuthContext(accountId: string, isDemoMode = false): AuthContextType {
  return {
    user: null,
    session: null,
    profile: {
      id: accountId,
      firstName: 'Sinovchi',
      lastName: 'Oquvchi',
      email: 'sinovchi@example.test',
      role: 'student',
    },
    isLoading: false,
    isDemoMode,
    isPasswordRecovery: false,
    signIn: vi.fn(async () => ({ error: null })),
    signUp: vi.fn(async () => ({ error: null })),
    signOut: vi.fn(async () => undefined),
    resetPassword: vi.fn(async () => ({ error: null })),
    resendConfirmation: vi.fn(async () => ({ error: null })),
    updatePassword: vi.fn(async () => ({ error: null })),
    updateProfile: vi.fn(async () => ({ error: null })),
    refreshProfile: vi.fn(async () => null),
    completeAuthCallback: vi.fn(async () => ({ status: 'authenticated' as const, isPasswordRecovery: false })),
    setDemoUser: vi.fn(),
  };
}

function makeFoundationMathStarterLesson(): Lesson {
  const base = makeMasteryLesson('lesson_math_starter');
  const quizSteps = base.steps.slice(1, 6);
  return {
    ...base,
    steps: [
      { id: 'ms_s1', stepNumber: 1, type: 'concept', title: 'Asosiy tushuncha', content: 'Kirish.' },
      { id: 'ms_s2', stepNumber: 2, type: 'visual_example', title: 'Birga misol ko‘ramiz', content: 'Misol.' },
      { id: 'ms_s3', stepNumber: 3, type: 'concept', title: 'Birga mashq qilamiz', content: 'Mashq.' },
      { ...quizSteps[0], stepNumber: 4 },
      { ...quizSteps[1], stepNumber: 5 },
      { ...quizSteps[2], stepNumber: 6 },
      { id: 'ms_s7', stepNumber: 7, type: 'concept', title: 'Qoidani eslang', content: 'Qoida.' },
      { ...quizSteps[3], stepNumber: 8 },
      { ...quizSteps[4], stepNumber: 9 },
      { id: 'ms_s10', stepNumber: 10, type: 'concept', title: 'Yakunlash', content: 'Natijani saqlang.' },
    ],
  };
}

describe('W6-B1 CRITICAL-3: Math Mastery 80% completion vs unattempted & non-mastery guards', () => {
  let completedLessons: Set<string>;
  let activeProfile: () => LearnerProfile;

  beforeEach(() => {
    vi.resetAllMocks();
    setDemoRuntimeActive(false);
    window.localStorage.clear();
    window.sessionStorage.clear();
    window.scrollTo = vi.fn();
    completedLessons = new Set<string>();
    activeProfile = () => ({
      id: 'learner_w6_mastery',
      name: 'Sinovchi Oquvchi',
      selectedCourseId: 'course_math_01',
      goal: 'mastery',
      initialLevel: 'intermediate',
      courseLevels: { course_math_01: 'intermediate' },
      scoresByCourse: {},
      completedLessonIds: [...completedLessons],
      completedNodeIds: [],
      completedReinforcementIds: [],
      xp: 0,
      streakDays: 1,
      dailyMinutes: 15,
      lastActiveDate: '2026-12-08',
      createdAt: 1,
    });

    const mathCourse = SEED_COURSES.find((c) => c.id === 'course_math_01')!;
    const mathSkills = SEED_SKILLS.filter((s) => s.courseId === 'course_math_01');
    usePreferences.setState({ theme: 'light', language: 'uz' });
    useCourseStore.setState({
      courses: SEED_COURSES,
      activeCourse: mathCourse,
      activeCourseSkills: mathSkills,
      isLoading: false,
      error: null,
    });
    useLearnerStore.setState({ profile: activeProfile(), isLoading: false });
    useRoadmapStore.setState({
      roadmap: {
        id: 'roadmap_math_w6',
        courseId: 'course_math_01',
        title: 'Matematika',
        activeNodeId: 'node_math_addition',
        updatedAt: 1,
        nodes: [],
      },
      isLoading: false,
      error: null,
    });
    useLessonStore.getState().clearSession();

    backend.getProfile.mockImplementation(async () => activeProfile());
    backend.markLessonCompleted.mockImplementation(async (lessonId: string) => {
      completedLessons.add(lessonId);
    });
  });

  afterEach(() => {
    cleanup();
    setDemoRuntimeActive(false);
    useLessonStore.getState().clearSession();
    vi.restoreAllMocks();
  });

  it('redirects unattempted requiresMastery quiz items via "Javobsiz savolga o‘tish" and blocks nextStep()', async () => {
    const lesson = makeMasteryLesson();
    backend.loadLesson.mockResolvedValue(lesson);
    backend.submitAnswerAttempt.mockResolvedValue({
      isCorrect: true,
      explanation: 'To‘g‘ri.',
      newSkillScore: 80,
      overallScore: 80,
      xpAwarded: 2,
    });

    await useLessonStore.getState().loadLesson(lesson.id);
    for (let stepIdx = 1; stepIdx <= 4; stepIdx += 1) {
      useLessonStore.getState().goToStep(stepIdx);
      await useLessonStore.getState().submitAnswer(0);
    }
    // Skip Q5 (stepIdx = 5) and jump straight to final concept step (stepIdx = 6).
    useLessonStore.getState().goToStep(6);

    await useLessonStore.getState().nextStep();
    expect(backend.markLessonCompleted).not.toHaveBeenCalled();
    expect(useLessonStore.getState().isCompleted).toBe(false);
    expect(useLessonStore.getState().error).toBeTruthy();

    render(
      <AuthProvider>
        <InteractiveLessonView lessonId={lesson.id} onFinish={() => {}} onBackToRoadmap={() => {}} />
      </AuthProvider>,
    );

    const goToUnanswered = await screen.findByRole('button', { name: 'Javobsiz savolga o‘tish' });
    expect(screen.queryByRole('button', { name: 'Darsni yakunlash' })).not.toBeInTheDocument();
    fireEvent.click(goToUnanswered);
    await waitFor(() => {
      expect(useLessonStore.getState().currentStepIndex).toBe(5);
    });
  });

  it('allows completing a requiresMastery lesson with 4/5 correct + 1/5 attempted wrong (including after reload) without marking the wrong step passed', async () => {
    const lesson = makeMasteryLesson();
    backend.loadLesson.mockResolvedValue(lesson);
    backend.submitAnswerAttempt.mockImplementation(async ({ questionId }: { questionId: string }) => ({
      isCorrect: questionId !== 'q_mastery_5',
      explanation: questionId === 'q_mastery_5' ? 'Ishlangan misolni ko‘rib chiqing va qayta urinib ko‘ring.' : 'To‘g‘ri.',
      newSkillScore: 80,
      overallScore: 80,
      xpAwarded: questionId === 'q_mastery_5' ? 0 : 2,
    }));

    await useLessonStore.getState().loadLesson(lesson.id);
    // 4 correct (Q1-Q4) + 1 attempted wrong (Q5 -> option '1' at index 1)
    for (let stepIdx = 1; stepIdx <= 4; stepIdx += 1) {
      useLessonStore.getState().goToStep(stepIdx);
      const res = await useLessonStore.getState().submitAnswer(0);
      expect(res?.isCorrect).toBe(true);
    }
    useLessonStore.getState().goToStep(5);
    const wrongRes = await useLessonStore.getState().submitAnswer(1);
    expect(wrongRes?.isCorrect).toBe(false);
    expect(useLessonStore.getState().answeredQuestionIds).toEqual([
      'q_mastery_1',
      'q_mastery_2',
      'q_mastery_3',
      'q_mastery_4',
    ]);
    expect(useLessonStore.getState().correctAnswerCount).toBe(4);

    // Simulate reload: clear session and re-hydrate lesson recovery from storage.
    useLessonStore.getState().clearSession();
    await useLessonStore.getState().loadLesson(lesson.id);
    expect(useLessonStore.getState().answeredQuestionIds).toEqual([
      'q_mastery_1',
      'q_mastery_2',
      'q_mastery_3',
      'q_mastery_4',
    ]);
    useLessonStore.getState().goToStep(6);

    render(
      <AuthProvider>
        <InteractiveLessonView lessonId={lesson.id} onFinish={() => {}} onBackToRoadmap={() => {}} />
      </AuthProvider>,
    );

    const stepNav = await screen.findByRole('navigation', { name: 'Dars qadamlari' });
    const stepButtons = Array.from(stepNav.querySelectorAll('button'));
    expect(stepButtons[4].getAttribute('data-step-passed')).toBe('true');
    expect(stepButtons[5].getAttribute('data-step-passed')).toBe('false');

    const finishButton = screen.getByRole('button', { name: 'Darsni yakunlash' });
    expect(screen.queryByRole('button', { name: 'Javobsiz savolga o‘tish' })).not.toBeInTheDocument();

    fireEvent.click(finishButton);
    await waitFor(() => {
      expect(backend.markLessonCompleted).toHaveBeenCalledWith(lesson.id, 'course_math_01');
      expect(useLessonStore.getState().isCompleted).toBe(true);
    });
  });

  it('still requires every question to be answered correctly on non-requiresMastery lessons even when wrong items were attempted', async () => {
    const lesson = makeStandardLesson();
    backend.loadLesson.mockResolvedValue(lesson);
    backend.submitAnswerAttempt.mockImplementation(async ({ questionId }: { questionId: string }) => ({
      isCorrect: questionId === 'q_std_1',
      explanation: questionId === 'q_std_1' ? 'To‘g‘ri.' : 'Xato.',
      newSkillScore: 50,
      overallScore: 50,
      xpAwarded: questionId === 'q_std_1' ? 2 : 0,
    }));

    await useLessonStore.getState().loadLesson(lesson.id);
    await useLessonStore.getState().submitAnswer(0);
    useLessonStore.getState().goToStep(1);
    const wrongRes = await useLessonStore.getState().submitAnswer(1);
    expect(wrongRes?.isCorrect).toBe(false);
    useLessonStore.getState().goToStep(2);

    await useLessonStore.getState().nextStep();
    expect(backend.markLessonCompleted).not.toHaveBeenCalled();
    expect(useLessonStore.getState().isCompleted).toBe(false);
    expect(useLessonStore.getState().error).toBeTruthy();

    render(
      <AuthProvider>
        <InteractiveLessonView lessonId={lesson.id} onFinish={() => {}} onBackToRoadmap={() => {}} />
      </AuthProvider>,
    );

    const goToUnanswered = await screen.findByRole('button', { name: 'Javobsiz savolga o‘tish' });
    expect(screen.queryByRole('button', { name: 'Darsni yakunlash' })).not.toBeInTheDocument();
    fireEvent.click(goToUnanswered);
    await waitFor(() => {
      expect(useLessonStore.getState().currentStepIndex).toBe(1);
    });
  });

  it('surfaces server complete_lesson rejection when a requiresMastery lesson has 5/5 attempted but < 80% accuracy (3/5 correct)', async () => {
    const lesson = makeMasteryLesson('lesson_math_mastery_60');
    const serverMessage =
      'Darsni yakunlash uchun ikkala tekshiruvdagi mashqlarni bajaring va ishlangan misolni qayta ko‘ring.';
    backend.loadLesson.mockResolvedValue(lesson);
    backend.submitAnswerAttempt.mockImplementation(async ({ questionId }: { questionId: string }) => {
      const isCorrect = questionId !== 'q_mastery_4' && questionId !== 'q_mastery_5';
      return {
        isCorrect,
        explanation: isCorrect ? 'To‘g‘ri.' : 'Ishlangan misolni ko‘rib chiqing va qayta urinib ko‘ring.',
        newSkillScore: 60,
        overallScore: 60,
        xpAwarded: isCorrect ? 2 : 0,
      };
    });
    backend.markLessonCompleted.mockRejectedValue(new Error(serverMessage));

    await useLessonStore.getState().loadLesson(lesson.id);
    for (let stepIdx = 1; stepIdx <= 5; stepIdx += 1) {
      useLessonStore.getState().goToStep(stepIdx);
      await useLessonStore.getState().submitAnswer(stepIdx >= 4 ? 1 : 0);
    }
    useLessonStore.getState().goToStep(6);

    render(
      <AuthProvider>
        <InteractiveLessonView lessonId={lesson.id} onFinish={() => {}} onBackToRoadmap={() => {}} />
      </AuthProvider>,
    );

    const stepNav = await screen.findByRole('navigation', { name: 'Dars qadamlari' });
    const stepButtons = Array.from(stepNav.querySelectorAll('button'));
    expect(stepButtons[3].getAttribute('data-step-passed')).toBe('true');
    expect(stepButtons[4].getAttribute('data-step-passed')).toBe('false');
    expect(stepButtons[5].getAttribute('data-step-passed')).toBe('false');

    fireEvent.click(screen.getByRole('button', { name: 'Darsni yakunlash' }));
    await waitFor(() => {
      expect(backend.markLessonCompleted).toHaveBeenCalledWith(lesson.id, 'course_math_01');
      expect(screen.getByTestId('lesson-inline-error')).toHaveTextContent(serverMessage);
    });
    expect(useLessonStore.getState().isCompleted).toBe(false);
  });

  it('blocks course_eng_01 requiresMastery exit exam (lesson_eng_a1_exit) when Q1-Q3 are attempted wrong and only Q4 is right (25%)', async () => {
    const engCourse = SEED_COURSES.find((c) => c.id === 'course_eng_01')!;
    const engSkills = SEED_SKILLS.filter((s) => s.courseId === 'course_eng_01');
    useCourseStore.setState({
      courses: SEED_COURSES,
      activeCourse: engCourse,
      activeCourseSkills: engSkills,
      isLoading: false,
      error: null,
    });
    useRoadmapStore.setState({
      roadmap: {
        id: 'roadmap_eng_w6',
        courseId: 'course_eng_01',
        title: 'Ingliz tili',
        activeNodeId: 'node_eng_a1_exit',
        updatedAt: 1,
        nodes: [],
      },
      isLoading: false,
      error: null,
    });

    const exitExam = makeEnglishExitExamLesson();
    backend.loadLesson.mockResolvedValue(exitExam);
    backend.submitAnswerAttempt.mockImplementation(async ({ questionId }: { questionId: string }) => {
      const isCorrect = questionId === 'q_eng_a1_exit_read';
      return {
        isCorrect,
        explanation: isCorrect ? 'To‘g‘ri.' : 'Xato.',
        newSkillScore: 25,
        overallScore: 25,
        xpAwarded: isCorrect ? 2 : 0,
      };
    });

    await useLessonStore.getState().loadLesson(exitExam.id);
    render(
      <AuthContext.Provider value={makeSignedInAuthContext('learner_w6_mastery', false)}>
        <InteractiveLessonView lessonId={exitExam.id} onFinish={() => {}} onBackToRoadmap={() => {}} />
      </AuthContext.Provider>,
    );

    await act(async () => {
      for (let stepIdx = 1; stepIdx <= 3; stepIdx += 1) {
        useLessonStore.getState().goToStep(stepIdx);
        const wrong = await useLessonStore.getState().submitAnswer(1);
        expect(wrong?.isCorrect).toBe(false);
      }
      useLessonStore.getState().goToStep(4);
    });

    // Submit Q4 via UI controls so InteractiveLessonView transitions to post-submit state.
    fireEvent.click(await screen.findByText('Yes'));
    fireEvent.click(screen.getByRole('button', { name: /Tekshirish/i }));

    const goToUnanswered = await screen.findByRole('button', { name: 'Javobsiz savolga o‘tish' });
    expect(useLessonStore.getState().answeredQuestionIds).toEqual(['q_eng_a1_exit_read']);
    expect(useLessonStore.getState().isCompleted).toBe(false);
    expect(backend.markLessonCompleted).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Darsni yakunlash' })).not.toBeInTheDocument();

    await act(async () => {
      await useLessonStore.getState().nextStep();
    });
    expect(backend.markLessonCompleted).not.toHaveBeenCalled();
    expect(useLessonStore.getState().isCompleted).toBe(false);
    expect(useLessonStore.getState().error).toBeTruthy();

    fireEvent.click(goToUnanswered);
    await waitFor(() => {
      expect(useLessonStore.getState().currentStepIndex).toBe(1);
    });
  });

  it('does NOT allow attempted-wrong bypass on course_math_01 requiresMastery lessons in Demo runtime', async () => {
    setDemoRuntimeActive(true);
    const lesson = makeMasteryLesson('lesson_math_mastery_demo');
    backend.loadLesson.mockResolvedValue(lesson);
    backend.submitAnswerAttempt.mockImplementation(async ({ questionId }: { questionId: string }) => ({
      isCorrect: questionId !== 'q_mastery_5',
      explanation: questionId === 'q_mastery_5' ? 'Xato.' : 'To‘g‘ri.',
      newSkillScore: 80,
      overallScore: 80,
      xpAwarded: questionId === 'q_mastery_5' ? 0 : 2,
    }));

    await useLessonStore.getState().loadLesson(lesson.id);
    for (let stepIdx = 1; stepIdx <= 4; stepIdx += 1) {
      useLessonStore.getState().goToStep(stepIdx);
      expect((await useLessonStore.getState().submitAnswer(0))?.isCorrect).toBe(true);
    }
    useLessonStore.getState().goToStep(5);
    expect((await useLessonStore.getState().submitAnswer(1))?.isCorrect).toBe(false);
    useLessonStore.getState().goToStep(6);

    await useLessonStore.getState().nextStep();
    expect(backend.markLessonCompleted).not.toHaveBeenCalled();
    expect(useLessonStore.getState().isCompleted).toBe(false);
    expect(useLessonStore.getState().error).toBeTruthy();

    render(
      <AuthContext.Provider value={makeSignedInAuthContext('guest_user_01', true)}>
        <InteractiveLessonView lessonId={lesson.id} onFinish={() => {}} onBackToRoadmap={() => {}} />
      </AuthContext.Provider>,
    );
    act(() => {
      useLessonStore.getState().goToStep(6);
    });

    const goToUnanswered = await screen.findByRole('button', { name: 'Javobsiz savolga o‘tish' });
    expect(screen.queryByRole('button', { name: 'Darsni yakunlash' })).not.toBeInTheDocument();
    fireEvent.click(goToUnanswered);
    await waitFor(() => {
      expect(useLessonStore.getState().currentStepIndex).toBe(5);
    });
  });

  it('preserves Step 10 reload position on signed-in foundation lesson_math_starter with Q1 wrong + Q2-Q5 right (4/5)', async () => {
    const starterLesson = makeFoundationMathStarterLesson();
    backend.loadLesson.mockResolvedValue(starterLesson);
    backend.submitAnswerAttempt.mockImplementation(async ({ questionId }: { questionId: string }) => ({
      isCorrect: questionId !== 'q_mastery_1',
      explanation: questionId === 'q_mastery_1' ? 'Ishlangan misolni ko‘rib chiqing va qayta urinib ko‘ring.' : 'To‘g‘ri.',
      newSkillScore: 80,
      overallScore: 80,
      xpAwarded: questionId === 'q_mastery_1' ? 0 : 2,
    }));

    await useLessonStore.getState().loadLesson(starterLesson.id);
    const authValue = makeSignedInAuthContext('learner_w6_mastery', false);
    const firstMount = render(
      <AuthContext.Provider value={authValue}>
        <InteractiveLessonView lessonId={starterLesson.id} onFinish={() => {}} onBackToRoadmap={() => {}} />
      </AuthContext.Provider>,
    );
    // Q1 (step index 3) wrong, Q2-Q3 (indices 4, 5) and Q4-Q5 (indices 7, 8) correct -> 4/5
    await act(async () => {
      useLessonStore.getState().goToStep(3);
      expect((await useLessonStore.getState().submitAnswer(1))?.isCorrect).toBe(false);
      for (const stepIdx of [4, 5, 7, 8]) {
        useLessonStore.getState().goToStep(stepIdx);
        expect((await useLessonStore.getState().submitAnswer(0))?.isCorrect).toBe(true);
      }
      useLessonStore.getState().goToStep(9);
    });
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Darsni yakunlash' })).toBeInTheDocument();
    });
    // Foundation Math lesson hides step navigation tabs.
    expect(screen.queryByRole('navigation', { name: 'Dars qadamlari' })).not.toBeInTheDocument();
    firstMount.unmount();

    // Simulate reload: clear session and re-hydrate lesson starting at step 0.
    useLessonStore.getState().clearSession();
    await useLessonStore.getState().loadLesson(starterLesson.id);
    expect(useLessonStore.getState().currentStepIndex).toBe(0);

    render(
      <AuthContext.Provider value={authValue}>
        <InteractiveLessonView lessonId={starterLesson.id} onFinish={() => {}} onBackToRoadmap={() => {}} />
      </AuthContext.Provider>,
    );

    await waitFor(() => {
      expect(useLessonStore.getState().currentStepIndex).toBe(9);
    });
    expect(screen.queryByRole('navigation', { name: 'Dars qadamlari' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Darsni yakunlash' })).toBeInTheDocument();
  });

  it('merges persisted attemptedQuestionIds across storage writes and out-of-band !isCurrent() wrong completions', async () => {
    writePersistedAttemptedQuestionIds('learner_w6_mastery', 'course_math_01', 'lesson_math_merge', ['q_mastery_1']);
    writePersistedAttemptedQuestionIds('learner_w6_mastery', 'course_math_01', 'lesson_math_merge', ['q_mastery_2']);
    expect(
      readPersistedAttemptedQuestionIds('learner_w6_mastery', 'course_math_01', 'lesson_math_merge'),
    ).toEqual(['q_mastery_1', 'q_mastery_2']);

    const lesson = makeMasteryLesson('lesson_math_oob_merge');
    backend.loadLesson.mockResolvedValue(lesson);

    let resolveQ1!: (val: {
      isCorrect: boolean;
      explanation: string;
      newSkillScore: number;
      overallScore: number;
      xpAwarded: number;
    }) => void;
    const q1Promise = new Promise<{
      isCorrect: boolean;
      explanation: string;
      newSkillScore: number;
      overallScore: number;
      xpAwarded: number;
    }>((resolve) => {
      resolveQ1 = resolve;
    });

    backend.submitAnswerAttempt.mockImplementation(({ questionId }: { questionId: string }) => {
      if (questionId === 'q_mastery_1') return q1Promise;
      return Promise.resolve({
        isCorrect: questionId === 'q_mastery_2',
        explanation: questionId === 'q_mastery_2' ? 'To‘g‘ri.' : 'Xato.',
        newSkillScore: 60,
        overallScore: 60,
        xpAwarded: questionId === 'q_mastery_2' ? 2 : 0,
      });
    });

    await useLessonStore.getState().loadLesson(lesson.id);
    useLessonStore.getState().goToStep(1);
    const pendingSubmit = useLessonStore.getState().submitAnswer(1);
    // Wait a tick for submitAnswerAttempt to be invoked, then switch step so Q1 finishes !isCurrent().
    await waitFor(() => {
      expect(backend.submitAnswerAttempt).toHaveBeenCalledTimes(1);
    });
    useLessonStore.getState().goToStep(2);
    resolveQ1({
      isCorrect: false,
      explanation: 'Xato.',
      newSkillScore: 0,
      overallScore: 0,
      xpAwarded: 0,
    });
    expect(await pendingSubmit).toBeNull();
    expect(
      readPersistedAttemptedQuestionIds('learner_w6_mastery', 'course_math_01', lesson.id),
    ).toContain('q_mastery_1');

    // Submit Q2 right in-session: must keep out-of-band q_mastery_1 in memory immediately.
    expect((await useLessonStore.getState().submitAnswer(0))?.isCorrect).toBe(true);
    expect(useLessonStore.getState().attemptedQuestionIds).toEqual(
      expect.arrayContaining(['q_mastery_1', 'q_mastery_2']),
    );

    // Submit Q3 wrong in-session: must keep both q_mastery_1 and q_mastery_2 in memory & storage.
    useLessonStore.getState().goToStep(3);
    expect((await useLessonStore.getState().submitAnswer(1))?.isCorrect).toBe(false);
    expect(useLessonStore.getState().attemptedQuestionIds).toEqual(
      expect.arrayContaining(['q_mastery_1', 'q_mastery_2', 'q_mastery_3']),
    );
    expect(
      readPersistedAttemptedQuestionIds('learner_w6_mastery', 'course_math_01', lesson.id),
    ).toEqual(expect.arrayContaining(['q_mastery_1', 'q_mastery_2', 'q_mastery_3']));
  });

  it('merges disjoint answeredQuestionIds writes and preserves out-of-band !isCurrent() correct and trailing wrong completions', async () => {
    writePersistedAnsweredQuestionIds('learner_w6_mastery', 'course_math_01', 'lesson_ans_merge', ['q_mastery_1']);
    writePersistedAnsweredQuestionIds('learner_w6_mastery', 'course_math_01', 'lesson_ans_merge', ['q_mastery_2']);
    expect(
      readPersistedAnsweredQuestionIds('learner_w6_mastery', 'course_math_01', 'lesson_ans_merge'),
    ).toEqual(['q_mastery_1', 'q_mastery_2']);

    const lesson = makeMasteryLesson('lesson_math_trailing_oob');
    backend.loadLesson.mockResolvedValue(lesson);

    let resolveQ1Wrong!: (val: {
      isCorrect: boolean;
      explanation: string;
      newSkillScore: number;
      overallScore: number;
      xpAwarded: number;
    }) => void;
    let resolveQ2Right!: (val: {
      isCorrect: boolean;
      explanation: string;
      newSkillScore: number;
      overallScore: number;
      xpAwarded: number;
    }) => void;
    const q1Promise = new Promise<{
      isCorrect: boolean;
      explanation: string;
      newSkillScore: number;
      overallScore: number;
      xpAwarded: number;
    }>((resolve) => {
      resolveQ1Wrong = resolve;
    });
    const q2Promise = new Promise<{
      isCorrect: boolean;
      explanation: string;
      newSkillScore: number;
      overallScore: number;
      xpAwarded: number;
    }>((resolve) => {
      resolveQ2Right = resolve;
    });

    backend.submitAnswerAttempt.mockImplementation(({ questionId }: { questionId: string }) => {
      if (questionId === 'q_mastery_1') return q1Promise;
      if (questionId === 'q_mastery_2') return q2Promise;
      return Promise.resolve({
        isCorrect: true,
        explanation: 'To‘g‘ri.',
        newSkillScore: 80,
        overallScore: 80,
        xpAwarded: 2,
      });
    });

    await useLessonStore.getState().loadLesson(lesson.id);
    // Start Q1 (slow wrong) and Q2 (slow right), then navigate ahead to Q3..Q5.
    useLessonStore.getState().goToStep(1);
    const pendingQ1 = useLessonStore.getState().submitAnswer(1);
    await waitFor(() => expect(backend.submitAnswerAttempt).toHaveBeenCalledTimes(1));

    useLessonStore.getState().goToStep(2);
    const pendingQ2 = useLessonStore.getState().submitAnswer(0);
    await waitFor(() => expect(backend.submitAnswerAttempt).toHaveBeenCalledTimes(2));

    // Resolve Q2 right out-of-band before submitting Q3 right in-session: Q2 must stay in answeredQuestionIds.
    useLessonStore.getState().goToStep(3);
    resolveQ2Right({
      isCorrect: true,
      explanation: 'To‘g‘ri.',
      newSkillScore: 60,
      overallScore: 60,
      xpAwarded: 2,
    });
    expect(await pendingQ2).toBeNull();
    // Simulate a cross-tab persisted attempted ID written after loadLesson (not yet in memory).
    writePersistedAttemptedQuestionIds('learner_w6_mastery', 'course_math_01', lesson.id, ['q_mastery_4']);
    expect((await useLessonStore.getState().submitAnswer(0))?.isCorrect).toBe(true);
    expect(useLessonStore.getState().answeredQuestionIds).toEqual(
      expect.arrayContaining(['q_mastery_2', 'q_mastery_3']),
    );
    expect(useLessonStore.getState().attemptedQuestionIds).toEqual(
      expect.arrayContaining(['q_mastery_2', 'q_mastery_3', 'q_mastery_4']),
    );
    expect(
      readPersistedAnsweredQuestionIds('learner_w6_mastery', 'course_math_01', lesson.id),
    ).toEqual(expect.arrayContaining(['q_mastery_2', 'q_mastery_3']));

    // Finish Q4 and Q5 right, move to trailing summary step (index 6) BEFORE Q1 wrong resolves.
    useLessonStore.getState().goToStep(4);
    expect((await useLessonStore.getState().submitAnswer(0))?.isCorrect).toBe(true);
    useLessonStore.getState().goToStep(5);
    expect((await useLessonStore.getState().submitAnswer(0))?.isCorrect).toBe(true);
    useLessonStore.getState().goToStep(6);

    // Resolve Q1 wrong LAST with NO subsequent submission; same-session state must unlock nextStep().
    resolveQ1Wrong({
      isCorrect: false,
      explanation: 'Xato.',
      newSkillScore: 80,
      overallScore: 80,
      xpAwarded: 0,
    });
    expect(await pendingQ1).toBeNull();
    expect(useLessonStore.getState().attemptedQuestionIds).toEqual(
      expect.arrayContaining(['q_mastery_1', 'q_mastery_2', 'q_mastery_3', 'q_mastery_4', 'q_mastery_5']),
    );

    await useLessonStore.getState().nextStep();
    expect(backend.markLessonCompleted).toHaveBeenCalledWith(lesson.id, 'course_math_01');
    expect(useLessonStore.getState().isCompleted).toBe(true);
  });
});
