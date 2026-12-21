/**
 * Local progress for Tafakkur Tarmog'i.
 * Mirrors the storage pattern of the existing game: versioned JSON in
 * localStorage, defensive parsing, contained write failures. A later backend
 * adapter can implement the same read/save shape without touching the UI.
 */

export type LevelResult = {
  stars: 0 | 1 | 2 | 3;
  bestModules: number | null;
  attempts: number;
};

export type TafakkurRecord = {
  version: 1;
  results: Record<string, LevelResult>;
};

type StorageLike = Pick<Storage, "getItem" | "setItem">;

const STORAGE_KEY = "bilimyol.tafakkur-tarmogi.v1";
const MAX_ATTEMPTS = 1_000_000;

export const emptyRecord = (): TafakkurRecord => ({ version: 1, results: {} });

const isCount = (value: unknown): value is number =>
  Number.isSafeInteger(value) && Number(value) >= 0 && Number(value) <= MAX_ATTEMPTS;

export function readTafakkurRecord(storage?: StorageLike): TafakkurRecord {
  try {
    const store = storage ?? (typeof window === "undefined" ? undefined : window.localStorage);
    const raw = store?.getItem(STORAGE_KEY);
    if (!raw) return emptyRecord();
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return emptyRecord();
    const value = parsed as { version?: unknown; results?: unknown };
    if (value.version !== 1 || !value.results || typeof value.results !== "object") return emptyRecord();
    const results: Record<string, LevelResult> = {};
    for (const [id, entry] of Object.entries(value.results as Record<string, unknown>)) {
      if (!entry || typeof entry !== "object") continue;
      const result = entry as { stars?: unknown; bestModules?: unknown; attempts?: unknown };
      if (!isCount(result.attempts) || (result.stars !== 0 && result.stars !== 1 && result.stars !== 2 && result.stars !== 3)) continue;
      if (result.bestModules !== null && !isCount(result.bestModules)) continue;
      results[id] = { stars: result.stars, bestModules: result.bestModules ?? null, attempts: result.attempts };
    }
    return { version: 1, results };
  } catch {
    return emptyRecord();
  }
}

/** Merge one finished attempt into the record, keeping the best stars and fewest modules. */
export function mergeLevelResult(record: TafakkurRecord, levelId: string, stars: 0 | 1 | 2 | 3, modules: number): TafakkurRecord {
  const previous = record.results[levelId];
  const bestModules = previous?.bestModules === null || previous?.bestModules === undefined
    ? (stars > 0 ? modules : null)
    : stars > 0 ? Math.min(previous.bestModules, modules) : previous.bestModules;
  return {
    version: 1,
    results: {
      ...record.results,
      [levelId]: {
        stars: Math.max(previous?.stars ?? 0, stars) as 0 | 1 | 2 | 3,
        bestModules,
        attempts: Math.min(MAX_ATTEMPTS, (previous?.attempts ?? 0) + 1),
      },
    },
  };
}

export function saveTafakkurRecord(record: TafakkurRecord, storage?: StorageLike): boolean {
  try {
    const store = storage ?? (typeof window === "undefined" ? undefined : window.localStorage);
    if (!store) return false;
    store.setItem(STORAGE_KEY, JSON.stringify(record));
    return true;
  } catch {
    return false;
  }
}

/** Stars for a solved level: 3 with par modules or fewer, 2 one over, else 1. */
export function starsFor(par: number, modules: number): 1 | 2 | 3 {
  if (modules <= par) return 3;
  if (modules <= par + 1) return 2;
  return 1;
}

export function totalStars(record: TafakkurRecord): number {
  return Object.values(record.results).reduce((sum, result) => sum + result.stars, 0);
}

export const TAFAKKUR_STORAGE_KEY = STORAGE_KEY;
