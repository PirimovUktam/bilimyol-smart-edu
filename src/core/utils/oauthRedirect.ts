import type { MessageKey } from '@/core/locales/messages';

export const OAUTH_CALLBACK_PATH = '/auth/callback';

export interface OAuthCallbackParams {
  code: string | null;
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
    error: pick('error'),
    errorCode: pick('error_code'),
    errorDescription: pick('error_description'),
    hasAccessToken: Boolean(pick('access_token')),
    type: pick('type'),
  };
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
