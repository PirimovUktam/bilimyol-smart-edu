import 'skill_score.dart';

enum OnboardingGoal { mastery, examPrep, skillsBoost }

enum InitialLevel { beginner, intermediate, advanced }

bool isValidProfileUsername(String value) =>
    RegExp(r'^[a-z0-9_]{3,24}$').hasMatch(value);

class CourseLearningPlan {
  final OnboardingGoal goal;
  final int dailyMinutes;
  final InitialLevel initialLevel;

  const CourseLearningPlan({
    required this.goal,
    required this.dailyMinutes,
    required this.initialLevel,
  });

  Map<String, dynamic> toJson() => {
    'goal': switch (goal) {
      OnboardingGoal.mastery => 'mastery',
      OnboardingGoal.examPrep => 'exam_prep',
      OnboardingGoal.skillsBoost => 'skills_boost',
    },
    'daily_minutes': dailyMinutes,
    'initial_level': initialLevel.name,
  };

  static CourseLearningPlan? tryFromJson(Object? raw) {
    if (raw is! Map) return null;
    final rawGoal = raw['goal']?.toString().trim();
    final goal = switch (rawGoal) {
      'exam_prep' || 'examPrep' => OnboardingGoal.examPrep,
      'skills_boost' || 'skillsBoost' => OnboardingGoal.skillsBoost,
      'mastery' => OnboardingGoal.mastery,
      _ => OnboardingGoal.mastery,
    };
    final rawMinutes = raw['daily_minutes'] ?? raw['dailyMinutes'];
    final dailyMinutes = rawMinutes is num && rawMinutes.isFinite
        ? rawMinutes.toInt().clamp(5, 240)
        : 15;
    final rawLevel = (raw['initial_level'] ?? raw['initialLevel'])
        ?.toString()
        .trim();
    final initialLevel = InitialLevel.values
        .where((lvl) => lvl.name == rawLevel)
        .firstOrNull;
    if (initialLevel == null) return null;
    return CourseLearningPlan(
      goal: goal,
      dailyMinutes: dailyMinutes,
      initialLevel: initialLevel,
    );
  }
}

class FlashcardSrsRecord {
  final String cardId;
  final String status; // 'new' | 'need_practice' | 'remembered'
  final String bucket; // 'need_practice' | 'learning' | 'review' | 'mastered'
  final int reviewCount;
  final int intervalDays; // 0, 1, 3, 7, 14
  final int intervalBucket; // 0, 1, 2, 3, 4
  final String lastReviewedAt;
  final String
  nextReviewBucket; // 'now' | 'session_next' | 'daily' | '3_days' | 'mastered'
  final String nextReviewAt;

  const FlashcardSrsRecord({
    this.cardId = '',
    this.status = 'new',
    this.bucket = '',
    this.reviewCount = 0,
    this.intervalDays = -1,
    this.intervalBucket = 0,
    this.lastReviewedAt = '',
    this.nextReviewBucket = 'now',
    this.nextReviewAt = '',
  });

  static int daysForLegacyBucket(int bucket) {
    if (bucket <= 0) return 0;
    if (bucket == 1) return 1;
    if (bucket == 2) return 3;
    if (bucket == 3) return 7;
    return 14;
  }

  static int bucketForIntervalDays(int days) {
    if (days <= 0) return 0;
    if (days == 1) return 1;
    if (days <= 3) return 2;
    if (days <= 7) return 3;
    return 4;
  }

  int get effectiveIntervalDays {
    if (intervalDays >= 0) return intervalDays;
    if (status == 'need_practice' || status == 'new') return 0;
    return daysForLegacyBucket(intervalBucket);
  }

  int get effectiveIntervalBucket {
    if (intervalDays >= 0) return bucketForIntervalDays(intervalDays);
    return intervalBucket;
  }

  String get effectiveBucket {
    if (bucket.isNotEmpty) return bucket;
    final days = effectiveIntervalDays;
    if (status != 'remembered' || days <= 0) return 'need_practice';
    if (days >= 7) return 'mastered';
    if (days >= 3) return 'review';
    return 'learning';
  }

  FlashcardSrsRecord copyWith({
    String? cardId,
    String? status,
    String? bucket,
    int? reviewCount,
    int? intervalDays,
    int? intervalBucket,
    String? lastReviewedAt,
    String? nextReviewBucket,
    String? nextReviewAt,
  }) {
    return FlashcardSrsRecord(
      cardId: cardId ?? this.cardId,
      status: status ?? this.status,
      bucket: bucket ?? this.bucket,
      reviewCount: reviewCount ?? this.reviewCount,
      intervalDays: intervalDays ?? this.intervalDays,
      intervalBucket: intervalBucket ?? this.intervalBucket,
      lastReviewedAt: lastReviewedAt ?? this.lastReviewedAt,
      nextReviewBucket: nextReviewBucket ?? this.nextReviewBucket,
      nextReviewAt: nextReviewAt ?? this.nextReviewAt,
    );
  }

  Map<String, dynamic> toJson() {
    final resolvedDays = effectiveIntervalDays;
    final resolvedBucket = effectiveBucket;
    final resolvedIntervalBucket = effectiveIntervalBucket;
    return {
      if (cardId.isNotEmpty) 'cardId': cardId,
      'status': status,
      'bucket': resolvedBucket,
      'reviewCount': reviewCount,
      'intervalDays': resolvedDays,
      'intervalBucket': resolvedIntervalBucket,
      'lastReviewedAt': lastReviewedAt,
      'nextReviewBucket': nextReviewBucket,
      'nextReviewAt': nextReviewAt,
    };
  }

  factory FlashcardSrsRecord.fromJson(
    Map<String, dynamic> json, {
    String fallbackCardId = '',
  }) {
    final rawStatus = (json['status'] as String?)?.trim();
    final status =
        rawStatus == 'remembered' ||
            rawStatus == 'need_practice' ||
            rawStatus == 'new'
        ? rawStatus!
        : 'new';
    final rawDays = (json['intervalDays'] as num?)?.toInt();
    final rawLegacyBucket = (json['intervalBucket'] as num?)?.toInt();
    final resolvedDays = rawDays ??
        (rawLegacyBucket != null
            ? daysForLegacyBucket(rawLegacyBucket)
            : (status == 'remembered' ? 1 : 0));
    final resolvedIntervalBucket =
        rawLegacyBucket ?? bucketForIntervalDays(resolvedDays);

    final rawBucket = (json['bucket'] as String?)?.trim();
    final resolvedBucket =
        (rawBucket == 'need_practice' ||
                rawBucket == 'learning' ||
                rawBucket == 'review' ||
                rawBucket == 'mastered')
            ? rawBucket!
            : (status != 'remembered' || resolvedDays <= 0
                  ? 'need_practice'
                  : resolvedDays >= 7
                  ? 'mastered'
                  : resolvedDays >= 3
                  ? 'review'
                  : 'learning');

    final rawNextBucket = (json['nextReviewBucket'] as String?)?.trim();
    final resolvedNextBucket =
        (rawNextBucket != null && rawNextBucket.isNotEmpty)
        ? rawNextBucket
        : (status == 'new'
              ? 'now'
              : (status == 'need_practice' || resolvedDays <= 0)
              ? 'session_next'
              : resolvedDays == 1
              ? 'daily'
              : resolvedDays <= 3
              ? '3_days'
              : 'mastered');

    final rawCardId = (json['cardId'] as String?)?.trim();
    return FlashcardSrsRecord(
      cardId: (rawCardId != null && rawCardId.isNotEmpty)
          ? rawCardId
          : fallbackCardId,
      status: status,
      bucket: resolvedBucket,
      reviewCount: (json['reviewCount'] as num?)?.toInt() ?? 0,
      intervalDays: resolvedDays,
      intervalBucket: resolvedIntervalBucket,
      lastReviewedAt: (json['lastReviewedAt'] as String?) ?? '',
      nextReviewBucket: resolvedNextBucket,
      nextReviewAt: (json['nextReviewAt'] as String?) ?? '',
    );
  }
}

class LearnerProfile {
  final String id;
  final String name;
  final String firstName;
  final String lastName;
  final String? username;
  final String? avatarUrl;
  final String role; // 'student' | 'admin'
  final String selectedCourseId;
  final OnboardingGoal goal;
  final int dailyMinutes;
  final InitialLevel initialLevel;
  final Map<String, InitialLevel> courseLevels;
  final Map<String, CourseLearningPlan> courseLearningPlans;
  final int xp;
  final int streakDays;
  final String lastActiveDate;
  final Map<String, Map<String, SkillScore>>
  scoresByCourse; // courseId -> skillId -> SkillScore
  final Map<String, int> placementScoreByCourse;
  final Map<String, String> placementCefrByCourse;
  final Map<String, Map<String, SkillScore>> placementSkillScoresByCourse;
  final Map<String, Map<String, FlashcardSrsRecord>>
  flashcardSrsByCourse; // courseId -> cardId -> FlashcardSrsRecord
  final List<String> completedLessonIds;
  final List<String> completedNodeIds;
  final List<String> completedReinforcementIds;
  final int createdAt;

  bool get isAdmin => role.trim().toLowerCase() == 'admin';

  const LearnerProfile({
    required this.id,
    required this.name,
    this.firstName = '',
    this.lastName = '',
    this.username,
    this.avatarUrl,
    this.role = 'student',
    required this.selectedCourseId,
    required this.goal,
    required this.dailyMinutes,
    required this.initialLevel,
    this.courseLevels = const {},
    this.courseLearningPlans = const {},
    required this.xp,
    required this.streakDays,
    required this.lastActiveDate,
    required this.scoresByCourse,
    this.placementScoreByCourse = const {},
    this.placementCefrByCourse = const {},
    this.placementSkillScoresByCourse = const {},
    this.flashcardSrsByCourse = const {},
    required this.completedLessonIds,
    required this.completedNodeIds,
    required this.completedReinforcementIds,
    required this.createdAt,
  });

  String get fullName {
    final trimmedName = name.trim();
    final trimmedLast = lastName.trim();
    if (trimmedLast.isEmpty) return trimmedName;
    if (trimmedName.isEmpty) return trimmedLast;
    if (trimmedName.endsWith(' $trimmedLast')) return trimmedName;
    return '$trimmedName $trimmedLast';
  }

  LearnerProfile copyWith({
    String? id,
    String? name,
    String? firstName,
    String? lastName,
    String? username,
    bool clearUsername = false,
    String? avatarUrl,
    String? role,
    String? selectedCourseId,
    OnboardingGoal? goal,
    int? dailyMinutes,
    InitialLevel? initialLevel,
    Map<String, InitialLevel>? courseLevels,
    Map<String, CourseLearningPlan>? courseLearningPlans,
    int? xp,
    int? streakDays,
    String? lastActiveDate,
    Map<String, Map<String, SkillScore>>? scoresByCourse,
    Map<String, int>? placementScoreByCourse,
    Map<String, String>? placementCefrByCourse,
    Map<String, Map<String, SkillScore>>? placementSkillScoresByCourse,
    Map<String, Map<String, FlashcardSrsRecord>>? flashcardSrsByCourse,
    List<String>? completedLessonIds,
    List<String>? completedNodeIds,
    List<String>? completedReinforcementIds,
    int? createdAt,
  }) {
    return LearnerProfile(
      id: id ?? this.id,
      name: name ?? this.name,
      firstName: firstName ?? this.firstName,
      lastName: lastName ?? this.lastName,
      username: clearUsername ? null : username ?? this.username,
      avatarUrl: avatarUrl ?? this.avatarUrl,
      role: role ?? this.role,
      selectedCourseId: selectedCourseId ?? this.selectedCourseId,
      goal: goal ?? this.goal,
      dailyMinutes: dailyMinutes ?? this.dailyMinutes,
      initialLevel: initialLevel ?? this.initialLevel,
      courseLevels: courseLevels ?? this.courseLevels,
      courseLearningPlans: courseLearningPlans ?? this.courseLearningPlans,
      xp: xp ?? this.xp,
      streakDays: streakDays ?? this.streakDays,
      lastActiveDate: lastActiveDate ?? this.lastActiveDate,
      scoresByCourse: scoresByCourse ?? this.scoresByCourse,
      placementScoreByCourse:
          placementScoreByCourse ?? this.placementScoreByCourse,
      placementCefrByCourse:
          placementCefrByCourse ?? this.placementCefrByCourse,
      placementSkillScoresByCourse:
          placementSkillScoresByCourse ?? this.placementSkillScoresByCourse,
      flashcardSrsByCourse: flashcardSrsByCourse ?? this.flashcardSrsByCourse,
      completedLessonIds: completedLessonIds ?? this.completedLessonIds,
      completedNodeIds: completedNodeIds ?? this.completedNodeIds,
      completedReinforcementIds:
          completedReinforcementIds ?? this.completedReinforcementIds,
      createdAt: createdAt ?? this.createdAt,
    );
  }
}
