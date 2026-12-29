import {
  createDeleteAccountHandler,
  type DeleteAccountAdminClient,
  type DeleteAccountUser,
} from "./index.ts";

function assertEquals(actual: unknown, expected: unknown) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a !== e) {
    throw new Error(`Expected ${e}, got ${a}`);
  }
}

function makeClient(overrides: Partial<DeleteAccountAdminClient> = {}) {
  const deletedUserIds: string[] = [];
  const client: DeleteAccountAdminClient = {
    async getUser(token) {
      if (token === "valid-jwt") {
        return { user: { id: "user-123" }, error: null };
      }
      if (token === "anon-jwt") {
        return {
          user: { id: "anon-1", is_anonymous: true } as DeleteAccountUser,
          error: null,
        };
      }
      if (token === "anon-provider-jwt") {
        return {
          user: {
            id: "anon-2",
            app_metadata: { provider: "anonymous" },
          } as DeleteAccountUser,
          error: null,
        };
      }
      return { user: null, error: new Error("invalid jwt") };
    },
    async getUserRole() {
      return "student";
    },
    async countOtherActiveSuperAdmins() {
      return 1;
    },
    async deleteUser(userId) {
      deletedUserIds.push(userId);
      return { error: null };
    },
    ...overrides,
  };
  return { client, deletedUserIds };
}

const allowedOrigins = new Set([
  "https://bilimyol.uz",
  "https://www.bilimyol.uz",
  "https://bilimyol-smart-edu.vercel.app",
]);

Deno.test("handles CORS preflight for allowed origin and rejects disallowed origin", async () => {
  const { client } = makeClient();
  const handler = createDeleteAccountHandler({ client, allowedOrigins });

  const preflight = await handler(
    new Request("https://example.supabase.co/functions/v1/delete-account", {
      method: "OPTIONS",
      headers: { Origin: "https://bilimyol.uz" },
    }),
  );
  assertEquals(preflight.status, 204);
  assertEquals(
    preflight.headers.get("Access-Control-Allow-Origin"),
    "https://bilimyol.uz",
  );

  const blocked = await handler(
    new Request("https://example.supabase.co/functions/v1/delete-account", {
      method: "POST",
      headers: {
        Origin: "https://evil.example",
        Authorization: "Bearer valid-jwt",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ confirm: true }),
    }),
  );
  assertEquals(blocked.status, 403);
  assertEquals(blocked.headers.get("Access-Control-Allow-Origin"), null);
  assertEquals(await blocked.json(), { error: "origin_not_allowed" });
});

Deno.test("rejects non-POST methods with 405", async () => {
  const { client } = makeClient();
  const handler = createDeleteAccountHandler({ client, allowedOrigins });

  const res = await handler(
    new Request("https://example.supabase.co/functions/v1/delete-account", {
      method: "DELETE",
      headers: { Authorization: "Bearer valid-jwt" },
    }),
  );
  assertEquals(res.status, 405);
  assertEquals(await res.json(), { error: "method_not_allowed" });
});

Deno.test("rejects missing, invalid, and anonymous JWT callers with 401", async () => {
  const { client, deletedUserIds } = makeClient();
  const handler = createDeleteAccountHandler({ client, allowedOrigins });

  for (
    const authHeader of [
      undefined,
      "Bearer bad-jwt",
      "Bearer anon-jwt",
      "Bearer anon-provider-jwt",
    ]
  ) {
    const res = await handler(
      new Request("https://example.supabase.co/functions/v1/delete-account", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          ...(authHeader ? { Authorization: authHeader } : {}),
        },
        body: JSON.stringify({ confirm: true }),
      }),
    );
    assertEquals(res.status, 401);
    assertEquals(await res.json(), { error: "unauthorized" });
  }

  // Invalid JWT with malformed/missing confirmation still returns 401 before body validation
  const badAuthBadBody = await handler(
    new Request("https://example.supabase.co/functions/v1/delete-account", {
      method: "POST",
      headers: {
        Authorization: "Bearer bad-jwt",
        "Content-Type": "application/json",
      },
      body: "not-json",
    }),
  );
  assertEquals(badAuthBadBody.status, 401);
  assertEquals(await badAuthBadBody.json(), { error: "unauthorized" });
  assertEquals(deletedUserIds.length, 0);
});

Deno.test("requires explicit { confirm: true } in POST JSON body", async () => {
  const { client, deletedUserIds } = makeClient();
  const handler = createDeleteAccountHandler({ client, allowedOrigins });

  for (const body of ["", "not-json", "[]", "{}", '{"confirm":false}', '{"confirm":"true"}']) {
    const res = await handler(
      new Request("https://example.supabase.co/functions/v1/delete-account", {
        method: "POST",
        headers: {
          Authorization: "Bearer valid-jwt",
          "Content-Type": "application/json",
        },
        body,
      }),
    );
    assertEquals(res.status, 400);
    assertEquals(await res.json(), { error: "confirmation_required" });
  }
  assertEquals(deletedUserIds.length, 0);
});

Deno.test("deletes only the JWT-authenticated user and ignores body userId", async () => {
  const { client, deletedUserIds } = makeClient();
  const handler = createDeleteAccountHandler({ client, allowedOrigins });

  const res = await handler(
    new Request("https://example.supabase.co/functions/v1/delete-account", {
      method: "POST",
      headers: {
        Origin: "https://bilimyol.uz",
        Authorization: "Bearer valid-jwt",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ confirm: true, userId: "victim-999", user_id: "victim-888" }),
    }),
  );
  assertEquals(res.status, 200);
  assertEquals(res.headers.get("Cache-Control"), "no-store");
  assertEquals(await res.json(), { ok: true, deleted: true });
  assertEquals(deletedUserIds, ["user-123"]);
});

Deno.test("allows native mobile requests without Origin header", async () => {
  const { client, deletedUserIds } = makeClient();
  const handler = createDeleteAccountHandler({ client, allowedOrigins });

  const res = await handler(
    new Request("https://example.supabase.co/functions/v1/delete-account", {
      method: "POST",
      headers: {
        Authorization: "Bearer valid-jwt",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ confirm: true }),
    }),
  );
  assertEquals(res.status, 200);
  assertEquals(deletedUserIds, ["user-123"]);
});

Deno.test("protects the last active super_admin from self-deletion", async () => {
  const { client, deletedUserIds } = makeClient({
    async getUserRole() {
      return "super_admin";
    },
    async countOtherActiveSuperAdmins() {
      return 0;
    },
  });
  const handler = createDeleteAccountHandler({ client, allowedOrigins });

  const res = await handler(
    new Request("https://example.supabase.co/functions/v1/delete-account", {
      method: "POST",
      headers: {
        Authorization: "Bearer valid-jwt",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ confirm: true }),
    }),
  );
  assertEquals(res.status, 409);
  assertEquals(await res.json(), { error: "last_super_admin_protected" });
  assertEquals(deletedUserIds.length, 0);

  const multiAdmin = makeClient({
    async getUserRole() {
      return "super_admin";
    },
    async countOtherActiveSuperAdmins() {
      return 1;
    },
  });
  const allowedRes = await createDeleteAccountHandler({
    client: multiAdmin.client,
    allowedOrigins,
  })(
    new Request("https://example.supabase.co/functions/v1/delete-account", {
      method: "POST",
      headers: {
        Authorization: "Bearer valid-jwt",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ confirm: true }),
    }),
  );
  assertEquals(allowedRes.status, 200);
  assertEquals(multiAdmin.deletedUserIds, ["user-123"]);
});

Deno.test("returns 500 without leaking internal error details when admin deleteUser fails", async () => {
  const { client } = makeClient({
    async deleteUser() {
      return { error: new Error("sensitive db detail user@secret.uz") };
    },
  });
  const handler = createDeleteAccountHandler({ client, allowedOrigins });

  const res = await handler(
    new Request("https://example.supabase.co/functions/v1/delete-account", {
      method: "POST",
      headers: {
        Authorization: "Bearer valid-jwt",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ confirm: true }),
    }),
  );
  assertEquals(res.status, 500);
  assertEquals(await res.json(), { error: "deletion_failed" });
});

Deno.test("rejects oversized payloads with 413 and unconfigured backend with 503", async () => {
  const { client } = makeClient();
  const handler = createDeleteAccountHandler({ client, allowedOrigins });

  const oversized = await handler(
    new Request("https://example.supabase.co/functions/v1/delete-account", {
      method: "POST",
      headers: {
        Authorization: "Bearer valid-jwt",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ confirm: true, pad: "x".repeat(5000) }),
    }),
  );
  assertEquals(oversized.status, 413);

  // Streamed chunked body without Content-Length aborts early at > 4 KB
  let chunksPulled = 0;
  const streamedBody = new ReadableStream<Uint8Array>({
    pull(controller) {
      chunksPulled += 1;
      controller.enqueue(new Uint8Array(2048).fill(65));
      if (chunksPulled >= 20) controller.close();
    },
  });
  const streamedOversized = await handler(
    new Request("https://example.supabase.co/functions/v1/delete-account", {
      method: "POST",
      headers: {
        Authorization: "Bearer valid-jwt",
        "Content-Type": "application/json",
      },
      body: streamedBody,
    }),
  );
  assertEquals(streamedOversized.status, 413);
  if (chunksPulled >= 10) {
    throw new Error(`Expected early stream cancel, pulled ${chunksPulled} chunks`);
  }

  const unavailableHandler = createDeleteAccountHandler({
    client: null,
    allowedOrigins,
  });
  const unavailable = await unavailableHandler(
    new Request("https://example.supabase.co/functions/v1/delete-account", {
      method: "POST",
      headers: {
        Authorization: "Bearer valid-jwt",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ confirm: true }),
    }),
  );
  assertEquals(unavailable.status, 503);
});
