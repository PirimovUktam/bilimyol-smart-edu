enum TysSectionKey {
  reading,
  listening,
  writing,
  speaking,
}

enum TysBand {
  c1,
  b2,
  belowB2,
  belowMinimum,
}

class TysOfficialRules {
  static const int readingQuestions = 40;
  static const int readingMinutes = 60;
  static const double readingMaxPoints = 25;
  static const double readingMinPoints = 8;

  static const int listeningQuestions = 30;
  static const int listeningMinutes = 45;
  static const double listeningMaxPoints = 25;
  static const double listeningMinPoints = 6;

  static const int writingTasks = 2;
  static const List<int> writingMinWords = [125, 200];
  static const int writingMinutes = 60;
  static const double writingMaxPoints = 25;
  static const double writingMinPoints = 16;

  static const int speakingIndependent = 1;
  static const int speakingInteractive = 7;
  static const int speakingMinutes = 15;
  static const double speakingMaxPoints = 25;
  static const double speakingMinPoints = 16;

  static const int totalMinutes = 180;
  static const double b2MinTotal = 46;
  static const double b2MaxTotal = 69;
  static const double c1MinTotal = 70;
  static const double c1MaxTotal = 100;

  static const String sourceNote = 'YEE TYS Uygulama Yönergesi (2026-11-23)';
}

/// Internal BilimYo‘l task point weights inside the 25-point Writing and
/// Speaking sections (educational assumption; official YEE uses Modern Test Theory).
class TysInternalTaskPoints {
  static const double writingTask1 = 10;
  static const double writingTask2 = 15;
  static const double speakingIndependent = 10;
  static const double speakingInteractiveTotal = 15;
  static const double speakingInteractiveEach = 15 / 7;
}

class TysSectionScores {
  final double reading;
  final double listening;
  final double writing;
  final double speaking;

  const TysSectionScores({
    required this.reading,
    required this.listening,
    required this.writing,
    required this.speaking,
  });
}

class TysResult {
  final TysSectionScores sectionScores;
  final double total;
  final List<TysSectionKey> failedMinimums;
  final TysBand band;
  final bool isEstimate;
  final List<TysSectionKey> selfAssessedSections;

  const TysResult({
    required this.sectionScores,
    required this.total,
    required this.failedMinimums,
    required this.band,
    this.isEstimate = true,
    this.selfAssessedSections = const [
      TysSectionKey.writing,
      TysSectionKey.speaking,
    ],
  });
}

final RegExp _wordContentRegex = RegExp(r'[\p{L}\p{N}]', unicode: true);

/// Counts whitespace-delimited words, ignoring punctuation-only tokens.
int countWords(String text) {
  final trimmed = text.trim();
  if (trimmed.isEmpty) return 0;
  return trimmed
      .split(RegExp(r'\s+'))
      .where((token) => token.isNotEmpty && _wordContentRegex.hasMatch(token))
      .length;
}

/// Linear approximate objective section score (not calibrated via MTT/Rasch).
/// No rounding is performed before threshold checks.
double scoreObjectiveSection(
  int correct,
  int total, {
  double maxPoints = 25,
}) {
  if (total <= 0 || maxPoints <= 0 || !maxPoints.isFinite) return 0;
  final safeCorrect = correct < 0 ? 0 : (correct > total ? total : correct);
  return (safeCorrect / total) * maxPoints;
}

/// Self-assessed Writing/Speaking task score.
/// If [minWords] is provided and [words] < [minWords], the task scores 0.
double scoreSelfAssessedTask({
  required int words,
  int? minWords,
  required int checked,
  required int totalCriteria,
  required double points,
}) {
  if (!points.isFinite || points <= 0) return 0;
  if (minWords != null && minWords > 0 && words < minWords) return 0;
  if (totalCriteria <= 0) return 0;
  final safeChecked = checked < 0
      ? 0
      : (checked > totalCriteria ? totalCriteria : checked);
  return points * (safeChecked / totalCriteria);
}

double _clampSection(double value, double maxPoints) {
  if (!value.isFinite) return 0;
  if (value < 0) return 0;
  if (value > maxPoints) return maxPoints;
  return value;
}

/// Computes approximate TYS B2/C1 readiness enforcing all 4 YEE section minimums
/// (Reading >= 8, Listening >= 6, Writing >= 16, Speaking >= 16) before banding.
TysResult computeTysResult(TysSectionScores scores) {
  final sectionScores = TysSectionScores(
    reading: _clampSection(scores.reading, TysOfficialRules.readingMaxPoints),
    listening: _clampSection(
      scores.listening,
      TysOfficialRules.listeningMaxPoints,
    ),
    writing: _clampSection(scores.writing, TysOfficialRules.writingMaxPoints),
    speaking: _clampSection(
      scores.speaking,
      TysOfficialRules.speakingMaxPoints,
    ),
  );

  final failedMinimums = <TysSectionKey>[];
  if (sectionScores.reading < TysOfficialRules.readingMinPoints) {
    failedMinimums.add(TysSectionKey.reading);
  }
  if (sectionScores.listening < TysOfficialRules.listeningMinPoints) {
    failedMinimums.add(TysSectionKey.listening);
  }
  if (sectionScores.writing < TysOfficialRules.writingMinPoints) {
    failedMinimums.add(TysSectionKey.writing);
  }
  if (sectionScores.speaking < TysOfficialRules.speakingMinPoints) {
    failedMinimums.add(TysSectionKey.speaking);
  }

  final total =
      sectionScores.reading +
      sectionScores.listening +
      sectionScores.writing +
      sectionScores.speaking;

  final TysBand band;
  if (failedMinimums.isNotEmpty) {
    band = TysBand.belowMinimum;
  } else if (total >= TysOfficialRules.c1MinTotal) {
    band = TysBand.c1;
  } else if (total >= TysOfficialRules.b2MinTotal) {
    band = TysBand.b2;
  } else {
    band = TysBand.belowB2;
  }

  return TysResult(
    sectionScores: sectionScores,
    total: total,
    failedMinimums: List.unmodifiable(failedMinimums),
    band: band,
  );
}

String formatTysScore(double value) {
  if (!value.isFinite) return '0.0';
  return ((value * 10).round() / 10).toStringAsFixed(1);
}
