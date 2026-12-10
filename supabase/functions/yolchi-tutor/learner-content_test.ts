import { sanitizeQuestionFormulaLatex, stripAnswerKeys } from "./learner-content.ts";

function assertEqual(actual: unknown, expected: unknown, label?: string): void {
  if (actual !== expected) {
    throw new Error(`${label ? `${label}: ` : ""}expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
  }
}

Deno.test("sanitizeQuestionFormulaLatex strips worked substitutions, arrows, and formula giveaways", () => {
  assertEqual(sanitizeQuestionFormulaLatex("f(4) = 2(4) + 3"), null, "f(4) substitution");
  assertEqual(sanitizeQuestionFormulaLatex("x = 0 \\implies y = -4"), null, "implies arrow");
  assertEqual(sanitizeQuestionFormulaLatex("3x - 5 = 13 \\Rightarrow x = 6"), null, "Rightarrow");
  assertEqual(sanitizeQuestionFormulaLatex("D = b^2 - 4ac"), null, "discriminant formula");
  assertEqual(sanitizeQuestionFormulaLatex("x_0 = -\\frac{b}{2a}"), null, "vertex formula");
  assertEqual(sanitizeQuestionFormulaLatex("0 = 2x - 4"), null, "0 = kx + b");
  assertEqual(sanitizeQuestionFormulaLatex("f(2) = 3(2) + 2 = ?"), null, "= ? placeholder");

  // Chained f(x) = expr = c recovers clean stem
  assertEqual(sanitizeQuestionFormulaLatex("f(x) = 3x - 5 = 13"), "f(x) = 3x - 5", "chained f(x)");

  // Clean unspoiled stems remain intact
  assertEqual(sanitizeQuestionFormulaLatex("f(x) = 2x + 3"), "f(x) = 2x + 3", "clean linear");
  assertEqual(sanitizeQuestionFormulaLatex("\\frac{x^2 - 9}{x - 3}"), "\\frac{x^2 - 9}{x - 3}", "clean fraction");
});

Deno.test("stripAnswerKeys removes answer keys and scrubs spoiler formulaLatex while preserving teaching formulaData.latex", () => {
  const sanitized = stripAnswerKeys({
    id: "step_2",
    formulaData: {
      latex: "3x - 5 = 13 \\Rightarrow x = 6",
    },
    interactiveQuestion: {
      id: "q_ai_1",
      text: "f(4) ni toping",
      formulaLatex: "f(4) = 2(4) + 3",
      correctIndex: 0,
      explanation: "11",
    },
  });

  assertEqual(sanitized.formulaData.latex, "3x - 5 = 13 \\Rightarrow x = 6");
  assertEqual(sanitized.interactiveQuestion.formulaLatex, null);
  assertEqual("correctIndex" in sanitized.interactiveQuestion, false);
  assertEqual("explanation" in sanitized.interactiveQuestion, false);
});
