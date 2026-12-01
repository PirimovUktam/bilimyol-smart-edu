import { createClient } from "npm:@supabase/supabase-js@2.90.1";
import { timingSafeEqual } from "node:crypto";
import {
  deliver,
  type Delivery,
  type Device,
  fcmReady,
  nativeAddress,
  type PushMessage,
  readSubscription,
  webAddress,
  webReady,
} from "./providers.ts";

const table = "learning_push_devices";
const allowedOrigins = new Set([
  "https://bilimyol.uz",
  "https://www.bilimyol.uz",
  "https://bilimyol-smart-edu.vercel.app",
  ...(Deno.env.get("APP_ORIGINS") || Deno.env.get("APP_ORIGIN") || "").split(
    ",",
  ).map((origin) => origin.trim()),
]);
const baseUrl = Deno.env.get("SUPABASE_URL") ?? "";
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const dispatcherSecret = Deno.env.get("LEARNING_PUSH_DISPATCH_SECRET") ?? "";
const authOptions = {
  persistSession: false,
  autoRefreshToken: false,
  detectSessionInUrl: false,
};
const idPattern = /^[A-Za-z0-9_-]{1,128}$/;
const db = baseUrl && serviceKey
  ? createClient(baseUrl, serviceKey, { auth: authOptions })
  : null;
type Database = NonNullable<typeof db>;

const lang = {
  uz: {
    title: "Öquv eslatmasi",
    body: "Bugungi maqsad sari keyingi qadamni qo‘ying.",
    test: "Bu BilimYöl sinov bildirişnomasi.",
  },
  ru: {
    title: "Учебное напоминание",
    body: "Сделайте следующий шаг к сегодняшней цели.",
    test: "Это тестовое уведомление BilimYöl.",
  },
};

function isDispatcher(value: string | null) {
  if (!value || dispatcherSecret.length < 32) return false;
  const encode = new TextEncoder();
  const actual = encode.encode(value);
  const expected = encode.encode(dispatcherSecret);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

async function targetMessage(
  client: Database,
  device: Device,
  daily: boolean,
): Promise<PushMessage> {
  const { data, error } = await client.rpc("learning_push_target", {
    p_user_id: device.user_id,
  }).maybeSingle();
  if (error) throw error;
  const target = data as { course_id?: string; lesson_id?: string } | null;
  const courseId = target?.course_id && idPattern.test(target.course_id)
    ? target.course_id
    : undefined;
  const lessonId =
    courseId && target?.lesson_id && idPattern.test(target.lesson_id)
      ? target.lesson_id
      : undefined;
  const words = lang[device.locale];
  return {
    title: daily ? words.title : "BilimYöl",
    body: daily ? words.body : words.test,
    notificationId: daily
      ? `reminder-${device.last_reminder_on}`
      : crypto.randomUUID(),
    recipient: device.user_id,
    kind: lessonId ? "lesson" : "roadmap",
    ...(courseId ? { courseId } : {}),
    ...(lessonId ? { lessonId } : {}),
  };
}

async function send(
  client: Database,
  device: Device,
  daily: boolean,
): Promise<Delivery> {
  let status: Delivery;
  try {
    status = await deliver(device, await targetMessage(client, device, daily));
  } catch {
    status = "retry";
  }
  if (status === "expired") {
    await client.from(table).delete().eq("id", device.id).eq(
      "refreshed_at",
      device.refreshed_at,
    );
  } else if (daily && status !== "sent") {
    await client.from(table).update({
      last_reminder_on: null,
      retry_after: new Date(Date.now() + 15 * 60_000).toISOString(),
    }).eq("id", device.id).eq("user_id", device.user_id).eq(
      "last_reminder_on",
      device.last_reminder_on,
    );
  }
  return status;
}

async function dispatch(client: Database) {
  const { data, error } = await client.rpc("claim_learning_push_reminders", {
    p_web: webReady,
    p_fcm: fcmReady,
  });
  if (error) throw error;
  const devices = (data ?? []) as Device[];
  let sent = 0;
  for (let index = 0; index < devices.length; index += 10) {
    const result = await Promise.all(
      devices.slice(index, index + 10).map((device) =>
        send(client, device, true)
      ),
    );
    sent += result.filter((status) => status === "sent").length;
  }
  return { claimed: devices.length, sent };
}

Deno.serve(async (req) => {
  const origin = req.headers.get("Origin");
  const headers = {
    ...(origin && allowedOrigins.has(origin)
      ? { "Access-Control-Allow-Origin": origin }
      : {}),
    "Access-Control-Allow-Headers":
      "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "OPTIONS, POST",
    "Cache-Control": "no-store",
    "Vary": "Origin",
  };
  const reply = (body: Record<string, unknown>, status = 200) =>
    Response.json(body, { status, headers });
  if (origin && !allowedOrigins.has(origin)) {
    return reply({ error: "origin_not_allowed" }, 403);
  }
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers });
  }
  if (req.method !== "POST") return reply({ error: "method_not_allowed" }, 405);
  if (!db) return reply({ error: "unavailable" }, 503);

  try {
    if (Number(req.headers.get("content-length")) > 10_000) {
      return reply({ error: "invalid_request" }, 413);
    }
    const body = await req.text();
    if (body.length > 10_000) return reply({ error: "invalid_request" }, 413);
    const input = JSON.parse(body);
    if (!input || typeof input !== "object") {
      return reply({ error: "invalid_request" }, 400);
    }
    if (input.action === "dispatch") {
      if (!isDispatcher(req.headers.get("x-dispatch-secret"))) {
        return reply({ error: "unauthorized" }, 401);
      }
      return reply(await dispatch(db));
    }

    const token = req.headers.get("Authorization")?.match(/^Bearer (\S+)$/i)
      ?.[1];
    if (!token) return reply({ error: "unauthorized" }, 401);
    const { data: { user }, error: authError } = await db.auth.getUser(token);
    if (authError || !user || user.is_anonymous) {
      return reply({ error: "unauthorized" }, 401);
    }

    const transport = input.transport;
    if (transport !== "web" && transport !== "fcm") {
      return reply({ error: "invalid_transport" }, 400);
    }
    const subscription = transport === "web" && input.action === "register"
      ? readSubscription(input.subscription)
      : null;
    const address = transport === "web"
      ? subscription?.endpoint ?? webAddress(input.endpoint)
      : nativeAddress(input.token);
    if (
      !address ||
      (transport === "web" && input.action === "register" && !subscription)
    ) {
      return reply({ error: "invalid_address" }, 400);
    }

    if (input.action === "unregister") {
      const { error } = await db.from(table).delete().eq("user_id", user.id).eq(
        "transport",
        transport,
      ).eq("address", address);
      if (error) throw error;
      return reply({ ok: true });
    }
    if (!(transport === "web" ? webReady : fcmReady)) {
      return reply({ error: "unavailable" }, 503);
    }

    if (input.action === "register") {
      const { error } = await db.from(table).upsert({
        user_id: user.id,
        transport,
        address,
        subscription,
        locale: input.locale === "ru" ? "ru" : "uz",
        refreshed_at: new Date().toISOString(),
      }, { onConflict: "transport,address" });
      if (error) throw error;
      return reply({ ok: true });
    }

    if (input.action === "test") {
      const { data, error } = await db.from(table).update({
        last_test_at: new Date().toISOString(),
      })
        .eq("user_id", user.id).eq("transport", transport).eq(
          "address",
          address,
        )
        .or(
          `last_test_at.is.null,last_test_at.lt.${
            new Date(Date.now() - 60_000).toISOString()
          }`,
        )
        .select().maybeSingle();
      if (error) throw error;
      if (!data) return reply({ error: "not_registered_or_rate_limited" }, 429);
      const status = await send(db, data as Device, false);
      return status === "sent"
        ? reply({ ok: true })
        : reply({ error: status }, status === "expired" ? 410 : 503);
    }
    return reply({ error: "invalid_action" }, 400);
  } catch (error) {
    if (error instanceof SyntaxError) {
      return reply({ error: "invalid_request" }, 400);
    }
    console.error("Learning notification request failed");
    return reply({ error: "unavailable" }, 503);
  }
});
