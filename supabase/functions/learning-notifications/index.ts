import { createClient } from "npm:@supabase/supabase-js@2.90.1";
import { timingSafeEqual } from "node:crypto";
import {
  deliver,
  type Delivery,
  type Device,
  type DeviceLocale,
  fcmReady,
  nativeAddress,
  type PushMessage,
  readSubscription,
  webAddress,
  webReady,
} from "./providers.ts";

const table = "learning_push_devices";
const MAX_BODY_BYTES = 16 * 1024;
const allowedOrigins = new Set([
  "https://bilimyol.uz",
  "https://www.bilimyol.uz",
  "https://app.bilimyol.uz",
  "https://bilimyol-smart-edu.vercel.app",
  ...(Deno.env.get("APP_ORIGINS") || Deno.env.get("APP_ORIGIN") || "")
    .split(",")
    .map((origin) => origin.trim().replace(/\/$/, ""))
    .filter(Boolean),
]);

function isLocalSupabaseDevUrl(supabaseUrl?: string | null): boolean {
  if (!supabaseUrl) return false;
  try {
    const parsed = new URL(supabaseUrl);
    if (parsed.protocol !== "http:") return false;
    const host = parsed.hostname.toLowerCase();
    return (
      host === "127.0.0.1" ||
      host === "localhost" ||
      host === "kong" ||
      host === "host.docker.internal" ||
      host.startsWith("supabase_kong_") ||
      !host.includes(".")
    );
  } catch {
    return false;
  }
}

function isLoopbackHttpOrigin(origin?: string | null): boolean {
  if (!origin) return false;
  try {
    const parsed = new URL(origin);
    return (
      parsed.protocol === "http:" &&
      (parsed.hostname === "127.0.0.1" || parsed.hostname === "localhost") &&
      !parsed.username &&
      !parsed.password
    );
  } catch {
    return false;
  }
}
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

export const NOTIFICATION_COPY: Record<
  DeviceLocale,
  { title: string; body: string; test: string }
> = {
  uz: {
    title: "Öquv eslatmasi",
    body: "Bugungi maqsad sari keyingi qadamni qöying.",
    test: "Bu BilimYöl sinov bildirişnomasi.",
  },
  ru: {
    title: "Учебное напоминание",
    body: "Сделайте следующий шаг к сегодняшней цели.",
    test: "Это тестовое уведомление BilimYöl.",
  },
  en: {
    title: "Study reminder",
    body: "Take the next step toward today's goal.",
    test: "This is a BilimYöl test notification.",
  },
};

export function normalizeLocale(value: unknown): DeviceLocale {
  if (value === "ru") return "ru";
  if (value === "en") return "en";
  return "uz";
}

export function buildPushMessage(
  device: Device,
  target: { course_id?: string; lesson_id?: string } | null,
  daily: boolean,
): PushMessage {
  const courseId = target?.course_id && idPattern.test(target.course_id)
    ? target.course_id
    : undefined;
  const lessonId =
    courseId && target?.lesson_id && idPattern.test(target.lesson_id)
      ? target.lesson_id
      : undefined;
  const words = NOTIFICATION_COPY[normalizeLocale(device.locale)];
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

function isDispatcher(value: string | null, secret = dispatcherSecret) {
  if (!value || secret.length < 32) return false;
  const encode = new TextEncoder();
  const actual = encode.encode(value);
  const expected = encode.encode(secret);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

async function readBoundedBody(
  req: Request,
  maxBytes: number,
): Promise<{ text: string } | { tooLarge: true }> {
  const declaredLength = Number(req.headers.get("content-length"));
  if (Number.isFinite(declaredLength) && declaredLength > maxBytes) {
    return { tooLarge: true };
  }
  const reader = req.body?.getReader();
  if (!reader) {
    return { text: "" };
  }
  const decoder = new TextDecoder();
  let text = "";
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

export interface NotificationDbClient {
  getUser(token: string): Promise<{
    user: {
      id: string;
      is_anonymous?: boolean;
      app_metadata?: { provider?: unknown } | null;
    } | null;
    error: unknown;
  }>;
  getAccountStatus(userId: string): Promise<string | null>;
  getActiveUserIds(userIds: string[]): Promise<Set<string>>;
  getPushTarget(
    userId: string,
  ): Promise<{ course_id?: string; lesson_id?: string } | null>;
  claimReminders(web: boolean, fcm: boolean): Promise<Device[]>;
  upsertDevice(row: {
    user_id: string;
    transport: "web" | "fcm";
    address: string;
    subscription: unknown;
    locale: DeviceLocale;
    refreshed_at: string;
  }): Promise<void>;
  deleteDevice(
    userId: string,
    transport: "web" | "fcm",
    address: string,
  ): Promise<void>;
  deleteExpiredDevice(id: string, refreshedAt: string): Promise<void>;
  scheduleRetry(
    device: Device,
    retryAfterIso: string,
  ): Promise<void>;
  claimTestDevice(
    userId: string,
    transport: "web" | "fcm",
    address: string,
    nowIso: string,
    cutoffIso: string,
  ): Promise<Device | null>;
}

function wrapSupabaseClient(client: Database): NotificationDbClient {
  return {
    async getUser(token) {
      const { data: { user }, error } = await client.auth.getUser(token);
      return { user, error };
    },
    async getAccountStatus(userId) {
      const { data, error } = await client
        .from("profiles")
        .select("account_status")
        .eq("id", userId)
        .maybeSingle();
      if (error) throw error;
      return (data as { account_status?: string } | null)?.account_status ?? null;
    },
    async getActiveUserIds(userIds) {
      if (userIds.length === 0) return new Set();
      const { data, error } = await client
        .from("profiles")
        .select("id")
        .in("id", userIds)
        .eq("account_status", "active");
      if (error) throw error;
      return new Set(
        ((data ?? []) as Array<{ id: string }>).map((row) => row.id),
      );
    },
    async getPushTarget(userId) {
      const { data, error } = await client.rpc("learning_push_target", {
        p_user_id: userId,
      }).maybeSingle();
      if (error) throw error;
      return data as { course_id?: string; lesson_id?: string } | null;
    },
    async claimReminders(web, fcm) {
      const { data, error } = await client.rpc(
        "claim_learning_push_reminders",
        {
          p_web: web,
          p_fcm: fcm,
        },
      );
      if (error) throw error;
      return (data ?? []) as Device[];
    },
    async upsertDevice(row) {
      const { error } = await client.from(table).upsert(row, {
        onConflict: "transport,address",
      });
      if (error) {
        // Safe rollout fallback if the function deploys before the 'en' CHECK constraint migration.
        if (
          row.locale === "en" &&
          (error as { code?: string }).code === "23514"
        ) {
          const retry = await client.from(table).upsert(
            { ...row, locale: "uz" },
            { onConflict: "transport,address" },
          );
          if (retry.error) throw retry.error;
          return;
        }
        throw error;
      }
    },
    async deleteDevice(userId, transport, address) {
      const { error } = await client.from(table).delete()
        .eq("user_id", userId)
        .eq("transport", transport)
        .eq("address", address);
      if (error) throw error;
    },
    async deleteExpiredDevice(id, refreshedAt) {
      await client.from(table).delete()
        .eq("id", id)
        .eq("refreshed_at", refreshedAt);
    },
    async scheduleRetry(device, retryAfterIso) {
      await client.from(table).update({
        last_reminder_on: null,
        retry_after: retryAfterIso,
      })
        .eq("id", device.id)
        .eq("user_id", device.user_id)
        .eq("last_reminder_on", device.last_reminder_on);
    },
    async claimTestDevice(userId, transport, address, nowIso, cutoffIso) {
      const { data, error } = await client.from(table).update({
        last_test_at: nowIso,
      })
        .eq("user_id", userId)
        .eq("transport", transport)
        .eq("address", address)
        .or(`last_test_at.is.null,last_test_at.lt.${cutoffIso}`)
        .select()
        .maybeSingle();
      if (error) throw error;
      return (data as Device | null) ?? null;
    },
  };
}

export function createLearningNotificationsHandler(options: {
  client: NotificationDbClient | null;
  deliverFn?: (device: Device, message: PushMessage) => Promise<Delivery>;
  isWebReady?: boolean;
  isFcmReady?: boolean;
  secret?: string;
  origins?: Set<string>;
}) {
  const client = options.client;
  const deliverFn = options.deliverFn ?? deliver;
  const isWebReady = options.isWebReady ?? webReady;
  const isFcmReady = options.isFcmReady ?? fcmReady;
  const secret = options.secret ?? dispatcherSecret;
  const origins = options.origins ?? allowedOrigins;
  const allowLocalDevLoopback = !options.origins;

  async function send(
    dbClient: NotificationDbClient,
    device: Device,
    daily: boolean,
  ): Promise<Delivery> {
    let status: Delivery;
    try {
      const target = await dbClient.getPushTarget(device.user_id);
      status = await deliverFn(device, buildPushMessage(device, target, daily));
    } catch {
      status = "retry";
    }
    if (status === "expired") {
      await dbClient.deleteExpiredDevice(device.id, device.refreshed_at);
    } else if (daily && status !== "sent") {
      await dbClient.scheduleRetry(
        device,
        new Date(Date.now() + 15 * 60_000).toISOString(),
      );
    }
    return status;
  }

  async function dispatch(dbClient: NotificationDbClient) {
    const claimedDevices = await dbClient.claimReminders(isWebReady, isFcmReady);
    const uniqueUserIds = Array.from(
      new Set(claimedDevices.map((d) => d.user_id)),
    );
    const activeUserIds = await dbClient.getActiveUserIds(uniqueUserIds);
    const activeDevices = claimedDevices.filter((d) =>
      activeUserIds.has(d.user_id)
    );
    const skipped = claimedDevices.length - activeDevices.length;

    let sent = 0;
    for (let index = 0; index < activeDevices.length; index += 10) {
      const result = await Promise.all(
        activeDevices.slice(index, index + 10).map((device) =>
          send(dbClient, device, true)
        ),
      );
      sent += result.filter((status) => status === "sent").length;
    }
    return { claimed: claimedDevices.length, sent, skipped };
  }

  return async (req: Request): Promise<Response> => {
    const origin = req.headers.get("Origin")?.replace(/\/$/, "");
    const originAllowed = !origin ||
      origins.has(origin) ||
      (allowLocalDevLoopback &&
        isLocalSupabaseDevUrl(Deno.env.get("SUPABASE_URL")) &&
        isLoopbackHttpOrigin(origin));
    const headers = {
      ...(origin && originAllowed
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
    if (!originAllowed) {
      return reply({ error: "origin_not_allowed" }, 403);
    }
    if (req.method === "OPTIONS") {
      return new Response(null, { status: 204, headers });
    }
    if (req.method !== "POST") return reply({ error: "method_not_allowed" }, 405);
    if (!client) return reply({ error: "unavailable" }, 503);

    try {
      const bodyResult = await readBoundedBody(req, MAX_BODY_BYTES);
      if ("tooLarge" in bodyResult) {
        return reply({ error: "invalid_request" }, 413);
      }
      const input = JSON.parse(bodyResult.text);
      if (!input || typeof input !== "object" || Array.isArray(input)) {
        return reply({ error: "invalid_request" }, 400);
      }
      if (input.action === "dispatch") {
        if (!isDispatcher(req.headers.get("x-dispatch-secret"), secret)) {
          return reply({ error: "unauthorized" }, 401);
        }
        return reply(await dispatch(client));
      }

      const token = req.headers.get("Authorization")?.match(/^Bearer (\S+)$/i)
        ?.[1];
      if (!token) return reply({ error: "unauthorized" }, 401);
      const { user, error: authError } = await client.getUser(token);
      if (
        authError ||
        !user ||
        user.is_anonymous === true ||
        user.app_metadata?.provider === "anonymous"
      ) {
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
        await client.deleteDevice(user.id, transport, address);
        return reply({ ok: true });
      }

      // Deny suspended or inactive accounts from registering devices or sending test notifications.
      const accountStatus = await client.getAccountStatus(user.id);
      if (accountStatus !== "active") {
        return reply({ error: "account_suspended" }, 403);
      }

      if (!(transport === "web" ? isWebReady : isFcmReady)) {
        return reply({ error: "unavailable" }, 503);
      }

      if (input.action === "register") {
        await client.upsertDevice({
          user_id: user.id,
          transport,
          address,
          subscription,
          locale: normalizeLocale(input.locale),
          refreshed_at: new Date().toISOString(),
        });
        return reply({ ok: true });
      }

      if (input.action === "test") {
        const now = Date.now();
        const data = await client.claimTestDevice(
          user.id,
          transport,
          address,
          new Date(now).toISOString(),
          new Date(now - 60_000).toISOString(),
        );
        if (!data) return reply({ error: "not_registered_or_rate_limited" }, 429);
        const status = await send(client, data, false);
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
  };
}

if (import.meta.main) {
  Deno.serve(
    createLearningNotificationsHandler({
      client: db ? wrapSupabaseClient(db) : null,
    }),
  );
}
