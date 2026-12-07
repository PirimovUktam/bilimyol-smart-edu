import { create } from 'zustand';
import type { LearningPath, LearningPathNode } from '@/domain/entities/LearningPathNode';
import type { Lesson } from '@/domain/entities/Lesson';
import type { ILearnerRepository } from '@/domain/repositories/ILearnerRepository';
import type { ILessonRepository } from '@/domain/repositories/ILessonRepository';
import type { SupabaseLessonRepository } from '@/data/repositories/SupabaseLessonRepository';
import { GetRoadmapUseCase } from '@/domain/usecases/GetRoadmapUseCase';
import type { ReinforcementResult } from '@/domain/usecases/SubmitReinforcementUseCase';
import type { Question } from '@/domain/entities/Question';
import { isDemoRuntimeActive } from '@/core/runtime/demoRuntime';
import { useLearnerStore } from '@/app/store/useLearnerStore';
import {
  registerCourseInvalidationHandler,
  registerSessionResetHandler,
  setCachedRoadmapSnapshot,
} from '@/core/runtime/sessionReset';

type RoadmapRepositories = {
  lessonRepo: ILessonRepository | SupabaseLessonRepository;
  learnerRepo: ILearnerRepository;
};

type LessonRecoveryStorageMod = typeof import('@/features/lesson/lessonRecoveryStorage');

let cachedSupabaseRoadmapRepos: RoadmapRepositories | null = null;
let cachedSubmitReinforcementUseCase:
  | (typeof import('@/domain/usecases/SubmitReinforcementUseCase'))['SubmitReinforcementUseCase']
  | null = null;
let cachedLessonRecoveryStorage: LessonRecoveryStorageMod | null = null;

if (!import.meta.env.PROD && import.meta.env.VITEST) {
  void Promise.all([
    import('@/data/repositories/SupabaseLessonRepository'),
    import('@/data/repositories/SupabaseLearnerRepository'),
    import('@/domain/usecases/SubmitReinforcementUseCase'),
    import('@/features/lesson/lessonRecoveryStorage'),
  ]).then(([lessonMod, learnerMod, reinfMod, recoveryMod]) => {
    cachedSupabaseRoadmapRepos = {
      lessonRepo: lessonMod.supabaseLessonRepository,
      learnerRepo: learnerMod.supabaseLearnerRepository,
    };
    cachedSubmitReinforcementUseCase = reinfMod.SubmitReinforcementUseCase;
    cachedLessonRecoveryStorage = recoveryMod;
  });
}

function getActiveRoadmapRepositoriesSync(): RoadmapRepositories | null {
  if (!import.meta.env.VITEST && isDemoRuntimeActive()) {
    return null;
  }
  return cachedSupabaseRoadmapRepos;
}

async function getRoadmapRepositories(): Promise<RoadmapRepositories> {
  if (!import.meta.env.VITEST && isDemoRuntimeActive()) {
    const facade = await import('@/data/repositories/InMemoryDemoFacade');
    return {
      lessonRepo: facade.inMemoryLessonRepository,
      learnerRepo: facade.getDemoLearnerRepository(),
    };
  }
  if (!cachedSupabaseRoadmapRepos) {
    const [{ supabaseLessonRepository }, { supabaseLearnerRepository }] = await Promise.all([
      import('@/data/repositories/SupabaseLessonRepository'),
      import('@/data/repositories/SupabaseLearnerRepository'),
    ]);
    cachedSupabaseRoadmapRepos = {
      lessonRepo: supabaseLessonRepository,
      learnerRepo: supabaseLearnerRepository,
    };
  }
  return cachedSupabaseRoadmapRepos;
}

interface RoadmapState {
  roadmap: LearningPath | null;
  selectedNode: LearningPathNode | null;
  isLoading: boolean;
  isUpdating: boolean;
  error: string | null;

  clearSession: () => void;
  loadRoadmap: (courseId: string, options?: { forceProfileRefresh?: boolean }) => Promise<void>;
  selectNode: (node: LearningPathNode) => void;
  resolvePracticeLesson: (
    courseId: string,
    skillId: string,
    targetLessonId?: string,
  ) => Promise<Lesson | null>;
  completeReinforcement: (
    courseId: string,
    skillId: string,
    reinforcementNodeId: string,
    reinforcementQuestion: Question,
    selectedIndex: number,
    selectedAnswerOverride?: string,
    language?: 'uz' | 'ru',
  ) => Promise<ReinforcementResult>;
}

const reinforcementCancelled = (): Error => {
  const error = new Error('Mustahkamlash amali bekor qilindi. Joriy ta’lim yo‘lida qayta urinib ko‘ring.');
  error.name = 'AbortError';
  return error;
};

export const useRoadmapStore = create<RoadmapState>((set, get) => {
  // Loads and reinforcement results replace the same roadmap: latest action wins.
  let currentOperation: object | null = null;
  let pendingReinforcement: { courseId: string; operation: object } | null = null;
  let inFlightRoadmap: { courseId: string; operation: object; promise: Promise<void> } | null = null;

  return {
    roadmap: null,
    selectedNode: null,
    isLoading: false,
    isUpdating: false,
    error: null,

    clearSession: () => {
      currentOperation = null;
      pendingReinforcement = null;
      inFlightRoadmap = null;
      setCachedRoadmapSnapshot(null);
      set({ roadmap: null, selectedNode: null, isLoading: false, isUpdating: false, error: null });
    },

    loadRoadmap: async (courseId: string, options) => {
      if (!options?.forceProfileRefresh && inFlightRoadmap && inFlightRoadmap.courseId === courseId) {
        return inFlightRoadmap.promise;
      }
      const operation = {};
      currentOperation = operation;
      set({ isLoading: true, isUpdating: false, error: null });
      if (currentOperation !== operation) return;
      const run = (async () => {
        try {
          const { lessonRepo, learnerRepo: baseLearnerRepo } =
            getActiveRoadmapRepositoriesSync() ?? (await getRoadmapRepositories());
          const cachedProfile = !options?.forceProfileRefresh ? useLearnerStore.getState().profile : null;
          const learnerRepo: ILearnerRepository = cachedProfile
            ? (Object.assign(
                Object.create(Object.getPrototypeOf(baseLearnerRepo)),
                baseLearnerRepo,
                {
                  getCachedProfile: () => cachedProfile,
                  getProfile: async () => cachedProfile,
                  getCurrentProfile: async () => cachedProfile,
                },
              ) as ILearnerRepository)
            : options?.forceProfileRefresh
              ? (Object.assign(
                  Object.create(Object.getPrototypeOf(baseLearnerRepo)),
                  baseLearnerRepo,
                  {
                    getCachedProfile: () => null,
                  },
                ) as ILearnerRepository)
              : baseLearnerRepo;
          const useCase = new GetRoadmapUseCase(lessonRepo, learnerRepo);
          const roadmap = await useCase.execute(courseId);
          if (currentOperation !== operation) return;
          const activeNode =
            roadmap.nodes.find((n) => n.id === roadmap.activeNodeId) ||
            roadmap.nodes[0] ||
            null;

          setCachedRoadmapSnapshot(roadmap);
          set({
            roadmap,
            selectedNode: activeNode,
            isLoading: false,
            error: null,
          });
        } catch (err) {
          if (currentOperation !== operation) return;
          setCachedRoadmapSnapshot(null);
          set({
            roadmap: null,
            selectedNode: null,
            isLoading: false,
            error: err instanceof Error ? err.message : 'Ta’lim yo‘li yuklanmadi.',
          });
        } finally {
          if (inFlightRoadmap?.operation === operation) {
            inFlightRoadmap = null;
          }
        }
      })();
      inFlightRoadmap = { courseId, operation, promise: run };
      return run;
    },

    selectNode: (node) => {
      set({ selectedNode: node });
    },

    resolvePracticeLesson: async (courseId, skillId, targetLessonId) => {
      const { lessonRepo } = getActiveRoadmapRepositoriesSync() ?? (await getRoadmapRepositories());
      if (targetLessonId) {
        return lessonRepo.getLessonById(targetLessonId);
      }
      return lessonRepo.getLessonByCourseAndSkill(courseId, skillId);
    },

    completeReinforcement: async (
      courseId,
      skillId,
      reinforcementNodeId,
      reinforcementQuestion,
      selectedIndex,
      selectedAnswerOverride,
      language,
    ) => {
      // A refresh may invalidate the result, but must not enable duplicate writes.
      if (pendingReinforcement?.courseId === courseId) {
        throw reinforcementCancelled();
      }
      const operation = {};
      currentOperation = operation;
      pendingReinforcement = { courseId, operation };
      set({ isUpdating: true, isLoading: false, error: null });
      try {
        if (currentOperation !== operation) throw reinforcementCancelled();
        const syncRepos = getActiveRoadmapRepositoriesSync();
        let SubmitReinforcementUseCase = cachedSubmitReinforcementUseCase;
        let recoveryMod = cachedLessonRecoveryStorage;
        let lessonRepo: ILessonRepository;
        let learnerRepo: ILearnerRepository;
        if (SubmitReinforcementUseCase && recoveryMod && syncRepos) {
          lessonRepo = syncRepos.lessonRepo;
          learnerRepo = syncRepos.learnerRepo;
        } else {
          const [reinfMod, loadedRecovery, repos] = await Promise.all([
            import('@/domain/usecases/SubmitReinforcementUseCase'),
            recoveryMod ? Promise.resolve(recoveryMod) : import('@/features/lesson/lessonRecoveryStorage'),
            getRoadmapRepositories(),
          ]);
          SubmitReinforcementUseCase = reinfMod.SubmitReinforcementUseCase;
          recoveryMod = loadedRecovery;
          cachedLessonRecoveryStorage = loadedRecovery;
          lessonRepo = repos.lessonRepo;
          learnerRepo = repos.learnerRepo;
        }
        if (currentOperation !== operation) throw reinforcementCancelled();
        const {
          clearPendingAttempt,
          getOrCreatePendingAttempt,
          markPendingAttemptGraded,
          resolveRecoveryAccountScope,
        } = recoveryMod;
        const accountScope = resolveRecoveryAccountScope(useLearnerStore.getState().profile?.id);
        const qType = reinforcementQuestion.questionType ?? 'multiple_choice';
        const isChoiceType =
          qType === 'multiple_choice' || qType === 'error_correction' || qType === 'conversation_completion';
        const payloadSignature = isChoiceType
          ? `idx:${selectedIndex}`
          : `${qType}:${selectedAnswerOverride ?? ''}`;
        const pendingAttempt = getOrCreatePendingAttempt({
          accountId: accountScope,
          courseId,
          lessonId: reinforcementNodeId,
          questionId: reinforcementQuestion.id,
          payloadSignature,
          selectedIndex: isChoiceType ? selectedIndex : 0,
          selectedText: selectedAnswerOverride,
        });
        const existingRoadmap = get().roadmap;
        const preloadedBaseNodes =
          existingRoadmap && existingRoadmap.courseId === courseId
            ? existingRoadmap.nodes.filter((n) => !n.isReinforcement)
            : undefined;
        const useCase = new SubmitReinforcementUseCase(learnerRepo, lessonRepo);
        const result = await useCase.execute(
          courseId,
          skillId,
          reinforcementNodeId,
          reinforcementQuestion,
          selectedIndex,
          selectedAnswerOverride,
          language,
          {
            idempotencyKey: pendingAttempt.attemptId,
            cachedAttemptResult:
              pendingAttempt.status === 'graded' ? pendingAttempt.cachedServerResult : undefined,
            onAttemptGraded: (serverResult) => {
              markPendingAttemptGraded(pendingAttempt, { serverResult });
            },
            baseNodes: preloadedBaseNodes,
          },
        );
        if (currentOperation !== operation) throw reinforcementCancelled();
        clearPendingAttempt(accountScope, courseId, reinforcementNodeId, reinforcementQuestion.id);

        const syncedProfile = result.updatedProfile ?? learnerRepo.getCachedProfile?.() ?? null;
        if (syncedProfile) {
          useLearnerStore.getState().syncProfileSnapshot(syncedProfile);
        }

        if (result.isCorrect) {
          setCachedRoadmapSnapshot(result.updatedRoadmap);
          set({
            roadmap: result.updatedRoadmap,
            selectedNode: result.updatedRoadmap.nodes.find((n) => n.id === reinforcementNodeId) || null,
            isUpdating: false,
            error: null,
          });
        } else {
          set({ isUpdating: false, error: null });
        }

        if (currentOperation !== operation) throw reinforcementCancelled();
        return result;
      } catch (err) {
        if (currentOperation !== operation) throw reinforcementCancelled();
        set({
          isUpdating: false,
          error: err instanceof Error ? err.message : 'Mustahkamlash javobi serverda saqlanmadi.',
        });
        throw err;
      } finally {
        if (pendingReinforcement?.operation === operation) pendingReinforcement = null;
      }
    },
  };
});

useRoadmapStore.subscribe((state) => {
  setCachedRoadmapSnapshot(state.roadmap);
});

registerSessionResetHandler(() => useRoadmapStore.getState().clearSession());
registerCourseInvalidationHandler(() => useRoadmapStore.getState().clearSession());
