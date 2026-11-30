import '../entities/learner_profile.dart';

/// Pure domain flashcard spaced-repetition engine matching Web `FlashcardSrsEngine.ts`.
class FlashcardSrsEngine {
  static const List<int> srsIntervalsDays = <int>[0, 1, 3, 7, 14];

  static FlashcardSrsRecord computeNext(
    FlashcardSrsRecord? existing, {
    required String cardId,
    required bool remembered,
    DateTime? now,
  }) {
    final nowUtc = (now ?? DateTime.now()).toUtc();
    final nowIso = nowUtc.toIso8601String();
    final reviewCount = (existing?.reviewCount ?? 0) + 1;

    if (!remembered) {
      return FlashcardSrsRecord(
        cardId: cardId,
        status: 'need_practice',
        bucket: 'need_practice',
        reviewCount: reviewCount,
        intervalDays: 0,
        intervalBucket: 0,
        lastReviewedAt: nowIso,
        nextReviewBucket: 'session_next',
        nextReviewAt: nowIso,
      );
    }

    final existingDays = existing?.effectiveIntervalDays ?? 0;
    final int nextIdx;
    if (existing == null || existing.status != 'remembered' || existingDays < 1) {
      nextIdx = 1;
    } else {
      final matchedIdx = srsIntervalsDays.indexWhere((d) => d >= existingDays);
      final currentIdx = matchedIdx < 0 ? srsIntervalsDays.length - 1 : matchedIdx;
      nextIdx = (currentIdx < 1 ? 1 : currentIdx) + 1;
    }
    final clampedIdx = nextIdx.clamp(1, srsIntervalsDays.length - 1);
    final intervalDays = srsIntervalsDays[clampedIdx];
    final bucket = intervalDays >= 7
        ? 'mastered'
        : intervalDays >= 3
        ? 'review'
        : 'learning';
    final nextReviewBucket = switch (clampedIdx) {
      1 => 'daily',
      2 => '3_days',
      _ => 'mastered',
    };
    final nextReviewAt = nowUtc
        .add(Duration(days: intervalDays))
        .toIso8601String();

    return FlashcardSrsRecord(
      cardId: cardId,
      status: 'remembered',
      bucket: bucket,
      reviewCount: reviewCount,
      intervalDays: intervalDays,
      intervalBucket: clampedIdx,
      lastReviewedAt: nowIso,
      nextReviewBucket: nextReviewBucket,
      nextReviewAt: nextReviewAt,
    );
  }

  static bool isDue(FlashcardSrsRecord? record, {DateTime? now}) {
    if (record == null ||
        record.status == 'new' ||
        record.status == 'need_practice' ||
        record.effectiveIntervalDays <= 0 ||
        record.nextReviewBucket == 'now' ||
        record.nextReviewBucket == 'session_next') {
      return true;
    }
    final current = (now ?? DateTime.now()).toUtc();
    if (record.nextReviewAt.trim().isNotEmpty) {
      final dueAt = DateTime.tryParse(record.nextReviewAt);
      if (dueAt != null) {
        return !dueAt.toUtc().isAfter(current);
      }
    }
    if (record.lastReviewedAt.trim().isEmpty) {
      return false;
    }
    final lastAt = DateTime.tryParse(record.lastReviewedAt);
    if (lastAt == null) {
      return false;
    }
    final computedDue = lastAt.toUtc().add(
      Duration(days: record.effectiveIntervalDays),
    );
    return !computedDue.isAfter(current);
  }

  /// Merges two `flashcardSrsByCourse` maps per `(courseId, cardId)` choosing
  /// the entry with the newest `lastReviewedAt` timestamp (breaking ties by
  /// higher `reviewCount`, then preferring [primary]).
  static Map<String, Map<String, FlashcardSrsRecord>> mergeByCourse(
    Map<String, Map<String, FlashcardSrsRecord>> primary,
    Map<String, Map<String, FlashcardSrsRecord>> secondary,
  ) {
    final merged = <String, Map<String, FlashcardSrsRecord>>{};
    final allCourseIds = <String>{...primary.keys, ...secondary.keys};
    for (final courseId in allCourseIds) {
      final left = primary[courseId] ?? const <String, FlashcardSrsRecord>{};
      final right = secondary[courseId] ?? const <String, FlashcardSrsRecord>{};
      final courseMerged = <String, FlashcardSrsRecord>{};
      final allCardIds = <String>{...left.keys, ...right.keys};
      for (final cardId in allCardIds) {
        final a = left[cardId];
        final b = right[cardId];
        if (a == null) {
          if (b != null) courseMerged[cardId] = b;
        } else if (b == null) {
          courseMerged[cardId] = a;
        } else {
          courseMerged[cardId] = _pickNewer(a, b);
        }
      }
      if (courseMerged.isNotEmpty) {
        merged[courseId] = courseMerged;
      }
    }
    return merged;
  }

  static FlashcardSrsRecord _pickNewer(
    FlashcardSrsRecord a,
    FlashcardSrsRecord b,
  ) {
    final aTime = DateTime.tryParse(a.lastReviewedAt)?.toUtc();
    final bTime = DateTime.tryParse(b.lastReviewedAt)?.toUtc();
    if (aTime != null && bTime != null) {
      final cmp = aTime.compareTo(bTime);
      if (cmp != 0) return cmp > 0 ? a : b;
    } else if (aTime != null) {
      return a;
    } else if (bTime != null) {
      return b;
    }
    if (a.reviewCount != b.reviewCount) {
      return a.reviewCount > b.reviewCount ? a : b;
    }
    return a;
  }
}
