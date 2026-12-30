import { createClient } from "npm:@supabase/supabase-js@2";

const DEFAULT_ORIGINS = [
  "https://bilimyol.uz",
  "https://www.bilimyol.uz",
  "https://app.bilimyol.uz",
  "https://bilimyol-smart-edu.vercel.app",
];

function buildAllowedOrigins(envOrigins?: string): Set<string> {
  const extra = (
    envOrigins ??
    Deno.env.get("APP_ORIGINS") ??
    Deno.env.get("APP_ORIGIN") ??
    ""
  )
    .split(",")
    .map((origin) => origin.trim().replace(/\/$/, ""))
    .filter(Boolean);
  return new Set([...DEFAULT_ORIGINS, ...extra]);
}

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

const MAX_BODY_BYTES = 4096;
const authOptions = {
  persistSession: false,
  autoRefreshToken: false,
  detectSessionInUrl: false,
};

export interface DeleteAccountUser {
  id: string;
  is_anonymous?: boolean;
  app_metadata?: { provider?: unknown } | null;
}

function isAnonymousUser(user: DeleteAccountUser): boolean {
  return user.is_anonymous === true || user.app_metadata?.provider === "anonymous";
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

export interface DeleteAccountAdminClient {
  getUser(token: string): Promise<{
    user: DeleteAccountUser | null;
    error: unknown;
  }>;
  getUserRole(userId: string): Promise<string | null>;
  countOtherActiveSuperAdmins(userId: string): Promise<number>;
  deleteUser(userId: string): Promise<{ error: unknown }>;
}

function createSupabaseAdminClient(): DeleteAccountAdminClient | null {
  const baseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  if (!baseUrl || !serviceKey) return null;

  const client = createClient(baseUrl, serviceKey, { auth: authOptions });
  return {
    async getUser(token) {
      const { data: { user }, error } = await client.auth.getUser(token);
      return {
        user: user
          ? {
            id: user.id,
            is_anonymous: user.is_anonymous,
            app_metadata: user.app_metadata,
          }
          : null,
        error,
      };
    },
    async getUserRole(userId) {
      const { data, error } = await client
        .from("profiles")
        .select("role")
        .eq("id", userId)
        .maybeSingle();
      if (error) throw error;
      return (data as { role?: string } | null)?.role ?? null;
    },
    async countOtherActiveSuperAdmins(userId) {
      const { count, error } = await client
        .from("profiles")
        .select("id", { count: "exact", head: true })
        .eq("role", "super_admin")
        .eq("account_status", "active")
        .neq("id", userId);
      if (error) throw error;
      return count ?? 0;
    },
    async deleteUser(userId) {
      const { error } = await client.auth.admin.deleteUser(userId);
      return { error };
    },
  };
}

export interface DeleteAccountHandlerOptions {
  client: DeleteAccountAdminClient | null;
  allowedOrigins?: Set<string>;
}

export function createDeleteAccountHandler(
  options: DeleteAccountHandlerOptions,
) {
  const { client } = options;
  const origins = options.allowedOrigins ?? buildAllowedOrigins();
  const allowLocalDevLoopback = !options.allowedOrigins;

  return async (req: Request): Promise<Response> => {
    const origin = req.headers.get("Origin")?.replace(/\/$/, "");
    const originAllowed = !origin ||
      origins.has(origin) ||
      (allowLocalDevLoopback &&
        isLocalSupabaseDevUrl(Deno.env.get("SUPABASE_URL")) &&
        isLoopbackHttpOrigin(origin));
    const headers: Record<string, string> = {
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
    if (req.method !== "POST") {
      return reply({ error: "method_not_allowed" }, 405);
    }
    if (!client) {
      return reply({ error: "unavailable" }, 503);
    }

    const token = req.headers.get("Authorization")?.match(/^Bearer (\S+)$/i)
      ?.[1];
    if (!token) {
      return reply({ error: "unauthorized" }, 401);
    }

    try {
      const { user, error: authError } = await client.getUser(token);
      if (authError || !user || !user.id || isAnonymousUser(user)) {
        return reply({ error: "unauthorized" }, 401);
      }

      const bodyResult = await readBoundedBody(req, MAX_BODY_BYTES);
      if ("tooLarge" in bodyResult) {
        return reply({ error: "payload_too_large" }, 413);
      }

      let payload: unknown;
      try {
        payload = JSON.parse(bodyResult.text);
      } catch {
        return reply({ error: "confirmation_required" }, 400);
      }

      if (
        !payload ||
        typeof payload !== "object" ||
        Array.isArray(payload) ||
        (payload as Record<string, unknown>).confirm !== true
      ) {
        return reply({ error: "confirmation_required" }, 400);
      }

      const role = await client.getUserRole(user.id);
      if (role === "super_admin") {
        const remaining = await client.countOtherActiveSuperAdmins(user.id);
        if (remaining <= 0) {
          return reply({ error: "last_super_admin_protected" }, 409);
        }
      }

      const { error: deleteError } = await client.deleteUser(user.id);
      if (deleteError) {
        console.error("Account deletion failed");
        return reply({ error: "deletion_failed" }, 500);
      }

      return reply({ ok: true, deleted: true }, 200);
    } catch {
      console.error("Account deletion request failed");
      return reply({ error: "deletion_failed" }, 500);
    }
  };
}

if (import.meta.main) {
  Deno.serve(
    createDeleteAccountHandler({
      client: createSupabaseAdminClient(),
    }),
  );
}
