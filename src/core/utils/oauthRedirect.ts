import type { MessageKey } from '@/core/locales/messages';

export const OAUTH_CALLBACK_PATH = '/auth/callback';

export const SUPPORTED_EMAIL_TOKEN_HASH_TYPES = [
  'email',
  'signup',
  'recovery',
  'invite',
  'magiclink',
  'email_change',
] as const;

export type SupportedEmailTokenHashType = typeof SUPPORTED_EMAIL_TOKEN_HASH_TYPES[number];

export interface EmailTokenHashParams {
  tokenHash: string;
  type: SupportedEmailTokenHashType;
}

export interface OAuthCallbackParams {
  code: string | null;
  tokenHash: string | null;
  error: string | null;
  errorCode: string | null;
  errorDescription: string | null;
  hasAccessToken: boolean;
  type: string | null;
}

/**
 * Builds a validated same-origin OAuth callback URL.
 * Allows https origins everywhere and loopback http origins for local development/testing.
 */
export function getSafeOAuthCallbackUrl(originInput?: string): string | null {
  const rawOrigin = originInput ?? (typeof window !== 'undefined' ? window.location.origin : '');
  if (!rawOrigin) return null;

  try {
    const parsed = new URL(rawOrigin);
    if (parsed.username || parsed.password) return null;
    const isHttps = parsed.protocol === 'https:';
    const isLocalHttp = parsed.protocol === 'http:' && (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
    if (!isHttps && !isLocalHttp) return null;
    return `${parsed.origin}${OAUTH_CALLBACK_PATH}`;
  } catch {
    return null;
  }
}

/**
 * Validates that a provider redirect URL returned by Supabase OAuth is a safe http(s) URL.
 */
export function isSafeProviderRedirectUrl(url: string | undefined): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    if (parsed.username || parsed.password) return false;
    const isHttps = parsed.protocol === 'https:';
    const isLocalHttp = parsed.protocol === 'http:' && (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');
    return isHttps || isLocalHttp;
  } catch {
    return false;
  }
}

export function parseOAuthCallbackParams(search: string, hash: string): OAuthCallbackParams {
  const searchParams = new URLSearchParams(search);
  const hashRaw = hash.startsWith('#') ? hash.slice(1) : hash;
  const hashParams = new URLSearchParams(hashRaw);

  const pick = (key: string): string | null => searchParams.get(key) ?? hashParams.get(key);

  return {
    code: pick('code'),
    tokenHash: pick('token_hash'),
    error: pick('error'),
    errorCode: pick('error_code'),
    errorDescription: pick('error_description'),
    hasAccessToken: Boolean(pick('access_token')),
    type: pick('type'),
  };
}

/**
 * Extracts validated cross-device email verification link params (`token_hash` + supported `type`)
 * from query string or URL fragment.
 */
export function parseEmailTokenHashParams(
  search: string,
  hash = '',
): EmailTokenHashParams | null {
  const searchParams = new URLSearchParams(search);
  const hashRaw = hash.startsWith('#') ? hash.slice(1) : hash;
  const hashParams = new URLSearchParams(hashRaw);

  const pick = (key: string): string | null => searchParams.get(key) ?? hashParams.get(key);
  const tokenHash = pick('token_hash')?.trim() ?? '';
  const rawType = pick('type')?.trim().toLowerCase() ?? '';

  if (!tokenHash) return null;
  if (!(SUPPORTED_EMAIL_TOKEN_HASH_TYPES as readonly string[]).includes(rawType)) return null;

  return {
    tokenHash,
    type: rawType as SupportedEmailTokenHashType,
  };
}

/**
 * Removes sensitive auth parameters (such as `token_hash`, `type`, `code`) from the browser URL
 * using `window.history.replaceState` without altering the pathname or unrelated parameters.
 */
export function stripAuthParamsFromUrl(keys: readonly string[]): void {
  if (typeof window === 'undefined' || typeof window.history?.replaceState !== 'function') return;
  const pathname = window.location?.pathname || '/';
  const search = window.location?.search || '';
  const hash = window.location?.hash || '';

  let changed = false;
  let nextSearch = search;
  if (search) {
    const searchParams = new URLSearchParams(search);
    for (const key of keys) {
      if (searchParams.has(key)) {
        searchParams.delete(key);
        changed = true;
      }
    }
    const serialized = searchParams.toString();
    nextSearch = serialized ? `?${serialized}` : '';
  }

  let nextHash = hash;
  if (hash && hash.includes('=')) {
    const hashParams = new URLSearchParams(hash.startsWith('#') ? hash.slice(1) : hash);
    let hashChanged = false;
    for (const key of keys) {
      if (hashParams.has(key)) {
        hashParams.delete(key);
        hashChanged = true;
        changed = true;
      }
    }
    if (hashChanged) {
      const serializedHash = hashParams.toString();
      nextHash = serializedHash ? `#${serializedHash}` : '';
    }
  }

  if (!changed) return;
  window.history.replaceState(null, '', `${pathname}${nextSearch}${nextHash}`);
}

type ReadableStorage = Pick<Storage, 'getItem'> & Partial<Pick<Storage, 'length' | 'key'>>;

function resolveDefaultProjectRef(): string {
  const raw = (import.meta.env.VITE_SUPABASE_URL || '').trim();
  if (!raw) return 'invalid-not-configured';
  try {
    return new URL(raw).hostname.split('.')[0] || 'invalid-not-configured';
  } catch {
    const host = raw.replace(/^https?:\/\//i, '').split('/')[0] ?? '';
    return host.split(':')[0]?.split('.')[0] || 'invalid-not-configured';
  }
}

/**
 * Checks whether browser storage contains a Supabase PKCE `code_verifier` for the current auth flow.
 * When a user opens a PKCE `?code=...` link on a different browser or device, no verifier exists.
 */
export function hasStoredPkceCodeVerifier(
  search: string,
  storage?: ReadableStorage | null,
  projectRef: string = resolveDefaultProjectRef(),
): boolean {
  const targetStorage = storage === undefined
    ? (typeof localStorage !== 'undefined' ? localStorage : null)
    : storage;
  if (!targetStorage) return false;

  const params = new URLSearchParams(search);
  const rawFlowId = params.get('sb_flow_id')?.trim() ?? '';
  const flowId = /^[a-z0-9_-]{1,64}$/i.test(rawFlowId) ? rawFlowId : '';
  const baseKey = `sb-${projectRef}-auth-token`;

  try {
    if (flowId) {
      if (targetStorage.getItem(`${baseKey}-flow-${flowId}-code-verifier`)) return true;
    } else if (targetStorage.getItem(`${baseKey}-code-verifier`)) {
      return true;
    }

    if (typeof targetStorage.key === 'function' && typeof targetStorage.length === 'number') {
      const flowSuffix = flowId ? `-flow-${flowId}-code-verifier` : '-code-verifier';
      for (let i = 0; i < targetStorage.length; i++) {
        const key = targetStorage.key(i);
        if (!key || !key.endsWith(flowSuffix)) continue;
        if (!flowId && key.endsWith('-flows-code-verifier')) continue;
        if (targetStorage.getItem(key)) return true;
      }
    }
  } catch {
    return false;
  }

  return false;
}

/**
 * Detects a cross-device PKCE recovery link (`/reset-password?code=...`) opened in a browser
 * that does not hold the matching PKCE `code_verifier`.
 */
export function isMissingPkceRecoveryVerifier(
  location: Pick<Location, 'search' | 'hash'>,
  storage?: ReadableStorage | null,
  projectRef: string = resolveDefaultProjectRef(),
): boolean {
  const params = new URLSearchParams(location.search);
  if (!params.get('code') || parseEmailTokenHashParams(location.search, location.hash)) {
    return false;
  }
  return !hasStoredPkceCodeVerifier(location.search, storage, projectRef);
}

export function mapOAuthErrorToMessageKey(
  error?: string | null,
  errorCode?: string | null,
  errorDescription?: string | null,
): MessageKey {
  const combined = `${error ?? ''} ${errorCode ?? ''} ${errorDescription ?? ''}`.toLowerCase();

  if (combined.includes('access_denied') || combined.includes('cancel') || combined.includes('denied')) {
    return 'errors.oauthCancelled';
  }
  if (combined.includes('redirect') || combined.includes('invalid_request') || combined.includes('uri_mismatch')) {
    return 'errors.oauthInvalidRedirect';
  }
  if (
    combined.includes('provider_disabled') ||
    combined.includes('unsupported_provider') ||
    combined.includes('provider is not enabled') ||
    combined.includes('oauth_provider_not_supported')
  ) {
    return 'errors.oauthProviderUnavailable';
  }
  return 'errors.oauthFailed';
}
