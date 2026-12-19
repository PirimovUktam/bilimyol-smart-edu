import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { describeUserAgent } from '@/core/utils/userAgent';

const mockBackend = vi.hoisted(() => ({
  configured: true,
  rpc: vi.fn(),
}));

vi.mock('@/core/config/supabase', () => ({
  get isSupabaseConfigured() { return mockBackend.configured; },
  supabase: { rpc: mockBackend.rpc },
}));

import { setDemoRuntimeActive } from '@/core/runtime/demoRuntime';
import {
  getJwtSessionId,
  listMyDeviceSessions,
  resetDeviceTouchCache,
  revokeDeviceSession,
  touchDeviceSession,
} from '@/core/services/deviceSessions';

function makeJwt(payload: Record<string, unknown>): string {
  const encode = (obj: unknown) => Buffer.from(JSON.stringify(obj), 'utf8').toString('base64url');
  return `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode(payload)}.sig`;
}

describe('describeUserAgent', () => {
  it('identifies Chrome on Windows as desktop', () => {
    const ua = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
    expect(describeUserAgent(ua)).toEqual({ label: 'Chrome · Windows', kind: 'desktop' });
  });

  it('identifies Safari on iPhone as mobile', () => {
    const ua = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1';
    expect(describeUserAgent(ua)).toEqual({ label: 'Safari · iPhone', kind: 'mobile' });
  });

  it('identifies Chrome on Android phone as mobile', () => {
    const ua = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.6778.39 Mobile Safari/537.36';
    expect(describeUserAgent(ua)).toEqual({ label: 'Chrome · Android', kind: 'mobile' });
  });

  it('identifies Dart HTTP client as BilimYöl mobile app', () => {
    expect(describeUserAgent('Dart/3.13 (dart:io)')).toEqual({ label: 'BilimYöl ilova', kind: 'mobile' });
  });

  it('distinguishes Edge, Firefox, iPad, and Android tablet', () => {
    expect(describeUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0'))
      .toEqual({ label: 'Edge · Windows', kind: 'desktop' });
    expect(describeUserAgent('Mozilla/5.0 (Macintosh; Intel Mac OS X 14.5; rv:132.0) Gecko/20100101 Firefox/132.0'))
      .toEqual({ label: 'Firefox · macOS', kind: 'desktop' });
    expect(describeUserAgent('Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1'))
      .toEqual({ label: 'Safari · iPad', kind: 'tablet' });
    expect(describeUserAgent('Mozilla/5.0 (Linux; Android 14; SM-X910) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36'))
      .toEqual({ label: 'Chrome · Android', kind: 'tablet' });
    expect(describeUserAgent(null)).toEqual({ label: 'Noma’lum qurilma', kind: 'desktop' });
  });
});

describe('deviceSessions service', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    resetDeviceTouchCache();
    setDemoRuntimeActive(false);
    mockBackend.configured = true;
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => store.set(k, v),
      removeItem: (k: string) => store.delete(k),
    });
    vi.stubGlobal('navigator', {
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0 Safari/537.36',
    });
    mockBackend.rpc.mockResolvedValue({ data: null, error: null });
  });

  afterEach(() => {
    setDemoRuntimeActive(false);
    vi.unstubAllGlobals();
  });

  it('extracts session_id from JWT payload and handles malformed tokens', () => {
    const token = makeJwt({ sub: 'u1', session_id: 'sess-123' });
    expect(getJwtSessionId(token)).toBe('sess-123');
    expect(getJwtSessionId('not-a-jwt')).toBeNull();
    expect(getJwtSessionId(null)).toBeNull();
  });

  it('throttles touchDeviceSession for 5 minutes per session and swallows errors', async () => {
    await touchDeviceSession('sess-1', { now: 1_000_000 });
    await touchDeviceSession('sess-1', { now: 1_000_000 + 60_000 });
    expect(mockBackend.rpc).toHaveBeenCalledTimes(1);
    expect(mockBackend.rpc).toHaveBeenCalledWith('touch_device_session', {
      p_client: 'web',
      p_device_label: 'Chrome · Windows',
    });

    await touchDeviceSession('sess-1', { now: 1_000_000 + 5 * 60_000 });
    expect(mockBackend.rpc).toHaveBeenCalledTimes(2);

    mockBackend.rpc.mockRejectedValueOnce(new Error('network down'));
    await expect(touchDeviceSession('sess-2', { now: 2_000_000 })).resolves.toBeUndefined();
  });

  it('skips backend calls when unconfigured or in demo mode', async () => {
    mockBackend.configured = false;
    expect(await listMyDeviceSessions()).toEqual([]);
    expect(await revokeDeviceSession('sess-2')).toBe(false);
    await touchDeviceSession('sess-1', { now: 1_000_000 });
    expect(mockBackend.rpc).not.toHaveBeenCalled();

    mockBackend.configured = true;
    setDemoRuntimeActive(true);
    expect(await listMyDeviceSessions()).toEqual([]);
    expect(mockBackend.rpc).not.toHaveBeenCalled();
  });
});
