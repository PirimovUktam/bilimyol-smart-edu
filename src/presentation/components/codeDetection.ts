const HTML_TAG_RE =
  /(?:<\/[a-zA-Z][a-zA-Z0-9-]*>|<[a-zA-Z][a-zA-Z0-9-]*\b[^>]*\/>|<(?:!DOCTYPE|html|head|body|main|nav|header|footer|section|article|aside|div|span|p|a|h[1-6]|img|br|hr|input|label|form|button|textarea|select|option|fieldset|legend|ul|ol|li|dl|dt|dd|table|thead|tbody|tfoot|tr|td|th|script|style|link|meta|title|iframe|svg|canvas|video|audio|source|figure|figcaption|strong|em|small|mark|details|summary|code|pre)\b[^>]*>)/i;

const CODE_STATEMENT_RE =
  /(?:\b(?:print|len|range|int|str|float|input|isinstance|type)\s*\(|^\s*(?:def\s+[a-zA-Z_]\w*\s*\(|class\s+[a-zA-Z_]\w*[\s:(]|import\s+[a-zA-Z_]\w*|from\s+[a-zA-Z_.]+\s+import\b|return(?:\s+|$)|for\s+[a-zA-Z_]\w*\s+in\s+|while\s+.+:\s*$|if\s+.+:\s*$|elif\s+.+:\s*$|else\s*:\s*$)|^\s*[a-zA-Z_]\w*\s*=\s*(?:["'][^"\n']*["']|[^\n]*(?:\/\/|==|!=|\s\*\s))|^\s*[a-zA-Z-]+\s*:\s*[^;\n]+;\s*$|(?:^|\s)[.#]?[a-zA-Z][a-zA-Z0-9_-]*\s*\{\s*[a-z-]+\s*:)/m;

/**
 * Returns true when `source` looks like HTML, CSS, or programming code rather
 * than mathematical LaTeX, ensuring code is never passed into KaTeX math mode.
 * Real math expressions (`k < 0`, `y = 2x - 4`, `\frac{x^2-9}{x-3}`) return false.
 */
export function isCodeLikeContent(source: string): boolean {
  const trimmed = source.trim();
  if (!trimmed) return false;
  return HTML_TAG_RE.test(trimmed) || CODE_STATEMENT_RE.test(trimmed);
}
