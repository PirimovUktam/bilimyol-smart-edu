import { describe, expect, it } from 'vitest';
import {
  TYS_INTERNAL_TASK_POINTS,
  TYS_OFFICIAL_RULES,
  computeTysResult,
  countWords,
  scoreObjectiveSection,
  scoreSelfAssessedTask,
  type TysBand,
  type TysSectionKey,
} from '@/domain/assessment/tysScoring';

// Shared parity case table mirrored literally in mobile/test/domain/tys_scoring_test.dart
const TYS_BOUNDARY_CASES: ReadonlyArray<{
  name: string;
  reading: number;
  listening: number;
  writing: number;
  speaking: number;
  expectedBand: TysBand;
  expectedFailed: TysSectionKey[];
}> = [
  { name: 'reading 7.99 fails minimum', reading: 7.99, listening: 20, writing: 20, speaking: 20, expectedBand: 'below_minimum', expectedFailed: ['reading'] },
  { name: 'reading 8.0 passes minimum (B2)', reading: 8.0, listening: 20, writing: 20, speaking: 20, expectedBand: 'B2', expectedFailed: [] },
  { name: 'listening 5.99 fails minimum', reading: 20, listening: 5.99, writing: 20, speaking: 20, expectedBand: 'below_minimum', expectedFailed: ['listening'] },
  { name: 'listening 6.0 passes minimum (B2)', reading: 20, listening: 6.0, writing: 20, speaking: 20, expectedBand: 'B2', expectedFailed: [] },
  { name: 'writing 15.99 fails minimum', reading: 20, listening: 20, writing: 15.99, speaking: 20, expectedBand: 'below_minimum', expectedFailed: ['writing'] },
  { name: 'writing 16.0 passes minimum (C1)', reading: 20, listening: 20, writing: 16.0, speaking: 20, expectedBand: 'C1', expectedFailed: [] },
  { name: 'speaking 15.99 fails minimum', reading: 20, listening: 20, writing: 20, speaking: 15.99, expectedBand: 'below_minimum', expectedFailed: ['speaking'] },
  { name: 'speaking 16.0 passes minimum (C1)', reading: 20, listening: 20, writing: 20, speaking: 16.0, expectedBand: 'C1', expectedFailed: [] },
  { name: 'exact sum of minimums 46.0 yields B2', reading: 8, listening: 6, writing: 16, speaking: 16, expectedBand: 'B2', expectedFailed: [] },
  { name: 'total 45.99 fails minimum (below 46)', reading: 7.99, listening: 6, writing: 16, speaking: 16, expectedBand: 'below_minimum', expectedFailed: ['reading'] },
  { name: 'total 69.99 yields B2', reading: 18, listening: 19.99, writing: 16, speaking: 16, expectedBand: 'B2', expectedFailed: [] },
  { name: 'total 70.0 yields C1', reading: 18, listening: 20, writing: 16, speaking: 16, expectedBand: 'C1', expectedFailed: [] },
  { name: 'total 100 yields C1', reading: 25, listening: 25, writing: 25, speaking: 25, expectedBand: 'C1', expectedFailed: [] },
  { name: 'high total (82) with reading 7 yields below_minimum', reading: 7, listening: 25, writing: 25, speaking: 25, expectedBand: 'below_minimum', expectedFailed: ['reading'] },
  { name: 'multiple failed minimums reported in order', reading: 5, listening: 4, writing: 10, speaking: 12, expectedBand: 'below_minimum', expectedFailed: ['reading', 'listening', 'writing', 'speaking'] },
  { name: 'zero scores fail all four minimums', reading: 0, listening: 0, writing: 0, speaking: 0, expectedBand: 'below_minimum', expectedFailed: ['reading', 'listening', 'writing', 'speaking'] },
];

describe('TYS Scoring Engine (2026-11-23 YEE Rules)', () => {
  it('encodes official YEE section structure, durations, and minimums', () => {
    expect(TYS_OFFICIAL_RULES.sections.reading).toEqual({ questions: 40, minutes: 60, maxPoints: 25, minPoints: 8 });
    expect(TYS_OFFICIAL_RULES.sections.listening).toEqual({ questions: 30, minutes: 45, maxPoints: 25, minPoints: 6 });
    expect(TYS_OFFICIAL_RULES.sections.writing).toEqual({ tasks: 2, minWords: [125, 200], minutes: 60, maxPoints: 25, minPoints: 16 });
    expect(TYS_OFFICIAL_RULES.sections.speaking).toEqual({ independent: 1, interactive: 7, minutes: 15, maxPoints: 25, minPoints: 16 });
    expect(TYS_OFFICIAL_RULES.totalMinutes).toBe(180);
    expect(TYS_INTERNAL_TASK_POINTS.writingTask1 + TYS_INTERNAL_TASK_POINTS.writingTask2).toBe(25);
    expect(TYS_INTERNAL_TASK_POINTS.speakingIndependent + TYS_INTERNAL_TASK_POINTS.speakingInteractiveTotal).toBe(25);
  });

  for (const tc of TYS_BOUNDARY_CASES) {
    it(tc.name, () => {
      const res = computeTysResult({
        reading: tc.reading,
        listening: tc.listening,
        writing: tc.writing,
        speaking: tc.speaking,
      });
      expect(res.band).toBe(tc.expectedBand);
      expect(res.failedMinimums).toEqual(tc.expectedFailed);
      expect(res.isEstimate).toBe(true);
      expect(res.selfAssessedSections).toEqual(['writing', 'speaking']);
    });
  }

  it('clamps out-of-range section inputs cleanly (e.g. >25 never hides a failed reading minimum)', () => {
    const res = computeTysResult({ reading: 7, listening: 30, writing: 30, speaking: 30 });
    expect(res.sectionScores).toEqual({ reading: 7, listening: 25, writing: 25, speaking: 25 });
    expect(res.total).toBe(82);
    expect(res.band).toBe('below_minimum');
    expect(res.failedMinimums).toEqual(['reading']);
  });

  it('scales objective sections linearly without premature rounding and guards zero total', () => {
    expect(scoreObjectiveSection(32, 40)).toBeCloseTo(20.0, 6);
    expect(scoreObjectiveSection(13, 40)).toBeCloseTo(8.125, 6);
    expect(scoreObjectiveSection(12, 40)).toBeCloseTo(7.5, 6);
    expect(scoreObjectiveSection(0, 0)).toBe(0);
    expect(scoreObjectiveSection(-3, 30)).toBe(0);
    expect(scoreObjectiveSection(50, 40)).toBe(25);
  });

  it('enforces Writing minimum word counts (125 and 200 words) and rubric ratios', () => {
    expect(scoreSelfAssessedTask({ words: 124, minWords: 125, checked: 4, totalCriteria: 4, points: 10 })).toBe(0);
    expect(scoreSelfAssessedTask({ words: 125, minWords: 125, checked: 4, totalCriteria: 4, points: 10 })).toBe(10);
    expect(scoreSelfAssessedTask({ words: 199, minWords: 200, checked: 4, totalCriteria: 4, points: 15 })).toBe(0);
    expect(scoreSelfAssessedTask({ words: 200, minWords: 200, checked: 3, totalCriteria: 4, points: 15 })).toBeCloseTo(11.25, 6);
    expect(scoreSelfAssessedTask({ words: 40, checked: 0, totalCriteria: 0, points: 10 })).toBe(0);
  });

  it('counts words accurately while ignoring punctuation-only tokens', () => {
    expect(countWords('')).toBe(0);
    expect(countWords('   --- ... !!! ')).toBe(0);
    expect(countWords("İstanbul'da Türkçe — çok güzel, 2026!")).toBe(5);
  });
});
