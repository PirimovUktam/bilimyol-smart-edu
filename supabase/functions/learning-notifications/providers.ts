import webPush from "npm:web-push@3.6.7";
import { importPKCS8, SignJWT } from "npm:jose@6.1.3";

export type WebSubscription = {
  endpoint: string;
  keys: { p256dh: string; auth: string };
};
export type DeviceLocale = "uz" | "ru" | "en";

export type Device = {
  id: string;
  user_id: string;
  transport: "web" | "fcm";
  address: string;
  subscription: WebSubscription | null;
  locale: DeviceLocale;
  refreshed_at: string;
  last_reminder_on: string | null;
};
export type PushMessage = {
  title: string;
  body: string;
  notificationId: string;
  recipient: string;
  kind: "lesson" | "roadmap";
  courseId?: string;
  lessonId?: string;
};

export function webAddress(value: unknown): string | null {
  if (typeof value !== "string" || value.length > 4096) return null;
  try {
    const url = new URL(value);
    if (
      url.protocol !== "https:" || url.username || url.password || url.port ||
      url.hash
    ) return null;
    const host = url.hostname;
    if (
      (host === "fcm.googleapis.com" &&
        url.pathname.startsWith("/fcm/send/")) ||
      (host === "updates.push.services.mozilla.com" &&
        url.pathname.startsWith("/wpush/")) ||
      host === "web.push.apple.com" || host.endsWith(".push.apple.com") ||
      host.endsWith(".notify.windows.com")
    ) return url.href;
  } catch { /* Malformed URL. */ }
  return null;
}

export function readSubscription(value: unknown): WebSubscription | null {
  if (!value || typeof value !== "object") return null;
  const { endpoint, keys } = value as WebSubscription;
  const address = webAddress(endpoint);
  if (
    !address || !keys || typeof keys.p256dh !== "string" ||
    typeof keys.auth !== "string" ||
    !/^[A-Za-z0-9_-]{87}=?$/.test(keys.p256dh) ||
    !/^[A-Za-z0-9_-]{22}(==)?$/.test(keys.auth)
  ) return null;
  return { endpoint: address, keys: { p256dh: keys.p256dh, auth: keys.auth } };
}

export const nativeAddress = (value: unknown) =>
  typeof value === "string" && /^[A-Za-z0-9:_-]{16,4096}$/.test(value)
    ? value
    : null;

const publicKey = Deno.env.get("WEB_PUSH_PUBLIC_KEY");
const privateKey = Deno.env.get("WEB_PUSH_PRIVATE_KEY");
const subject = Deno.env.get("WEB_PUSH_SUBJECT") || "https://bilimyol.uz";
const accountJson = Deno.env.get("FCM_SERVICE_ACCOUNT_JSON");
type ServiceAccount = {
  project_id: string;
  client_email: string;
  private_key: string;
};
const serviceAccount: ServiceAccount | null = (() => {
  try {
    const value = JSON.parse(accountJson ?? "null");
    return value && /^[a-z][a-z0-9-]{4,29}$/.test(value.project_id) &&
        typeof value.client_email === "string" &&
        typeof value.private_key === "string"
      ? value
      : null;
  } catch {
    return null;
  }
})();

export const webReady = Boolean(publicKey && privateKey);
export const fcmReady = Boolean(serviceAccount);
const tokenUrl = "https://oauth2.googleapis.com/token";
let oauth: { token: string; expires: number } | undefined;
let oauthPending: Promise<string> | undefined;
async function googleToken(account: ServiceAccount) {
  if (oauth && oauth.expires > Date.now()) return oauth.token;
  oauthPending ??= (async () => {
    const jwt = await new SignJWT({
      scope: "https://www.googleapis.com/auth/firebase.messaging",
    })
      .setProtectedHeader({ alg: "RS256" }).setIssuer(account.client_email)
      .setAudience(tokenUrl)
      .setIssuedAt().setExpirationTime("55m")
      .sign(await importPKCS8(account.private_key, "RS256"));
    const response = await fetch(tokenUrl, {
      method: "POST",
      body: new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion: jwt,
      }),
      signal: AbortSignal.timeout(9000),
    });
    if (!response.ok) throw new Error("FCM authentication failed");
    const result = await response.json();
    if (typeof result.access_token !== "string") {
      throw new Error("Missing FCM access token");
    }
    oauth = {
      token: result.access_token,
      expires: Date.now() + Math.max(1, result.expires_in - 120) * 1000,
    };
    return oauth.token;
  })().finally(() => {
    oauthPending = undefined;
  });
  return await oauthPending;
}

export type Delivery = "sent" | "expired" | "unavailable" | "retry";

export async function deliver(
  device: Device,
  message: PushMessage,
): Promise<Delivery> {
  if (device.transport === "web") {
    if (!publicKey || !privateKey) return "unavailable";
    const subscription = readSubscription(device.subscription);
    if (!subscription) return "expired";
    const request = webPush.generateRequestDetails(
      subscription,
      JSON.stringify(message),
      {
        TTL: 3600,
        urgency: "normal",
        vapidDetails: { subject, publicKey, privateKey },
      },
    );
    const response = await fetch(request.endpoint, {
      method: request.method,
      headers: request.headers as HeadersInit,
      body: request.body as unknown as BodyInit,
      redirect: "error",
      signal: AbortSignal.timeout(6500),
    });
    return response.ok
      ? "sent"
      : response.status === 404 || response.status === 410
      ? "expired"
      : "retry";
  }

  if (!serviceAccount) return "unavailable";
  const { title, body } = message;
  const data = Object.fromEntries(
    Object.entries(message).filter(([key]) =>
      key !== "title" && key !== "body"
    ),
  );
  const response = await fetch(
    `https://fcm.googleapis.com/v1/projects/${serviceAccount.project_id}/messages:send`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${await googleToken(serviceAccount)}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        message: {
          token: device.address,
          data,
          notification: { title, body },
          android: {
            ttl: "3600s",
            priority: "HIGH",
            notification: {
              channel_id: "learning_notifications",
              tag: "learning-reminder",
            },
          },
          apns: {
            headers: { "apns-collapse-id": "learning-reminder" },
            payload: { aps: { sound: "default" } },
          },
        },
      }),
      signal: AbortSignal.timeout(6500),
    },
  );
  if (response.ok) return "sent";
  const problem = await response.json().catch(() => null);
  return problem?.error?.details?.some((detail: { errorCode?: string }) =>
      detail.errorCode === "UNREGISTERED"
    )
    ? "expired"
    : "retry";
}
