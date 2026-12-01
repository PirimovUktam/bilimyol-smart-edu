import { afterEach, expect, it, vi } from 'vitest';

const { invoke, getSession } = vi.hoisted(() => ({
  invoke: vi.fn().mockResolvedValue({ error: null }),
  getSession: vi.fn(),
}));
vi.mock('@/core/config/supabase', () => ({
  isSupabaseConfigured: true,
  supabase: { auth: { getSession }, functions: { invoke } },
}));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it('prompts only for opt-in and registers, tests and revokes the current browser', async () => {
  const key = Buffer.alloc(65, 4);
  const account = 'current-learner';
  const endpoint = 'https://fcm.googleapis.com/fcm/send/example';
  const subscriptionData = { endpoint, keys: { p256dh: 'fake-key', auth: 'fake-auth' } };
  const unsubscribe = vi.fn().mockResolvedValue(true);
  const subscription = { endpoint, options: { applicationServerKey: Uint8Array.from(key).buffer }, toJSON: () => subscriptionData, unsubscribe };
  const getSubscription = vi.fn().mockResolvedValueOnce(null).mockResolvedValue(subscription);
  const subscribe = vi.fn().mockResolvedValue(subscription);
  const registration = { active: {}, pushManager: { getSubscription, subscribe } };
  const store = new Map<string, string>();
  const permission = vi.fn().mockResolvedValue('granted');

  vi.stubEnv('VITE_WEB_PUSH_PUBLIC_KEY', key.toString('base64url'));
  vi.stubGlobal('navigator', { serviceWorker: {
    getRegistration: vi.fn().mockResolvedValue(registration), register: vi.fn().mockResolvedValue(registration),
  } });
  vi.stubGlobal('isSecureContext', true);
  vi.stubGlobal('Notification', { permission: 'granted', requestPermission: permission });
  vi.stubGlobal('PushManager', class {});
  vi.stubGlobal('localStorage', {
    getItem: (name: string) => store.get(name),
    setItem: (name: string, value: string) => store.set(name, value),
    removeItem: (name: string) => store.delete(name),
  });
  getSession.mockResolvedValue({ data: { session: { user: { id: account }, access_token: 'test-token' } } });

  const { enableWebPush, getWebPushStatus, testWebPush, disableWebPush } = await import('@/core/services/webPush');
  expect(await getWebPushStatus(account)).toBe('disabled');
  expect(permission).not.toHaveBeenCalled();
  expect(await enableWebPush(account, 'uz')).toBe(true);
  expect(permission).toHaveBeenCalledOnce();
  expect(subscribe).toHaveBeenCalledWith({ userVisibleOnly: true, applicationServerKey: Uint8Array.from(key) });
  expect(invoke).toHaveBeenLastCalledWith('learning-notifications', expect.objectContaining({
    body: { action: 'register', transport: 'web', subscription: subscriptionData, locale: 'uz' },
    headers: { Authorization: 'Bearer test-token' },
  }));
  expect(await getWebPushStatus('another-learner')).toBe('disabled');
  await testWebPush(account);
  expect(invoke).toHaveBeenLastCalledWith('learning-notifications', expect.objectContaining({
    body: { action: 'test', transport: 'web', endpoint },
  }));
  await disableWebPush(account);
  expect(invoke).toHaveBeenLastCalledWith('learning-notifications', expect.objectContaining({
    body: { action: 'unregister', transport: 'web', endpoint },
  }));
  expect(unsubscribe).toHaveBeenCalledOnce();
  expect(await getWebPushStatus(account)).toBe('disabled');
});
