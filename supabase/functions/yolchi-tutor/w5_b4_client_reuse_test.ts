import * as tutorModule from "./index.ts";

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(`ASSERT FAILED: ${msg}`);
}

function assertEquals<T>(actual: T, expected: T, msg = "Assertion failed"): void {
  if (actual !== expected) {
    throw new Error(`${msg}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
}

Deno.test("W5-B4 FIX-P1-50: yolchi-tutor reuses stateless service SupabaseClient across requests/stages, skips learner client on diagnose_mistake, and batch-inserts ai_practice_items (0 N+1 questions.upsert)", async () => {
  const mod = tutorModule as Record<string, unknown>;
  assert(
    typeof mod.getSupabaseClientAllocationStats === "function" &&
      typeof mod.resetSupabaseClientCacheForTests === "function",
    "yolchi-tutor must export getSupabaseClientAllocationStats and resetSupabaseClientCacheForTests for client-reuse verification",
  );

  const resetCache = mod.resetSupabaseClientCacheForTests as () => void;
  const getStats = mod.getSupabaseClientAllocationStats as () => {
    serviceClientsCreated: number;
    learnerClientsCreated: number;
  };
  const handleTutorRequest = tutorModule.handleTutorRequest;

  const prevEnv = new Map<string, string | undefined>();
  const envKeys = [
    "SUPABASE_URL",
    "SUPABASE_SERVICE_ROLE_KEY",
    "SUPABASE_ANON_KEY",
    "GEMINI_API_KEY",
    "GEMINI_MODEL",
  ];
  for (const key of envKeys) {
    prevEnv.set(key, Deno.env.get(key));
    Deno.env.delete(key);
  }
  Deno.env.set("SUPABASE_URL", "https://mock-w5b4.supabase.local");
  Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "w5b4-service-role-key");
  Deno.env.set("SUPABASE_ANON_KEY", "w5b4-anon-key");
  Deno.env.set("GEMINI_API_KEY", "w5b4-gemini-key");
  Deno.env.set("GEMINI_MODEL", "gemini-2.5-flash");

  const dbWrites: { table: string; rows: unknown; authHeader: string }[] = [];
  const supabaseRequests: { pathname: string; method: string; authHeader: string; apikeyHeader: string }[] = [];
  const originalFetch = globalThis.fetch;

  const readHeader = (input: string | URL | Request, init: RequestInit | undefined, name: string): string => {
    const h = new Headers(input instanceof Request ? input.headers : undefined);
    if (init?.headers) {
      const initHeaders = new Headers(init.headers);
      initHeaders.forEach((v, k) => h.set(k, v));
    }
    return h.get(name) ?? "";
  };

  globalThis.fetch = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const reqUrl = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    const url = new URL(reqUrl);

    if (url.origin === "https://mock-w5b4.supabase.local") {
      const authHeader = readHeader(input, init, "authorization");
      const apikeyHeader = readHeader(input, init, "apikey");
      const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
      supabaseRequests.push({ pathname: url.pathname, method, authHeader, apikeyHeader });

      if (url.pathname === "/auth/v1/user") {
        const userByToken =
          authHeader === "Bearer learner-jwt-user-A"
            ? { id: "00000000-0000-0000-0000-0000000005aa", email: "user-a@example.invalid" }
            : authHeader === "Bearer learner-jwt-user-B"
              ? { id: "00000000-0000-0000-0000-0000000005bb", email: "user-b@example.invalid" }
              : { id: "00000000-0000-0000-0000-0000000005b4", email: "w5b4@example.invalid" };
        return new Response(
          JSON.stringify(userByToken),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (url.pathname.startsWith("/rest/v1/rpc/")) {
        const rpc = url.pathname.replace("/rest/v1/rpc/", "");
        if (rpc === "consume_tutor_quota") {
          return new Response("true", { status: 200, headers: { "Content-Type": "application/json" } });
        }
        if (rpc === "tutor_mistake_context") {
          return new Response(
            JSON.stringify({
              questionText: "Choose greeting",
              selectedOption: "Bye",
              correctOption: "Hello",
              explanation: "Hello is a greeting.",
            }),
            { status: 200, headers: { "Content-Type": "application/json" } },
          );
        }
        return new Response("null", { status: 200, headers: { "Content-Type": "application/json" } });
      }
      if (url.pathname === "/rest/v1/courses") {
        return new Response(
          JSON.stringify({ id: "course_eng_01", title: "Ingliz tili", description: "English" }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (url.pathname === "/rest/v1/skills") {
        return new Response(
          JSON.stringify({ id: "skill_eng_vocab", course_id: "course_eng_01", name: "Vocabulary", description: "Words" }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      if (url.pathname === "/rest/v1/generated_lessons") {
        if ((init?.method ?? "GET").toUpperCase() === "GET") {
          return new Response("null", { status: 200, headers: { "Content-Type": "application/json" } });
        }
        const parsed = init?.body ? JSON.parse(String(init.body)) : null;
        dbWrites.push({ table: "generated_lessons", rows: parsed, authHeader });
        return new Response(JSON.stringify([parsed]), { status: 201, headers: { "Content-Type": "application/json" } });
      }
      if (url.pathname === "/rest/v1/ai_practice_items" || url.pathname === "/rest/v1/questions") {
        const tbl = url.pathname.replace("/rest/v1/", "");
        const parsed = init?.body ? JSON.parse(String(init.body)) : null;
        dbWrites.push({ table: tbl, rows: parsed, authHeader });
        return new Response(JSON.stringify(Array.isArray(parsed) ? parsed : [parsed]), {
          status: 201,
          headers: { "Content-Type": "application/json" },
        });
      }
      return new Response("[]", { status: 200, headers: { "Content-Type": "application/json" } });
    }

    // Mock Gemini provider response matching strict Edge structural schemas
    const bodyText = init?.body ? String(init.body) : "";
    if (bodyText.includes("remediationStep") || bodyText.includes("diagnose_mistake") || bodyText.includes("questionText")) {
      return new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      title: "Salomlashish xatosi tahlili",
                      explanation: "Hello so‘zi salomlashish uchun ishlatiladi, Bye esa xayrlashish uchun.",
                      remediationStep: "Salomlashish so‘zlarini qayta ko‘rib chiqing.",
                      suggestedAction: "Lug‘at kartochkalarini mashq qiling.",
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }

    return new Response(
      JSON.stringify({
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    title: "English Greetings Practice",
                    summary: "Greeting basics",
                    objective: "Master greetings",
                    estimatedMinutes: 10,
                    steps: [
                      {
                        id: "s1",
                        type: "explanation",
                        title: "Greetings Intro",
                        content: "Hello and Good morning are polite English greetings used every day.",
                      },
                      {
                        id: "s2",
                        type: "worked_example",
                        title: "Dialogue Example",
                        content: "Aziza says: Hello! Rustam replies: Good morning, Aziza!",
                      },
                      {
                        id: "s3",
                        type: "interactive_question",
                        title: "Check 1",
                        content: "Choose the greeting word.",
                        interactiveQuestion: {
                          id: "q1",
                          text: "Which word means salom?",
                          options: ["Hello", "Goodbye", "Night", "Thanks"],
                          correctIndex: 0,
                          explanation: "Hello means salom.",
                        },
                      },
                    ],
                    questions: [
                      {
                        id: "q1",
                        text: "Which word means salom?",
                        options: ["Hello", "Goodbye", "Night", "Thanks"],
                        correctIndex: 0,
                        explanation: "Hello means salom.",
                      },
                      {
                        id: "q2",
                        text: "Which word means rahmat?",
                        options: ["Bye", "Thanks", "Morning", "No"],
                        correctIndex: 1,
                        explanation: "Thanks means rahmat.",
                      },
                      {
                        id: "q3",
                        text: "Which word means xayr?",
                        options: ["Hello", "Please", "Goodbye", "Yes"],
                        correctIndex: 2,
                        explanation: "Goodbye means xayr.",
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
    );
  };

  try {
    resetCache();

    // 1. diagnose_mistake should create 1 service client and 0 learner clients
    const diagRes = await handleTutorRequest(
      new Request("https://edge.local/yolchi-tutor", {
        method: "POST",
        headers: {
          Authorization: "Bearer learner-jwt-1",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          action: "diagnose_mistake",
          courseId: "course_eng_01",
          skillId: "skill_eng_vocab",
          questionId: "q_eng_1",
          language: "uz",
        }),
      }),
    );
    assertEquals(diagRes.status, 200, "diagnose_mistake HTTP 200");
    const diagBody = await diagRes.json() as Record<string, unknown>;
    assertEquals(diagBody.isFallback, false, "diagnose_mistake executes primary AI path without invalid_output fallback");
    assertEquals(getStats().serviceClientsCreated, 1, "diagnose_mistake allocates 1 cached service client");
    assertEquals(getStats().learnerClientsCreated, 0, "diagnose_mistake allocates 0 learner clients");

    // 2. generate_lesson (cache check + auth + quota + batch persistence + logging) reuses the SAME 1 service client!
    const lessonRes = await handleTutorRequest(
      new Request("https://edge.local/yolchi-tutor", {
        method: "POST",
        headers: {
          Authorization: "Bearer learner-jwt-1",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          action: "generate_lesson",
          courseId: "course_eng_01",
          skillId: "skill_eng_vocab",
          questionCount: 3,
          language: "uz",
        }),
      }),
    );
    assertEquals(lessonRes.status, 200, "generate_lesson HTTP 200");
    const lessonBody = await lessonRes.json() as Record<string, unknown>;
    assertEquals(lessonBody.isFallback, false, "generate_lesson executes primary AI persistence path without fallback");
    assertEquals(
      getStats().serviceClientsCreated,
      1,
      "generate_lesson reuses the single cached service client across auth, cache check, persistence, and logging",
    );
    assertEquals(getStats().learnerClientsCreated, 1, "generate_lesson allocates 1 per-request JWT learner client");

    // Verify primary generated_lessons persistence, 0 N+1 questions writes, and 1 batched ai_practice_items write of 3 items
    const genLessonWrites = dbWrites.filter((w) => w.table === "generated_lessons");
    assertEquals(genLessonWrites.length, 1, "1 primary generated_lessons insert");
    const questionTableWrites = dbWrites.filter((w) => w.table === "questions");
    assertEquals(questionTableWrites.length, 0, "0 writes to public.questions");
    const practiceWrites = dbWrites.filter((w) => w.table === "ai_practice_items");
    assertEquals(practiceWrites.length, 1, "1 single batch insert to ai_practice_items");
    assert(Array.isArray(practiceWrites[0].rows) && practiceWrites[0].rows.length === 3, "batch insert contains all 3 items");

    // 3. Concurrent multi-user requests reuse 1 service client while isolating per-request learner JWTs
    const [resA, resB] = await Promise.all([
      handleTutorRequest(
        new Request("https://edge.local/yolchi-tutor", {
          method: "POST",
          headers: { Authorization: "Bearer learner-jwt-user-A", "Content-Type": "application/json" },
          body: JSON.stringify({ action: "generate_lesson", courseId: "course_eng_01", skillId: "skill_eng_vocab", questionCount: 3, language: "uz" }),
        }),
      ),
      handleTutorRequest(
        new Request("https://edge.local/yolchi-tutor", {
          method: "POST",
          headers: { Authorization: "Bearer learner-jwt-user-B", "Content-Type": "application/json" },
          body: JSON.stringify({ action: "generate_lesson", courseId: "course_eng_01", skillId: "skill_eng_vocab", questionCount: 3, language: "uz" }),
        }),
      ),
    ]);
    assertEquals(resA.status, 200, "concurrent user A HTTP 200");
    assertEquals(resB.status, 200, "concurrent user B HTTP 200");
    assertEquals(getStats().serviceClientsCreated, 1, "service client singleton stays at 1 under concurrency");
    assertEquals(getStats().learnerClientsCreated, 3, "each generate_lesson request receives its own isolated learner client");

    // Verify distinct user IDs & outbound Authorization headers across learner vs service requests
    const serviceWrites = dbWrites.filter((w) => w.table === "generated_lessons" || w.table === "ai_practice_items");
    assert(
      serviceWrites.every((w) => w.authHeader === "Bearer w5b4-service-role-key"),
      "all privileged generated_lessons / ai_practice_items writes use service_role Authorization header",
    );
    const learnerCourseReads = supabaseRequests.filter((r) => r.pathname === "/rest/v1/courses");
    assert(
      learnerCourseReads.some((r) => r.authHeader === "Bearer learner-jwt-user-A") &&
        learnerCourseReads.some((r) => r.authHeader === "Bearer learner-jwt-user-B"),
      "learner client requests carry isolated per-user Authorization Bearer JWT headers",
    );
    const createdBySet = new Set(
      dbWrites
        .filter((w) => w.table === "generated_lessons")
        .map((w) => (w.rows as Record<string, unknown>)?.created_by),
    );
    assert(
      createdBySet.has("00000000-0000-0000-0000-0000000005aa") &&
        createdBySet.has("00000000-0000-0000-0000-0000000005bb"),
      "concurrent user A and user B persist distinct created_by UUIDs without cross-user leakage",
    );

    const indexSource = await Deno.readTextFile(new URL("./index.ts", import.meta.url));
    const detectMatches = indexSource.match(/detectSessionInUrl:\s*false/g) ?? [];
    assert(
      detectMatches.length >= 2,
      "both service and learner Supabase clients explicitly configure detectSessionInUrl: false",
    );
  } finally {
    globalThis.fetch = originalFetch;
    resetCache();
    for (const key of envKeys) {
      const old = prevEnv.get(key);
      if (old === undefined) Deno.env.delete(key);
      else Deno.env.set(key, old);
    }
  }
});
