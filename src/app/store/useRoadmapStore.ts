import { create } from 'zustand';
import { LearningPath, LearningPathNode } from '@/domain/entities/LearningPathNode';
import type { Lesson } from '@/domain/entities/Lesson';
import { supabaseLessonRepository } from '@/data/repositories/SupabaseLessonRepository';
import { supabaseLearnerRepository } from '@/data/repositories/SupabaseLearnerRepository';
import type { ILearnerRepository } from '@/domain/repositories/ILearnerRepository';
import { GetRoadmapUseCase } from '@/domain/usecases/GetRoadmapUseCase';
import { SubmitReinforcementUseCase, ReinforcementResult } from '@/domain/usecases/SubmitReinforcementUseCase';
import { Question } from '@/domain/entities/Question';
import { useLearnerStore } from '@/app/store/useLearnerStore';
import {
  clearPendingAttempt,
  getOrCreatePendingAttempt,
  markPendingAttemptGraded,
  resolveRecoveryAccountScope,
} from '@/features/lesson/lessonRecoveryStorage';
import { registerCourseInvalidationHandler, registerSessionResetHandler } from '@/core/runtime/sessionReset';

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

export const useRoadmapStore = create<RoadmapState>((set) => {
  // Loads and reinforcement results replace the same roadmap: latest action wins.
  let currentOperation: object | null = null;
  let pendingReinforcement: { courseId: string; operation: object } | null = null;

  return {
    roadmap: null,
    selectedNode: null,
    isLoading: false,
    isUpdating: false,
    error: null,

    clearSession: () => {
      currentOperation = null;
      pendingReinforcement = null;
      set({ roadmap: null, selectedNode: null, isLoading: false, isUpdating: false, error: null });
    },

    loadRoadmap: async (courseId: string, options) => {
      const operation = {};
      currentOperation = operation;
      set({ isLoading: true, isUpdating: false, error: null });
      if (currentOperation !== operation) return;
      try {
        const cachedProfile = !options?.forceProfileRefresh ? useLearnerStore.getState().profile : null;
        const learnerRepo: ILearnerRepository = cachedProfile
          ? (Object.assign(
              Object.create(Object.getPrototypeOf(supabaseLearnerRepository)),
              supabaseLearnerRepository,
              {
                getProfile: async () => cachedProfile,
                getCurrentProfile: async () => cachedProfile,
              },
            ) as ILearnerRepository)
          : supabaseLearnerRepository;
        const useCase = new GetRoadmapUseCase(supabaseLessonRepository, learnerRepo);
        const roadmap = await useCase.execute(courseId);
        if (currentOperation !== operation) return;
        const activeNode =
          roadmap.nodes.find((n) => n.id === roadmap.activeNodeId) ||
          roadmap.nodes[0] ||
          null;

        set({
          roadmap,
          selectedNode: activeNode,
          isLoading: false,
          error: null,
        });
      } catch (err) {
        if (currentOperation !== operation) return;
        set({
          roadmap: null,
          selectedNode: null,
          isLoading: false,
          error: err instanceof Error ? err.message : 'Ta’lim yo‘li yuklanmadi.',
        });
      }
    },

    selectNode: (node) => {
      set({ selectedNode: node });
    },

    resolvePracticeLesson: async (courseId, skillId, targetLessonId) => {
      if (targetLessonId) {
        return supabaseLessonRepository.getLessonById(targetLessonId);
      }
      return supabaseLessonRepository.getLessonByCourseAndSkill(courseId, skillId);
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
        const useCase = new SubmitReinforcementUseCase(supabaseLearnerRepository, supabaseLessonRepository);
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
          },
        );
        if (currentOperation !== operation) throw reinforcementCancelled();
        clearPendingAttempt(accountScope, courseId, reinforcementNodeId, reinforcementQuestion.id);

        if (result.isCorrect) {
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

registerSessionResetHandler(() => useRoadmapStore.getState().clearSession());
registerCourseInvalidationHandler(() => useRoadmapStore.getState().clearSession());
