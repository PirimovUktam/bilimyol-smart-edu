import { maskPhoneForLog, normalizeUzE164, sha256Hex } from './phone.ts';
import {
  EskizProvider,
  TelegramGatewayProvider,
  verifyStandardWebhookSignature,
  type SmsProvider,
} from './providers.ts';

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

function buildProvider(): SmsProvider {
  const mode = (Deno.env.get('SMS_PROVIDER') ?? 'eskiz').trim().toLowerCase();
  if (mode === 'telegram') {
    return new TelegramGatewayProvider({
      token: Deno.env.get('TELEGRAM_GATEWAY_TOKEN') ?? '',
      senderUsername: Deno.env.get('TELEGRAM_GATEWAY_SENDER_USERNAME') ?? undefined,
    });
  }
  return new EskizProvider({
    email: Deno.env.get('ESKIZ_EMAIL') ?? '',
    password: Deno.env.get('ESKIZ_PASSWORD') ?? '',
    from: Deno.env.get('ESKIZ_FROM') ?? '4546',
    template: Deno.env.get('ESKIZ_OTP_TEMPLATE') ?? 'bilimyol.uz tasdiqlash kodi: {{code}}',
  });
}

const provider = buildProvider();

Deno.serve(async (req: Request): Promise<Response> => {
  if (req.method !== 'POST') {
    return errorResponse(405, 'Method not allowed');
  }

  const hookSecret = Deno.env.get('SEND_SMS_HOOK_SECRET') ?? '';
  if (!hookSecret) {
    return errorResponse(500, 'SMS hook secret is not configured');
  }

  const rawBody = await req.text();
  const validSignature = await verifyStandardWebhookSignature({
    secret: hookSecret,
    rawBody,
    webhookId: req.headers.get('webhook-id'),
    webhookTimestamp: req.headers.get('webhook-timestamp'),
    webhookSignature: req.headers.get('webhook-signature'),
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
    const result = await provider.sendOtp(phoneE164, otp);
    if (!result.ok) {
      const phoneHash = (await sha256Hex(phoneE164)).slice(0, 12);
      console.error(
        `[send-sms-hook] dispatch failed provider=${result.provider} code=${result.errorCode ?? 'unknown'} phone=${maskPhoneForLog(phoneE164)} hash=${phoneHash}`,
      );
      return errorResponse(502, 'SMS delivery failed');
    }
    return jsonResponse(200, {});
  } catch {
    console.error(`[send-sms-hook] provider error phone=${maskPhoneForLog(phoneE164)}`);
    return errorResponse(502, 'SMS delivery failed');
  }
});
