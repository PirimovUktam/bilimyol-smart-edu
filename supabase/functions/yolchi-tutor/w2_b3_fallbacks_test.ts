import {
  FALLBACK_CORRECT_INDEX,
  FALLBACK_QUESTION_CORRECT_INDEX,
  getDeterministicLessonFallback,
  getDeterministicQuestionFallback,
} from "./fallbacks.ts";

function assert(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(`ASSERT FAILED: ${message}`);
  }
}

Deno.test("W2-B3 FIX-P1-21 & FIX-P1-22: executable yolchi-tutor deterministic fallbacks verify keys, PEP 285, Moser removal & constructive alignment", () => {
  // 1. IT Python fallback: PEP 285 True/int collision eliminated + valid keys
  const itPyLesson = getDeterministicLessonFallback("course_it", "skill_it_python", "Python", "medium");
  const it3 = itPyLesson.questions.find((q) => q.id === "q_fallback_it_3");
  assert(Boolean(it3), "Expected q_fallback_it_3 in skill_it_python fallback lesson");
  assert(!it3!.options.includes("True"), "q_fallback_it_3 must not include PEP 285 True/int collision");
  assert(it3!.options.includes("None"), 'q_fallback_it_3 must include "None"');
  assert(it3!.options[FALLBACK_CORRECT_INDEX[it3!.id]] === "42", 'q_fallback_it_3 key must resolve to "42"');
  assert(Boolean((it3 as { explanation?: string }).explanation), "q_fallback_it_3 must include explanation");

  // 2. IT Web fallback: skill-specific template with real HTML + CSS constructive alignment
  const itWebLesson = getDeterministicLessonFallback("course_it", "skill_it_web", "Veb", "medium");
  const webStepBlob = JSON.stringify(itWebLesson.steps);
  assert(webStepBlob.includes("```html"), "skill_it_web fallback must contain fenced html block");
  assert(webStepBlob.includes("```css"), "skill_it_web fallback must contain fenced css block");
  assert(webStepBlob.includes("href") && webStepBlob.includes("color") && webStepBlob.includes("<img"),
    "skill_it_web fallback steps must teach void <img>, href, and CSS color before quizzing them");
  assert(itWebLesson.questions[0].id === "q_fallback_it_web_1", "Expected skill_it_web question IDs");
  assert(itWebLesson.questions[0].options[FALLBACK_CORRECT_INDEX["q_fallback_it_web_1"]] === "<img>", "q_fallback_it_web_1 must key <img>");
  assert(itWebLesson.questions[1].options[FALLBACK_CORRECT_INDEX["q_fallback_it_web_2"]] === "color", "q_fallback_it_web_2 must key color");
  assert(itWebLesson.questions[2].options[FALLBACK_CORRECT_INDEX["q_fallback_it_web_3"]] === "href", "q_fallback_it_web_3 must key href");

  const itWebQ = getDeterministicQuestionFallback("course_it", "skill_it_web", "easy");
  assert(itWebQ.options[FALLBACK_QUESTION_CORRECT_INDEX["course_it"]] === "<img>", "skill_it_web fallback question must key <img>");

  // 3. Logic Patterns fallback: 5-term 2,4,8,16,32 -> 64, zero Moser collision, zero step_2 spoiler, zero typos
  const logicPatLesson = getDeterministicLessonFallback("course_logic", "skill_logic_patterns", "Naqshlar", "medium");
  const logicBlob = JSON.stringify(logicPatLesson);
  assert(!logicBlob.includes("16 × 2 = 32"), "step_2 must not spoil 16 × 2 = 32");
  assert(!logicBlob.includes("qandai"), 'Spelling bug "qandai" must be fixed');
  assert(!logicBlob.includes("barobiga"), 'Spelling bug "barobiga" must be fixed');
  assert(!logicBlob.includes("Barcha A → B"), 'Malformed implication "Barcha A → B" must be fixed');
  assert(!/2,\s*4,\s*8,\s*16,\s*\.\.\./.test(logicBlob), "4-term 2, 4, 8, 16 sequence must be expanded to 5 terms");
  const logicQ1 = logicPatLesson.questions[0];
  assert(logicQ1.text.includes("2, 4, 8, 16, 32, ..."), "Expected 5-term 2, 4, 8, 16, 32 sequence");
  assert(logicQ1.options[FALLBACK_CORRECT_INDEX[logicQ1.id]] === "64", "q_fallback_logic_1 must key 64");
  assert(!logicQ1.options.includes("30") && !logicQ1.options.includes("62"), "No cubic collision distractors");

  const logicPatQ = getDeterministicQuestionFallback("course_logic", "skill_logic_patterns", "medium");
  assert(logicPatQ.text.includes("2, 4, 8, 16, 32, ..."), "Question fallback must use 5-term sequence");
  assert(logicPatQ.options[FALLBACK_QUESTION_CORRECT_INDEX["course_logic"]] === "64", "course_logic pattern question key must resolve to 64");

  // 4. Logic Puzzles fallback: skill-specific syllogism/converse template
  const logicPuzLesson = getDeterministicLessonFallback("course_logic", "skill_logic_puzzles", "Mantiq", "medium");
  assert(logicPuzLesson.questions[0].id === "q_fallback_logic_puz_1", "Expected skill_logic_puzzles template");
  assert(logicPuzLesson.questions[0].options[FALLBACK_CORRECT_INDEX["q_fallback_logic_puz_1"]] === "A → C", "q_fallback_logic_puz_1 must key A → C");
  assert(
    logicPuzLesson.questions[2].options[FALLBACK_CORRECT_INDEX["q_fallback_logic_puz_3"]] === "Yomg‘ir yog‘gan-yog‘maganini aniqlab bo‘lmaydi",
    "q_fallback_logic_puz_3 must test converse fallacy cleanly",
  );
  const logicPuzQ = getDeterministicQuestionFallback("course_logic", "skill_logic_puzzles", "medium");
  assert(logicPuzQ.options[FALLBACK_QUESTION_CORRECT_INDEX["course_logic"]] === "A → C", "course_logic puzzle question key must resolve to A → C");

  // 5. Every lesson fallback question across all 4 courses has a valid in-bounds FALLBACK_CORRECT_INDEX
  for (const [cid, sid] of [
    ["course_eng_01", "skill_eng_vocab"],
    ["course_it", "skill_it_python"],
    ["course_it", "skill_it_web"],
    ["course_logic", "skill_logic_puzzles"],
    ["course_logic", "skill_logic_patterns"],
    ["course_math_01", "skill_math_functions"],
  ] as const) {
    const lesson = getDeterministicLessonFallback(cid, sid, "Mavzu", "medium");
    assert(lesson.steps.length >= 3, `${cid}/${sid} fallback must have >= 3 steps`);
    assert(lesson.questions.length >= 3, `${cid}/${sid} fallback must have >= 3 questions`);
    for (const q of lesson.questions) {
      const idx = FALLBACK_CORRECT_INDEX[q.id];
      assert(Number.isInteger(idx) && idx >= 0 && idx < q.options.length, `Invalid FALLBACK_CORRECT_INDEX for ${q.id}`);
    }
  }
});
