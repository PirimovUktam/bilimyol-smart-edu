import { isSupabaseConfigured, supabase } from '@/core/config/supabase';
import type { Language } from '@/core/preferences/preferences';

const workerUrl = '/notifications-sw.js';
const ownerKey = 'bilimyol.web-push-owner';
const applicationServerKey = (import.meta.env.VITE_WEB_PUSH_PUBLIC_KEY ?? '').trim();

export type WebPushStatus = 'unsupported' | 'blocked' | 'disabled' | 'enabled';

export function supportsWebPush() {
  return isSupabaseConfigured && /^[A-Za-z0-9_-]{87}$/.test(applicationServerKey) &&
    globalThis.isSecureContext && 'serviceWorker' in navigator &&
    'PushManager' in globalThis && 'Notification' in globalThis;
}

function owner() {
  try { return localStorage.getItem(ownerKey); } catch { return null; }
}

function registration() {
  return navigator.serviceWorker.getRegistration(workerUrl);
}

function vapidKey() {
  return Uint8Array.from(atob(applicationServerKey.replaceAll('-', '+').replaceAll('_', '/')), char => char.charCodeAt(0));
}

function matchesVapidKey(subscription: PushSubscription, key: Uint8Array) {
  const saved = subscription.options.applicationServerKey;
  return saved?.byteLength === key.length && new Uint8Array(saved).every((byte, index) => byte === key[index]);
}

let mutation: Promise<unknown> = Promise.resolve();

function update<T>(operation: () => Promise<T>) {
  const result = mutation.then(operation);
  mutation = result.catch(() => {});
  return result;
}

type RegistrationAction = { action: 'register'; subscription: PushSubscriptionJSON; locale: Language } |
  { action: 'test' | 'unregister'; endpoint: string };

async function invoke(accountId: string, action: RegistrationAction) {
  const { data: { session } } = await supabase.auth.getSession();
  if (session?.user.id !== accountId) throw new Error('Push subscription requires the current account.');
  const { error } = await supabase.functions.invoke('learning-notifications', {
    body: { transport: 'web', ...action },
    headers: { Authorization: 'Bearer ' + session.access_token },
    timeout: action.action === 'unregister' ? 4_000 : 12_000,
  });
  if (error) throw error;
}

export async function getWebPushStatus(accountId: string): Promise<WebPushStatus> {
  if (!supportsWebPush()) return 'unsupported';
  if (Notification.permission === 'denied') return 'blocked';
  if (Notification.permission !== 'granted' || owner() !== accountId) return 'disabled';
  const serviceWorker = await registration();
  const subscription = await serviceWorker?.pushManager.getSubscription();
  return subscription && matchesVapidKey(subscription, vapidKey()) ? 'enabled' : 'disabled';
}

export async function enableWebPush(accountId: string, locale: Language) {
  if (!supportsWebPush()) throw new Error('Web Push is unavailable.');
  // Request OS/browser permission in the original click, before network calls.
  if (await Notification.requestPermission() !== 'granted') return false;

  return update(async () => {
    const serviceWorker = await navigator.serviceWorker.register(workerUrl);
    const active = serviceWorker.active ? serviceWorker : await navigator.serviceWorker.ready;
    let subscription = await active.pushManager.getSubscription();
    const publicKey = vapidKey();
    if (subscription && (owner() !== accountId || !matchesVapidKey(subscription, publicKey))) {
      await subscription.unsubscribe();
      subscription = null;
    }
    const created = !subscription;
    subscription ??= await active.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: publicKey });
    try {
      localStorage.setItem(ownerKey, accountId);
      await invoke(accountId, { action: 'register', subscription: subscription.toJSON(), locale });
      return true;
    } catch (error) {
      if (created) {
        await subscription.unsubscribe().catch(() => {});
        try { localStorage.removeItem(ownerKey); } catch { /* Browser storage unavailable. */ }
      }
      throw error;
    }
  });
}

export function refreshWebPush(accountId: string, locale: Language) {
  return update(async () => {
    if (await getWebPushStatus(accountId) !== 'enabled') return;
    const subscription = await (await registration())?.pushManager.getSubscription();
    if (subscription) await invoke(accountId, { action: 'register', subscription: subscription.toJSON(), locale });
  });
}

export function disableWebPush(accountId: string) {
  return update(async () => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator) || owner() !== accountId) return;
    const subscription = await (await registration())?.pushManager.getSubscription();
    try {
      if (subscription) await invoke(accountId, { action: 'unregister', endpoint: subscription.endpoint });
    } finally {
      try {
        await subscription?.unsubscribe();
      } finally {
        localStorage.removeItem(ownerKey);
      }
    }
  });
}

export async function testWebPush(accountId: string) {
  if (await getWebPushStatus(accountId) !== 'enabled') throw new Error('Web Push is disabled.');
  const subscription = await (await registration())?.pushManager.getSubscription();
  if (!subscription) throw new Error('Push subscription is missing.');
  await invoke(accountId, { action: 'test', endpoint: subscription.endpoint });
}
