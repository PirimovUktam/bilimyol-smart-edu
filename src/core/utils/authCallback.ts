import { sha256Hex } from './sha256';

export interface ParsedAuthCallbackParams {
  code: string | null;
  tokenHash: string | null;
  type: string | null;
  accessToken: string | null;
  refreshToken: string | null;
  error: string | null;
  errorCode: string | null;
  errorDescription: string | null;
  signature: string;
  kind: 'pkce_code' | 'otp_hash' | 'implicit_tokens' | 'error' | 'malformed' | 'empty';
}

const ALLOWED_EMAIL_OTP_TYPES = new Set(['signup', 'recovery', 'magiclink', 'email_change', 'invite']);

export function parseAuthCallbackLocation(
  location: Pick<Location, 'search' | 'hash'>,
): ParsedAuthCallbackParams {
  const searchParams = new URLSearchParams(location.search);
  const rawHash = location.hash.startsWith('#') ? location.hash.slice(1) : location.hash;
  const hashParams = new URLSearchParams(rawHash);
  const read = (key: string): string | null => {
    const val = searchParams.get(key) ?? hashParams.get(key);
    return val !== null ? val.trim() : null;
  };
  const has = (key: string): boolean => searchParams.has(key) || hashParams.has(key);

  const code = read('code');
  const tokenHash = read('token_hash');
  const type = read('type')?.toLowerCase() ?? null;
  const accessToken = read('access_token');
  const refreshToken = read('refresh_token');
  const error = read('error');
  const errorCode = read('error_code');
  const errorDescription = read('error_description');

  // Non-reversible cryptographic digest prevents persisting raw Bearer JWTs,
  // refresh tokens, OTP hashes, or PKCE codes in sessionStorage or memory sets.
  const signature = `sha256:${sha256Hex(`bilimyol-auth-callback:${location.search}|${location.hash}`)}`;

  if (error || errorCode || errorDescription) {
    return {
      code,
      tokenHash,
      type,
      accessToken,
      refreshToken,
      error,
      errorCode,
      errorDescription,
      signature,
      kind: 'error',
    };
  }

  if (has('code')) {
    return {
      code,
      tokenHash,
      type,
      accessToken,
      refreshToken,
      error,
      errorCode,
      errorDescription,
      signature,
      kind: code ? 'pkce_code' : 'malformed',
    };
  }

  if (has('token_hash') || (type && ALLOWED_EMAIL_OTP_TYPES.has(type) && !has('access_token'))) {
    const validOtp = Boolean(tokenHash && type && ALLOWED_EMAIL_OTP_TYPES.has(type));
    return {
      code,
      tokenHash,
      type,
      accessToken,
      refreshToken,
      error,
      errorCode,
      errorDescription,
      signature,
      kind: validOtp ? 'otp_hash' : 'malformed',
    };
  }

  if (has('access_token') || has('refresh_token')) {
    const validTokens = Boolean(accessToken && refreshToken);
    return {
      code,
      tokenHash,
      type,
      accessToken,
      refreshToken,
      error,
      errorCode,
      errorDescription,
      signature,
      kind: validTokens ? 'implicit_tokens' : 'malformed',
    };
  }

  return {
    code,
    tokenHash,
    type,
    accessToken,
    refreshToken,
    error,
    errorCode,
    errorDescription,
    signature,
    kind: 'empty',
  };
}
