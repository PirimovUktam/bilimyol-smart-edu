export interface SmsSendResult {
  ok: boolean;
  provider: 'eskiz' | 'telegram';
  providerRef?: string;
  errorCode?: string;
}

export interface TokenCache {
  get(provider: string): Promise<string | null>;
  set(provider: string, token: string, ttlSeconds: number): Promise<void>;
}

export interface SmsProvider {
  readonly name: 'eskiz' | 'telegram';
  sendOtp(phoneE164: string, otp: string): Promise<SmsSendResult>;
}

const REQUEST_TIMEOUT_MS = 8000;
const ESKIZ_TOKEN_TTL_SECONDS = 29 * 24 * 60 * 60;

export function renderOtpMessage(template: string, otp: string): string {
  return template.includes('{{code}}') ? template.replaceAll('{{code}}', otp) : `${template} ${otp}`;
}

export class EskizProvider implements SmsProvider {
  readonly name = 'eskiz' as const;
  private readonly email: string;
  private readonly password: string;
  private readonly from: string;
  private readonly template: string;
  private readonly baseUrl: string;
  private readonly cache?: TokenCache;
  private readonly fetcher: typeof fetch;
  private readonly nowMs: () => number;
  private memoryToken: string | null = null;
  private memoryTokenExpiresAtMs = 0;

  constructor(options: {
    email: string;
    password: string;
    from?: string;
    template?: string;
    baseUrl?: string;
    cache?: TokenCache;
    fetcher?: typeof fetch;
    nowMs?: () => number;
  }) {
    this.email = options.email;
    this.password = options.password;
    this.from = options.from?.trim() || '4546';
    this.template = options.template?.trim() || 'bilimyol.uz tasdiqlash kodi: {{code}}';
    this.baseUrl = (options.baseUrl ?? 'https://notify.eskiz.uz').replace(/\/+$/, '');
    this.cache = options.cache;
    this.fetcher = options.fetcher ?? fetch;
    this.nowMs = options.nowMs ?? (() => Date.now());
  }

  private async login(): Promise<string | null> {
    const form = new FormData();
    form.set('email', this.email);
    form.set('password', this.password);

    const response = await this.fetcher(`${this.baseUrl}/api/auth/login`, {
      method: 'POST',
      body: form,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) return null;

    const json = (await response.json().catch(() => null)) as { data?: { token?: string } } | null;
    const token = json?.data?.token;
    if (!token) return null;

    this.memoryToken = token;
    this.memoryTokenExpiresAtMs = this.nowMs() + ESKIZ_TOKEN_TTL_SECONDS * 1000;
    await this.cache?.set('eskiz', token, ESKIZ_TOKEN_TTL_SECONDS).catch(() => {});
    return token;
  }

  private async getToken(forceRefresh = false): Promise<string | null> {
    if (!forceRefresh) {
      if (this.cache) {
        let cacheReadFailed = false;
        const cached = await this.cache.get('eskiz').catch(() => {
          cacheReadFailed = true;
          return null;
        });
        if (cached) {
          return cached;
        }
        if (!cacheReadFailed) {
          this.memoryToken = null;
          this.memoryTokenExpiresAtMs = 0;
          return await this.login();
        }
      }
      if (this.memoryToken && this.nowMs() < this.memoryTokenExpiresAtMs) {
        return this.memoryToken;
      }
      this.memoryToken = null;
      this.memoryTokenExpiresAtMs = 0;
    }
    return await this.login();
  }

  private async dispatchWithToken(token: string, phoneE164: string, otp: string): Promise<Response> {
    const form = new FormData();
    form.set('mobile_phone', phoneE164.replace(/^\+/, ''));
    form.set('message', renderOtpMessage(this.template, otp));
    form.set('from', this.from);

    return await this.fetcher(`${this.baseUrl}/api/message/sms/send`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: form,
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
  }

  async sendOtp(phoneE164: string, otp: string): Promise<SmsSendResult> {
    if (!this.email || !this.password) {
      return { ok: false, provider: 'eskiz', errorCode: 'eskiz_not_configured' };
    }

    let token = await this.getToken(false);
    if (!token) {
      return { ok: false, provider: 'eskiz', errorCode: 'eskiz_auth_failed' };
    }

    let response = await this.dispatchWithToken(token, phoneE164, otp);
    if (response.status === 401) {
      this.memoryToken = null;
      this.memoryTokenExpiresAtMs = 0;
      token = await this.getToken(true);
      if (!token) {
        return { ok: false, provider: 'eskiz', errorCode: 'eskiz_reauth_failed' };
      }
      response = await this.dispatchWithToken(token, phoneE164, otp);
    }

    if (!response.ok) {
      return { ok: false, provider: 'eskiz', errorCode: `eskiz_http_${response.status}` };
    }

    const body = (await response.json().catch(() => null)) as {
      id?: string | number;
      status?: string;
    } | null;
    if (typeof body?.status === 'string' && body.status.toLowerCase() === 'error') {
      return { ok: false, provider: 'eskiz', errorCode: 'eskiz_rejected' };
    }
    return {
      ok: true,
      provider: 'eskiz',
      ...(body?.id != null ? { providerRef: String(body.id) } : {}),
    };
  }
}

export class TelegramGatewayProvider implements SmsProvider {
  readonly name = 'telegram' as const;
  private readonly token: string;
  private readonly senderUsername?: string;
  private readonly baseUrl: string;
  private readonly fetcher: typeof fetch;

  constructor(options: {
    token: string;
    senderUsername?: string;
    baseUrl?: string;
    fetcher?: typeof fetch;
  }) {
    this.token = options.token;
    this.senderUsername = options.senderUsername?.trim() || undefined;
    this.baseUrl = (options.baseUrl ?? 'https://gatewayapi.telegram.org').replace(/\/+$/, '');
    this.fetcher = options.fetcher ?? fetch;
  }

  async sendOtp(phoneE164: string, otp: string): Promise<SmsSendResult> {
    if (!this.token) {
      return { ok: false, provider: 'telegram', errorCode: 'telegram_not_configured' };
    }

    const payload: Record<string, unknown> = {
      phone_number: phoneE164,
      code: otp,
      ttl: 300,
    };
    if (this.senderUsername) {
      payload.sender_username = this.senderUsername;
    }

    const response = await this.fetcher(`${this.baseUrl}/sendVerificationMessage`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    if (!response.ok) {
      return { ok: false, provider: 'telegram', errorCode: `telegram_http_${response.status}` };
    }

    const body = (await response.json().catch(() => null)) as {
      ok?: boolean;
      error?: string;
      result?: { request_id?: string };
    } | null;

    if (!body?.ok) {
      return {
        ok: false,
        provider: 'telegram',
        errorCode: body?.error || 'telegram_send_rejected',
      };
    }

    return {
      ok: true,
      provider: 'telegram',
      ...(body.result?.request_id ? { providerRef: body.result.request_id } : {}),
    };
  }
}

export class FallbackSmsProvider implements SmsProvider {
  readonly name: 'eskiz' | 'telegram';
  private readonly primary: SmsProvider;
  private readonly fallback: SmsProvider;

  constructor(primary: SmsProvider, fallback: SmsProvider) {
    this.primary = primary;
    this.fallback = fallback;
    this.name = primary.name;
  }

  async sendOtp(phoneE164: string, otp: string): Promise<SmsSendResult> {
    let primaryErrorCode: string | undefined;
    try {
      const primaryResult = await this.primary.sendOtp(phoneE164, otp);
      if (primaryResult.ok) return primaryResult;
      primaryErrorCode = primaryResult.errorCode ?? `${this.primary.name}_failed`;
    } catch {
      // Fall through to secondary provider when primary transport fails.
      primaryErrorCode = `${this.primary.name}_exception`;
    }
    const fallbackResult = await this.fallback.sendOtp(phoneE164, otp);
    if (fallbackResult.ok) return fallbackResult;
    const fallbackErrorCode = fallbackResult.errorCode ?? `${this.fallback.name}_failed`;
    return {
      ...fallbackResult,
      errorCode: primaryErrorCode
        ? `${primaryErrorCode}|${fallbackErrorCode}`
        : fallbackErrorCode,
    };
  }
}

export function decodeWebhookSecret(secret: string): Uint8Array {
  const cleaned = secret.trim().replace(/^v1,/, '').replace(/^whsec_/, '');
  const binary = atob(cleaned);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function timingSafeEqualBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

/**
 * Verifies a Standard Webhooks HMAC-SHA256 signature sent by Supabase Auth Send SMS Hook.
 */
export async function verifyStandardWebhookSignature(options: {
  secret: string;
  rawBody: string;
  webhookId: string | null;
  webhookTimestamp: string | null;
  webhookSignature: string | null;
  nowSeconds?: number;
  toleranceSeconds?: number;
}): Promise<boolean> {
  const {
    secret,
    rawBody,
    webhookId,
    webhookTimestamp,
    webhookSignature,
    nowSeconds = Math.floor(Date.now() / 1000),
    toleranceSeconds = 300,
  } = options;

  if (!secret || !webhookId || !webhookTimestamp || !webhookSignature) return false;

  const trimmedTimestamp = webhookTimestamp.trim();
  if (!/^\d+$/.test(trimmedTimestamp)) return false;
  const ts = Number(trimmedTimestamp);
  if (!Number.isSafeInteger(ts) || Math.abs(nowSeconds - ts) > toleranceSeconds) return false;

  let secretBytes: Uint8Array;
  try {
    secretBytes = decodeWebhookSecret(secret);
  } catch {
    return false;
  }
  if (secretBytes.length === 0) return false;

  const key = await crypto.subtle.importKey(
    'raw',
    secretBytes as unknown as BufferSource,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signedPayload = `${webhookId}.${trimmedTimestamp}.${rawBody}`;
  const expectedMac = new Uint8Array(
    await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(signedPayload)),
  );

  const candidates = webhookSignature.trim().split(/\s+/);
  for (const candidate of candidates) {
    const [version, sigB64] = candidate.split(',', 2);
    if (version !== 'v1' || !sigB64) continue;
    try {
      const rawSig = atob(sigB64);
      const actualMac = new Uint8Array(rawSig.length);
      for (let i = 0; i < rawSig.length; i++) {
        actualMac[i] = rawSig.charCodeAt(i);
      }
      if (timingSafeEqualBytes(actualMac, expectedMac)) return true;
    } catch {
      continue;
    }
  }
  return false;
}
