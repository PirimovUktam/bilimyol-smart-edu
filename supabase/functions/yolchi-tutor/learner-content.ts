/** Pure boundary shared by fresh, cached and deterministic lesson responses. */
const answerFields = new Set([
  'correctIndex', 'correct_index', 'correctOption', 'correct_option',
  'correctOptionId', 'correct_option_id', 'correctAnswer', 'correct_answer',
  'answerIndex', 'answer_index', 'answer', 'explanation',
]);

const SPOILER_FORMULA_LATEX_RE =
  /\\implies|\\Rightarrow|=>|->|→|=\s*\?|\bD\s*=\s*b\^2|x_0\s*=\s*-\\frac\{b\}\{2a\}|\b[fg]\(\s*-?\d+\s*\)\s*=|^\s*0\s*=\s*[-+]?\d*x|a\^2\s*\+\s*b\^2\s*=\s*\(a\s*\+\s*b\)\^2/i;

const CHAINED_FUNC_EQ_RE = /^(\s*[fg]\(x\)\s*=\s*[^=]+?)\s*=\s*[-+]?\d+(?:\.\d+)?\s*$/i;

/**
 * Post-parse anti-spoiler sanitizer for learner-visible question `formulaLatex`.
 * Keeps clean problem stems (`f(x) = 2x + 3`, `\frac{x^2 - 9}{x - 3}`) while
 * stripping worked substitutions, implication arrows, and formula giveaways.
 */
export function sanitizeQuestionFormulaLatex(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;

  const chained = CHAINED_FUNC_EQ_RE.exec(trimmed);
  if (chained) {
    const stemOnly = chained[1].trim();
    return SPOILER_FORMULA_LATEX_RE.test(stemOnly) ? null : stemOnly;
  }

  if (SPOILER_FORMULA_LATEX_RE.test(trimmed)) {
    return null;
  }

  return trimmed;
}

export function stripAnswerKeys(value: unknown): any {
  if (Array.isArray(value)) return value.map(stripAnswerKeys);
  if (value === null || typeof value !== 'object') return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([key]) => !answerFields.has(key))
      .map(([key, nested]) => {
        if (key === 'formulaLatex' || key === 'formula_latex') {
          return [key, sanitizeQuestionFormulaLatex(nested)];
        }
        return [key, stripAnswerKeys(nested)];
      }),
  );
}

/** Template ids are not global question ids: each skill owns its answer row. */
export function scopeFallbackQuestionId(sourceId: string, courseId: string, skillId: string): string {
  return `${sourceId}_${courseId}_${skillId}`;
}
