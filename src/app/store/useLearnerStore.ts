import { create } from 'zustand';
import { LearnerProfile } from '@/domain/entities/LearnerProfile';
import {
  DailyActivitySummary,
  SubmitAIPracticeAttemptRequest,
  SubmitAnswerAttemptResult,
} from '@/domain/repositories/ILearnerRepository';
import { ResetDemoUseCase } from '@/domain/usecases/ResetDemoUseCase';
import { OnboardingGoal, DailyTimeCommitment, InitialLevel } from '@/core/types/common';
import { supabaseLearnerRepository } from '@/data/repositories/SupabaseLearnerRepository';
import { registerSessionResetHandler } from '@/core/runtime/sessionReset';

interface LearnerState {
  profile: LearnerProfile | null;
  isLoading: boolean;
  loadProfile: () => Promise<void>;
  setSelectedCourse: (courseId: string, isCurrent?: () => boolean) => Promise<void>;
  saveStudyPreferences: (goal: OnboardingGoal, dailyMinutes: DailyTimeCommitment) => Promise<void>;
  saveCourseLearningPlan: (courseId: string, goal: OnboardingGoal, dailyMinutes: DailyTimeCommitment,
    initialLevel: InitialLevel, isCurrent: () => boolean) => Promise<void>;
  recordFlashcardSrs: (
    courseId: string,
    cardId: string,
    rating: 'need_practice' | 'remembered',
    intervalsDays?: readonly number[],
  ) => Promise<void>;
  getDailyActivity: (days?: number) => Promise<DailyActivitySummary[]>;
  getLearningReminders: () => Promise<boolean>;
  setLearningReminders: (enabled: boolean) => Promise<boolean>;
  submitAIPracticeAttempt: (request: SubmitAIPracticeAttemptRequest) => Promise<SubmitAnswerAttemptResult>;
  clearSession: () => void;
  resetAll: () => Promise<void>;
}

export const useLearnerStore = create<LearnerState>((set, get) => {
  // Separate read and write revisions so concurrent profile reads never swallow write rejections.
  let readRevision = 0;
  let writeRevision = 0;
  let sessionEpoch = 0;
  let srsWriteChain: Promise<void> = Promise.resolve();

  const applyRead = async (
    request: () => Promise<LearnerProfile>,
    isLoading = false,
  ) => {
    const rev = ++readRevision;
    const expectedEpoch = sessionEpoch;
    const writeRevAtStart = writeRevision;
    set({ isLoading });
    try {
      const profile = await request();
      if (sessionEpoch !== expectedEpoch || readRevision !== rev) return;
      if (writeRevision !== writeRevAtStart) {
        set({ isLoading: false });
        return;
      }
      set({ profile, isLoading: false });
    } catch (err) {
      if (sessionEpoch !== expectedEpoch || readRevision !== rev) return;
      set({ isLoading: false });
      throw err;
    }
  };

  const applyWrite = async (
    request: () => Promise<LearnerProfile>,
    isCurrent = () => true,
  ) => {
    if (!isCurrent()) return;
    const rev = ++writeRevision;
    const expectedEpoch = sessionEpoch;
    try {
      const profile = await request();
      if (sessionEpoch !== expectedEpoch || !isCurrent() || writeRevision !== rev) return;
      set({ profile, isLoading: false });
    } catch (err) {
      if (sessionEpoch !== expectedEpoch || !isCurrent()) return;
      set({ isLoading: false });
      throw err;
    }
  };

  return {
    profile: null,
    isLoading: false,

    loadProfile: async () => {
      await applyRead(() => supabaseLearnerRepository.getProfile(), true);
    },

    setSelectedCourse: async (courseId: string, isCurrent) => {
      // Course selection can be replaced while its profile write is in flight.
      const baseProfile = get().profile ?? undefined;
      await applyWrite(
        () =>
          supabaseLearnerRepository.updateProfile(
            { selectedCourseId: courseId },
            { isCurrent, skipPreRead: true, baseProfile },
          ),
        isCurrent,
      );
    },

    saveStudyPreferences: async (goal, dailyMinutes) => {
      await applyWrite(() =>
        supabaseLearnerRepository.updateProfile({
          goal,
          dailyMinutes,
        }),
      );
    },

    saveCourseLearningPlan: async (courseId, goal, dailyMinutes, initialLevel, isCurrent) => {
      await applyWrite(
        () => supabaseLearnerRepository.saveCourseLearningPlan(courseId, goal, dailyMinutes, initialLevel),
        isCurrent,
      );
    },

    recordFlashcardSrs: async (courseId, cardId, rating, intervalsDays) => {
      if (typeof supabaseLearnerRepository.recordFlashcardSrs !== 'function') return;
      const expectedEpoch = sessionEpoch;
      const runSrs = async () => {
        if (sessionEpoch !== expectedEpoch) return;
        const updatedProfile = await supabaseLearnerRepository.recordFlashcardSrs!(
          courseId,
          cardId,
          rating,
          intervalsDays,
        );
        if (sessionEpoch !== expectedEpoch) return;
        set((state) => {
          if (!state.profile || state.profile.id !== updatedProfile.id) {
            return { profile: updatedProfile };
          }
          const mergedSrsByCourse = {
            ...(state.profile.flashcardSrsByCourse ?? {}),
            ...(updatedProfile.flashcardSrsByCourse ?? {}),
          };
          for (const [cid, deck] of Object.entries(updatedProfile.flashcardSrsByCourse ?? {})) {
            mergedSrsByCourse[cid] = {
              ...(state.profile.flashcardSrsByCourse?.[cid] ?? {}),
              ...deck,
            };
          }
          return {
            profile: {
              ...state.profile,
              flashcardSrsByCourse: mergedSrsByCourse,
            },
          };
        });
      };
      const next = srsWriteChain.then(runSrs, runSrs);
      srsWriteChain = next.catch(() => {});
      await next;
    },

    getDailyActivity: async (days = 7) => {
      return supabaseLearnerRepository.getDailyActivity(days);
    },

    getLearningReminders: async () => {
      return supabaseLearnerRepository.getLearningReminders();
    },

    setLearningReminders: async (enabled: boolean) => {
      return supabaseLearnerRepository.setLearningReminders(enabled);
    },

    submitAIPracticeAttempt: async (request: SubmitAIPracticeAttemptRequest) => {
      return supabaseLearnerRepository.submitAIPracticeAttempt(request);
    },

    clearSession: () => {
      readRevision += 1;
      writeRevision += 1;
      sessionEpoch += 1;
      set({ profile: null, isLoading: false });
    },

    resetAll: async () => {
      const resetUseCase = new ResetDemoUseCase(supabaseLearnerRepository);
      await applyWrite(() => resetUseCase.execute());
    },
  };
});

registerSessionResetHandler(() => useLearnerStore.getState().clearSession());
