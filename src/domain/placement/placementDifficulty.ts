import type { DifficultyLevel } from '@/core/types/common';

const CANONICAL: readonly DifficultyLevel[] = ['easy', 'medium', 'hard'];

export function parsePlacementDifficulty(value: unknown): DifficultyLevel | null {
  if (typeof value !== 'string') return null;
  const normalized = value.trim().toLowerCase();
  return (CANONICAL as readonly string[]).includes(normalized)
    ? normalized as DifficultyLevel
    : null;
}

export function resolvePlacementDifficulty(
  serverValue: unknown,
  localDifficulty: unknown,
): DifficultyLevel | null {
  return parsePlacementDifficulty(serverValue) ?? parsePlacementDifficulty(localDifficulty);
}
