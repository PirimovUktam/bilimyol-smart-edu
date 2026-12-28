import { assertEquals } from 'jsr:@std/assert@1';
import { maskPhoneForLog, normalizeUzE164, sha256Hex } from './phone.ts';
import {
  EskizProvider,
  TelegramGatewayProvider,
  renderOtpMessage,
  verifyStandardWebhookSignature,
} from './providers.ts';

async function signWebhook(secretB64: string, id: string, ts: string, body: string): Promise<string> {
  const raw = Uint8Array.from(atob(secretB64), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('raw', raw, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${id}.${ts}.${body}`)));
  return `v1,${btoa(String.fromCharCode(...mac))}`;
}

Deno.test('normalizeUzE164 enforces exact +998 + 9 digits without operator guessing', () => {
  assertEquals(normalizeUzE164('+998901234567'), '+998901234567');
  assertEquals(normalizeUzE164('998998123456'), '+998998123456');
  assertEquals(normalizeUzE164('+998 90 123 45 67'), '+998901234567');
  assertEquals(normalizeUzE164('+99890123456'), null);
  assertEquals(normalizeUzE164('+9989012345678'), null);
  assertEquals(normalizeUzE164('+14155552671'), null);
  assertEquals(normalizeUzE164(''), null);
  assertEquals(maskPhoneForLog('+998901234567'), '+99890*****67');
});

Deno.test('sha256Hex hashes phone numbers deterministically without leaking raw digits', async () => {
  const hash = await sha256Hex('+998901234567');
  assertEquals(hash.length, 64);
  assertEquals(hash.includes('901234567'), false);
});

Deno.test('verifyStandardWebhookSignature accepts valid signatures and rejects tampered/stale ones', async () => {
  const secretRaw = btoa('test-webhook-secret-key-32-bytes!');
  const secret = `v1,whsec_${secretRaw}`;
  const body = JSON.stringify({ user: { phone: '+998901234567' }, sms: { otp: '654321' } });
  const now = 1_750_000_000;
  const sig = await signWebhook(secretRaw, 'msg_1', String(now), body);

  assertEquals(
    await verifyStandardWebhookSignature({
      secret,
      rawBody: body,
      webhookId: 'msg_1',
      webhookTimestamp: String(now),
      webhookSignature: sig,
      nowSeconds: now + 10,
    }),
    true,
  );

  assertEquals(
    await verifyStandardWebhookSignature({
      secret,
      rawBody: body + 'tampered',
      webhookId: 'msg_1',
      webhookTimestamp: String(now),
      webhookSignature: sig,
      nowSeconds: now + 10,
    }),
    false,
  );

  assertEquals(
    await verifyStandardWebhookSignature({
      secret,
      rawBody: body,
      webhookId: 'msg_1',
      webhookTimestamp: String(now - 600),
      webhookSignature: sig,
      nowSeconds: now,
    }),
    false,
  );
});

Deno.test('EskizProvider caches token and retries once on 401', async () => {
  let loginCalls = 0;
  let sendCalls = 0;
  const fetcher: typeof fetch = (input, init) => {
    const reqInit = init as RequestInit | undefined;
    const url = String(input);
    if (url.endsWith('/api/auth/login')) {
      loginCalls++;
      return Promise.resolve(
        new Response(JSON.stringify({ data: { token: `tok_${loginCalls}` } }), { status: 200 }),
      );
    }
    sendCalls++;
    const auth = (reqInit?.headers as Record<string, string>)?.Authorization;
    if (sendCalls === 1 && auth === 'Bearer tok_1') {
      return Promise.resolve(new Response('expired', { status: 401 }));
    }
    const form = reqInit?.body as FormData;
    assertEquals(form.get('mobile_phone'), '998901234567');
    assertEquals(form.get('from'), '4546');
    const expectedCode = sendCalls <= 2 ? '123456' : '654321';
    assertEquals(form.get('message'), renderOtpMessage('bilimyol.uz tasdiqlash kodi: {{code}}', expectedCode));
    return Promise.resolve(new Response(JSON.stringify({ id: 'eskiz_42' }), { status: 200 }));
  };

  const provider = new EskizProvider({
    email: 'ops@example.invalid',
    password: 'fixture-password',
    fetcher,
  });

  const first = await provider.sendOtp('+998901234567', '123456');
  assertEquals(first, { ok: true, provider: 'eskiz', providerRef: 'eskiz_42' });
  assertEquals(loginCalls, 2);
  assertEquals(sendCalls, 2);

  // Subsequent call reuses cached tok_2 without logging in again
  const second = await provider.sendOtp('+998901234567', '654321');
  assertEquals(second.ok, true);
  assertEquals(loginCalls, 2);
});

Deno.test('TelegramGatewayProvider sends expected JSON payload and handles rejection', async () => {
  const fetcher: typeof fetch = (input, init) => {
    const reqInit = init as RequestInit | undefined;
    assertEquals(String(input), 'https://gatewayapi.telegram.org/sendVerificationMessage');
    const body = JSON.parse(String(reqInit?.body)) as Record<string, unknown>;
    assertEquals(body.phone_number, '+998901234567');
    assertEquals(body.code, '987654');
    assertEquals(body.ttl, 300);
    return Promise.resolve(
      new Response(JSON.stringify({ ok: true, result: { request_id: 'tg_req_9' } }), { status: 200 }),
    );
  };

  const provider = new TelegramGatewayProvider({ token: 'fixture-tg-token', fetcher });
  const res = await provider.sendOtp('+998901234567', '987654');
  assertEquals(res, { ok: true, provider: 'telegram', providerRef: 'tg_req_9' });

  const rejectingProvider = new TelegramGatewayProvider({
    token: 'fixture-tg-token',
    fetcher: () =>
      Promise.resolve(new Response(JSON.stringify({ ok: false, error: 'PHONE_NUMBER_INVALID' }), { status: 200 })),
  });
  const failed = await rejectingProvider.sendOtp('+998901234567', '987654');
  assertEquals(failed, { ok: false, provider: 'telegram', errorCode: 'PHONE_NUMBER_INVALID' });
});
