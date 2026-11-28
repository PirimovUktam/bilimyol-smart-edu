const HTML_TAG_RE =
  /(?:<\/[a-zA-Z][a-zA-Z0-9-]*>|<(?:!DOCTYPE|html|head|body|main|nav|header|footer|section|article|aside|div|span|p|a|h[1-6]|img|br|hr|input|label|form|button|ul|ol|li|table|tr|td|th|script|style|link|meta|title|iframe|svg|code|pre)\b[^>]*>)/i;

const CODE_STATEMENT_RE =
  /(?:\b(?:print|def|return|import|from|elif|while)\s*\(|^\s*for\s+[a-zA-Z_]\w*\s+in\s+|^\s*if\s+.+:\s*$|^\s*[a-zA-Z-]+\s*:\s*[^;\n]+;\s*$|(?:^|\s)[.#]?[a-zA-Z][a-zA-Z0-9_-]*\s*\{\s*[a-z-]+\s*:)/m;

/**
 * Returns true when `source` looks like HTML, CSS, or programming code rather
 * than mathematical LaTeX, ensuring code is never passed into KaTeX math mode.
 * Real math inequalities (`k < 0`, `x > 2`, `\frac{x^2-9}{x-3}`) return false.
 */
export function isCodeLikeContent(source: string): boolean {
  const trimmed = source.trim();
  if (!trimmed) return false;
  return HTML_TAG_RE.test(trimmed) || CODE_STATEMENT_RE.test(trimmed);
}
