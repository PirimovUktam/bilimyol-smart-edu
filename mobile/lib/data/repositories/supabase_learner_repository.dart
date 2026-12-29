import 'dart:convert';
import 'dart:math';

import 'package:supabase_flutter/supabase_flutter.dart';
import '../../core/auth/auth_error_message.dart';
import '../../domain/repositories/i_learner_repository.dart';
import '../../domain/entities/learner_profile.dart';
import '../../core/l10n/uzbek_alphabet.dart';
import '../../domain/entities/placement_session.dart';
import '../../domain/entities/question.dart';
import '../../domain/entities/skill_score.dart';
import '../../core/config/supabase_config.dart';
import '../../core/storage/local_storage_service.dart';
import '../../domain/personalization/learning_start.dart';
import '../../domain/placement/placement_rpc_mapping.dart';
import 'in_memory_learner_repository.dart';

abstract class FlashcardSrsRemoteStore {
  Future<Map<String, Map<String, FlashcardSrsRecord>>> fetchAll(String userId);
  Future<void> upsert({
    required String userId,
    required String courseId,
    required String cardId,
    required FlashcardSrsRecord record,
  });
}

class _SupabaseFlashcardSrsRemoteStore implements FlashcardSrsRemoteStore {
  const _SupabaseFlashcardSrsRemoteStore();

  @override
  Future<Map<String, Map<String, FlashcardSrsRecord>>> fetchAll(
    String userId,
  ) async {
    final rows = await Supabase.instance.client
        .from('learner_flashcard_srs')
        .select('course_id, card_id, state')
        .eq('user_id', userId);
    final result = <String, Map<String, FlashcardSrsRecord>>{};
    for (final rawRow in rows as List) {
      if (rawRow is! Map) continue;
      final courseId = rawRow['course_id'];
      final cardId = rawRow['card_id'];
      final state = rawRow['state'];
      if (courseId is! String || cardId is! String || state is! Map) continue;
      result.putIfAbsent(courseId, () => <String, FlashcardSrsRecord>{});
      result[courseId]![cardId] = FlashcardSrsRecord.fromJson(
        Map<String, dynamic>.from(state),
      );
    }
    return result;
  }

  @override
  Future<void> upsert({
    required String userId,
    required String courseId,
    required String cardId,
    required FlashcardSrsRecord record,
  }) async {
    final updatedAt = record.lastReviewedAt.isNotEmpty
        ? record.lastReviewedAt
        : DateTime.now().toUtc().toIso8601String();
    await Supabase.instance.client.from('learner_flashcard_srs').upsert({
      'user_id': userId,
      'course_id': courseId,
      'card_id': cardId,
      'state': record.toJson(),
      'updated_at': updatedAt,
    }, onConflict: 'user_id,course_id,card_id');
  }
}

class SupabaseLearnerRepository extends ILearnerRepository {
  static const _profileColumns =
      'id, first_name, last_name, display_name, email, avatar_url, username, role, account_status, status_reason';
  final LocalStorageService _storage;
  InMemoryLearnerRepository? _fallbackRepoInstance;
  final FlashcardSrsRemoteStore _srsRemoteStore;
  final bool? _remoteConfiguredOverride;
  final Future<LearnerProfile> Function()? _profileLoaderOverride;
  LearnerProfile? _cachedProfile;
  Future<void> _srsWriteChain = Future<void>.value();
  ({String scope, String key})? _pendingMasteryAnswer;

  InMemoryLearnerRepository get _fallbackRepo {
    if (!SupabaseConfig.kIncludeInMemoryBanks) {
      throw StateError('Supabase işga tuşmadi. Qayta urinib köring.');
    }
    return _fallbackRepoInstance ??= InMemoryLearnerRepository(
      storage: _storage,
    );
  }

  void clearCachedProfile([String? userId]) {
    if (userId == null || _cachedProfile?.id == userId) {
      _cachedProfile = null;
    }
  }

  SupabaseLearnerRepository({
    LocalStorageService? storage,
    FlashcardSrsRemoteStore? srsRemoteStore,
    this._remoteConfiguredOverride,
    this._profileLoaderOverride,
  }) : _storage = storage ?? LocalStorageService(),
       _srsRemoteStore =
           srsRemoteStore ?? const _SupabaseFlashcardSrsRemoteStore();

  bool get _hasRemoteConfiguration =>
      _remoteConfiguredOverride ?? SupabaseConfig.hasRemoteConfiguration;

  Future<Map<String, Map<String, FlashcardSrsRecord>>> _readCachedSrs(
    String userId,
  ) async {
    try {
      final raw = await _storage.getFlashcardSrsCache(userId);
      if (raw == null || raw.isEmpty) return const {};
      final decoded = jsonDecode(raw);
      if (decoded is! Map) return const {};
      final result = <String, Map<String, FlashcardSrsRecord>>{};
      for (final courseEntry in decoded.entries) {
        final courseId = courseEntry.key.toString();
        final rawCards = courseEntry.value;
        if (rawCards is! Map) continue;
        final cards = <String, FlashcardSrsRecord>{};
        for (final cardEntry in rawCards.entries) {
          final rawRecord = cardEntry.value;
          if (rawRecord is! Map) continue;
          cards[cardEntry.key.toString()] = FlashcardSrsRecord.fromJson(
            Map<String, dynamic>.from(rawRecord),
          );
        }
        if (cards.isNotEmpty) result[courseId] = cards;
      }
      return result;
    } catch (_) {
      return const {};
    }
  }

  Future<void> _writeCachedSrs(
    String userId,
    Map<String, Map<String, FlashcardSrsRecord>> srsByCourse,
  ) async {
    try {
      final serialized = <String, Map<String, Map<String, dynamic>>>{
        for (final courseEntry in srsByCourse.entries)
          courseEntry.key: {
            for (final cardEntry in courseEntry.value.entries)
              cardEntry.key: cardEntry.value.toJson(),
          },
      };
      await _storage.setFlashcardSrsCache(userId, jsonEncode(serialized));
    } catch (_) {
      // Offline cache persistence is best-effort.
    }
  }

  static bool _isRecordNewer(
    FlashcardSrsRecord candidate,
    FlashcardSrsRecord baseline,
  ) {
    final cTime = DateTime.tryParse(candidate.lastReviewedAt);
    final bTime = DateTime.tryParse(baseline.lastReviewedAt);
    if (cTime != null && bTime != null && !cTime.isAtSameMomentAs(bTime)) {
      return cTime.isAfter(bTime);
    }
    if ((cTime != null) != (bTime != null)) {
      return cTime != null;
    }
    return candidate.reviewCount > baseline.reviewCount;
  }

  static ({
    Map<String, Map<String, FlashcardSrsRecord>> merged,
    List<({String courseId, String cardId, FlashcardSrsRecord record})>
    pendingSync,
  })
  mergeFlashcardSrsMaps(
    Map<String, Map<String, FlashcardSrsRecord>> remote,
    Map<String, Map<String, FlashcardSrsRecord>> local,
  ) {
    final merged = <String, Map<String, FlashcardSrsRecord>>{
      for (final entry in remote.entries)
        entry.key: Map<String, FlashcardSrsRecord>.from(entry.value),
    };
    final pendingSync =
        <({String courseId, String cardId, FlashcardSrsRecord record})>[];
    for (final courseEntry in local.entries) {
      for (final cardEntry in courseEntry.value.entries) {
        final existingRemote = merged[courseEntry.key]?[cardEntry.key];
        if (existingRemote == null ||
            _isRecordNewer(cardEntry.value, existingRemote)) {
          merged.putIfAbsent(
            courseEntry.key,
            () => <String, FlashcardSrsRecord>{},
          )[cardEntry.key] = cardEntry.value;
          pendingSync.add((
            courseId: courseEntry.key,
            cardId: cardEntry.key,
            record: cardEntry.value,
          ));
        }
      }
    }
    return (merged: merged, pendingSync: pendingSync);
  }

  Future<Map<String, Map<String, FlashcardSrsRecord>>> loadFlashcardSrsForUser(
    String userId,
  ) async {
    final cached = await _readCachedSrs(userId);
    try {
      final remote = await _srsRemoteStore.fetchAll(userId);
      final result = mergeFlashcardSrsMaps(remote, cached);
      await _writeCachedSrs(userId, result.merged);
      for (final pending in result.pendingSync) {
        try {
          await _srsRemoteStore.upsert(
            userId: userId,
            courseId: pending.courseId,
            cardId: pending.cardId,
            record: pending.record,
          );
        } catch (_) {
          // Offline replay is best-effort; cache retains the newer record.
        }
      }
      return result.merged;
    } catch (_) {
      return cached;
    }
  }

  static FlashcardSrsRecord _computeNextFlashcardRecord(
    FlashcardSrsRecord prev,
    bool remembered, {
    DateTime? nowUtc,
  }) {
    final now = (nowUtc ?? DateTime.now()).toUtc();
    final nowIso = now.toIso8601String();
    if (!remembered) {
      return FlashcardSrsRecord(
        status: 'need_practice',
        reviewCount: prev.reviewCount + 1,
        intervalBucket: 0,
        lastReviewedAt: nowIso,
        nextReviewBucket: 'session_next',
        nextReviewAt: nowIso,
      );
    }
    final nextBucket = (prev.intervalBucket + 1).clamp(1, 3);
    final nextReviewBucket = switch (nextBucket) {
      1 => 'daily',
      2 => '3_days',
      _ => 'mastered',
    };
    final nextDueAt = now
        .add(
          Duration(
            days: nextBucket == 1
                ? 1
                : nextBucket == 2
                ? 3
                : 7,
          ),
        )
        .toIso8601String();
    return FlashcardSrsRecord(
      status: 'remembered',
      reviewCount: prev.reviewCount + 1,
      intervalBucket: nextBucket,
      lastReviewedAt: nowIso,
      nextReviewBucket: nextReviewBucket,
      nextReviewAt: nextDueAt,
    );
  }

  @override
  bool get supportsNodeCompletion => !SupabaseConfig.hasRemoteConfiguration;

  @override
  bool get supportsServerPlacementPersistence =>
      SupabaseConfig.hasRemoteConfiguration;

  @override
  bool get supportsPlacementSessions => SupabaseConfig.hasRemoteConfiguration;

  @override
  Future<PlacementSession> advancePlacement(
    String courseId, {
    String? sessionId,
    String? questionId,
    int? selectedIndex,
    bool restart = false,
  }) async {
    final data = await Supabase.instance.client.rpc(
      'advance_placement',
      params: {
        'p_course_id': courseId,
        if (sessionId != null) ...{
          'p_session_id': sessionId,
          'p_question_id': questionId,
          'p_selected_index': selectedIndex,
        },
        if (restart) 'p_restart': true,
      },
    ) as Map<String, dynamic>;
    final question = data['question'] as Map<String, dynamic>?;
    final result = data['result'] as Map<String, dynamic>?;
    return PlacementSession(
      id: data['session_id'] as String,
      questionNumber: data['question_number'] as int,
      totalQuestions: data['total_questions'] as int,
      question: question == null
          ? null
          : PlacementRpcMapping.questionFromRow(question),
      result: result == null
          ? null
          : CompletedPlacement(
              attemptId: result['attempt_id'] as String,
              weakestSkillId: result['weakest_skill_id'] as String? ?? '',
              completedAt: DateTime.parse(result['completed_at'] as String),
              review: (result['answers'] as List)
                  .map((answer) => PlacementRpcMapping.reviewFromRow(
                        Map<String, dynamic>.from(answer as Map),
                        courseId,
                      ))
                  .toList(growable: false),
            ),
      wasReset: data['reset'] == true,
      canRetake: data['can_retake'] == true,
    );
  }

  @override
  bool get supportsServerReinforcementPersistence =>
      SupabaseConfig.hasRemoteConfiguration;

  @override
  Future<LearnerProfile> getCurrentProfile() async {
    return getProfile();
  }

  @override
  Future<LearnerProfile> getProfile() async {
    if (!SupabaseConfig.hasRemoteConfiguration) {
      return _fallbackRepo.getProfile();
    }
    try {
      final client = Supabase.instance.client;
      final user = client.auth.currentUser;
      if (user == null) {
        throw Exception('Autentifikatsiyadan ötilmagan.');
      }

      // Fetch user profile from public.profiles table
      var userProfile = await client
          .from('profiles')
          .select(_profileColumns)
          .eq('id', user.id)
          .maybeSingle();

      if (userProfile == null) {
        final metaFirst = (user.userMetadata?['first_name'] as String? ?? '')
            .trim();
        final metaLast = (user.userMetadata?['last_name'] as String? ?? '')
            .trim();
        final resolvedFirst = metaFirst.isNotEmpty
            ? metaFirst
            : (user.email != null
                  ? user.email!.split('@').first
                  : 'Foydalanuvçi');
        final resolvedLast = metaLast;
        final resolvedDisplay = resolvedLast.isNotEmpty
            ? '$resolvedFirst $resolvedLast'
            : resolvedFirst;

        await client.from('profiles').upsert({
          'id': user.id,
          'email': user.email ?? '',
          'first_name': resolvedFirst,
          'last_name': resolvedLast,
          'display_name': resolvedDisplay,
          'avatar_url': user.userMetadata?['avatar_url'],
          'updated_at': DateTime.now().toIso8601String(),
        }, onConflict: 'id', ignoreDuplicates: true);
        // A signup trigger or concurrent reader may have provisioned the row.
        // Read back the winner instead of manufacturing a local profile.
        userProfile = await client
            .from('profiles')
            .select(_profileColumns)
            .eq('id', user.id)
            .single();
      }

      final accountStatus =
          (userProfile['account_status'] as String?)?.trim() ?? 'active';
      if (accountStatus != 'active') {
        try {
          await client.auth.signOut(scope: SignOutScope.local);
        } catch (_) {
          // Always block suspended access even if local sign-out fails.
        }
        throw AccountSuspendedException(
          reason: userProfile['status_reason'] as String?,
        );
      }

      // Fetch learner profile
      final learnerData = await client
          .from('learner_profiles')
          .select()
          .eq('user_id', user.id)
          .maybeSingle();

      // Fetch gamification profile
      final gamifyData = await client
          .from('gamification_profiles')
          .select()
          .eq('user_id', user.id)
          .maybeSingle();

      // Fetch skill scores
      final scoreRows = await client
          .from('learner_skill_scores')
          .select()
          .eq('user_id', user.id);

      // Fetch completed lessons
      final progressRows = await client
          .from('lesson_progress')
          .select('lesson_id')
          .eq('user_id', user.id)
          .eq('status', 'completed');

      // Fetch completed reinforcements
      final reinfRows = await client
          .from('reinforcement_attempts')
          .select('reinforcement_node_id')
          .eq('user_id', user.id)
          .eq('is_correct', true);

      final Map<String, Map<String, SkillScore>> scoresByCourse = {};
      for (final row in scoreRows) {
        final courseId = row['course_id'] as String;
        final skillId = row['skill_id'] as String;
        scoresByCourse[courseId] ??= {};
        scoresByCourse[courseId]![skillId] = SkillScore(
          skillId: skillId,
          courseId: courseId,
          score: (row['score'] as num).toInt(),
          lastUpdated: DateTime.parse(
            row['last_updated'],
          ).millisecondsSinceEpoch,
          masteryLevel: _parseMasteryLevel(row['mastery_level']),
          isWeakestFocus: row['is_weakest_focus'] == true,
        );
      }

      final completedLessonIds =
          (progressRows as List?)
              ?.map((e) => e['lesson_id'] as String)
              .toList() ??
          [];

      var completedNodeIds = List<String>.from(completedLessonIds);
      if (completedLessonIds.isNotEmpty) {
        final nodeRows = await client
            .from('roadmap_nodes')
            .select('id, target_lesson_id')
            .inFilter('target_lesson_id', completedLessonIds)
            .eq('is_active', true);
        completedNodeIds = [
          ...<String>{
            ...completedNodeIds,
            ...(nodeRows as List).map((row) => row['id'] as String),
          },
        ];
      }

      final completedReinfIds =
          (reinfRows as List?)
              ?.map((e) => e['reinforcement_node_id'] as String)
              .toList() ??
          [];

      final flashcardSrsByCourse = await loadFlashcardSrsForUser(user.id);

      final firstName =
          userProfile['first_name'] as String? ??
          user.userMetadata?['first_name'] as String? ??
          (user.email != null ? user.email!.split('@').first : 'Foydalanuvçi');

      final placementScoreByCourse = <String, int>{
        for (final entry
            in (learnerData?['placement_score_by_course']
                        as Map<String, dynamic>? ??
                    {})
                .entries)
          if (entry.value is num) entry.key: (entry.value as num).toInt(),
      };
      final placementCefrByCourse = <String, String>{
        for (final entry
            in (learnerData?['placement_cefr_by_course']
                        as Map<String, dynamic>? ??
                    {})
                .entries)
          if (entry.value is String &&
              (entry.value as String).trim().isNotEmpty)
            entry.key: (entry.value as String).trim(),
      };

      if (client.auth.currentUser?.id != user.id) {
        throw StateError('Faol sessiya özgargan. Qayta kiring.');
      }
      final profile = LearnerProfile(
        id: user.id,
        name: firstName,
        lastName: userProfile['last_name'] as String? ?? '',
        username: userProfile['username'] as String?,
        avatarUrl: userProfile['avatar_url'] as String?,
        role: (userProfile['role'] as String?)?.trim().isNotEmpty == true
            ? (userProfile['role'] as String).trim()
            : 'student',
        accountStatus: accountStatus,
        statusReason: userProfile['status_reason'] as String?,
        selectedCourseId:
            learnerData?['selected_course_id'] ?? 'course_math_01',
        goal: _parseGoal(learnerData?['goal']),
        dailyMinutes: (learnerData?['daily_minutes'] as num?)?.toInt() ?? 15,
        initialLevel: _parseInitialLevel(learnerData?['initial_level']),
        courseLevels: {
          for (final entry
              in (learnerData?['course_levels'] as Map<String, dynamic>? ?? {})
                  .entries)
            if (InitialLevel.values.any((level) => level.name == entry.value))
              entry.key: _parseInitialLevel(entry.value),
        },
        xp: gamifyData?['xp'] ?? 0,
        streakDays: gamifyData?['streak_days'] ?? 0,
        lastActiveDate:
            gamifyData?['last_activity_date'] ??
            DateTime.now().toIso8601String().split('T').first,
        scoresByCourse: scoresByCourse,
        placementScoreByCourse: placementScoreByCourse,
        placementCefrByCourse: placementCefrByCourse,
        completedLessonIds: completedLessonIds,
        completedNodeIds: completedNodeIds,
        completedReinforcementIds: completedReinfIds,
        flashcardSrsByCourse: flashcardSrsByCourse,
        createdAt: DateTime.now().millisecondsSinceEpoch,
      );
      _cachedProfile = profile;
      return profile;
    } catch (_) {
      // An authenticated user's failed remote read must not be replaced by a
      // previous/demo profile. Let the caller render a retry state instead.
      rethrow;
    }
  }

  @override
  Future<LearnerProfile> saveCourseLearningPlan({
    required String courseId,
    required OnboardingGoal goal,
    required int dailyMinutes,
    required InitialLevel initialLevel,
  }) async {
    if (!SupabaseConfig.hasRemoteConfiguration) {
      return _fallbackRepo.saveCourseLearningPlan(
        courseId: courseId,
        goal: goal,
        dailyMinutes: dailyMinutes,
        initialLevel: initialLevel,
      );
    }
    await Supabase.instance.client.rpc(
      'save_course_learning_plan',
      params: {
        'p_course_id': courseId,
        'p_goal': switch (goal) {
          OnboardingGoal.mastery => 'mastery',
          OnboardingGoal.examPrep => 'exam_prep',
          OnboardingGoal.skillsBoost => 'skills_boost',
        },
        'p_daily_minutes': dailyMinutes,
        'p_level': initialLevel.name,
      },
    );
    return getProfile();
  }

  @override
  Future<LearnerProfile> updateProfile(
    LearnerProfile updated, {
    Set<LearnerProfileField>? fields,
  }) async {
    if (!SupabaseConfig.hasRemoteConfiguration) {
      return _fallbackRepo.updateProfile(updated, fields: fields);
    }
    final client = Supabase.instance.client;
    final user = client.auth.currentUser;
    if (user == null || updated.id != user.id) {
      throw StateError('Faol sessiya özgargan. Qayta kiring.');
    }
    final selected = fields ?? LearnerProfileField.values.toSet();
    final now = DateTime.now().toIso8601String();
    final personal =
        fields?.contains(LearnerProfileField.personalDetails) ?? false;
    if (personal || selected.contains(LearnerProfileField.name)) {
      try {
        final normalizedHandle = normalizeProfileUsername(updated.username);
        final saved = await client
            .from('profiles')
            .update({
              'first_name': updated.name,
              'display_name': updated.fullName,
              if (personal) 'last_name': updated.lastName,
              if (personal && normalizedHandle.isNotEmpty)
                'username': normalizedHandle,
              'updated_at': now,
            })
            .eq('id', user.id)
            .select('id')
            .maybeSingle();
        if (saved?['id'] != user.id) {
          throw StateError('Profile update affected no rows.');
        }
      } on PostgrestException catch (error) {
        final mapped = mapPostgrestUsernameError(
          code: error.code,
          message: error.message,
        );
        if (mapped != null) throw mapped;
        rethrow;
      }
    }
    final preferences = <String, dynamic>{
      if (selected.contains(LearnerProfileField.selectedCourse))
        'selected_course_id': updated.selectedCourseId,
      if (selected.contains(LearnerProfileField.dailyMinutes))
        'daily_minutes': updated.dailyMinutes,
      if (selected.contains(LearnerProfileField.goal))
        'goal': switch (updated.goal) {
          OnboardingGoal.mastery => 'mastery',
          OnboardingGoal.examPrep => 'exam_prep',
          OnboardingGoal.skillsBoost => 'skills_boost',
        },
      if (selected.contains(LearnerProfileField.initialLevel))
        'initial_level': updated.initialLevel.name,
    };
    if (preferences.isNotEmpty) {
      await client.from('learner_profiles').upsert({
        ...preferences,
        'user_id': user.id,
        'updated_at': now,
      });
    }
    if (client.auth.currentUser?.id != user.id) {
      throw StateError('Faol sessiya özgargan. Qayta kiring.');
    }
    return getProfile();
  }

  @override
  Future<UsernameAvailability> checkUsernameAvailability(
    String username,
  ) async {
    final normalized = normalizeProfileUsername(username);
    final client = SupabaseConfig.hasRemoteConfiguration
        ? SupabaseConfig.client
        : null;
    if (client == null || client.auth.currentUser == null) {
      if (SupabaseConfig.kIncludeInMemoryBanks) {
        return _fallbackRepo.checkUsernameAvailability(username);
      }
      if (!isValidProfileUsername(normalized)) {
        return UsernameAvailability(
          available: false,
          normalized: normalized,
          reason: 'invalid',
        );
      }
      if (isReservedProfileUsername(normalized)) {
        return UsernameAvailability(
          available: false,
          normalized: normalized,
          reason: 'reserved',
        );
      }
      throw StateError('Autentifikatsiyadan ötilmagan.');
    }
    final raw = await client.rpc(
      'check_username_available',
      params: {'p_username': normalized},
    );
    if (raw is! Map) {
      throw const FormatException(
        'Malformed check_username_available response.',
      );
    }
    return UsernameAvailability.fromJson(
      Map<String, dynamic>.from(raw),
      fallbackNormalized: normalized,
    );
  }

  @override
  Future<LearnerProfile> recordFlashcardReview({
    required String courseId,
    required String cardId,
    required bool remembered,
  }) {
    if (!_hasRemoteConfiguration) {
      return _fallbackRepo.recordFlashcardReview(
        courseId: courseId,
        cardId: cardId,
        remembered: remembered,
      );
    }
    final next = _srsWriteChain
        .catchError((Object _) {})
        .then((_) async {
          if (_profileLoaderOverride == null && _cachedProfile != null) {
            final activeUserId = SupabaseConfig.client?.auth.currentUser?.id;
            if (activeUserId == null || activeUserId != _cachedProfile!.id) {
              _cachedProfile = null;
            }
          }
          final baseProfile =
              _cachedProfile ??
              (_profileLoaderOverride != null
                  ? await _profileLoaderOverride()
                  : await getProfile());
          final currentByCourse =
              <String, Map<String, FlashcardSrsRecord>>{
                for (final entry in baseProfile.flashcardSrsByCourse.entries)
                  entry.key: Map<String, FlashcardSrsRecord>.from(entry.value),
              };
          final courseMap = currentByCourse.putIfAbsent(
            courseId,
            () => <String, FlashcardSrsRecord>{},
          );
          final prev = courseMap[cardId] ?? const FlashcardSrsRecord();
          final nextRecord = _computeNextFlashcardRecord(prev, remembered);
          courseMap[cardId] = nextRecord;
          try {
            await _srsRemoteStore.upsert(
              userId: baseProfile.id,
              courseId: courseId,
              cardId: cardId,
              record: nextRecord,
            );
          } catch (_) {
            // Keep offline cache updated when remote sync is unreachable.
          }
          await _writeCachedSrs(baseProfile.id, currentByCourse);
          final updated = baseProfile.copyWith(
            flashcardSrsByCourse: currentByCourse,
          );
          _cachedProfile = updated;
          return updated;
        });
    _srsWriteChain = next.then<void>((_) {}, onError: (Object _) {});
    return next;
  }

  @override
  Future<void> saveSkillScores(
    String courseId,
    Map<String, SkillScore> scores,
  ) async {
    if (!SupabaseConfig.hasRemoteConfiguration) {
      return _fallbackRepo.saveSkillScores(courseId, scores);
    }
    try {
      final client = Supabase.instance.client;
      final user = client.auth.currentUser;
      if (user == null) {
        throw Exception('Autentifikatsiyadan ötilmagan.');
      }

      await client.rpc(
        'recalculate_skill_scores',
        params: {'p_course_id': courseId},
      );
    } catch (_) {
      rethrow;
    }
  }

  @override
  Future<String> savePlacementAttempt(PlacementAttemptData data) async {
    if (!SupabaseConfig.hasRemoteConfiguration) {
      return _fallbackRepo.savePlacementAttempt(data);
    }
    try {
      final client = Supabase.instance.client;
      final user = client.auth.currentUser;
      if (user == null) {
        throw Exception('Autentifikatsiyadan ötilmagan.');
      }

      final result = await client
          .rpc(
            'save_placement_attempt',
            params: {
              'p_course_id': data.courseId,
              'p_submissions': data.submissions
                  .map(
                    (sub) => {
                      'question_id': sub.questionId,
                      'selected_index': sub.selectedIndex,
                    },
                  )
                  .toList(),
              'p_idempotency_key':
                  'placement_${data.courseId}_${DateTime.now().toIso8601String().split('T').first}',
            },
          )
          .eq('id', user.id);

      if (result is! Map || result['attempt_id'] == null) {
        throw Exception('Placement natijasini serverga saqlab bölmadi.');
      }
      return result['attempt_id'].toString();
    } catch (_) {
      rethrow;
    }
  }

  @override
  Future<PlacementAnswerEvaluation> evaluatePlacementAnswer({
    required String courseId,
    required String questionId,
    required int selectedIndex,
  }) async {
    if (!SupabaseConfig.hasRemoteConfiguration) {
      return _fallbackRepo.evaluatePlacementAnswer(
        courseId: courseId,
        questionId: questionId,
        selectedIndex: selectedIndex,
      );
    }

    final result = await Supabase.instance.client.rpc(
      'evaluate_placement_answer',
      params: {
        'p_course_id': courseId,
        'p_question_id': questionId,
        'p_selected_index': selectedIndex,
      },
    );

    if (result is! Map || result['is_correct'] is! bool) {
      throw Exception('Javobni serverda tekşirib bölmadi.');
    }
    return PlacementAnswerEvaluation(isCorrect: result['is_correct'] == true);
  }

  @override
  Future<void> markLessonCompleted(String lessonId, {String? courseId}) async {
    if (!SupabaseConfig.hasRemoteConfiguration) {
      return _fallbackRepo.markLessonCompleted(lessonId, courseId: courseId);
    }
    try {
      final client = Supabase.instance.client;
      final user = client.auth.currentUser;
      if (user == null) {
        throw Exception('Autentifikatsiyadan ötilmagan.');
      }
      if (courseId == null || courseId.isEmpty) {
        throw ArgumentError('Darsni saqlaş uçun courseId talab qilinadi.');
      }

      final result = await client.rpc(
        'complete_lesson',
        params: {'p_lesson_id': lessonId, 'p_course_id': courseId},
      );
      if (result is! Map || result['completed'] != true) {
        throw StateError('Dars yakuni serverda tasdiqlanmadi.');
      }
    } catch (_) {
      rethrow;
    }
  }

  @override
  Future<void> markNodeCompleted(String nodeId, {String? courseId}) async {
    if (!SupabaseConfig.hasRemoteConfiguration) {
      return _fallbackRepo.markNodeCompleted(nodeId, courseId: courseId);
    }
    throw UnsupportedError(
      'Production roadmap-node completion is managed by the server contract.',
    );
  }

  @override
  Future<ReinforcementCompletionResult?> markReinforcementCompleted({
    required String reinforcementId,
    required String courseId,
    required String skillId,
    required String questionId,
    required int beforeScore,
    required int afterScore,
    required int xpAwarded,
  }) async {
    if (!SupabaseConfig.hasRemoteConfiguration) {
      return _fallbackRepo.markReinforcementCompleted(
        reinforcementId: reinforcementId,
        courseId: courseId,
        skillId: skillId,
        questionId: questionId,
        beforeScore: beforeScore,
        afterScore: afterScore,
        xpAwarded: xpAwarded,
      );
    }
    final client = Supabase.instance.client;
    final user = client.auth.currentUser;
    if (user == null) {
      throw Exception('Autentifikatsiyadan ötilmagan.');
    }

    // A signed-in completion must not fall back to demo state: that would make
    // the UI report success while the required remote row was not persisted.
    final result = await client.rpc(
      'complete_reinforcement',
      params: {
        'p_reinforcement_node_id': reinforcementId,
        'p_course_id': courseId,
        'p_skill_id': skillId,
        'p_question_id': questionId,
        'p_xp_awarded': xpAwarded,
      },
    );
    if (result is! Map || result['already_processed'] is! bool) {
      throw const FormatException('Malformed complete_reinforcement result.');
    }

    int readInteger(String key, {int? max}) {
      final value = result[key];
      if (value is! num ||
          !value.isFinite ||
          value != value.truncateToDouble() ||
          value < 0 ||
          (max != null && value > max)) {
        throw FormatException('Malformed complete_reinforcement result: $key.');
      }
      return value.toInt();
    }

    return ReinforcementCompletionResult(
      oldScore: readInteger('old_score', max: 100),
      newScore: readInteger('new_score', max: 100),
      xpAwarded: readInteger('xp_awarded'),
      alreadyProcessed: result['already_processed'] as bool,
    );
  }

  @override
  Future<AnswerAttemptRecord> recordAnswerAttempt({
    required String courseId,
    required String skillId,
    required String lessonId,
    required String questionId,
    required int selectedIndex,
    required String selectedAnswer,
    required bool isCorrect,
  }) async {
    if (!SupabaseConfig.hasRemoteConfiguration) {
      return _fallbackRepo.recordAnswerAttempt(
        courseId: courseId,
        skillId: skillId,
        lessonId: lessonId,
        questionId: questionId,
        selectedIndex: selectedIndex,
        selectedAnswer: selectedAnswer,
        isCorrect: isCorrect,
      );
    }
    try {
      final client = Supabase.instance.client;
      final user = client.auth.currentUser;
      if (user != null) {
        return _submitServerAnswer(
          user: user,
          courseId: courseId,
          skillId: skillId,
          lessonId: lessonId,
          questionId: questionId,
          selectedIndex: selectedIndex,
          selectedAnswer: selectedAnswer,
        );
      }
      throw Exception('Autentifikatsiyadan ötilmagan.');
    } catch (_) {
      // Do not turn a failed authenticated RPC into a locally successful
      // answer. The caller owns the loading/error state and can retry.
      rethrow;
    }
  }

  @override
  Future<AnswerAttemptRecord> submitAnswerAttempt({
    required String courseId,
    required String skillId,
    required String lessonId,
    required String questionId,
    required int selectedIndex,
    required String selectedAnswer,
  }) async {
    if (!SupabaseConfig.hasRemoteConfiguration) {
      return _fallbackRepo.submitAnswerAttempt(
        courseId: courseId,
        skillId: skillId,
        lessonId: lessonId,
        questionId: questionId,
        selectedIndex: selectedIndex,
        selectedAnswer: selectedAnswer,
      );
    }

    final user = Supabase.instance.client.auth.currentUser;
    if (user == null) {
      throw Exception('Autentifikatsiyadan ötilmagan.');
    }
    try {
      return await _submitServerAnswer(
        user: user,
        courseId: courseId,
        skillId: skillId,
        lessonId: lessonId,
        questionId: questionId,
        selectedIndex: selectedIndex,
        selectedAnswer: selectedAnswer,
      );
    } catch (_) {
      // Authenticated scoring failures are retryable, never demo fallbacks.
      rethrow;
    }
  }

  Future<AnswerAttemptRecord> _submitServerAnswer({
    required User user,
    required String courseId,
    required String skillId,
    required String lessonId,
    required String questionId,
    required int selectedIndex,
    required String selectedAnswer,
  }) async {
    final client = Supabase.instance.client;
    final mastery = courseId == mathMasteryCourse && questionId.startsWith('q_pilot_');
    final answerKey = '$lessonId:$questionId:$selectedIndex';
    final scope = '${user.id}:$answerKey';
    if (mastery && _pendingMasteryAnswer?.scope != scope) {
      _pendingMasteryAnswer = (
        scope: scope,
        key: 'mastery:${DateTime.now().microsecondsSinceEpoch}:${Random.secure().nextInt(1 << 31)}',
      );
    }
    final requestKey = mastery ? _pendingMasteryAnswer!.key : answerKey;
    final rpcRes = await client.rpc(
      'submit_answer_attempt',
      params: {
        'p_user_id': user.id,
        'p_course_id': courseId,
        'p_skill_id': skillId,
        'p_lesson_id': lessonId,
        'p_question_id': questionId,
        'p_selected_index': selectedIndex,
        'p_selected_text': selectedAnswer,
        'p_idempotency_key': requestKey,
      },
    );
    final data = rpcRes is Map
        ? Map<String, dynamic>.from(rpcRes)
        : <String, dynamic>{};
    if (!data.containsKey('is_correct')) {
      throw Exception('Javobni serverda tekşirib bölmadi.');
    }
    if (_pendingMasteryAnswer?.key == requestKey) _pendingMasteryAnswer = null;
    String? correctOption;
    String? feedbackExplanation;
    if (data['is_correct'] == false) {
      try {
        final feedback = await client.rpc('get_mistake_feedback', params: {
          'p_course_id': courseId, 'p_skill_id': skillId, 'p_question_id': questionId,
        });
        if (feedback is Map) {
          if (feedback['correctOption'] is String) {
            correctOption = updatedCourseText(feedback['correctOption'] as String, courseId);
          }
          if (feedback['explanation'] is String &&
              (feedback['explanation'] as String).trim().isNotEmpty) {
            feedbackExplanation = feedback['explanation'] as String;
          }
        }
      } catch (_) {
        // The graded answer is saved even when the additional feedback read fails.
      }
    }
    final explanation = feedbackExplanation ?? data['explanation'] as String?;
    return AnswerAttemptRecord(
      id: 'server_${DateTime.now().microsecondsSinceEpoch}',
      courseId: courseId,
      skillId: skillId,
      lessonId: lessonId,
      questionId: questionId,
      selectedIndex: selectedIndex,
      selectedAnswer: selectedAnswer,
      isCorrect: data['is_correct'] == true,
      timestamp: DateTime.now().millisecondsSinceEpoch,
      // The scoring RPC intentionally never returns the answer key.
      correctOption: correctOption,
      explanation: explanation == null ? null : updatedCourseText(explanation, courseId),
      newSkillScore: (data['new_skill_score'] as num?)?.toInt(),
      xpAwarded: (data['xp_awarded'] as num?)?.toInt() ?? 0,
      alreadyProcessed: data['already_processed'] == true,
    );
  }

  @override
  Future<List<AnswerAttemptRecord>> getAnswerAttempts([int limit = 10]) async {
    if (!SupabaseConfig.hasRemoteConfiguration) {
      return _fallbackRepo.getAnswerAttempts(limit);
    }
    final client = SupabaseConfig.client;
    if (client == null) {
      throw StateError('Supabase işga tuşmadi. Qayta urinib köring.');
    }
    final user = client.auth.currentUser;
    if (user == null) {
      throw Exception('Autentifikatsiyadan ötilmagan.');
    }

    final rows = await client
        .from('answer_attempts')
        .select(
          'id, user_id, course_id, skill_id, lesson_id, question_id, '
          'selected_index, selected_answer, is_correct, created_at',
        )
        .eq('user_id', user.id)
        .order('created_at', ascending: false)
        .limit(limit);
    return (rows as List)
        .whereType<Map>()
        .map<AnswerAttemptRecord>((raw) {
          final row = Map<String, dynamic>.from(raw);
          return AnswerAttemptRecord(
            id: row['id'].toString(),
            courseId: row['course_id'] as String,
            skillId: row['skill_id'] as String,
            lessonId: row['lesson_id']?.toString() ?? 'general',
            questionId: row['question_id'] as String,
            selectedIndex: (row['selected_index'] as num).toInt(),
            selectedAnswer: row['selected_answer'] as String? ?? '',
            isCorrect: row['is_correct'] == true,
            timestamp: DateTime.parse(
              row['created_at'] as String,
            ).millisecondsSinceEpoch,
          );
        })
        .toList(growable: false);
  }

  @override
  Future<List<DailyActivitySummary>> getDailyActivity([int days = 7]) async {
    if (!SupabaseConfig.hasRemoteConfiguration) {
      return _fallbackRepo.getDailyActivity(days);
    }
    try {
      final client = Supabase.instance.client;
      final user = client.auth.currentUser;
      if (user == null) {
        throw Exception('Autentifikatsiyadan ötilmagan.');
      }

      final since = DateTime.now()
          .subtract(Duration(days: days - 1))
          .toIso8601String()
          .split('T')
          .first;

      final rows = await client
          .from('daily_learning_stats')
          .select('activity_date, active_seconds, xp_earned, lessons_completed')
          .eq('user_id', user.id)
          .gte('activity_date', since)
          .order('activity_date', ascending: true);

      final byDate = <String, DailyActivitySummary>{};
      for (final row in (rows as List)) {
        final date = row['activity_date'] as String;
        byDate[date] = DailyActivitySummary(
          date: date,
          activeMinutes: ((row['active_seconds'] as num?)?.toInt() ?? 0) ~/ 60,
          xpEarned: (row['xp_earned'] as num?)?.toInt() ?? 0,
          lessonsCompleted: (row['lessons_completed'] as num?)?.toInt() ?? 0,
        );
      }

      final result = <DailyActivitySummary>[];
      final today = DateTime.now();
      for (int i = days - 1; i >= 0; i--) {
        final dateStr = today
            .subtract(Duration(days: i))
            .toIso8601String()
            .split('T')
            .first;
        result.add(
          byDate[dateStr] ??
              DailyActivitySummary(
                date: dateStr,
                activeMinutes: 0,
                xpEarned: 0,
                lessonsCompleted: 0,
              ),
        );
      }
      return result;
    } catch (_) {
      rethrow;
    }
  }

  @override
  Future<int> addXp(int amount, [String? actionIdempotencyKey]) async {
    if (!SupabaseConfig.hasRemoteConfiguration) {
      return _fallbackRepo.addXp(amount, actionIdempotencyKey);
    }
    try {
      final client = Supabase.instance.client;
      final user = client.auth.currentUser;
      if (user == null) {
        throw Exception('Autentifikatsiyadan ötilmagan.');
      }
      final result = await client.rpc(
        'award_xp',
        params: {
          'p_amount': amount,
          'p_action_key':
              actionIdempotencyKey ??
              'xp_${DateTime.now().microsecondsSinceEpoch}',
        },
      );
      if (result is! Map) throw Exception('XP serverda saqlanmadi.');
      return (result['xp'] as num?)?.toInt() ?? 0;
    } catch (_) {
      rethrow;
    }
  }

  @override
  Future<int> recordDailyActivity([String? dateStr]) async {
    // Uzbekistan local day (UTC+5) — matches the server-side scoring RPC.
    final tashkent = DateTime.now().toUtc().add(const Duration(hours: 5));
    final today = dateStr ?? tashkent.toIso8601String().split('T').first;

    if (!SupabaseConfig.hasRemoteConfiguration) {
      return _fallbackRepo.recordDailyActivity(dateStr);
    }
    try {
      final client = Supabase.instance.client;
      final user = client.auth.currentUser;
      if (user == null) {
        throw Exception('Autentifikatsiyadan ötilmagan.');
      }
      final result = await client.rpc(
        'record_learning_activity',
        params: {'p_activity_date': today},
      );
      if (result is! Map) {
        throw Exception('Kunlik faollik serverda saqlanmadi.');
      }
      return (result['streak_days'] as num?)?.toInt() ?? 0;
    } catch (_) {
      rethrow;
    }
  }

  @override
  Future<LearnerProfile> resetAll() async {
    if (!SupabaseConfig.hasRemoteConfiguration) {
      return _fallbackRepo.resetAll();
    }
    throw UnsupportedError(
      'Production learner reset is not supported by the server contract.',
    );
  }

  @override
  Future<void> clearLocalState() async {
    clearCachedProfile();
    if (SupabaseConfig.kIncludeInMemoryBanks) {
      await _fallbackRepo.resetAll();
    } else {
      await _storage.clearDemoLearnerSnapshot();
    }
  }

  static Question _sanitizeVariantQuestion(
    Map<String, dynamic> raw, {
    required String fallbackCourseId,
    required String fallbackSkillId,
  }) {
    final courseId =
        (raw['courseId'] ?? raw['course_id'])?.toString().trim() ??
        fallbackCourseId;
    final skillId =
        (raw['skillId'] ?? raw['skill_id'])?.toString().trim() ??
        fallbackSkillId;
    final rawMode = (raw['questionType'] ?? raw['question_type'] ?? raw['mode'])
        ?.toString()
        .replaceAll('_', '')
        .toLowerCase();
    final mode = switch (rawMode) {
      'textinput' => QuestionMode.textInput,
      'fillblank' => QuestionMode.fillBlank,
      'wordmatch' => QuestionMode.wordMatch,
      'sentenceorder' => QuestionMode.sentenceOrder,
      'errorcorrection' => QuestionMode.errorCorrection,
      'conversationcompletion' => QuestionMode.conversationCompletion,
      'speakingprompt' => QuestionMode.speakingPrompt,
      'writingprompt' => QuestionMode.writingPrompt,
      _ => QuestionMode.multipleChoice,
    };
    final rawDiff = raw['difficulty']?.toString().trim().toLowerCase();
    final difficulty = switch (rawDiff) {
      'easy' || 'oson' => QuestionDifficulty.easy,
      'hard' || 'qiyin' => QuestionDifficulty.hard,
      _ => QuestionDifficulty.medium,
    };
    final optionsRaw = raw['options'];
    final options = optionsRaw is List
        ? optionsRaw
              .map((e) => updatedCourseText(e.toString(), courseId))
              .toList(growable: false)
        : const <String>[];
    final matchPairsRaw = raw['matchPairs'] ?? raw['match_pairs'];
    final matchPairs = matchPairsRaw is List
        ? matchPairsRaw
              .whereType<Map>()
              .map((m) => WordMatchPair.fromJson(Map<String, dynamic>.from(m)))
              .where(
                (p) => p.id.isNotEmpty && p.left.isNotEmpty && p.right.isNotEmpty,
              )
              .toList(growable: false)
        : const <WordMatchPair>[];
    final orderedRaw = raw['orderedTokens'] ?? raw['ordered_tokens'];
    final orderedTokens = orderedRaw is List
        ? orderedRaw.map((e) => e.toString()).toList(growable: false)
        : const <String>[];
    final dialogueRaw = raw['dialogueContext'] ?? raw['dialogue_context'];
    final dialogueContext = dialogueRaw is List
        ? dialogueRaw.map((e) => e.toString()).toList(growable: false)
        : const <String>[];

    return Question(
      id: raw['id']?.toString() ?? '',
      courseId: courseId,
      skillId: skillId,
      skillDomain:
          raw['skillDomain'] as String? ?? raw['skill_domain'] as String?,
      cefrLevel: raw['cefrLevel'] as String? ?? raw['cefr_level'] as String?,
      physicsTier:
          raw['physicsTier'] as String? ?? raw['physics_tier'] as String?,
      topic: raw['topic'] as String?,
      evaluationMode: 'deterministic',
      text: updatedCourseText(raw['text']?.toString() ?? '', courseId),
      textRu: raw['textRu'] as String? ?? raw['text_ru'] as String?,
      contextSnippet:
          (raw['contextSnippet'] as String? ?? raw['context_snippet'] as String?) == null
              ? null
              : updatedCourseText(
                  (raw['contextSnippet'] ?? raw['context_snippet']) as String,
                  courseId,
                ),
      mode: mode,
      options: options,
      // Strict client sanitization: never keep answer keys before submission.
      correctIndex: -1,
      acceptedAnswers: const <String>[],
      blankTemplate:
          raw['blankTemplate'] as String? ?? raw['blank_template'] as String?,
      sentenceWithError:
          raw['sentenceWithError'] as String? ??
          raw['sentence_with_error'] as String?,
      dialogueContext: dialogueContext,
      matchPairs: matchPairs,
      orderedTokens: orderedTokens,
      mistakeFeedbackByOption: const <String, LocalizedFeedback>{},
      difficulty: difficulty,
      explanation: '',
      explanationRu: null,
      wrongFeedback:
          (raw['wrongFeedback'] as String? ?? raw['wrong_feedback'] as String?) == null
              ? null
              : updatedCourseText(
                  (raw['wrongFeedback'] ?? raw['wrong_feedback']) as String,
                  courseId,
                ),
      wrongFeedbackRu:
          raw['wrongFeedbackRu'] as String? ??
          raw['wrong_feedback_ru'] as String?,
      formulaLatex:
          raw['formulaLatex'] as String? ?? raw['formula_latex'] as String?,
      isPlacement: false,
    );
  }

  static RequestQuestionVariantResult _parseIssuedVariantPayload(
    Map<String, dynamic> raw, {
    String? fallbackCourseId,
    String? fallbackSkillId,
  }) {
    final rawQ = raw['question'];
    final rawVar = raw['variant'];
    if (rawQ is! Map || rawVar is! Map) {
      return const RequestQuestionVariantResult(
        status: RequestQuestionVariantStatus.exhausted,
      );
    }
    final qMap = Map<String, dynamic>.from(rawQ);
    final varMap = Map<String, dynamic>.from(rawVar);
    final baseId = varMap['baseQuestionId']?.toString() ?? '';
    final qId = qMap['id']?.toString() ?? '';
    if (baseId.isEmpty || qId.isEmpty) {
      return const RequestQuestionVariantResult(
        status: RequestQuestionVariantStatus.exhausted,
      );
    }
    final question = _sanitizeVariantQuestion(
      qMap,
      fallbackCourseId: fallbackCourseId ?? '',
      fallbackSkillId: fallbackSkillId ?? '',
    );
    final rawKind = varMap['kind']?.toString();
    final kind =
        (rawKind == 'parametric' || rawKind == 'pool' || rawKind == 'ai')
        ? rawKind!
        : 'pool';
    final meta = VariantIssueMeta(
      issueId: varMap['issueId']?.toString() ?? '',
      baseQuestionId: baseId,
      variantQuestionId: varMap['variantQuestionId']?.toString() ?? question.id,
      kind: kind,
      templateId: varMap['templateId'] is String
          ? varMap['templateId'] as String
          : null,
      attemptNo: (varMap['attemptNo'] as num?)?.toInt() ?? 1,
    );
    return RequestQuestionVariantResult(
      status: RequestQuestionVariantStatus.issued,
      question: question,
      variant: meta,
      replayed: raw['replayed'] == true,
      reused: raw['reused'] == true,
    );
  }

  @override
  Future<RequestQuestionVariantResult> requestQuestionVariant({
    required String lessonId,
    required String baseQuestionId,
    required String requestKey,
    String? courseId,
    String? skillId,
  }) async {
    if (!SupabaseConfig.hasRemoteConfiguration) {
      return _fallbackRepo.requestQuestionVariant(
        lessonId: lessonId,
        baseQuestionId: baseQuestionId,
        requestKey: requestKey,
        courseId: courseId,
        skillId: skillId,
      );
    }

    final client = Supabase.instance.client;
    if (client.auth.currentUser == null) {
      throw Exception('Autentifikatsiyadan ötilmagan.');
    }

    final raw = await client.rpc(
      'issue_question_variant',
      params: {
        'p_lesson_id': lessonId,
        'p_question_id': baseQuestionId,
        'p_request_key': requestKey,
      },
    );
    if (raw is! Map) {
      return const RequestQuestionVariantResult(
        status: RequestQuestionVariantStatus.exhausted,
      );
    }
    final payload = Map<String, dynamic>.from(raw);
    final status = payload['status']?.toString();
    if (status == 'not_needed') {
      return const RequestQuestionVariantResult(
        status: RequestQuestionVariantStatus.notNeeded,
      );
    }
    if (status == 'issued') {
      return _parseIssuedVariantPayload(
        payload,
        fallbackCourseId: courseId,
        fallbackSkillId: skillId,
      );
    }
    if (status == 'needs_generation') {
      try {
        final resolvedBaseId =
            payload['baseQuestionId']?.toString() ?? baseQuestionId;
        final resolvedCourseId =
            payload['courseId']?.toString() ?? courseId ?? '';
        final resolvedSkillId =
            payload['skillId']?.toString() ?? skillId ?? '';
        final edgeResp = await client.functions.invoke(
          'yolchi-tutor',
          body: {
            'action': 'generate_question_variant',
            'lessonId': lessonId,
            'questionId': resolvedBaseId,
            'requestKey': requestKey,
            'courseId': resolvedCourseId,
            'skillId': resolvedSkillId,
          },
        );
        final edgeData = edgeResp.data;
        if (edgeData is Map) {
          final edgeMap = Map<String, dynamic>.from(edgeData);
          if (edgeMap['status']?.toString() == 'issued') {
            return _parseIssuedVariantPayload(
              edgeMap,
              fallbackCourseId: resolvedCourseId,
              fallbackSkillId: resolvedSkillId,
            );
          }
        }
      } catch (_) {
        // AI generation failure degrades safely to exhausted — never returns base.
      }
      return const RequestQuestionVariantResult(
        status: RequestQuestionVariantStatus.exhausted,
      );
    }
    return const RequestQuestionVariantResult(
      status: RequestQuestionVariantStatus.exhausted,
    );
  }

  @override
  Future<List<LessonQuestionVariantState>> getLessonVariantState(
    String lessonId,
  ) async {
    if (!SupabaseConfig.hasRemoteConfiguration) {
      return _fallbackRepo.getLessonVariantState(lessonId);
    }
    try {
      final client = Supabase.instance.client;
      if (client.auth.currentUser == null) {
        return const <LessonQuestionVariantState>[];
      }
      final raw = await client.rpc(
        'get_lesson_variant_state',
        params: {'p_lesson_id': lessonId},
      );
      if (raw is! List) return const <LessonQuestionVariantState>[];
      final states = <LessonQuestionVariantState>[];
      for (final item in raw) {
        if (item is! Map) continue;
        final row = Map<String, dynamic>.from(item);
        final baseId = row['baseQuestionId']?.toString() ?? '';
        final st = row['state']?.toString();
        if (baseId.isEmpty) continue;
        if (st == 'active_variant' && row['activeVariant'] is Map) {
          final parsed = _parseIssuedVariantPayload(
            Map<String, dynamic>.from(row['activeVariant'] as Map),
          );
          if (parsed.status == RequestQuestionVariantStatus.issued &&
              parsed.question != null &&
              parsed.variant != null) {
            states.add(
              LessonQuestionVariantState(
                baseQuestionId: baseId,
                state: LessonVariantStateKind.activeVariant,
                activeVariantQuestion: parsed.question,
                activeVariantMeta: parsed.variant,
              ),
            );
            continue;
          }
        }
        if (st == 'needs_variant') {
          states.add(
            LessonQuestionVariantState(
              baseQuestionId: baseId,
              state: LessonVariantStateKind.needsVariant,
            ),
          );
        } else if (st == 'mastered') {
          states.add(
            LessonQuestionVariantState(
              baseQuestionId: baseId,
              state: LessonVariantStateKind.mastered,
            ),
          );
        }
      }
      return states;
    } catch (_) {
      return const <LessonQuestionVariantState>[];
    }
  }

  static OnboardingGoal _parseGoal(Object? raw) {
    final value = raw?.toString().trim().toLowerCase();
    switch (value) {
      case 'examprep':
      case 'exam_prep':
      case 'exam-prep':
        return OnboardingGoal.examPrep;
      case 'skillsboost':
      case 'skills_boost':
      case 'skills-boost':
        return OnboardingGoal.skillsBoost;
      case 'mastery':
      default:
        return OnboardingGoal.mastery;
    }
  }

  static MasteryLevel _parseMasteryLevel(Object? raw) {
    switch (raw?.toString()) {
      case 'needs_remediation':
      case 'needsRemediation':
        return MasteryLevel.needsRemediation;
      case 'proficient':
        return MasteryLevel.proficient;
      case 'mastered':
        return MasteryLevel.mastered;
      default:
        return MasteryLevel.developing;
    }
  }

  static InitialLevel _parseInitialLevel(Object? raw) {
    final value = raw?.toString().trim().toLowerCase();
    switch (value) {
      case 'beginner':
        return InitialLevel.beginner;
      case 'advanced':
        return InitialLevel.advanced;
      case 'intermediate':
      default:
        return InitialLevel.intermediate;
    }
  }
}
