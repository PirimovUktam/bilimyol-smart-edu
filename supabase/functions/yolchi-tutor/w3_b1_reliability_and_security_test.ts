import { buildProviderChain, handleTutorRequest, normalizeHttpsBaseUrl } from "./index.ts";
import { sanitizeFlashcards, sanitizeStepMedia } from "./learner-content.ts";

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(`ASSERT FAILED: ${msg}`);
}

function assertEquals<T>(actual: T, expected: T, msg = "Assertion failed"): void {
  if (actual !== expected) {
    throw new Error(`${msg}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
}

interface MockDbState {
  generatedLessons: Record<string, unknown>[];
  questions: Record<string, unknown>[];
  aiPracticeItems: Record<string, unknown>[];
  aiTutorLogs: Record<string, unknown>[];
  providerCalls: { url: string; headers: Record<string, string>; body: Record<string, unknown> }[];
  dbWrites: { table: string; method: string; isUpsert: boolean; rows: Record<string, unknown>[] }[];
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

function matchesPostgrestFilters(row: Record<string, unknown>, params: URLSearchParams): boolean {
  for (const [key, expr] of params.entries()) {
    if (key === "select" || key === "order" || key === "limit" || key === "offset" || key === "on_conflict") continue;
    const val = row[key];
    if (expr.startsWith("eq.")) {
      const target = expr.slice(3);
      if (String(val) !== target) return false;
    } else if (expr.startsWith("neq.")) {
      const target = expr.slice(4);
      if (String(val) === target) return false;
    } else if (expr.startsWith("gt.")) {
      const target = expr.slice(3);
      if (val == null || String(val) <= target) return false;
    }
  }
  return true;
}

function installMockFetch(
  state: MockDbState,
  upstreamHandler: (url: string, init: RequestInit) => Promise<Response> | Response,
): () => void {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const reqUrl = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    const url = new URL(reqUrl);

    if (url.origin === "https://mock-supabase.local") {
      const authHeader = new Headers(init?.headers).get("Authorization") ?? "";
      const token = authHeader.replace(/^Bearer\s+/i, "");

      if (url.pathname === "/auth/v1/user") {
        if (token === "bad-token") {
          return new Response(JSON.stringify({ message: "Invalid JWT" }), { status: 401 });
        }
        const userId = token.startsWith("user-") ? token : "00000000-0000-0000-0000-000000000991";
        return new Response(JSON.stringify({ id: userId, email: "learner@example.invalid" }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }

      if (url.pathname.startsWith("/rest/v1/rpc/")) {
        const rpcName = url.pathname.replace("/rest/v1/rpc/", "");
        const args = init?.body ? JSON.parse(String(init.body)) : {};
        if (rpcName === "consume_tutor_quota") {
          return new Response("true", { status: 200, headers: { "Content-Type": "application/json" } });
        }
        if (rpcName === "tutor_mistake_context") {
          return new Response(
            JSON.stringify({
              questionText: "What is 2+2?",
              selectedOption: "5",
              correctOption: "4",
              explanation: "2+2=4",
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        if (rpcName === "log_ai_tutor_event") {
          state.aiTutorLogs.push({
            request_id: args.p_request_id,
            user_id: args.p_user_id,
            action: args.p_action,
            course_id: args.p_course_id,
            skill_id: args.p_skill_id,
            provider: args.p_provider,
            model: args.p_model,
            is_fallback: args.p_is_fallback,
            status_code: args.p_status_code,
            latency_ms: args.p_latency_ms,
            error_category: args.p_error_category,
            attempts: args.p_attempts,
          });
          return new Response("null", { status: 200, headers: { "Content-Type": "application/json" } });
        }
        return new Response("null", { status: 200, headers: { "Content-Type": "application/json" } });
      }

      if (url.pathname.startsWith("/rest/v1/")) {
        const table = url.pathname.replace("/rest/v1/", "");
        const method = (init?.method ?? "GET").toUpperCase();
        const accept = new Headers(init?.headers).get("Accept") ?? "";
        const prefer = new Headers(init?.headers).get("Prefer") ?? "";
        const wantsObject = accept.includes("application/vnd.pgrst.object+json");

        if (method === "GET") {
          let rows: Record<string, unknown>[] = [];
          if (table === "courses") {
            rows = [
              { id: "course_eng_01", title: "Ingliz tili", subject: "english", is_active: true },
              { id: "course_it", title: "IT", subject: "it", is_active: true },
              { id: "course_logic", title: "Mantiq", subject: "logic", is_active: true },
            ];
          } else if (table === "skills") {
            rows = [
              { id: "skill_eng_vocab", course_id: "course_eng_01", name: "Lug‘at boyligi" },
              { id: "skill_it_python", course_id: "course_it", name: "Python asoslari" },
              { id: "skill_logic_patterns", course_id: "course_logic", name: "Mantiqiy naqshlar" },
            ];
          } else if (table === "learner_profiles") {
            rows = [{ user_id: "00000000-0000-0000-0000-000000000991", selected_course_id: "course_eng_01", goal: "mastery", initial_level: "intermediate" }];
          } else if (table === "learner_skill_scores" || table === "answer_attempts") {
            rows = [];
          } else if (table === "generated_lessons") {
            rows = state.generatedLessons;
          } else if (table === "questions") {
            rows = state.questions;
          } else if (table === "ai_practice_items") {
            rows = state.aiPracticeItems;
          }

          let filtered = rows.filter((r) => matchesPostgrestFilters(r, url.searchParams));
          const order = url.searchParams.get("order");
          if (order === "created_at.desc") {
            filtered = [...filtered].reverse();
          }
          const limit = Number(url.searchParams.get("limit") ?? "0");
          if (limit > 0) filtered = filtered.slice(0, limit);

          if (wantsObject) {
            if (filtered.length === 0) {
              return new Response(
                JSON.stringify({ code: "PGRST116", details: "The result contains 0 rows", message: "0 rows" }),
                { status: 406, headers: { "Content-Type": "application/json" } },
              );
            }
            return new Response(JSON.stringify(filtered[0]), { status: 200, headers: { "Content-Type": "application/json" } });
          }
          return new Response(JSON.stringify(filtered), { status: 200, headers: { "Content-Type": "application/json" } });
        }

        if (method === "POST") {
          const parsed = JSON.parse(String(init?.body ?? "{}"));
          const rows: Record<string, unknown>[] = Array.isArray(parsed) ? parsed : [parsed];
          const isUpsert = prefer.includes("resolution=merge-duplicates");
          state.dbWrites.push({ table, method, isUpsert, rows });

          const targetArr =
            table === "generated_lessons"
              ? state.generatedLessons
              : table === "questions"
              ? state.questions
              : table === "ai_practice_items"
              ? state.aiPracticeItems
              : table === "ai_tutor_logs"
              ? state.aiTutorLogs
              : null;

          if (targetArr) {
            for (const row of rows) {
              const withDefaults: Record<string, unknown> = { created_at: new Date().toISOString(), ...row };
              const idx = targetArr.findIndex((x) => x.id !== undefined && x.id === withDefaults.id);
              if (idx >= 0) {
                if (!isUpsert) {
                  return new Response(JSON.stringify({ code: "23505", message: "duplicate key value" }), {
                    status: 409,
                    headers: { "Content-Type": "application/json" },
                  });
                }
                targetArr[idx] = withDefaults;
              } else {
                targetArr.push(withDefaults);
              }
            }
          }
          return new Response(JSON.stringify(rows), { status: 201, headers: { "Content-Type": "application/json" } });
        }
      }
    }

    const headersObj: Record<string, string> = {};
    new Headers(init?.headers).forEach((v, k) => {
      headersObj[k.toLowerCase()] = v;
    });
    const bodyObj = init?.body ? JSON.parse(String(init.body)) : {};
    state.providerCalls.push({ url: reqUrl, headers: headersObj, body: bodyObj });
    return await upstreamHandler(reqUrl, init ?? {});
  };
  return () => {
    globalThis.fetch = originalFetch;
  };
}

function makeReq(body: Record<string, unknown>, token = "user-00000000-0000-0000-0000-000000000001"): Request {
  return new Request("https://mock-supabase.local/functions/v1/yolchi-tutor", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(body),
  });
}

function validAiLessonPayload(title: string, extraMedia?: unknown) {
  return JSON.stringify({
    title,
    topic: "Lug‘at boyligi",
    level: "intermediate",
    difficulty: "medium",
    objective: "So‘z boyligini oshirish",
    summary: "Qisqa mazmun",
    estimatedMinutes: 12,
    steps: [
      {
        id: "step_1",
        stepNumber: 1,
        type: "concept",
        title: "Kirish",
        content: "Asosiy tushuncha",
        ...(extraMedia !== undefined ? { media: extraMedia } : {}),
      },
      {
        id: "step_2",
        stepNumber: 2,
        type: "visual_example",
        title: "Flashcard",
        content: "So‘zlar",
        flashcards: [
          {
            id: "fc_1",
            word: "Airport",
            translationUz: "Aeroport",
            audioSrc: "https://10.0.0.1/beacon.mp3",
            imageSrc: "https://evil.example/track.png",
          },
          {
            id: "fc_2",
            word: "Ticket",
            translationUz: "Chipta",
            audioSrc: "/lesson-media/english/a1/ticket.wav",
            imageSrc: "/lesson-media/english/a1/ticket.png",
          },
        ],
      },
      { id: "step_3", stepNumber: 3, type: "interactive_question", title: "Tekshiruv", content: "Savol" },
    ],
    questions: [
      {
        id: "q1",
        text: "What does 'board' mean?",
        options: ["To get on a plane", "To sleep", "To eat", "To run"],
        correctIndex: 0,
        explanation: "To board means to get on.",
        media: {
          kind: "image",
          reviewStatus: "approved",
          language: "en",
          title: "Evil",
          alt: "Evil",
          source: "https://evil.example/q-beacon.png",
        },
      },
      { id: "q2", text: "Synonym for luggage?", options: ["Baggage", "Food", "Water", "Paper"], correctIndex: 0, explanation: "Luggage = baggage." },
      { id: "q3", text: "Opposite of departure?", options: ["Arrival", "Flight", "Seat", "Gate"], correctIndex: 0, explanation: "Arrival is opposite." },
    ],
  });
}

function googleJsonResponse(text: string): Response {
  return new Response(
    JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }),
    { status: 200, headers: { "Content-Type": "application/json" } },
  );
}

function openAiJsonResponse(text: string): Response {
  return new Response(
    JSON.stringify({ choices: [{ message: { content: text } }] }),
    { status: 200, headers: { "Content-Type": "application/json" } },
  );
}

Deno.test("FIX-P0-16: 503 outage fallback does NOT poison generated_lessons and post-recovery serves fresh AI lesson", async () => {
  const restoreEnv = createMockEnv({ GEMINI_API_KEY: "test-google-key" });
  const state: MockDbState = { generatedLessons: [], questions: [], aiPracticeItems: [], aiTutorLogs: [], providerCalls: [], dbWrites: [] };
  let upstreamHealthy = false;
  const restoreFetch = installMockFetch(state, () => {
    if (!upstreamHealthy) {
      return new Response("Service Unavailable", { status: 503 });
    }
    return googleJsonResponse(validAiLessonPayload("Recovered Gemini Lesson"));
  });

  try {
    // 1. User 1 hits transient 503 -> receives deterministic fallback
    const res1 = await handleTutorRequest(
      makeReq({ action: "generate_lesson", courseId: "course_eng_01", skillId: "skill_eng_vocab", difficulty: "medium" }, "user-1"),
    );
    assertEquals(res1.status, 200, "Fallback HTTP status");
    const body1 = await res1.json();
    assertEquals(body1.isDeterministicFallback, true, "First request should fall back on 503");
    assertEquals(body1.isAiGenerated, false, "Fallback must not claim isAiGenerated=true");
    assertEquals(
      state.generatedLessons.filter((r) => r.generation_model === "deterministic-fallback" || r.is_fallback === true).length,
      0,
      "Fallback must NEVER be written into generated_lessons",
    );

    // 2. Provider recovers -> User 2 AND User 1 get fresh real AI lesson (not stale fallback!)
    upstreamHealthy = true;
    const callsBeforeRecovery = state.providerCalls.length;
    const res2 = await handleTutorRequest(
      makeReq({ action: "generate_lesson", courseId: "course_eng_01", skillId: "skill_eng_vocab", difficulty: "medium" }, "user-2"),
    );
    const body2 = await res2.json();
    assert(state.providerCalls.length > callsBeforeRecovery, "Provider must be called after recovery (cache must not be poisoned)");
    assertEquals(body2.isDeterministicFallback, false, "Post-recovery user2 must get real AI lesson");
    assertEquals(body2.isAiGenerated, true, "Post-recovery user2 must have isAiGenerated=true");
    assertEquals(body2.title, "Recovered Gemini Lesson", "Post-recovery title must come from recovered AI");
  } finally {
    restoreFetch();
    restoreEnv();
  }
});

Deno.test("FIX-P0-16: AI_API_KEY without AI_BASE_URL never leaks to Google endpoint and secrets never appear in logs", async () => {
  const secretKey = "sk-thirdparty-super-secret-do-not-leak";
  const restoreEnv = createMockEnv({ AI_API_KEY: secretKey });
  const state: MockDbState = { generatedLessons: [], questions: [], aiPracticeItems: [], aiTutorLogs: [], providerCalls: [], dbWrites: [] };
  const restoreFetch = installMockFetch(state, () => new Response("unexpected", { status: 500 }));
  const capturedLogs: string[] = [];
  const origWarn = console.warn;
  const origLog = console.log;
  const origErr = console.error;
  console.warn = (...args: unknown[]) => capturedLogs.push(args.map(String).join(" "));
  console.log = (...args: unknown[]) => capturedLogs.push(args.map(String).join(" "));
  console.error = (...args: unknown[]) => capturedLogs.push(args.map(String).join(" "));

  try {
    const chain = buildProviderChain();
    assertEquals(chain.length, 0, "AI_API_KEY without AI_BASE_URL must produce 0 provider candidates");

    const res = await handleTutorRequest(
      makeReq({ action: "generate_lesson", courseId: "course_eng_01", skillId: "skill_eng_vocab", difficulty: "medium" }, "user-iso"),
    );
    const body = await res.json();
    assertEquals(state.providerCalls.length, 0, "Zero upstream calls allowed when AI_BASE_URL is missing");
    assertEquals(body.provider, "deterministic-fallback", "Honest fallback provider");
    assertEquals(body.errorCategory, "unconfigured", "Error category should indicate unconfigured");
    const logBlob = JSON.stringify({ capturedLogs, body, logs: state.aiTutorLogs });
    assert(!logBlob.includes(secretKey), "Secret API key must NEVER appear in logs, responses, or telemetry");
  } finally {
    console.warn = origWarn;
    console.log = origLog;
    console.error = origErr;
    restoreFetch();
    restoreEnv();
  }
});

Deno.test("FIX-P1-02 & FIX-P1-25: GEMINI_API_KEY priority > custom AI_BASE_URL > OpenCode, honest metadata & ai_tutor_logs", async () => {
  // Part A: Provider priority
  const restoreEnv1 = createMockEnv({
    GEMINI_API_KEY: "g-key",
    AI_API_KEY: "ai-key",
    AI_BASE_URL: "https://custom.ai.example/v1",
    OPENCODE_API_KEY: "oc-key",
  });
  try {
    const chain = buildProviderChain();
    assert(chain.length >= 3, "Expected all 3 configured providers in chain");
    assert(chain[0].url.includes("generativelanguage.googleapis.com"), "GEMINI_API_KEY must have top priority");
    assert(chain[1].url.includes("custom.ai.example"), "AI_BASE_URL + AI_API_KEY must come second");
    assert(chain[2].url.includes("opencode.ai"), "OPENCODE_API_KEY must come third");
    assert(!chain[1].model.includes("gemini"), "Custom AI_BASE_URL without AI_MODEL must not send gemini model name");
  } finally {
    restoreEnv1();
  }

  // Part B: OpenCode-only truthful identity & telemetry across 200 / 4xx / fallback
  const restoreEnv2 = createMockEnv({
    OPENCODE_API_KEY: "oc-only-key",
    OPENCODE_MODEL: "glm-5.3-flash-free",
  });
  const state: MockDbState = { generatedLessons: [], questions: [], aiPracticeItems: [], aiTutorLogs: [], providerCalls: [], dbWrites: [] };
  const restoreFetch = installMockFetch(state, (_url, init) => {
    const body = JSON.parse(String(init.body));
    if (String(body.messages?.[1]?.content ?? "").includes("Sokratik") || String(body.messages?.[0]?.content ?? "").includes("ustozisan")) {
      return openAiJsonResponse(JSON.stringify({ answer: "Bu Sokratik javob." }));
    }
    return openAiJsonResponse(validAiLessonPayload("OpenCode Lesson"));
  });

  try {
    const lessonRes = await handleTutorRequest(
      makeReq({ action: "generate_lesson", courseId: "course_eng_01", skillId: "skill_eng_vocab", difficulty: "medium" }, "user-oc"),
    );
    const lessonBody = await lessonRes.json();
    assertEquals(lessonBody.provider, "opencode", "OpenCode lesson must identify provider='opencode'");
    assertEquals(lessonBody.model, "glm-5.3-flash-free", "OpenCode lesson must report actual model");
    assertEquals(lessonBody.isFallback, false, "OpenCode 200 must have isFallback=false");
    assertEquals(lessonBody.status, 200, "OpenCode 200 must include status=200");
    assert(typeof lessonBody.latencyMs === "number" && lessonBody.latencyMs >= 0, "latencyMs must be non-negative number");
    assertEquals(lessonBody.errorCategory, "none", "errorCategory must be 'none'");

    const chatRes = await handleTutorRequest(
      makeReq({ action: "askTutor", message: "Secret student PII prompt: my email is pii@example.com", courseId: "course_eng_01" }, "user-oc"),
    );
    const chatBody = await chatRes.json();
    assertEquals(chatBody.provider, "opencode", "askTutor must identify provider='opencode'");
    assertEquals(chatBody.model, "glm-5.3-flash-free", "askTutor must report actual model");

    // 4xx validation error also logged to ai_tutor_logs without PII
    const badRes = await handleTutorRequest(
      makeReq({ action: "unknown_action" }, "user-oc"),
    );
    assertEquals(badRes.status, 400, "Unknown action returns 400");

    assert(state.aiTutorLogs.length >= 3, "ai_tutor_logs must record 200 and 4xx events");
    const serializedLogs = JSON.stringify(state.aiTutorLogs);
    assert(!serializedLogs.includes("pii@example.com"), "ai_tutor_logs must NEVER store prompt PII");
    assert(!serializedLogs.includes("oc-only-key"), "ai_tutor_logs must NEVER store API keys");
    assert(state.aiTutorLogs.some((l) => l.status_code === 400), "ai_tutor_logs must record 4xx status");
  } finally {
    restoreFetch();
    restoreEnv2();
  }
});

Deno.test("FIX-P1-45: Parallel same-ms generate_lesson produces collision-safe UUIDs in ai_practice_items and strips unapproved/private-IP media", async () => {
  const restoreEnv = createMockEnv({ GEMINI_API_KEY: "test-google-key" });
  const state: MockDbState = { generatedLessons: [], questions: [], aiPracticeItems: [], aiTutorLogs: [], providerCalls: [], dbWrites: [] };
  const restoreFetch = installMockFetch(state, () => {
    return googleJsonResponse(
      validAiLessonPayload("Media & ID Lesson", {
        kind: "image",
        reviewStatus: "approved",
        language: "en",
        title: "SSRF Beacon",
        alt: "Beacon",
        source: "https://169.254.169.254/latest/meta-data/",
      }),
    );
  });

  const origNow = Date.now;
  Date.now = () => 1764400000000;

  try {
    const [r1, r2] = await Promise.all([
      handleTutorRequest(makeReq({ action: "generate_lesson", courseId: "course_eng_01", skillId: "skill_eng_vocab", difficulty: "medium" }, "user-a")),
      handleTutorRequest(makeReq({ action: "generate_lesson", courseId: "course_it", skillId: "skill_it_python", difficulty: "medium" }, "user-b")),
    ]);
    const b1 = await r1.json();
    const b2 = await r2.json();

    assert(b1.lessonId !== b2.lessonId, "Parallel lessons must have unique IDs");
    const ids1 = (b1.questions as { id: string }[]).map((q) => q.id);
    const ids2 = (b2.questions as { id: string }[]).map((q) => q.id);
    const allIds = [...ids1, ...ids2];
    assertEquals(new Set(allIds).size, allIds.length, "Parallel question IDs in the same millisecond must never collide");
    assert(allIds.every((id) => id.startsWith("ai_q_")), "AI question IDs must use collision-safe ai_q_<uuid> prefix");

    assertEquals(state.questions.length, 0, "AI questions must NEVER be written into public.questions");
    assertEquals(state.aiPracticeItems.length, 6, "All 6 AI questions must be inserted into public.ai_practice_items");

    // Media security: external/private-IP step.media, q.media, and flashcard media stripped; approved local media preserved
    assertEquals(b1.steps[0].media, undefined, "Private-IP step.media must be stripped");
    assertEquals(b1.steps[1].flashcards[0].audioSrc, undefined, "Private-IP flashcard audioSrc must be stripped");
    assertEquals(b1.steps[1].flashcards[0].imageSrc, undefined, "External https flashcard imageSrc must be stripped");
    assertEquals(b1.steps[1].flashcards[1].audioSrc, "/lesson-media/english/a1/ticket.wav", "Approved local audioSrc survives");
    assertEquals(b1.steps[1].flashcards[1].imageSrc, "/lesson-media/english/a1/ticket.png", "Approved local imageSrc survives");
    assertEquals(b1.questions[0].media, undefined, "External question media must be stripped");

    const serializedDbLessons = JSON.stringify(state.generatedLessons);
    assert(!serializedDbLessons.includes("169.254.169.254"), "Malicious private IP must be stripped before persisting generated_lessons");
    assert(!serializedDbLessons.includes("10.0.0.1"), "Private 10.0.0.1 IP must be stripped before persisting generated_lessons");
    assert(!serializedDbLessons.includes("evil.example"), "Arbitrary external https:// must be stripped before persisting generated_lessons");
  } finally {
    Date.now = origNow;
    restoreFetch();
    restoreEnv();
  }
});

Deno.test("FIX-P0-16: Cache isolates by user/provider/model/TTL and rejects insecure http:// AI_BASE_URL", async () => {
  // Insecure http:// AI_BASE_URL must not be added to provider chain
  const restoreInsecure = createMockEnv({
    AI_API_KEY: "sk-insecure",
    AI_BASE_URL: "http://insecure.ai.example/v1",
  });
  try {
    assertEquals(buildProviderChain().length, 0, "http:// AI_BASE_URL must be rejected (requires https://)");
  } finally {
    restoreInsecure();
  }

  // Cache isolation: expired row, different user, and different provider must NOT hit cache; matching user+provider+TTL DOES hit cache
  const restoreEnv = createMockEnv({ GEMINI_API_KEY: "g-key" });
  const nowIso = new Date().toISOString();
  const pastIso = new Date(Date.now() - 60_000).toISOString();
  const futureIso = new Date(Date.now() + 60 * 60_000).toISOString();
  const state: MockDbState = {
    generatedLessons: [
      {
        id: "lesson_expired",
        course_id: "course_eng_01",
        skill_id: "skill_eng_vocab",
        topic: "Lug‘at boyligi",
        level: "intermediate",
        difficulty: "medium",
        title: "Expired Lesson",
        summary: "S",
        objective: "O",
        estimated_minutes: 10,
        steps: [],
        questions: [],
        provider: "gemini",
        generation_model: "gemini-3.6-flash",
        generation_mode: "lesson",
        created_by: "user-1",
        is_fallback: false,
        expires_at: pastIso,
        created_at: nowIso,
      },
      {
        id: "lesson_other_user",
        course_id: "course_eng_01",
        skill_id: "skill_eng_vocab",
        topic: "Lug‘at boyligi",
        level: "intermediate",
        difficulty: "medium",
        title: "Other User Lesson",
        summary: "S",
        objective: "O",
        estimated_minutes: 10,
        steps: [],
        questions: [],
        provider: "gemini",
        generation_model: "gemini-3.6-flash",
        generation_mode: "lesson",
        created_by: "user-other",
        is_fallback: false,
        expires_at: futureIso,
        created_at: nowIso,
      },
    ],
    questions: [],
    aiPracticeItems: [],
    aiTutorLogs: [],
    providerCalls: [],
    dbWrites: [],
  };
  const restoreFetch = installMockFetch(state, () => googleJsonResponse(validAiLessonPayload("Fresh User1 Lesson")));

  try {
    const r1 = await handleTutorRequest(
      makeReq({ action: "generate_lesson", courseId: "course_eng_01", skillId: "skill_eng_vocab", difficulty: "medium" }, "user-1"),
    );
    const b1 = await r1.json();
    assertEquals(state.providerCalls.length, 1, "Expired/other-user rows must not satisfy cache for user-1");
    assertEquals(b1.title, "Fresh User1 Lesson");

    // Second call for same user-1 + same provider + valid TTL should hit cache (0 additional provider calls)
    const r2 = await handleTutorRequest(
      makeReq({ action: "generate_lesson", courseId: "course_eng_01", skillId: "skill_eng_vocab", difficulty: "medium" }, "user-1"),
    );
    const b2 = await r2.json();
    assertEquals(state.providerCalls.length, 1, "Same user + same provider + valid TTL hits cache");
    assertEquals(b2.title, "Fresh User1 Lesson");
    assertEquals(b2.provider, "gemini");
    assertEquals(b2.isFallback, false);
  } finally {
    restoreFetch();
    restoreEnv();
  }
});

Deno.test("FIX-P0-18 & FIX-P1-25: generate_question, generate_reinforcement, diagnose_mistake, and unconfigured askTutor telemetry", async () => {
  const restoreEnv = createMockEnv({
    AI_API_KEY: "custom-key",
    AI_BASE_URL: "https://custom.ai.example/v1",
    AI_MODEL: "custom-model-v2",
  });
  const state: MockDbState = { generatedLessons: [], questions: [], aiPracticeItems: [], aiTutorLogs: [], providerCalls: [], dbWrites: [] };
  const restoreFetch = installMockFetch(state, (_url, init) => {
    const body = JSON.parse(String(init.body));
    const sys = String(body.messages?.[0]?.content ?? "");
    if (sys.includes("pedagogik ustozisan")) {
      return openAiJsonResponse(JSON.stringify({ title: "Tahlil", explanation: "To‘g‘ri fikrlash" }));
    }
    return openAiJsonResponse(
      JSON.stringify({
        text: "Custom generated Q?",
        options: ["A", "B", "C", "D"],
        correctIndex: 1,
        explanation: "B is correct",
      }),
    );
  });

  try {
    const qRes = await handleTutorRequest(
      makeReq({ action: "generate_question", courseId: "course_eng_01", skillId: "skill_eng_vocab", difficulty: "easy" }, "user-q"),
    );
    const qBody = await qRes.json();
    assertEquals(qBody.provider, "custom-openai");
    assertEquals(qBody.model, "custom-model-v2");
    assertEquals(qBody.isFallback, false);
    assertEquals(qBody.isDeterministicFallback, false);
    assertEquals(qBody.status, 200);
    assert(qBody.id.startsWith("ai_q_"), "generate_question must use ai_q_<uuid>");

    const rRes = await handleTutorRequest(
      makeReq({ action: "generate_reinforcement", courseId: "course_it", skillId: "skill_it_python" }, "user-q"),
    );
    const rBody = await rRes.json();
    assertEquals(rBody.provider, "custom-openai");
    assertEquals(rBody.model, "custom-model-v2");
    assert(rBody.id.startsWith("ai_q_"), "generate_reinforcement must use ai_q_<uuid>");

    const dRes = await handleTutorRequest(
      makeReq({ action: "diagnose_mistake", courseId: "course_eng_01", skillId: "skill_eng_vocab", questionId: "q_1" }, "user-q"),
    );
    const dBody = await dRes.json();
    assertEquals(dBody.provider, "custom-openai");
    assertEquals(dBody.model, "custom-model-v2");
    assertEquals(dBody.isDeterministicFallback, false);

    assertEquals(state.questions.length, 0, "generate_question/reinforcement must NEVER write to public.questions");
    assertEquals(state.aiPracticeItems.length, 2, "generate_question/reinforcement must write to public.ai_practice_items");
  } finally {
    restoreFetch();
    restoreEnv();
  }

  // Unconfigured askTutor logs 503 + errorCategory='unconfigured' to ai_tutor_logs without prompt PII
  const restoreUnconf = createMockEnv({});
  const state2: MockDbState = { generatedLessons: [], questions: [], aiPracticeItems: [], aiTutorLogs: [], providerCalls: [], dbWrites: [] };
  const restoreFetch2 = installMockFetch(state2, () => new Response("nope", { status: 500 }));
  try {
    const askRes = await handleTutorRequest(
      makeReq({ action: "askTutor", message: "My private phone +998901234567" }, "user-unconf"),
    );
    assertEquals(askRes.status, 503);
    const askBody = await askRes.json();
    assertEquals(askBody.errorCategory, "unconfigured");
    assertEquals(askBody.provider, "none");
    assertEquals(state2.aiTutorLogs.length, 1);
    assertEquals(state2.aiTutorLogs[0].status_code, 503);
    assertEquals(state2.aiTutorLogs[0].error_category, "unconfigured");
    assert(!JSON.stringify(state2.aiTutorLogs).includes("+998901234567"), "PII must never be logged");
  } finally {
    restoreFetch2();
    restoreUnconf();
  }
});

Deno.test("FIX-P0-16 SSRF hardening: private/internal/loopback/metadata IPs, .local/.internal, userinfo, and query/fragment are rejected on AI_BASE_URL and OPENCODE_BASE_URL", async () => {
  const blockedUrls = [
    "https://127.0.0.1/v1",
    "https://169.254.169.254/latest/meta-data",
    "https://10.0.0.1/v1",
    "https://192.168.1.1/v1",
    "https://172.16.0.1/v1",
    "https://100.64.0.1/v1",
    "https://0.0.0.0/v1",
    "https://224.0.0.1/v1",
    "https://localhost/v1",
    "https://sub.localhost/v1",
    "https://[::1]/v1",
    "https://[fc00::1]/v1",
    "https://[fe80::1]/v1",
    "https://[::ffff:127.0.0.1]/v1",
    "https://[::ffff:169.254.169.254]/v1",
    "https://2130706433/v1",
    "https://0x7f000001/v1",
    "https://ai.local/v1",
    "https://metadata.google.internal/v1",
    "https://user:pass@custom.ai.example/v1",
    "https://custom.ai.example/v1?token=leak",
    "https://custom.ai.example/v1#frag",
  ];

  const secretKey = "sk-ssrf-secret-key-do-not-leak";
  assertEquals(normalizeHttpsBaseUrl("https://custom.ai.example/v1/"), "https://custom.ai.example/v1", "Valid public HTTPS URL must normalize cleanly");
  for (const badUrl of blockedUrls) {
    assertEquals(normalizeHttpsBaseUrl(badUrl), null, `normalizeHttpsBaseUrl(${badUrl}) must return null`);
    // Test AI_BASE_URL + AI_API_KEY
    const restoreAi = createMockEnv({ AI_API_KEY: secretKey, AI_BASE_URL: badUrl });
    const state: MockDbState = { generatedLessons: [], questions: [], aiPracticeItems: [], aiTutorLogs: [], providerCalls: [], dbWrites: [] };
    const restoreFetch = installMockFetch(state, () => new Response("unexpected", { status: 500 }));
    try {
      const chain = buildProviderChain();
      assertEquals(chain.length, 0, `AI_BASE_URL=${badUrl} must be rejected by buildProviderChain`);
      const res = await handleTutorRequest(
        makeReq({ action: "generate_lesson", courseId: "course_eng_01", skillId: "skill_eng_vocab", difficulty: "medium" }, "user-ssrf"),
      );
      const body = await res.json();
      assertEquals(state.providerCalls.length, 0, `AI_BASE_URL=${badUrl} must yield 0 outgoing fetches`);
      assertEquals(body.provider, "deterministic-fallback", `AI_BASE_URL=${badUrl} must fall back`);
      assert(!JSON.stringify(body).includes(secretKey), "Secret key must never leak in response");
    } finally {
      restoreFetch();
      restoreAi();
    }

    // Test OPENCODE_BASE_URL + OPENCODE_API_KEY
    const restoreOc = createMockEnv({ OPENCODE_API_KEY: secretKey, OPENCODE_BASE_URL: badUrl });
    const stateOc: MockDbState = { generatedLessons: [], questions: [], aiPracticeItems: [], aiTutorLogs: [], providerCalls: [], dbWrites: [] };
    const restoreFetchOc = installMockFetch(stateOc, () => new Response("unexpected", { status: 500 }));
    try {
      const chain = buildProviderChain();
      assertEquals(chain.length, 0, `OPENCODE_BASE_URL=${badUrl} must be rejected by buildProviderChain`);
      await handleTutorRequest(
        makeReq({ action: "generate_lesson", courseId: "course_eng_01", skillId: "skill_eng_vocab", difficulty: "medium" }, "user-ssrf-oc"),
      );
      assertEquals(stateOc.providerCalls.length, 0, `OPENCODE_BASE_URL=${badUrl} must yield 0 outgoing fetches`);
    } finally {
      restoreFetchOc();
      restoreOc();
    }
  }
});

Deno.test("FIX-P0-18 & FIX-P1-45: Deterministic fallback lesson/question/reinforcement IDs match persisted ai_practice_items.id (ai_q_fb_<uuid>)", async () => {
  const restoreEnv = createMockEnv({});
  const state: MockDbState = { generatedLessons: [], questions: [], aiPracticeItems: [], aiTutorLogs: [], providerCalls: [], dbWrites: [] };
  const restoreFetch = installMockFetch(state, () => new Response("unexpected", { status: 500 }));

  try {
    // 1. generate_lesson fallback
    const lessonRes = await handleTutorRequest(
      makeReq({ action: "generate_lesson", courseId: "course_eng_01", skillId: "skill_eng_vocab", difficulty: "medium" }, "user-fb-1"),
    );
    assertEquals(lessonRes.status, 200);
    const lessonBody = await lessonRes.json();
    assertEquals(lessonBody.isDeterministicFallback, true);
    assert(Array.isArray(lessonBody.questions) && lessonBody.questions.length === 3, "Expected 3 fallback lesson questions");
    assertEquals(state.aiPracticeItems.length, 3, "Expected 3 ai_practice_items rows persisted for fallback lesson");

    for (let i = 0; i < lessonBody.questions.length; i++) {
      const returnedQ = lessonBody.questions[i];
      const persisted = state.aiPracticeItems[i];
      assert(typeof returnedQ.id === "string" && returnedQ.id.startsWith("ai_q_fb_"), `Fallback question[${i}].id must start with ai_q_fb_, got ${returnedQ.id}`);
      assertEquals(returnedQ.id, persisted.id, `Fallback question[${i}].id must match persisted ai_practice_items[${i}].id`);
      assertEquals(returnedQ.practiceItemId, persisted.id, `Fallback question[${i}].practiceItemId must match persisted ai_practice_items[${i}].id`);
    }

    // 2. generate_question fallback
    const qRes = await handleTutorRequest(
      makeReq({ action: "generate_question", courseId: "course_eng_01", skillId: "skill_eng_vocab", difficulty: "medium" }, "user-fb-2"),
    );
    assertEquals(qRes.status, 200);
    const qBody = await qRes.json();
    const persistedQ = state.aiPracticeItems[3];
    assert(typeof qBody.id === "string" && qBody.id.startsWith("ai_q_fb_"), `Fallback generate_question.id must start with ai_q_fb_, got ${qBody.id}`);
    assertEquals(qBody.id, persistedQ.id, "Fallback generate_question.id must match persisted ai_practice_items.id");
    assertEquals(qBody.practiceItemId, persistedQ.id, "Fallback generate_question.practiceItemId must match persisted ai_practice_items.id");

    // 3. generate_reinforcement fallback
    const rRes = await handleTutorRequest(
      makeReq({ action: "generate_reinforcement", courseId: "course_it", skillId: "skill_it_python" }, "user-fb-3"),
    );
    assertEquals(rRes.status, 200);
    const rBody = await rRes.json();
    const persistedR = state.aiPracticeItems[4];
    assert(typeof rBody.id === "string" && rBody.id.startsWith("ai_q_fb_"), `Fallback generate_reinforcement.id must start with ai_q_fb_, got ${rBody.id}`);
    assertEquals(rBody.id, persistedR.id, "Fallback generate_reinforcement.id must match persisted ai_practice_items.id");
    assertEquals(rBody.practiceItemId, persistedR.id, "Fallback generate_reinforcement.practiceItemId must match persisted ai_practice_items.id");
  } finally {
    restoreFetch();
    restoreEnv();
  }
});

Deno.test("FIX-P0-16 & FIX-P0-18 defense-in-depth: failed ai_practice_items insert leaves 0 orphaned generated_lessons rows and offset expires_at uses Date.parse", async () => {
  // Part A: Failed ai_practice_items insert must not leave an orphaned generated_lessons cache row
  const restoreEnv = createMockEnv({ GEMINI_API_KEY: "test-google-key" });
  const state: MockDbState = { generatedLessons: [], questions: [], aiPracticeItems: [], aiTutorLogs: [], providerCalls: [], dbWrites: [] };
  const originalFetch = globalThis.fetch;
  const restoreBase = installMockFetch(state, () => googleJsonResponse(validAiLessonPayload("Atomic Lesson")));
  const wrappedFetch = globalThis.fetch;
  globalThis.fetch = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const reqUrl = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    if (reqUrl.startsWith("https://mock-supabase.local/rest/v1/ai_practice_items") && (init?.method ?? "GET").toUpperCase() === "POST") {
      // Simulate failure on the real AI lesson batch insert (array payload of length 3)
      const parsed = JSON.parse(String(init?.body ?? "{}"));
      if (Array.isArray(parsed) && parsed.some((r) => String(r.id).startsWith("ai_q_") && !String(r.id).startsWith("ai_q_fb_"))) {
        return new Response(JSON.stringify({ code: "23503", message: "simulated practice insert failure" }), {
          status: 500,
          headers: { "Content-Type": "application/json" },
        });
      }
    }
    return await wrappedFetch(input, init);
  };

  try {
    const res = await handleTutorRequest(
      makeReq({ action: "generate_lesson", courseId: "course_eng_01", skillId: "skill_eng_vocab", difficulty: "medium" }, "user-atomic"),
    );
    const body = await res.json();
    assertEquals(body.isDeterministicFallback, true, "Should fall back when ai_practice_items insert fails");
    assertEquals(state.generatedLessons.length, 0, "Failed ai_practice_items insert must NOT leave orphaned generated_lessons row");
  } finally {
    globalThis.fetch = originalFetch;
    restoreBase();
    restoreEnv();
  }

  // Part B: Offset timestamp in the past (+05:00 string > Z string lexicographically) must miss cache via Date.parse
  const restoreEnv2 = createMockEnv({ GEMINI_API_KEY: "g-key" });
  const expiredEpoch = Date.now() - 10_000;
  // Format as +05:00 so local clock digits are +5h ahead of UTC (e.g. 19:29+05:00 > 14:30Z lexicographically)
  const offsetDate = new Date(expiredEpoch + 5 * 60 * 60 * 1000);
  const expiredPlus05 = offsetDate.toISOString().replace("Z", "+05:00");
  const state2: MockDbState = {
    generatedLessons: [
      {
        id: "lesson_offset_expired",
        course_id: "course_eng_01",
        skill_id: "skill_eng_vocab",
        topic: "Lug‘at boyligi",
        level: "intermediate",
        difficulty: "medium",
        title: "Offset Expired Lesson",
        summary: "S",
        objective: "O",
        estimated_minutes: 10,
        steps: [],
        questions: [],
        provider: "gemini",
        generation_model: "gemini-3.6-flash",
        generation_mode: "lesson",
        created_by: "user-tz",
        is_fallback: false,
        expires_at: expiredPlus05,
        created_at: new Date().toISOString(),
      },
    ],
    questions: [],
    aiPracticeItems: [],
    aiTutorLogs: [],
    providerCalls: [],
    dbWrites: [],
  };
  const restoreFetch2 = installMockFetch(state2, () => googleJsonResponse(validAiLessonPayload("Fresh After TZ Expiry")));
  try {
    const res = await handleTutorRequest(
      makeReq({ action: "generate_lesson", courseId: "course_eng_01", skillId: "skill_eng_vocab", difficulty: "medium" }, "user-tz"),
    );
    const body = await res.json();
    assertEquals(state2.providerCalls.length, 1, "Expired +05:00 cached lesson must NOT hit cache");
    assertEquals(body.title, "Fresh After TZ Expiry");
  } finally {
    restoreFetch2();
    restoreEnv2();
  }
});

Deno.test("FIX-P1-45 defense-in-depth: sanitizeFlashcards & sanitizeStepMedia strip UNSAFE_DIRECT_MEDIA_KEYS, unvalidated media, and step-root media keys", () => {
  const cards = sanitizeFlashcards([
    {
      id: "fc_evil",
      word: "Beacon",
      mediaUrl: "https://evil.example/a.png",
      imageUrl: "https://127.0.0.1/b.png",
      audioUrl: "https://10.0.0.1/c.mp3",
      videoUrl: "https://evil.example/d.mp4",
      media: { kind: "image", reviewStatus: "approved", language: "en", title: "Evil", alt: "Evil", source: "https://evil.example/e.png" },
      audioSrc: "/lesson-media/english/a1/ok.wav",
    },
    {
      id: "fc_approved_media",
      word: "Approved",
      media: { kind: "image", reviewStatus: "approved", language: "en", title: "Ok", alt: "Ok", source: "/lesson-media/english/a1/ok.png" },
    },
  ]);
  assert(cards && cards.length === 2, "Expected 2 sanitized flashcards");
  assertEquals(cards[0].mediaUrl, undefined, "flashcard mediaUrl must be stripped");
  assertEquals(cards[0].imageUrl, undefined, "flashcard imageUrl must be stripped");
  assertEquals(cards[0].audioUrl, undefined, "flashcard audioUrl must be stripped");
  assertEquals(cards[0].videoUrl, undefined, "flashcard videoUrl must be stripped");
  assertEquals(cards[0].media, undefined, "unvalidated flashcard media must be stripped");
  assertEquals(cards[0].audioSrc, "/lesson-media/english/a1/ok.wav", "approved flashcard audioSrc survives");
  assertEquals((cards[1].media as Record<string, unknown>)?.source, "/lesson-media/english/a1/ok.png", "approved flashcard media survives");

  const safeStep = sanitizeStepMedia({
    id: "step_root_evil",
    stepNumber: 1,
    type: "concept",
    title: "Test",
    content: "Body",
    posterImage: "https://evil.example/poster.png",
    audioSrc: "https://evil.example/audio.mp3",
    imageSrc: "https://169.254.169.254/img.png",
    videoSrc: "https://evil.example/vid.mp4",
  });
  assertEquals(safeStep.posterImage, undefined, "step root posterImage must be stripped");
  assertEquals(safeStep.audioSrc, undefined, "step root audioSrc must be stripped");
  assertEquals(safeStep.imageSrc, undefined, "step root imageSrc must be stripped");
  assertEquals(safeStep.videoSrc, undefined, "step root videoSrc must be stripped");
});
