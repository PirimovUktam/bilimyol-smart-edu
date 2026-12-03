import '@/app/config/runtimeStatus';
import { create } from 'zustand';
import { Course } from '@/domain/entities/Course';
import { Skill } from '@/domain/entities/Skill';
import type { LearnerProfile } from '@/domain/entities/LearnerProfile';
import type { ICourseRepository } from '@/domain/repositories/ICourseRepository';
import type { ILearnerRepository } from '@/domain/repositories/ILearnerRepository';
import type { KnowledgeMapData } from '@/domain/usecases/GetKnowledgeMapUseCase';
import { EntityNotFoundError } from '@/core/errors/DomainError';
import { useLearnerStore } from '@/app/store/useLearnerStore';
import { isDemoRuntimeActive } from '@/core/runtime/demoRuntime';
import {
  ACTIVE_COURSE_STORAGE_KEY,
  invalidateCourseScopedStores,
  registerSessionResetHandler,
} from '@/core/runtime/sessionReset';

export { ACTIVE_COURSE_STORAGE_KEY };

async function getCourseRepository() {
  if (!import.meta.env.VITEST && isDemoRuntimeActive()) {
    return (await import('@/data/repositories/InMemoryDemoFacade')).inMemoryCourseRepository;
  }
  return (await import('@/data/repositories/SupabaseCourseRepository')).supabaseCourseRepository;
}

async function getLearnerRepository() {
  if (!import.meta.env.VITEST && isDemoRuntimeActive()) {
    return (await import('@/data/repositories/InMemoryDemoFacade')).getDemoLearnerRepository();
  }
  return (await import('@/data/repositories/SupabaseLearnerRepository')).supabaseLearnerRepository;
}

/**
 * Single source of truth for the active course:
 * - server: learner_profiles.selected_course_id (via useLearnerStore)
 * - local cache: localStorage (instant restore after reload, offline fallback)
 * activeCourse in this store is derived from those sources, never from courses[0].
 */

const readPersistedCourseId = (): string | null => {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage.getItem(ACTIVE_COURSE_STORAGE_KEY);
  } catch {
    return null;
  }
};

const persistCourseId = (courseId: string): void => {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(ACTIVE_COURSE_STORAGE_KEY, courseId);
  } catch {
    /* storage unavailable — server profile remains the source of truth */
  }
};

export const resolveInitialCourse = (courses: Course[], preferredId: string | null): Course | null => {
  return preferredId === null ? null : courses.find((course) => course.id === preferredId) ?? null;
};

interface CourseState {
  courses: Course[];
  activeCourse: Course | null;
  activeCourseSkills: Skill[];
  isLoading: boolean;
  error: string | null;
  loadCourses: (waitForProfile?: Promise<unknown>) => Promise<void>;
  selectCourseById: (courseId: string) => Promise<void>;
  loadKnowledgeMap: (courseId: string) => Promise<KnowledgeMapData>;
  clearSession: () => void;
}

const courseSelectionError = (courseId: string): EntityNotFoundError =>
  new EntityNotFoundError('Kurs', courseId);

const invalidateCourseScopedState = (): void => {
  invalidateCourseScopedStores();
};

export const useCourseStore = create<CourseState>((set, get) => {
  let currentOperation: object | null = null;

  return {
    courses: [],
    activeCourse: null,
    activeCourseSkills: [],
    isLoading: false,
    error: null,

    clearSession: () => {
      currentOperation = null;
      set({ courses: [], activeCourse: null, activeCourseSkills: [], isLoading: false, error: null });
    },

    loadCourses: async (waitForProfile?: Promise<unknown>) => {
      const operation = {};
      currentOperation = operation;
      set({ isLoading: true, error: null });
      if (currentOperation !== operation) return;
      try {
        const courseRepository = await getCourseRepository();
        const courses = await courseRepository.getAllCourses();
        if (waitForProfile) {
          await waitForProfile;
        }
        if (currentOperation !== operation) return;
        // The server profile is authoritative once it is available. Local
        // storage is only the reload/offline fallback while the profile loads.
        const profile = useLearnerStore.getState().profile;
        const preferredId = profile ? profile.selectedCourseId || null : readPersistedCourseId();
        const activeCourse = resolveInitialCourse(courses, preferredId);
        const skills = activeCourse ? await courseRepository.getSkillsByCourseId(activeCourse.id) : [];
        if (currentOperation !== operation) return;
        const previousCourseId = get().activeCourse?.id || null;
        if (previousCourseId !== (activeCourse?.id || null) && previousCourseId !== null) {
          invalidateCourseScopedState();
        }
        if (activeCourse) persistCourseId(activeCourse.id);
        set({ courses, activeCourse, activeCourseSkills: skills, isLoading: false, error: null });
      } catch (err) {
        if (currentOperation !== operation) return;
        set({ isLoading: false, error: err instanceof Error ? err.message : 'Kurslarni yuklashda xatolik yuz berdi.' });
        throw err;
      }
    },

    selectCourseById: async (courseId: string) => {
      const operation = {};
      currentOperation = operation;
      set({ isLoading: true, error: null });
      try {
        const [courseRepository, learnerRepository, { SelectCourseUseCase }] = await Promise.all([
          getCourseRepository(),
          getLearnerRepository(),
          import('@/domain/usecases/SelectCourseUseCase'),
        ]);
        const courses = get().courses.length > 0 ? get().courses : await courseRepository.getAllCourses();
        if (currentOperation !== operation) return;
        // A selection is valid only when it resolves to the exact canonical
        // course returned by the repository. Never silently substitute the
        // first course (which used to turn unknown ids into mathematics).
        const activeCourse = courses.find((course) => course.id === courseId);
        if (!activeCourse) {
          const error = courseSelectionError(courseId);
          set({ courses, isLoading: false, error: error.message });
          throw error;
        }
        const skills = await courseRepository.getSkillsByCourseId(activeCourse.id);
        if (currentOperation !== operation) return;

        // Persist before committing the new active course. This keeps a
        // profile read that is already in flight from reverting a newer user
        // choice; the learner store also drops stale writes by operation.
        const courseRepoAdapter = Object.assign(
          Object.create(Object.getPrototypeOf(courseRepository)),
          courseRepository,
          {
            getCourseById: async (id: string) => courses.find((item) => item.id === id) ?? null,
          },
        ) as ICourseRepository;
        const learnerRepoAdapter = Object.assign(
          Object.create(Object.getPrototypeOf(learnerRepository)),
          learnerRepository,
          {
            updateProfile: async (data: Partial<LearnerProfile>) => {
              if (data.selectedCourseId) {
                await useLearnerStore
                  .getState()
                  .setSelectedCourse(data.selectedCourseId, () => currentOperation === operation);
              }
              return (useLearnerStore.getState().profile ?? {}) as LearnerProfile;
            },
          },
        ) as ILearnerRepository;
        await new SelectCourseUseCase(courseRepoAdapter, learnerRepoAdapter).execute(activeCourse.id);
        if (currentOperation !== operation) return;
        persistCourseId(activeCourse.id);
        if (currentOperation !== operation) return;

        const previousCourseId = get().activeCourse?.id || null;
        if (previousCourseId !== activeCourse.id) invalidateCourseScopedState();
        set({ courses, activeCourse, activeCourseSkills: skills, isLoading: false, error: null });
      } catch (err) {
        if (currentOperation !== operation) return;
        set({ isLoading: false, error: err instanceof Error ? err.message : 'Kursni tanlashda xatolik yuz berdi.' });
        throw err;
      }
    },

    loadKnowledgeMap: async (courseId: string) => {
      const [courseRepository, learnerRepository, { GetKnowledgeMapUseCase }] = await Promise.all([
        getCourseRepository(),
        getLearnerRepository(),
        import('@/domain/usecases/GetKnowledgeMapUseCase'),
      ]);
      const useCase = new GetKnowledgeMapUseCase(courseRepository, learnerRepository);
      return useCase.execute(courseId);
    },
  };
});

registerSessionResetHandler(() => useCourseStore.getState().clearSession());
