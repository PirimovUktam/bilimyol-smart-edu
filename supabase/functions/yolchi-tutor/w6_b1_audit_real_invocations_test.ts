// W6-B1 FIX-P1-43: real invocations replacing the static/tautological cases that
// used to live in src/__tests__/ProductionGeminiEdgeFunctionAudit.test.ts.
// index.ts depends on Deno globals and remote (https://) imports, so it can only be
// exercised under `deno test` (CI job `edge-functions`), never from Vitest.
import { buildProviderChain, handleTutorRequest, resetSupabaseClientCacheForTests } from "./index.ts";

function assert(cond: unknown, msg: string): asserts cond {
  if (!cond) throw new Error(`ASSERT FAILED: ${msg}`);
}

function assertEquals<T>(actual: T, expected: T, msg: string): void {
  if (actual !== expected) {
    throw new Error(`${msg}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
}

const ENV_KEYS = [
  "SUPABASE_URL",
  "SUPABASE_SERVICE_ROLE_KEY",
  "SUPABASE_ANON_KEY",
  "GEMINI_API_KEY",
  "GEMINI_MODEL",
  "AI_BASE_URL",
  "AI_API_KEY",
  "OPENCODE_API_KEY",
];

async function withEnv(values: Record<string, string>, run: () => Promise<void> | void): Promise<void> {
  const previous = new Map<string, string | undefined>();
  for (const key of ENV_KEYS) {
    previous.set(key, Deno.env.get(key));
    Deno.env.delete(key);
  }
  for (const [key, value] of Object.entries(values)) Deno.env.set(key, value);
  try {
    await run();
  } finally {
    for (const key of ENV_KEYS) {
      const old = previous.get(key);
      if (old === undefined) Deno.env.delete(key);
      else Deno.env.set(key, old);
    }
  }
}

function collectKeys(value: unknown, out: Set<string> = new Set()): Set<string> {
  if (Array.isArray(value)) {
    for (const item of value) collectKeys(item, out);
  } else if (value && typeof value === "object") {
    for (const [key, nested] of Object.entries(value)) {
      out.add(key);
      collectKeys(nested, out);
    }
  }
  return out;
}

const json = (body: unknown, status = 200) =>
  new Response(typeof body === "string" ? body : JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

Deno.test("W6-B1 FIX-P1-43: Gemini is the primary provider and defaults to gemini-3.6-flash unless GEMINI_MODEL overrides it", async () => {
  await withEnv({ GEMINI_API_KEY: "w6b1-gemini-key" }, () => {
    const chain = buildProviderChain();
    assert(chain.length >= 1, "a configured GEMINI_API_KEY yields at least one provider");
    assertEquals(chain[0].provider, "gemini", "Gemini is the primary provider");
    assertEquals(chain[0].model, "gemini-3.6-flash", "default Gemini model");
    assert(
      chain[0].url.startsWith("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.6-flash:"),
      `Gemini requests go only to generativelanguage.googleapis.com, got ${chain[0].url}`,
    );
  });
  await withEnv({ GEMINI_API_KEY: "w6b1-gemini-key", GEMINI_MODEL: "  gemini-2.5-pro  " }, () => {
    assertEquals(buildProviderChain()[0].model, "gemini-2.5-pro", "trimmed GEMINI_MODEL secret overrides the default");
  });
  await withEnv({}, () => {
    assertEquals(buildProviderChain().length, 0, "no provider without credentials");
  });
});

Deno.test("W6-B1 FIX-P1-43: generate_lesson looks up the cache by the exact compound key and never returns answer keys", async () => {
  const cacheLookups: URLSearchParams[] = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url);
    const method = (init?.method ?? (input instanceof Request ? input.method : "GET")).toUpperCase();
    if (url.origin === "https://mock-w6b1.supabase.local") {
      if (url.pathname === "/auth/v1/user") {
        return json({ id: "00000000-0000-0000-0000-0000000006b1", email: "w6b1@example.invalid" });
      }
      if (url.pathname === "/rest/v1/rpc/consume_tutor_quota") return json("true");
      if (url.pathname.startsWith("/rest/v1/rpc/")) return json("null");
      if (url.pathname === "/rest/v1/courses") {
        return json({ id: "course_eng_01", title: "Ingliz tili", description: "English" });
      }
      if (url.pathname === "/rest/v1/skills") {
        return json({ id: "skill_eng_vocab", course_id: "course_eng_01", name: "Vocabulary", description: "Words" });
      }
      if (url.pathname === "/rest/v1/generated_lessons") {
        if (method === "GET") {
          cacheLookups.push(url.searchParams);
          return json("null");
        }
        const parsed = init?.body ? JSON.parse(String(init.body)) : null;
        return json([parsed], 201);
      }
      if (url.pathname === "/rest/v1/ai_practice_items" || url.pathname === "/rest/v1/questions") {
        const parsed = init?.body ? JSON.parse(String(init.body)) : null;
        return json(Array.isArray(parsed) ? parsed : [parsed], 201);
      }
      return json("[]");
    }
    assert(url.hostname === "generativelanguage.googleapis.com", `unexpected outbound host ${url.hostname}`);
    assert(url.pathname.includes("/models/gemini-3.6-flash:"), `default model used for generation, got ${url.pathname}`);
    const question = (id: string, text: string, options: string[], correctIndex: number) => ({
      id,
      text,
      options,
      correctIndex,
      correct_index: correctIndex,
      correctOption: options[correctIndex],
      explanation: `${options[correctIndex]} is correct.`,
    });
    const questions = [
      question("q1", "Which word means salom?", ["Hello", "Goodbye", "Night", "Thanks"], 0),
      question("q2", "Which word means rahmat?", ["Bye", "Thanks", "Morning", "No"], 1),
      question("q3", "Which word means xayr?", ["Hello", "Please", "Goodbye", "Yes"], 2),
    ];
    return json({
      candidates: [{
        content: {
          parts: [{
            text: JSON.stringify({
              title: "English Greetings Practice",
              summary: "Greeting basics",
              objective: "Master greetings",
              estimatedMinutes: 15,
              steps: [
                { id: "s1", type: "explanation", title: "Greetings Intro", content: "Hello and Good morning are polite English greetings used every day." },
                { id: "s2", type: "worked_example", title: "Dialogue Example", content: "Aziza says: Hello! Rustam replies: Good morning, Aziza!" },
                { id: "s3", type: "interactive_question", title: "Check 1", content: "Choose the greeting word.", interactiveQuestion: questions[0] },
              ],
              questions,
            }),
          }],
        },
      }],
    });
  };

  try {
    await withEnv({
      SUPABASE_URL: "https://mock-w6b1.supabase.local",
      SUPABASE_SERVICE_ROLE_KEY: "w6b1-service-role-key",
      SUPABASE_ANON_KEY: "w6b1-anon-key",
      GEMINI_API_KEY: "w6b1-gemini-key",
    }, async () => {
      resetSupabaseClientCacheForTests();
      const res = await handleTutorRequest(
        new Request("https://edge.local/yolchi-tutor", {
          method: "POST",
          headers: { Authorization: "Bearer learner-jwt-w6b1", "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "generate_lesson",
            courseId: "course_eng_01",
            skillId: "skill_eng_vocab",
            topic: "Greetings",
            difficulty: "medium",
            questionCount: 3,
            language: "uz",
          }),
        }),
      );
      if (res.status !== 200) throw new Error(`generate_lesson HTTP ${res.status}: ${await res.text()}`);
      const body = await res.json() as Record<string, unknown>;
      assertEquals(body.isFallback, false, "primary Gemini path (not deterministic fallback)");

      assertEquals(cacheLookups.length, 1, "exactly one cache lookup before generation");
      const lookup = cacheLookups[0];
      assertEquals(lookup.get("course_id"), "eq.course_eng_01", "cache key: course_id");
      assertEquals(lookup.get("skill_id"), "eq.skill_eng_vocab", "cache key: skill_id");
      assert(lookup.get("topic")?.startsWith("eq."), "cache key: topic");
      assert(lookup.get("level")?.startsWith("eq."), "cache key: level");
      assertEquals(lookup.get("difficulty"), "eq.medium", "cache key: difficulty");
      assertEquals(lookup.get("generation_model"), "eq.gemini-3.6-flash", "cache is scoped to the default model");

      const leaked = [...collectKeys(body)].filter((key) =>
        [
          "correctIndex",
          "correct_index",
          "correctOption",
          "correct_option",
          "correctOptionId",
          "correct_option_id",
          "correctAnswer",
          "correct_answer",
          "answer",
          "answerIndex",
          "answer_index",
          "acceptedAnswers",
          "accepted_answers",
          "orderedTokens",
          "ordered_tokens",
          "explanation",
        ].includes(key)
      );
      assertEquals(leaked.join(","), "", "learner response must not expose answer keys");
      const questions = body.questions as Array<Record<string, unknown>>;
      assert(Array.isArray(questions) && questions.length === 3, "all three generated questions are returned");
      for (const q of questions) {
        assert(Array.isArray(q.options) && (q.options as unknown[]).length === 4, "questions keep their 4 options");
      }
    });
  } finally {
    globalThis.fetch = originalFetch;
    resetSupabaseClientCacheForTests();
  }
});
