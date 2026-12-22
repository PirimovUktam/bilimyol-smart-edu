export const PRNG_MODULUS = 2147483647; // 2^31 - 1
export const PRNG_STATE_MOD = 2147483646; // 2^31 - 2
export const PRNG_MULTIPLIER = 48271;

export interface ParkMillerPrng {
  next(): number;
  randInt(lo: number, hi: number): number;
  getState(): number;
}

/**
 * Park–Miller minimal standard PRNG.
 * Exact contract shared with Dart and PostgreSQL:
 *   state = ((seed mod 2147483646) + 2147483646) mod 2147483646 + 1
 *   next(): state = (state * 48271) mod 2147483647
 *   randInt(lo, hi) = lo + (next() mod (hi - lo + 1))
 */
export function createPrng(seed: number): ParkMillerPrng {
  const normalized = (((Math.trunc(seed) % PRNG_STATE_MOD) + PRNG_STATE_MOD) % PRNG_STATE_MOD) + 1;
  let state = normalized;

  const next = (): number => {
    state = (state * PRNG_MULTIPLIER) % PRNG_MODULUS;
    return state;
  };

  const randInt = (lo: number, hi: number): number => {
    const span = hi - lo + 1;
    return lo + (next() % span);
  };

  return {
    next,
    randInt,
    getState: () => state,
  };
}

/**
 * Deterministic 32-bit FNV-1a seed derivation for offline/demo mode.
 */
export function deriveDemoSeed(
  userId: string,
  baseQuestionId: string,
  attemptNo: number,
  tryNo: number,
): number {
  const input = `${userId}:${baseQuestionId}:${attemptNo}:${tryNo}`;
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash % PRNG_STATE_MOD;
}
