import {
  ILearnerRepository,
  AnswerAttemptRecord,
  PlacementAttemptData,
  PlacementAnswerEvaluation,
  ReinforcementCompletionContext,
  ReinforcementCompletionResult,
  SubmitAnswerAttemptRequest,
  SubmitAnswerAttemptResult,
  DailyActivitySummary,
  LessonQuestionVariantState,
  RequestQuestionVariantResult,
  VariantIssueMeta,
} from '../../domain/repositories/ILearnerRepository';
import { FlashcardSrsBucket, FlashcardSrsEntry, LearnerProfile } from '../../domain/entities/LearnerProfile';
import type { CefrLevelId } from '../../domain/entities/Question';
import { computeNextFlashcardSrs } from '@/domain/personalization/FlashcardSrsEngine';
import { normalizeUzbekData, updatedCourseText } from '@/core/locales/uzbekAlphabet';
import type { PlacementSession } from '@/domain/entities/Assessment';
import { learningDate } from '@/core/utils/learningDate';
import { SkillScore } from '../../domain/entities/SkillScore';
import type { InMemoryLearnerRepository } from './InMemoryLearnerRepository';
import { sanitizeQuestion, supabaseLessonRepository } from './SupabaseLessonRepository';
import { isDemoRuntimeActive } from '@/core/runtime/demoRuntime';
import { supabase, isSupabaseConfigured } from '../../core/config/supabase';
import { requireAuthenticatedUser } from '@/core/utils/authenticatedUser';
import { extractSafeProfileMetadata } from '@/core/utils/accountLinking';
import { parsePlacementDifficulty } from '@/domain/placement/placementDifficulty';

const PLACEMENT_CEFR_LEVELS: readonly CefrLevelId[] = ['Pre-A1', 'A1', 'A2', 'B1', 'B2', 'C1', 'C2'];

function readPlacementCefr(value: unknown): CefrLevelId | undefined {
  return typeof value === 'string' && (PLACEMENT_CEFR_LEVELS as readonly string[]).includes(value)
    ? value as CefrLevelId
    : undefined;
}

/**
 * Resolves which course a lesson belongs to: explicit caller context first,
 * then the lesson repository chain (curated lessons → generated lessons →
 * seeds). Returns null when the lesson is unknown — callers must NOT fall
 * back to a hardcoded course (that is exactly what caused cross-course mixing).
 */
export async function resolveLessonCourseId(
  lessonId: string,
  explicitCourseId?: string | null,
  lessonRepo: { getLessonById(id: string): Promise<{ courseId: string } | null> } = supabaseLessonRepository
): Promise<string | null> {
  if (explicitCourseId) return explicitCourseId;
  try {
    const lesson = await lessonRepo.getLessonById(lessonId);
    return lesson?.courseId || null;
  } catch {
    return null;
  }
}

const LOCAL_SRS_STORAGE_PREFIX = 'bilimyol_srs:';
const LOCAL_PLACEMENT_STORAGE_PREFIX = 'bilimyol_placement:';

interface LocalPlacementMeta {
  placementScoreByCourse?: Record<string, number>;
  placementCefrByCourse?: Record<string, CefrLevelId>;
  placementSkillScoresByCourse?: Record<string, Record<string, SkillScore>>;
}

function readLocalPlacementMeta(userId: string): LocalPlacementMeta {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(`${LOCAL_PLACEMENT_STORAGE_PREFIX}${userId}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    return parsed && typeof parsed === 'object' ? (parsed as LocalPlacementMeta) : {};
  } catch {
    return {};
  }
}

function writeLocalPlacementMeta(userId: string, meta: LocalPlacementMeta): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${LOCAL_PLACEMENT_STORAGE_PREFIX}${userId}`, JSON.stringify(meta));
  } catch { /* Device storage is optional. */ }
}

const FLASHCARD_SRS_BUCKETS: readonly FlashcardSrsBucket[] = ['need_practice', 'learning', 'review', 'mastered'];

export function normalizeFlashcardSrsEntry(cardId: string, raw: unknown): FlashcardSrsEntry | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const record = raw as Record<string, unknown>;
  const status: FlashcardSrsEntry['status'] = record.status === 'remembered' ? 'remembered' : 'need_practice';
  const reviewCount = typeof record.reviewCount === 'number' && Number.isFinite(record.reviewCount)
    ? Math.max(0, Math.trunc(record.reviewCount))
    : 0;
  let intervalDays: number;
  if (typeof record.intervalDays === 'number' && Number.isFinite(record.intervalDays)) {
    intervalDays = Math.max(0, Math.trunc(record.intervalDays));
  } else if (typeof record.intervalBucket === 'number' && Number.isFinite(record.intervalBucket)) {
    const b = Math.trunc(record.intervalBucket);
    intervalDays = b <= 0 ? 0 : b === 1 ? 1 : b === 2 ? 3 : 7;
  } else {
    intervalDays = status === 'remembered' ? 1 : 0;
  }
  const rawBucket = typeof record.bucket === 'string' ? record.bucket : '';
  const bucket: FlashcardSrsBucket = (FLASHCARD_SRS_BUCKETS as readonly string[]).includes(rawBucket)
    ? (rawBucket as FlashcardSrsBucket)
    : status === 'need_practice'
      ? 'need_practice'
      : intervalDays >= 7
        ? 'mastered'
        : intervalDays >= 3
          ? 'review'
          : 'learning';
  return {
    cardId: typeof record.cardId === 'string' && record.cardId.trim() ? record.cardId : cardId,
    status,
    bucket,
    reviewCount,
    intervalDays,
    lastReviewedAt: typeof record.lastReviewedAt === 'string' ? record.lastReviewedAt : '',
    nextReviewAt: typeof record.nextReviewAt === 'string' ? record.nextReviewAt : '',
  };
}

function isFlashcardSrsEntryNewer(
  candidate: FlashcardSrsEntry,
  baseline: FlashcardSrsEntry,
): boolean {
  const candidateMs = Date.parse(candidate.lastReviewedAt);
  const baselineMs = Date.parse(baseline.lastReviewedAt);
  const cValid = Number.isFinite(candidateMs);
  const bValid = Number.isFinite(baselineMs);
  if (cValid && bValid && candidateMs !== baselineMs) {
    return candidateMs > baselineMs;
  }
  if (cValid !== bValid) {
    return cValid;
  }
  return candidate.reviewCount > baseline.reviewCount;
}

export function mergeFlashcardSrsMaps(
  remote: Record<string, Record<string, FlashcardSrsEntry>>,
  local: Record<string, Record<string, FlashcardSrsEntry>>,
): {
  merged: Record<string, Record<string, FlashcardSrsEntry>>;
  pendingSync: Array<{ courseId: string; cardId: string; entry: FlashcardSrsEntry }>;
} {
  const merged: Record<string, Record<string, FlashcardSrsEntry>> = {};
  for (const [courseId, deck] of Object.entries(remote)) {
    merged[courseId] = { ...deck };
  }
  const pendingSync: Array<{ courseId: string; cardId: string; entry: FlashcardSrsEntry }> = [];
  for (const [courseId, localDeck] of Object.entries(local)) {
    if (!localDeck || typeof localDeck !== 'object') continue;
    for (const [cardId, rawLocal] of Object.entries(localDeck)) {
      const normalizedLocal = normalizeFlashcardSrsEntry(cardId, rawLocal);
      if (!normalizedLocal) continue;
      const existingRemote = merged[courseId]?.[cardId];
      if (!existingRemote || isFlashcardSrsEntryNewer(normalizedLocal, existingRemote)) {
        merged[courseId] ??= {};
        merged[courseId][cardId] = normalizedLocal;
        pendingSync.push({ courseId, cardId, entry: normalizedLocal });
      }
    }
  }
  return { merged, pendingSync };
}

export function clearLocalLearnerCaches(userId: string): void {
  if (!userId) return;
  supabaseLearnerRepository.clearCachedProfile(userId);
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(`${LOCAL_SRS_STORAGE_PREFIX}${userId}`);
    window.localStorage.removeItem(`${LOCAL_PLACEMENT_STORAGE_PREFIX}${userId}`);
  } catch { /* Device storage is optional. */ }
}

function readLocalFlashcardSrs(userId: string): Record<string, Record<string, FlashcardSrsEntry>> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(`${LOCAL_SRS_STORAGE_PREFIX}${userId}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const normalized: Record<string, Record<string, FlashcardSrsEntry>> = {};
    for (const [courseId, deck] of Object.entries(parsed as Record<string, unknown>)) {
      if (!deck || typeof deck !== 'object' || Array.isArray(deck)) continue;
      for (const [cardId, rawEntry] of Object.entries(deck as Record<string, unknown>)) {
        const entry = normalizeFlashcardSrsEntry(cardId, rawEntry);
        if (!entry) continue;
        normalized[courseId] ??= {};
        normalized[courseId][cardId] = entry;
      }
    }
    return normalized;
  } catch {
    return {};
  }
}

function writeLocalFlashcardSrs(
  userId: string,
  srs: Record<string, Record<string, FlashcardSrsEntry>>,
): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(`${LOCAL_SRS_STORAGE_PREFIX}${userId}`, JSON.stringify(srs));
  } catch { /* Device storage is optional. */ }
}

export class SupabaseLearnerRepository implements ILearnerRepository {
  private demoReminders = true;
  private srsQueue: Promise<unknown> = Promise.resolve();
  private cachedProfile: LearnerProfile | null = null;

  clearCachedProfile(userId?: string): void {
    if (!userId || this.cachedProfile?.id === userId) {
      this.cachedProfile = null;
    }
  }

  async getLearningReminders(): Promise<boolean> {
    if (isDemoRuntimeActive() || !isSupabaseConfigured) return this.demoReminders;
    const user = await this.requireAuthenticatedUser();
    const { data, error } = await supabase.from('user_preferences').select('notifications_enabled')
      .eq('user_id', user.id).maybeSingle();
    if (error) throw error;
    return data?.notifications_enabled ?? true;
  }

  async setLearningReminders(enabled: boolean): Promise<boolean> {
    if (isDemoRuntimeActive() || !isSupabaseConfigured) {
      this.demoReminders = enabled;
      return enabled;
    }
    const { data, error } = await supabase.rpc('set_learning_reminders', { p_enabled: enabled });
    if (error || typeof data !== 'boolean') throw error ?? new Error('Eslatma sozlamasi saqlanmadi.');
    return data;
  }

  private fallbackRepo?: Promise<InMemoryLearnerRepository>;

  private demoRepository() {
    this.fallbackRepo ??= import('./InMemoryLearnerRepository').then((module) =>
      new module.InMemoryLearnerRepository(typeof window === 'undefined' ? undefined : () => window.sessionStorage),
    );
    return this.fallbackRepo;
  }
  get supportsNodeCompletion(): boolean {
    return isDemoRuntimeActive() || !isSupabaseConfigured;
  }

  get supportsServerPlacementPersistence(): boolean {
    return isSupabaseConfigured && !isDemoRuntimeActive();
  }

  get supportsServerReinforcementPersistence(): boolean {
    return isSupabaseConfigured && !isDemoRuntimeActive();
  }

  private async requireAuthenticatedUser() {
    return requireAuthenticatedUser();
  }

  async getCurrentProfile(): Promise<LearnerProfile> {
    return this.getProfile();
  }

  private async loadFlashcardSrs(
    userId: string,
  ): Promise<Record<string, Record<string, FlashcardSrsEntry>>> {
    const cached = readLocalFlashcardSrs(userId);
    try {
      const { data, error } = await supabase
        .from('learner_flashcard_srs')
        .select('course_id, card_id, state')
        .eq('user_id', userId);
      if (error || !Array.isArray(data)) {
        return cached;
      }
      const remote: Record<string, Record<string, FlashcardSrsEntry>> = {};
      for (const row of data as Array<{ course_id?: unknown; card_id?: unknown; state?: unknown }>) {
        if (typeof row.course_id !== 'string' || typeof row.card_id !== 'string') continue;
        const normalized = normalizeFlashcardSrsEntry(row.card_id, row.state);
        if (!normalized) continue;
        remote[row.course_id] ??= {};
        remote[row.course_id][row.card_id] = normalized;
      }
      const { merged, pendingSync } = mergeFlashcardSrsMaps(remote, cached);
      writeLocalFlashcardSrs(userId, merged);
      if (pendingSync.length > 0) {
        try {
          const rows = pendingSync.map(({ courseId, cardId, entry }) => ({
            user_id: userId,
            course_id: courseId,
            card_id: cardId,
            state: entry,
            updated_at: entry.lastReviewedAt || new Date().toISOString(),
          }));
          const { error: replayError } = await supabase
            .from('learner_flashcard_srs')
            .upsert(rows, { onConflict: 'user_id,course_id,card_id' });
          if (replayError) {
            console.warn('Failed to replay offline flashcard SRS to Supabase:', replayError.message);
          }
        } catch (err) {
          console.warn('Offline flashcard SRS replay skipped:', err);
        }
      }
      return merged;
    } catch {
      return cached;
    }
  }

  async getProfile(): Promise<LearnerProfile> {
    if (isDemoRuntimeActive() || !isSupabaseConfigured) {
      return (await this.demoRepository()).getProfile();
    }

    try {
      const user = await this.requireAuthenticatedUser();

      const [profileRes, learner, gamification, scores, progress, reinforcement, flashcardSrsByCourse] = await Promise.all([
        supabase
          .from('profiles')
          .select('id, first_name, last_name, display_name, email, avatar_url, role, account_status, created_at, updated_at')
          .eq('id', user.id)
          .maybeSingle(),
        supabase.from('learner_profiles').select('*').eq('user_id', user.id).maybeSingle(),
        supabase.from('gamification_profiles').select('*').eq('user_id', user.id).maybeSingle(),
        supabase.from('learner_skill_scores').select('*').eq('user_id', user.id),
        supabase.from('lesson_progress').select('lesson_id, status').eq('user_id', user.id).eq('status', 'completed'),
        supabase.from('reinforcement_attempts').select('reinforcement_node_id, is_correct')
          .eq('user_id', user.id).eq('is_correct', true),
        this.loadFlashcardSrs(user.id),
      ]);
      if (profileRes.error) throw profileRes.error;
      let userProfileData = profileRes.data;

      // If public.profiles row is missing or empty, provision it
      if (!userProfileData || !userProfileData.first_name) {
        const safeMeta = extractSafeProfileMetadata(user);
        const resolvedFirst = safeMeta.firstName || (user.email ? user.email.split('@')[0] : 'Foydalanuvçi');
        const resolvedLast = safeMeta.lastName;
        const resolvedDisplay = resolvedLast ? `${resolvedFirst} ${resolvedLast}` : resolvedFirst;

        const editableProfile = {
            first_name: resolvedFirst,
            last_name: resolvedLast,
            display_name: resolvedDisplay,
            avatar_url: safeMeta.avatarUrl || null,
            updated_at: new Date().toISOString(),
        };
        // Existing profiles permit only safe-column UPDATE. A normal upsert
        // also updates id/email and fails the anti-escalation column grants.
        const provision = userProfileData
          ? supabase.from('profiles').update(editableProfile).eq('id', user.id)
          : supabase.from('profiles').upsert(
              { id: user.id, email: user.email || '', ...editableProfile },
              { onConflict: 'id', ignoreDuplicates: true }
            );
        const { error: provisionError } = await provision;
        if (provisionError) throw provisionError;
        const { data: provisioned, error: readError } = await supabase.from('profiles')
          .select('id, first_name, last_name, display_name, email, avatar_url, role, account_status, created_at, updated_at')
          .eq('id', user.id).single();
        if (readError) throw readError;
        userProfileData = provisioned;
      }

      for (const response of [learner, gamification, scores, progress, reinforcement]) {
        if (response.error) throw response.error;
      }
      const learnerData = learner.data;
      const gamifyData = gamification.data;
      const scoreRows = scores.data;
      const progressRows = progress.data;
      const reinfRows = reinforcement.data;

      const completedLessonIds = (progressRows || []).map((row) => row.lesson_id);
      let completedNodeIds = [...completedLessonIds];
      if (completedLessonIds.length > 0) {
        const { data: nodeRows, error: nodeError } = await supabase
          .from('roadmap_nodes')
          .select('id, target_lesson_id')
          .in('target_lesson_id', completedLessonIds)
          .eq('is_active', true);
        if (nodeError) throw nodeError;
        completedNodeIds = [
          ...new Set([
            ...completedNodeIds,
            ...(nodeRows || []).map((row) => row.id),
          ]),
        ];
      }

      const scoresByCourse: Record<string, Record<string, SkillScore>> = {};
      if (scoreRows) {
        for (const row of scoreRows) {
          scoresByCourse[row.course_id] = scoresByCourse[row.course_id] || {};
          scoresByCourse[row.course_id][row.skill_id] = {
            skillId: row.skill_id,
            courseId: row.course_id,
            score: row.score,
            lastUpdated: new Date(row.last_updated).getTime(),
            masteryLevel: row.mastery_level,
            isWeakestFocus: row.is_weakest_focus,
          };
        }
      }

      const firstName = userProfileData?.first_name ||
        user.user_metadata?.first_name ||
        (user.email ? user.email.split('@')[0] : 'Foydalanuvçi');
      const lastName = userProfileData?.last_name || user.user_metadata?.last_name || '';

      const localPlacement = readLocalPlacementMeta(user.id);

      const resolvedRole = (
        userProfileData?.role === 'student' ||
        userProfileData?.role === 'teacher' ||
        userProfileData?.role === 'moderator' ||
        userProfileData?.role === 'admin' ||
        userProfileData?.role === 'super_admin'
      ) ? userProfileData.role : 'student';
      const resolvedAccountStatus = userProfileData?.account_status === 'suspended' ? 'suspended' : 'active';

      const loadedProfile: LearnerProfile = {
        id: user.id,
        name: firstName,
        firstName,
        lastName,
        email: user.email || userProfileData?.email || '',
        avatarUrl: userProfileData?.avatar_url || '',
        role: resolvedRole,
        accountStatus: resolvedAccountStatus,
         selectedCourseId: learnerData?.selected_course_id || '',
        goal: learnerData?.goal || 'mastery',
        dailyMinutes: learnerData?.daily_minutes || 15,
        initialLevel: learnerData?.initial_level || 'intermediate',
        courseLevels: learnerData?.course_levels ?? {},
        xp: gamifyData?.xp || 0,
        streakDays: gamifyData?.streak_days ?? 0,
        lastActiveDate: gamifyData?.last_activity_date ?? '',
        scoresByCourse,
        placementScoreByCourse: localPlacement.placementScoreByCourse ?? {},
        placementCefrByCourse: localPlacement.placementCefrByCourse ?? {},
        placementSkillScoresByCourse: localPlacement.placementSkillScoresByCourse ?? {},
        completedLessonIds,
        completedNodeIds,
        completedReinforcementIds: (reinfRows || []).map((r) => r.reinforcement_node_id),
        flashcardSrsByCourse,
        createdAt: new Date(learnerData?.created_at || Date.now()).getTime(),
      };
      this.cachedProfile = loadedProfile;
      return loadedProfile;
    } catch (err) {
      console.warn('Error fetching Supabase learner profile:', err);
      throw err;
    }
  }

  async updateProfile(updates: Partial<LearnerProfile>): Promise<LearnerProfile> {
    if (isDemoRuntimeActive() || !isSupabaseConfigured) {
      return (await this.demoRepository()).updateProfile(updates);
    }

    try {
      const user = await this.requireAuthenticatedUser();

      const currentProfile = await this.getProfile();

      // Sync public.profiles if name/names/avatar are updated
      if (updates.name !== undefined || updates.firstName !== undefined || updates.lastName !== undefined || updates.avatarUrl !== undefined) {
        const newFirst = updates.firstName || updates.name || currentProfile.firstName || 'Foydalanuvçi';
        const newLast = updates.lastName ?? currentProfile.lastName ?? '';
        const newDisplay = newLast ? `${newFirst} ${newLast}` : newFirst;

        const { error: profileUpdateError } = await supabase.from('profiles').update({
          first_name: newFirst,
          last_name: newLast,
          display_name: newDisplay,
          avatar_url: updates.avatarUrl ?? currentProfile.avatarUrl ?? null,
          updated_at: new Date().toISOString(),
        }).eq('id', user.id);
        if (profileUpdateError) throw profileUpdateError;
      }

      // Only write the caller's changes. Replaying a previously read profile
      // can revert a course or preference changed by another tab/request.
      const preferences: Record<string, unknown> = {};
      if (updates.selectedCourseId !== undefined) preferences.selected_course_id = updates.selectedCourseId;
      if (updates.goal !== undefined) preferences.goal = updates.goal;
      if (updates.dailyMinutes !== undefined) preferences.daily_minutes = updates.dailyMinutes;
      if (updates.initialLevel !== undefined) preferences.initial_level = updates.initialLevel;
      if (Object.keys(preferences).length > 0) {
        const { error: learnerUpdateError } = await supabase.from('learner_profiles').upsert({
          user_id: user.id,
          ...preferences,
          updated_at: new Date().toISOString(),
        });
        if (learnerUpdateError) throw learnerUpdateError;
      }

      if (
        updates.placementScoreByCourse !== undefined ||
        updates.placementCefrByCourse !== undefined ||
        updates.placementSkillScoresByCourse !== undefined
      ) {
        const existingLocal = readLocalPlacementMeta(user.id);
        writeLocalPlacementMeta(user.id, {
          placementScoreByCourse: updates.placementScoreByCourse ?? existingLocal.placementScoreByCourse,
          placementCefrByCourse: updates.placementCefrByCourse ?? existingLocal.placementCefrByCourse,
          placementSkillScoresByCourse:
            updates.placementSkillScoresByCourse ?? existingLocal.placementSkillScoresByCourse,
        });
      }

      // Report persisted values, never a locally merged success payload.
      return await this.getProfile();
    } catch (err) {
      console.warn('Error updating Supabase learner profile:', err);
      throw err;
    }
  }

  async saveCourseLearningPlan(courseId: string, goal: LearnerProfile['goal'],
    dailyMinutes: LearnerProfile['dailyMinutes'], initialLevel: LearnerProfile['initialLevel']): Promise<LearnerProfile> {
    if (isDemoRuntimeActive() || !isSupabaseConfigured) {
      const repo = await this.demoRepository();
      const profile = await repo.getProfile();
      return repo.updateProfile({
        goal, dailyMinutes, initialLevel, courseLevels: { ...profile.courseLevels, [courseId]: initialLevel },
      });
    }
    const { error } = await supabase.rpc('save_course_learning_plan', {
      p_course_id: courseId, p_goal: goal, p_daily_minutes: dailyMinutes, p_level: initialLevel,
    });
    if (error) throw new Error(error.message);
    return this.getProfile();
  }

  async saveSkillScores(courseId: string, scores: Record<string, SkillScore>): Promise<void> {
    if (isDemoRuntimeActive() || !isSupabaseConfigured) {
      return (await this.demoRepository()).saveSkillScores(courseId, scores);
    }

    try {
       await this.requireAuthenticatedUser();

      const { error } = await supabase.rpc('recalculate_skill_scores', {
        p_course_id: courseId,
      });
      if (error) throw error;
    } catch (err) {
      console.warn('Error recalculating skill scores in Supabase:', err);
      throw err;
    }
  }

  async savePlacementAttempt(data: PlacementAttemptData): Promise<string> {
    if (isDemoRuntimeActive() || !isSupabaseConfigured) {
      return (await this.demoRepository()).savePlacementAttempt(data);
    }

    try {
       await this.requireAuthenticatedUser();

      const { data: result, error } = await supabase.rpc('save_placement_attempt', {
        p_course_id: data.courseId,
        p_submissions: data.submissions.map((submission) => ({
          question_id: submission.questionId,
          selected_index: submission.selectedIndex,
        })),
        p_idempotency_key: `placement_${data.courseId}_${new Date().toISOString().slice(0, 10)}`,
      });

      if (error || !result?.attempt_id) {
        throw new Error(error?.message || 'Placement natijasini serverga saqlab bölmadi.');
      }

      return String(result.attempt_id);
    } catch (err) {
      console.warn('Exception saving placement attempt to Supabase:', err);
      throw err;
    }
  }

  async advancePlacement(courseId: string, answer?: { sessionId: string; questionId: string; selectedIndex: number },
    restart = false): Promise<PlacementSession> {
    const { data, error } = await supabase.rpc('advance_placement', {
      p_course_id: courseId,
      ...(answer && { p_session_id: answer.sessionId, p_question_id: answer.questionId, p_selected_index: answer.selectedIndex }),
      ...(restart && { p_restart: true }),
    });
    if (error || !data?.session_id || (!data.question && !data.result)) {
      throw new Error(error?.code === '22023' || error?.code === '42501'
        ? error.message : 'Diagnostika bilan boğlanib bölmadi. Qayta urinib köring.');
    }
    const q = data.question;
    const review = data.result?.answers.map((a: {
      question_id: string; selected_index: number; is_correct: boolean; time_spent_seconds: number;
      question_text: string; selected_option: string; correct_option: string; explanation: string;
      cefr_level?: string | null; difficulty?: string | null; skill_id?: string | null;
    }) => ({
      questionId: a.question_id, selectedIndex: a.selected_index, isCorrect: a.is_correct,
      timeSpentSeconds: a.time_spent_seconds, questionText: updatedCourseText(a.question_text, courseId),
      selectedOption: updatedCourseText(a.selected_option, courseId),
      correctOption: updatedCourseText(a.correct_option, courseId),
      explanation: updatedCourseText(a.explanation, courseId),
      ...(typeof a.skill_id === 'string' && a.skill_id.trim() ? { skillId: a.skill_id } : {}),
      ...(readPlacementCefr(a.cefr_level) ? { cefrLevel: readPlacementCefr(a.cefr_level) } : {}),
      ...(parsePlacementDifficulty(a.difficulty)
        ? { difficulty: parsePlacementDifficulty(a.difficulty)! }
        : {}),
    }));
    return {
      id: data.session_id, number: data.question_number, total: data.total_questions,
      wasReset: data.reset, canRetake: data.can_retake,
      question: q ? {
        id: q.id, courseId: q.course_id, skillId: q.skill_id, text: updatedCourseText(q.text, courseId),
        ...(typeof q.text_ru === 'string' && q.text_ru.trim() ? { textRu: q.text_ru } : {}),
        options: Array.isArray(q.options) ? q.options.map((text: string) => updatedCourseText(text, courseId)) : [],
        ...(Array.isArray(q.options_ru) && q.options_ru.length > 0 ? { optionsRu: q.options_ru } : {}),
        contextSnippet: q.context_snippet, formulaLatex: q.formula_latex,
        audioSimText: q.audio_sim_text, audioSimSpeaker: q.audio_sim_speaker,
        ...(parsePlacementDifficulty(q.difficulty)
          ? { difficulty: parsePlacementDifficulty(q.difficulty)! }
          : {}),
        ...(readPlacementCefr(q.cefr_level) ? { cefrLevel: readPlacementCefr(q.cefr_level) } : {}),
        explanation: '',
      } : null,
      result: data.result ? {
        assessmentId: data.result.attempt_id, courseId, weakestSkillId: data.result.weakest_skill_id ?? '',
        submissions: review, review, timestamp: Date.parse(data.result.completed_at),
      } : null,
    };
  }

  async evaluatePlacementAnswer(
    courseId: string,
    questionId: string,
    selectedIndex: number
  ): Promise<PlacementAnswerEvaluation> {
    if (isDemoRuntimeActive() || !isSupabaseConfigured) {
      return (await this.demoRepository()).evaluatePlacementAnswer(courseId, questionId, selectedIndex);
    }

    const { data, error } = await supabase.rpc('evaluate_placement_answer', {
      p_course_id: courseId,
      p_question_id: questionId,
      p_selected_index: selectedIndex,
    });

    if (error || !data || typeof data.is_correct !== 'boolean') {
      throw new Error(error?.message || 'Javobni serverda tekşirib bölmadi.');
    }

    return { isCorrect: Boolean(data.is_correct) };
  }

  async markLessonCompleted(lessonId: string, courseId?: string | null): Promise<void> {
    if (isDemoRuntimeActive() || !isSupabaseConfigured) {
      await (await this.demoRepository()).markLessonCompleted(lessonId, courseId);
      return;
    }

    try {
      await this.requireAuthenticatedUser();

      const resolvedCourseId = await resolveLessonCourseId(lessonId, courseId);
      if (!resolvedCourseId) {
        throw new Error(`Dars kursi aniqlanmadi: ${lessonId}`);
      }

      const { data, error } = await supabase.rpc('complete_lesson', {
        p_lesson_id: lessonId,
        p_course_id: resolvedCourseId,
      });
      if (error || data?.completed !== true) throw error || new Error('Dars yakuni serverda tasdiqlanmadi.');
    } catch (err) {
      console.warn('Error marking lesson completed in Supabase:', err);
      throw err;
    }
  }

  async markNodeCompleted(nodeId: string): Promise<void> {
    if (isDemoRuntimeActive() || !isSupabaseConfigured) return (await this.demoRepository()).markNodeCompleted(nodeId);
    throw new Error(`Roadmap node completion is not available through the production contract: ${nodeId}`);
  }

  async markReinforcementCompleted(reinforcementId: string, context?: ReinforcementCompletionContext): Promise<ReinforcementCompletionResult | void> {
    if (isDemoRuntimeActive() || !isSupabaseConfigured) {
      await (await this.demoRepository()).markReinforcementCompleted(reinforcementId, context);
      return;
    }

    if (!context?.courseId || !context?.skillId || !context?.questionId) {
      throw new Error(`Mustahkamlaş uçun course/skill/question konteksti yetişmaydi: ${reinforcementId}`);
    }

    try {
      const { data, error } = await supabase.rpc('complete_reinforcement', {
        p_reinforcement_node_id: reinforcementId,
        p_course_id: context.courseId,
        p_skill_id: context.skillId,
        p_question_id: context.questionId,
        p_xp_awarded: context.xpAwarded,
      });
      if (error || !data) throw error || new Error('Mustahkamlaş serverda saqlanmadi.');
      if (
        typeof data.old_score !== 'number' || !Number.isFinite(data.old_score) ||
        data.old_score < 0 || data.old_score > 100 ||
        typeof data.new_score !== 'number' || !Number.isFinite(data.new_score) ||
        data.new_score < 0 || data.new_score > 100 ||
        typeof data.xp_awarded !== 'number' || !Number.isInteger(data.xp_awarded) ||
        data.xp_awarded < 0 || typeof data.already_processed !== 'boolean'
      ) {
        throw new Error('Mustahkamlaş server natijasi notöğri.');
      }
      return {
        oldScore: data.old_score,
        newScore: data.new_score,
        xpAwarded: data.xp_awarded,
        alreadyProcessed: data.already_processed,
      };
    } catch (err) {
      console.warn('Error marking reinforcement completed in Supabase:', err);
      throw err;
    }
  }

  async submitAnswerAttempt(request: SubmitAnswerAttemptRequest): Promise<SubmitAnswerAttemptResult> {
    if (isDemoRuntimeActive() || !isSupabaseConfigured) {
      return (await this.demoRepository()).submitAnswerAttempt(request);
    }

    try {
      const user = await this.requireAuthenticatedUser();

      const { data, error } = await supabase.rpc('submit_answer_attempt', {
        p_user_id: user.id,
        p_course_id: request.courseId,
        p_skill_id: request.skillId,
        p_lesson_id: request.lessonId || 'general',
        p_question_id: request.questionId,
        p_selected_index: request.selectedIndex,
        p_selected_text: request.selectedAnswer,
        p_idempotency_key: request.idempotencyKey || null,
      });

      if (error || !data) {
        throw new Error(error?.message || 'Javob serverda saqlanmadi.');
      }

      let correctOption: string | undefined = data.is_correct ? request.selectedAnswer : undefined;
      let explanation = data.explanation || 'Javob baholandi.';
      if (!data.is_correct) {
        try {
          const { data: feedback } = await supabase.rpc('get_mistake_feedback', {
            p_course_id: request.courseId,
            p_skill_id: request.skillId,
            p_question_id: request.questionId,
          });
          if (typeof feedback?.correctOption === 'string') correctOption = updatedCourseText(feedback.correctOption, request.courseId);
          if (typeof feedback?.explanation === 'string' && feedback.explanation) explanation = feedback.explanation;
        } catch {
          // Scoring has already committed. Keep that result usable.
        }
      }
      const result: SubmitAnswerAttemptResult = {
        isCorrect: Boolean(data.is_correct),
        explanation: updatedCourseText(explanation, request.courseId),
        correctOption,
        newSkillScore: typeof data.new_skill_score === 'number' ? data.new_skill_score : 50,
        overallScore: typeof data.overall_score === 'number' ? data.overall_score : 50,
        xpAwarded: typeof data.xp_awarded === 'number' ? data.xp_awarded : 0,
        totalXp: typeof data.total_xp === 'number' ? data.total_xp : undefined,
        totalAttempts: typeof data.total_attempts === 'number' ? data.total_attempts : undefined,
        correctAttempts: typeof data.correct_attempts === 'number' ? data.correct_attempts : undefined,
        alreadyProcessed: Boolean(data.already_processed),
      };

       return result;
    } catch (err) {
      console.warn('Exception during submitAnswerAttempt RPC:', err);
      throw err;
    }
  }

  async recordAnswerAttempt(attempt: Omit<AnswerAttemptRecord, 'id' | 'timestamp'>): Promise<AnswerAttemptRecord> {
    if (isDemoRuntimeActive() || !isSupabaseConfigured) return (await this.demoRepository()).recordAnswerAttempt(attempt);

    try {
      const user = await this.requireAuthenticatedUser();

      // Invoke server-side RPC if available
      const { data, error } = await supabase.rpc('submit_answer_attempt', {
        p_user_id: user.id,
        p_course_id: attempt.courseId,
        p_skill_id: attempt.skillId,
        p_lesson_id: attempt.lessonId || 'general',
        p_question_id: attempt.questionId,
        p_selected_index: attempt.selectedIndex,
        p_selected_text: attempt.selectedAnswer,
        p_idempotency_key: `${attempt.lessonId || 'general'}:${attempt.questionId}:${attempt.selectedIndex}`,
      });

      if (error || !data) throw new Error(error?.message || 'Javob serverda saqlanmadi.');

      return {
        ...attempt,
        id: `server_${Date.now()}`,
        timestamp: Date.now(),
        isCorrect: Boolean(data.is_correct),
      };
    } catch (err) {
      console.warn('Error recording answer attempt to Supabase:', err);
      throw err;
    }
  }

  async getAnswerAttempts(limit: number = 10): Promise<AnswerAttemptRecord[]> {
    if (isDemoRuntimeActive() || !isSupabaseConfigured) return (await this.demoRepository()).getAnswerAttempts(limit);
    const user = await this.requireAuthenticatedUser();
    const { data, error } = await supabase
      .from('answer_attempts')
      .select('id, user_id, course_id, skill_id, lesson_id, question_id, selected_index, selected_answer, is_correct, created_at')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false })
      .limit(limit);
    if (error) throw error;
    return (data || []).map((row) => ({
      id: row.id,
      userId: row.user_id,
      courseId: row.course_id,
      skillId: row.skill_id,
      lessonId: row.lesson_id,
      questionId: row.question_id,
      selectedIndex: row.selected_index,
      selectedAnswer: row.selected_answer,
      isCorrect: row.is_correct,
      timestamp: new Date(row.created_at).getTime(),
    }));
  }

  async getDailyActivity(days: number = 7): Promise<DailyActivitySummary[]> {
    if (isDemoRuntimeActive() || !isSupabaseConfigured) {
      return (await this.demoRepository()).getDailyActivity(days);
    }

    try {
      const user = await this.requireAuthenticatedUser();

      const now = Date.now();
      const since = learningDate(days - 1, now);

       const { data, error } = await supabase
        .from('daily_learning_stats')
        .select('activity_date, active_seconds, xp_earned, lessons_completed, questions_answered, correct_answers')
        .eq('user_id', user.id)
        .gte('activity_date', since)
        .order('activity_date', { ascending: true });
      if (error) throw error;

      const byDate = new Map<string, DailyActivitySummary>();
      for (const row of data || []) {
        const activeSeconds = row.active_seconds || 0;
        const lessonsCompleted = row.lessons_completed || 0;
        const activeMinutes = activeSeconds > 0
          ? Math.max(1, Math.round(activeSeconds / 60))
          : lessonsCompleted > 0
          ? lessonsCompleted
          : 0;
        byDate.set(row.activity_date, {
          date: row.activity_date,
          activeMinutes,
          xpEarned: row.xp_earned || 0,
          lessonsCompleted,
          questionsAnswered: row.questions_answered ?? 0,
          correctAnswers: row.correct_answers ?? 0,
        });
      }

      // Pad missing days with zeroes so the chart always has `days` columns.
      const result: DailyActivitySummary[] = [];
      for (let i = days - 1; i >= 0; i--) {
        const dateStr = learningDate(i, now);
        result.push(
          byDate.get(dateStr) || { date: dateStr, activeMinutes: 0, xpEarned: 0, lessonsCompleted: 0 }
        );
      }
      return result;
    } catch (err) {
      console.warn('Error fetching daily activity:', err);
      throw err;
    }
  }

  async addXp(amount: number, actionIdempotencyKey?: string): Promise<number> {
    if (isDemoRuntimeActive() || !isSupabaseConfigured) return (await this.demoRepository()).addXp(amount, actionIdempotencyKey);
    const { data, error } = await supabase.rpc('award_xp', {
      p_amount: amount,
      p_action_key: actionIdempotencyKey || `xp_${Date.now()}`,
    });
    if (error || !data) throw error || new Error('XP serverda saqlanmadi.');
    return Number(data.xp || 0);
  }

  async recordDailyActivity(dateStr?: string): Promise<number> {
    if (isDemoRuntimeActive() || !isSupabaseConfigured) return (await this.demoRepository()).recordDailyActivity(dateStr);
    const { data, error } = await supabase.rpc('record_learning_activity', {
      p_activity_date: dateStr || null,
    });
    if (error || !data) throw error || new Error('Kunlik faollik serverda saqlanmadi.');
    return Number(data.streak_days || 0);
  }

  async resetAll(): Promise<LearnerProfile> {
    if (isDemoRuntimeActive() || !isSupabaseConfigured) return (await this.demoRepository()).resetAll();
    throw new Error('Production learner reset is not supported by the server contract.');
  }

  private parseIssuedVariantPayload(
    raw: Record<string, unknown>,
    fallbackCourseId?: string,
    fallbackSkillId?: string,
  ): RequestQuestionVariantResult {
    const rawQ = raw.question as Record<string, unknown> | undefined;
    const rawVar = raw.variant as Record<string, unknown> | undefined;
    if (!rawQ || !rawVar || typeof rawQ.id !== 'string' || typeof rawVar.baseQuestionId !== 'string') {
      return { status: 'exhausted' };
    }
    const courseId = String(rawQ.courseId || fallbackCourseId || '');
    const skillId = String(rawQ.skillId || fallbackSkillId || '');
    const question = normalizeUzbekData(sanitizeQuestion(rawQ, courseId, skillId), courseId);
    const kind =
      rawVar.kind === 'parametric' || rawVar.kind === 'pool' || rawVar.kind === 'ai'
        ? rawVar.kind
        : 'pool';
    const variant: VariantIssueMeta = {
      issueId: String(rawVar.issueId || ''),
      baseQuestionId: String(rawVar.baseQuestionId),
      variantQuestionId: String(rawVar.variantQuestionId || question.id),
      kind,
      templateId: typeof rawVar.templateId === 'string' ? rawVar.templateId : null,
      attemptNo: typeof rawVar.attemptNo === 'number' ? rawVar.attemptNo : 1,
    };
    return {
      status: 'issued',
      question,
      variant,
      replayed: Boolean(raw.replayed),
      reused: Boolean(raw.reused),
    };
  }

  async requestQuestionVariant(
    lessonId: string,
    baseQuestionId: string,
    requestKey: string,
    context?: { courseId?: string; skillId?: string },
  ): Promise<RequestQuestionVariantResult> {
    if (isDemoRuntimeActive() || !isSupabaseConfigured) {
      return (await this.demoRepository()).requestQuestionVariant(lessonId, baseQuestionId, requestKey, context);
    }

    await this.requireAuthenticatedUser();
    const { data, error } = await supabase.rpc('issue_question_variant', {
      p_lesson_id: lessonId,
      p_question_id: baseQuestionId,
      p_request_key: requestKey,
    });

    if (error) {
      const retryable = new Error(error.message || 'Yangi variant sörovini bajarib bölmadi.');
      (retryable as Error & { code?: string; retryable?: boolean }).code = error.code;
      (retryable as Error & { retryable?: boolean }).retryable = true;
      throw retryable;
    }

    if (!data || typeof data !== 'object') {
      return { status: 'exhausted' };
    }

    const payload = data as Record<string, unknown>;
    if (payload.status === 'not_needed') {
      return { status: 'not_needed' };
    }
    if (payload.status === 'issued') {
      return this.parseIssuedVariantPayload(payload, context?.courseId, context?.skillId);
    }
    if (payload.status === 'needs_generation') {
      try {
        const { data: edgeData, error: edgeErr } = await supabase.functions.invoke('yolchi-tutor', {
          body: {
            action: 'generate_question_variant',
            lessonId,
            questionId: typeof payload.baseQuestionId === 'string' ? payload.baseQuestionId : baseQuestionId,
            requestKey,
            courseId: typeof payload.courseId === 'string' ? payload.courseId : (context?.courseId ?? ''),
            skillId: typeof payload.skillId === 'string' ? payload.skillId : (context?.skillId ?? ''),
          },
        });
        if (edgeErr || !edgeData || typeof edgeData !== 'object') {
          return { status: 'exhausted' };
        }
        const edgeObj = edgeData as Record<string, unknown>;
        if (edgeObj.status === 'issued') {
          return this.parseIssuedVariantPayload(
            edgeObj,
            typeof payload.courseId === 'string' ? payload.courseId : context?.courseId,
            typeof payload.skillId === 'string' ? payload.skillId : context?.skillId,
          );
        }
      } catch {
        // AI generation failure degrades safely to exhausted — never returns base question
      }
      return { status: 'exhausted' };
    }

    return { status: 'exhausted' };
  }

  async getLessonVariantState(lessonId: string): Promise<LessonQuestionVariantState[]> {
    if (isDemoRuntimeActive() || !isSupabaseConfigured) {
      return (await this.demoRepository()).getLessonVariantState(lessonId);
    }

    try {
      await this.requireAuthenticatedUser();
      const { data, error } = await supabase.rpc('get_lesson_variant_state', {
        p_lesson_id: lessonId,
      });
      if (error || !Array.isArray(data)) return [];
      const states: LessonQuestionVariantState[] = [];
      for (const item of data) {
        if (!item || typeof item !== 'object') continue;
        const row = item as Record<string, unknown>;
        const baseQuestionId = typeof row.baseQuestionId === 'string' ? row.baseQuestionId : '';
        const state = row.state;
        if (
          !baseQuestionId ||
          (state !== 'active_variant' && state !== 'needs_variant' && state !== 'mastered')
        ) {
          continue;
        }
        if (state === 'active_variant' && row.activeVariant && typeof row.activeVariant === 'object') {
          const parsed = this.parseIssuedVariantPayload(row.activeVariant as Record<string, unknown>);
          if (parsed.status === 'issued') {
            states.push({
              baseQuestionId,
              state: 'active_variant',
              activeVariant: { question: parsed.question, variant: parsed.variant },
            });
            continue;
          }
        }
        states.push({ baseQuestionId, state });
      }
      return states;
    } catch {
      return [];
    }
  }

  async recordFlashcardSrs(
    courseId: string,
    cardId: string,
    rating: 'need_practice' | 'remembered',
    intervalsDays?: readonly number[],
  ): Promise<LearnerProfile> {
    const run = async (): Promise<LearnerProfile> => {
      if (isDemoRuntimeActive() || !isSupabaseConfigured) {
        return (await this.demoRepository()).recordFlashcardSrs(courseId, cardId, rating, intervalsDays);
      }
      let profile: LearnerProfile;
      try {
        profile = await this.getProfile();
      } catch (err) {
        if (this.cachedProfile) {
          try {
            const { data: sessionData } = await supabase.auth.getSession();
            const activeUserId = sessionData?.session?.user?.id;
            if (activeUserId && activeUserId !== this.cachedProfile.id) {
              this.cachedProfile = null;
            }
          } catch {
            // Local session check is best-effort while offline.
          }
        }
        if (!this.cachedProfile) throw err;
        const cachedLocal = readLocalFlashcardSrs(this.cachedProfile.id);
        const { merged } = mergeFlashcardSrsMaps(
          this.cachedProfile.flashcardSrsByCourse ?? {},
          cachedLocal,
        );
        profile = { ...this.cachedProfile, flashcardSrsByCourse: merged };
      }
      const byCourse: Record<string, Record<string, FlashcardSrsEntry>> = {};
      for (const [cid, deck] of Object.entries(profile.flashcardSrsByCourse ?? {})) {
        byCourse[cid] = { ...deck };
      }
      const courseDeck = { ...(byCourse[courseId] ?? {}) };
      const nextEntry = computeNextFlashcardSrs(courseDeck[cardId], cardId, rating, new Date(), intervalsDays);
      courseDeck[cardId] = nextEntry;
      byCourse[courseId] = courseDeck;
      try {
        const { error } = await supabase
          .from('learner_flashcard_srs')
          .upsert(
            {
              user_id: profile.id,
              course_id: courseId,
              card_id: cardId,
              state: nextEntry,
              updated_at: nextEntry.lastReviewedAt,
            },
            { onConflict: 'user_id,course_id,card_id' },
          );
        if (error) {
          console.warn('Failed to sync flashcard SRS to Supabase; kept offline cache:', error.message);
        }
      } catch (err) {
        console.warn('Offline flashcard SRS sync fallback:', err);
      }
      writeLocalFlashcardSrs(profile.id, byCourse);
      const updatedProfile: LearnerProfile = { ...profile, flashcardSrsByCourse: byCourse };
      this.cachedProfile = updatedProfile;
      return updatedProfile;
    };

    const next = this.srsQueue.then(run, run);
    this.srsQueue = next.catch(() => {});
    return next;
  }
}

export const supabaseLearnerRepository = new SupabaseLearnerRepository();
