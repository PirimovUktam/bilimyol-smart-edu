import { sha256Hex } from '@/core/utils/sha256';
import { isPlainRecord } from '@/core/utils/typeGuards';

const LOCAL_SRS_PREFIX = 'bilimyol_srs:';
const LOCAL_PLACEMENT_PREFIX = 'bilimyol_placement:';
const RECOVERY_USER_STORAGE_KEY = 'bilimyol_recovery_user_id';
const CLEARED_RECOVERY_STORAGE_KEY = 'bilimyol_recovery_cleared_claim';
const CALLBACK_DONE_STORAGE_KEY = 'bilimyol_auth_callback_done';
const TUPLE_USER_STORAGE_PREFIXES = [
  'bilimyol-media:',
  'bilimyol-reading:',
  'bilimyol-lesson-progress:',
  'bilimyol-pending-attempt:',
] as const;

function matchesClearedRecoveryClaimForUser(rawValue: string, targetUserId: string): boolean {
  const trimmed = rawValue.trim();
  if (!trimmed) return false;
  try {
    const parsed: unknown = JSON.parse(trimmed);
    if (!isPlainRecord(parsed)) return true;
    if (typeof parsed.accessToken === 'string' && parsed.accessToken.trim().length > 0) {
      return true;
    }
    if (typeof parsed.userId === 'string' && parsed.userId.trim() === targetUserId) {
      return true;
    }
    const expectedDigest = `sha256:${sha256Hex(`bilimyol-recovery-user-id:${targetUserId}`)}`;
    return typeof parsed.userIdDigest === 'string' && parsed.userIdDigest.trim() === expectedDigest;
  } catch {
    return true;
  }
}

type UserStoragePurgeListener = (targetUserId: string | null, purgeAll: boolean) => void;
const userStoragePurgeListeners = new Set<UserStoragePurgeListener>();

export function registerUserStoragePurgeListener(listener: UserStoragePurgeListener): () => void {
  userStoragePurgeListeners.add(listener);
  return () => {
    userStoragePurgeListeners.delete(listener);
  };
}

export interface PurgeUserStorageOptions {
  /**
   * When true (explicit shared-PC logout), removes all user-scoped
   * `bilimyol_srs:*`, `bilimyol_placement:*`, `bilimyol-media:*`,
   * `bilimyol-reading:*`, `bilimyol-lesson-progress:*`, and
   * `bilimyol-pending-attempt:*` entries from browser storage regardless of UUID
   * while preserving device-level UI preferences (`bilimyol.theme`,
   * `bilimyol.language`, `product_tour_completed`).
   */
  purgeAllUserTraces?: boolean;
}

export function matchesTupleStorageKeyForUser(
  key: string,
  targetUserId: string | null,
  purgeAll: boolean,
): boolean {
  const matchedPrefix = TUPLE_USER_STORAGE_PREFIXES.find((prefix) => key.startsWith(prefix));
  if (!matchedPrefix) return false;
  if (purgeAll) return true;
  if (!targetUserId) return false;

  const rawPayload = key.slice(matchedPrefix.length);
  try {
    const parsed: unknown = JSON.parse(rawPayload);
    return Array.isArray(parsed) && typeof parsed[0] === 'string' && parsed[0] === targetUserId;
  } catch {
    return false;
  }
}

function purgeSingleStorage(
  storage: Storage | undefined,
  trimmedUserId: string | null,
  purgeAll: boolean,
): void {
  if (!storage) return;
  const keysToRemove: string[] = [];

  try {
    if (purgeAll) {
      keysToRemove.push(
        RECOVERY_USER_STORAGE_KEY,
        CLEARED_RECOVERY_STORAGE_KEY,
        CALLBACK_DONE_STORAGE_KEY,
      );
    } else if (trimmedUserId) {
      keysToRemove.push(`${LOCAL_SRS_PREFIX}${trimmedUserId}`);
      keysToRemove.push(`${LOCAL_PLACEMENT_PREFIX}${trimmedUserId}`);
      const storedRecoveryUser = storage.getItem(RECOVERY_USER_STORAGE_KEY);
      if (storedRecoveryUser && storedRecoveryUser.trim() === trimmedUserId) {
        keysToRemove.push(RECOVERY_USER_STORAGE_KEY);
      }
      const storedClearedClaim = storage.getItem(CLEARED_RECOVERY_STORAGE_KEY);
      if (storedClearedClaim && matchesClearedRecoveryClaimForUser(storedClearedClaim, trimmedUserId)) {
        keysToRemove.push(CLEARED_RECOVERY_STORAGE_KEY);
      }
    }

    const total = storage.length;
    for (let i = 0; i < total; i += 1) {
      const key = storage.key(i);
      if (!key) continue;
      if (purgeAll && (key.startsWith(LOCAL_SRS_PREFIX) || key.startsWith(LOCAL_PLACEMENT_PREFIX))) {
        keysToRemove.push(key);
        continue;
      }
      if (matchesTupleStorageKeyForUser(key, trimmedUserId, purgeAll)) {
        keysToRemove.push(key);
      }
    }
  } catch {
    // Restricted storage environment: best-effort direct removals still run below.
  }

  for (const key of keysToRemove) {
    try {
      storage.removeItem(key);
    } catch {
      // Ignore individual storage removal errors in restricted frames.
    }
  }
}

export function purgeUserScopedBrowserStorage(
  userId?: string | null,
  options?: PurgeUserStorageOptions,
): void {
  const trimmedUserId = typeof userId === 'string' && userId.trim().length > 0 ? userId.trim() : null;
  const purgeAll = options?.purgeAllUserTraces === true;
  if (!purgeAll && !trimmedUserId) return;

  try {
    purgeSingleStorage(globalThis.localStorage, trimmedUserId, purgeAll);
  } catch {
    // localStorage getter itself can throw SecurityError in sandboxed contexts.
  }
  try {
    purgeSingleStorage(globalThis.sessionStorage, trimmedUserId, purgeAll);
  } catch {
    // sessionStorage getter itself can throw SecurityError in sandboxed contexts.
  }
  for (const listener of userStoragePurgeListeners) {
    try {
      listener(trimmedUserId, purgeAll);
    } catch {
      // Best-effort listener cleanup.
    }
  }
}
