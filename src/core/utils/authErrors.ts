import { LocalizedError } from '@/core/locales/LocalizedError';
import type { MessageKey } from '@/core/locales/messages';

const providerErrors: Readonly<Partial<Record<string, MessageKey>>> = {
  invalid_credentials: 'errors.invalidCredentials',
  email_not_confirmed: 'errors.unconfirmed',
  over_email_send_rate_limit: 'errors.emailLimit',
  over_sms_send_rate_limit: 'errors.smsRateLimit',
  over_request_rate_limit: 'errors.rateLimit',
  email_address_not_authorized: 'errors.mailDenied',
  email_address_invalid: 'errors.invalidEmail',
  user_already_exists: 'errors.exists',
  weak_password: 'errors.weakPassword',
  signup_disabled: 'errors.signupDisabled',
  otp_expired: 'errors.otpExpired',
  otp_disabled: 'errors.smsProviderUnavailable',
  phone_provider_disabled: 'errors.smsProviderUnavailable',
  sms_send_failed: 'errors.smsSendFailed',
  phone_not_confirmed: 'errors.phoneNotConfirmed',
  phone_exists: 'errors.phoneExists',
  invalid_phone: 'errors.invalidPhone',
  provider_disabled: 'errors.oauthProviderUnavailable',
  oauth_provider_not_supported: 'errors.oauthProviderUnavailable',
  captcha_failed: 'errors.captchaFailed',
};

function readStringField(error: unknown, field: 'code' | 'message' | 'name'): string | undefined {
  if (typeof error !== 'object' || error === null || !(field in error)) return undefined;
  const value = (error as Record<string, unknown>)[field];
  return typeof value === 'string' ? value : undefined;
}

function readStatus(error: unknown): number | undefined {
  if (typeof error !== 'object' || error === null || !('status' in error)) return undefined;
  const value = (error as Record<string, unknown>).status;
  return typeof value === 'number' ? value : undefined;
}

/**
 * Extracts a bounded server cooldown (in seconds) when Supabase returns a rate-limit duration.
 */
export function extractRetryAfterSeconds(error: unknown): number | undefined {
  const message = readStringField(error, 'message');
  if (!message) return undefined;
  const match = message.match(/after\s+(\d+)\s+seconds?/i);
  if (!match) return undefined;
  const parsed = Number(match[1]);
  return Number.isFinite(parsed) && parsed > 0 ? Math.min(parsed, 3600) : undefined;
}

export function isNetworkAuthError(error: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return true;
  const name = (readStringField(error, 'name') ?? '').toLowerCase();
  const message = (readStringField(error, 'message') ?? '').toLowerCase();
  return (
    name === 'authretryablefetcherror' ||
    message.includes('failed to fetch') ||
    message.includes('networkerror') ||
    message.includes('network request failed') ||
    message.includes('load failed') ||
    message.includes('offline')
  );
}

/** Map provider codes to safe messages without rendering raw provider errors. */
export function authError(error: unknown, fallback: MessageKey = 'errors.auth'): LocalizedError {
  if (error instanceof LocalizedError) return error;

  const code = readStringField(error, 'code');
  const message = (readStringField(error, 'message') ?? '').toLowerCase();
  const status = readStatus(error);

  if (fallback === 'errors.emailLinkInvalid') {
    if (isNetworkAuthError(error)) {
      return new LocalizedError('errors.networkOffline', code ?? 'network_offline');
    }
    if (status === 429 || code === 'over_request_rate_limit' || message.includes('rate limit')) {
      return new LocalizedError('errors.rateLimit', code ?? 'over_request_rate_limit');
    }
    return new LocalizedError('errors.emailLinkInvalid', code ?? 'email_link_invalid');
  }

  if (code && Object.hasOwn(providerErrors, code)) {
    return new LocalizedError(providerErrors[code]!, code);
  }

  if (isNetworkAuthError(error)) {
    return new LocalizedError('errors.networkOffline', code ?? 'network_offline');
  }

  if (status === 429 || message.includes('rate limit') || message.includes('only request this after')) {
    return new LocalizedError(
      fallback === 'errors.smsSendFailed' ? 'errors.smsRateLimit' : 'errors.rateLimit',
      code ?? 'over_request_rate_limit',
    );
  }

  const isOtpFlow = fallback === 'errors.otpInvalid' || fallback === 'errors.smsSendFailed';

  if (
    message.includes('unsupported phone provider') ||
    message.includes('phone logins are disabled') ||
    message.includes('sms provider')
  ) {
    return new LocalizedError('errors.smsProviderUnavailable', code ?? 'phone_provider_disabled');
  }

  if (message.includes('provider is not enabled') || message.includes('unsupported provider')) {
    return new LocalizedError('errors.oauthProviderUnavailable', code ?? 'provider_disabled');
  }

  if (message.includes('invalid redirect') || message.includes('redirect_uri')) {
    return new LocalizedError('errors.oauthInvalidRedirect', code ?? 'invalid_redirect');
  }

  if (isOtpFlow || message.includes('otp') || message.includes('sms')) {
    if (message.includes('token has expired or is invalid') || message.includes('invalid token')) {
      return new LocalizedError('errors.otpInvalid', code ?? 'otp_invalid');
    }
    if (message.includes('expired')) {
      return new LocalizedError('errors.otpExpired', code ?? 'otp_expired');
    }
  }

  return new LocalizedError(fallback, code);
}
