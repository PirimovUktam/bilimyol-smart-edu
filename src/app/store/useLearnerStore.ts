import { create } from 'zustand';
import { LearnerProfile } from '@/domain/entities/LearnerProfile';
import {
  DailyActivitySummary,
  SubmitAIPracticeAttemptRequest,
  SubmitAnswerAttemptResult,
} from '@/domain/repositories/ILearnerRepository';
import { OnboardingGoal, DailyTimeCommitment, InitialLevel } from '@/core/types/common';
import { isDemoRuntimeActive } from '@/core/runtime/demoRuntime';
import {
  registerLearnerIdentitySyncHandler,
  registerSessionResetHandler,
} from '@/core/runtime/sessionReset';

type LearnerRepoLike =
  | Awaited<typeof import('@/data/repositories/SupabaseLearnerRepository')>['supabaseLearnerRepository']
  | ReturnType<Awaited<typeof import('@/data/repositories/InMemoryDemoFacade')>['getDemoLearnerRepository']>;

let cachedDemoLearnerRepo: LearnerRepoLike | null = null;
let cachedSupabaseLearnerRepo: LearnerRepoLike | null = null;

if (!import.meta.env.PROD && import.meta.env.VITEST) {
  void import('@/data/repositories/SupabaseLearnerRepository').then((m) => {
    cachedSupabaseLearnerRepo = m.supabaseLearnerRepository;
  });
}

function getActiveLearnerRepositorySync(): LearnerRepoLike | null {
  if (!import.meta.env.VITEST && isDemoRuntimeActive()) {
    return cachedDemoLearnerRepo;
  }
  return cachedSupabaseLearnerRepo;
}

async function getLearnerRepository(): Promise<LearnerRepoLike> {
  if (!import.meta.env.VITEST && isDemoRuntimeActive()) {
    cachedDemoLearnerRepo = (await import('@/data/repositories/InMemoryDemoFacade')).getDemoLearnerRepository();
    return cachedDemoLearnerRepo;
  }
  if (!cachedSupabaseLearnerRepo) {
    cachedSupabaseLearnerRepo = (await import('@/data/repositories/SupabaseLearnerRepository')).supabaseLearnerRepository;
  }
  return cachedSupabaseLearnerRepo;
}

interface LearnerState {
  profile: LearnerProfile | null;
  isLoading: boolean;
  loadProfile: (options?: { preferCached?: boolean }) => Promise<void>;
  syncProfileSnapshot: (nextProfile: LearnerProfile) => void;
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

    loadProfile: async (options) => {
      if (options?.preferCached) {
        const syncRepo = getActiveLearnerRepositorySync();
        const cached =
          syncRepo &&
          'getCachedProfile' in syncRepo &&
          typeof syncRepo.getCachedProfile === 'function'
            ? syncRepo.getCachedProfile()
            : null;
        if (cached) {
          const current = get().profile;
          if (!current || current.id === cached.id) {
            writeRevision += 1;
            set({ profile: cached, isLoading: false });
            return;
          }
        }
      }
      await applyRead(async () => {
        const repo = getActiveLearnerRepositorySync() ?? (await getLearnerRepository());
        if (options?.preferCached) {
          const cached =
            'getCachedProfile' in repo && typeof repo.getCachedProfile === 'function'
              ? repo.getCachedProfile()
              : null;
          if (cached) return cached;
        }
        return repo.getProfile();
      }, true);
    },

    syncProfileSnapshot: (nextProfile: LearnerProfile) => {
      const current = get().profile;
      if (current && current.id !== nextProfile.id) {
        return;
      }
      writeRevision += 1;
      set({ profile: nextProfile, isLoading: false });
    },

    setSelectedCourse: async (courseId: string, isCurrent) => {
      // Course selection can be replaced while its profile write is in flight.
      const baseProfile = get().profile ?? undefined;
      await applyWrite(
        async () => {
          const repo = getActiveLearnerRepositorySync() ?? (await getLearnerRepository());
          return repo.updateProfile(
            { selectedCourseId: courseId },
            { isCurrent, skipPreRead: true, baseProfile },
          );
        },
        isCurrent,
      );
    },

    saveStudyPreferences: async (goal, dailyMinutes) => {
      await applyWrite(async () => {
        const repo = getActiveLearnerRepositorySync() ?? (await getLearnerRepository());
        return repo.updateProfile({
          goal,
          dailyMinutes,
        });
      });
    },

    saveCourseLearningPlan: async (courseId, goal, dailyMinutes, initialLevel, isCurrent) => {
      await applyWrite(
        async () => {
          const repo = getActiveLearnerRepositorySync() ?? (await getLearnerRepository());
          return repo.saveCourseLearningPlan(courseId, goal, dailyMinutes, initialLevel);
        },
        isCurrent,
      );
    },

    recordFlashcardSrs: async (courseId, cardId, rating, intervalsDays) => {
      const expectedEpoch = sessionEpoch;
      const repo = getActiveLearnerRepositorySync() ?? (await getLearnerRepository());
      if (sessionEpoch !== expectedEpoch || typeof repo.recordFlashcardSrs !== 'function') return;
      const runSrs = async () => {
        if (sessionEpoch !== expectedEpoch) return;
        const updatedProfile = await repo.recordFlashcardSrs!(
          courseId,
          cardId,
          rating,
          intervalsDays,
        );
        if (sessionEpoch !== expectedEpoch) return;
        set((state) => {
          if (state.profile && state.profile.id !== updatedProfile.id) {
            return state;
          }
          writeRevision += 1;
          if (!state.profile) {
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
      const repo = getActiveLearnerRepositorySync() ?? (await getLearnerRepository());
      return repo.getDailyActivity(days);
    },

    getLearningReminders: async () => {
      const repo = getActiveLearnerRepositorySync() ?? (await getLearnerRepository());
      return repo.getLearningReminders();
    },

    setLearningReminders: async (enabled: boolean) => {
      const repo = getActiveLearnerRepositorySync() ?? (await getLearnerRepository());
      return repo.setLearningReminders(enabled);
    },

    submitAIPracticeAttempt: async (request: SubmitAIPracticeAttemptRequest) => {
      const repo = getActiveLearnerRepositorySync() ?? (await getLearnerRepository());
      return repo.submitAIPracticeAttempt(request);
    },

    clearSession: () => {
      cachedDemoLearnerRepo = null;
      readRevision += 1;
      writeRevision += 1;
      sessionEpoch += 1;
      set({ profile: null, isLoading: false });
    },

    resetAll: async () => {
      const [{ ResetDemoUseCase }, repo] = await Promise.all([
        import('@/domain/usecases/ResetDemoUseCase'),
        getLearnerRepository(),
      ]);
      const resetUseCase = new ResetDemoUseCase(repo);
      await applyWrite(() => resetUseCase.execute());
    },
  };
});

registerSessionResetHandler(() => useLearnerStore.getState().clearSession());
registerLearnerIdentitySyncHandler((nextProfile) => {
  const currentLearner = useLearnerStore.getState().profile;
  if (currentLearner && currentLearner.id === nextProfile.id) {
    useLearnerStore.setState({
      profile: {
        ...currentLearner,
        name: nextProfile.firstName,
        firstName: nextProfile.firstName,
        lastName: nextProfile.lastName,
        avatarUrl: nextProfile.avatarUrl ?? '',
      },
    });
  }
});
