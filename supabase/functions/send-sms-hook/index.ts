import { maskPhoneForLog, normalizeUzE164, sha256Hex } from './phone.ts';
import {
  EskizProvider,
  FallbackSmsProvider,
  TelegramGatewayProvider,
  verifyStandardWebhookSignature,
  type SmsProvider,
  type TokenCache,
} from './providers.ts';

export class InMemoryTokenCache implements TokenCache {
  private readonly entries = new Map<string, { token: string; expiresAt: number }>();
  private readonly nowMs: () => number;

  constructor(nowMs: () => number = () => Date.now()) {
    this.nowMs = nowMs;
  }

  get(provider: string): Promise<string | null> {
    const entry = this.entries.get(provider);
    if (!entry) return Promise.resolve(null);
    if (entry.expiresAt <= this.nowMs()) {
      this.entries.delete(provider);
      return Promise.resolve(null);
    }
    return Promise.resolve(entry.token);
  }

  set(provider: string, token: string, ttlSeconds: number): Promise<void> {
    const ttlMs = Math.max(0, ttlSeconds) * 1000;
    this.entries.set(provider, { token, expiresAt: this.nowMs() + ttlMs });
    return Promise.resolve();
  }
}

const moduleTokenCache = new InMemoryTokenCache();
const MAX_WEBHOOK_BODY_BYTES = 16 * 1024;

async function readBoundedText(
  req: Request,
  maxBytes: number,
): Promise<{ text: string } | { tooLarge: true }> {
  const declaredLength = Number(req.headers.get('content-length'));
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
    return { tooLarge: true };
  }
  const reader = req.body?.getReader();
  if (!reader) {
    return { text: '' };
  }
  const decoder = new TextDecoder();
  let text = '';
  let totalBytes = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > maxBytes) {
        await reader.cancel();
        return { tooLarge: true };
      }
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
    return { text };
  } finally {
    reader.releaseLock();
  }
}

interface SendSmsHookPayload {
  user?: { phone?: string };
  sms?: { otp?: string };
}

function jsonResponse(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

function errorResponse(httpCode: number, message: string): Response {
  return jsonResponse(httpCode, {
    error: {
      http_code: httpCode,
      message,
    },
  });
}

export function buildProviderFromEnv(
  getEnv: (key: string) => string | undefined = Deno.env.get,
  options?: { cache?: TokenCache; fetcher?: typeof fetch },
): SmsProvider {
  const mode = (getEnv('SMS_PROVIDER') ?? 'eskiz').trim().toLowerCase();
  const fallbackMode = (getEnv('SMS_FALLBACK_PROVIDER') ?? '').trim().toLowerCase();
  const tokenCache = options?.cache ?? moduleTokenCache;
  const fetcher = options?.fetcher;

  const makeTelegram = () =>
    new TelegramGatewayProvider({
      token: getEnv('TELEGRAM_GATEWAY_TOKEN') ?? '',
      senderUsername: getEnv('TELEGRAM_GATEWAY_SENDER_USERNAME') ?? undefined,
      ...(fetcher ? { fetcher } : {}),
    });

  const makeEskiz = () =>
    new EskizProvider({
      email: getEnv('ESKIZ_EMAIL') ?? '',
      password: getEnv('ESKIZ_PASSWORD') ?? '',
      from: getEnv('ESKIZ_FROM') ?? '4546',
      template: getEnv('ESKIZ_OTP_TEMPLATE') ?? 'bilimyol.uz tasdiqlash kodi: {{code}}',
      cache: tokenCache,
      ...(fetcher ? { fetcher } : {}),
    });

  if (mode === 'telegram') {
    return makeTelegram();
  }
  if (mode === 'eskiz_telegram' || (fallbackMode === 'telegram' && Boolean(getEnv('TELEGRAM_GATEWAY_TOKEN')))) {
    return new FallbackSmsProvider(makeEskiz(), makeTelegram());
  }
  return makeEskiz();
}

export function createSendSmsHookHandler(options: {
  getSecret: () => string;
  provider: SmsProvider;
  logError?: (message: string) => void;
  nowSeconds?: () => number;
}) {
  const logError = options.logError ?? ((msg: string) => console.error(msg));

  return async (req: Request): Promise<Response> => {
    if (req.method !== 'POST') {
      return errorResponse(405, 'Method not allowed');
    }

    const hookSecret = options.getSecret();
    if (!hookSecret) {
      return errorResponse(500, 'SMS hook secret is not configured');
    }

    const webhookId = req.headers.get('webhook-id')?.trim() ?? '';
    const webhookTimestamp = req.headers.get('webhook-timestamp')?.trim() ?? '';
    const webhookSignature = req.headers.get('webhook-signature')?.trim() ?? '';
    if (!webhookId || !webhookTimestamp || !webhookSignature) {
      return errorResponse(401, 'Invalid webhook signature');
    }

    const bodyResult = await readBoundedText(req, MAX_WEBHOOK_BODY_BYTES);
    if ('tooLarge' in bodyResult) {
      return errorResponse(413, 'Webhook payload too large');
    }
    const rawBody = bodyResult.text;
    const validSignature = await verifyStandardWebhookSignature({
      secret: hookSecret,
      rawBody,
      webhookId,
      webhookTimestamp,
      webhookSignature,
      ...(options.nowSeconds ? { nowSeconds: options.nowSeconds() } : {}),
    });

    if (!validSignature) {
      return errorResponse(401, 'Invalid webhook signature');
    }

    let payload: SendSmsHookPayload;
    try {
      payload = JSON.parse(rawBody) as SendSmsHookPayload;
    } catch {
      return errorResponse(400, 'Malformed webhook payload');
    }

    const phoneE164 = normalizeUzE164(payload.user?.phone);
    if (!phoneE164) {
      return errorResponse(400, 'Only Uzbekistan (+998) phone numbers are supported');
    }

    const otp = typeof payload.sms?.otp === 'string' ? payload.sms.otp.trim() : '';
    if (!/^\d{4,8}$/.test(otp)) {
      return errorResponse(400, 'Invalid OTP payload');
    }

    try {
      const result = await options.provider.sendOtp(phoneE164, otp);
      if (!result.ok) {
        const phoneHash = (await sha256Hex(phoneE164)).slice(0, 12);
        logError(
          `[send-sms-hook] dispatch failed provider=${result.provider} code=${result.errorCode ?? 'unknown'} phone=${maskPhoneForLog(phoneE164)} hash=${phoneHash}`,
        );
        return errorResponse(502, 'SMS delivery failed');
      }
      return jsonResponse(200, {});
    } catch {
      logError(`[send-sms-hook] provider error phone=${maskPhoneForLog(phoneE164)}`);
      return errorResponse(502, 'SMS delivery failed');
    }
  };
}

if (import.meta.main) {
  const provider = buildProviderFromEnv();
  const handler = createSendSmsHookHandler({
    getSecret: () => Deno.env.get('SEND_SMS_HOOK_SECRET') ?? '',
    provider,
  });
  Deno.serve(handler);
}
