// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';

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

describe('W6-B1 CRITICAL-3: Math Mastery 80% completion vs unattempted & non-mastery guards', () => {
  let completedLessons: Set<string>;
  let activeProfile: () => LearnerProfile;

  beforeEach(() => {
    vi.resetAllMocks();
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
});
