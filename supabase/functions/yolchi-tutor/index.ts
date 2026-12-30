// Supabase Edge Function: yolchi-tutor
// Real Google Gemini AI Integration for BilimYöl Smart Edu
// Capabilities: Error Diagnosis, Structured Question Generation, Targeted Reinforcement, Full Lesson Generation

import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient, type SupabaseClient } from "https://esm.sh/@supabase/supabase-js@2.39.0";
import { scopeFallbackQuestionId, stripAnswerKeys } from "./learner-content.ts";
import { isMathDraftGeneration, MATH_MASTERY_COURSE, readMathTutorAnswer, selectMathObjective } from "./math-pilot.ts";
import { updatedCourseText } from "./uzbek-alphabet.ts";
import {
  appendUzbekSpellingRuleIfNeeded,
  buildAskTutorSystemPrompt,
  buildDiagnoseMistakeFallback,
  buildDiagnoseMistakeSystemPrompt,
  buildLanguageOverrideNote,
  buildLessonDefaultFallbacks,
  buildLessonLanguageRule,
  buildQuestionTextPlaceholder,
  finalizeTutorResponse,
  isOriginAllowed,
  normalizeTutorLanguage,
  type TutorLanguage,
} from "./language-policy.ts";

// Allowed web origins. `APP_ORIGINS` is a comma-separated allowlist so staging
// and production frontends can both call the function without opening CORS to
// `*` or every `*.vercel.app` deployment. `APP_ORIGIN` (singular) is kept for
// backward compatibility. Falls back to the production marketing origin.
const allowedOrigins = (() => {
  const raw = Deno.env.get("APP_ORIGINS") || Deno.env.get("APP_ORIGIN")
    || "https://app.bilimyol.uz,https://bilimyol-smart-edu.vercel.app";
  return new Set([...raw.split(",").map((o) => o.trim().replace(/\/$/, "")).filter(Boolean), "https://bilimyol.uz", "https://www.bilimyol.uz"]);
})();

function corsHeaders(req?: Request) {
  const origin = req?.headers.get("Origin")?.replace(/\/$/, "");
  const allowOrigin = origin && isOriginAllowed(origin, allowedOrigins, Deno.env.get("SUPABASE_URL"));
  return {
    ...(allowOrigin ? { "Access-Control-Allow-Origin": origin } : {}),
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}

// Central Model Configuration (Default: Google Gemini 3.6 Flash)
// Docs: https://ai.google.dev/gemini-api/docs/models (gemini-3.6-flash = stable).
// Override only via Supabase Edge secret: `supabase secrets set GEMINI_MODEL=<model-id>`.
// GEMINI_API_KEY is read exclusively from Deno.env (Edge secret) below — never logged, never bundled.
const AI_BASE_URL = (Deno.env.get("AI_BASE_URL") || "").replace(/\/$/, "");
const GEMINI_MODEL = (Deno.env.get("AI_MODEL") || Deno.env.get("GEMINI_MODEL") || "").trim() || "gemini-3.6-flash";
const OPENCODE_BASE_URL = (Deno.env.get("OPENCODE_BASE_URL") || "https://opencode.ai/zen/v1").replace(/\/$/, "");
const OPENCODE_MODEL = (Deno.env.get("OPENCODE_MODEL") || "").trim() || "glm-5.3-flash-free";

const MAX_REQUEST_BYTES = 32 * 1024;
const MAX_TEXT_LENGTH = 4000;
const MAX_ID_LENGTH = 128;

// Request Types
interface DiagnoseMistakeRequest {
  action?: "diagnose_mistake";
  courseId: string;
  skillId: string;
  questionId?: string;
  questionText: string;
  selectedOption: string;
  correctOption: string;
  explanation?: string;
  language?: TutorLanguage;
}

interface GenerateQuestionRequest {
  action: "generate_question";
  courseId: string;
  skillId: string;
  skillName?: string;
  difficulty: "easy" | "medium" | "hard";
  language?: TutorLanguage;
  learnerScore?: number;
  recentMistakes?: string[];
}

interface GenerateReinforcementRequest {
  action: "generate_reinforcement";
  courseId: string;
  skillId: string;
  skillName?: string;
  misconceptionTitle?: string;
  previousQuestionText?: string;
  mistakeExplanation?: string;
  language?: TutorLanguage;
}

interface GenerateLessonRequest {
  action: "generate_lesson";
  courseId: string;
  skillId: string;
  topic?: string;
  level?: string;
  difficulty?: "easy" | "medium" | "hard" | number;
  questionCount?: number;
  language?: string;
  learnerScore?: number;
  recentMistakes?: string[];
}

interface AskTutorRequest {
  action: "askTutor";
  message: string;
  language?: TutorLanguage;
  courseId?: string;
  skillId?: string;
  lessonId?: string;
  history?: { sender: "user" | "ai"; text: string }[];
}

interface GenerateQuestionVariantRequest {
  action: "generate_question_variant";
  courseId: string;
  skillId: string;
  lessonId: string;
  questionId: string;
  requestKey: string;
}

class TutorHttpError extends Error {
  constructor(readonly status: number, message: string) {
    super(message);
  }
}

async function readPayload(req: Request): Promise<Record<string, unknown>> {
  const tooLarge = () => new TutorHttpError(413, "Sörov hajmi juda katta.");
  if (Number(req.headers.get("content-length")) > MAX_REQUEST_BYTES) throw tooLarge();
  const body = req.body?.getReader();
  if (!body) throw new TutorHttpError(400, "Sörov ma’lumoti yöq.");
  const decoder = new TextDecoder();
  let raw = "";
  let bytes = 0;
  try {
    for (;;) {
      const { done, value } = await body.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > MAX_REQUEST_BYTES) {
        await body.cancel();
        throw tooLarge();
      }
      raw += decoder.decode(value, { stream: true });
    }
    const payload = JSON.parse(raw + decoder.decode());
    if (!payload || typeof payload !== "object" || Array.isArray(payload)) throw new Error();
    return payload;
  } catch (error) {
    if (error instanceof TutorHttpError) throw error;
    throw new TutorHttpError(400, "Sörov formati notöğri.");
  } finally {
    body.releaseLock();
  }
}

const isId = (value: unknown): value is string =>
  typeof value === "string" && value.trim() !== "" && value.length <= MAX_ID_LENGTH;

const isText = (value: unknown): value is string =>
  typeof value === "string" && value.trim() !== "" && value.length <= MAX_TEXT_LENGTH;

async function getCourse(client: SupabaseClient, courseId: string) {
  const { data, error } = await client.from("courses").select("id,title,subject")
    .eq("id", courseId).eq("is_active", true).maybeSingle();
  if (error) throw error;
  if (!data) throw new TutorHttpError(404, "Fan topilmadi.");
  return data;
}

async function getSkill(client: SupabaseClient, courseId: string, skillId: string) {
  const { data, error } = await client.from("skills").select("id,name")
    .eq("id", skillId).eq("course_id", courseId).maybeSingle();
  if (error) throw error;
  if (!data) throw new TutorHttpError(404, "Mavzu tanlangan fanda topilmadi.");
  return data;
}

serve(async (req: Request) => {
  const origin = req.headers.get("Origin")?.replace(/\/$/, "");
  const headers = { ...corsHeaders(req), "Content-Type": "application/json", "Cache-Control": "no-store" };
  const json = (value: unknown, status = 200) =>
    new Response(JSON.stringify(value), { status, headers });
  if (!isOriginAllowed(origin, allowedOrigins, Deno.env.get("SUPABASE_URL"))) {
    return json({ error: "origin_not_allowed" }, 403);
  }
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (req.method !== "POST") return json({ error: "Faqat POST sörovi qabul qilinadi." }, 405);

  const startTime = Date.now();
  const requestId = crypto.randomUUID();
  try {
    const token = req.headers.get("Authorization")?.match(/^Bearer (\S+)$/i)?.[1];
    if (!token) throw new TutorHttpError(401, "Yölçi AI uçun tizimga kiring.");

    const supabaseUrl = Deno.env.get("SUPABASE_URL");
    const supabaseServiceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
    const geminiApiKey = Deno.env.get("OPENCODE_API_KEY") || Deno.env.get("AI_API_KEY") || Deno.env.get("GEMINI_API_KEY");
    if (!supabaseUrl || !supabaseServiceKey || !anonKey) {
      throw new TutorHttpError(503, "Yölçi AI xizmati vaqtinça sozlanmagan.");
    }

    const service = createClient(supabaseUrl, supabaseServiceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
    const { data: { user } } = await service.auth.getUser(token);
    if (!user) throw new TutorHttpError(401, "Sessiya tugagan. Qayta kiring.");

    const { data: callerProfile, error: callerProfileError } = await service
      .from("profiles")
      .select("account_status")
      .eq("id", user.id)
      .maybeSingle();
    if (callerProfileError) throw callerProfileError;
    if (!callerProfile || callerProfile.account_status !== "active") {
      throw new TutorHttpError(
        403,
        "Hisobingiz vaqtinça töxtatilgan. Ma’muriyat bilan boğlaning. / Ваш аккаунт временно приостановлен. Обратитесь в администрацию.",
      );
    }

    const payload = await readPayload(req);
    const action = payload.action ?? "diagnose_mistake";
    if (typeof action !== "string" || ![
      "generate_lesson", "generate_question", "generate_reinforcement", "generate_question_variant", "askTutor", "diagnose_mistake",
    ].includes(action)) {
      throw new TutorHttpError(400, "Yölçi AI harakati noma’lum.");
    }
    for (const field of ["courseId", "skillId", "lessonId", "questionId"]) {
      if (payload[field] != null && !isId(payload[field])) {
        throw new TutorHttpError(400, "Fan, mavzu yoki savol identifikatori notöğri.");
      }
    }
    if (payload.requestKey != null && !isId(payload.requestKey)) {
      throw new TutorHttpError(400, "Sörov kaliti notöğri.");
    }
    if (action === "askTutor") {
      if (!isText(payload.message)) {
        throw new TutorHttpError(400, "Savol 1 dan 4000 tagaça belgi bölişi kerak.");
      }
      const history = payload.history ?? [];
      if (!Array.isArray(history) || history.length > 6 || history.some((entry) =>
        !entry || (entry.sender !== "user" && entry.sender !== "ai") || !isText(entry.text) || entry.text.length > 800
      )) {
        throw new TutorHttpError(400, "Suhbat tarixi formati notöğri.");
      }
      if (!geminiApiKey) throw new TutorHttpError(503, "Yölçi AI xizmati hozirça sozlanmagan.");
    }
    if (action !== "askTutor" && (!isId(payload.courseId) || !isId(payload.skillId))) {
      throw new TutorHttpError(400, "Fan va mavzuni körsating.");
    }
    if (action === "diagnose_mistake" && !isId(payload.questionId)) {
      throw new TutorHttpError(400, "Savol identifikatori kerak.");
    }
    if (action === "generate_question_variant") {
      if (!isId(payload.lessonId) || !isId(payload.questionId) || typeof payload.requestKey !== "string" || !/^[A-Za-z0-9_-]{1,80}$/.test(payload.requestKey)) {
        throw new TutorHttpError(400, "Variant yaratiş uçun lessonId, questionId va requestKey talab qilinadi.");
      }
      if (isMathDraftGeneration(payload.courseId, action) || !geminiApiKey) {
        logAudit({ requestId, userId: user.id, action, latency: Date.now() - startTime, status: 200 });
        return json({ status: "unavailable" });
      }
    } else if (isMathDraftGeneration(payload.courseId, action)) {
      throw new TutorHttpError(422, "Matematika maşqlarini ta’lim yölidan oçing. Yölçi AI şu darsdagi tuşunçani tuşuntira oladi.");
    }

    const { data: quota, error: quotaError } = await service.rpc("consume_tutor_quota", {
      p_user_id: user.id,
      p_lesson: action === "generate_lesson",
    });
    if (quotaError) throw quotaError;
    if (quota !== true) throw new TutorHttpError(429, "Sörovlar çegarasiga yetdingiz. Bir daqiqadan söng qayta urinib köring.");

    const learner = createClient(supabaseUrl, anonKey, {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { persistSession: false, autoRefreshToken: false },
    });

    const requestLanguage = normalizeTutorLanguage(payload.language);
    let result: unknown;
    if (action === "askTutor") {
      result = await handleAskTutor(
        { ...(payload as unknown as AskTutorRequest), language: requestLanguage },
        learner,
        user.id,
        geminiApiKey,
      );
    } else if (action === "generate_question_variant") {
      result = await handleGenerateQuestionVariant(
        {
          action: "generate_question_variant",
          courseId: payload.courseId as string,
          skillId: payload.skillId as string,
          lessonId: payload.lessonId as string,
          questionId: payload.questionId as string,
          requestKey: payload.requestKey as string,
        },
        user.id,
        service,
        geminiApiKey,
        requestLanguage,
      );
    } else if (action === "diagnose_mistake") {
      const { data: context, error } = await service.rpc("tutor_mistake_context", {
        p_user_id: user.id,
        p_course_id: payload.courseId,
        p_skill_id: payload.skillId,
        p_question_id: payload.questionId,
      });
      if (error) throw error;
      if (!context) throw new TutorHttpError(403, "Avval uşbu savolga javob topşiring.");
      result = await handleDiagnoseMistake({
        ...context,
        courseId: payload.courseId,
        skillId: payload.skillId,
        questionId: payload.questionId,
        language: requestLanguage,
      }, geminiApiKey);
    } else {
      const courseId = payload.courseId as string;
      const skillId = payload.skillId as string;
      const [, skill] = await Promise.all([
        getCourse(learner, courseId),
        getSkill(learner, courseId, skillId),
      ]);
      const difficulty = payload.difficulty === "easy" || payload.difficulty === "hard"
        ? payload.difficulty
        : action === "generate_lesson" && typeof payload.difficulty === "number"
          ? payload.difficulty <= 2 ? "easy" : payload.difficulty >= 4 ? "hard" : "medium"
          : "medium";
      if (action === "generate_lesson") {
        const level = payload.level === "beginner" || payload.level === "advanced" ? payload.level : "intermediate";
        result = await handleGenerateLesson(
          { action, courseId, skillId, topic: skill.name, level, difficulty, language: requestLanguage },
          user.id,
          service,
          geminiApiKey,
        );
      } else if (action === "generate_question") {
        result = await handleGenerateQuestion(
          { action, courseId, skillId, skillName: skill.name, difficulty, language: requestLanguage },
          service,
          geminiApiKey,
        );
      } else {
        result = await handleGenerateReinforcement(
          { action: "generate_reinforcement", courseId, skillId, skillName: skill.name, language: requestLanguage },
          service,
          geminiApiKey,
        );
      }
    }
    // Post-process Uzbek responses via finalizeTutorResponse (delegates to normalizeUzbekResponse for 'uz' only).
    const normalizedResult = finalizeTutorResponse(
      result,
      requestLanguage,
      typeof payload.courseId === "string" ? payload.courseId : undefined,
    );
    logAudit({ requestId, userId: user.id, action, latency: Date.now() - startTime, status: 200 });
    return json(normalizedResult);
  } catch (error) {
    if (error instanceof TutorHttpError) return json({ error: error.message, status: error.status }, error.status);
    console.error(`[Yölçi AI] Xizmat xatosi (sörov: ${requestId})`);
    return json({ error: "Yölçi AI vaqtinça işlamayapti. Qayta urinib köring.", status: 503 }, 503);
  }
});

// ==========================================
// ACTION: GENERATE FULL LESSON
// ==========================================
async function handleGenerateLesson(
  payload: GenerateLessonRequest,
  userId: string,
  service: SupabaseClient,
  geminiApiKey?: string,
) {
  const normalizedDifficulty = typeof payload.difficulty === "number"
    ? payload.difficulty <= 2 ? "easy" : payload.difficulty >= 4 ? "hard" : "medium"
    : (payload.difficulty || "medium");
  const normalizedLevel = payload.level || "intermediate";
  const normalizedTopic = payload.topic || payload.skillId;
  const questionCount = Math.min(10, Math.max(3, payload.questionCount || 5));
  const lessonLanguage = normalizeTutorLanguage(payload.language);

  // 1. Cache Check: Reuse cached AI lesson if exists for the requested language
  // Never serve deterministic fallback rows from cache so transient outages cannot poison future AI hits.
  try {
    const { data: cachedLesson } = await service
      .from("generated_lessons")
      .select("*")
      .eq("course_id", payload.courseId)
      .eq("skill_id", payload.skillId)
      .eq("topic", normalizedTopic)
      .eq("level", normalizedLevel)
      .eq("difficulty", normalizedDifficulty)
      .eq("language", lessonLanguage)
      .neq("generation_model", "deterministic-fallback")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (cachedLesson && cachedLesson.questions && Array.isArray(cachedLesson.questions)) {
      // Return sanitized client payload (WITHOUT correct answers)
      return sanitizeLessonForClient(cachedLesson);
    }
  } catch (cacheErr) {
    console.warn("[Yölçi AI] Cache check notice:", cacheErr);
  }

  // 2. If Gemini API key is missing, return deterministic fallback lesson
  if (!geminiApiKey) {
    return getDeterministicLessonForClient(
      payload.courseId,
      payload.skillId,
      normalizedTopic,
      normalizedDifficulty,
      lessonLanguage,
      service,
    );
  }

  // 3. Prompt Engineering for Google Gemini 3.6 Flash
  const lessonDefaults = buildLessonDefaultFallbacks(lessonLanguage);
  const languageNote = buildLanguageOverrideNote(lessonLanguage);
  const systemPrompt = `Sen Özbekistondagi eng ilğor ta’lim platformasi bölgan "BilimYöl Smart Edu"ning boş metodist va sun'iy intellekt öqituvçisisan.
Sening vazifang berilgan fan va mavzu böyiça töliq, pedagogik jihatdan mukammal, öquvçiga tuşunarli va interaktiv dars yaratişdir.

MUHIM TALABLAR:
${buildLessonLanguageRule(lessonLanguage)}
2. Dars bosqiçlari (steps):
   - 1-qadam: Asosiy tuşunça va ta'rif (type: "concept")
   - 2-qadam: Asosiy qoida yoki formula (type: "formula")
   - 3-qadam: Batafsil yeçilgan misol (type: "concept")
   - 4-qadam: Interaktiv vizual namuna yoki tuşuntiriş (type: "visual_example")
   - 5-qadam: Yakuniy mustahkamlaş savoli (type: "interactive_question")
3. Savollar (questions) röyxati:
   - Aniq ${questionCount} ta köp variantli test savoli bölişi şart.
   - Har bir savolda aynan 4 ta variant (options) bölişi lozim.
   - Variantlar içida javob kaliti, A/B/C/D harfi yoki işora yozilmasin.
   - correctIndex 0 dan 3 gaça bölgan bitta töğri indeks bölişi kerak.
   - explanation maydonida töliq yeçim berilsin.

Javobingni FAQAT quyidagi JSON schema formatida qaytar:
{
  "title": "Dars sarlavhasi (masalan: Çiziqli funksiyalar va ularning grafigi)",
  "topic": "${normalizedTopic}",
  "level": "${normalizedLevel}",
  "difficulty": "${normalizedDifficulty}",
  "objective": "Uşbu darsdan közlangan asosiy pedagogik maqsad",
  "summary": "Darsning 2-3 jumlali qisqaça mazmuni",
  "estimatedMinutes": 15,
  "steps": [
    {
      "id": "step_1",
      "stepNumber": 1,
      "type": "concept",
      "title": "Mavzu bilan tanişiş",
      "content": "Batafsil tuşuntiriş...",
      "highlightNotes": ["Muhim qoida 1", "Muhim qoida 2"]
    },
    {
      "id": "step_2",
      "stepNumber": 2,
      "type": "formula",
      "title": "Asosiy formula",
      "content": "Formula tuşuntirişi",
      "formulaData": {
        "latex": "f(x) = kx + b",
        "description": "Çiziqli funksiyaning umumiy körinişi",
        "variables": [
          {"symbol": "k", "meaning": "Burçak koeffitsiyenti"},
          {"symbol": "b", "meaning": "Ozod had"}
        ]
      }
    },
    {
      "id": "step_3",
      "stepNumber": 3,
      "type": "concept",
      "title": "Misol tahlili",
      "content": "Misol: f(x) = 2x + 3 berilgan..."
    },
    {
      "id": "step_4",
      "stepNumber": 4,
      "type": "visual_example",
      "title": "Grafik körinişi",
      "content": "Funksiya grafigining fazodagi holati",
      "visualModelData": {
        "type": "function_graph",
        "functionExpr": "2x + 3"
      }
    },
    {
      "id": "step_5",
      "stepNumber": 5,
      "type": "interactive_question",
      "title": "Mustahkamlaş savoli",
      "content": "Örganganlaringizni tekşiring"
    }
  ],
  "questions": [
    {
      "id": "q1",
      "text": "Savol matni",
      "formulaLatex": "f(x) = 2x + 3",
      "options": ["Variant 1", "Variant 2", "Variant 3", "Variant 4"],
      "correctIndex": 0,
      "difficulty": "${normalizedDifficulty}",
      "explanation": "Töliq yeçim"
    }
  ]
}${languageNote}`;

  const userPrompt = `Fan: ${payload.courseId}
Könikma: ${payload.skillId}
Mavzu: ${normalizedTopic}
Öquvçi darajasi: ${normalizedLevel}
Qiyinçilik darajasi: ${normalizedDifficulty}
Öquvçi özlaştiriş balli: ${payload.learnerScore ?? 50}%
Talab etiladigan savollar soni: ${questionCount}`;

  const rawJson = await callGeminiAPI(systemPrompt, userPrompt, geminiApiKey, undefined, lessonLanguage);
  if (!rawJson) {
    return getDeterministicLessonForClient(
      payload.courseId,
      payload.skillId,
      normalizedTopic,
      normalizedDifficulty,
      lessonLanguage,
      service,
    );
  }

  try {
    const parsed = JSON.parse(rawJson);

    // 4. Strict Schema & Pedagogical Validation
    if (
      !parsed.title ||
      !Array.isArray(parsed.steps) ||
      parsed.steps.length < 3 ||
      !Array.isArray(parsed.questions) ||
      parsed.questions.length < 3
    ) {
      console.warn("[Yölçi AI] AI output failed structural validation, using fallback");
      return getDeterministicLessonForClient(
        payload.courseId,
        payload.skillId,
        normalizedTopic,
        normalizedDifficulty,
        lessonLanguage,
        service,
      );
    }

    // Validate and sanitize questions
    const validQuestions = [];
    for (let i = 0; i < parsed.questions.length; i++) {
      const q = parsed.questions[i];
      if (
        q.text &&
        Array.isArray(q.options) &&
        q.options.length === 4 &&
        Number.isInteger(q.correctIndex) &&
        q.correctIndex >= 0 &&
        q.correctIndex <= 3
      ) {
        const qId = `q_ai_${Date.now()}_${i + 1}`;
        validQuestions.push({
          id: qId,
          course_id: payload.courseId,
          skill_id: payload.skillId,
          text: q.text,
          formula_latex: q.formulaLatex || null,
          options: q.options,
          correct_index: q.correctIndex,
          difficulty: q.difficulty || normalizedDifficulty,
          explanation: q.explanation || lessonDefaults.explanation,
        });
      }
    }

    if (validQuestions.length < 3) {
      return getDeterministicLessonForClient(
        payload.courseId,
        payload.skillId,
        normalizedTopic,
        normalizedDifficulty,
        lessonLanguage,
        service,
      );
    }

    const lessonId = `lesson_ai_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

    // 5. Persist to Database with Server-Side Correct Answers. A generated
    // lesson is not valid content until every answer key is persisted; do not
    // return a client-visible question that the scoring RPC cannot resolve.
    const { error: lessonError } = await service.from("generated_lessons").insert({
      id: lessonId,
      course_id: payload.courseId,
      skill_id: payload.skillId,
      topic: normalizedTopic,
      level: normalizedLevel,
      difficulty: normalizedDifficulty,
      language: lessonLanguage,
      title: parsed.title,
      summary: parsed.summary || parsed.title,
      objective: parsed.objective || lessonDefaults.objective,
      estimated_minutes: parsed.estimatedMinutes || 15,
      steps: parsed.steps,
      questions: validQuestions,
      generation_model: GEMINI_MODEL,
      created_by: userId !== "anonymous" ? userId : null,
    });
    if (lessonError) throw lessonError;

    // Also insert questions into public.questions for anti-cheat verification
    for (const vq of validQuestions) {
      const { error: questionError } = await service.from("questions").upsert({
        id: vq.id,
        course_id: vq.course_id,
        skill_id: vq.skill_id,
        text: vq.text,
        formula_latex: vq.formula_latex,
        options: vq.options,
        correct_index: vq.correct_index,
        difficulty: vq.difficulty,
        explanation: vq.explanation,
        is_placement: false,
      });
      if (questionError) throw questionError;
    }

    // 6. Return Sanitized Payload (WITHOUT correctIndex to prevent client cheating)
    return {
      lessonId,
      courseId: payload.courseId,
      skillId: payload.skillId,
      topic: normalizedTopic,
      level: normalizedLevel,
      difficulty: normalizedDifficulty,
      title: parsed.title,
      summary: parsed.summary || parsed.title,
      objective: parsed.objective || lessonDefaults.objective,
      estimatedMinutes: parsed.estimatedMinutes || 15,
       steps: parsed.steps.map((step: any) => {
         const safeStep = stripAnswerKeys(step);
         const rawQuestion = step?.interactiveQuestion || step?.interactive_question;
         return {
           ...safeStep,
           interactiveQuestion: rawQuestion ? stripAnswerKeys(rawQuestion) : undefined,
         };
       }),
      questions: validQuestions.map((q) => ({
        id: q.id,
        courseId: q.course_id,
        skillId: q.skill_id,
        text: q.text,
        formulaLatex: q.formula_latex,
        options: q.options,
        difficulty: q.difficulty,
        isAiGenerated: true,
      })),
      isAiGenerated: true,
      model: GEMINI_MODEL,
    };
  } catch {
    return getDeterministicLessonForClient(
      payload.courseId,
      payload.skillId,
      normalizedTopic,
      normalizedDifficulty,
      lessonLanguage,
      service,
    );
  }
}

// ==========================================
// ACTION: DIAGNOSE MISTAKE
// ==========================================
async function handleDiagnoseMistake(payload: DiagnoseMistakeRequest, geminiApiKey?: string) {
  const language = normalizeTutorLanguage(payload.language);
  const fallback = buildDiagnoseMistakeFallback(payload, language);
  if (!geminiApiKey) return fallback;

  const isTurkish = payload.courseId === "course_turkish_01";
  const systemPrompt = buildDiagnoseMistakeSystemPrompt({ language, isTurkish });
  const rawJson = await callGeminiAPI(systemPrompt, JSON.stringify(payload), geminiApiKey, undefined, language);
  if (!rawJson) return fallback;
  try {
    const parsed = JSON.parse(rawJson);
    if (!isText(parsed?.title) || !isText(parsed.explanation)) return fallback;
    return {
      ...fallback,
      title: parsed.title,
      explanation: parsed.explanation,
      remediationStep: isText(parsed.remediationStep) ? parsed.remediationStep : fallback.remediationStep,
      suggestedAction: isText(parsed.suggestedAction) ? parsed.suggestedAction : fallback.suggestedAction,
      motivation: isText(parsed.motivation) ? parsed.motivation : undefined,
      isDeterministicFallback: false,
    };
  } catch {
    return fallback;
  }
}

// ==========================================
// ACTION: GENERATE QUESTION
// ==========================================
async function handleGenerateQuestion(
  payload: GenerateQuestionRequest,
  service: SupabaseClient,
  geminiApiKey?: string,
) {
  const questionLanguage = normalizeTutorLanguage(payload.language);
  if (!geminiApiKey) {
    return getPersistedDeterministicQuestionFallback(
      payload.courseId,
      payload.skillId,
      payload.difficulty,
      questionLanguage,
      service,
    );
  }

  const questionLanguageNote = buildLanguageOverrideNote(questionLanguage);
  const systemPrompt = `Sen BilimYöl Smart Edu platformasining professional test tuzuvçisisan.
Belgilangan könikma va qiyinçilik darajasi böyiça 1 ta yangi, töliq tekşirilgan va 100% töğri test savolini tuz.
Variantlar (options) içida HEÇ QANDAY javob kaliti yoki işora bölmasin.
Javobingni FAQAT quyidagi JSON formatida qaytar:
{
  "text": "${buildQuestionTextPlaceholder(questionLanguage)}",
  "formulaLatex": "Matematik formula (ixtiyoriy, masalan: f(x) = 3x - 2)",
  "options": ["Toza variant 1", "Toza variant 2", "Toza variant 3", "Toza variant 4"],
  "correctIndex": 0,
  "difficulty": "${payload.difficulty}",
  "explanation": "Töğri yeçim va pedagogik tuşuntiriş"
}${questionLanguageNote}`;

  const userPrompt = `Könikma ID: ${payload.skillId}
Könikma nomi: ${payload.skillName || payload.skillId}
Qiyinçilik darajasi: ${payload.difficulty}
Öquvçi balli: ${payload.learnerScore ?? 50}%`;

  const rawJson = await callGeminiAPI(systemPrompt, userPrompt, geminiApiKey, undefined, questionLanguage);
  if (!rawJson) {
    return getPersistedDeterministicQuestionFallback(
      payload.courseId,
      payload.skillId,
      payload.difficulty,
      questionLanguage,
      service,
    );
  }

  try {
    const parsed = JSON.parse(rawJson);
    if (
      !parsed.text ||
      !Array.isArray(parsed.options) ||
      parsed.options.length !== 4 ||
      !Number.isInteger(parsed.correctIndex) ||
      parsed.correctIndex < 0 ||
      parsed.correctIndex > 3 ||
      !parsed.explanation
    ) {
      return getPersistedDeterministicQuestionFallback(
        payload.courseId,
        payload.skillId,
        payload.difficulty,
        questionLanguage,
        service,
      );
    }

    const questionId = `q_gen_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

    const { error: questionError } = await service.from("questions").insert({
      id: questionId,
      course_id: payload.courseId,
      skill_id: payload.skillId,
      text: parsed.text,
      options: parsed.options,
      correct_index: parsed.correctIndex,
      difficulty: payload.difficulty,
      explanation: parsed.explanation,
      formula_latex: parsed.formulaLatex || null,
      is_placement: false,
    });
    if (questionError) throw questionError;

    // Return to client WITHOUT correctIndex for security
    return {
      id: questionId,
      courseId: payload.courseId,
      skillId: payload.skillId,
      text: parsed.text,
      formulaLatex: parsed.formulaLatex || null,
      options: parsed.options,
      difficulty: payload.difficulty,
      isAiGenerated: true,
    };
  } catch {
    return getPersistedDeterministicQuestionFallback(
      payload.courseId,
      payload.skillId,
      payload.difficulty,
      questionLanguage,
      service,
    );
  }
}

// ==========================================
// ACTION: GENERATE REINFORCEMENT
// ==========================================
async function handleGenerateReinforcement(
  payload: GenerateReinforcementRequest,
  service: SupabaseClient,
  geminiApiKey?: string,
) {
  const reinforcementLanguage = normalizeTutorLanguage(payload.language);
  if (!geminiApiKey) {
    return getPersistedDeterministicQuestionFallback(
      payload.courseId,
      payload.skillId,
      "easy",
      reinforcementLanguage,
      service,
    );
  }

  const reinforcementLanguageNote = buildLanguageOverrideNote(reinforcementLanguage);
  const systemPrompt = `Sen BilimYöl Smart Edu tizimining mustahkamlovçi maşq tuzuvçi pedagogik intellektisan.
Öquvçi oldingi misolda xato qildi. Uşbu xatoni bartaraf etiş uçun moslaştirilgan 1 ta sodda mustahkamlaş misolini tuz.
Variantlar içida javob kaliti bölmasin.
Javobingni FAQAT quyidagi JSON formatida qaytar:
{
  "text": "${buildQuestionTextPlaceholder(reinforcementLanguage)}",
  "formulaLatex": "Formula",
  "options": ["Variant 1", "Variant 2", "Variant 3", "Variant 4"],
  "correctIndex": 0,
  "difficulty": "easy",
  "explanation": "Qisqa tuşuntiriş"
}${reinforcementLanguageNote}`;

  const userPrompt = `Könikma: ${payload.skillId}
Aniqlangan xatolik: ${payload.misconceptionTitle || 'Umumiy xatolik'}
Oldingi savol: ${payload.previousQuestionText || ''}`;

  const rawJson = await callGeminiAPI(systemPrompt, userPrompt, geminiApiKey, undefined, reinforcementLanguage);
  if (!rawJson) {
    return getPersistedDeterministicQuestionFallback(
      payload.courseId,
      payload.skillId,
      "easy",
      reinforcementLanguage,
      service,
    );
  }

  try {
    const parsed = JSON.parse(rawJson);
    if (
      !parsed.text ||
      !Array.isArray(parsed.options) ||
      parsed.options.length !== 4 ||
      !Number.isInteger(parsed.correctIndex) ||
      parsed.correctIndex < 0 ||
      parsed.correctIndex > 3 ||
      !parsed.explanation
    ) {
      return getPersistedDeterministicQuestionFallback(
        payload.courseId,
        payload.skillId,
        "easy",
        reinforcementLanguage,
        service,
      );
    }

    const questionId = `q_reinf_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

    const { error: questionError } = await service.from("questions").insert({
      id: questionId,
      course_id: payload.courseId,
      skill_id: payload.skillId,
      text: parsed.text,
      options: parsed.options,
      correct_index: parsed.correctIndex,
      difficulty: "easy",
      explanation: parsed.explanation,
      formula_latex: parsed.formulaLatex || null,
      is_placement: false,
    });
    if (questionError) throw questionError;

    return {
      id: questionId,
      courseId: payload.courseId,
      skillId: payload.skillId,
      text: parsed.text,
      formulaLatex: parsed.formulaLatex || null,
      options: parsed.options,
      difficulty: "easy",
      isAiGenerated: true,
    };
  } catch {
    return getPersistedDeterministicQuestionFallback(
      payload.courseId,
      payload.skillId,
      "easy",
      reinforcementLanguage,
      service,
    );
  }
}

// ==========================================
// ACTION: ASK TUTOR (Socratic AI Chat)
// ==========================================
async function handleAskTutor(
  payload: AskTutorRequest,
  client: SupabaseClient,
  userId: string,
  geminiApiKey?: string,
) {
  if (!geminiApiKey) throw new TutorHttpError(503, "Yölçi AI xizmati hozirça sozlanmagan.");
  const history = payload.history ?? [];
  if (!Array.isArray(history) || history.length > 6 || history.some((entry) =>
    !entry || (entry.sender !== "user" && entry.sender !== "ai") || !isText(entry.text) || entry.text.length > 800
  )) {
    throw new TutorHttpError(400, "Suhbat tarixi formati notöğri.");
  }

  const { data: preferences, error: preferencesError } = await client.from("learner_profiles")
    .select("selected_course_id,goal,initial_level").eq("user_id", userId).maybeSingle();
  if (preferencesError) throw preferencesError;
  const courseId = payload.courseId ?? preferences?.selected_course_id;
  const context: Record<string, unknown> = {
    learnerLevel: preferences?.initial_level ?? null,
    learningGoal: preferences?.goal ?? null,
  };
  const language = normalizeTutorLanguage(payload.language);
  const mathPilot = courseId === MATH_MASTERY_COURSE;
  if (mathPilot) {
    const { data, error } = await client.rpc("get_math_progression");
    if (error) throw error;
    const objective = selectMathObjective(data, payload.skillId, payload.lessonId);
    if (!objective) throw new TutorHttpError(403, "Savol beriş uçun ta’lim yölingizdagi oçiq mavzuni tanlang.");
    const isFoundation = objective.order_index <= 30;
    const needsReview = objective.mastery_state === "needs_review";
    context.course = language === "en" ? "Mathematics" : language === "ru" ? "Математика" : "Matematika";
    context.topic = objective.title;
    context.objective = objective.description;
    context.learnerLevel = language === "en"
      ? (isFoundation ? "foundation" : "within current unlocked topic")
      : language === "ru"
        ? (isFoundation ? "базовый" : "в рамках текущей темы")
        : (isFoundation ? "tayanç" : "joriy mavzu doirasida");
    context.teachingMethod = language === "en"
      ? (needsReview
        ? "Give a brief foundation explanation and a different step-by-step worked example."
        : "Give one short worked example and a guiding question for the learner to answer independently.")
      : language === "ru"
        ? (needsReview
          ? "Краткое базовое объяснение и другой пошагово разобранный пример."
          : "Один короткий пример и наводящий вопрос для самостоятельного ответа ученика.")
        : (needsReview
          ? "Qisqa tayanç tuşuntiriş va qadamma-qadam işlangan boşqa bir misol."
          : "Bitta qisqa misol va öquvçi mustaqil javob berişi uçun yönaltiruvçi savol.");
  } else if (courseId) {
    const [course, topic, skills, scores, mistakes] = await Promise.all([
      getCourse(client, courseId),
      payload.skillId ? getSkill(client, courseId, payload.skillId) : null,
      client.from("skills").select("id,name").eq("course_id", courseId),
      client.from("learner_skill_scores").select("skill_id,score")
        .eq("user_id", userId).eq("course_id", courseId).order("score").limit(4),
      client.from("answer_attempts").select("skill_id")
        .eq("user_id", userId).eq("course_id", courseId).eq("is_correct", false)
        .order("created_at", { ascending: false }).limit(8),
    ]);
    if (skills.error || scores.error || mistakes.error) throw skills.error || scores.error || mistakes.error;
    const skillNames = new Map(skills.data.map((skill) => [skill.id, skill.name]));
    context.course = course.title;
    context.topic = topic?.name ?? null;
    context.assessedSkills = scores.data.flatMap((row) => {
      const skill = skillNames.get(row.skill_id);
      return skill ? [{ skill, score: row.score }] : [];
    });
    context.recentMistakeTopics = [...new Set(
      mistakes.data.map((row) => skillNames.get(row.skill_id)).filter(Boolean)
    )].slice(0, 4);
  }

  const turkishPartner = courseId === "course_turkish_01";
  const systemPrompt = buildAskTutorSystemPrompt({ language, mathPilot, turkishPartner });
  let answer: string | null = null;
  await callGeminiAPI(systemPrompt, JSON.stringify({
    context,
    history: history.map(({ sender, text }) => ({ sender, text })),
    question: payload.message.trim(),
  }), geminiApiKey, (completion) => {
    answer = extractTutorAnswer(completion, mathPilot);
    return Boolean(answer);
  }, language);
  if (answer) return { tutorName: "Yölçi AI", answer, isAiGenerated: true, isDeterministicFallback: false };
  throw new TutorHttpError(503, "Yölçi AI javob bera olmadi. Qayta urinib köring.");
}

function sanitizeJsonStringLiterals(input: string): string {
  let out = "";
  let inString = false;
  for (let i = 0; i < input.length; i++) {
    const ch = input[i];
    if (!inString) {
      if (ch === '"') inString = true;
      out += ch;
      continue;
    }
    if (ch === "\\") {
      const next = input[i + 1] ?? "";
      const isUnicode = next === "u" && /^[0-9a-fA-F]{4}$/.test(input.slice(i + 2, i + 6));
      if ('"\\/bfnrt'.includes(next) || isUnicode) {
        out += "\\" + next;
        i++;
      } else {
        out += "\\\\";
      }
      continue;
    }
    if (ch === "\n") {
      out += "\\n";
    } else if (ch === "\r") {
      out += "\\r";
    } else if (ch === "\t") {
      out += "\\t";
    } else {
      if (ch === '"') inString = false;
      out += ch;
    }
  }
  return out;
}

function extractTutorAnswer(rawJson: string, mathPilot = false): string | null {
  const candidates = [rawJson, sanitizeJsonStringLiterals(rawJson)];
  for (const candidate of candidates) {
    try {
      const parsed = JSON.parse(candidate);
      if (mathPilot) return readMathTutorAnswer(parsed);
      if (parsed && typeof parsed.answer === "string") {
        const clean = parsed.answer.trim();
        if (isText(clean)) return clean;
      }
    } catch {
      // Try next recovery strategy.
    }
  }
  if (mathPilot) return null;
  const match = rawJson.match(/"answer"\s*:\s*"([\s\S]*?)"\s*(?:,\s*"[^"]+"\s*:|[\r\n]*\}\s*$)/);
  if (match?.[1]) {
    const recovered = match[1].replace(/\\n/g, "\n").replace(/\\"/g, '"').replace(/\\\\/g, "\\").trim();
    if (isText(recovered)) return recovered;
  }
  const trimmed = rawJson.trim();
  if (!trimmed.startsWith("{") && isText(trimmed)) {
    return trimmed;
  }
  return null;
}

// ==========================================
// GEMINI HTTP API CALLER
// ==========================================
const GEMINI_TIMEOUT_MS = 45000;

interface AIProviderCandidate {
  kind: "openai" | "gemini";
  url: string;
  apiKey: string;
  model: string;
  timeoutMs: number;
}

function buildProviderChain(fallbackApiKey: string): AIProviderCandidate[] {
  const candidates: AIProviderCandidate[] = [];
  const openCodeKey = (Deno.env.get("OPENCODE_API_KEY") || "").trim();
  const aiApiKey = (Deno.env.get("AI_API_KEY") || "").trim();
  const googleKey = (Deno.env.get("GEMINI_API_KEY") || "").trim();

  if (openCodeKey) {
    candidates.push({
      kind: "openai",
      url: OPENCODE_BASE_URL + "/chat/completions",
      apiKey: openCodeKey,
      model: OPENCODE_MODEL,
      timeoutMs: 12000,
    });
    if (OPENCODE_MODEL !== "deepseek-v4.1-flash-free") {
      candidates.push({
        kind: "openai",
        url: OPENCODE_BASE_URL + "/chat/completions",
        apiKey: openCodeKey,
        model: "deepseek-v4.1-flash-free",
        timeoutMs: 12000,
      });
    }
  }

  if (AI_BASE_URL && aiApiKey) {
    candidates.push({
      kind: "openai",
      url: AI_BASE_URL + "/chat/completions",
      apiKey: aiApiKey,
      model: GEMINI_MODEL,
      timeoutMs: 25000,
    });
    if (GEMINI_MODEL !== "glm-5.3-flash") {
      candidates.push({
        kind: "openai",
        url: AI_BASE_URL + "/chat/completions",
        apiKey: aiApiKey,
        model: "glm-5.3-flash",
        timeoutMs: 15000,
      });
    }
  }

  if (googleKey) {
    const googleModel = (Deno.env.get("GEMINI_MODEL") || "").trim() || "gemini-3.6-flash";
    candidates.push({
      kind: "gemini",
      url: `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(googleModel)}:generateContent`,
      apiKey: googleKey,
      model: googleModel,
      timeoutMs: 20000,
    });
  }

  if (candidates.length === 0 && fallbackApiKey) {
    candidates.push(AI_BASE_URL ? {
      kind: "openai",
      url: AI_BASE_URL + "/chat/completions",
      apiKey: fallbackApiKey,
      model: GEMINI_MODEL,
      timeoutMs: GEMINI_TIMEOUT_MS,
    } : {
      kind: "gemini",
      url: `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(GEMINI_MODEL)}:generateContent`,
      apiKey: fallbackApiKey,
      model: GEMINI_MODEL,
      timeoutMs: GEMINI_TIMEOUT_MS,
    });
  }

  return candidates;
}

async function fetchProviderCompletion(
  candidate: AIProviderCandidate,
  systemPrompt: string,
  userPrompt: string,
  interactive: boolean,
): Promise<string | null> {
  // Prompt-Injection defense: system instructions are passed through the
  // provider's dedicated system role / system_instruction channel.
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), candidate.timeoutMs);

  try {
    const isOpenAI = candidate.kind === "openai";
    const res = await fetch(candidate.url, {
      method: "POST",
      headers: isOpenAI
        ? { "Content-Type": "application/json", Authorization: `Bearer ${candidate.apiKey}` }
        : { "Content-Type": "application/json", "x-goog-api-key": candidate.apiKey },
      signal: controller.signal,
      body: JSON.stringify(isOpenAI ? {
        model: candidate.model,
        messages: [{ role: "system", content: systemPrompt }, { role: "user", content: userPrompt }],
        temperature: 0.2,
        max_tokens: interactive ? 1000 : 2500,
      } : {
        system_instruction: {
          parts: [{ text: systemPrompt }],
        },
        contents: [
          {
            role: "user",
            parts: [{ text: userPrompt }],
          },
        ],
        generationConfig: {
          temperature: 0.2,
          maxOutputTokens: interactive ? 1000 : 2500,
          ...(interactive && /^gemini-3\./.test(candidate.model)
            ? { thinkingConfig: { thinkingLevel: "LOW" } }
            : {}),
          responseMimeType: "application/json",
        },
      }),
    });
    if (!res.ok) {
      console.warn(`[Yölçi AI] Model API returned status ${res.status} (${candidate.kind}, ${candidate.model})`);
      return null;
    }
    const data = await res.json();
    const text = isOpenAI ? data.choices?.[0]?.message?.content : data.candidates?.[0]?.content?.parts
      ?.filter((part: { text?: string; thought?: boolean }) => !part.thought && typeof part.text === "string")
      .map((part: { text: string }) => part.text).join("");
    if (typeof text !== "string" || !text.trim()) return null;
    return text.trim().replace(/^```(?:json)?\s*([\s\S]*?)\s*```$/i, "$1");
  } catch (err) {
    if (err instanceof DOMException && err.name === "AbortError") {
      console.warn(`[Yölçi AI] Model API timed out after ${candidate.timeoutMs}ms (${candidate.kind}, ${candidate.model})`);
    } else {
      console.warn("[Yölçi AI] Model API request failed");
    }
    return null;
  } finally {
    clearTimeout(timeoutId);
  }
}

async function callGeminiAPI(
  systemPrompt: string,
  userPrompt: string,
  apiKey: string,
  accept?: (completion: string) => boolean,
  language: TutorLanguage = "uz",
): Promise<string | null> {
  const prompt = appendUzbekSpellingRuleIfNeeded(systemPrompt, language);
  let candidates = buildProviderChain(apiKey);
  const deadline = accept ? Date.now() + 24000 : null;
  if (accept) {
    // Prefer low-latency Google chat models when configured, then fall back to all non-Gemini providers (including OpenCode -free models).
    const google = candidates.find(({ kind }) => kind === "gemini");
    const preferred = Deno.env.get("GEMINI_CHAT_MODEL")?.trim() || "gemini-3.5-flash-lite";
    const googleModels = [...new Set([preferred, "gemini-3.1-flash-lite"])];
    candidates = [
      ...(google ? googleModels.map((model) => ({
        ...google,
        model,
        url: `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`,
      })) : []),
      ...candidates.filter(({ kind }) => kind !== "gemini"),
    ];
  }
  for (const candidate of candidates) {
    const timeoutMs = deadline === null ? candidate.timeoutMs : Math.min(12000, deadline - Date.now());
    if (timeoutMs <= 0) break;
    const result = await fetchProviderCompletion({ ...candidate, timeoutMs }, prompt, userPrompt, Boolean(accept));
    if (result && (!accept || accept(result))) return result;
  }
  return null;
}

// ==========================================
// SANITIZE LESSON FOR CLIENT (ANTI-CHEAT)
// ==========================================
function sanitizeLessonForClient(dbLesson: any) {
  const isDeterministicFallback =
    dbLesson.isDeterministicFallback === true ||
    dbLesson.generation_model === "deterministic-fallback";
  const isAiGenerated = !isDeterministicFallback && dbLesson.isAiGenerated !== false;
  const sanitizedQuestions = Array.isArray(dbLesson.questions)
    ? dbLesson.questions.map((q: any) => ({
        id: q.id,
        courseId: q.course_id || dbLesson.course_id,
        skillId: q.skill_id || dbLesson.skill_id,
        text: q.text,
        formulaLatex: q.formula_latex || q.formulaLatex || null,
        options: q.options,
        difficulty: q.difficulty || dbLesson.difficulty,
        isAiGenerated,
      }))
    : [];

  return {
    lessonId: dbLesson.id,
    courseId: dbLesson.course_id,
    skillId: dbLesson.skill_id,
    topic: dbLesson.topic,
    level: dbLesson.level,
    difficulty: dbLesson.difficulty,
    title: dbLesson.title,
    summary: dbLesson.summary,
    objective: dbLesson.objective,
    estimatedMinutes: dbLesson.estimated_minutes,
    steps: Array.isArray(dbLesson.steps)
      ? dbLesson.steps.map((step: any) => {
          const safeStep = stripAnswerKeys(step);
          const rawQuestion = step?.interactiveQuestion || step?.interactive_question;
          return {
            ...safeStep,
            interactiveQuestion: rawQuestion ? stripAnswerKeys(rawQuestion) : undefined,
          };
        })
      : [],
    questions: sanitizedQuestions,
    isAiGenerated,
    isDeterministicFallback,
    model: dbLesson.generation_model || GEMINI_MODEL,
  };
}

const FALLBACK_CORRECT_INDEX: Record<string, number> = {
  q_fallback_eng_1: 0,
  q_fallback_eng_2: 0,
  q_fallback_eng_3: 0,
  q_fallback_it_1: 0,
  q_fallback_it_2: 0,
  q_fallback_it_3: 0,
  q_fallback_cl_1: 0,
  q_fallback_cl_2: 1,
  q_fallback_cl_3: 2,
  q_fallback_logic_1: 2,
  q_fallback_logic_2: 0,
  q_fallback_logic_3: 0,
  q_fallback_phys_1: 0,
  q_fallback_tr_1: 0,
  q_fallback_1: 0,
  q_fallback_2: 0,
  q_fallback_3: 0,
};

/**
 * Deterministic fallback lessons are still scored server-side. Persist their
 * answer keys with service_role, then sanitize the response exactly like an
 * AI-generated lesson before it reaches the learner client.
 */
async function getDeterministicLessonForClient(
  courseId: string,
  skillId: string,
  topic: string,
  difficulty: string,
  language: TutorLanguage,
  service: SupabaseClient,
) {
  const fallback = getDeterministicLessonFallback(courseId, skillId, topic, difficulty, language) as any;
  const defaults = buildLessonDefaultFallbacks(language);
  const questions = (fallback.questions || []).map((q: any) => ({
    id: `${scopeFallbackQuestionId(q.id, courseId, skillId)}_${language}`,
    course_id: courseId,
    skill_id: skillId,
    text: q.text,
    formula_latex: q.formulaLatex || null,
    options: q.options,
    // A fallback question whose template id is not in the map must surface an
    // error instead of silently keying option 0 (which would mis-score every
    // server-verified answer for that question). -1 is rejected by validation.
    correct_index: (() => {
      const idx = FALLBACK_CORRECT_INDEX[q.id];
      if (!Number.isInteger(idx)) {
        throw new Error(`Fallback savol '${q.id}' uçun javob kaliti topilmadi.`);
      }
      return idx;
    })(),
    difficulty: q.difficulty || difficulty,
    explanation: q.explanation || defaults.explanation,
  }));

  const { error: lessonError } = await service.from("generated_lessons").upsert({
    id: fallback.lessonId,
    course_id: courseId,
    skill_id: skillId,
    topic,
    level: fallback.level || "intermediate",
    difficulty,
    language,
    title: fallback.title,
    summary: fallback.summary,
    objective: fallback.objective,
    estimated_minutes: fallback.estimatedMinutes || 15,
    steps: fallback.steps || [],
    questions,
    generation_model: "deterministic-fallback",
  });
  if (lessonError) throw lessonError;

  for (const question of questions) {
    const { error: questionError } = await service.from("questions").upsert({
      ...question,
      is_placement: false,
    });
    if (questionError) throw questionError;
  }

  return sanitizeLessonForClient({
    ...fallback,
    id: fallback.lessonId,
    course_id: courseId,
    skill_id: skillId,
    estimated_minutes: fallback.estimatedMinutes || 15,
    generation_model: "deterministic-fallback",
    questions,
  });
}

// ==========================================
// DETERMINISTIC FALLBACKS
// ==========================================
function getDeterministicLessonFallback(
  courseId: string,
  skillId: string,
  topic: string,
  difficulty: string,
  language: TutorLanguage = "uz",
) {
  const lessonId = `lesson_fallback_${skillId}_${difficulty}_${language}`;
  const isEn = language === "en";
  const isRu = language === "ru";

  if (courseId === "course_eng_01") {
    return {
      lessonId,
      courseId,
      skillId,
      topic,
      level: "intermediate",
      difficulty,
      title: isEn
        ? `Interactive lesson on ${topic || "English"}`
        : isRu
          ? `Интерактивный урок по теме «${topic || "Английский язык"}»`
          : `${topic || "Ingliz tili"} böyiça interaktiv dars`,
      summary: isEn
        ? "English skills: key expressions, pronunciation analysis, and interactive practice."
        : isRu
          ? "Навыки английского языка: ключевые выражения, анализ произношения и интерактивные упражнения."
          : "Ingliz tili könikmalari: kalit iboralar, talaffuz tahlili va interaktiv maşqlar.",
      objective: isEn
        ? "Strengthen listening comprehension and active English vocabulary."
        : isRu
          ? "Укрепить понимание на слух и словарный запас английского языка."
          : "Ingliz tilida tinglab tuşuniş va söz boyligini mustahkamlaş.",
      estimatedMinutes: 12,
      steps: [
        {
          id: "step_1",
          stepNumber: 1,
          type: "concept",
          title: isEn ? "Core rules" : isRu ? "Основные правила" : "Asosiy qoidalar",
          content: isEn
            ? "When listening in English, focus on keywords and overall context rather than translating every word separately."
            : isRu
              ? "При аудировании на английском языке ориентируйтесь на ключевые слова и общий контекст, а не переводите каждое слово по отдельности."
              : "Ingliz tilida tinglaşda har bir sözni alohida emas, kalit sözlarni va kontekstni umumiy anglaş lozim.",
          highlightNotes: isEn
            ? ["Identify keywords", "Pay attention to intonation"]
            : isRu
              ? ["Выделяйте ключевые слова", "Обращайте внимание на интонацию"]
              : ["Kalit sözlarni ajrating", "Intonatsiyaga e’tibor qarating"],
        },
        {
          id: "step_2",
          stepNumber: 2,
          type: "visual_example",
          title: isEn ? "Audio Message Analysis" : isRu ? "Разбор аудиосообщения" : "Audio Xabar Tahlili",
          content: isEn
            ? "Listen to the waveform and pronunciation example below:"
            : isRu
              ? "Прослушайте аудиофрагмент и разберите произношение:"
              : "Quyidagi audio tölqin va talaffuz ifodasini tinglang:",
          visualModelData: {
            type: "audio_wave",
            speakerName: "Sarah (Speaker)",
            audioTranscript: "Consistent daily practice is the key to mastering English vocabulary.",
          },
        },
        {
          id: "step_3",
          stepNumber: 3,
          type: "concept",
          title: isEn ? "Practical Application" : isRu ? "Практическое применение" : "Amaliy Qöllaniş",
          content: isEn
            ? "Using newly learned phrases in everyday conversation builds lasting fluency."
            : isRu
              ? "Использование изученных фраз в живой речи развивает беглость и уверенность."
              : "Örganilgan iboralarni jonli muloqotda qöllaş orqali nutq ravonligiga erişiladi.",
        },
        {
          id: "step_4",
          stepNumber: 4,
          type: "interactive_question",
          title: isEn ? "Check your understanding" : isRu ? "Проверка понимания" : "Özlaştirişni tekşiriş",
          content: isEn
            ? "Choose the correct answer below to finish the lesson."
            : isRu
              ? "Выберите правильный ответ ниже, чтобы завершить урок."
              : "Quyidagi savolga töğri javob berib, darsni yakunlang.",
        },
      ],
      questions: [
        {
          id: "q_fallback_eng_1",
          courseId,
          skillId,
          text: "What does 'consistent daily practice' lead to according to the lesson?",
          formulaLatex: null,
          options: ["Mastering vocabulary", "Forgetting words", "Reducing fluency", "Changing grammar rules"],
          difficulty,
          isAiGenerated: false,
        },
        {
          id: "q_fallback_eng_2",
          courseId,
          skillId,
          text: "Choose the correct word: 'She has a very ___ understanding of the topic.'",
          formulaLatex: null,
          options: ["deep", "deeply", "depth", "deepness"],
          difficulty,
          isAiGenerated: false,
        },
        {
          id: "q_fallback_eng_3",
          courseId,
          skillId,
          text: "What is the synonym of 'crucial'?",
          formulaLatex: null,
          options: ["Extremely important", "Simple", "Unnecessary", "Small"],
          difficulty,
          isAiGenerated: false,
        },
      ],
      isAiGenerated: false,
      isDeterministicFallback: true,
    };
  }

  if (courseId === "course_turkish_01") {
    return {
      lessonId,
      courseId,
      skillId,
      topic,
      level: "intermediate",
      difficulty,
      title: isEn
        ? `Practical lesson on ${topic || "Everyday Turkish"}`
        : isRu
          ? `Практический урок по теме «${topic || "Живой турецкий"}»`
          : `${topic || "Turkça jonli muloqot"} böyiça amaliy dars`,
      summary: isEn
        ? "Natural Turkish dialogue, vowel harmony (Ünlü Uyumu), case suffixes, and speaking practice."
        : isRu
          ? "Живой турецкий диалог, гармония гласных (Ünlü Uyumu), падежные аффиксы и разговорная практика."
          : "Jonli turkça dialog, unlilar uyğunligi (Ünlü Uyumu), kelişik qöşimçalari va gapiriş maşqi.",
      objective: isEn
        ? "Apply accurate Turkish suffixes and natural everyday expressions in context."
        : isRu
          ? "Правильно применять турецкие аффиксы и естественные выражения в повседневных ситуациях."
          : "Kundalik vaziyatlarda töğri qöşimça va tabiiy turkça iboralarni qöllaş.",
      estimatedMinutes: 11,
      steps: [
        {
          id: "step_1",
          stepNumber: 1,
          type: "concept",
          title: isEn
            ? "1. SEE & UNDERSTAND · Vowel Harmony (Ünlü Uyumu)"
            : isRu
              ? "1. ПОНИМАНИЕ · Гармония гласных (Ünlü Uyumu)"
              : "1. SEE & UNDERSTAND · Unlilar uyğunligi (Ünlü Uyumu)",
          content: isEn
            ? "In Turkish, plural (-ler/-lar) and locative (-de/-da) suffixes follow the last vowel of the stem: front vowels e/i/ö/ü take -ler/-de, while back vowels a/ı/o/u take -lar/-da."
            : isRu
              ? "В турецком языке аффиксы множественного числа (-ler/-lar) и местного падежа (-de/-da) зависят от последней гласной основы: после e/i/ö/ü ставятся -ler/-de, после a/ı/o/u — -lar/-da."
              : "Turk tilida köplik (-ler/-lar) va örin-payt (-de/-da) qöşimçalari sözning oxirgi unlisiga qarab tanlanadi: e/i/ö/ü → -ler/-de, a/ı/o/u → -lar/-da.",
          highlightNotes: ["ev → evler → evlerde", "okul → okullar → okullarda"],
        },
        {
          id: "step_2",
          stepNumber: 2,
          type: "interactive_question",
          title: isEn
            ? "2. PRACTICE · Suffix selection"
            : isRu
              ? "2. ПРАКТИКА · Выбор аффикса"
              : "2. PRACTICE · Qöşimça tanlaş",
          content: isEn
            ? "Select the Turkish sentence that obeys vowel harmony."
            : isRu
              ? "Выберите турецкое предложение, соответствующее гармонии гласных."
              : "Unlilar uyğunligiga qarab töğri turkça gapni belgilang.",
        },
      ],
      questions: [
        {
          id: "q_fallback_tr_1",
          courseId,
          skillId,
          text: isEn
            ? "Which is the correct Turkish form of 'I live in Istanbul'?"
            : isRu
              ? "Какой правильный турецкий перевод фразы «Я живу в Стамбуле»?"
              : "«Men İstanbulda yaşayman» gapining töğri turkça şakli qaysi?",
          formulaLatex: null,
          options: [
            "İstanbul’da yaşıyorum.",
            "İstanbul’de yaşıyorum.",
            "İstanbul’dan yaşıyorum.",
            "İstanbul’a yaşıyorum.",
          ],
          difficulty,
          isAiGenerated: false,
        },
      ],
      isAiGenerated: false,
      isDeterministicFallback: true,
    };
  }

  if (courseId === "course_physics_01") {
    return {
      lessonId,
      courseId,
      skillId,
      topic,
      level: "intermediate",
      difficulty,
      title: isEn
        ? `Interactive lesson on ${topic || "Laws of Physics"}`
        : isRu
          ? `Интерактивный урок по теме «${topic || "Законы физики"}»`
          : `${topic || "Fizika qonunlari"} böyiça interaktiv dars`,
      summary: isEn
        ? "Physical phenomena, SI units, core formulas, and exam-style problem solving."
        : isRu
          ? "Физические явления, система СИ, ключевые формулы и типовые задачи."
          : "Fizik hodisa, SI birliklar tizimi, asosiy formula va Milliy sertifikat masalalari.",
      objective: isEn
        ? "Analyze physical motion, convert quantities to SI units, and solve quantitative problems."
        : isRu
          ? "Анализировать физический процесс, переводить величины в систему СИ и решать задачи."
          : "Fizik jarayonni tahlil qiliş, birliklarni SI tizimiga keltiriş va masalani yeçiş.",
      estimatedMinutes: 15,
      steps: [
        {
          id: "step_1",
          stepNumber: 1,
          type: "concept",
          title: isEn
            ? "1. Physical phenomena and SI units"
            : isRu
              ? "1. Физическое явление и единицы СИ"
              : "1. Fizik hodisa va SI birliklari",
          content: isEn
            ? "The change in an object's motion is determined by the ratio of net force to mass. Convert all quantities to SI units (m, kg, s, N) before calculating."
            : isRu
              ? "Изменение движения тела определяется отношением равнодействующей силы к массе. Перед расчётом переводите все величины в систему СИ (м, кг, с, Н)."
              : "Jismning harakat özgarişi unga ta’sir etuvçi natijaviy kuç va massa nisbati bilan belgilanadi. Hisoblaşdan avval barça kattaliklar SI tizimiga (m, kg, s, N) ötkaziladi.",
          highlightNotes: isEn
            ? ["1 N = 1 kg·m/s²", "Divide by 3.6 to convert speed from km/h to m/s"]
            : isRu
              ? ["1 Н = 1 кг·м/с²", "Чтобы перевести скорость из км/ч в м/с, разделите на 3,6"]
              : ["1 N = 1 kg·m/s²", "Tezlikni km/soat dan m/s ga ötkaziş uçun 3,6 ga böling"],
        },
        {
          id: "step_2",
          stepNumber: 2,
          type: "formula",
          title: isEn
            ? "2. Newton's Second Law"
            : isRu
              ? "2. Второй закон Ньютона"
              : "2. Nyutonning ikkinçi qonuni",
          content: isEn
            ? "Acceleration is directly proportional to net force and inversely proportional to mass."
            : isRu
              ? "Ускорение прямо пропорционально равнодействующей силе и обратно пропорционально массе тела."
              : "Tezlaniş natijaviy kuçga töğri va jism massasiga teskari proporsional.",
          formulaData: {
            latex: "a = \\frac{F}{m}",
            description: isEn
              ? "Fundamental equation of dynamics"
              : isRu
                ? "Основное уравнение динамики"
                : "Dinamikaning asosiy tenglamasi",
            variables: isEn
              ? [
                  { symbol: "F", meaning: "Net force (N)" },
                  { symbol: "m", meaning: "Object mass (kg)" },
                  { symbol: "a", meaning: "Acceleration (m/s²)" },
                ]
              : isRu
                ? [
                    { symbol: "F", meaning: "Равнодействующая сила (Н)" },
                    { symbol: "m", meaning: "Масса тела (кг)" },
                    { symbol: "a", meaning: "Ускорение (м/с²)" },
                  ]
                : [
                    { symbol: "F", meaning: "Natijaviy kuç (N)" },
                    { symbol: "m", meaning: "Jism massasi (kg)" },
                    { symbol: "a", meaning: "Tezlaniş (m/s²)" },
                  ],
          },
        },
        {
          id: "step_3",
          stepNumber: 3,
          type: "interactive_question",
          title: isEn ? "3. Check your understanding" : isRu ? "3. Проверка знаний" : "3. Özlaştirişni tekşiriş",
          content: isEn
            ? "Compute the value in SI units and select the correct answer."
            : isRu
              ? "Вычислите ответ в единицах СИ и выберите правильный вариант."
              : "SI birliklarida hisoblab töğri javobni belgilang.",
        },
      ],
      questions: [
        {
          id: "q_fallback_phys_1",
          courseId,
          skillId,
          text: isEn
            ? "A net force of 20 N acts on a 4 kg object. What acceleration does the object gain?"
            : isRu
              ? "На тело массой 4 кг действует равнодействующая сила 20 Н. Какое ускорение получит тело?"
              : "Massasi 4 kg bölgan jismga 20 N natijaviy kuç ta’sir etganda jism qanday tezlaniş oladi?",
          formulaLatex: "a = \\frac{F}{m}",
          options: isRu
            ? ["5 м/с²", "80 м/с²", "0,2 м/с²", "16 м/с²"]
            : isEn
              ? ["5 m/s²", "80 m/s²", "0.2 m/s²", "16 m/s²"]
              : ["5 m/s²", "80 m/s²", "0,2 m/s²", "16 m/s²"],
          difficulty,
          isAiGenerated: false,
        },
      ],
      isAiGenerated: false,
      isDeterministicFallback: true,
    };
  }

  if (courseId === "course_computer_literacy_01") {
    return {
      lessonId,
      courseId,
      skillId,
      topic,
      level: "intermediate",
      difficulty,
      title: isEn
        ? `Practical lesson on ${topic || "Computer Literacy"}`
        : isRu
          ? `Практический урок по теме «${topic || "Компьютерная грамотность"}»`
          : `${topic || "Kompyuter savodxonligi"} böyiça amaliy dars`,
      summary: isEn
        ? "Organized file management, Windows keyboard shortcuts, and digital safety essentials."
        : isRu
          ? "Упорядоченная работа с файлами, горячие клавиши Windows и основы цифровой безопасности."
          : "Fayllarni tartibli boşqariş, Windows klaviatura yorliqlari va raqamli xavfsizlik asoslari.",
      objective: isEn
        ? "Perform everyday computer tasks quickly, safely, and in the right sequence."
        : isRu
          ? "Выполнять повседневные действия на компьютере быстро, безопасно и грамотно."
          : "Kundalik kompyuter amallarini tez, xavfsiz va töğri tartibda bajariş.",
      estimatedMinutes: 12,
      steps: [
        {
          id: "step_1",
          stepNumber: 1,
          type: "concept",
          title: isEn ? "Files, folders, and extensions" : isRu ? "Файлы, папки и расширения" : "Fayl, papka va kengaytmalar",
          content: isEn
            ? "A file is a single unit of data such as a document, image, or spreadsheet. A folder groups related files together, and the extension (.docx, .xlsx, .pdf) identifies the file type."
            : isRu
              ? "Файл — это отдельная единица данных (документ, изображение или таблица). Папка служит для группировки файлов, а расширение (.docx, .xlsx, .pdf) указывает на тип файла."
              : "Fayl — hujjat, rasm yoki jadval kabi alohida ma’lumot birligi. Papka esa fayllarni guruhlaş uçun işlatiladi. Fayl nomidagi oxirgi kengaytma (.docx, .xlsx, .pdf) uning turini körsatadi.",
          highlightNotes: isEn
            ? ["Use clear, descriptive file names", "Keep backups of important documents"]
            : isRu
              ? ["Давайте файлам понятные имена", "Храните резервные копии важных документов"]
              : ["Fayllarga tuşunarli nom bering", "Muhim hujjatlarning zaxira nusxasini saqlang"],
        },
        {
          id: "step_2",
          stepNumber: 2,
          type: "concept",
          title: isEn ? "Essential keyboard shortcuts" : isRu ? "Быстрые сочетания клавиш" : "Tezkor klaviatura yorliqlari",
          content: isEn
            ? "On Windows, Ctrl+C copies the selected text or file, Ctrl+V pastes it into a new location, and Ctrl+Z undoes the last action."
            : isRu
              ? "В Windows сочетание Ctrl+C копирует выделенный текст или файл, Ctrl+V вставляет его в новое место, а Ctrl+Z отменяет последнее действие."
              : "Windows tizimida Ctrl+C belgilangan matn yoki fayldan nusxa oladi, Ctrl+V uni yangi joyga qöyadi, Ctrl+Z esa oxirgi amalni bekor qiladi.",
        },
        {
          id: "step_3",
          stepNumber: 3,
          type: "concept",
          title: isEn ? "Passwords and phishing defense" : isRu ? "Пароли и защита от фишинга" : "Parol va fişingdan himoya",
          content: isEn
            ? "Use a long, unique password for every account, turn on multi-factor authentication (MFA), and verify the official domain before opening suspicious links."
            : isRu
              ? "Используйте длинный и уникальный пароль для каждого аккаунта, включите двухфакторную аутентификацию (MFA) и проверяйте домен перед переходом по подозрительным ссылкам."
              : "Har bir hisob uçun uzun va noyob parol tanlang, ikki bosqiçli tasdiqlaşni (MFA) yoqing va şubhali havolalarni oçmaşdan avval domenni tekşiring.",
        },
        {
          id: "step_4",
          stepNumber: 4,
          type: "interactive_question",
          title: isEn ? "Check your understanding" : isRu ? "Проверка понимания" : "Özlaştirişni tekşiriş",
          content: isEn
            ? "Answer the practical computer literacy questions below."
            : isRu
              ? "Ответьте на практические вопросы по компьютерной грамотности ниже."
              : "Kompyuter savodxonligi böyiça quyidagi amaliy savollarga javob bering.",
        },
      ],
      questions: [
        {
          id: "q_fallback_cl_1",
          courseId,
          skillId,
          text: isEn
            ? "Which file extension indicates an Excel spreadsheet document?"
            : isRu
              ? "Какое расширение файла обозначает электронную таблицу Excel?"
              : "Qaysi fayl kengaytmasi elektron jadval (Excel) hujjatini bildiradi?",
          formulaLatex: null,
          options: [".xlsx", ".mp3", ".jpg", ".exe"],
          difficulty,
          isAiGenerated: false,
        },
        {
          id: "q_fallback_cl_2",
          courseId,
          skillId,
          text: isEn
            ? "Which Windows keyboard shortcut copies selected text?"
            : isRu
              ? "Какое сочетание клавиш в Windows используется для копирования выделенного текста?"
              : "Windows tizimida belgilangan matndan nusxa oliş (Copy) uçun qaysi klaviatura yorliği işlatiladi?",
          formulaLatex: null,
          options: ["Ctrl + X", "Ctrl + C", "Ctrl + Z", "Alt + F4"],
          difficulty,
          isAiGenerated: false,
        },
        {
          id: "q_fallback_cl_3",
          courseId,
          skillId,
          text: isEn
            ? "If a suspicious email asks you to enter your password via a link, what is the safest action?"
            : isRu
              ? "Если в подозрительном письме есть ссылка с просьбой ввести пароль, какое действие самое безопасное?"
              : "Şubhali xatda parolingizni söragan havola kelsa, eng xavfsiz harakat qaysi?",
          formulaLatex: null,
          options: isEn
            ? [
                "Open the link and enter your password right away",
                "Forward the message to all your friends",
                "Do not click the link; independently verify the sender and official domain",
                "Disable your antivirus and download the attachment",
              ]
            : isRu
              ? [
                  "Открыть ссылку и сразу ввести пароль",
                  "Переслать письмо всем друзьям",
                  "Не нажимать на ссылку, а самостоятельно проверить отправителя и официальный домен",
                  "Отключить антивирус и скачать файл",
                ]
              : [
                  "Havolani oçib parolni darhol kiritiş",
                  "Xatni barça döstlarga tarqatiş",
                  "Havolani bosmasdan yuboruvçi va rasmiy domenni mustaqil tekşiriş",
                  "Antivirusni öçirib faylni yuklab oliş",
                ],
          difficulty,
          isAiGenerated: false,
        },
      ],
      isAiGenerated: false,
      isDeterministicFallback: true,
    };
  }

  if (courseId === "course_logic") {
    return {
      lessonId,
      courseId,
      skillId,
      topic,
      level: "intermediate",
      difficulty,
      title: isEn
        ? `Interactive lesson on ${topic || "Logical Thinking"}`
        : isRu
          ? `Интерактивный урок по теме «${topic || "Логическое мышление"}»`
          : `${topic || "Mantiqiy fikrlaş"} böyiça interaktiv dars`,
      summary: isEn
        ? "Patterns, logical sequences, and drawing sound deductive conclusions."
        : isRu
          ? "Закономерности, логические последовательности и основы построения выводов."
          : "Naqşlar (patterns), mantiqiy ketma-ketliklar va xulosalar çiqariş asoslari.",
      objective: isEn
        ? "Recognize logical patterns and derive valid conclusions from premises."
        : isRu
          ? "Распознавать логические закономерности и делать обоснованные выводы."
          : "Mantiqiy naqşlarni tanib, asoslangan xulosalar çiqariş könikmasini rivojlantiriş.",
      estimatedMinutes: 13,
      steps: [
        {
          id: "step_1",
          stepNumber: 1,
          type: "concept",
          title: isEn ? "What is a pattern?" : isRu ? "Что такое закономерность?" : "Naqş (pattern) nima?",
          content: isEn
            ? "A pattern is an ordered sequence that repeats or grows by a consistent rule. To uncover it, inspect how each term relates to the previous one."
            : isRu
              ? "Закономерность — это упорядоченная последовательность, изменяющаяся по определённому правилу. Чтобы её найти, определите связь между соседними элементами."
              : "Naqş — tartibli ravişda takrorlanayotgan elementlar ketma-ketligi. Naqşni topiş uçun har bir qadam orasidagi boğlanişni aniqlaş kerak.",
          highlightNotes: isEn
            ? ["Check the difference between consecutive terms", "A constant difference means an arithmetic pattern"]
            : isRu
              ? ["Вычисляйте разность между соседними элементами", "Постоянная разность указывает на арифметическую прогрессию"]
              : ["Har bir element orasidagi farqni hisoblang", "Farq özgarmasa — arifmetik naqş"],
        },
        {
          id: "step_2",
          stepNumber: 2,
          type: "concept",
          title: isEn ? "Example: multiplicative pattern" : isRu ? "Пример: умножение на шаг" : "Misol: köpayiş naqşi",
          content: isEn
            ? "In the sequence 2, 4, 8, 16, ..., each number is twice the previous one. Therefore, the next number is 16 × 2 = 32."
            : isRu
              ? "В последовательности 2, 4, 8, 16, ... каждое следующее число в 2 раза больше предыдущего. Значит, следующее число равно 16 × 2 = 32."
              : "2, 4, 8, 16, ... ketma-ketligida har keyingi son oldingisining 2 barobiga teng. Demak, keyingi son 16 × 2 = 32 böladi.",
        },
        {
          id: "step_3",
          stepNumber: 3,
          type: "concept",
          title: isEn ? "Conditional deduction" : isRu ? "Условный вывод" : "Şartli xulosa",
          content: isEn
            ? "If every member of group A has property B, then any specific item in group A must also have property B (a valid syllogism)."
            : isRu
              ? "Если все элементы группы A обладают свойством B, то каждый конкретный элемент группы A также обладает свойством B (силлогизм)."
              : "Agar barça A guruhiga oid narsalar B xossaga ega bölsa, A guruhidagi har bir narsa B xossaga ega deyilişi mantiqiy jihatdan töğri (sillogizm).",
        },
        {
          id: "step_4",
          stepNumber: 4,
          type: "interactive_question",
          title: isEn ? "Check your understanding" : isRu ? "Проверка понимания" : "Özlaştirişni tekşiriş",
          content: isEn
            ? "Select the correct answer below to finish the lesson."
            : isRu
              ? "Выберите правильный ответ ниже, чтобы завершить урок."
              : "Quyidagi savolga töğri javob berib, darsni yakunlang.",
        },
      ],
      questions: [
        {
          id: "q_fallback_logic_1",
          courseId,
          skillId,
          text: isEn
            ? "What is the next number in the sequence 2, 4, 8, 16, ...?"
            : isRu
              ? "Какое число продолжает последовательность 2, 4, 8, 16, ...?"
              : "2, 4, 8, 16, ... ketma-ketligidagi keyingi son qaysi?",
          formulaLatex: null,
          options: ["24", "30", "32", "34"],
          difficulty,
          isAiGenerated: false,
        },
        {
          id: "q_fallback_logic_2",
          courseId,
          skillId,
          text: isEn
            ? "If all A → B and B → C, which of the following must be true?"
            : isRu
              ? "Если для всех верно A → B и B → C, какое утверждение обязательно истинно?"
              : "Barça A → B va B → C bölsa, quyidagilardan qaysi biri töğri?",
          formulaLatex: null,
          options: ["A → C", "C → A", "B → A", "C → B"],
          difficulty,
          isAiGenerated: false,
        },
        {
          id: "q_fallback_logic_3",
          courseId,
          skillId,
          text: isEn
            ? "If all foxes are fluffy and Rosie is a fox, what conclusion follows?"
            : isRu
              ? "Если все лисы пушистые, а Рози — лиса, какой вывод следует?"
              : "Agar hamma tulki mayin bölsa va Rözi — tulki, unda qanday xulosa çiqariladi?",
          formulaLatex: null,
          options: isEn
            ? ["Rosie is fluffy", "Rosie is stiff", "Cannot be determined", "Invalid conclusion"]
            : isRu
              ? ["Рози пушистая", "Рози жёсткая", "Неизвестно", "Неверный вывод"]
              : ["Rözi mayin", "Rözi qattiq", "Ma’lum emas", "Bu notöğri xulosa"],
          difficulty,
          isAiGenerated: false,
        },
      ],
      isAiGenerated: false,
      isDeterministicFallback: true,
    };
  }

  return {
    lessonId,
    courseId,
    skillId,
    topic,
    level: "intermediate",
    difficulty,
    title: isEn
      ? `Interactive lesson on ${topic || "Topic"}`
      : isRu
        ? `Интерактивный урок по теме «${topic || "Тема"}»`
        : `${topic || "Mavzu"} böyiça interaktiv dars`,
    summary: isEn
      ? "Core mathematical rules, definitions, and worked examples."
      : isRu
        ? "Основные математические правила, понятия и практические примеры."
        : "Asosiy matematik qoidalar, tuşunçalar va amaliy misollar jamlanmasi.",
    objective: isEn
      ? "Understand the core rules of the topic and reinforce them with worked examples."
      : isRu
        ? "Понять теоретические правила темы и закрепить их на практических примерах."
        : "Mavzu böyiça nazariy qoidalarni tuşuniş va amaliy misollar bilan mustahkamlaş.",
    estimatedMinutes: 15,
    steps: [
      {
        id: "step_1",
        stepNumber: 1,
        type: "concept",
        title: isEn ? "Core concept" : isRu ? "Основное понятие" : "Asosiy tuşunça",
        content: isEn
          ? "A linear function is written as f(x) = kx + b, where k is the slope and b is the constant term (y-intercept)."
          : isRu
            ? "Линейная функция записывается в виде f(x) = kx + b, где k — угловой коэффициент, а b — свободный член."
            : "Çiziqli funksiya f(x) = kx + b körinişida ifodalanadi. Bu yerda k — burçak koeffitsiyenti, b esa ozod haddir.",
        highlightNotes: isEn
          ? ["Always perform multiplication before addition", "The constant term b shows where the graph crosses the Y-axis"]
          : isRu
            ? ["Сначала всегда выполняется умножение", "Свободный член показывает точку пересечения графика с осью Y"]
            : ["Har doim avval köpaytiriş amali bajariladi", "Ozod had grafikning Y öqini kesiş nuqtasini körsatadi"],
      },
      {
        id: "step_2",
        stepNumber: 2,
        type: "formula",
        title: isEn ? "Evaluation formula" : isRu ? "Формула вычисления" : "Hisoblaş formulasi",
        content: isEn
          ? "If f(x) = 2x + 3 and x = 4, then f(4) = 2(4) + 3 = 8 + 3 = 11."
          : isRu
            ? "Если f(x) = 2x + 3 и x = 4, то f(4) = 2(4) + 3 = 8 + 3 = 11."
            : "Agar f(x) = 2x + 3 va x = 4 bölsa, f(4) = 2(4) + 3 = 8 + 3 = 11 böladi.",
        formulaData: {
          latex: "f(x) = 2x + 3",
          description: isEn
            ? "Substituting a value into a linear function"
            : isRu
              ? "Подстановка значения в формулу линейной функции"
              : "Çiziqli boğlaniş formulasiga son qöyiş",
          variables: isEn
            ? [
                { symbol: "x", meaning: "Independent variable (argument)" },
                { symbol: "f(x)", meaning: "Function value" },
              ]
            : isRu
              ? [
                  { symbol: "x", meaning: "Независимая переменная (аргумент)" },
                  { symbol: "f(x)", meaning: "Значение функции" },
                ]
              : [
                  { symbol: "x", meaning: "Erkli özgaruvçi (argument)" },
                  { symbol: "f(x)", meaning: "Funksiya qiymati" },
                ],
        },
      },
      {
        id: "step_3",
        stepNumber: 3,
        type: "concept",
        title: isEn ? "Practical examples" : isRu ? "Практические примеры" : "Amaliy namunalar",
        content: isEn
          ? "In everyday life, relationships between distance, speed, and time are naturally modeled by linear functions."
          : isRu
            ? "В повседневной жизни зависимости между расстоянием, скоростью и временем удобно описывать линейными функциями."
            : "Kundalik hayotda masofa, vaqt va tezlik munosabatlari töğri çiziqli funksiyalar yordamida oson ifodalanadi.",
      },
      {
        id: "step_4",
        stepNumber: 4,
        type: "visual_example",
        title: isEn ? "Graphical view" : isRu ? "Графическое представление" : "Grafik tasviri",
        content: isEn
          ? "The graph of a linear function forms a single straight line on the coordinate plane."
          : isRu
            ? "График линейной функции образует одну прямую линию на координатной плоскости."
            : "Töğri çiziq grafigi koordinata öqlarida bitta aniq töğri çiziqni hosil qiladi.",
        visualModelData: {
          type: "function_graph",
          functionExpr: "2x + 3",
        },
      },
      {
        id: "step_5",
        stepNumber: 5,
        type: "interactive_question",
        title: isEn ? "Check your understanding" : isRu ? "Проверка понимания" : "Özlaştirişni tekşiriş",
        content: isEn
          ? "Select the correct answer below to finish the lesson."
          : isRu
            ? "Выберите правильный ответ ниже, чтобы завершить урок."
            : "Quyidagi savolga töğri javob berib, darsni yakunlang.",
      },
    ],
    questions: [
      {
        id: "q_fallback_1",
        courseId,
        skillId,
        text: isEn
          ? "Given f(x) = 2x + 3, find the value of f(4):"
          : isRu
            ? "Дана функция f(x) = 2x + 3. Найдите значение f(4):"
            : "f(x) = 2x + 3 funksiya berilgan. Agar x = 4 bölsa, f(4) ning qiymatini toping:",
        formulaLatex: "f(4) = 2(4) + 3",
        options: ["11", "8", "14", "9"],
        difficulty,
        isAiGenerated: false,
      },
      {
        id: "q_fallback_2",
        courseId,
        skillId,
        text: isEn
          ? "Given f(x) = 3x - 1, what is f(3)?"
          : isRu
            ? "Дана функция f(x) = 3x - 1. Чему равно f(3)?"
            : "f(x) = 3x - 1 funksiya berilgan. x = 3 bölganda f(3) neçaga teng?",
        formulaLatex: "f(3) = 3(3) - 1",
        options: ["8", "10", "6", "9"],
        difficulty,
        isAiGenerated: false,
      },
      {
        id: "q_fallback_3",
        courseId,
        skillId,
        text: isEn
          ? "In the linear function f(x) = kx + b, which letter represents the slope?"
          : isRu
            ? "В линейной функции f(x) = kx + b какая буква обозначает угловой коэффициент?"
            : "Çiziqli funksiya f(x) = kx + b da burçak koeffitsiyenti qaysi harf bilan belgilanadi?",
        formulaLatex: null,
        options: ["k", "b", "x", "f"],
        difficulty,
        isAiGenerated: false,
      },
    ],
    isAiGenerated: false,
    isDeterministicFallback: true,
  };
}


const FALLBACK_QUESTION_CORRECT_INDEX: Record<string, number> = {
  course_computer_literacy_01: 1,
  course_eng_01: 0,
  course_logic: 2,
  course_math_01: 0,
  course_physics_01: 0,
  course_turkish_01: 0,
};

/**
 * Deterministic question fallbacks are valid only when their answer key is
 * persisted in the server question table before the sanitized payload is
 * returned. Otherwise submit_answer_attempt() would correctly treat the
 * fallback as an unknown question and every answer would be marked wrong.
 */
async function getPersistedDeterministicQuestionFallback(
  courseId: string,
  skillId: string,
  difficulty: string,
  language: TutorLanguage,
  service: SupabaseClient,
) {
  const fallback = getDeterministicQuestionFallback(courseId, skillId, difficulty, language);
  // See FALLBACK_CORRECT_INDEX note: an unmapped course id must not default to
  // option 0; a missing key throws so the mis-scoring bug cannot hide.
  const correctIndex = FALLBACK_QUESTION_CORRECT_INDEX[courseId];
  if (!Number.isInteger(correctIndex) || correctIndex < 0 || correctIndex > 3) {
    throw new Error(`Fallback kurs '${courseId}' uçun javob kaliti topilmadi.`);
  }
  const explanation = language === "en"
    ? "Verified solution for server fallback question."
    : language === "ru"
      ? "Подтверждённое решение для резервного вопроса сервера."
      : "Server fallback savoli uçun tasdiqlangan yeçim.";
  const { error } = await service.from('questions').upsert({
    id: fallback.id,
    course_id: courseId,
    skill_id: skillId,
    text: fallback.text,
    options: fallback.options,
    correct_index: correctIndex,
    difficulty,
    explanation,
    formula_latex: fallback.formulaLatex || null,
    is_placement: false,
  });
  if (error) throw new Error(`Fallback savolini serverga saqlab bölmadi: ${error.message}`);
  return fallback;
}

function getDeterministicQuestionFallback(
  courseId: string,
  skillId: string,
  difficulty: string,
  language: TutorLanguage = "uz",
) {
  const isEn = language === "en";
  const isRu = language === "ru";
  const base = {
    id: `q_fallback_${skillId}_${difficulty}_${language}`,
    courseId,
    skillId,
    difficulty,
    isAiGenerated: false,
    isDeterministicFallback: true,
  } as const;

  // Subject-scoped deterministic fallback — must match the requested course.
  switch (courseId) {
    case "course_computer_literacy_01":
      return {
        ...base,
        text: isEn
          ? "Which keyboard shortcut copies selected text on Windows?"
          : isRu
            ? "Какое сочетание клавиш используется для копирования выделенного текста в Windows?"
            : "Windows operatsion tizimida belgilangan matnni nusxalaş (Copy) uçun qaysi klaviatura yorliği işlatiladi?",
        formulaLatex: null,
        options: ["Ctrl + X", "Ctrl + C", "Ctrl + Z", "Alt + F4"],
      };
    case "course_eng_01":
      return {
        ...base,
        text: "Choose the correct word: 'She has a very ___ understanding of the topic.'",
        formulaLatex: null,
        options: ["deep", "deeply", "depth", "deepness"],
      };
    case "course_logic":
      return {
        ...base,
        text: isEn
          ? "What is the next number in the sequence 2, 4, 8, 16, ...?"
          : isRu
            ? "Какое число продолжает последовательность 2, 4, 8, 16, ...?"
            : "2, 4, 8, 16, ... ketma-ketligidagi keyingi son qaysi?",
        formulaLatex: null,
        options: ["24", "30", "32", "34"],
      };
    case "course_turkish_01":
      return {
        ...base,
        text: isEn
          ? "Which is the correct Turkish form of 'I live in Istanbul'?"
          : isRu
            ? "Какой правильный турецкий перевод фразы «Я живу в Стамбуле»?"
            : "«Men İstanbulda yaşayman» gapining töğri turkça şakli qaysi?",
        formulaLatex: null,
        options: [
          "İstanbul’da yaşıyorum.",
          "İstanbul’de yaşıyorum.",
          "İstanbul’dan yaşıyorum.",
          "İstanbul’a yaşıyorum.",
        ],
      };
    case "course_physics_01":
      return {
        ...base,
        text: isEn
          ? "A net force of 15 N acts on a 5 kg object. What acceleration does the object gain?"
          : isRu
            ? "На тело массой 5 кг действует равнодействующая сила 15 Н. Какое ускорение получит тело?"
            : "Massasi 5 kg bölgan jismga 15 N natijaviy kuç ta’sir etganda jism qanday tezlaniş oladi?",
        formulaLatex: "a = \\frac{F}{m}",
        options: isRu
          ? ["3 м/с²", "75 м/с²", "0,33 м/с²", "10 м/с²"]
          : isEn
            ? ["3 m/s²", "75 m/s²", "0.33 m/s²", "10 m/s²"]
            : ["3 m/s²", "75 m/s²", "0,33 m/s²", "10 m/s²"],
      };
    case "course_math_01":
      return {
        ...base,
        text: isEn
          ? "Given f(x) = 3x + 2, find the value of f(2):"
          : isRu
            ? "Дана функция f(x) = 3x + 2. Найдите значение f(2):"
            : "f(x) = 3x + 2 funksiyasi berilgan. Agar x = 2 bölsa, f(2) ning qiymatini toping:",
        formulaLatex: "f(2) = 3(2) + 2",
        options: ["8", "6", "7", "5"],
      };
    default:
      return {
        ...base,
        text: isEn
          ? "We recommend reviewing this topic and solving additional practice problems."
          : isRu
            ? "Рекомендуется повторить эту тему и решить дополнительные упражнения."
            : "Uşbu mavzuni qayta körib çiqiş va misollar yeçiş tavsiya etiladi.",
        formulaLatex: null,
        options: isEn
          ? ["Understood", "Need to review", "I have questions", "I will practice more"]
          : isRu
            ? ["Понятно", "Нужно повторить", "Есть вопросы", "Потренируюсь ещё"]
            : ["Tuşundim", "Qayta köriş kerak", "Savollarim bor", "Yana maşq qilaman"],
      };
  }
}

// ==========================================
// ACTION: GENERATE QUESTION VARIANT (TIER 3 AI WITH BLIND CROSS-CHECK)
// ==========================================
function parseAiJsonObject(raw: string): Record<string, unknown> | null {
  for (const candidate of [raw, sanitizeJsonStringLiterals(raw)]) {
    try {
      const parsed = JSON.parse(candidate);
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      // Try next strategy
    }
  }
  const match = raw.match(/\{[\s\S]*\}/);
  if (match) {
    try {
      const parsed = JSON.parse(sanitizeJsonStringLiterals(match[0]));
      if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      return null;
    }
  }
  return null;
}

async function handleGenerateQuestionVariant(
  payload: GenerateQuestionVariantRequest,
  userId: string,
  service: SupabaseClient,
  geminiApiKey?: string,
  language: TutorLanguage = "uz",
): Promise<Record<string, unknown>> {
  if (payload.courseId === MATH_MASTERY_COURSE) {
    return { status: "unavailable" };
  }

  try {
    const { data: ctx, error: ctxErr } = await service.rpc("question_variant_context", {
      p_user_id: userId,
      p_lesson_id: payload.lessonId,
      p_question_id: payload.questionId,
    });
    if (ctxErr || !ctx) {
      return { status: "unavailable" };
    }
    if (ctx.status === "already_active" && ctx.payload) {
      return ctx.payload as Record<string, unknown>;
    }
    if (ctx.status !== "ready") {
      return { status: "unavailable" };
    }
    if (!geminiApiKey) {
      return { status: "unavailable" };
    }

    const base = (ctx.base ?? {}) as Record<string, unknown>;
    const priorTexts = Array.isArray(ctx.priorTexts) ? (ctx.priorTexts as string[]) : [];
    const avoidIndex = typeof ctx.avoidIndex === "number" ? ctx.avoidIndex : -1;

    const genSystem = [
      "You are an expert EdTech assessment author for BilimYöl Smart Edu.",
      "Generate ONE brand-new multiple-choice question testing the EXACT same competency, difficulty, CEFR level (if any), and language as the reference question.",
      "RULES:",
      "1. Use a COMPLETELY NEW scenario, sentence, examples, or numbers — never rephrase or reuse the reference question or prior variants.",
      "2. Return JSON ONLY with exact keys: text (string), textRu (optional string), contextSnippet (optional string), options (array of exactly 4 unique non-empty strings), optionsRu (optional array of 4 strings), correctIndex (integer 0..3), explanation (string explaining why the correct option is right).",
      "3. Exactly ONE option must be unambiguously correct; the other 3 must be plausible distractors.",
      "4. For any Uzbek text (text, contextSnippet, options, explanation), strictly use the new Uzbek Latin alphabet: O‘/o‘ → Ö/ö, G‘/g‘ → Ğ/ğ, Sh/sh → Ş/ş, Ch/ch → Ç/ç. Preserve English/Turkish target sentences, formulas, code, and Russian Cyrillic fields.",
      "5. Never output markdown fences or commentary outside the JSON object.",
    ].join("\n");

    const genUser = JSON.stringify({
      courseId: ctx.courseId,
      skillId: ctx.gradedSkillId,
      difficulty: ctx.difficulty,
      cefrLevel: ctx.cefrLevel ?? null,
      topic: ctx.topic ?? null,
      referenceQuestion: {
        text: base.text ?? "",
        textRu: base.textRu ?? null,
        contextSnippet: base.contextSnippet ?? null,
        options: base.options ?? [],
      },
      forbiddenPriorTexts: priorTexts.slice(0, 6),
    });

    const rawDraft = await callGeminiAPI(genSystem, genUser, geminiApiKey, undefined, language);
    if (!rawDraft) return { status: "unavailable" };

    const parsed = parseAiJsonObject(rawDraft);
    if (!parsed) return { status: "unavailable" };

    const text = typeof parsed.text === "string" ? parsed.text.trim() : "";
    const textRu = typeof parsed.textRu === "string" && parsed.textRu.trim() ? parsed.textRu.trim() : undefined;
    const contextSnippet = typeof parsed.contextSnippet === "string" && parsed.contextSnippet.trim()
      ? parsed.contextSnippet.trim()
      : undefined;
    const explanation = typeof parsed.explanation === "string" ? parsed.explanation.trim() : "";
    const rawOptions = Array.isArray(parsed.options)
      ? parsed.options.map((o) => String(o ?? "").trim()).filter(Boolean)
      : [];
    const rawOptionsRu = Array.isArray(parsed.optionsRu) && parsed.optionsRu.length === 4
      ? parsed.optionsRu.map((o) => String(o ?? "").trim())
      : undefined;
    const draftCorrectIndex = typeof parsed.correctIndex === "number" ? parsed.correctIndex : -1;

    if (
      !text ||
      !explanation ||
      rawOptions.length !== 4 ||
      new Set(rawOptions.map((o) => o.toLowerCase())).size !== 4 ||
      !Number.isInteger(draftCorrectIndex) ||
      draftCorrectIndex < 0 ||
      draftCorrectIndex > 3
    ) {
      return { status: "unavailable" };
    }

    // Blind shuffled independent cross-check (no answer key or explanation provided)
    const perm = [2, 0, 3, 1];
    const shuffledOptions = perm.map((idx) => rawOptions[idx]);
    const expectedShuffledIndex = perm.indexOf(draftCorrectIndex);

    const verifySystem = [
      "You are an independent strict exam grader.",
      "Solve the multiple-choice question below without external hints.",
      'Return JSON ONLY: {"answerIndex": <integer 0..3>}.',
    ].join("\n");
    const verifyUser = JSON.stringify({
      text,
      contextSnippet: contextSnippet ?? null,
      options: shuffledOptions,
    });

    const rawVerify = await callGeminiAPI(verifySystem, verifyUser, geminiApiKey, undefined, language);
    if (!rawVerify) return { status: "unavailable" };
    const verified = parseAiJsonObject(rawVerify);
    const verifiedIdx = typeof verified?.answerIndex === "number" ? verified.answerIndex : -1;
    if (verifiedIdx !== expectedShuffledIndex) {
      return { status: "unavailable" };
    }

    // Shift correct option away from avoidIndex
    const finalOptions = [...rawOptions];
    const finalOptionsRu = rawOptionsRu ? [...rawOptionsRu] : undefined;
    let finalCorrectIndex = draftCorrectIndex;
    if (avoidIndex >= 0 && avoidIndex <= 3 && finalCorrectIndex === avoidIndex) {
      const swapWith = (finalCorrectIndex + 1) % 4;
      [finalOptions[finalCorrectIndex], finalOptions[swapWith]] = [
        finalOptions[swapWith],
        finalOptions[finalCorrectIndex],
      ];
      if (finalOptionsRu) {
        [finalOptionsRu[finalCorrectIndex], finalOptionsRu[swapWith]] = [
          finalOptionsRu[swapWith],
          finalOptionsRu[finalCorrectIndex],
        ];
      }
      finalCorrectIndex = swapWith;
    }

    const variantCourseId = typeof ctx.courseId === "string" ? ctx.courseId : payload.courseId;
    const normalizeText = (value: string) =>
      language === "uz" ? updatedCourseText(value, variantCourseId) : value;
    const normText = normalizeText(text);
    const normContext = contextSnippet ? normalizeText(contextSnippet) : null;
    const normOptions = finalOptions.map((o) => normalizeText(o));
    const normExplanation = normalizeText(explanation);

    const { data: recorded, error: recErr } = await service.rpc("record_ai_question_variant", {
      p_user_id: userId,
      p_lesson_id: payload.lessonId,
      p_question_id: payload.questionId,
      p_request_key: payload.requestKey,
      p_variant: {
        text: normText,
        textRu: textRu ?? null,
        contextSnippet: normContext,
        options: normOptions,
        optionsRu: finalOptionsRu ?? normOptions,
        correctIndex: finalCorrectIndex,
        explanation: normExplanation,
      },
    });
    if (recErr || !recorded || recorded.status !== "issued") {
      return { status: "unavailable" };
    }
    return recorded as Record<string, unknown>;
  } catch {
    return { status: "unavailable" };
  }
}

// ==========================================
// AUDIT LOGGING HELPER (No Sensitive Data)
// ==========================================
function logAudit(meta: { requestId: string; userId: string; action: string; latency: number; status: number }) {
  console.log(`[Yölçi AI Audit] req=${meta.requestId} user=${meta.userId} action=${meta.action} latency=${meta.latency}ms status=${meta.status}`);
}
