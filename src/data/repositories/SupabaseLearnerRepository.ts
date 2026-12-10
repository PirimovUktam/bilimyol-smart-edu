import {
  ILearnerRepository,
  AnswerAttemptRecord,
  PlacementAttemptData,
  PlacementAnswerEvaluation,
  ProfileUpdateOptions,
  ReinforcementCompletionContext,
  ReinforcementCompletionResult,
  SubmitAnswerAttemptRequest,
  SubmitAIPracticeAttemptRequest,
  SubmitAnswerAttemptResult,
  DailyActivitySummary,
} from '../../domain/repositories/ILearnerRepository';
import { CourseLearningPlan, FlashcardSrsEntry, LearnerProfile } from '../../domain/entities/LearnerProfile';
import { readApprovedLessonMedia } from '@/domain/entities/LessonMedia';
import type { CefrLevelId } from '../../domain/entities/Question';
import {
  computeNextFlashcardSrs,
  mergeFlashcardSrsByCourse,
  sanitizeFlashcardSrsByCourse,
} from '@/domain/personalization/FlashcardSrsEngine';
import { SkillScoringEngine } from '@/domain/personalization/SkillScoringEngine';
import { updatedCourseText } from '@/core/locales/uzbekAlphabet';
import type { PlacementSession } from '@/domain/entities/Assessment';
import { learningDate } from '@/core/utils/learningDate';
import { generateAttemptUuid } from '@/core/utils/attemptUuid';
import { fetchAllPostgrestPages } from '@/core/utils/postgrestPagination';
import { isPlainRecord } from '@/core/utils/typeGuards';
import { SkillScore } from '../../domain/entities/SkillScore';
import type { InMemoryLearnerRepository } from './InMemoryLearnerRepository';
import { supabaseLessonRepository } from './SupabaseLessonRepository';
import { isDemoRuntimeActive } from '@/core/runtime/demoRuntime';
import { AppLogger } from '@/core/runtime/appLogger';
import {
  registerLearnerIdentitySyncHandler,
  registerSessionHeartbeatHandler,
  registerSessionResetHandler,
} from '@/core/runtime/sessionReset';
import * as supabaseConfig from '../../core/config/supabase';
import { isSupabaseConfigured } from '../../core/config/supabase';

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
  } catch (error: unknown) {
    AppLogger.warn('SupabaseLearnerRepository', 'Failed to resolve lesson courseId', error);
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
    const parsed: unknown = JSON.parse(raw);
    if (!isPlainRecord(parsed)) return {};

    const placementScoreByCourse: Record<string, number> = {};
    if (isPlainRecord(parsed.placementScoreByCourse)) {
      for (const [cid, val] of Object.entries(parsed.placementScoreByCourse)) {
        if (typeof val === 'number' && Number.isFinite(val)) {
          placementScoreByCourse[cid] = SkillScoringEngine.clampScore(val);
        }
      }
    }

    const placementCefrByCourse: Record<string, CefrLevelId> = {};
    if (isPlainRecord(parsed.placementCefrByCourse)) {
      for (const [cid, val] of Object.entries(parsed.placementCefrByCourse)) {
        if (typeof val === 'string' && val.trim()) {
          placementCefrByCourse[cid] = val.trim() as CefrLevelId;
        }
      }
    }

    const placementSkillScoresByCourse: Record<string, Record<string, SkillScore>> = {};
    if (isPlainRecord(parsed.placementSkillScoresByCourse)) {
      for (const [cid, rawCourseMap] of Object.entries(parsed.placementSkillScoresByCourse)) {
        if (!isPlainRecord(rawCourseMap)) continue;
        const courseMap: Record<string, SkillScore> = {};
        for (const [sid, rawScore] of Object.entries(rawCourseMap)) {
          if (!isPlainRecord(rawScore) || typeof rawScore.score !== 'number') continue;
          const clamped = SkillScoringEngine.clampScore(rawScore.score);
          const rawAttemptCount =
            typeof rawScore.attemptCount === 'number' ? rawScore.attemptCount : undefined;
          courseMap[sid] = {
            skillId: typeof rawScore.skillId === 'string' ? rawScore.skillId : sid,
            courseId: typeof rawScore.courseId === 'string' ? rawScore.courseId : cid,
            score: clamped,
            lastUpdated: typeof rawScore.lastUpdated === 'number' ? rawScore.lastUpdated : 0,
            masteryLevel:
              rawScore.masteryLevel === 'mastered' ||
              rawScore.masteryLevel === 'proficient' ||
              rawScore.masteryLevel === 'developing' ||
              rawScore.masteryLevel === 'needs_remediation'
                ? rawScore.masteryLevel
                : SkillScoringEngine.getMasteryLevel(clamped, rawAttemptCount),
            isWeakestFocus: Boolean(rawScore.isWeakestFocus),
            ...(rawAttemptCount !== undefined ? { attemptCount: rawAttemptCount } : {}),
            ...(rawScore.confidence === 'low' || rawScore.confidence === 'medium' || rawScore.confidence === 'high'
              ? { confidence: rawScore.confidence }
              : {}),
          };
        }
        if (Object.keys(courseMap).length > 0) {
          placementSkillScoresByCourse[cid] = courseMap;
        }
      }
    }

    return {
      ...(Object.keys(placementScoreByCourse).length > 0 ? { placementScoreByCourse } : {}),
      ...(Object.keys(placementCefrByCourse).length > 0 ? { placementCefrByCourse } : {}),
      ...(Object.keys(placementSkillScoresByCourse).length > 0 ? { placementSkillScoresByCourse } : {}),
    };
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

function readLocalFlashcardSrs(userId: string): Record<string, Record<string, FlashcardSrsEntry>> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(`${LOCAL_SRS_STORAGE_PREFIX}${userId}`);
    if (!raw) return {};
    return sanitizeFlashcardSrsByCourse(JSON.parse(raw) as unknown);
  } catch {
    return {};
  }
}

function staleProfileUpdateError(): Error {
  const error = new Error('Stale profile update cancelled');
  error.name = 'AbortError';
  return error;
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

function recomputeCourseWeakestFocus(
  courseMap: Record<string, SkillScore>,
): Record<string, SkillScore> {
  const sortedIds = Object.keys(courseMap).sort();
  let minScore = 101;
  let weakestId: string | null = null;
  for (const sid of sortedIds) {
    const entry = courseMap[sid];
    if (entry && entry.score < minScore) {
      minScore = entry.score;
      weakestId = sid;
    }
  }
  const next: Record<string, SkillScore> = {};
  for (const [sid, entry] of Object.entries(courseMap)) {
    next[sid] = {
      ...entry,
      isWeakestFocus: minScore < 80 && sid === weakestId,
    };
  }
  return next;
}

export class SupabaseLearnerRepository implements ILearnerRepository {
  private demoReminders = true;
  private srsQueue: Promise<unknown> = Promise.resolve();

  private async getClient() {
    return supabaseConfig.supabase ?? supabaseConfig.getSupabaseClient();
  }

  async getLearningReminders(): Promise<boolean> {
    if (isDemoRuntimeActive() || !isSupabaseConfigured) return this.demoReminders;
    const user = await this.requireAuthenticatedUser();
    const client = await this.getClient();
    const { data, error } = await client.from('user_preferences').select('notifications_enabled')
      .eq('user_id', user.id).maybeSingle();
    if (error) throw error;
    return data?.notifications_enabled ?? true;
  }

  async setLearningReminders(enabled: boolean): Promise<boolean> {
    if (isDemoRuntimeActive() || !isSupabaseConfigured) {
      this.demoReminders = enabled;
      return enabled;
    }
    const client = await this.getClient();
    const { data, error } = await client.rpc('set_learning_reminders', { p_enabled: enabled });
    if (error || typeof data !== 'boolean') throw error ?? new Error('Eslatma sozlamasi saqlanmadi.');
    return data;
  }

  private fallbackRepo?: Promise<InMemoryLearnerRepository>;
  private inFlightProfile?: Promise<LearnerProfile>;
  private cachedProfile: LearnerProfile | null = null;
  private lastDeltaIdempotencyKey: string | null = null;
  private sessionEpoch = 0;
  private mutationEpoch = 0;
  private activeSessionUserId: string | null = null;

  private syncActiveSessionUser(userId: string): void {
    if (this.activeSessionUserId !== null && this.activeSessionUserId !== userId) {
      this.sessionEpoch += 1;
      this.mutationEpoch += 1;
      this.inFlightProfile = undefined;
      this.cachedProfile = null;
      this.lastDeltaIdempotencyKey = null;
    } else if (this.cachedProfile && this.cachedProfile.id !== userId) {
      this.mutationEpoch += 1;
      this.inFlightProfile = undefined;
      this.cachedProfile = null;
      this.lastDeltaIdempotencyKey = null;
    }
    this.activeSessionUserId = userId;
  }

  syncIdentityId(userId: string): void {
    if (!userId) return;
    this.syncActiveSessionUser(userId);
  }

  invalidateProfileCache(): void {
    this.mutationEpoch += 1;
    this.inFlightProfile = undefined;
    this.cachedProfile = null;
    this.lastDeltaIdempotencyKey = null;
  }

  notifySessionHeartbeat(payload?: unknown): void {
    const addedSeconds =
      isPlainRecord(payload) && typeof payload.added_active_seconds === 'number'
        ? payload.added_active_seconds
        : null;
    if (addedSeconds !== null && addedSeconds <= 0) {
      return;
    }
    const today = learningDate(0);
    if (
      this.cachedProfile &&
      !this.inFlightProfile &&
      this.cachedProfile.streakDays >= 1 &&
      (this.cachedProfile.lastActiveDate || '').slice(0, 10) === today
    ) {
      return;
    }
    this.invalidateProfileCache();
  }

  private async verifySameSession(
    expectedSessionEpoch: number,
    expectedUserId: string,
  ): Promise<boolean> {
    if (this.sessionEpoch !== expectedSessionEpoch) return false;
    if (this.activeSessionUserId !== null && this.activeSessionUserId !== expectedUserId) {
      return false;
    }
    const client = await this.getClient();
    if (typeof client.auth?.getSession === 'function') {
      const sessionRes = await client.auth.getSession();
      if (sessionRes && !sessionRes.error && sessionRes.data?.session?.user) {
        const liveId = sessionRes.data.session.user.id;
        this.syncActiveSessionUser(liveId);
        return this.sessionEpoch === expectedSessionEpoch && liveId === expectedUserId;
      }
      if (
        sessionRes &&
        !sessionRes.error &&
        sessionRes.data &&
        sessionRes.data.session === null &&
        this.activeSessionUserId !== null
      ) {
        if (typeof client.auth?.getUser === 'function') {
          const userRes = await client.auth.getUser().catch(() => null);
          const fallbackId = userRes?.data?.user?.id ?? null;
          if (!fallbackId || fallbackId !== expectedUserId) {
            return false;
          }
        } else {
          return false;
        }
      }
    }
    return (
      this.sessionEpoch === expectedSessionEpoch &&
      (this.activeSessionUserId === null || this.activeSessionUserId === expectedUserId)
    );
  }

  private demoRepository() {
    this.fallbackRepo ??= import('./InMemoryDemoFacade').then((module) =>
      module.getDemoLearnerRepository(),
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
    const client = await this.getClient();
    if (typeof client.auth?.getSession === 'function') {
      const sessionRes = await client.auth.getSession();
      if (sessionRes && !sessionRes.error && sessionRes.data?.session?.user) {
        const sessionUser = sessionRes.data.session.user;
        this.syncActiveSessionUser(sessionUser.id);
        return sessionUser;
      }
    }
    const { data, error } = await client.auth.getUser();
    if (error) throw error;
    if (!data.user) throw new Error('Autentifikatsiyadan ötilmagan.');
    this.syncActiveSessionUser(data.user.id);
    return data.user;
  }

  getCachedProfile(): LearnerProfile | null {
    if (isDemoRuntimeActive() || !isSupabaseConfigured) return null;
    if (!this.cachedProfile) return null;
    if (
      this.activeSessionUserId !== null &&
      this.cachedProfile.id !== this.activeSessionUserId
    ) {
      this.cachedProfile = null;
      this.lastDeltaIdempotencyKey = null;
      return null;
    }
    return this.cachedProfile;
  }

  applyAnswerAttemptDelta(
    courseId: string,
    skillId: string,
    delta: {
      newSkillScore?: number;
      xpAwarded?: number;
      totalXp?: number;
      totalAttempts?: number;
      effectiveAttemptCount?: number;
      streakDays?: number;
      lastActiveDate?: string;
      alreadyProcessed?: boolean;
      idempotencyKey?: string;
    },
  ): LearnerProfile | null {
    const prev = this.getCachedProfile();
    if (!prev) {
      this.mutationEpoch += 1;
      this.inFlightProfile = undefined;
      return null;
    }
    const cleanKey = typeof delta.idempotencyKey === 'string' ? delta.idempotencyKey.trim() : '';
    if (cleanKey && cleanKey === this.lastDeltaIdempotencyKey) {
      return prev;
    }
    this.mutationEpoch += 1;
    this.inFlightProfile = undefined;
    const prevCourseScores = prev.scoresByCourse[courseId] ?? {};
    const prevSkill = prevCourseScores[skillId];
    const resolvedScore =
      typeof delta.newSkillScore === 'number' && Number.isFinite(delta.newSkillScore)
        ? SkillScoringEngine.clampScore(delta.newSkillScore)
        : prevSkill?.score;
    const isReplay = delta.alreadyProcessed === true;
    const nextAttemptCount =
      typeof delta.effectiveAttemptCount === 'number' &&
      Number.isFinite(delta.effectiveAttemptCount) &&
      delta.effectiveAttemptCount > 0
        ? Math.max(1, Math.trunc(delta.effectiveAttemptCount))
        : typeof delta.totalAttempts === 'number' &&
            Number.isFinite(delta.totalAttempts) &&
            delta.totalAttempts > 0
          ? Math.max(1, prevSkill?.attemptCount ?? 0, Math.trunc(delta.totalAttempts))
          : isReplay
            ? Math.max(1, prevSkill?.attemptCount ?? 1)
            : (prevSkill?.attemptCount ?? 0) + 1;
    const nextScoresByCourse =
      resolvedScore !== undefined
        ? {
            ...prev.scoresByCourse,
            [courseId]: recomputeCourseWeakestFocus({
              ...prevCourseScores,
              [skillId]: {
                skillId,
                courseId,
                score: resolvedScore,
                lastUpdated: Date.now(),
                masteryLevel: SkillScoringEngine.getMasteryLevel(resolvedScore, nextAttemptCount),
                isWeakestFocus: false,
                attemptCount: nextAttemptCount,
                confidence: SkillScoringEngine.computeConfidence(nextAttemptCount),
              },
            }),
          }
        : prev.scoresByCourse;
    const nextXp =
      typeof delta.totalXp === 'number' && Number.isFinite(delta.totalXp)
        ? delta.totalXp
        : isReplay
          ? prev.xp
          : prev.xp + (typeof delta.xpAwarded === 'number' ? delta.xpAwarded : 0);
    const today = learningDate(0);
    const yesterday = learningDate(1);
    const prevLast = (prev.lastActiveDate || '').slice(0, 10);
    const nextStreakDays =
      typeof delta.streakDays === 'number' && Number.isFinite(delta.streakDays) && delta.streakDays >= 0
        ? Math.trunc(delta.streakDays)
        : isReplay
          ? prev.streakDays
          : prevLast === today
            ? Math.max(prev.streakDays, 1)
            : prevLast === yesterday
              ? prev.streakDays + 1
              : 1;
    const nextLastActiveDate =
      typeof delta.lastActiveDate === 'string' && delta.lastActiveDate.trim()
        ? delta.lastActiveDate.trim().slice(0, 10)
        : isReplay
          ? prev.lastActiveDate
          : today;
    this.cachedProfile = {
      ...prev,
      xp: nextXp,
      streakDays: nextStreakDays,
      lastActiveDate: nextLastActiveDate,
      scoresByCourse: nextScoresByCourse,
    };
    if (cleanKey) {
      this.lastDeltaIdempotencyKey = cleanKey;
    }
    return this.cachedProfile;
  }

  async getCurrentProfile(): Promise<LearnerProfile> {
    return this.getProfile();
  }

  async getProfile(): Promise<LearnerProfile> {
    if (isDemoRuntimeActive() || !isSupabaseConfigured) {
      return (await this.demoRepository()).getProfile();
    }
    if (this.inFlightProfile) {
      return this.inFlightProfile;
    }
    const loadPromise = this.fetchProfileFromServer().finally(() => {
      if (this.inFlightProfile === loadPromise) {
        this.inFlightProfile = undefined;
      }
    });
    this.inFlightProfile = loadPromise;
    return loadPromise;
  }

  private async fetchProfileFromServer(): Promise<LearnerProfile> {
    try {
      const initialSessionEpoch = this.sessionEpoch;
      const user = await this.requireAuthenticatedUser();
      const expectedSessionEpoch = this.sessionEpoch;
      const expectedMutationEpoch = this.mutationEpoch;
      const expectedUserId = user.id;
      if (expectedSessionEpoch !== initialSessionEpoch && this.activeSessionUserId !== expectedUserId) {
        throw staleProfileUpdateError();
      }
      const client = await this.getClient();

      // Fetch user profile from public.profiles table
      let { data: userProfileData, error: profileError } = await client
        .from('profiles')
        .select('id, first_name, last_name, display_name, email, avatar_url, created_at, updated_at')
        .eq('id', user.id)
        .maybeSingle();
      if (profileError) throw profileError;

      // If public.profiles row is missing or empty, provision it
      if (!userProfileData || !userProfileData.first_name) {
        const metaFirst = (user.user_metadata?.first_name || '').trim();
        const metaLast = (user.user_metadata?.last_name || '').trim();
        const resolvedFirst = metaFirst || (user.email ? user.email.split('@')[0] : 'Foydalanuvçi');
        const resolvedDisplay = metaLast ? `${resolvedFirst} ${metaLast}` : resolvedFirst;

        const editableProfile = {
            first_name: resolvedFirst,
            last_name: metaLast,
            display_name: resolvedDisplay,
            avatar_url: user.user_metadata?.avatar_url || null,
            updated_at: new Date().toISOString(),
        };
        // Existing profiles permit only safe-column UPDATE. A normal upsert
        // also updates id/email and fails the anti-escalation column grants.
        const provision = userProfileData
          ? client.from('profiles').update(editableProfile).eq('id', user.id)
          : client.from('profiles').upsert(
              { id: user.id, email: user.email || '', ...editableProfile },
              { onConflict: 'id', ignoreDuplicates: true }
            );
        const { error: provisionError } = await provision;
        if (provisionError) throw provisionError;
        const { data: provisioned, error: readError } = await client.from('profiles')
          .select('id, first_name, last_name, display_name, email, avatar_url, created_at, updated_at')
          .eq('id', user.id).single();
        if (readError) throw readError;
        userProfileData = provisioned;
      }

      const completedNodesRpcPromise: Promise<{ data: unknown; error: unknown }> =
        typeof client.rpc === 'function'
          ? Promise.resolve(client.rpc('get_completed_roadmap_node_ids')).then(
              (res) => ({ data: res?.data ?? null, error: res?.error ?? null }),
              (err) => ({ data: null, error: err }),
            )
          : Promise.resolve({ data: null, error: 'rpc_unavailable' });

      const [learner, gamification, scoreRows, progressRows, reinfRows, completedNodesRpc] = await Promise.all([
        client.from('learner_profiles').select('*').eq('user_id', user.id).maybeSingle(),
        client.from('gamification_profiles').select('*').eq('user_id', user.id).maybeSingle(),
        fetchAllPostgrestPages<{
          course_id: string;
          skill_id: string;
          score: number;
          last_updated: string;
          mastery_level: SkillScore['masteryLevel'];
          is_weakest_focus: boolean;
          attempt_count?: number | null;
          confidence?: number | string | null;
        }>(() =>
          client
            .from('learner_skill_scores')
            .select('*')
            .eq('user_id', user.id)
            .order('id', { ascending: true }) as never,
        ),
        fetchAllPostgrestPages<{ lesson_id: string; status: string }>(() =>
          client
            .from('lesson_progress')
            .select('lesson_id, status')
            .eq('user_id', user.id)
            .eq('status', 'completed')
            .order('lesson_id', { ascending: true }) as never,
        ),
        fetchAllPostgrestPages<{ reinforcement_node_id: string; is_correct: boolean }>(() =>
          client
            .from('reinforcement_attempts')
            .select('reinforcement_node_id, is_correct')
            .eq('user_id', user.id)
            .eq('is_correct', true)
            .order('id', { ascending: true }) as never,
        ),
        completedNodesRpcPromise,
      ]);
      for (const response of [learner, gamification]) {
        if (response.error) throw response.error;
      }
      const learnerData = learner.data;
      const gamifyData = gamification.data;

      const completedLessonIds = (progressRows || []).map((row) => row.lesson_id);
      let completedNodeIds = [...completedLessonIds];
      if (completedLessonIds.length > 0) {
        if (!completedNodesRpc.error && Array.isArray(completedNodesRpc.data)) {
          const rpcNodeIds = (completedNodesRpc.data as unknown[])
            .map((entry) =>
              typeof entry === 'string'
                ? entry
                : isPlainRecord(entry) && typeof entry.node_id === 'string'
                  ? entry.node_id
                  : isPlainRecord(entry) && typeof entry.id === 'string'
                    ? entry.id
                    : '',
            )
            .filter((id) => id.length > 0);
          completedNodeIds = [...new Set([...completedNodeIds, ...rpcNodeIds])];
        } else {
          // Safe constant-URL fallback when RPC is unavailable in table-only test mocks
          const completedLessonSet = new Set(completedLessonIds);
          const allActiveNodes = await fetchAllPostgrestPages<{
            id: string;
            target_lesson_id: string | null;
          }>(() =>
            client
              .from('roadmap_nodes')
              .select('id, target_lesson_id')
              .eq('is_active', true)
              .eq('is_archived', false)
              .order('id', { ascending: true }) as never,
          );
          completedNodeIds = [
            ...new Set([
              ...completedNodeIds,
              ...(allActiveNodes || [])
                .filter((row) => Boolean(row.target_lesson_id && completedLessonSet.has(row.target_lesson_id)))
                .map((row) => row.id),
            ]),
          ];
        }
      }

      const scoresByCourse: Record<string, Record<string, SkillScore>> = {};
      if (scoreRows) {
        for (const row of scoreRows) {
          scoresByCourse[row.course_id] = scoresByCourse[row.course_id] || {};
          const attemptCount = typeof row.attempt_count === 'number' ? row.attempt_count : undefined;
          const numericConfidence = typeof row.confidence === 'number' ? row.confidence : undefined;
          const resolvedConfidence =
            attemptCount !== undefined
              ? SkillScoringEngine.computeConfidence(attemptCount)
              : numericConfidence !== undefined
                ? (numericConfidence < 0.55 ? 'low' : numericConfidence < 0.8 ? 'medium' : 'high')
                : undefined;
          scoresByCourse[row.course_id][row.skill_id] = {
            skillId: row.skill_id,
            courseId: row.course_id,
            score: row.score,
            lastUpdated: new Date(row.last_updated).getTime(),
            masteryLevel: row.mastery_level,
            isWeakestFocus: row.is_weakest_focus,
            ...(attemptCount !== undefined ? { attemptCount } : {}),
            ...(resolvedConfidence ? { confidence: resolvedConfidence } : {}),
          };
        }
      }

      const firstName = userProfileData?.first_name ||
        user.user_metadata?.first_name ||
        (user.email ? user.email.split('@')[0] : 'Foydalanuvçi');
      const lastName = userProfileData?.last_name || user.user_metadata?.last_name || '';

      const localPlacement = readLocalPlacementMeta(user.id);

      const dbPlacementScore: Record<string, number> = {};
      if (learnerData?.placement_score_by_course && typeof learnerData.placement_score_by_course === 'object' && !Array.isArray(learnerData.placement_score_by_course)) {
        for (const [cid, val] of Object.entries(learnerData.placement_score_by_course as Record<string, unknown>)) {
          if (typeof val === 'number' && Number.isFinite(val)) {
            dbPlacementScore[cid] = SkillScoringEngine.clampScore(val);
          }
        }
      }

      const dbPlacementCefr: Record<string, CefrLevelId> = {};
      if (learnerData?.placement_cefr_by_course && typeof learnerData.placement_cefr_by_course === 'object' && !Array.isArray(learnerData.placement_cefr_by_course)) {
        for (const [cid, val] of Object.entries(learnerData.placement_cefr_by_course as Record<string, unknown>)) {
          if (typeof val === 'string' && val.trim()) {
            dbPlacementCefr[cid] = val.trim() as CefrLevelId;
          }
        }
      }

      const dbPlacementSkillScores: Record<string, Record<string, SkillScore>> = {};
      if (learnerData?.placement_skill_scores_by_course && typeof learnerData.placement_skill_scores_by_course === 'object' && !Array.isArray(learnerData.placement_skill_scores_by_course)) {
        for (const [cid, rawMap] of Object.entries(learnerData.placement_skill_scores_by_course as Record<string, unknown>)) {
          if (!rawMap || typeof rawMap !== 'object' || Array.isArray(rawMap)) continue;
          const parsedCourseMap: Record<string, SkillScore> = {};
          for (const [sid, rawEntry] of Object.entries(rawMap as Record<string, unknown>)) {
            if (!rawEntry || typeof rawEntry !== 'object' || Array.isArray(rawEntry)) continue;
            const entry = rawEntry as Record<string, unknown>;
            const scoreVal = typeof entry.score === 'number' ? SkillScoringEngine.clampScore(entry.score) : 0;
            const attCount =
              typeof entry.attemptCount === 'number'
                ? entry.attemptCount
                : typeof entry.attempt_count === 'number'
                  ? entry.attempt_count
                  : undefined;
            const rawMastery = entry.masteryLevel ?? entry.mastery_level;
            parsedCourseMap[sid] = {
              skillId: sid,
              courseId: cid,
              score: scoreVal,
              lastUpdated: typeof entry.lastUpdated === 'number' ? entry.lastUpdated : new Date(learnerData?.updated_at || Date.now()).getTime(),
              masteryLevel:
                rawMastery === 'mastered' ||
                rawMastery === 'proficient' ||
                rawMastery === 'developing' ||
                rawMastery === 'needs_remediation'
                  ? rawMastery
                  : SkillScoringEngine.getMasteryLevel(scoreVal, attCount),
              isWeakestFocus: Boolean(entry.isWeakestFocus ?? entry.is_weakest_focus),
              ...(attCount !== undefined ? { attemptCount: attCount, confidence: SkillScoringEngine.computeConfidence(attCount) } : {}),
            };
          }
          if (Object.keys(parsedCourseMap).length > 0) {
            dbPlacementSkillScores[cid] = parsedCourseMap;
          }
        }
      }

      const mergedPlacementScore = { ...(localPlacement.placementScoreByCourse ?? {}), ...dbPlacementScore };
      const mergedPlacementCefr = { ...(localPlacement.placementCefrByCourse ?? {}), ...dbPlacementCefr };
      const mergedPlacementSkillScores = { ...(localPlacement.placementSkillScoresByCourse ?? {}), ...dbPlacementSkillScores };

      if (!(await this.verifySameSession(expectedSessionEpoch, expectedUserId))) {
        throw staleProfileUpdateError();
      }
      const isMutationCurrent = this.mutationEpoch === expectedMutationEpoch;

      if (
        isMutationCurrent &&
        (Object.keys(dbPlacementScore).length > 0 ||
          Object.keys(dbPlacementCefr).length > 0 ||
          Object.keys(dbPlacementSkillScores).length > 0)
      ) {
        writeLocalPlacementMeta(user.id, {
          placementScoreByCourse: mergedPlacementScore,
          placementCefrByCourse: mergedPlacementCefr,
          placementSkillScoresByCourse: mergedPlacementSkillScores,
        });
      }

      const normalizeLevel = (val: unknown): LearnerProfile['initialLevel'] =>
        val === 'beginner' || val === 'intermediate' || val === 'advanced' ? val : 'intermediate';
      const normalizeGoal = (val: unknown): LearnerProfile['goal'] =>
        val === 'exam_prep' ||
        val === 'skills_boost' ||
        val === 'mastery'
          ? (val as LearnerProfile['goal'])
          : val === 'school_support' || val === 'skill_upgrade'
            ? 'skills_boost'
            : val === 'olympiad'
              ? 'exam_prep'
              : 'mastery';
      const normalizeDailyMinutes = (val: unknown): LearnerProfile['dailyMinutes'] =>
        val === 15 || val === 30 || val === 60
          ? (val as LearnerProfile['dailyMinutes'])
          : val === 20
            ? 30
            : 15;

      const extendedLearnerData = learnerData as
        | (typeof learnerData & {
            flashcard_srs_by_course?: unknown;
            course_learning_plans?: unknown;
          })
        | null;

      const normalizedCourseLevels: Record<string, LearnerProfile['initialLevel']> = {};
      if (isPlainRecord(learnerData?.course_levels)) {
        for (const [cid, rawLvl] of Object.entries(learnerData.course_levels)) {
          if (rawLvl === 'beginner' || rawLvl === 'intermediate' || rawLvl === 'advanced') {
            normalizedCourseLevels[cid] = rawLvl;
          }
        }
      }

      const courseLearningPlans: Record<string, CourseLearningPlan> = {};
      if (isPlainRecord(extendedLearnerData?.course_learning_plans)) {
        for (const [cid, rawPlan] of Object.entries(
          extendedLearnerData.course_learning_plans as Record<string, unknown>,
        )) {
          if (!isPlainRecord(rawPlan)) continue;
          courseLearningPlans[cid] = {
            goal: normalizeGoal(rawPlan.goal),
            dailyMinutes: normalizeDailyMinutes(rawPlan.daily_minutes ?? rawPlan.dailyMinutes),
            initialLevel: normalizeLevel(rawPlan.initial_level ?? rawPlan.initialLevel),
          };
        }
      }

      const localSrs = readLocalFlashcardSrs(user.id);
      const serverSrs = sanitizeFlashcardSrsByCourse(extendedLearnerData?.flashcard_srs_by_course);
      const mergedSrs = mergeFlashcardSrsByCourse(localSrs, serverSrs);
      if (this.mutationEpoch === expectedMutationEpoch && Object.keys(serverSrs).length > 0) {
        writeLocalFlashcardSrs(user.id, mergedSrs);
      }

      const normalizedGoal = normalizeGoal(learnerData?.goal);
      const normalizedDailyMinutes = normalizeDailyMinutes(learnerData?.daily_minutes);
      const rawLastActiveDate =
        typeof gamifyData?.last_activity_date === 'string'
          ? gamifyData.last_activity_date.slice(0, 10)
          : '';
      const rawStreakDays = gamifyData?.streak_days ?? 0;
      const effectiveStreakDays =
        rawLastActiveDate &&
        /^\d{4}-\d{2}-\d{2}$/.test(rawLastActiveDate) &&
        rawLastActiveDate < learningDate(1)
          ? 0
          : rawStreakDays;

      const builtProfile: LearnerProfile = {
        id: user.id,
        name: firstName,
        firstName,
        lastName,
        email: user.email || userProfileData?.email || '',
        avatarUrl: userProfileData?.avatar_url || '',
        selectedCourseId: learnerData?.selected_course_id || '',
        goal: normalizedGoal,
        dailyMinutes: normalizedDailyMinutes,
        initialLevel: normalizeLevel(learnerData?.initial_level),
        courseLevels: normalizedCourseLevels,
        ...(Object.keys(courseLearningPlans).length > 0 ? { courseLearningPlans } : {}),
        xp: gamifyData?.xp || 0,
        streakDays: effectiveStreakDays,
        lastActiveDate: gamifyData?.last_activity_date ?? '',
        scoresByCourse,
        placementScoreByCourse: mergedPlacementScore,
        placementCefrByCourse: mergedPlacementCefr,
        placementSkillScoresByCourse: mergedPlacementSkillScores,
        completedLessonIds,
        completedNodeIds,
        completedReinforcementIds: (reinfRows || []).map((r) => r.reinforcement_node_id),
        flashcardSrsByCourse: mergedSrs,
        createdAt: new Date(learnerData?.created_at || Date.now()).getTime(),
      };
      if (!(await this.verifySameSession(expectedSessionEpoch, expectedUserId))) {
        throw staleProfileUpdateError();
      }
      if (this.mutationEpoch !== expectedMutationEpoch) {
        const newerCached = this.getCachedProfile();
        return newerCached && newerCached.id === expectedUserId ? newerCached : builtProfile;
      }
      this.cachedProfile = builtProfile;
      this.lastDeltaIdempotencyKey = null;
      return builtProfile;
    } catch (err) {
      if (!(err instanceof Error && err.name === 'AbortError')) {
        console.warn('Error fetching Supabase learner profile:', err);
      }
      throw err;
    }
  }

  async updateProfile(updates: Partial<LearnerProfile>, options?: ProfileUpdateOptions): Promise<LearnerProfile> {
    if (isDemoRuntimeActive() || !isSupabaseConfigured) {
      return (await this.demoRepository()).updateProfile(updates);
    }

    const ensureCurrent = () => {
      if (options?.isCurrent && !options.isCurrent()) {
        throw staleProfileUpdateError();
      }
    };

    try {
      ensureCurrent();
      const user = await this.requireAuthenticatedUser();
      const expectedSessionEpoch = this.sessionEpoch;
      const expectedUserId = user.id;
      const client = await this.getClient();
      ensureCurrent();
      if (!(await this.verifySameSession(expectedSessionEpoch, expectedUserId))) {
        throw staleProfileUpdateError();
      }

      const hasIdentityUpdate =
        updates.name !== undefined ||
        updates.firstName !== undefined ||
        updates.lastName !== undefined ||
        updates.avatarUrl !== undefined;

      const currentProfile =
        options?.baseProfile ??
        (!options?.skipPreRead || hasIdentityUpdate ? await this.getProfile() : undefined);

      ensureCurrent();
      if (!(await this.verifySameSession(expectedSessionEpoch, expectedUserId))) {
        throw staleProfileUpdateError();
      }

      this.mutationEpoch += 1;
      this.inFlightProfile = undefined;

      // Sync public.profiles if name/names/avatar are updated
      if (hasIdentityUpdate) {
        const newFirst = updates.firstName || updates.name || currentProfile?.firstName || 'Foydalanuvçi';
        const newLast = updates.lastName ?? currentProfile?.lastName ?? '';
        const newDisplay = newLast ? `${newFirst} ${newLast}` : newFirst;

        const { error: profileUpdateError } = await client.from('profiles').update({
          first_name: newFirst,
          last_name: newLast,
          display_name: newDisplay,
          avatar_url: updates.avatarUrl ?? currentProfile?.avatarUrl ?? null,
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
      if (updates.flashcardSrsByCourse !== undefined) {
        preferences.flashcard_srs_by_course = updates.flashcardSrsByCourse;
      }
      if (Object.keys(preferences).length > 0) {
        ensureCurrent();
        if (!(await this.verifySameSession(expectedSessionEpoch, expectedUserId))) {
          throw staleProfileUpdateError();
        }
        const { error: learnerUpdateError } = await client.from('learner_profiles').upsert({
          user_id: user.id,
          ...preferences,
          updated_at: new Date().toISOString(),
        });
        if (learnerUpdateError) throw learnerUpdateError;
      }

      ensureCurrent();
      if (!(await this.verifySameSession(expectedSessionEpoch, expectedUserId))) {
        throw staleProfileUpdateError();
      }
      this.mutationEpoch += 1;
      this.inFlightProfile = undefined;

      if (updates.flashcardSrsByCourse !== undefined) {
        writeLocalFlashcardSrs(user.id, updates.flashcardSrsByCourse);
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

      if (options?.skipPreRead && options?.baseProfile && options.baseProfile.id === expectedUserId) {
        const mergedProfile: LearnerProfile = {
          ...options.baseProfile,
          ...updates,
          updatedAt: Date.now(),
        };
        this.cachedProfile = mergedProfile;
        this.lastDeltaIdempotencyKey = null;
        return mergedProfile;
      }

      this.cachedProfile = null;
      this.lastDeltaIdempotencyKey = null;
      // Report persisted values, never a locally merged success payload.
      return await this.getProfile();
    } catch (err) {
      if (!(err instanceof Error && err.name === 'AbortError')) {
        console.warn('Error updating Supabase learner profile:', err);
      }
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
    const client = await this.getClient();
    const { error } = await client.rpc('save_course_learning_plan', {
      p_course_id: courseId, p_goal: goal, p_daily_minutes: dailyMinutes, p_level: initialLevel,
    });
    if (error) throw new Error(error.message);
    this.invalidateProfileCache();
    return this.getProfile();
  }

  async saveSkillScores(courseId: string, scores: Record<string, SkillScore>): Promise<void> {
    if (isDemoRuntimeActive() || !isSupabaseConfigured) {
      return (await this.demoRepository()).saveSkillScores(courseId, scores);
    }

    try {
      await this.requireAuthenticatedUser();
      const client = await this.getClient();

      const { error } = await client.rpc('recalculate_skill_scores', {
        p_course_id: courseId,
      });
      if (error) throw error;
      this.invalidateProfileCache();
    } catch (err) {
      console.warn('Error recalculating skill scores in Supabase:', err);
      throw err;
    }
  }

  async savePlacementAttempt(data: PlacementAttemptData): Promise<string> {
    if (isDemoRuntimeActive() || !isSupabaseConfigured) {
      return (await this.demoRepository()).savePlacementAttempt(data);
    }

    throw new Error('Unsupported operation: use advance_placement session RPC in online mode.');
  }

  async advancePlacement(courseId: string, answer?: { sessionId: string; questionId: string; selectedIndex: number },
    restart = false): Promise<PlacementSession> {
    const client = await this.getClient();
    const { data: rawData, error } = await client.rpc('advance_placement', {
      p_course_id: courseId,
      ...(answer && { p_session_id: answer.sessionId, p_question_id: answer.questionId, p_selected_index: answer.selectedIndex }),
      ...(restart && { p_restart: true }),
    });
    const data = isPlainRecord(rawData) ? rawData : null;
    const rawQuestion = data && isPlainRecord(data.question) ? data.question : null;
    const rawResult = data && isPlainRecord(data.result) ? data.result : null;
    if (error || !data || typeof data.session_id !== 'string' || !data.session_id || (!rawQuestion && !rawResult)) {
      throw new Error(error?.code === '22023' || error?.code === '42501'
        ? error.message : 'Diagnostika bilan boğlanib bölmadi. Qayta urinib köring.');
    }
    if (rawResult) {
      this.invalidateProfileCache();
    }
    const rawAnswers = rawResult && Array.isArray(rawResult.answers) ? rawResult.answers : [];
    const review = rawAnswers.filter(isPlainRecord).map((a) => ({
      questionId: String(a.question_id ?? ''),
      selectedIndex: typeof a.selected_index === 'number' ? Math.trunc(a.selected_index) : 0,
      isCorrect: Boolean(a.is_correct),
      timeSpentSeconds: typeof a.time_spent_seconds === 'number' ? Math.trunc(a.time_spent_seconds) : 0,
      questionText: typeof a.question_text === 'string' ? updatedCourseText(a.question_text, courseId) : '',
      ...(typeof a.question_text_ru === 'string' && a.question_text_ru ? { questionTextRu: a.question_text_ru } : {}),
      selectedOption: typeof a.selected_option === 'string' ? updatedCourseText(a.selected_option, courseId) : '',
      ...(typeof a.selected_option_ru === 'string' && a.selected_option_ru ? { selectedOptionRu: a.selected_option_ru } : {}),
      correctOption: typeof a.correct_option === 'string' ? updatedCourseText(a.correct_option, courseId) : '',
      ...(typeof a.correct_option_ru === 'string' && a.correct_option_ru ? { correctOptionRu: a.correct_option_ru } : {}),
      explanation: typeof a.explanation === 'string' ? updatedCourseText(a.explanation, courseId) : '',
      ...(typeof a.explanation_ru === 'string' && a.explanation_ru ? { explanationRu: a.explanation_ru } : {}),
    }));
    const serverSkillScores: Record<string, SkillScore> = {};
    const completedAtRaw = rawResult && typeof rawResult.completed_at === 'string' ? rawResult.completed_at : '';
    if (rawResult && isPlainRecord(rawResult.skill_scores)) {
      for (const [sid, rawEntry] of Object.entries(rawResult.skill_scores)) {
        if (!isPlainRecord(rawEntry)) continue;
        const scoreVal = typeof rawEntry.score === 'number' ? SkillScoringEngine.clampScore(rawEntry.score) : 0;
        const attCount = typeof rawEntry.attempt_count === 'number'
          ? Math.trunc(rawEntry.attempt_count)
          : typeof rawEntry.attemptCount === 'number'
            ? Math.trunc(rawEntry.attemptCount)
            : 2;
        const rawMastery = rawEntry.mastery_level ?? rawEntry.masteryLevel;
        serverSkillScores[sid] = {
          skillId: sid,
          courseId,
          score: scoreVal,
          lastUpdated: Date.parse(completedAtRaw) || Date.now(),
          masteryLevel:
            rawMastery === 'mastered' ||
            rawMastery === 'proficient' ||
            rawMastery === 'developing' ||
            rawMastery === 'needs_remediation'
              ? rawMastery
              : SkillScoringEngine.getMasteryLevel(scoreVal, attCount),
          isWeakestFocus: Boolean(rawEntry.is_weakest_focus ?? rawEntry.isWeakestFocus),
          attemptCount: attCount,
          confidence: SkillScoringEngine.computeConfidence(attCount),
        };
      }
    }
    const safeMedia = rawQuestion ? readApprovedLessonMedia(rawQuestion.media) : undefined;
    const rawOptions = rawQuestion && Array.isArray(rawQuestion.options)
      ? rawQuestion.options.filter((opt): opt is string => typeof opt === 'string')
      : [];
    const rawOptionsRu = rawQuestion && Array.isArray(rawQuestion.options_ru)
      ? rawQuestion.options_ru.filter((opt): opt is string => typeof opt === 'string')
      : [];
    return {
      id: data.session_id,
      number: typeof data.question_number === 'number' ? Math.trunc(data.question_number) : 1,
      total: typeof data.total_questions === 'number' ? Math.trunc(data.total_questions) : 8,
      wasReset: Boolean(data.reset),
      canRetake: Boolean(data.can_retake),
      question: rawQuestion ? {
        id: String(rawQuestion.id ?? ''),
        courseId: String(rawQuestion.course_id ?? courseId),
        skillId: String(rawQuestion.skill_id ?? ''),
        text: typeof rawQuestion.text === 'string' ? updatedCourseText(rawQuestion.text, courseId) : '',
        ...(typeof rawQuestion.text_ru === 'string' && rawQuestion.text_ru ? { textRu: rawQuestion.text_ru } : {}),
        options: rawOptions.map((text) => updatedCourseText(text, courseId)),
        ...(rawOptionsRu.length > 0 ? { optionsRu: rawOptionsRu } : {}),
        ...(typeof rawQuestion.context_snippet === 'string' && rawQuestion.context_snippet
          ? { contextSnippet: rawQuestion.context_snippet }
          : {}),
        ...(typeof rawQuestion.context_snippet_ru === 'string' && rawQuestion.context_snippet_ru
          ? { contextSnippetRu: rawQuestion.context_snippet_ru }
          : {}),
        ...(typeof rawQuestion.formula_latex === 'string' && rawQuestion.formula_latex
          ? { formulaLatex: rawQuestion.formula_latex }
          : {}),
        ...(typeof rawQuestion.audio_sim_text === 'string' && rawQuestion.audio_sim_text
          ? { audioSimText: rawQuestion.audio_sim_text }
          : {}),
        ...(typeof rawQuestion.audio_sim_speaker === 'string' && rawQuestion.audio_sim_speaker
          ? { audioSimSpeaker: rawQuestion.audio_sim_speaker }
          : {}),
        ...(safeMedia ? { media: safeMedia } : {}),
        difficulty: 'medium',
        explanation: '',
      } : null,
      result: rawResult ? {
        assessmentId: String(rawResult.attempt_id ?? ''),
        courseId,
        weakestSkillId: typeof rawResult.weakest_skill_id === 'string' ? rawResult.weakest_skill_id : '',
        ...(typeof rawResult.score === 'number' ? { overallScore: rawResult.score } : {}),
        ...(typeof rawResult.placement_cefr === 'string' ? { placementCefr: rawResult.placement_cefr as CefrLevelId } : {}),
        ...(typeof rawResult.assessed_cefr === 'string' ? { assessedCefr: rawResult.assessed_cefr as CefrLevelId } : {}),
        ...(rawResult.unlocked_cefr_floor !== undefined
          ? { unlockedCefrFloor: (rawResult.unlocked_cefr_floor ?? null) as CefrLevelId | null }
          : {}),
        ...(Object.keys(serverSkillScores).length > 0 ? { computedScores: serverSkillScores } : {}),
        submissions: review,
        review,
        timestamp: Date.parse(completedAtRaw) || Date.now(),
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

    throw new Error('Unsupported operation: use advance_placement session RPC in online mode.');
  }

  async markLessonCompleted(lessonId: string, courseId?: string | null): Promise<void> {
    if (isDemoRuntimeActive() || !isSupabaseConfigured) {
      await (await this.demoRepository()).markLessonCompleted(lessonId, courseId);
      return;
    }

    try {
      await this.requireAuthenticatedUser();
      const client = await this.getClient();

      const resolvedCourseId = await resolveLessonCourseId(lessonId, courseId);
      if (!resolvedCourseId) {
        throw new Error(`Dars kursi aniqlanmadi: ${lessonId}`);
      }

      const { data, error } = await client.rpc('complete_lesson', {
        p_lesson_id: lessonId,
        p_course_id: resolvedCourseId,
      });
      if (error || data?.completed !== true) throw error || new Error('Dars yakuni serverda tasdiqlanmadi.');
      this.invalidateProfileCache();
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
      const client = await this.getClient();
      const { data, error } = await client.rpc('complete_reinforcement', {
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
      this.invalidateProfileCache();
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
      const client = await this.getClient();
      if (request.idempotencyKey && request.idempotencyKey.length > 128) {
        throw new Error('Idempotency kaliti uzunligi 128 belgidan oshmasligi shart.');
      }
      if (request.selectedAnswer && request.selectedAnswer.length > 4000) {
        throw new Error('Javob matni 4000 belgidan oshmasligi shart.');
      }

      const effectiveKey = request.idempotencyKey || generateAttemptUuid();
      const { data, error } = await client.rpc('submit_answer_attempt', {
        p_user_id: user.id,
        p_course_id: request.courseId,
        p_skill_id: request.skillId,
        p_lesson_id: request.lessonId || 'general',
        p_question_id: request.questionId,
        p_selected_index: request.selectedIndex,
        p_selected_text: request.selectedAnswer,
        p_idempotency_key: effectiveKey,
      });

      if (error || !data) {
        throw new Error(error?.message || 'Javob serverda saqlanmadi.');
      }

      let correctOption: string | undefined = data.is_correct ? request.selectedAnswer : undefined;
      let explanation =
        typeof data.explanation === 'string' && data.explanation.trim().length > 0
          ? data.explanation
          : 'Javob baholandi.';
      if (!data.is_correct) {
        try {
          const { data: feedback } = await client.rpc('get_mistake_feedback', {
            p_course_id: request.courseId,
            p_skill_id: request.skillId,
            p_question_id: request.questionId,
          });
          if (typeof feedback?.correctOption === 'string') correctOption = updatedCourseText(feedback.correctOption, request.courseId);
          if (typeof feedback?.explanation === 'string' && feedback.explanation) explanation = feedback.explanation;
        } catch (error: unknown) {
          // Scoring has already committed. Keep that result usable.
          AppLogger.warn('SupabaseLearnerRepository', 'Mistake feedback lookup failed after scoring commit', error);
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
        effectiveAttemptCount:
          typeof data.effective_attempt_count === 'number' ? data.effective_attempt_count : undefined,
        correctAttempts: typeof data.correct_attempts === 'number' ? data.correct_attempts : undefined,
        streakDays: typeof data.streak_days === 'number' ? data.streak_days : undefined,
        lastActiveDate:
          typeof data.last_activity_date === 'string' && data.last_activity_date.trim()
            ? data.last_activity_date.trim().slice(0, 10)
            : undefined,
        alreadyProcessed: Boolean(data.already_processed),
      };

      this.applyAnswerAttemptDelta(request.courseId, request.skillId, {
        ...result,
        idempotencyKey: effectiveKey,
      });
      return result;
    } catch (err) {
      console.warn('Exception during submitAnswerAttempt RPC:', err);
      throw err;
    }
  }

  async submitAIPracticeAttempt(request: SubmitAIPracticeAttemptRequest): Promise<SubmitAnswerAttemptResult> {
    if (isDemoRuntimeActive() || !isSupabaseConfigured) {
      return (await this.demoRepository()).submitAIPracticeAttempt(request);
    }

    await this.requireAuthenticatedUser();
    const client = await this.getClient();
    const itemId = request.itemId?.trim();
    if (!itemId) {
      throw new Error('Amaliy mashq identifikatori yetishmaydi.');
    }

    const { data, error } = await client.rpc('submit_ai_practice_attempt', {
      p_item_id: itemId,
      p_selected_index: request.selectedIndex,
    });

    if (error || !data || typeof data.is_correct !== 'boolean') {
      throw new Error(error?.message || 'Amaliy maşq javobini tekşirib bölmadi.');
    }

    return {
      isCorrect: Boolean(data.is_correct),
      explanation:
        typeof data.explanation === 'string' && data.explanation.trim()
          ? data.explanation
          : 'Amaliy mashq tekshirildi.',
      newSkillScore: 0,
      overallScore: 0,
      xpAwarded: 0,
    };
  }

  async recordAnswerAttempt(attempt: Omit<AnswerAttemptRecord, 'id' | 'timestamp'>): Promise<AnswerAttemptRecord> {
    if (isDemoRuntimeActive() || !isSupabaseConfigured) return (await this.demoRepository()).recordAnswerAttempt(attempt);

    try {
      const user = await this.requireAuthenticatedUser();
      const client = await this.getClient();
      const effectiveKey = attempt.idempotencyKey || generateAttemptUuid();

      // Invoke server-side RPC if available
      const { data, error } = await client.rpc('submit_answer_attempt', {
        p_user_id: user.id,
        p_course_id: attempt.courseId,
        p_skill_id: attempt.skillId,
        p_lesson_id: attempt.lessonId || 'general',
        p_question_id: attempt.questionId,
        p_selected_index: attempt.selectedIndex,
        p_selected_text: attempt.selectedAnswer,
        p_idempotency_key: effectiveKey,
      });

      if (error || !data) throw new Error(error?.message || 'Javob serverda saqlanmadi.');

      this.applyAnswerAttemptDelta(attempt.courseId, attempt.skillId, {
        newSkillScore: typeof data.new_skill_score === 'number' ? data.new_skill_score : undefined,
        xpAwarded: typeof data.xp_awarded === 'number' ? data.xp_awarded : undefined,
        totalXp: typeof data.total_xp === 'number' ? data.total_xp : undefined,
        totalAttempts: typeof data.total_attempts === 'number' ? data.total_attempts : undefined,
        effectiveAttemptCount:
          typeof data.effective_attempt_count === 'number' ? data.effective_attempt_count : undefined,
        streakDays: typeof data.streak_days === 'number' ? data.streak_days : undefined,
        lastActiveDate:
          typeof data.last_activity_date === 'string' && data.last_activity_date.trim()
            ? data.last_activity_date.trim().slice(0, 10)
            : undefined,
        alreadyProcessed: Boolean(data.already_processed),
        idempotencyKey: effectiveKey,
      });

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
    const client = await this.getClient();
    const { data, error } = await client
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
      const client = await this.getClient();

      const now = Date.now();
      const since = learningDate(days - 1, now);

      const data = await fetchAllPostgrestPages<{
        activity_date: string;
        active_seconds: number | null;
        xp_earned: number | null;
        lessons_completed: number | null;
        questions_answered: number | null;
        correct_answers: number | null;
        accuracy_percent: number | null;
      }>(() =>
        client
          .from('daily_learning_stats')
          .select('activity_date, active_seconds, xp_earned, lessons_completed, questions_answered, correct_answers, accuracy_percent')
          .eq('user_id', user.id)
          .gte('activity_date', since)
          .order('activity_date', { ascending: true }) as never,
      );

      const byDate = new Map<string, DailyActivitySummary>();
      for (const row of data || []) {
        byDate.set(row.activity_date, {
          date: row.activity_date,
          activeMinutes: Math.floor((row.active_seconds || 0) / 60),
          xpEarned: row.xp_earned || 0,
          lessonsCompleted: row.lessons_completed || 0,
          questionsAnswered: row.questions_answered ?? 0,
          correctAnswers: row.correct_answers ?? 0,
          accuracyPercent: row.accuracy_percent ?? 0,
        });
      }

      // Pad missing days with zeroes so the chart always has `days` columns.
      const result: DailyActivitySummary[] = [];
      for (let i = days - 1; i >= 0; i--) {
        const dateStr = learningDate(i, now);
        result.push(
          byDate.get(dateStr) || {
            date: dateStr,
            activeMinutes: 0,
            xpEarned: 0,
            lessonsCompleted: 0,
            questionsAnswered: 0,
            correctAnswers: 0,
            accuracyPercent: 0,
          }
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
    const client = await this.getClient();
    const { data, error } = await client.rpc('award_xp', {
      p_amount: amount,
      p_action_key: actionIdempotencyKey || `xp_${Date.now()}`,
    });
    if (error || !data) throw error || new Error('XP serverda saqlanmadi.');
    this.invalidateProfileCache();
    return Number(data.xp || 0);
  }

  async recordDailyActivity(dateStr?: string): Promise<number> {
    if (isDemoRuntimeActive() || !isSupabaseConfigured) return (await this.demoRepository()).recordDailyActivity(dateStr);
    const client = await this.getClient();
    const { data, error } = await client.rpc('record_learning_activity', {
      p_activity_date: dateStr || null,
    });
    if (error || !data) throw error || new Error('Kunlik faollik serverda saqlanmadi.');
    this.invalidateProfileCache();
    return Number(data.streak_days || 0);
  }

  async resetAll(): Promise<LearnerProfile> {
    if (isDemoRuntimeActive() || !isSupabaseConfigured) return (await this.demoRepository()).resetAll();
    throw new Error('Production learner reset is not supported by the server contract.');
  }

  async recordFlashcardSrs(
    courseId: string,
    cardId: string,
    rating: 'need_practice' | 'remembered',
    intervalsDays?: readonly number[],
  ): Promise<LearnerProfile> {
    if (isDemoRuntimeActive() || !isSupabaseConfigured) {
      return (await this.demoRepository()).recordFlashcardSrs(courseId, cardId, rating, intervalsDays);
    }
    const initialSessionEpoch = this.sessionEpoch;
    const expectedUserId =
      this.getCachedProfile()?.id ?? (await this.requireAuthenticatedUser()).id;
    const expectedSessionEpoch = this.sessionEpoch;
    if (
      expectedSessionEpoch !== initialSessionEpoch &&
      this.activeSessionUserId !== expectedUserId
    ) {
      throw staleProfileUpdateError();
    }

    const run = async (): Promise<LearnerProfile> => {
      if (isDemoRuntimeActive() || !isSupabaseConfigured) {
        return (await this.demoRepository()).recordFlashcardSrs(courseId, cardId, rating, intervalsDays);
      }
      if (!(await this.verifySameSession(expectedSessionEpoch, expectedUserId))) {
        throw staleProfileUpdateError();
      }
      const cached = this.getCachedProfile();
      const profile =
        cached && cached.id === expectedUserId ? cached : await this.getProfile();
      if (
        profile.id !== expectedUserId ||
        !(await this.verifySameSession(expectedSessionEpoch, expectedUserId))
      ) {
        throw staleProfileUpdateError();
      }
      const client = await this.getClient();
      const localSrs = readLocalFlashcardSrs(expectedUserId);
      const mergedBase = mergeFlashcardSrsByCourse(localSrs, profile.flashcardSrsByCourse ?? {});
      const byCourse = { ...mergedBase };
      const courseDeck = { ...(byCourse[courseId] ?? {}) };
      courseDeck[cardId] = computeNextFlashcardSrs(courseDeck[cardId], cardId, rating, new Date(), intervalsDays);
      byCourse[courseId] = courseDeck;
      writeLocalFlashcardSrs(expectedUserId, byCourse);
      const srsMutationEpoch = ++this.mutationEpoch;
      this.inFlightProfile = undefined;
      try {
        const { error: srsError } = await client.from('learner_profiles').upsert({
          user_id: expectedUserId,
          flashcard_srs_by_course: byCourse as never,
          updated_at: new Date().toISOString(),
        });
        if (srsError) {
          console.warn('Error persisting flashcard SRS to Supabase:', srsError);
        }
      } catch (err) {
        console.warn('Exception persisting flashcard SRS to Supabase:', err);
      }
      if (!(await this.verifySameSession(expectedSessionEpoch, expectedUserId))) {
        throw staleProfileUpdateError();
      }
      const currentCached = this.getCachedProfile();
      if (currentCached && currentCached.id === expectedUserId) {
        const nextSrs =
          this.mutationEpoch === srsMutationEpoch
            ? byCourse
            : mergeFlashcardSrsByCourse(byCourse, currentCached.flashcardSrsByCourse ?? {});
        const mergedProfile: LearnerProfile = {
          ...currentCached,
          flashcardSrsByCourse: nextSrs,
        };
        this.cachedProfile = mergedProfile;
        return mergedProfile;
      }
      return { ...profile, flashcardSrsByCourse: byCourse };
    };

    const next = this.srsQueue.then(run, run);
    this.srsQueue = next.catch(() => {});
    return next;
  }

  clearSessionState(): void {
    this.sessionEpoch += 1;
    this.mutationEpoch += 1;
    this.activeSessionUserId = null;
    this.fallbackRepo = undefined;
    this.inFlightProfile = undefined;
    this.cachedProfile = null;
    this.lastDeltaIdempotencyKey = null;
    this.demoReminders = true;
    this.srsQueue = Promise.resolve();
    try {
      globalThis.sessionStorage?.removeItem('bilimyol_demo_progress');
    } catch { /* Ignore storage errors during logout cleanup. */ }
  }
}

export const supabaseLearnerRepository = new SupabaseLearnerRepository();

registerSessionResetHandler(() => {
  supabaseLearnerRepository.clearSessionState();
});
registerLearnerIdentitySyncHandler((identity) => {
  supabaseLearnerRepository.syncIdentityId(identity.id);
});
registerSessionHeartbeatHandler((heartbeatPayload) => {
  supabaseLearnerRepository.notifySessionHeartbeat(heartbeatPayload);
});
