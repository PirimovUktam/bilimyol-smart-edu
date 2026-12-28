import { describe, expect, it, vi } from 'vitest';
import { loadEnglish, loadRussian, message, type MessageKey } from '@/core/locales/messages';
import { hasAuthCallbackParams } from '@/core/preferences/productTour';
import { extractSafeProfileMetadata, getConnectedAuthProviders } from '@/core/utils/accountLinking';
import { authError, extractRetryAfterSeconds } from '@/core/utils/authErrors';
import {
  getSafeOAuthCallbackUrl,
  hasStoredPkceCodeVerifier,
  isMissingPkceRecoveryVerifier,
  isSafeProviderRedirectUrl,
  mapOAuthErrorToMessageKey,
  parseEmailTokenHashParams,
  parseOAuthCallbackParams,
  stripAuthParamsFromUrl,
  SUPPORTED_EMAIL_TOKEN_HASH_TYPES,
} from '@/core/utils/oauthRedirect';
import {
  applyOtpSlotChange,
  canonicalizeAuthPhone,
  extractUzLocalDigits,
  formatUzLocalDigits,
  formatUzPhoneDisplay,
  isValidUzPhone,
  maskUzPhone,
  normalizeOtpCode,
  normalizeUzPhoneToE164,
} from '@/core/utils/uzPhone';

describe('Uzbekistan +998 phone validation, formatting, masking and paste handling', () => {
  it('accepts valid 9-digit local numbers without guessing mobile operators', () => {
    expect(normalizeUzPhoneToE164('901234567')).toBe('+998901234567');
    expect(normalizeUzPhoneToE164('90 123 45 67')).toBe('+998901234567');
    expect(normalizeUzPhoneToE164('998123456')).toBe('+998998123456'); // Uzmobile 99 8xx xx xx
    expect(normalizeUzPhoneToE164('001234567')).toBe('+998001234567'); // no operator prefix allowlist
    expect(normalizeUzPhoneToE164('201234567')).toBe('+998201234567');
    expect(isValidUzPhone('901234567')).toBe(true);
  });

  it('rejects 8 digits, 10 digits, empty input, non-Uzbekistan codes and invalid characters', () => {
    expect(normalizeUzPhoneToE164('')).toBeNull();
    expect(normalizeUzPhoneToE164('   ')).toBeNull();
    expect(normalizeUzPhoneToE164('90123456')).toBeNull(); // 8 digits
    expect(normalizeUzPhoneToE164('9012345678')).toBeNull(); // 10 digits
    expect(normalizeUzPhoneToE164('+99890123456')).toBeNull(); // +998 + 8 digits
    expect(normalizeUzPhoneToE164('+9989012345678')).toBeNull(); // +998 + 10 digits
    expect(normalizeUzPhoneToE164('+14155552671')).toBeNull(); // US
    expect(normalizeUzPhoneToE164('+79001234567')).toBeNull(); // RU
    expect(normalizeUzPhoneToE164('90abc4567')).toBeNull();
    expect(normalizeUzPhoneToE164('++998901234567')).toBeNull();
    expect(normalizeUzPhoneToE164('998+901234567')).toBeNull();
    expect(isValidUzPhone('90123456')).toBe(false);
    expect(isValidUzPhone('9012345678')).toBe(false);
  });

  it('handles +998, 998, 00998 and duplicated country code paste without corrupting Uzmobile 998 numbers', () => {
    expect(extractUzLocalDigits('+998901234567')).toBe('901234567');
    expect(extractUzLocalDigits('+998 90 123 45 67')).toBe('901234567');
    expect(extractUzLocalDigits('+998 (90) 123-45-67')).toBe('901234567');
    expect(extractUzLocalDigits('998901234567')).toBe('901234567');
    expect(extractUzLocalDigits('00998901234567')).toBe('901234567');
    expect(extractUzLocalDigits('+998+998901234567')).toBe('901234567');
    // Clamping > 9 digits on typing
    expect(extractUzLocalDigits('90123456789')).toBe('901234567');
    // Typing a 10th digit onto an already-complete Uzmobile local number starting with 998 must NOT strip 998
    expect(extractUzLocalDigits('99 812 34 567')).toBe('998123456');
    // Pasting full 12-digit Uzmobile number with country code strips exactly ONE 998
    expect(extractUzLocalDigits('998998123456')).toBe('998123456');
  });

  it('formats display, masks middle digits for privacy, and normalizes OTP digits', () => {
    expect(formatUzLocalDigits('901234567')).toBe('90 123 45 67');
    expect(formatUzLocalDigits('90123')).toBe('90 123');
    expect(formatUzPhoneDisplay('901234567')).toBe('+998 90 123 45 67');
    expect(formatUzPhoneDisplay('+998901234567')).toBe('+998 90 123 45 67');
    expect(maskUzPhone('+998901234567')).toBe('+998 90 *** ** 67');
    expect(maskUzPhone('bad')).toBe('+998 ** *** ** **');
    expect(canonicalizeAuthPhone('998901234567')).toBe('+998901234567');
    expect(canonicalizeAuthPhone('+998901234567')).toBe('+998901234567');
    expect(normalizeOtpCode(' 12-34 56 78 ')).toBe('123456');
  });

  it('handles OTP single-digit overwrites, cursor alignment, and OS autofill without wiping the code', () => {
    // Overwriting a filled middle slot without full selection yields 2 digits (old+new)
    expect(applyOtpSlotChange('123456', 1, '29')).toEqual({ code: '193456', nextFocusIndex: 2 });
    expect(applyOtpSlotChange('123456', 1, '92')).toEqual({ code: '193456', nextFocusIndex: 2 });
    // Typing into a later empty slot aligns digit and focus with the first empty slot
    expect(applyOtpSlotChange('1', 4, '2')).toEqual({ code: '12', nextFocusIndex: 2 });
    // Full 6-digit OS SMS autofill distributes across all slots
    expect(applyOtpSlotChange('', 0, '482910')).toEqual({ code: '482910', nextFocusIndex: 5 });
    // Clearing a single slot removes only that digit
    expect(applyOtpSlotChange('123456', 5, '')).toEqual({ code: '12345', nextFocusIndex: 5 });
  });
});

describe('OAuth redirect validation, callback parsing, and error mapping', () => {
  it('allows only https or loopback dev origins for OAuth callbacks', () => {
    expect(getSafeOAuthCallbackUrl('https://bilimyol.uz')).toBe('https://bilimyol.uz/auth/callback');
    expect(getSafeOAuthCallbackUrl('http://127.0.0.1:3000')).toBe('http://127.0.0.1:3000/auth/callback');
    expect(getSafeOAuthCallbackUrl('http://localhost:5173')).toBe('http://localhost:5173/auth/callback');
    expect(getSafeOAuthCallbackUrl('http://evil.example.com')).toBeNull();
    expect(getSafeOAuthCallbackUrl('javascript:alert(1)')).toBeNull();
    expect(getSafeOAuthCallbackUrl('https://user:pass@bilimyol.uz')).toBeNull();
    expect(isSafeProviderRedirectUrl('https://accounts.google.com/o/oauth2/v2/auth')).toBe(true);
    expect(isSafeProviderRedirectUrl('javascript:alert(1)')).toBe(false);
  });

  it('parses PKCE query and hash callback params and maps provider errors safely', () => {
    expect(parseOAuthCallbackParams('?code=pkce_123', '')).toMatchObject({
      code: 'pkce_123',
      error: null,
      hasAccessToken: false,
    });
    expect(parseOAuthCallbackParams('', '#error=access_denied&error_description=User+cancelled')).toMatchObject({
      error: 'access_denied',
      errorDescription: 'User cancelled',
    });
    expect(mapOAuthErrorToMessageKey('access_denied', null, null)).toBe('errors.oauthCancelled');
    expect(mapOAuthErrorToMessageKey('invalid_request', null, 'redirect_uri_mismatch')).toBe('errors.oauthInvalidRedirect');
    expect(mapOAuthErrorToMessageKey(null, 'provider_disabled', null)).toBe('errors.oauthProviderUnavailable');
    expect(mapOAuthErrorToMessageKey('server_error', null, null)).toBe('errors.oauthFailed');
  });

  it('maps auth error codes and extracts bounded server cooldown seconds', () => {
    expect(authError({ code: 'otp_expired' }).messageKey).toBe('errors.otpExpired');
    expect(authError({ code: 'phone_provider_disabled' }).messageKey).toBe('errors.smsProviderUnavailable');
    expect(authError({ code: 'over_sms_send_rate_limit' }).messageKey).toBe('errors.smsRateLimit');
    expect(authError({ name: 'AuthRetryableFetchError', message: 'Failed to fetch' }).messageKey).toBe('errors.networkOffline');
    // Non-OTP flows must NOT map generic "expired" messages to SMS OTP expired
    expect(authError({ message: 'Email link is invalid or has expired' }, 'errors.recoveryRequest').messageKey).toBe('errors.recoveryRequest');
    expect(authError({ message: 'Token has expired or is invalid' }, 'errors.otpInvalid').messageKey).toBe('errors.otpInvalid');
    expect(authError({ message: 'Token has expired' }, 'errors.otpInvalid').messageKey).toBe('errors.otpExpired');
    // Email token_hash link failures must NEVER tell users to request a new SMS code
    expect(authError({ code: 'otp_expired', message: 'Email link has expired' }, 'errors.emailLinkInvalid').messageKey).toBe('errors.emailLinkInvalid');
    expect(authError({ name: 'AuthRetryableFetchError', message: 'Failed to fetch' }, 'errors.emailLinkInvalid').messageKey).toBe('errors.networkOffline');
    expect(authError({ status: 429, message: 'Rate limit exceeded' }, 'errors.emailLinkInvalid').messageKey).toBe('errors.rateLimit');
    expect(extractRetryAfterSeconds({ message: 'For security purposes, you can only request this after 45 seconds.' })).toBe(45);
    expect(extractRetryAfterSeconds({ message: 'after 999999 seconds' })).toBe(3600);
  });

  it('parses cross-device email token_hash params, detects missing PKCE verifier, and strips URL params', () => {
    for (const type of SUPPORTED_EMAIL_TOKEN_HASH_TYPES) {
      expect(parseEmailTokenHashParams(`?token_hash=hash_${type}&type=${type}`)).toEqual({
        tokenHash: `hash_${type}`,
        type,
      });
    }
    expect(parseEmailTokenHashParams('', '#token_hash=from_hash&type=RECOVERY')).toEqual({
      tokenHash: 'from_hash',
      type: 'recovery',
    });
    expect(parseEmailTokenHashParams('?token_hash=abc&type=sms')).toBeNull();
    expect(parseEmailTokenHashParams('?token_hash=&type=recovery')).toBeNull();
    expect(parseEmailTokenHashParams('?code=pkce_123')).toBeNull();

    const makeStorage = (entries: Record<string, string>) => {
      const keys = Object.keys(entries);
      return {
        getItem: (k: string) => entries[k] ?? null,
        get length() { return keys.length; },
        key: (i: number) => keys[i] ?? null,
      };
    };

    const emptyStorage = makeStorage({});
    const indexOnlyStorage = makeStorage({ 'sb-demo-auth-token-flows-code-verifier': '["flow1"]' });
    const legacyVerifierStorage = makeStorage({ 'sb-demo-auth-token-code-verifier': 'verifier-secret' });
    const flowVerifierStorage = makeStorage({ 'sb-demo-auth-token-flow-abc123-code-verifier': 'verifier-flow' });

    expect(hasStoredPkceCodeVerifier('?code=123', emptyStorage, 'demo')).toBe(false);
    expect(hasStoredPkceCodeVerifier('?code=123', indexOnlyStorage, 'demo')).toBe(false);
    expect(hasStoredPkceCodeVerifier('?code=123', legacyVerifierStorage, 'demo')).toBe(true);
    expect(hasStoredPkceCodeVerifier('?code=123&sb_flow_id=abc123', flowVerifierStorage, 'demo')).toBe(true);
    expect(hasStoredPkceCodeVerifier('?code=123&sb_flow_id=other', flowVerifierStorage, 'demo')).toBe(false);

    // Localhost URL with port must strip :54321 when resolving default project ref
    vi.stubEnv('VITE_SUPABASE_URL', 'http://localhost:54321');
    try {
      const localhostFlowStorage = {
        getItem: (k: string) => (k === 'sb-localhost-auth-token-flow-localflow1-code-verifier' ? 'v' : null),
      };
      expect(hasStoredPkceCodeVerifier('?code=123&sb_flow_id=localflow1', localhostFlowStorage)).toBe(true);
    } finally {
      vi.unstubAllEnvs();
    }

    expect(hasAuthCallbackParams({ search: '?type=email', hash: '' })).toBe(true);

    expect(isMissingPkceRecoveryVerifier({ search: '?code=pkce_123', hash: '' }, emptyStorage, 'demo')).toBe(true);
    expect(isMissingPkceRecoveryVerifier({ search: '?code=pkce_123', hash: '' }, legacyVerifierStorage, 'demo')).toBe(false);
    expect(isMissingPkceRecoveryVerifier({ search: '?token_hash=th&type=recovery', hash: '' }, emptyStorage, 'demo')).toBe(false);
    expect(isMissingPkceRecoveryVerifier({ search: '', hash: '' }, emptyStorage, 'demo')).toBe(false);

    let replacedUrl: string | null = null;
    const prevWindow = globalThis.window;
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        location: { pathname: '/reset-password', search: '?token_hash=secret&type=recovery&keep=1', hash: '' },
        history: { replaceState: (_s: unknown, _t: string, url: string) => { replacedUrl = url; } },
      },
    });
    try {
      stripAuthParamsFromUrl(['token_hash', 'type']);
      expect(replacedUrl).toBe('/reset-password?keep=1');
    } finally {
      Object.defineProperty(globalThis, 'window', { configurable: true, value: prevWindow });
    }
  });
});

describe('Account linking inspection and safe OAuth metadata extraction', () => {
  it('lists verified providers in stable order without trusting metadata claims', () => {
    expect(
      getConnectedAuthProviders({
        id: 'u1',
        identities: [
          { provider: 'google' },
          { provider: 'email' },
        ],
      } as never),
    ).toEqual(['google', 'email']);

    expect(
      getConnectedAuthProviders({
        id: 'u2',
        phone: '998901234567',
        identities: [{ provider: 'phone' }],
      } as never),
    ).toEqual(['phone']);
  });

  it('extracts safe display fields and strips unsafe avatar schemes and forged roles', () => {
    const safe = extractSafeProfileMetadata({
      user_metadata: {
        full_name: 'Aziza Karimova',
        picture: 'https://lh3.googleusercontent.com/a/photo',
        role: 'super_admin',
      },
    });
    expect(safe).toEqual({
      firstName: 'Aziza',
      lastName: 'Karimova',
      avatarUrl: 'https://lh3.googleusercontent.com/a/photo',
    });
    expect(safe).not.toHaveProperty('role');

    const unsafeAvatar = extractSafeProfileMetadata({
      user_metadata: {
        given_name: 'Bekzod',
        avatar_url: 'javascript:alert(1)',
      },
    });
    expect(unsafeAvatar.avatarUrl).toBe('');
  });
});

describe('Multilanguage auth copy (uz, ru, en)', () => {
  it('provides nonempty localized strings for all new auth & error keys in uz, ru and en', async () => {
    await Promise.all([loadRussian(), loadEnglish()]);
    const keys: MessageKey[] = [
      'auth.startLearning',
      'auth.signInOrCreate',
      'auth.phoneLabel',
      'auth.sendSmsCode',
      'auth.verifyPhoneTitle',
      'auth.continueWithGoogle',
      'auth.useEmailLogin',
      'auth.termsOfService',
      'auth.privacyPolicy',
      'errors.invalidPhone',
      'errors.otpInvalid',
      'errors.otpExpired',
      'errors.networkOffline',
      'errors.oauthCancelled',
      'errors.accountSuspended',
      'errors.phoneAuthUnavailable',
      'errors.emailLinkInvalid',
      'auth.recoveryCrossDeviceTitle',
      'auth.recoveryCrossDeviceDescription',
      'auth.requestNewRecoveryLink',
      'auth.emailLinkVerified',
      'legal.privacyTitle',
      'legal.privacyCollectBody',
      'legal.privacyUseBody',
      'legal.privacyStorageBody',
      'legal.privacyMinorsBody',
      'legal.privacyContactBody',
      'legal.termsTitle',
      'legal.termsUseBody',
      'creator.role',
      'help.title',
      'courses.close',
    ];
    for (const key of keys) {
      const uzVal = message('uz', key);
      const ruVal = message('ru', key);
      const enVal = message('en', key);
      expect(uzVal.trim().length).toBeGreaterThan(0);
      expect(ruVal.trim().length).toBeGreaterThan(0);
      expect(enVal.trim().length).toBeGreaterThan(0);
      expect(uzVal).not.toBe(ruVal);
      expect(uzVal).not.toBe(enVal);
    }
  });
});
