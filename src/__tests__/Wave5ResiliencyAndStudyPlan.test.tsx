import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('zustand', async (importOriginal) => {
  const actual = await importOriginal<typeof import('zustand')>();
  const ReactMod = await import('react');
  return {
    ...actual,
    create: ((createState: Parameters<typeof actual.create>[0]) => {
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
    }) as typeof actual.create,
  };
});

import { setDemoRuntimeActive } from '@/core/runtime/demoRuntime';
import { usePreferences } from '@/core/preferences/preferences';
import { useCourseStore } from '@/app/store/useCourseStore';
import { useLearnerStore } from '@/app/store/useLearnerStore';
import { useRoadmapStore } from '@/app/store/useRoadmapStore';
import { SEED_COURSES } from '@/data/datasources/courses';
import {
  DEMO_FOUNDATION_PLAN_META,
  getDemoFoundationPlanLesson,
} from '@/data/datasources/demoStarterLessons';
import { STARTER_LESSONS } from '@/data/datasources/starterLessons';
import { SEED_ROADMAP_NODES } from '@/data/datasources/roadmaps';
import { supabaseLessonRepository } from '@/data/repositories/SupabaseLessonRepository';
import { OnboardingView } from '@/features/onboarding/OnboardingView';
import { useStudyPlan } from '@/features/onboarding/useStudyPlan';
import type { LearnerProfile } from '@/domain/entities/LearnerProfile';
import type { LearningPath } from '@/domain/entities/LearningPathNode';

const makeDemoProfile = (courseId: string): LearnerProfile => ({
  id: 'demo-learner',
  name: 'Mehmon',
  email: 'demo@bilimyol.uz',
  role: 'student',
  selectedCourseId: courseId,
  goal: 'mastery',
  dailyMinutes: 15,
  xp: 0,
  streakDays: 0,
  completedLessonIds: [],
  completedNodeIds: [],
  completedReinforcementIds: [],
  scoresByCourse: {},
  courseLevels: {},
  placementScoreByCourse: {},
  placementCefrByCourse: {},
  flashcardSrsByCourse: {},
  createdAt: Date.now(),
  updatedAt: Date.now(),
});

const makeRoadmap = (courseId: string): LearningPath => ({
  id: `roadmap_${courseId}`,
  courseId,
  title: courseId,
  nodes: SEED_ROADMAP_NODES[courseId] ?? [],
  activeNodeId: SEED_ROADMAP_NODES[courseId]?.[0]?.id ?? '',
  updatedAt: Date.now(),
});

describe('Wave 5 — Demo Onboarding StudyPlan preview & lazy loader retry resiliency', () => {
  beforeEach(() => {
    setDemoRuntimeActive(true);
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    await usePreferences.getState().setLanguage('uz', false);
  });

  describe('Bug A: Demo Onboarding Live Study-Plan Preview (Matematika & Ingliz tili)', () => {
    it('keeps DEMO_FOUNDATION_PLAN_META spoiler-free and aligned with canonical starter lessons', () => {
      const serialized = JSON.stringify(DEMO_FOUNDATION_PLAN_META);
      expect(serialized).not.toContain('correctIndex');
      expect(serialized).not.toContain('correct_index');
      expect(serialized).not.toContain('explanation');
      expect(serialized).not.toContain('options');

      for (const [id, meta] of Object.entries(DEMO_FOUNDATION_PLAN_META)) {
        const canonical = STARTER_LESSONS[id];
        expect(canonical, `Canonical starter lesson missing for ${id}`).toBeDefined();
        expect(meta.courseId).toBe(canonical.courseId);
        expect(meta.estimatedMinutes).toBe(canonical.estimatedMinutes);
        expect(meta.title.length).toBeGreaterThan(0);
        expect(meta.titleRu && meta.titleRu.length > 0).toBe(true);
      }

      // Cross-course lookup rejects mismatched courseId
      expect(getDemoFoundationPlanLesson('course_eng_01', 'lesson_math_starter')).toBeNull();
    });

    it('renders OnboardingView Jonli köriniş cleanly for Matematika and Ingliz tili even when getLessonById returns null for non-starter lessons', () => {
      const getLessonSpy = vi
        .spyOn(supabaseLessonRepository, 'getLessonById')
        .mockResolvedValue(null);

      for (const courseId of ['course_math_01', 'course_eng_01'] as const) {
        const course = SEED_COURSES.find((c) => c.id === courseId)!;
        const profile = makeDemoProfile(courseId);
        const path = makeRoadmap(courseId);

        let captured: ReturnType<typeof useStudyPlan> | null = null;
        const Probe = () => {
          captured = useStudyPlan(course, profile, path, 'beginner', 'mastery', 15);
          return React.createElement('div');
        };
        renderToStaticMarkup(React.createElement(Probe));

        expect(captured).not.toBeNull();
        expect(captured!.loading, `${courseId} should not block on stripped demo lessons`).toBe(false);
        expect(captured!.unavailable, `${courseId} study plan must not be unavailable in Demo mode`).toBe(false);
        expect(captured!.foundation.length).toBe(2);
        expect(captured!.sessions.length).toBeGreaterThanOrEqual(1);
        expect(captured!.sessions[0].items[0].id).toBe(course.starterLessonId);

        useCourseStore.setState({ activeCourse: course, activeCourseSkills: [] });
        useLearnerStore.setState({ profile });
        useRoadmapStore.setState({ roadmap: path, error: null, isLoading: false });

        const html = renderToStaticMarkup(
          React.createElement(OnboardingView, {
            onComplete: () => undefined,
            onBack: () => undefined,
          }),
        );

        expect(html).toContain('Jonli köriniş');
        expect(html).not.toContain('Rejani yuklab bölmadi');
        expect(html).toContain(DEMO_FOUNDATION_PLAN_META[course.starterLessonId!].title);
      }

      // Demo mode resolved foundation metadata statically without needing stripped non-starter fetches.
      expect(getLessonSpy).not.toHaveBeenCalled();
    });
  });

  describe('Bug B: Wave 4 lazy loaders clear rejected promise slots so retry succeeds', () => {
    it('retries loadPlacementMetadataByCourse cleanly after a transient dynamic import failure', async () => {
      vi.resetModules();
      let attempts = 0;
      vi.doMock('../../content/placement-metadata.json', () => {
        attempts += 1;
        if (attempts === 1) {
          throw new Error('net::ERR_FAILED');
        }
        return {
          default: {
            course_math_01: [
              { id: 'q_live_math_num_place', courseId: 'course_math_01', skillId: 'skill_math_numbers', difficulty: 'easy' },
            ],
          },
        };
      });

      const { loadPlacementMetadataByCourse } = await import('@/data/datasources/placementMetadata');
      let firstError: unknown;
      try {
        await loadPlacementMetadataByCourse();
      } catch (err) {
        firstError = err;
      }
      expect(firstError).toBeInstanceOf(Error);
      expect(
        (firstError as Error & { cause?: Error }).cause?.message ?? (firstError as Error).message,
      ).toContain('net::ERR_FAILED');

      const recovered = await loadPlacementMetadataByCourse();
      expect(recovered.course_math_01).toHaveLength(1);
      expect(recovered.course_math_01[0].id).toBe('q_live_math_num_place');
      // Subsequent call reuses the resolved cached promise instead of re-importing.
      const cached = await loadPlacementMetadataByCourse();
      expect(cached).toBe(recovered);
      expect(attempts).toBe(2);
      vi.doUnmock('../../content/placement-metadata.json');
    });

    it('retries roadmapIndexes loaders cleanly after a transient import failure', async () => {
      vi.resetModules();
      let mathAttempts = 0;
      vi.doMock('../../content/math/roadmap-index.json', () => {
        mathAttempts += 1;
        if (mathAttempts === 1) {
          throw new Error('ChunkLoadError: net::ERR_FAILED');
        }
        return {
          default: [
            {
              id: 'node_math_counting',
              courseId: 'course_math_01',
              skillId: 'skill_math_numbers',
              title: 'Sanoq va natural sonlar',
              description: 'Natural sonlar.',
              prerequisites: [],
              requiredScore: 80,
              targetLessonId: 'lesson_math_counting_01',
              estimatedMinutes: 8,
              order: 80,
            },
          ],
        };
      });

      const { loadMathRoadmapIndex } = await import('@/data/datasources/roadmapIndexes');
      let firstError: unknown;
      try {
        await loadMathRoadmapIndex();
      } catch (err) {
        firstError = err;
      }
      expect(firstError).toBeInstanceOf(Error);
      expect(
        (firstError as Error & { cause?: Error }).cause?.message ?? (firstError as Error).message,
      ).toContain('ChunkLoadError');

      const nodes = await loadMathRoadmapIndex();
      expect(nodes).toHaveLength(1);
      expect(nodes[0].id).toBe('node_math_counting');
      const cached = await loadMathRoadmapIndex();
      expect(cached).toBe(nodes);
      expect(mathAttempts).toBe(2);
      vi.doUnmock('../../content/math/roadmap-index.json');
    });

    it('retries loadDemoStarterLessonById cleanly after a transient import failure', async () => {
      vi.resetModules();
      let starterAttempts = 0;
      vi.doMock('../../content/demo/starter-math.json', () => {
        starterAttempts += 1;
        if (starterAttempts === 1) {
          throw new Error('Failed to fetch dynamically imported module');
        }
        return {
          default: {
            id: 'lesson_math_starter',
            courseId: 'course_math_01',
            skillId: 'skill_math_addition',
            title: 'Qöşiş va ayirişdan boşlaymiz',
            estimatedMinutes: 5,
            summary: 'Qöşiş va ayiriş.',
            steps: [],
            reinforcementExercise: {
              id: 'q_reinf',
              courseId: 'course_math_01',
              skillId: 'skill_math_addition',
              text: '2 + 2 = ?',
              options: ['3', '4'],
              correctIndex: 1,
              difficulty: 'easy',
              explanation: '4',
            },
          },
        };
      });

      const { loadDemoStarterLessonById } = await import('@/data/datasources/demoStarterLessons');
      let firstError: unknown;
      try {
        await loadDemoStarterLessonById('lesson_math_starter');
      } catch (err) {
        firstError = err;
      }
      expect(firstError).toBeInstanceOf(Error);
      expect(
        (firstError as Error & { cause?: Error }).cause?.message ?? (firstError as Error).message,
      ).toContain('Failed to fetch dynamically imported module');

      const lesson = await loadDemoStarterLessonById('lesson_math_starter');
      expect(lesson?.id).toBe('lesson_math_starter');
      const cached = await loadDemoStarterLessonById('lesson_math_starter');
      expect(cached).toBe(lesson);
      expect(starterAttempts).toBe(2);
      vi.doUnmock('../../content/demo/starter-math.json');
    });

    it('evicts failed Turkish flashcard level promise so retry succeeds', async () => {
      vi.resetModules();
      let fcAttempts = 0;
      vi.doMock('../../content/turkish/chunks/flashcards_A1.json', () => {
        fcAttempts += 1;
        if (fcAttempts === 1) {
          throw new Error('net::ERR_FAILED');
        }
        return {
          default: [
            {
              lessonId: 'lesson_tr_a1_01',
              card: {
                id: 'fc_tr_a1_01',
                front: 'Merhaba',
                backUz: 'Salom',
                backRu: 'Привет',
                example: 'Merhaba, nasılsınız?',
                exampleUz: 'Salom, qalaysiz?',
                exampleRu: 'Привет, как дела?',
              },
            },
          ],
        };
      });

      const { loadTurkishFlashcardsForLevels } = await import('@/data/datasources/turkishFlashcardsLazy');
      let firstError: unknown;
      try {
        await loadTurkishFlashcardsForLevels(['A1']);
      } catch (err) {
        firstError = err;
      }
      expect(firstError).toBeInstanceOf(Error);
      expect(
        (firstError as Error & { cause?: Error }).cause?.message ?? (firstError as Error).message,
      ).toContain('net::ERR_FAILED');

      const cards = await loadTurkishFlashcardsForLevels(['A1']);
      expect(cards).toHaveLength(1);
      expect(cards[0].card.id).toBe('fc_tr_a1_01');
      expect(fcAttempts).toBe(2);
      vi.doUnmock('../../content/turkish/chunks/flashcards_A1.json');
    });

    it('evicts failed Turkish roadmap index promise so retry succeeds', async () => {
      vi.resetModules();
      let trAttempts = 0;
      vi.doMock('../../content/turkish/roadmap-index.json', () => {
        trAttempts += 1;
        if (trAttempts === 1) {
          throw new Error('net::ERR_FAILED');
        }
        return {
          default: {
            roadmap: [
              {
                id: 'node_tr_a1_01',
                courseId: 'course_turkish_01',
                skillId: 'skill_tr_speaking',
                title: 'Salomlaşiş',
                description: 'A1',
                prerequisites: [],
                requiredScore: 70,
                status: 'available',
                isReinforcement: false,
                targetLessonId: 'lesson_tr_a1_01',
                estimatedMinutes: 8,
                order: 1,
              },
            ],
            lessonToChunk: { lesson_tr_a1_01: 'a1' },
            skillFirstLesson: { skill_tr_speaking: 'lesson_tr_a1_01' },
          },
        };
      });

      const { loadTurkishRoadmapIndex } = await import('@/data/datasources/turkishLazy');
      let firstError: unknown;
      try {
        await loadTurkishRoadmapIndex();
      } catch (err) {
        firstError = err;
      }
      expect(firstError).toBeInstanceOf(Error);

      const index = await loadTurkishRoadmapIndex();
      expect(index.roadmap).toHaveLength(1);
      expect(index.roadmap[0].id).toBe('node_tr_a1_01');
      expect(trAttempts).toBe(2);
      vi.doUnmock('../../content/turkish/roadmap-index.json');
    });
  });

  describe('Math placement bilingual RPC mapping (text_ru & options_ru)', () => {
    it('forwards text_ru, options_ru, formula_latex, and difficulty from advance_placement without answer keys', async () => {
      vi.resetModules();
      const rpcMock = vi.fn().mockResolvedValue({
        data: {
          session_id: '00000000-0000-0000-0000-000000000999',
          total_questions: 32,
          question_number: 1,
          reset: false,
          can_retake: false,
          result: null,
          question: {
            id: 'q_live_math_calc_integral',
            course_id: 'course_math_01',
            skill_id: 'skill_math_analysis',
            text: '∫₀² 3x² dx aniq integralning qiymatini hisoblang.',
            text_ru: 'Вычислите значение определённого интеграла ∫₀² 3x² dx.',
            options: ['4', '6', '8', '12'],
            options_ru: ['4', '6', '8', '12'],
            formula_latex: '\\int_0^2 3x^2\\,dx',
            difficulty: 'hard',
          },
        },
        error: null,
      });
      vi.doMock('@/core/config/supabase', () => ({
        isSupabaseConfigured: true,
        supabase: {
          rpc: rpcMock,
          auth: { getSession: vi.fn(), getUser: vi.fn() },
          from: vi.fn(),
        },
      }));

      const { SupabaseLearnerRepository } = await import('@/data/repositories/SupabaseLearnerRepository');
      const session = await new SupabaseLearnerRepository().advancePlacement('course_math_01');

      expect(session.total).toBe(32);
      expect(session.question?.id).toBe('q_live_math_calc_integral');
      expect(session.question?.skillId).toBe('skill_math_analysis');
      expect(session.question?.textRu).toBe('Вычислите значение определённого интеграла ∫₀² 3x² dx.');
      expect(session.question?.optionsRu).toEqual(['4', '6', '8', '12']);
      expect(session.question?.formulaLatex).toBe('\\int_0^2 3x^2\\,dx');
      expect(session.question?.difficulty).toBe('hard');
      expect(session.question?.correctIndex).toBeUndefined();
      vi.doUnmock('@/core/config/supabase');
    });
  });
});
