import { assertEquals } from 'jsr:@std/assert@1';
import { buildProviderFromEnv, createSendSmsHookHandler, InMemoryTokenCache } from './index.ts';
import { maskPhoneForLog, normalizeUzE164, sha256Hex } from './phone.ts';
import {
  EskizProvider,
  FallbackSmsProvider,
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

  // Empty decoded secret must return false safely without throwing DataError
  assertEquals(
    await verifyStandardWebhookSignature({
      secret: 'v1,whsec_',
      rawBody: body,
      webhookId: 'msg_1',
      webhookTimestamp: String(now),
      webhookSignature: sig,
      nowSeconds: now,
    }),
    false,
  );

  // Fractional / non-integer timestamps must be rejected
  assertEquals(
    await verifyStandardWebhookSignature({
      secret,
      rawBody: body,
      webhookId: 'msg_1',
      webhookTimestamp: `${now}.5`,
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

Deno.test('EskizProvider rejects HTTP 200 status=error and FallbackSmsProvider falls back to Telegram', async () => {
  const eskizRejected = new EskizProvider({
    email: 'ops@example.invalid',
    password: 'fixture-password',
    fetcher: (input) => {
      const url = String(input);
      if (url.endsWith('/api/auth/login')) {
        return Promise.resolve(new Response(JSON.stringify({ data: { token: 'tok_1' } }), { status: 200 }));
      }
      return Promise.resolve(
        new Response(JSON.stringify({ status: 'error', message: 'Waiting for moderation' }), { status: 200 }),
      );
    },
  });
  const directRes = await eskizRejected.sendOtp('+998901234567', '123456');
  assertEquals(directRes, { ok: false, provider: 'eskiz', errorCode: 'eskiz_rejected' });

  const telegramOk = new TelegramGatewayProvider({
    token: 'fixture-tg-token',
    fetcher: () =>
      Promise.resolve(new Response(JSON.stringify({ ok: true, result: { request_id: 'tg_fb_1' } }), { status: 200 })),
  });
  const fallback = new FallbackSmsProvider(eskizRejected, telegramOk);
  const fbRes = await fallback.sendOtp('+998901234567', '123456');
  assertEquals(fbRes, { ok: true, provider: 'telegram', providerRef: 'tg_fb_1' });
});

Deno.test('createSendSmsHookHandler enforces HTTP method, signature, UZ phone, OTP format, and privacy-safe logs', async () => {
  const secretRaw = btoa('hook-handler-secret-key-32-bytes');
  const secret = `v1,whsec_${secretRaw}`;
  const now = 1_750_000_000;
  const logs: string[] = [];
  let failSend = false;

  const handler = createSendSmsHookHandler({
    getSecret: () => secret,
    nowSeconds: () => now,
    logError: (msg) => logs.push(msg),
    provider: {
      name: 'eskiz',
      sendOtp: () =>
        Promise.resolve(
          failSend
            ? { ok: false, provider: 'eskiz', errorCode: 'eskiz_http_500' }
            : { ok: true, provider: 'eskiz', providerRef: 'ok_1' },
        ),
    },
  });

  const makeSignedRequest = async (payload: unknown) => {
    const rawBody = typeof payload === 'string' ? payload : JSON.stringify(payload);
    const sig = await signWebhook(secretRaw, 'msg_http_1', String(now), rawBody);
    return new Request('http://localhost/send-sms-hook', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'webhook-id': 'msg_http_1',
        'webhook-timestamp': String(now),
        'webhook-signature': sig,
      },
      body: rawBody,
    });
  };

  assertEquals((await handler(new Request('http://localhost/send-sms-hook', { method: 'GET' }))).status, 405);
  assertEquals((await handler(new Request('http://localhost/send-sms-hook', { method: 'POST', body: '{}' }))).status, 401);
  assertEquals((await handler(await makeSignedRequest('not-json'))).status, 400);
  assertEquals((await handler(await makeSignedRequest({ user: { phone: '+14155552671' }, sms: { otp: '654321' } }))).status, 400);
  assertEquals((await handler(await makeSignedRequest({ user: { phone: '+998901234567' }, sms: { otp: 'abc' } }))).status, 400);

  const okRes = await handler(await makeSignedRequest({ user: { phone: '+998901234567' }, sms: { otp: '654321' } }));
  assertEquals(okRes.status, 200);
  assertEquals(await okRes.json(), {});

  failSend = true;
  const failRes = await handler(await makeSignedRequest({ user: { phone: '+998901234567' }, sms: { otp: '654321' } }));
  assertEquals(failRes.status, 502);
  assertEquals(logs.length, 1);
  assertEquals(logs[0].includes('901234567'), false);
  assertEquals(logs[0].includes('654321'), false);
  assertEquals(logs[0].includes('+99890*****67'), true);
});

Deno.test('buildProviderFromEnv wires shared TokenCache into EskizProvider so tokens are reused across calls and instances', async () => {
  let loginCalls = 0;
  let sendCalls = 0;
  let now = 1_750_000_000_000;
  const cache = new InMemoryTokenCache(() => now);

  const fetcher: typeof fetch = (input, init) => {
    const url = String(input);
    if (url.endsWith('/api/auth/login')) {
      loginCalls++;
      return Promise.resolve(
        new Response(JSON.stringify({ data: { token: `cached_tok_${loginCalls}` } }), { status: 200 }),
      );
    }
    sendCalls++;
    const auth = ((init as RequestInit | undefined)?.headers as Record<string, string>)?.Authorization;
    assertEquals(auth, `Bearer cached_tok_${loginCalls}`);
    return Promise.resolve(new Response(JSON.stringify({ id: `sms_${sendCalls}` }), { status: 200 }));
  };

  const envMap: Record<string, string> = {
    SMS_PROVIDER: 'eskiz',
    ESKIZ_EMAIL: 'ops@example.invalid',
    ESKIZ_PASSWORD: 'fixture-password',
    ESKIZ_FROM: '4546',
  };
  const getEnv = (key: string) => envMap[key];

  // First EskizProvider instance logs in once and populates the shared cache.
  const providerA = buildProviderFromEnv(getEnv, { cache, fetcher });
  const res1 = await providerA.sendOtp('+998901234567', '111222');
  assertEquals(res1.ok, true);
  assertEquals(loginCalls, 1);

  // Second EskizProvider instance sharing the module cache reuses cached_tok_1 with ZERO extra login calls.
  const providerB = buildProviderFromEnv(getEnv, { cache, fetcher });
  const res2 = await providerB.sendOtp('+998901234567', '333444');
  assertEquals(res2.ok, true);
  assertEquals(loginCalls, 1);
  assertEquals(sendCalls, 2);

  // Once the 29-day TTL elapses, a fresh instance re-authenticates automatically.
  now += 30 * 24 * 60 * 60 * 1000;
  const providerC = buildProviderFromEnv(getEnv, { cache, fetcher });
  const res3 = await providerC.sendOtp('+998901234567', '555666');
  assertEquals(res3.ok, true);
  assertEquals(loginCalls, 2);

  // If Eskiz rejects a cached token with 401 early, a fresh instance refreshes and updates the shared cache.
  let rejectedOnce = false;
  const refreshFetcher: typeof fetch = (input, init) => {
    const url = String(input);
    if (url.endsWith('/api/auth/login')) {
      loginCalls++;
      return Promise.resolve(
        new Response(JSON.stringify({ data: { token: `cached_tok_${loginCalls}` } }), { status: 200 }),
      );
    }
    const auth = ((init as RequestInit | undefined)?.headers as Record<string, string>)?.Authorization;
    if (!rejectedOnce && auth === 'Bearer cached_tok_2') {
      rejectedOnce = true;
      return Promise.resolve(new Response('unauthorized', { status: 401 }));
    }
    assertEquals(auth, 'Bearer cached_tok_3');
    sendCalls++;
    return Promise.resolve(new Response(JSON.stringify({ id: `sms_${sendCalls}` }), { status: 200 }));
  };
  const providerD = buildProviderFromEnv(getEnv, { cache, fetcher: refreshFetcher });
  const res4 = await providerD.sendOtp('+998901234567', '777888');
  assertEquals(res4.ok, true);
  assertEquals(loginCalls, 3);
  assertEquals(await cache.get('eskiz'), 'cached_tok_3');
});

Deno.test('EskizProvider refreshes expired token on the same instance before calling Eskiz SMS send', async () => {
  // Case A: same provider instance backed by an expiring TokenCache
  {
    let now = 1_750_000_000_000;
    let loginCalls = 0;
    const sentAuthHeaders: string[] = [];
    const cache = new InMemoryTokenCache(() => now);
    const provider = new EskizProvider({
      email: 'ops@example.invalid',
      password: 'fixture-password',
      cache,
      nowMs: () => now,
      fetcher: (input, init) => {
        const url = String(input);
        if (url.endsWith('/api/auth/login')) {
          loginCalls++;
          return Promise.resolve(
            new Response(JSON.stringify({ data: { token: `cache_tok_${loginCalls}` } }), { status: 200 }),
          );
        }
        const auth = ((init as RequestInit | undefined)?.headers as Record<string, string>)?.Authorization ?? '';
        sentAuthHeaders.push(auth);
        return Promise.resolve(new Response(JSON.stringify({ id: 'sms_ok' }), { status: 200 }));
      },
    });

    assertEquals((await provider.sendOtp('+998901234567', '111111')).ok, true);
    assertEquals(loginCalls, 1);
    assertEquals(sentAuthHeaders, ['Bearer cache_tok_1']);

    // Advance past 29-day TTL; the SAME provider instance must re-login BEFORE calling sms/send.
    now += 30 * 24 * 60 * 60 * 1000;
    assertEquals((await provider.sendOtp('+998901234567', '222222')).ok, true);
    assertEquals(loginCalls, 2);
    assertEquals(sentAuthHeaders, ['Bearer cache_tok_1', 'Bearer cache_tok_2']);
  }

  // Case B: same provider instance without external cache still expires its in-memory token by TTL
  {
    let now = 1_750_000_000_000;
    let loginCalls = 0;
    const sentAuthHeaders: string[] = [];
    const provider = new EskizProvider({
      email: 'ops@example.invalid',
      password: 'fixture-password',
      nowMs: () => now,
      fetcher: (input, init) => {
        const url = String(input);
        if (url.endsWith('/api/auth/login')) {
          loginCalls++;
          return Promise.resolve(
            new Response(JSON.stringify({ data: { token: `mem_tok_${loginCalls}` } }), { status: 200 }),
          );
        }
        const auth = ((init as RequestInit | undefined)?.headers as Record<string, string>)?.Authorization ?? '';
        sentAuthHeaders.push(auth);
        return Promise.resolve(new Response(JSON.stringify({ id: 'sms_ok' }), { status: 200 }));
      },
    });

    assertEquals((await provider.sendOtp('+998901234567', '333333')).ok, true);
    assertEquals(loginCalls, 1);
    // Within TTL: reuses memoryToken without extra login
    now += 10 * 24 * 60 * 60 * 1000;
    assertEquals((await provider.sendOtp('+998901234567', '444444')).ok, true);
    assertEquals(loginCalls, 1);
    // Past 29-day TTL: refreshes BEFORE sending
    now += 20 * 24 * 60 * 60 * 1000;
    assertEquals((await provider.sendOtp('+998901234567', '555555')).ok, true);
    assertEquals(loginCalls, 2);
    assertEquals(sentAuthHeaders, ['Bearer mem_tok_1', 'Bearer mem_tok_1', 'Bearer mem_tok_2']);
  }

  // Case C: cache hits must NOT slide/extend memoryTokenExpiresAtMs when cache later throws
  {
    let now = 1_750_000_000_000;
    let loginCalls = 0;
    let failCacheRead = false;
    const sentAuthHeaders: string[] = [];
    const innerCache = new InMemoryTokenCache(() => now);
    const flakyCache = {
      get: (key: string) => (failCacheRead ? Promise.reject(new Error('cache unavailable')) : innerCache.get(key)),
      set: (key: string, token: string, ttlSeconds: number) => innerCache.set(key, token, ttlSeconds),
    };
    const provider = new EskizProvider({
      email: 'ops@example.invalid',
      password: 'fixture-password',
      cache: flakyCache,
      nowMs: () => now,
      fetcher: (input, init) => {
        const url = String(input);
        if (url.endsWith('/api/auth/login')) {
          loginCalls++;
          return Promise.resolve(
            new Response(JSON.stringify({ data: { token: `flaky_tok_${loginCalls}` } }), { status: 200 }),
          );
        }
        const auth = ((init as RequestInit | undefined)?.headers as Record<string, string>)?.Authorization ?? '';
        sentAuthHeaders.push(auth);
        return Promise.resolve(new Response(JSON.stringify({ id: 'sms_ok' }), { status: 200 }));
      },
    });

    assertEquals((await provider.sendOtp('+998901234567', '666666')).ok, true);
    assertEquals(loginCalls, 1);

    // Day 28: cache hit must NOT reset memoryTokenExpiresAtMs to another 29 days
    now += 28 * 24 * 60 * 60 * 1000;
    assertEquals((await provider.sendOtp('+998901234567', '777777')).ok, true);
    assertEquals(loginCalls, 1);

    // Day 30 (past original 29-day TTL) + transient cache failure: must NOT reuse expired memoryToken
    now += 2 * 24 * 60 * 60 * 1000;
    failCacheRead = true;
    assertEquals((await provider.sendOtp('+998901234567', '888888')).ok, true);
    assertEquals(loginCalls, 2);
    assertEquals(sentAuthHeaders, ['Bearer flaky_tok_1', 'Bearer flaky_tok_1', 'Bearer flaky_tok_2']);
  }
});

Deno.test('verifyStandardWebhookSignature signs trimmedTimestamp when timestamp has surrounding whitespace', async () => {
  const secretRaw = btoa('trimmed-ts-webhook-secret-32byte');
  const secret = `v1,whsec_${secretRaw}`;
  const body = JSON.stringify({ user: { phone: '+998901234567' }, sms: { otp: '123456' } });
  const now = 1_750_000_000;
  const sig = await signWebhook(secretRaw, 'msg_trim_1', String(now), body);

  assertEquals(
    await verifyStandardWebhookSignature({
      secret,
      rawBody: body,
      webhookId: 'msg_trim_1',
      webhookTimestamp: `  ${now}  `,
      webhookSignature: sig,
      nowSeconds: now,
    }),
    true,
  );
});

Deno.test('FallbackSmsProvider preserves primary and fallback errorCode when both providers fail', async () => {
  const primaryFail = new FallbackSmsProvider(
    {
      name: 'eskiz',
      sendOtp: () => Promise.resolve({ ok: false, provider: 'eskiz', errorCode: 'eskiz_http_502' }),
    },
    {
      name: 'telegram',
      sendOtp: () => Promise.resolve({ ok: false, provider: 'telegram', errorCode: 'telegram_http_503' }),
    },
  );
  const bothFailed = await primaryFail.sendOtp('+998901234567', '654321');
  assertEquals(bothFailed, {
    ok: false,
    provider: 'telegram',
    errorCode: 'eskiz_http_502|telegram_http_503',
  });

  const primaryThrows = new FallbackSmsProvider(
    {
      name: 'eskiz',
      sendOtp: () => Promise.reject(new Error('network down')),
    },
    {
      name: 'telegram',
      sendOtp: () => Promise.resolve({ ok: false, provider: 'telegram', errorCode: 'telegram_timeout' }),
    },
  );
  const throwAndFail = await primaryThrows.sendOtp('+998901234567', '654321');
  assertEquals(throwAndFail, {
    ok: false,
    provider: 'telegram',
    errorCode: 'eskiz_exception|telegram_timeout',
  });
});

Deno.test('createSendSmsHookHandler rejects missing webhook headers before reading body and caps oversized payloads at 16 KB', async () => {
  const secretRaw = btoa('hook-bounds-secret-key-32-bytes!');
  const secret = `v1,whsec_${secretRaw}`;
  const now = 1_750_000_000;
  const handler = createSendSmsHookHandler({
    getSecret: () => secret,
    nowSeconds: () => now,
    provider: {
      name: 'eskiz',
      sendOtp: () => Promise.resolve({ ok: true, provider: 'eskiz', providerRef: 'ok' }),
    },
  });

  // Missing required webhook headers must fail with 401 before touching req.body
  let bodyWasRead = false;
  const unreadStream = new ReadableStream<Uint8Array>(
    {
      pull(controller) {
        bodyWasRead = true;
        controller.enqueue(new TextEncoder().encode('{}'));
        controller.close();
      },
    },
    { highWaterMark: 0 },
  );
  const missingHeadersReq = new Request('http://localhost/send-sms-hook', {
    method: 'POST',
    headers: { 'webhook-id': 'msg_only_id' },
    body: unreadStream,
  });
  const missingHeadersRes = await handler(missingHeadersReq);
  assertEquals(missingHeadersRes.status, 401);
  assertEquals(missingHeadersReq.bodyUsed, false);
  assertEquals(bodyWasRead, false);

  // Oversized streamed body (>16 KB) with headers present must be rejected with 413 without consuming the whole stream
  let chunks = 0;
  const hugeStream = new ReadableStream<Uint8Array>({
    pull(controller) {
      chunks++;
      if (chunks > 20) {
        controller.close();
        return;
      }
      controller.enqueue(new Uint8Array(2048).fill(120));
    },
  });
  const oversizedRes = await handler(
    new Request('http://localhost/send-sms-hook', {
      method: 'POST',
      headers: {
        'webhook-id': 'msg_huge_1',
        'webhook-timestamp': String(now),
        'webhook-signature': 'v1,AAAA',
      },
      body: hugeStream,
    }),
  );
  assertEquals(oversizedRes.status, 413);
  assertEquals(chunks < 20, true);
});
