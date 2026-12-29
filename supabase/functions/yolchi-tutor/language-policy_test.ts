import { assertEquals, assertStringIncludes } from "jsr:@std/assert@1";
import {
  buildAskTutorSystemPrompt,
  buildDiagnoseMistakeFallback,
  buildDiagnoseMistakeSystemPrompt,
  buildLanguageOverrideNote,
  finalizeTutorResponse,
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
