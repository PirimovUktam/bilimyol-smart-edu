import type { Session } from '@supabase/supabase-js';
import { isPlainRecord } from '@/core/utils/typeGuards';

export interface ClearedRecoveryClaim {
  userId?: string;
  accessToken?: string;
  recoveryTimestamp?: number;
  clearedAt?: number;
}

export type ClearedRecoveryToken = string | number | ClearedRecoveryClaim | null;

export interface ResolveRecoveryStateInput {
  event: string;
  session: Session | null;
  storedRecoveryUserId: string | null;
  clearedToken?: ClearedRecoveryToken;
}

export interface ResolveRecoveryStateResult {
  isPasswordRecovery: boolean;
  recoveryUserId: string | null;
  clearClearedMarker: boolean;
}

export interface NormalizedAmrEntry {
  method: string;
  timestamp: number;
}

export function decodeJwtPayload(token: string | undefined | null): Record<string, unknown> | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length < 2) return null;
  try {
    const normalized = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized.padEnd(normalized.length + ((4 - (normalized.length % 4)) % 4), '=');
    const json = typeof globalThis.atob === 'function'
      ? globalThis.atob(padded)
      : Buffer.from(padded, 'base64').toString('utf8');
    const parsed = JSON.parse(json) as unknown;
    return isPlainRecord(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export function extractAmrEntries(session: Session | null, payload: Record<string, unknown> | null): NormalizedAmrEntry[] {
  const rawAmr = payload?.amr ?? (session as { amr?: unknown } | null)?.amr;
  if (!Array.isArray(rawAmr)) return [];
  const entries: NormalizedAmrEntry[] = [];
  for (const item of rawAmr) {
    if (typeof item === 'string' && item) {
      entries.push({ method: item, timestamp: 0 });
    } else if (item && typeof item === 'object' && typeof (item as { method?: unknown }).method === 'string') {
      const ts = (item as { timestamp?: unknown }).timestamp;
      entries.push({
        method: (item as { method: string }).method,
        timestamp: typeof ts === 'number' && Number.isFinite(ts) ? ts : 0,
      });
    }
  }
  return entries;
}

export function parseClearedToken(clearedToken?: ClearedRecoveryToken): ClearedRecoveryClaim | null {
  if (clearedToken === undefined || clearedToken === null) return null;
  if (typeof clearedToken === 'number' && Number.isFinite(clearedToken)) {
    return { clearedAt: clearedToken };
  }
  if (typeof clearedToken === 'string') {
    const trimmed = clearedToken.trim();
    if (!trimmed) return null;
    if (trimmed.startsWith('{')) {
      try {
        const parsed = JSON.parse(trimmed) as unknown;
        if (isPlainRecord(parsed)) return parsed as ClearedRecoveryClaim;
      } catch { /* Treat as raw access token when not JSON. */ }
    }
    return { accessToken: trimmed };
  }
  if (typeof clearedToken === 'object') return clearedToken;
  return null;
}

export function hasUnresolvedRecoveryAmrClaim(
  session: Session | null,
  clearedToken?: ClearedRecoveryToken,
): boolean {
  if (!session?.user?.id) return false;
  const payload = decodeJwtPayload(session.access_token);
  const entries = extractAmrEntries(session, payload);
  const recoveryEntries = entries.filter((entry) => entry.method === 'recovery');
  if (recoveryEntries.length === 0) return false;

  const latestRecoveryTs = Math.max(...recoveryEntries.map((entry) => entry.timestamp));
  const hasNewerPasswordAuth = entries.some(
    (entry) => entry.method === 'password' && entry.timestamp > latestRecoveryTs,
  );
  if (hasNewerPasswordAuth) return false;

  const cleared = parseClearedToken(clearedToken);
  if (cleared && (!cleared.userId || cleared.userId === session.user.id)) {
    if (cleared.accessToken && session.access_token === cleared.accessToken) {
      return false;
    }
    if (
      typeof cleared.recoveryTimestamp === 'number' &&
      Number.isFinite(cleared.recoveryTimestamp) &&
      latestRecoveryTs > 0 &&
      latestRecoveryTs <= cleared.recoveryTimestamp
    ) {
      return false;
    }
    if (typeof cleared.clearedAt === 'number' && Number.isFinite(cleared.clearedAt)) {
      if (latestRecoveryTs > 0 && latestRecoveryTs <= cleared.clearedAt) {
        return false;
      }
      const iat = typeof payload?.iat === 'number' && Number.isFinite(payload.iat) ? payload.iat : undefined;
      if (latestRecoveryTs === 0 && (iat === undefined || iat <= cleared.clearedAt)) {
        return false;
      }
    }
  }

  return true;
}

export function resolveInitialOrEventRecoveryState({
  event,
  session,
  storedRecoveryUserId,
  clearedToken,
}: ResolveRecoveryStateInput): ResolveRecoveryStateResult {
  if (event === 'SIGNED_OUT' || !session?.user?.id) {
    return { isPasswordRecovery: false, recoveryUserId: null, clearClearedMarker: false };
  }
  const userId = session.user.id;
  if (event === 'PASSWORD_RECOVERY') {
    return { isPasswordRecovery: true, recoveryUserId: userId, clearClearedMarker: true };
  }
  if (storedRecoveryUserId === userId || hasUnresolvedRecoveryAmrClaim(session, clearedToken)) {
    return { isPasswordRecovery: true, recoveryUserId: userId, clearClearedMarker: false };
  }
  return { isPasswordRecovery: false, recoveryUserId: null, clearClearedMarker: false };
}
