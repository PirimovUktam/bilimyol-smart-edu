import {
  buildProviderChain,
  getAllowedOrigins,
  handleTutorRequest,
  MAX_UPSTREAM_RESPONSE_BYTES,
  normalizeHttpsBaseUrl,
  readBoundedUpstreamJson,
  resetSupabaseClientCacheForTests,
} from "./index.ts";

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(`ASSERT FAILED: ${msg}`);
}

function assertEquals<T>(actual: T, expected: T, msg = "Assertion failed"): void {
  if (actual !== expected) {
    throw new Error(`${msg}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
}

function createMockEnv(vars: Record<string, string | undefined>): () => void {
  const keys = [
    "SUPABASE_URL",
    "SUPABASE_SERVICE_ROLE_KEY",
    "SUPABASE_ANON_KEY",
    "GEMINI_API_KEY",
    "GEMINI_MODEL",
    "AI_API_KEY",
    "AI_BASE_URL",
    "AI_MODEL",
    "OPENCODE_API_KEY",
    "OPENCODE_BASE_URL",
    "OPENCODE_MODEL",
    "APP_ORIGINS",
    "APP_ORIGIN",
    "APP_ENV",
    "ENVIRONMENT",
    "ALLOW_OPENCODE_FALLBACK",
  ];
  const prev = new Map<string, string | undefined>();
  for (const k of keys) {
    prev.set(k, Deno.env.get(k));
    Deno.env.delete(k);
  }
  const defaults: Record<string, string> = {
    SUPABASE_URL: "https://mock-supabase.local",
    SUPABASE_SERVICE_ROLE_KEY: "service-role-test-token",
    SUPABASE_ANON_KEY: "anon-test-token",
  };
  for (const [k, v] of Object.entries({ ...defaults, ...vars })) {
    if (v !== undefined && v !== "") Deno.env.set(k, v);
  }
  return () => {
    for (const k of keys) {
      const old = prev.get(k);
      if (old === undefined) Deno.env.delete(k);
      else Deno.env.set(k, old);
    }
  };
}

function installBaseSupabaseMockFetch(options: {
  onUpstreamFetch: (url: string, init?: RequestInit) => Promise<Response> | Response;
  onCacheQuery?: () => Promise<Response> | Response;
}): { restore: () => void; authCalls: () => number; upstreamCalls: () => number } {
  const originalFetch = globalThis.fetch;
  let authCalls = 0;
  let upstreamCalls = 0;

  globalThis.fetch = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const reqUrl = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    const url = new URL(reqUrl);

    if (url.origin === "https://mock-supabase.local") {
      if (url.pathname === "/auth/v1/user") {
        authCalls += 1;
        const authHeader = new Headers(init?.headers).get("Authorization") ?? "";
        const token = authHeader.replace(/^Bearer\s+/i, "");
        if (token === "bad-token" || !token) {
          return new Response(JSON.stringify({ message: "Unauthorized" }), { status: 401 });
        }
        return new Response(
          JSON.stringify({ id: "00000000-0000-0000-0000-000000000991", email: "learner@example.invalid" }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }

      if (
        url.pathname.startsWith("/rest/v1/generated_lessons") &&
        (init?.method ?? "GET").toUpperCase() === "GET" &&
        options.onCacheQuery
      ) {
        return await options.onCacheQuery();
      }

      if (url.pathname.startsWith("/rest/v1/rpc/consume_tutor_quota")) {
        return new Response(
          JSON.stringify({
            allowed: true,
            reason: "ok",
            retry_after_seconds: 0,
            reset_at: new Date(Date.now() + 60_000).toISOString(),
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }

      if (url.pathname.startsWith("/rest/v1/rpc/release_tutor_quota_slot")) {
        return new Response(JSON.stringify({ released: true }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }

      if (url.pathname.startsWith("/rest/v1/rpc/log_ai_tutor_event")) {
        return new Response(JSON.stringify({ logged: true }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }

      if (url.pathname.startsWith("/rest/v1/")) {
        const table = url.pathname.replace("/rest/v1/", "");
        const accept = new Headers(init?.headers).get("Accept") ?? "";
        const wantsObject = accept.includes("application/vnd.pgrst.object+json");
        let rows: Record<string, unknown>[] = [];
        if (table === "courses") {
          rows = [{ id: "course_it", title: "IT & Kodlash", is_active: true, is_archived: false }];
        } else if (table === "skills") {
          rows = [{ id: "skill_it_python", course_id: "course_it", name: "Python", is_archived: false }];
        } else if (table === "learner_profiles") {
          rows = [{
            user_id: "00000000-0000-0000-0000-000000000991",
            selected_course_id: "course_it",
            goal: "mastery",
            initial_level: "beginner",
            course_levels: { course_it: "beginner" },
            placement_cefr_by_course: {},
          }];
        }
        if (wantsObject) {
          if (rows.length === 0) {
            return new Response(
              JSON.stringify({ code: "PGRST116", details: "0 rows", message: "0 rows" }),
              { status: 406, headers: { "Content-Type": "application/json" } },
            );
          }
          return new Response(JSON.stringify(rows[0]), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        }
        return new Response(JSON.stringify(rows), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
    }

    upstreamCalls += 1;
    return await options.onUpstreamFetch(reqUrl, init);
  };

  return {
    restore: () => {
      globalThis.fetch = originalFetch;
    },
    authCalls: () => authCalls,
    upstreamCalls: () => upstreamCalls,
  };
}

Deno.test("W6-B3 FIX-P2-25: default APP_ORIGINS removes reclaimable .vercel.app slug while preserving bilimyol.uz and explicit APP_ORIGINS override", async () => {
  resetSupabaseClientCacheForTests();
  const restoreEnv = createMockEnv({
    APP_ENV: "production",
    GEMINI_API_KEY: "gemini-prod-key",
  });
  const mock = installBaseSupabaseMockFetch({
    onUpstreamFetch: () =>
      new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: JSON.stringify({ answer: "Salom!" }) }] } }],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
  });

  try {
    const allowed = getAllowedOrigins();
    assert(allowed.has("https://bilimyol.uz"), "https://bilimyol.uz must be allowed");
    assert(allowed.has("https://www.bilimyol.uz"), "https://www.bilimyol.uz must be allowed");
    assert(!allowed.has("https://bilimyol-smart-edu.vercel.app"), "reclaimable .vercel.app slug must NOT be in default origins");
    assert(!allowed.has("http://localhost:5173"), "localhost must NOT be allowed in production mode");

    // Pre-auth 403 rejection on reclaimable .vercel.app origin must emit stdout-only logAudit (0 DB calls)
    const loggedLines: string[] = [];
    const origConsoleLog = console.log;
    console.log = (...args: unknown[]) => {
      loggedLines.push(args.map((a) => String(a)).join(" "));
    };
    let vercelRes: Response;
    try {
      const vercelReq = new Request("https://mock-supabase.local/functions/v1/yolchi-tutor", {
        method: "POST",
        headers: {
          Origin: "https://bilimyol-smart-edu.vercel.app",
          Authorization: "Bearer valid-user-token",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ action: "askTutor", courseId: "course_it", message: "Python nima?" }),
      });
      vercelRes = await handleTutorRequest(vercelReq);
    } finally {
      console.log = origConsoleLog;
    }
    assertEquals(vercelRes.status, 403, "Default allowlist must reject .vercel.app slug with 403");
    assertEquals(vercelRes.headers.get("Access-Control-Allow-Origin"), null, "Must omit ACAO on rejected .vercel.app origin");
    assertEquals(mock.authCalls(), 0, "Rejected Origin must fail before auth/quota/LLM");
    assertEquals(mock.upstreamCalls(), 0, "Rejected Origin must emit 0 upstream calls");
    assert(
      loggedLines.some((line) => line.includes("[Yo‘lchi AI Audit]") && line.includes("status=403") && line.includes("err=forbidden")),
      "Non-OPTIONS disallowed Origin 403 must emit stdout-only logAudit entry",
    );

    // Disallowed OPTIONS preflight returns 403 without spamming stdout audit logs
    const optionsLogs: string[] = [];
    console.log = (...args: unknown[]) => {
      optionsLogs.push(args.map((a) => String(a)).join(" "));
    };
    try {
      const badOptionsRes = await handleTutorRequest(
        new Request("https://mock-supabase.local/functions/v1/yolchi-tutor", {
          method: "OPTIONS",
          headers: { Origin: "https://evil.example" },
        }),
      );
      assertEquals(badOptionsRes.status, 403, "Disallowed Origin OPTIONS preflight must return 403");
    } finally {
      console.log = origConsoleLog;
    }
    assertEquals(optionsLogs.length, 0, "Disallowed OPTIONS preflight must not emit audit log spam");

    // Canonical production origin succeeds
    const prodReq = new Request("https://mock-supabase.local/functions/v1/yolchi-tutor", {
      method: "POST",
      headers: {
        Origin: "https://bilimyol.uz",
        Authorization: "Bearer valid-user-token",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ action: "askTutor", courseId: "course_it", message: "Python nima?" }),
    });
    const prodRes = await handleTutorRequest(prodReq);
    assertEquals(prodRes.status, 200, "Canonical https://bilimyol.uz origin must succeed");
    assertEquals(prodRes.headers.get("Access-Control-Allow-Origin"), "https://bilimyol.uz");

    // Explicit APP_ORIGINS env override still works for authorized preview deployments
    Deno.env.set("APP_ORIGINS", "https://preview-authorized.bilimyol.uz");
    assert(getAllowedOrigins().has("https://preview-authorized.bilimyol.uz"), "Explicit APP_ORIGINS override must be honored");
  } finally {
    mock.restore();
    restoreEnv();
    resetSupabaseClientCacheForTests();
  }
});

Deno.test("W6-B3 FIX-P2-25: bounded upstream JSON reader rejects oversized Content-Length and chunked streaming bombs (> 512 KiB) cleanly", async () => {
  resetSupabaseClientCacheForTests();

  // Direct unit boundaries on readBoundedUpstreamJson: exact 512 KiB passes, 512 KiB + 1 fails
  const padLen = MAX_UPSTREAM_RESPONSE_BYTES - 16;
  const exactBoundaryJson = JSON.stringify({ ok: "x".repeat(padLen) });
  assert(new TextEncoder().encode(exactBoundaryJson).byteLength <= MAX_UPSTREAM_RESPONSE_BYTES, "boundary fixture fits <= 512 KiB");
  const parsedExact = await readBoundedUpstreamJson(
    new Response(exactBoundaryJson, { headers: { "Content-Type": "application/json" } }),
  ) as { ok?: string };
  assertEquals(parsedExact.ok?.length, padLen);

  let overLimitCaught = false;
  try {
    const oversizedJson = JSON.stringify({ ok: "x".repeat(MAX_UPSTREAM_RESPONSE_BYTES + 32) });
    await readBoundedUpstreamJson(
      new Response(oversizedJson, {
        headers: {
          "Content-Type": "application/json",
          "Content-Length": String(new TextEncoder().encode(oversizedJson).byteLength),
        },
      }),
    );
  } catch (err) {
    overLimitCaught = err instanceof RangeError;
  }
  assertEquals(overLimitCaught, true, "Oversized Content-Length must throw RangeError before JSON.parse");

  const restoreEnv = createMockEnv({
    GEMINI_API_KEY: "gemini-test-key",
  });

  let streamCancelled = false;
  let chunksEmitted = 0;
  let mode: "content-length-bomb" | "chunked-stream-bomb" | "valid-boundary" = "content-length-bomb";

  const mock = installBaseSupabaseMockFetch({
    onUpstreamFetch: () => {
      if (mode === "content-length-bomb") {
        const hugePayload = JSON.stringify({
          candidates: [{ content: { parts: [{ text: JSON.stringify({ answer: "B".repeat(MAX_UPSTREAM_RESPONSE_BYTES + 64) }) }] } }],
        });
        return new Response(hugePayload, {
          status: 200,
          headers: {
            "Content-Type": "application/json",
            "Content-Length": String(new TextEncoder().encode(hugePayload).byteLength),
          },
        });
      }

      if (mode === "chunked-stream-bomb") {
        const chunk = new Uint8Array(128 * 1024).fill(65); // 128 KiB 'A'
        chunksEmitted = 0;
        const stream = new ReadableStream<Uint8Array>({
          pull(controller) {
            chunksEmitted += 1;
            if (chunksEmitted <= 8) {
              // 8 * 128 KiB = 1 MiB (> 512 KiB limit; must cancel on chunk #5 = 640 KiB!)
              controller.enqueue(chunk);
            } else {
              controller.close();
            }
          },
          cancel() {
            streamCancelled = true;
          },
        });
        return new Response(stream, {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }

      const validPayload = JSON.stringify({
        candidates: [{ content: { parts: [{ text: JSON.stringify({ answer: "Normal chegaralangan javob." }) }] } }],
      });
      return new Response(validPayload, {
        status: 200,
        headers: {
          "Content-Type": "application/json",
          "Content-Length": String(new TextEncoder().encode(validPayload).byteLength),
        },
      });
    },
  });

  try {
    // 1. Oversized Content-Length (> 512 KiB) on generate_lesson -> falls back cleanly (200 deterministic-fallback)
    //    and on askTutor -> fails closed with 503 invalid_output instead of parsing >512 KiB into memory
    mode = "content-length-bomb";
    const res1 = await handleTutorRequest(
      new Request("https://mock-supabase.local/functions/v1/yolchi-tutor", {
        method: "POST",
        headers: {
          Authorization: "Bearer valid-user-token",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          action: "generate_lesson",
          courseId: "course_it",
          skillId: "skill_it_python",
          language: "uz",
        }),
      }),
    );
    assertEquals(res1.status, 200);
    const body1 = await res1.json();
    assertEquals(body1.isDeterministicFallback, true, "Oversized Content-Length upstream response must fall back");
    assertEquals(body1.provider, "deterministic-fallback");

    const askOversized = await handleTutorRequest(
      new Request("https://mock-supabase.local/functions/v1/yolchi-tutor", {
        method: "POST",
        headers: {
          Authorization: "Bearer valid-user-token",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ action: "askTutor", courseId: "course_it", message: "HTML teglari haqida ayt" }),
      }),
    );
    assertEquals(askOversized.status, 503, "askTutor must reject >512 KiB upstream JSON instead of returning 200");

    // 2. Chunked stream bomb (> 512 KiB without Content-Length) -> cancels stream mid-read and falls back
    mode = "chunked-stream-bomb";
    streamCancelled = false;
    const res2 = await handleTutorRequest(
      new Request("https://mock-supabase.local/functions/v1/yolchi-tutor", {
        method: "POST",
        headers: {
          Authorization: "Bearer valid-user-token",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          action: "generate_lesson",
          courseId: "course_it",
          skillId: "skill_it_python",
          language: "uz",
        }),
      }),
    );
    assertEquals(res2.status, 200);
    const body2 = await res2.json();
    assertEquals(body2.isDeterministicFallback, true, "Chunked >512 KiB stream bomb must fall back safely");
    assertEquals(streamCancelled, true, "Bounded reader must cancel upstream ReadableStream once byte cap is exceeded");
    assert(chunksEmitted <= 6, `Bounded reader must abort mid-stream without draining all 8 chunks (read ${chunksEmitted})`);

    // 3. Valid normal response within byte cap -> succeeds
    mode = "valid-boundary";
    const res3 = await handleTutorRequest(
      new Request("https://mock-supabase.local/functions/v1/yolchi-tutor", {
        method: "POST",
        headers: {
          Authorization: "Bearer valid-user-token",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ action: "askTutor", courseId: "course_it", message: "Python o‘zgaruvchilari" }),
      }),
    );
    assertEquals(res3.status, 200);
    const body3 = await res3.json();
    assertEquals(body3.isDeterministicFallback, false);
    assertEquals(body3.provider, "gemini");
    assertEquals(body3.answer, "Normal chegaralangan javob.");
  } finally {
    mock.restore();
    restoreEnv();
    resetSupabaseClientCacheForTests();
  }
});

Deno.test("W6-B3 FIX-P2-25: provider https:// enforcement and redacted cache error logging never leak secrets", async () => {
  resetSupabaseClientCacheForTests();
  const secretDiag = "SENSITIVE_DB_CONN_SECRET_TOKEN_98765";
  const restoreEnv = createMockEnv({
    AI_API_KEY: "ai-secret-key",
    AI_BASE_URL: "http://cleartext-provider.example/v1",
    OPENCODE_API_KEY: "oc-secret-key",
    OPENCODE_BASE_URL: "http://cleartext-opencode.example/v1",
  });

  const capturedLogs: string[] = [];
  const origWarn = console.warn;
  const origError = console.error;
  console.warn = (...args: unknown[]) => capturedLogs.push(args.map(String).join(" "));
  console.error = (...args: unknown[]) => capturedLogs.push(args.map(String).join(" "));

  try {
    assertEquals(normalizeHttpsBaseUrl("http://cleartext-provider.example/v1"), null);
    assertEquals(buildProviderChain().length, 0, "Cleartext http:// AI_BASE_URL & OPENCODE_BASE_URL must be rejected");

    // Now configure a valid HTTPS provider so cache lookup executes and returns a PostgREST error containing secretDiag
    Deno.env.set("GEMINI_API_KEY", "gemini-valid-key");
    const mock = installBaseSupabaseMockFetch({
      onCacheQuery: () =>
        new Response(
          JSON.stringify({
            code: "XX000",
            details: secretDiag,
            message: `PostgREST cache failure: ${secretDiag}`,
          }),
          { status: 500, headers: { "Content-Type": "application/json" } },
        ),
      onUpstreamFetch: () =>
        new Response(
          JSON.stringify({
            candidates: [
              {
                content: {
                  parts: [
                    {
                      text: JSON.stringify({
                        title: "Python asoslari",
                        steps: [
                          { id: "step_1", stepNumber: 1, type: "concept", title: "1-qadam", content: "Python o‘zgaruvchisi qiymat saqlaydi." },
                          { id: "step_2", stepNumber: 2, type: "visual_example", title: "2-qadam", content: "x = 5 deb yozamiz." },
                          { id: "step_3", stepNumber: 3, type: "interactive_question", title: "3-qadam", content: "print(x) ekranga 5 chiqaradi." },
                        ],
                        questions: [
                          {
                            id: "q1",
                            text: "x = 5; print(x) nimani chiqaradi?",
                            options: ["5", "x", "0", "Xato"],
                            correctIndex: 0,
                            explanation: "x ning qiymati 5.",
                          },
                          {
                            id: "q2",
                            text: "y = 2 + 3; print(y) nimani chiqaradi?",
                            options: ["5", "23", "2", "3"],
                            correctIndex: 0,
                            explanation: "2 + 3 = 5.",
                          },
                          {
                            id: "q3",
                            text: "type(5) qaysi turga tegishli?",
                            options: ["int", "str", "list", "dict"],
                            correctIndex: 0,
                            explanation: "5 butun son (int).",
                          },
                        ],
                      }),
                    },
                  ],
                },
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        ),
    });

    try {
      const res = await handleTutorRequest(
        new Request("https://mock-supabase.local/functions/v1/yolchi-tutor", {
          method: "POST",
          headers: {
            Authorization: "Bearer valid-user-token",
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            action: "generate_lesson",
            courseId: "course_it",
            skillId: "skill_it_python",
            language: "uz",
          }),
        }),
      );
      assertEquals(res.status, 200);
      const resBody = await res.json();
      assertEquals(resBody.isDeterministicFallback, false, "Valid Gemini lesson must succeed after cache error");
      const joinedLogs = capturedLogs.join("\n");
      assert(joinedLogs.includes("Cache check skipped"), "Cache error handler must emit redacted skip warning");
      assert(!joinedLogs.includes(secretDiag), "Cache error handler must never log raw error messages/secrets");
    } finally {
      mock.restore();
    }
  } finally {
    console.warn = origWarn;
    console.error = origError;
    restoreEnv();
    resetSupabaseClientCacheForTests();
  }
});
