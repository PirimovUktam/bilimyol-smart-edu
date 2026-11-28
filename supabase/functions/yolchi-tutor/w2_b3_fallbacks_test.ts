function assert(condition: boolean, message: string): void {
  if (!condition) {
    throw new Error(`ASSERT FAILED: ${message}`);
  }
}

Deno.test("W2-B3 FIX-P1-21 & FIX-P1-22: yolchi-tutor deterministic fallbacks fix PEP 285, Moser collision, step_2 spoiler & typos", () => {
  const src = Deno.readTextFileSync(new URL("./index.ts", import.meta.url));

  // FIX-P1-22: q_fallback_it_3 must use "None" instead of "True" (PEP 285: isinstance(True, int) == True)
  const it3Start = src.indexOf('id: "q_fallback_it_3"');
  assert(it3Start > 0, "Expected q_fallback_it_3 in index.ts");
  const it3Snippet = src.slice(it3Start, it3Start + 400);
  assert(!it3Snippet.includes('"True"'), "q_fallback_it_3 must not contain PEP 285 True/int collision");
  assert(it3Snippet.includes('"None"'), 'q_fallback_it_3 must replace "True" with "None"');
  assert(it3Snippet.includes("explanation:"), "q_fallback_it_3 must include explicit explanation");

  // Skill-specific IT web fallback & Logic puzzles fallback
  assert(src.includes('q_fallback_it_web_1'), "course_it fallback must have skill_it_web template");
  assert(src.includes('q_fallback_logic_puz_1'), "course_logic fallback must have skill_logic_puzzles template");

  // FIX-P1-21: Moser 2,4,8,16 -> 30 vs 32 collision, step_2 spoiler & spelling bugs eliminated
  assert(!src.includes("16 × 2 = 32"), "step_2 must not spoil 16 x 2 = 32");
  assert(!src.includes("qandai"), 'Spelling bug "qandai" must be fixed');
  assert(!src.includes("barobiga"), 'Spelling bug "barobiga" must be fixed');
  assert(!src.includes("Barcha A → B"), 'Malformed implication "Barcha A → B" must be fixed');
  assert(!/2,\s*4,\s*8,\s*16,\s*\.\.\./.test(src), "4-term 2, 4, 8, 16 sequence must be expanded to 5 terms");
  assert(src.includes("2, 4, 8, 16, 32, ..."), "Expected 5-term 2, 4, 8, 16, 32 sequence");
});
