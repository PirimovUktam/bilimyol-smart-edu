import { assertEquals, assertStringIncludes } from "jsr:@std/assert@1";
import { stripAnswerKeys } from "./learner-content.ts";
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
  promptLanguageLabel,
  shouldNormalizeUzbekOutput,
} from "./language-policy.ts";

Deno.test("normalizeTutorLanguage preserves uz, ru, and en and defaults unknown values to uz", () => {
  assertEquals(normalizeTutorLanguage("en"), "en");
  assertEquals(normalizeTutorLanguage("ru"), "ru");
  assertEquals(normalizeTutorLanguage("uz"), "uz");
  assertEquals(normalizeTutorLanguage(undefined), "uz");
  assertEquals(normalizeTutorLanguage("fr"), "uz");
  assertEquals(promptLanguageLabel("en"), "English");
  assertEquals(promptLanguageLabel("ru"), "Russian (Cyrillic)");
  assertEquals(promptLanguageLabel("uz"), "Uzbek (Latin)");
});

Deno.test("buildAskTutorSystemPrompt and diagnose prompt select English for en requests", () => {
  const askEn = buildAskTutorSystemPrompt({
    language: "en",
    mathPilot: false,
    turkishPartner: false,
  });
  assertStringIncludes(askEn, "Write the answer in English");

  const diagEn = buildDiagnoseMistakeSystemPrompt({
    language: "en",
    isTurkish: false,
  });
  assertStringIncludes(diagEn, "clearly in English");

  const fallbackEn = buildDiagnoseMistakeFallback(
    { selectedOption: "8", correctOption: "11" },
    "en",
  );
  assertEquals(fallbackEn.title, "Mistake review");
  assertStringIncludes(fallbackEn.suggestedAction, "short practice exercise");
  assertEquals(fallbackEn.suggestedAction.includes("şort"), false);

  assertStringIncludes(buildLanguageOverrideNote("en"), "natural English");
  assertStringIncludes(buildLanguageOverrideNote("ru"), "natural Russian");
  assertEquals(buildLanguageOverrideNote("uz"), "");

  // Lesson & question prompts must not carry contradictory Uzbek-only rules or fallbacks in EN/RU
  assertStringIncludes(buildLessonLanguageRule("en"), "English");
  assertEquals(buildLessonLanguageRule("en").includes("özbek"), false);
  assertStringIncludes(buildLessonLanguageRule("ru"), "русском языке");
  assertStringIncludes(buildQuestionTextPlaceholder("en"), "English");
  assertEquals(buildQuestionTextPlaceholder("en").includes("Özbek"), false);
  assertEquals(buildLessonDefaultFallbacks("en").explanation, "Correct solution.");
  assertEquals(buildLessonDefaultFallbacks("ru").explanation, "Правильное решение.");

  // Uzbek spelling prompt suffix is appended ONLY for uz
  const basePrompt = "Return JSON only.";
  assertEquals(appendUzbekSpellingRuleIfNeeded(basePrompt, "en"), basePrompt);
  assertEquals(appendUzbekSpellingRuleIfNeeded(basePrompt, "ru"), basePrompt);
  assertStringIncludes(appendUzbekSpellingRuleIfNeeded(basePrompt, "uz"), "When writing Uzbek");
});

Deno.test("finalizeTutorResponse skips Uzbek normalization for en and ru while preserving it for uz", () => {
  assertEquals(shouldNormalizeUzbekOutput("en"), false);
  assertEquals(shouldNormalizeUzbekOutput("ru"), false);
  assertEquals(shouldNormalizeUzbekOutput("uz"), true);

  const enPayload = {
    tutorName: "Yölçi AI",
    title: "Check your short approach",
    answer: "Use a short method to teach and check each step, then choose the right option.",
    steps: [
      { title: "Short summary", content: "Push through each challenge carefully." },
    ],
  };
  const finalizedEn = finalizeTutorResponse(enPayload, "en", "course_math_01");
  assertEquals(finalizedEn, enPayload);
  assertEquals(finalizedEn.answer.includes("şort"), false);
  assertEquals(finalizedEn.answer.includes("teaç"), false);
  assertEquals(finalizedEn.title.includes("approaç"), false);

  const ruPayload = {
    tutorName: "Yölçi AI",
    answer: "Используйте short подход и проверьте шаг.",
  };
  const finalizedRu = finalizeTutorResponse(ruPayload, "ru", "course_math_01");
  assertEquals(finalizedRu, ruPayload);

  const uzPayload = {
    tutorName: "Yo‘lchi AI",
    answer: "O‘quvchi uchun shartni tushunish muhim.",
  };
  const finalizedUz = finalizeTutorResponse(uzPayload, "uz", "course_math_01");
  assertEquals(finalizedUz.tutorName, "Yölçi AI");
  assertEquals(finalizedUz.answer, "Öquvçi uçun şartni tuşuniş muhim.");
});

Deno.test("stripAnswerKeys removes acceptedAnswers, localized explanations, and mistakeFeedbackByOption recursively", () => {
  const raw = {
    id: "step_1",
    title: "Check",
    interactiveQuestion: {
      id: "q_1",
      text: "Translate 'book'",
      options: ["kitob", "daftar"],
      correctIndex: 0,
      correct_index: 0,
      acceptedAnswers: ["kitob", "book"],
      accepted_answers: ["kitob"],
      explanation: "Uzbek secret",
      explanationRu: "Russian secret",
      explanation_ru: "Russian snake secret",
      mistakeFeedbackByOption: {
        "1": { uz: "Xato", ru: "Неверно" },
      },
      nested: [
        {
          keep: "visible",
          acceptedAnswers: ["secret"],
          explanationRu: "nested secret",
          mistakeFeedbackByOption: { "0": "hint" },
        },
      ],
    },
  };

  assertEquals(stripAnswerKeys(raw), {
    id: "step_1",
    title: "Check",
    interactiveQuestion: {
      id: "q_1",
      text: "Translate 'book'",
      options: ["kitob", "daftar"],
      nested: [{ keep: "visible" }],
    },
  });
});

Deno.test("isOriginAllowed permits loopback HTTP only on local disposable Supabase dev URLs", () => {
  const allowed = new Set(["https://bilimyol.uz", "https://app.bilimyol.uz"]);

  assertEquals(isOriginAllowed("http://127.0.0.1:3000", allowed, "http://kong:8000"), true);
  assertEquals(isOriginAllowed("http://localhost:5173", allowed, "http://supabase_kong_Bilimyol:8000"), true);
  assertEquals(isOriginAllowed("http://127.0.0.1:3000", allowed, "http://127.0.0.1:54321"), true);
  assertEquals(isOriginAllowed("https://evil.example", allowed, "http://kong:8000"), false);
  assertEquals(isOriginAllowed("http://127.0.0.1:3000", allowed, "https://jlqbenwojcgbloamfyis.supabase.co"), false);
  assertEquals(isOriginAllowed("https://evil.example", allowed, "https://jlqbenwojcgbloamfyis.supabase.co"), false);
  assertEquals(isOriginAllowed("https://bilimyol.uz", allowed, "https://jlqbenwojcgbloamfyis.supabase.co"), true);
  assertEquals(isOriginAllowed(undefined, allowed, "https://jlqbenwojcgbloamfyis.supabase.co"), true);
});
