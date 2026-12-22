/**
 * Tokenize text for semantic near-duplicate screening:
 * lowercase, split on non-alphanumerics, drop tokens shorter than 2 chars.
 */
export function tokenizeForJaccard(input: string | undefined | null): Set<string> {
  const raw = (input ?? '').toLowerCase();
  const tokens = raw.split(/[^\p{L}\p{N}]+/u).filter((tok) => tok.length >= 2);
  return new Set(tokens);
}

export function computeTextJaccard(a: string | undefined | null, b: string | undefined | null): number {
  const setA = tokenizeForJaccard(a);
  const setB = tokenizeForJaccard(b);
  if (setA.size === 0 || setB.size === 0) return 0;

  let intersection = 0;
  for (const tok of setA) {
    if (setB.has(tok)) intersection++;
  }
  const union = setA.size + setB.size - intersection;
  return union === 0 ? 0 : intersection / union;
}
