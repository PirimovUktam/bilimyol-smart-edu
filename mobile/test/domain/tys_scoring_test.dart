import 'package:flutter_test/flutter_test.dart';

import 'package:bilimyol_mobile/domain/assessment/tys_scoring.dart';

// Shared parity case table mirrored literally from src/__tests__/TysScoring.test.ts
const _boundaryCases = <({
  String name,
  double reading,
  double listening,
  double writing,
  double speaking,
  TysBand expectedBand,
  List<TysSectionKey> expectedFailed,
})>[
  (name: 'reading 7.99 fails minimum', reading: 7.99, listening: 20, writing: 20, speaking: 20, expectedBand: TysBand.belowMinimum, expectedFailed: [TysSectionKey.reading]),
  (name: 'reading 8.0 passes minimum (B2)', reading: 8.0, listening: 20, writing: 20, speaking: 20, expectedBand: TysBand.b2, expectedFailed: []),
  (name: 'listening 5.99 fails minimum', reading: 20, listening: 5.99, writing: 20, speaking: 20, expectedBand: TysBand.belowMinimum, expectedFailed: [TysSectionKey.listening]),
  (name: 'listening 6.0 passes minimum (B2)', reading: 20, listening: 6.0, writing: 20, speaking: 20, expectedBand: TysBand.b2, expectedFailed: []),
  (name: 'writing 15.99 fails minimum', reading: 20, listening: 20, writing: 15.99, speaking: 20, expectedBand: TysBand.belowMinimum, expectedFailed: [TysSectionKey.writing]),
  (name: 'writing 16.0 passes minimum (C1)', reading: 20, listening: 20, writing: 16.0, speaking: 20, expectedBand: TysBand.c1, expectedFailed: []),
  (name: 'speaking 15.99 fails minimum', reading: 20, listening: 20, writing: 20, speaking: 15.99, expectedBand: TysBand.belowMinimum, expectedFailed: [TysSectionKey.speaking]),
  (name: 'speaking 16.0 passes minimum (C1)', reading: 20, listening: 20, writing: 20, speaking: 16.0, expectedBand: TysBand.c1, expectedFailed: []),
  (name: 'exact sum of minimums 46.0 yields B2', reading: 8, listening: 6, writing: 16, speaking: 16, expectedBand: TysBand.b2, expectedFailed: []),
  (name: 'total 45.99 fails minimum (below 46)', reading: 7.99, listening: 6, writing: 16, speaking: 16, expectedBand: TysBand.belowMinimum, expectedFailed: [TysSectionKey.reading]),
  (name: 'total 69.99 yields B2', reading: 18, listening: 19.99, writing: 16, speaking: 16, expectedBand: TysBand.b2, expectedFailed: []),
  (name: 'total 70.0 yields C1', reading: 18, listening: 20, writing: 16, speaking: 16, expectedBand: TysBand.c1, expectedFailed: []),
  (name: 'total 100 yields C1', reading: 25, listening: 25, writing: 25, speaking: 25, expectedBand: TysBand.c1, expectedFailed: []),
  (name: 'high total (82) with reading 7 yields below_minimum', reading: 7, listening: 25, writing: 25, speaking: 25, expectedBand: TysBand.belowMinimum, expectedFailed: [TysSectionKey.reading]),
  (name: 'multiple failed minimums reported in order', reading: 5, listening: 4, writing: 10, speaking: 12, expectedBand: TysBand.belowMinimum, expectedFailed: [TysSectionKey.reading, TysSectionKey.listening, TysSectionKey.writing, TysSectionKey.speaking]),
  (name: 'zero scores fail all four minimums', reading: 0, listening: 0, writing: 0, speaking: 0, expectedBand: TysBand.belowMinimum, expectedFailed: [TysSectionKey.reading, TysSectionKey.listening, TysSectionKey.writing, TysSectionKey.speaking]),
];

void main() {
  test('encodes official YEE section structure, durations, and minimums', () {
    expect(TysOfficialRules.readingQuestions, 40);
    expect(TysOfficialRules.readingMinutes, 60);
    expect(TysOfficialRules.readingMinPoints, 8);
    expect(TysOfficialRules.listeningQuestions, 30);
    expect(TysOfficialRules.listeningMinutes, 45);
    expect(TysOfficialRules.listeningMinPoints, 6);
    expect(TysOfficialRules.writingTasks, 2);
    expect(TysOfficialRules.writingMinWords, [125, 200]);
    expect(TysOfficialRules.writingMinutes, 60);
    expect(TysOfficialRules.writingMinPoints, 16);
    expect(TysOfficialRules.speakingIndependent, 1);
    expect(TysOfficialRules.speakingInteractive, 7);
    expect(TysOfficialRules.speakingMinutes, 15);
    expect(TysOfficialRules.speakingMinPoints, 16);
    expect(TysOfficialRules.totalMinutes, 180);
    expect(
      TysInternalTaskPoints.writingTask1 + TysInternalTaskPoints.writingTask2,
      25,
    );
    expect(
      TysInternalTaskPoints.speakingIndependent +
          TysInternalTaskPoints.speakingInteractiveTotal,
      25,
    );
  });

  for (final tc in _boundaryCases) {
    test(tc.name, () {
      final res = computeTysResult(
        TysSectionScores(
          reading: tc.reading,
          listening: tc.listening,
          writing: tc.writing,
          speaking: tc.speaking,
        ),
      );
      expect(res.band, tc.expectedBand);
      expect(res.failedMinimums, tc.expectedFailed);
      expect(res.isEstimate, isTrue);
      expect(res.selfAssessedSections, [
        TysSectionKey.writing,
        TysSectionKey.speaking,
      ]);
    });
  }

  test('clamps out-of-range section scores cleanly', () {
    final res = computeTysResult(
      const TysSectionScores(
        reading: 7,
        listening: 30,
        writing: 30,
        speaking: 30,
      ),
    );
    expect(res.total, 82);
    expect(res.band, TysBand.belowMinimum);
    expect(res.failedMinimums, [TysSectionKey.reading]);
  });

  test('scales objective sections linearly and guards zero total', () {
    expect(scoreObjectiveSection(32, 40), closeTo(20.0, 1e-6));
    expect(scoreObjectiveSection(13, 40), closeTo(8.125, 1e-6));
    expect(scoreObjectiveSection(12, 40), closeTo(7.5, 1e-6));
    expect(scoreObjectiveSection(0, 0), 0);
    expect(scoreObjectiveSection(-3, 30), 0);
    expect(scoreObjectiveSection(50, 40), 25);
  });

  test('enforces Writing minimum word counts (125 and 200) and rubric ratios', () {
    expect(
      scoreSelfAssessedTask(
        words: 124,
        minWords: 125,
        checked: 4,
        totalCriteria: 4,
        points: 10,
      ),
      0,
    );
    expect(
      scoreSelfAssessedTask(
        words: 125,
        minWords: 125,
        checked: 4,
        totalCriteria: 4,
        points: 10,
      ),
      10,
    );
    expect(
      scoreSelfAssessedTask(
        words: 199,
        minWords: 200,
        checked: 4,
        totalCriteria: 4,
        points: 15,
      ),
      0,
    );
    expect(
      scoreSelfAssessedTask(
        words: 200,
        minWords: 200,
        checked: 3,
        totalCriteria: 4,
        points: 15,
      ),
      closeTo(11.25, 1e-6),
    );
    expect(
      scoreSelfAssessedTask(
        words: 40,
        checked: 0,
        totalCriteria: 0,
        points: 10,
      ),
      0,
    );
  });

  test('counts words accurately while ignoring punctuation-only tokens', () {
    expect(countWords(''), 0);
    expect(countWords('   --- ... !!! '), 0);
    expect(countWords("İstanbul'da Türkçe — çok güzel, 2026!"), 5);
  });
}
