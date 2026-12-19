import { isSupabaseConfigured, supabase } from '@/core/config/supabase';
import { isDemoRuntimeActive } from '@/core/runtime/demoRuntime';
import { describeUserAgent } from '@/core/utils/userAgent';

export type DeviceClient = 'web' | 'android' | 'ios';

export interface DeviceSession {
  id: string;
  created_at: string;
  last_active_at: string;
  user_agent: string | null;
  ip: string | null;
  client: DeviceClient | null;
  device_label: string | null;
  is_current: boolean;
}

const TOUCH_INTERVAL_MS = 5 * 60 * 1000;
const TOUCH_STORAGE_PREFIX = 'bilimyol.deviceTouch.';
const memoryTouches = new Map<string, number>();

function isDeviceSessionsBackendReady(): boolean {
  return isSupabaseConfigured && !isDemoRuntimeActive();
}

function decodeBase64Url(segment: string): string {
  const base64 = segment.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64.padEnd(base64.length + ((4 - (base64.length % 4)) % 4), '=');
  if (typeof atob === 'function') {
    return atob(padded);
  }
  return Buffer.from(padded, 'base64').toString('utf8');
}

/** Extract GoTrue's `session_id` claim from an access JWT without verifying it. */
export function getJwtSessionId(accessToken: string | null | undefined): string | null {
  if (!accessToken || typeof accessToken !== 'string') return null;
  const parts = accessToken.split('.');
  if (parts.length < 2 || !parts[1]) return null;
  try {
    const parsed = JSON.parse(decodeBase64Url(parts[1])) as { session_id?: unknown };
    return typeof parsed.session_id === 'string' && parsed.session_id.trim().length > 0
      ? parsed.session_id.trim()
      : null;
  } catch {
    return null;
  }
}

function readLastTouched(sessionId: string): number {
  const key = `${TOUCH_STORAGE_PREFIX}${sessionId}`;
  try {
    const raw = typeof localStorage !== 'undefined' ? localStorage.getItem(key) : null;
    if (raw) {
      const parsed = Number(raw);
      if (Number.isFinite(parsed)) return parsed;
    }
  } catch { /* Fall back to in-memory throttle when storage is restricted. */ }
  return memoryTouches.get(sessionId) ?? 0;
}

function writeLastTouched(sessionId: string, timestamp: number): void {
  memoryTouches.set(sessionId, timestamp);
  const key = `${TOUCH_STORAGE_PREFIX}${sessionId}`;
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(key, String(timestamp));
    }
  } catch { /* Ignore storage quota/privacy mode failures. */ }
}

export function resetDeviceTouchCache(): void {
  memoryTouches.clear();
}

export async function touchDeviceSession(
  sessionId: string | null | undefined,
  options: { force?: boolean; now?: number } = {},
): Promise<void> {
  if (!isDeviceSessionsBackendReady() || !sessionId) return;
  const now = options.now ?? Date.now();
  if (!options.force && now - readLastTouched(sessionId) < TOUCH_INTERVAL_MS) {
    return;
  }
  writeLastTouched(sessionId, now);

  const label = typeof navigator !== 'undefined'
    ? describeUserAgent(navigator.userAgent).label
    : null;

  try {
    await supabase.rpc('touch_device_session', {
      p_client: 'web',
      p_device_label: label,
    });
  } catch {
    /* Non-critical activity ping: never disrupt the user's session. */
  }
}

export async function listMyDeviceSessions(): Promise<DeviceSession[]> {
  if (!isDeviceSessionsBackendReady()) return [];
  const { data, error } = await supabase.rpc('list_my_device_sessions');
  if (error) throw error;
  return Array.isArray(data) ? (data as DeviceSession[]) : [];
}

export async function revokeDeviceSession(sessionId: string): Promise<boolean> {
  if (!isDeviceSessionsBackendReady() || !sessionId) return false;
  const { data, error } = await supabase.rpc('revoke_my_device_session', {
    p_session_id: sessionId,
  });
  if (error) throw error;
  return Boolean(data);
}
