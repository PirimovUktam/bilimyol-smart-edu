import {
  buildPushMessage,
  createLearningNotificationsHandler,
  normalizeLocale,
  type NotificationDbClient,
} from "./index.ts";
import {
  type Device,
  nativeAddress,
  type PushMessage,
  readSubscription,
  webAddress,
} from "./providers.ts";

Deno.test("browser endpoints must belong to HTTPS push services", () => {
  for (
    const endpoint of [
      "https://fcm.googleapis.com/fcm/send/token",
      "https://updates.push.services.mozilla.com/wpush/v2/token",
      "https://web.push.apple.com/abc",
      "https://wns2.notify.windows.com/?token=abc",
    ]
  ) {
    if (webAddress(endpoint) !== endpoint) {
      throw new Error("Supported push endpoint rejected");
    }
  }
  for (
    const endpoint of [
      "https://fcm.googleapis.com.attacker.invalid/fcm/send/token",
      "https://fcm.googleapis.com/other",
      "https://fcm.googleapis.com:444/fcm/send/token",
      "https://user@fcm.googleapis.com/fcm/send/token",
      "https://127.0.0.1/fcm/send/token",
      "http://web.push.apple.com/abc",
    ]
  ) {
    if (webAddress(endpoint) !== null) {
      throw new Error("Unexpected push endpoint accepted");
    }
  }
});

Deno.test("registration accepts only expected key lengths and FCM token syntax", () => {
  const endpoint = "https://fcm.googleapis.com/fcm/send/token";
  if (
    !readSubscription({
      endpoint,
      keys: { p256dh: "A".repeat(87), auth: "a".repeat(22) },
    })
  ) {
    throw new Error("Valid registration shape rejected");
  }
  if (
    readSubscription({
      endpoint,
      keys: { p256dh: "too short", auth: "a".repeat(22) },
    })
  ) {
    throw new Error("Invalid encryption key shape accepted");
  }
  if (
    nativeAddress("fcm:abcdefghijklmnop") === null ||
    nativeAddress("https://example.invalid/token")
  ) {
    throw new Error("FCM token parsing differs from the contract");
  }
});

Deno.test("normalizeLocale and buildPushMessage support uz, ru, and en locales", () => {
  if (normalizeLocale("en") !== "en") throw new Error("Expected 'en'");
  if (normalizeLocale("ru") !== "ru") throw new Error("Expected 'ru'");
  if (normalizeLocale("uz") !== "uz") throw new Error("Expected 'uz'");
  if (normalizeLocale("fr") !== "uz") throw new Error("Unknown locale must fall back to 'uz'");

  const enDevice: Device = {
    id: "dev_en_1",
    user_id: "00000000-0000-4000-8000-000000000001",
    transport: "fcm",
    address: "fcm:abcdefghijklmnop",
    subscription: null,
    locale: "en",
    refreshed_at: "2026-12-29T00:00:00Z",
    last_reminder_on: "2026-12-29",
  };
  const daily = buildPushMessage(enDevice, { course_id: "course_eng_01", lesson_id: "lesson_eng_starter" }, true);
  if (daily.title !== "Study reminder" || !daily.body.includes("today's goal")) {
    throw new Error(`Unexpected EN daily copy: ${JSON.stringify(daily)}`);
  }
  const testMsg = buildPushMessage(enDevice, null, false);
  if (!testMsg.body.includes("test notification")) {
    throw new Error(`Unexpected EN test copy: ${JSON.stringify(testMsg)}`);
  }
  if (testMsg.title !== "BilimYöl" || !testMsg.body.includes("BilimYöl")) {
    throw new Error(`Expected reformed BilimYöl brand in EN test push: ${JSON.stringify(testMsg)}`);
  }

  const uzDevice: Device = { ...enDevice, locale: "uz" };
  const uzDaily = buildPushMessage(uzDevice, null, true);
  if (uzDaily.title !== "Öquv eslatmasi" || !uzDaily.body.includes("qöying")) {
    throw new Error(`Expected reformed Uzbek daily copy: ${JSON.stringify(uzDaily)}`);
  }
  const uzTest = buildPushMessage(uzDevice, null, false);
  if (uzTest.title !== "BilimYöl" || uzTest.body !== "Bu BilimYöl sinov bildirişnomasi.") {
    throw new Error(`Expected reformed Uzbek test copy: ${JSON.stringify(uzTest)}`);
  }

  const ruDevice: Device = { ...enDevice, locale: "ru" };
  const ruTest = buildPushMessage(ruDevice, null, false);
  if (ruTest.body !== "Это тестовое уведомление BilimYöl.") {
    throw new Error(`Expected reformed BilimYöl brand in RU test push: ${JSON.stringify(ruTest)}`);
  }
});

Deno.test("handler denies suspended accounts on register/test and skips them on dispatch", async () => {
  const secret = "dispatcher-secret-value-at-least-32-chars!";
  const statuses = new Map<string, string>([
    ["user-active", "active"],
    ["user-suspended", "suspended"],
  ]);
  const upserted: Array<{ user_id: string; locale: string }> = [];
  const delivered: Array<{ userId: string; message: PushMessage }> = [];

  const mockDb: NotificationDbClient = {
    getUser: (token) =>
      Promise.resolve({
        user: token === "tok-active"
          ? { id: "user-active" }
          : token === "tok-suspended"
          ? { id: "user-suspended" }
          : null,
        error: null,
      }),
    getAccountStatus: (userId) => Promise.resolve(statuses.get(userId) ?? null),
    getActiveUserIds: (userIds) =>
      Promise.resolve(new Set(userIds.filter((id) => statuses.get(id) === "active"))),
    getPushTarget: () => Promise.resolve({ course_id: "course_math_01" }),
    claimReminders: () =>
      Promise.resolve([
        {
          id: "dev_1",
          user_id: "user-active",
          transport: "fcm",
          address: "fcm:active-device-token-1234",
          subscription: null,
          locale: "en",
          refreshed_at: "2026-12-29T00:00:00Z",
          last_reminder_on: "2026-12-29",
        },
        {
          id: "dev_2",
          user_id: "user-suspended",
          transport: "fcm",
          address: "fcm:suspended-device-token-1234",
          subscription: null,
          locale: "uz",
          refreshed_at: "2026-12-29T00:00:00Z",
          last_reminder_on: "2026-12-29",
        },
      ]),
    upsertDevice: (row) => {
      upserted.push({ user_id: row.user_id, locale: row.locale });
      return Promise.resolve();
    },
    deleteDevice: () => Promise.resolve(),
    deleteExpiredDevice: () => Promise.resolve(),
    scheduleRetry: () => Promise.resolve(),
    claimTestDevice: (userId) =>
      Promise.resolve({
        id: "dev_test",
        user_id: userId,
        transport: "fcm",
        address: "fcm:test-device-token-1234",
        subscription: null,
        locale: "en",
        refreshed_at: "2026-12-29T00:00:00Z",
        last_reminder_on: null,
      }),
  };

  const handler = createLearningNotificationsHandler({
    client: mockDb,
    deliverFn: (device, message) => {
      delivered.push({ userId: device.user_id, message });
      return Promise.resolve("sent");
    },
    isWebReady: true,
    isFcmReady: true,
    secret,
  });

  // Suspended account rejected with 403 on register
  const suspendedReg = await handler(
    new Request("https://bilimyol.uz/functions/v1/learning-notifications", {
      method: "POST",
      headers: { Authorization: "Bearer tok-suspended", "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "register",
        transport: "fcm",
        token: "fcm:suspended-device-token-1234",
        locale: "en",
      }),
    }),
  );
  if (suspendedReg.status !== 403) {
    throw new Error(`Expected 403 for suspended register, got ${suspendedReg.status}`);
  }

  // Suspended account rejected with 403 on test push
  const suspendedTest = await handler(
    new Request("https://bilimyol.uz/functions/v1/learning-notifications", {
      method: "POST",
      headers: { Authorization: "Bearer tok-suspended", "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "test",
        transport: "fcm",
        token: "fcm:suspended-device-token-1234",
      }),
    }),
  );
  if (suspendedTest.status !== 403) {
    throw new Error(`Expected 403 for suspended test, got ${suspendedTest.status}`);
  }

  // Active account registers with 'en' locale cleanly
  const activeReg = await handler(
    new Request("https://bilimyol.uz/functions/v1/learning-notifications", {
      method: "POST",
      headers: { Authorization: "Bearer tok-active", "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "register",
        transport: "fcm",
        token: "fcm:active-device-token-1234",
        locale: "en",
      }),
    }),
  );
  if (activeReg.status !== 200) {
    throw new Error(`Expected 200 for active register, got ${activeReg.status}`);
  }
  if (upserted.length !== 1 || upserted[0].locale !== "en") {
    throw new Error(`Expected 'en' upsert, got ${JSON.stringify(upserted)}`);
  }

  // Dispatch delivers only to active user in EN and skips suspended user
  const dispatchRes = await handler(
    new Request("https://bilimyol.uz/functions/v1/learning-notifications", {
      method: "POST",
      headers: { "x-dispatch-secret": secret, "Content-Type": "application/json" },
      body: JSON.stringify({ action: "dispatch" }),
    }),
  );
  const dispatchBody = await dispatchRes.json() as { claimed: number; sent: number; skipped: number };
  if (dispatchBody.claimed !== 2 || dispatchBody.sent !== 1 || dispatchBody.skipped !== 1) {
    throw new Error(`Unexpected dispatch result: ${JSON.stringify(dispatchBody)}`);
  }
  if (delivered.length !== 1 || delivered[0].userId !== "user-active" || delivered[0].message.title !== "Study reminder") {
    throw new Error(`Unexpected delivered messages: ${JSON.stringify(delivered)}`);
  }
});

Deno.test("handler enforces app.bilimyol.uz origin, blocks anonymous provider, and caps streamed body size", async () => {
  const mockDb: NotificationDbClient = {
    getUser: (token) =>
      Promise.resolve({
        user: token === "tok-anon-provider"
          ? { id: "user-anon", is_anonymous: false, app_metadata: { provider: "anonymous" } }
          : token === "tok-active"
          ? { id: "user-active", is_anonymous: false, app_metadata: { provider: "email" } }
          : null,
        error: null,
      }),
    getAccountStatus: () => Promise.resolve("active"),
    getActiveUserIds: () => Promise.resolve(new Set(["user-active"])),
    getPushTarget: () => Promise.resolve(null),
    claimReminders: () => Promise.resolve([]),
    upsertDevice: () => Promise.resolve(),
    deleteDevice: () => Promise.resolve(),
    deleteExpiredDevice: () => Promise.resolve(),
    scheduleRetry: () => Promise.resolve(),
    claimTestDevice: () => Promise.resolve(null),
  };

  const handler = createLearningNotificationsHandler({
    client: mockDb,
    isWebReady: true,
    isFcmReady: true,
  });

  // app.bilimyol.uz is allowed in default origins
  const allowedOriginRes = await handler(
    new Request("https://bilimyol.uz/functions/v1/learning-notifications", {
      method: "OPTIONS",
      headers: { Origin: "https://app.bilimyol.uz" },
    }),
  );
  if (
    allowedOriginRes.status !== 204 ||
    allowedOriginRes.headers.get("Access-Control-Allow-Origin") !== "https://app.bilimyol.uz"
  ) {
    throw new Error(`Expected 204 with app.bilimyol.uz CORS header, got ${allowedOriginRes.status}`);
  }

  // Disallowed origin rejected with 403
  const blockedOriginRes = await handler(
    new Request("https://bilimyol.uz/functions/v1/learning-notifications", {
      method: "POST",
      headers: { Origin: "https://evil.example.invalid" },
    }),
  );
  if (blockedOriginRes.status !== 403) {
    throw new Error(`Expected 403 for disallowed origin, got ${blockedOriginRes.status}`);
  }

  // Anonymous via app_metadata.provider rejected with 401
  const anonProviderRes = await handler(
    new Request("https://bilimyol.uz/functions/v1/learning-notifications", {
      method: "POST",
      headers: { Authorization: "Bearer tok-anon-provider", "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "register",
        transport: "fcm",
        token: "fcm:anon-device-token-1234",
        locale: "uz",
      }),
    }),
  );
  if (anonProviderRes.status !== 401) {
    throw new Error(`Expected 401 for anonymous app_metadata provider, got ${anonProviderRes.status}`);
  }

  // Oversized streamed body (>16 KB) without content-length rejected with 413
  let chunksDelivered = 0;
  const oversizedStream = new ReadableStream<Uint8Array>({
    pull(controller) {
      chunksDelivered++;
      if (chunksDelivered > 20) {
        controller.close();
        return;
      }
      controller.enqueue(new Uint8Array(2048).fill(97));
    },
  });
  const oversizedRes = await handler(
    new Request("https://bilimyol.uz/functions/v1/learning-notifications", {
      method: "POST",
      headers: { Authorization: "Bearer tok-active", "Content-Type": "application/json" },
      body: oversizedStream,
    }),
  );
  if (oversizedRes.status !== 413) {
    throw new Error(`Expected 413 for oversized streamed body, got ${oversizedRes.status}`);
  }
  if (chunksDelivered >= 20) {
    throw new Error(`Expected bounded stream cancel before consuming all chunks, got ${chunksDelivered}`);
  }
});
