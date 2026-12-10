import 'dart:convert';

import 'package:supabase_flutter/supabase_flutter.dart';
import '../../domain/repositories/i_learner_repository.dart';
import '../../domain/entities/learner_profile.dart';
import '../../core/l10n/uzbek_alphabet.dart';
import '../../domain/entities/placement_session.dart';
import '../../domain/entities/question.dart';
import '../../domain/entities/skill_score.dart';
import '../../domain/personalization/flashcard_srs_engine.dart';
import '../../domain/personalization/skill_scoring_engine.dart';
import '../../core/config/supabase_config.dart';
import '../../core/network/postgrest_pagination.dart';
import '../../core/storage/local_storage_service.dart';
import '../../core/utils/attempt_uuid.dart';
import 'in_memory_learner_repository.dart';
import 'supabase_course_repository.dart';

class SupabaseLearnerRepository extends ILearnerRepository
    with LearnerProfileCacheCapable {
  static const _profileColumns =
      'id, first_name, last_name, display_name, email, avatar_url, username, role';
  static final RegExp _httpsAvatarRegex = RegExp(
    r'^https://[^\s<>"]+$',
    caseSensitive: false,
  );

  static String _safeString(Object? raw, [String fallback = '']) =>
      raw is String ? raw : (raw?.toString() ?? fallback);

  static String? _nullableString(Object? raw) => raw is String ? raw : null;

  static int _safeInt(Object? raw, [int fallback = 0]) =>
      raw is num && raw.isFinite ? raw.toInt() : fallback;

  static String _tashkentToday() => DateTime.now()
      .toUtc()
      .add(const Duration(hours: 5))
      .toIso8601String()
      .split('T')
      .first;

  static String _tashkentYesterday() => DateTime.now()
      .toUtc()
      .add(const Duration(hours: 5))
      .subtract(const Duration(days: 1))
      .toIso8601String()
      .split('T')
      .first;

  static String? _sanitizeAvatarUrl(Object? raw) {
    if (raw is! String) return null;
    final trimmed = raw.trim();
    if (trimmed.isEmpty) return null;
    if (trimmed.length <= 2048 && _httpsAvatarRegex.hasMatch(trimmed)) {
      return trimmed;
    }
    return null;
  }

  static const Object _rpcErrorSentinel = Object();

  final InMemoryLearnerRepository _fallbackRepo;
  final SupabaseClient? _clientOverride;
  Future<void> _srsWriteChain = Future<void>.value();
  Future<LearnerProfile>? _inFlightProfile;
  LearnerProfile? _cachedProfile;
  String? _lastDeltaIdempotencyKey;
  int _sessionEpoch = 0;
  int _cacheEpoch = 0;
  String? _activeUserId;

  SupabaseLearnerRepository({
    LocalStorageService? storage,
    SupabaseClient? client,
  }) : _fallbackRepo = InMemoryLearnerRepository(storage: storage),
       _clientOverride = client;

  LocalStorageService get _storage => _fallbackRepo.storage;

  SupabaseClient? get _syncClient => _clientOverride ?? SupabaseConfig.client;

  void _syncActiveUser(String userId) {
    if (_activeUserId != null && _activeUserId != userId) {
      _sessionEpoch++;
      _invalidateProfileCache();
    } else if (_cachedProfile != null && _cachedProfile!.id != userId) {
      _invalidateProfileCache();
    }
    _activeUserId = userId;
  }

  void _invalidateProfileCache() {
    _cacheEpoch++;
    _inFlightProfile = null;
    _cachedProfile = null;
    _lastDeltaIdempotencyKey = null;
  }

  Future<SupabaseClient> _requireClientAsync() async =>
      _clientOverride ??
      await SupabaseConfig.requireClientAsync(storage: _storage);

  @override
  bool get supportsNodeCompletion => SupabaseConfig.isDemoModeActive;

  @override
  bool get supportsServerPlacementPersistence =>
      !SupabaseConfig.isDemoModeActive;

  @override
  bool get supportsPlacementSessions => !SupabaseConfig.isDemoModeActive;

  @override
  LearnerProfile? get cachedProfile {
    if (SupabaseConfig.isDemoModeActive) return null;
    final cached = _cachedProfile;
    if (cached == null) return null;
    final liveClient = _syncClient;
    if (liveClient != null) {
      final liveUserId = liveClient.auth.currentUser?.id;
      if (liveUserId == null || liveUserId != cached.id) {
        _invalidateProfileCache();
        return null;
      }
    } else if (_activeUserId != null && _activeUserId != cached.id) {
      _invalidateProfileCache();
      return null;
    }
    return cached;
  }

  @override
  LearnerProfile? applyAnswerAttemptDelta({
    required String courseId,
    required String skillId,
    int? newSkillScore,
    int xpAwarded = 0,
    int? totalXp,
    int? totalAttempts,
    int? effectiveAttemptCount,
    int? streakDays,
    String? lastActiveDate,
    bool alreadyProcessed = false,
    String? idempotencyKey,
  }) {
    final prev = cachedProfile;
    if (prev == null || SupabaseConfig.isDemoModeActive) {
      _cacheEpoch++;
      _inFlightProfile = null;
      return null;
    }
    final cleanKey = idempotencyKey?.trim() ?? '';
    if (cleanKey.isNotEmpty && cleanKey == _lastDeltaIdempotencyKey) {
      return prev;
    }
    _cacheEpoch++;
    _inFlightProfile = null;
    var nextScoresByCourse = prev.scoresByCourse;
    if (newSkillScore != null) {
      final clamped = newSkillScore.clamp(0, 100);
      final prevCourseScores = Map<String, SkillScore>.from(
        prev.scoresByCourse[courseId] ?? const {},
      );
      final prevSkill = prevCourseScores[skillId];
      final prevAttempts = prevSkill?.attemptCount ?? 0;
      final nextAttempts =
          (effectiveAttemptCount != null && effectiveAttemptCount > 0)
          ? effectiveAttemptCount
          : (totalAttempts != null && totalAttempts > 0)
          ? (totalAttempts > prevAttempts ? totalAttempts : prevAttempts)
          : alreadyProcessed
          ? (prevAttempts < 1 ? 1 : prevAttempts)
          : prevAttempts + 1;
      prevCourseScores[skillId] = SkillScore(
        skillId: skillId,
        courseId: courseId,
        score: clamped,
        lastUpdated: DateTime.now().millisecondsSinceEpoch,
        masteryLevel: SkillScoringEngine.getMasteryLevel(
          clamped,
          attemptCount: nextAttempts,
        ),
        isWeakestFocus: false,
        attemptCount: nextAttempts,
        confidence: SkillScoringEngine.computeConfidence(nextAttempts),
      );
      final sortedSkillIds = prevCourseScores.keys.toList()..sort();
      var minScore = 101;
      String? weakestId;
      for (final sid in sortedSkillIds) {
        final s = prevCourseScores[sid]!.score;
        if (s < minScore) {
          minScore = s;
          weakestId = sid;
        }
      }
      final recomputedCourseScores = <String, SkillScore>{
        for (final entry in prevCourseScores.entries)
          entry.key: SkillScore(
            skillId: entry.value.skillId,
            courseId: entry.value.courseId,
            score: entry.value.score,
            lastUpdated: entry.value.lastUpdated,
            masteryLevel: entry.value.masteryLevel,
            isWeakestFocus: minScore < 80 && entry.key == weakestId,
            attemptCount: entry.value.attemptCount,
            confidence: entry.value.confidence,
          ),
      };
      nextScoresByCourse = {
        ...prev.scoresByCourse,
        courseId: recomputedCourseScores,
      };
    }
    final nextXp =
        totalXp ?? (alreadyProcessed ? prev.xp : (prev.xp + xpAwarded));
    final today = _tashkentToday();
    final yesterday = _tashkentYesterday();
    final prevLast = prev.lastActiveDate.trim().split('T').first;
    final nextStreak = (streakDays != null && streakDays >= 0)
        ? streakDays
        : alreadyProcessed
        ? prev.streakDays
        : prevLast == today
        ? (prev.streakDays < 1 ? 1 : prev.streakDays)
        : prevLast == yesterday
        ? prev.streakDays + 1
        : 1;
    final nextLastDate =
        (lastActiveDate != null && lastActiveDate.trim().isNotEmpty)
        ? lastActiveDate.trim().split('T').first
        : alreadyProcessed
        ? prev.lastActiveDate
        : today;
    _cachedProfile = prev.copyWith(
      xp: nextXp,
      streakDays: nextStreak,
      lastActiveDate: nextLastDate,
      scoresByCourse: nextScoresByCourse,
    );
    if (cleanKey.isNotEmpty) {
      _lastDeltaIdempotencyKey = cleanKey;
    }
    return _cachedProfile;
  }

  @override
  Future<PlacementSession> advancePlacement(
    String courseId, {
    String? sessionId,
    String? questionId,
    int? selectedIndex,
    bool restart = false,
  }) async {
    final client = await _requireClientAsync();
    if (client.auth.currentUser == null) {
      throw StateError('Autentifikatsiyadan o‘tilmagan.');
    }
    final Object? rawData = await client.rpc<Object?>(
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
    );
    if (rawData is! Map) {
      throw const FormatException('Malformed advance_placement response.');
    }
    final data = Map<String, dynamic>.from(rawData);
    final rawQuestion = data['question'];
    final question = rawQuestion is Map
        ? Map<String, dynamic>.from(rawQuestion)
        : null;
    final rawResult = data['result'];
    final result = rawResult is Map
        ? Map<String, dynamic>.from(rawResult)
        : null;
    if (result != null) {
      _invalidateProfileCache();
    }
    Map<String, SkillScore>? parsedResultSkills;
    if (result != null && result['skill_scores'] is Map) {
      parsedResultSkills = _parseSkillScoreMap(
        courseId,
        result['skill_scores'] as Map<Object?, Object?>,
      );
    }
    final rawAnswers = result != null && result['answers'] is List
        ? result['answers'] as List<Object?>
        : const <Object?>[];
    return PlacementSession(
      id: _safeString(data['session_id']),
      questionNumber: _safeInt(data['question_number'], 1),
      totalQuestions: _safeInt(data['total_questions'], 8),
      question: question == null
          ? null
          : SupabaseCourseRepository.questionFromRow(question),
      result: result == null
          ? null
          : CompletedPlacement(
              attemptId: _safeString(result['attempt_id']),
              weakestSkillId: _nullableString(result['weakest_skill_id']) ?? '',
              overallScore: (result['score'] as num?)?.toInt(),
              placementCefr: _nullableString(result['placement_cefr']),
              assessedCefr: _nullableString(result['assessed_cefr']),
              unlockedCefrFloor: _nullableString(result['unlocked_cefr_floor']),
              skillScores: parsedResultSkills,
              completedAt:
                  DateTime.tryParse(_safeString(result['completed_at'])) ??
                  DateTime.now(),
              review: rawAnswers
                  .whereType<Map<Object?, Object?>>()
                  .map((answer) {
                    final row = Map<String, dynamic>.from(answer);
                    return PlacementReview(
                      submission: QuestionAnswerSubmission(
                        questionId: _safeString(row['question_id']),
                        selectedIndex: _safeInt(row['selected_index']),
                        isCorrect: row['is_correct'] == true,
                        timeSpentSeconds: _safeInt(row['time_spent_seconds']),
                      ),
                      question: updatedCourseText(
                        _safeString(row['question_text']),
                        courseId,
                      ),
                      questionRu: _nullableString(row['question_text_ru']),
                      selected: updatedCourseText(
                        _safeString(row['selected_option']),
                        courseId,
                      ),
                      selectedRu: _nullableString(row['selected_option_ru']),
                      correct: updatedCourseText(
                        _safeString(row['correct_option']),
                        courseId,
                      ),
                      correctRu: _nullableString(row['correct_option_ru']),
                      explanation: updatedCourseText(
                        _nullableString(row['explanation']) ?? '',
                        courseId,
                      ),
                      explanationRu: _nullableString(row['explanation_ru']),
                    );
                  })
                  .toList(growable: false),
            ),
      wasReset: data['reset'] == true,
      canRetake: data['can_retake'] == true,
    );
  }

  @override
  bool get supportsServerReinforcementPersistence =>
      !SupabaseConfig.isDemoModeActive;

  @override
  Future<LearnerProfile> getCurrentProfile() async {
    return getProfile();
  }

  @override
  Future<LearnerProfile> getProfile() async {
    if (SupabaseConfig.isDemoModeActive) {
      return _fallbackRepo.getProfile();
    }
    final activeLoad = _inFlightProfile;
    if (activeLoad != null) {
      return activeLoad;
    }
    final loadFuture = _fetchProfileFromServer();
    _inFlightProfile = loadFuture;
    try {
      return await loadFuture;
    } finally {
      if (identical(_inFlightProfile, loadFuture)) {
        _inFlightProfile = null;
      }
    }
  }

  Future<LearnerProfile> _fetchProfileFromServer() async {
    try {
      final initialSessionEpoch = _sessionEpoch;
      final client = await _requireClientAsync();
      final user = client.auth.currentUser;
      if (user == null) {
        throw Exception('Autentifikatsiyadan ötilmagan.');
      }
      _syncActiveUser(user.id);
      final expectedSessionEpoch = _sessionEpoch;
      final expectedCacheEpoch = _cacheEpoch;
      final expectedUserId = user.id;
      if (expectedSessionEpoch != initialSessionEpoch &&
          _activeUserId != expectedUserId) {
        throw StateError('Faol sessiya o‘zgargan. Qayta kiring.');
      }

      // Fetch user profile from public.profiles table
      var userProfile = await client
          .from('profiles')
          .select(_profileColumns)
          .eq('id', user.id)
          .maybeSingle();

      if (userProfile == null ||
          userProfile['first_name'] == null ||
          userProfile['first_name'] == 'Foydalanuvchi') {
        final metaFirst = (_nullableString(user.userMetadata?['first_name']) ?? '')
            .trim();
        final metaLast = (_nullableString(user.userMetadata?['last_name']) ?? '')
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

        final editableProfile = <String, dynamic>{
          'first_name': resolvedFirst,
          'last_name': resolvedLast,
          'display_name': resolvedDisplay,
          'avatar_url': _sanitizeAvatarUrl(user.userMetadata?['avatar_url']),
          'updated_at': DateTime.now().toIso8601String(),
        };
        if (userProfile != null) {
          await client
              .from('profiles')
              .update(editableProfile)
              .eq('id', user.id);
        } else {
          await client
              .from('profiles')
              .upsert(
                {'id': user.id, 'email': user.email ?? '', ...editableProfile},
                onConflict: 'id',
                ignoreDuplicates: true,
              );
        }
        // A signup trigger or concurrent reader may have provisioned the row.
        // Read back the winner instead of manufacturing a local profile.
        userProfile = await client
            .from('profiles')
            .select(_profileColumns)
            .eq('id', user.id)
            .single();
      }

      // Execute independent learner queries concurrently and paginate multi-row
      // tables past PostgREST max_rows = 1000 (`FIX-P1-37` + `FIX-P1-42`).
      final learnerFuture = client
          .from('learner_profiles')
          .select()
          .eq('user_id', user.id)
          .maybeSingle();
      final gamifyFuture = client
          .from('gamification_profiles')
          .select()
          .eq('user_id', user.id)
          .maybeSingle();
      final scoresFuture = fetchAllPostgrestPages(
        (from, to) => client
            .from('learner_skill_scores')
            .select()
            .eq('user_id', user.id)
            .order('id')
            .range(from, to),
      );
      final progressFuture = fetchAllPostgrestPages(
        (from, to) => client
            .from('lesson_progress')
            .select('lesson_id')
            .eq('user_id', user.id)
            .eq('status', 'completed')
            .order('lesson_id')
            .range(from, to),
      );
      final reinfFuture = fetchAllPostgrestPages(
        (from, to) => client
            .from('reinforcement_attempts')
            .select('reinforcement_node_id')
            .eq('user_id', user.id)
            .eq('is_correct', true)
            .order('id')
            .range(from, to),
      );
      final completedNodesRpcFuture = client
          .rpc<Object?>('get_completed_roadmap_node_ids')
          .then<Object?>(
            (val) => val,
            onError: (Object _) => _rpcErrorSentinel,
          );

      final parallelResults = await Future.wait<Object?>([
        learnerFuture,
        gamifyFuture,
        scoresFuture,
        progressFuture,
        reinfFuture,
        completedNodesRpcFuture,
      ]);
      if (_sessionEpoch != expectedSessionEpoch ||
          client.auth.currentUser?.id != expectedUserId) {
        throw StateError('Faol sessiya o‘zgargan. Qayta kiring.');
      }

      final learnerData = parallelResults[0] is Map
          ? Map<String, dynamic>.from(parallelResults[0] as Map<Object?, Object?>)
          : null;
      final gamifyData = parallelResults[1] is Map
          ? Map<String, dynamic>.from(parallelResults[1] as Map<Object?, Object?>)
          : null;
      final scoreRows = parallelResults[2] as List<Map<String, dynamic>>;
      final progressRows = parallelResults[3] as List<Map<String, dynamic>>;
      final reinfRows = parallelResults[4] as List<Map<String, dynamic>>;
      final completedNodesRpc = parallelResults[5];

      final Map<String, Map<String, SkillScore>> scoresByCourse = {};
      for (final row in scoreRows) {
        final courseId = _safeString(row['course_id']);
        final skillId = _safeString(row['skill_id']);
        if (courseId.isEmpty || skillId.isEmpty) continue;
        final attemptCount = (row['attempt_count'] as num?)?.toInt();
        final confidence = _parseConfidence(
          row['confidence'],
          attemptCount: attemptCount,
        );
        scoresByCourse[courseId] ??= {};
        scoresByCourse[courseId]![skillId] = SkillScore(
          skillId: skillId,
          courseId: courseId,
          score: _safeInt(row['score']),
          lastUpdated:
              DateTime.tryParse(
                _safeString(row['last_updated']),
              )?.millisecondsSinceEpoch ??
              0,
          masteryLevel: _parseMasteryLevel(row['mastery_level']),
          isWeakestFocus: row['is_weakest_focus'] == true,
          attemptCount: attemptCount,
          confidence: confidence,
        );
      }

      final completedLessonIds = progressRows
          .map((e) => _safeString(e['lesson_id']))
          .where((id) => id.isNotEmpty)
          .toList();

      var completedNodeIds = List<String>.from(completedLessonIds);
      if (completedLessonIds.isNotEmpty) {
        final rpcSucceeded =
            !identical(completedNodesRpc, _rpcErrorSentinel) &&
            completedNodesRpc is List;
        final rpcNodeIds = rpcSucceeded
            ? completedNodesRpc
                  .map((entry) {
                    if (entry is String) return entry.trim();
                    if (entry is Map) {
                      return _safeString(entry['node_id'] ?? entry['id']).trim();
                    }
                    return '';
                  })
                  .where((id) => id.isNotEmpty)
                  .toList()
            : const <String>[];
        if (rpcSucceeded &&
            (rpcNodeIds.isNotEmpty || completedLessonIds.length < 1000)) {
          completedNodeIds = [
            ...<String>{
              ...completedNodeIds,
              ...rpcNodeIds,
            },
          ];
        } else {
          final completedLessonSet = completedLessonIds.toSet();
          final allNodeRows = await fetchAllPostgrestPages(
            (from, to) => client
                .from('roadmap_nodes')
                .select('id, target_lesson_id')
                .eq('is_active', true)
                .eq('is_archived', false)
                .order('id')
                .range(from, to),
          );
          completedNodeIds = [
            ...<String>{
              ...completedNodeIds,
              ...allNodeRows
                  .where(
                    (row) =>
                        row['is_archived'] != true &&
                        completedLessonSet.contains(
                          _safeString(row['target_lesson_id']),
                        ),
                  )
                  .map((row) => _safeString(row['id']))
                  .where((id) => id.isNotEmpty),
            },
          ];
        }
      }

      final completedReinfIds = reinfRows
          .map((e) => _safeString(e['reinforcement_node_id']))
          .where((id) => id.isNotEmpty)
          .toList();

      final firstName =
          (_nullableString(userProfile['first_name']) ??
                  _nullableString(user.userMetadata?['first_name']) ??
                  (user.email != null
                      ? user.email!.split('@').first
                      : 'Foydalanuvçi'))
              .trim();
      final lastName =
          (_nullableString(userProfile['last_name']) ??
                  _nullableString(user.userMetadata?['last_name']) ??
                  '')
              .trim();
      final rawDisplayName =
          (_nullableString(userProfile['display_name']) ??
                  _nullableString(user.userMetadata?['display_name']) ??
                  '')
              .trim();
      final resolvedName = rawDisplayName.isNotEmpty
          ? rawDisplayName
          : (lastName.isNotEmpty ? '$firstName $lastName' : firstName);
      final rawRole = (_nullableString(userProfile['role']) ?? 'student')
          .trim()
          .toLowerCase();
      final resolvedRole = rawRole == 'admin' ? 'admin' : 'student';

      final rawPlacementScoreMap = learnerData?['placement_score_by_course'];
      final placementScoreByCourse = <String, int>{
        if (rawPlacementScoreMap is Map)
          for (final entry in rawPlacementScoreMap.entries)
            if (entry.key is String && entry.value is num)
              entry.key as String: (entry.value as num).toInt(),
      };
      final rawPlacementCefrMap = learnerData?['placement_cefr_by_course'];
      final placementCefrByCourse = <String, String>{
        if (rawPlacementCefrMap is Map)
          for (final entry in rawPlacementCefrMap.entries)
            if (entry.key is String &&
                entry.value is String &&
                (entry.value as String).trim().isNotEmpty)
              entry.key as String: (entry.value as String).trim(),
      };
      final placementSkillScoresByCourse = <String, Map<String, SkillScore>>{};
      final rawPlacementSkills =
          learnerData?['placement_skill_scores_by_course'];
      if (rawPlacementSkills is Map) {
        for (final entry in rawPlacementSkills.entries) {
          if (entry.key is String && entry.value is Map) {
            final parsed = _parseSkillScoreMap(
              entry.key as String,
              entry.value as Map<Object?, Object?>,
            );
            if (parsed.isNotEmpty) {
              placementSkillScoresByCourse[entry.key as String] = parsed;
            }
          }
        }
      }

      final remoteSrs = _parseFlashcardSrsMap(
        learnerData?['flashcard_srs_by_course'],
      );
      final localSrs = await _readUserFlashcardSrs(user.id);
      if (_sessionEpoch != expectedSessionEpoch ||
          client.auth.currentUser?.id != expectedUserId) {
        throw StateError('Faol sessiya özgargan. Qayta kiring.');
      }
      final mergedSrs = FlashcardSrsEngine.mergeByCourse(remoteSrs, localSrs);
      if (_cacheEpoch == expectedCacheEpoch && mergedSrs.isNotEmpty) {
        await _writeUserFlashcardSrs(user.id, mergedSrs);
      }

      final rawCourseLevels = learnerData?['course_levels'];
      final rawLearningPlans = learnerData?['course_learning_plans'];
      final courseLearningPlans = <String, CourseLearningPlan>{};
      if (rawLearningPlans is Map) {
        for (final entry in rawLearningPlans.entries) {
          if (entry.key is String) {
            final parsedPlan = CourseLearningPlan.tryFromJson(entry.value);
            if (parsedPlan != null) {
              courseLearningPlans[entry.key as String] = parsedPlan;
            }
          }
        }
      }
      final rawLastActivityDate = _nullableString(
        gamifyData?['last_activity_date'],
      );
      final rawStreakDays = _safeInt(gamifyData?['streak_days']);
      final effectiveStreakDays =
          (rawLastActivityDate != null &&
              rawLastActivityDate.length >= 10 &&
              rawLastActivityDate
                      .substring(0, 10)
                      .compareTo(_tashkentYesterday()) <
                  0)
          ? 0
          : rawStreakDays;
      final rawAvatarUrl = _nullableString(userProfile['avatar_url'])?.trim();
      final safeAvatarUrl =
          rawAvatarUrl != null && _httpsAvatarRegex.hasMatch(rawAvatarUrl)
          ? rawAvatarUrl
          : null;

      final builtProfile = LearnerProfile(
        id: user.id,
        name: resolvedName,
        firstName: firstName,
        lastName: lastName,
        username: _nullableString(userProfile['username']),
        avatarUrl: safeAvatarUrl,
        role: resolvedRole,
        selectedCourseId:
            (_nullableString(learnerData?['selected_course_id']) ?? '').trim(),
        goal: _parseGoal(learnerData?['goal']),
        dailyMinutes: _safeInt(learnerData?['daily_minutes'], 15),
        initialLevel: _parseInitialLevel(learnerData?['initial_level']),
        courseLevels: {
          if (rawCourseLevels is Map)
            for (final entry in rawCourseLevels.entries)
              if (entry.key is String &&
                  InitialLevel.values.any((level) => level.name == entry.value))
                entry.key as String: _parseInitialLevel(entry.value),
        },
        courseLearningPlans: courseLearningPlans,
        xp: _safeInt(gamifyData?['xp']),
        streakDays: effectiveStreakDays,
        lastActiveDate: rawLastActivityDate ?? _tashkentToday(),
        scoresByCourse: scoresByCourse,
        placementScoreByCourse: placementScoreByCourse,
        placementCefrByCourse: placementCefrByCourse,
        placementSkillScoresByCourse: placementSkillScoresByCourse,
        flashcardSrsByCourse: mergedSrs,
        completedLessonIds: completedLessonIds,
        completedNodeIds: completedNodeIds,
        completedReinforcementIds: completedReinfIds,
        createdAt: DateTime.now().millisecondsSinceEpoch,
      );
      if (_sessionEpoch != expectedSessionEpoch ||
          client.auth.currentUser?.id != expectedUserId) {
        throw StateError('Faol sessiya o‘zgargan. Qayta kiring.');
      }
      if (_cacheEpoch != expectedCacheEpoch) {
        final newer = cachedProfile;
        return (newer != null && newer.id == expectedUserId)
            ? newer
            : builtProfile;
      }
      _cachedProfile = builtProfile;
      _lastDeltaIdempotencyKey = null;
      return builtProfile;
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
    if (SupabaseConfig.isDemoModeActive) {
      return _fallbackRepo.saveCourseLearningPlan(
        courseId: courseId,
        goal: goal,
        dailyMinutes: dailyMinutes,
        initialLevel: initialLevel,
      );
    }
    final client = await _requireClientAsync();
    if (client.auth.currentUser == null) {
      throw StateError('Autentifikatsiyadan o‘tilmagan.');
    }
    await client.rpc<Object?>(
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
    _invalidateProfileCache();
    return getProfile();
  }

  @override
  Future<LearnerProfile> updateProfile(
    LearnerProfile updated, {
    Set<LearnerProfileField>? fields,
  }) async {
    if (SupabaseConfig.isDemoModeActive) {
      return _fallbackRepo.updateProfile(updated, fields: fields);
    }
    final client = await _requireClientAsync();
    final user = client.auth.currentUser;
    if (user == null || updated.id != user.id) {
      throw StateError('Faol sessiya özgargan. Qayta kiring.');
    }
    _syncActiveUser(user.id);
    final expectedSessionEpoch = _sessionEpoch;
    _invalidateProfileCache();
    final selected = fields ?? LearnerProfileField.values.toSet();
    final now = DateTime.now().toIso8601String();
    final personal =
        fields?.contains(LearnerProfileField.personalDetails) ?? false;
    if (personal ||
        selected.contains(LearnerProfileField.name) ||
        selected.contains(LearnerProfileField.firstName) ||
        selected.contains(LearnerProfileField.lastName)) {
      final hasExplicitParts =
          personal ||
          selected.contains(LearnerProfileField.firstName) ||
          selected.contains(LearnerProfileField.lastName);
      final trimmedName = updated.name.trim();
      final nameParts = trimmedName.isEmpty
          ? const <String>[]
          : trimmedName.split(RegExp(r'\s+'));
      final resolvedLast = hasExplicitParts
          ? updated.lastName.trim()
          : (nameParts.length > 1
                ? nameParts.sublist(1).join(' ')
                : '');
      final personalFirst =
          resolvedLast.isNotEmpty && trimmedName.endsWith(' $resolvedLast')
          ? trimmedName
                .substring(0, trimmedName.length - resolvedLast.length - 1)
                .trim()
          : trimmedName;
      final resolvedFirst = personal && personalFirst.isNotEmpty
          ? personalFirst
          : (hasExplicitParts
                ? (updated.firstName.trim().isNotEmpty
                      ? updated.firstName.trim()
                      : (nameParts.isNotEmpty ? nameParts.first : ''))
                : (nameParts.isNotEmpty
                      ? nameParts.first
                      : updated.firstName.trim()));
      final resolvedDisplay = personal
          ? updated.fullName
          : (trimmedName.isNotEmpty
                ? trimmedName
                : (resolvedLast.isNotEmpty
                      ? '$resolvedFirst $resolvedLast'
                      : resolvedFirst));
      final saved = await client
          .from('profiles')
          .update({
            'first_name': resolvedFirst,
            'last_name': resolvedLast,
            'display_name': resolvedDisplay,
            if (personal) 'username': updated.username,
            'updated_at': now,
          })
          .eq('id', user.id)
          .select('id')
          .maybeSingle();
      if (saved?['id'] != user.id) {
        throw StateError('Profile update affected no rows.');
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
      if (selected.contains(LearnerProfileField.courseLevels))
        'course_levels': {
          for (final entry in updated.courseLevels.entries)
            entry.key: entry.value.name,
        },
      if (selected.contains(LearnerProfileField.courseLearningPlans))
        'course_learning_plans': {
          for (final entry in updated.courseLearningPlans.entries)
            entry.key: entry.value.toJson(),
        },
      if (selected.contains(LearnerProfileField.flashcardSrsByCourse))
        'flashcard_srs_by_course': _serializeFlashcardSrsByCourse(
          updated.flashcardSrsByCourse,
        ),
    };
    if (preferences.isNotEmpty) {
      if (_sessionEpoch != expectedSessionEpoch ||
          client.auth.currentUser?.id != user.id) {
        throw StateError('Faol sessiya o‘zgargan. Qayta kiring.');
      }
      await client.from('learner_profiles').upsert({
        ...preferences,
        'user_id': user.id,
        'updated_at': now,
      });
    }
    if (_sessionEpoch != expectedSessionEpoch ||
        client.auth.currentUser?.id != user.id) {
      throw StateError('Faol sessiya özgargan. Qayta kiring.');
    }
    if (selected.contains(LearnerProfileField.flashcardSrsByCourse)) {
      await _writeUserFlashcardSrs(user.id, updated.flashcardSrsByCourse);
    }
    _invalidateProfileCache();
    return getProfile();
  }

  @override
  Future<LearnerProfile> recordFlashcardReview({
    required String courseId,
    required String cardId,
    required bool remembered,
  }) async {
    if (SupabaseConfig.isDemoModeActive) {
      return _fallbackRepo.recordFlashcardReview(
        courseId: courseId,
        cardId: cardId,
        remembered: remembered,
      );
    }
    final client = await _requireClientAsync();
    final initialUser = client.auth.currentUser;
    if (initialUser == null) {
      throw StateError('Autentifikatsiyadan o‘tilmagan.');
    }
    final expectedUserId = initialUser.id;
    _syncActiveUser(expectedUserId);
    final expectedSessionEpoch = _sessionEpoch;
    final next = _srsWriteChain
        .catchError((Object _) {})
        .then((_) async {
          final activeUser = client.auth.currentUser;
          if (_sessionEpoch != expectedSessionEpoch ||
              activeUser == null ||
              activeUser.id != expectedUserId) {
            throw StateError('Faol sessiya o‘zgargan. Qayta kiring.');
          }

          final warm = cachedProfile;
          final baseProfile = (warm != null && warm.id == expectedUserId)
              ? warm
              : await getProfile();
          if (_sessionEpoch != expectedSessionEpoch ||
              client.auth.currentUser?.id != expectedUserId ||
              baseProfile.id != expectedUserId) {
            throw StateError('Faol sessiya o‘zgargan. Qayta kiring.');
          }
          final localByCourse = await _readUserFlashcardSrs(expectedUserId);
          if (_sessionEpoch != expectedSessionEpoch ||
              client.auth.currentUser?.id != expectedUserId) {
            throw StateError('Faol sessiya o‘zgargan. Qayta kiring.');
          }
          final currentByCourse = FlashcardSrsEngine.mergeByCourse(
            baseProfile.flashcardSrsByCourse,
            localByCourse,
          );

          final currentCourseMap = Map<String, FlashcardSrsRecord>.from(
            currentByCourse[courseId] ?? const {},
          );
          final prev = currentCourseMap[cardId];
          final nowUtc = DateTime.now().toUtc();
          final nowIso = nowUtc.toIso8601String();
          final nextRecord = FlashcardSrsEngine.computeNext(
            prev,
            cardId: cardId,
            remembered: remembered,
            now: nowUtc,
          );
          currentCourseMap[cardId] = nextRecord;
          final nextByCourse =
              Map<String, Map<String, FlashcardSrsRecord>>.from(currentByCourse)
                ..[courseId] = currentCourseMap;

          final srsCacheEpoch = ++_cacheEpoch;
          _inFlightProfile = null;
          await client.from('learner_profiles').upsert({
            'user_id': expectedUserId,
            'flashcard_srs_by_course': _serializeFlashcardSrsByCourse(
              nextByCourse,
            ),
            'updated_at': nowIso,
          });
          if (_sessionEpoch != expectedSessionEpoch ||
              client.auth.currentUser?.id != expectedUserId) {
            throw StateError('Faol sessiya o‘zgargan. Qayta kiring.');
          }
          await _writeUserFlashcardSrs(expectedUserId, nextByCourse);
          if (_sessionEpoch != expectedSessionEpoch ||
              client.auth.currentUser?.id != expectedUserId) {
            throw StateError('Faol sessiya o‘zgargan. Qayta kiring.');
          }
          final currentCached = cachedProfile;
          if (currentCached != null && currentCached.id == expectedUserId) {
            final nextSrs = _cacheEpoch == srsCacheEpoch
                ? nextByCourse
                : FlashcardSrsEngine.mergeByCourse(
                    currentCached.flashcardSrsByCourse,
                    nextByCourse,
                  );
            final mergedProfile = currentCached.copyWith(
              flashcardSrsByCourse: nextSrs,
            );
            _cachedProfile = mergedProfile;
            return mergedProfile;
          }
          return baseProfile.copyWith(
            flashcardSrsByCourse: nextByCourse,
          );
        });
    _srsWriteChain = next.then<void>((_) {}, onError: (Object _) {});
    return next;
  }

  static Map<String, Map<String, FlashcardSrsRecord>> _parseFlashcardSrsMap(
    Object? raw,
  ) {
    if (raw is! Map) return const {};
    final result = <String, Map<String, FlashcardSrsRecord>>{};
    for (final courseEntry in raw.entries) {
      final courseId = courseEntry.key;
      final rawCards = courseEntry.value;
      if (courseId is String && rawCards is Map) {
        final cardsMap = <String, FlashcardSrsRecord>{};
        for (final cardEntry in rawCards.entries) {
          final cardId = cardEntry.key;
          final rawRecord = cardEntry.value;
          if (cardId is String && rawRecord is Map) {
            cardsMap[cardId] = FlashcardSrsRecord.fromJson(
              Map<String, dynamic>.from(rawRecord),
              fallbackCardId: cardId,
            );
          }
        }
        if (cardsMap.isNotEmpty) {
          result[courseId] = cardsMap;
        }
      }
    }
    return result;
  }

  static Map<String, Map<String, Map<String, dynamic>>>
  _serializeFlashcardSrsByCourse(
    Map<String, Map<String, FlashcardSrsRecord>> srsByCourse,
  ) {
    return <String, Map<String, Map<String, dynamic>>>{
      for (final courseEntry in srsByCourse.entries)
        courseEntry.key: {
          for (final cardEntry in courseEntry.value.entries)
            cardEntry.key: cardEntry.value
                .copyWith(
                  cardId: cardEntry.value.cardId.isEmpty
                      ? cardEntry.key
                      : cardEntry.value.cardId,
                )
                .toJson(),
        },
    };
  }

  Future<Map<String, Map<String, FlashcardSrsRecord>>> _readUserFlashcardSrs(
    String userId,
  ) async {
    final raw = await _storage.getUserFlashcardSrsJson(userId);
    if (raw == null || raw.trim().isEmpty) {
      return const {};
    }
    try {
      return _parseFlashcardSrsMap(jsonDecode(raw));
    } catch (_) {
      return const {};
    }
  }

  Future<void> _writeUserFlashcardSrs(
    String userId,
    Map<String, Map<String, FlashcardSrsRecord>> srsByCourse,
  ) async {
    final payload = _serializeFlashcardSrsByCourse(srsByCourse);
    await _storage.setUserFlashcardSrsJson(userId, jsonEncode(payload));
  }

  @override
  Future<void> saveSkillScores(
    String courseId,
    Map<String, SkillScore> scores,
  ) async {
    if (SupabaseConfig.isDemoModeActive) {
      return _fallbackRepo.saveSkillScores(courseId, scores);
    }
    try {
      final client = await _requireClientAsync();
      final user = client.auth.currentUser;
      if (user == null) {
        throw Exception('Autentifikatsiyadan ötilmagan.');
      }

      await client.rpc<Object?>(
        'recalculate_skill_scores',
        params: {'p_course_id': courseId},
      );
      _invalidateProfileCache();
    } catch (_) {
      rethrow;
    }
  }

  @override
  Future<String> savePlacementAttempt(PlacementAttemptData data) async {
    if (SupabaseConfig.isDemoModeActive) {
      return _fallbackRepo.savePlacementAttempt(data);
    }
    throw UnsupportedError('Use advance_placement session RPC in online mode');
  }

  @override
  Future<PlacementAnswerEvaluation> evaluatePlacementAnswer({
    required String courseId,
    required String questionId,
    required int selectedIndex,
  }) async {
    if (SupabaseConfig.isDemoModeActive) {
      return _fallbackRepo.evaluatePlacementAnswer(
        courseId: courseId,
        questionId: questionId,
        selectedIndex: selectedIndex,
      );
    }
    throw UnsupportedError('Use advance_placement session RPC in online mode');
  }

  @override
  Future<void> markLessonCompleted(String lessonId, {String? courseId}) async {
    if (lessonId.startsWith('lesson_ai_') ||
        lessonId.startsWith('lesson_fallback_')) {
      return;
    }
    if (SupabaseConfig.isDemoModeActive) {
      return _fallbackRepo.markLessonCompleted(lessonId, courseId: courseId);
    }
    try {
      final client = await _requireClientAsync();
      final user = client.auth.currentUser;
      if (user == null) {
        throw Exception('Autentifikatsiyadan ötilmagan.');
      }
      if (courseId == null || courseId.isEmpty) {
        throw ArgumentError('Darsni saqlaş uçun courseId talab qilinadi.');
      }

      final result = await client.rpc<Object?>(
        'complete_lesson',
        params: {'p_lesson_id': lessonId, 'p_course_id': courseId},
      );
      if (result is! Map || result['completed'] != true) {
        throw StateError('Dars yakuni serverda tasdiqlanmadi.');
      }
      _invalidateProfileCache();
    } catch (_) {
      rethrow;
    }
  }

  @override
  Future<void> markNodeCompleted(String nodeId, {String? courseId}) async {
    if (SupabaseConfig.isDemoModeActive) {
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
    if (SupabaseConfig.isDemoModeActive) {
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
    final client = await _requireClientAsync();
    final user = client.auth.currentUser;
    if (user == null) {
      throw Exception('Autentifikatsiyadan ötilmagan.');
    }

    // A signed-in completion must not fall back to demo state: that would make
    // the UI report success while the required remote row was not persisted.
    final result = await client.rpc<Object?>(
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

    _invalidateProfileCache();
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
    if (SupabaseConfig.isDemoModeActive) {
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
      final client = await _requireClientAsync();
      final user = client.auth.currentUser;
      if (user != null) {
        return await _submitServerAnswer(
          client: client,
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
    if (SupabaseConfig.isDemoModeActive) {
      return _fallbackRepo.submitAnswerAttempt(
        courseId: courseId,
        skillId: skillId,
        lessonId: lessonId,
        questionId: questionId,
        selectedIndex: selectedIndex,
        selectedAnswer: selectedAnswer,
      );
    }

    final client = await _requireClientAsync();
    final user = client.auth.currentUser;
    if (user == null) {
      throw Exception('Autentifikatsiyadan ötilmagan.');
    }
    try {
      return await _submitServerAnswer(
        client: client,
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

  @override
  Future<AnswerAttemptRecord> submitAIPracticeAttempt({
    required String itemId,
    required int selectedIndex,
    String courseId = '',
    String skillId = '',
    String lessonId = '',
    String selectedAnswer = '',
  }) async {
    if (SupabaseConfig.isDemoModeActive) {
      return _fallbackRepo.submitAIPracticeAttempt(
        itemId: itemId,
        selectedIndex: selectedIndex,
        courseId: courseId,
        skillId: skillId,
        lessonId: lessonId,
        selectedAnswer: selectedAnswer,
      );
    }
    final client = await _requireClientAsync();
    final user = client.auth.currentUser;
    if (user == null) {
      throw Exception('Autentifikatsiyadan o‘tilmagan.');
    }
    final result = await client.rpc<Object?>(
      'submit_ai_practice_attempt',
      params: {
        'p_item_id': itemId,
        'p_selected_index': selectedIndex,
      },
    );
    if (result is! Map || result['is_correct'] is! bool) {
      throw Exception('AI mashq javobini serverda tekshirib bo‘lmadi.');
    }
    return AnswerAttemptRecord(
      id: 'ai_pr_${DateTime.now().millisecondsSinceEpoch}',
      courseId: courseId,
      skillId: skillId,
      lessonId: lessonId,
      questionId: itemId,
      selectedIndex: selectedIndex,
      selectedAnswer: selectedAnswer,
      isCorrect: result['is_correct'] == true,
      timestamp: DateTime.now().millisecondsSinceEpoch,
      explanation: _nullableString(result['explanation']),
      xpAwarded: 0,
      alreadyProcessed: false,
    );
  }

  Future<AnswerAttemptRecord> _submitServerAnswer({
    required SupabaseClient client,
    required User user,
    required String courseId,
    required String skillId,
    required String lessonId,
    required String questionId,
    required int selectedIndex,
    required String selectedAnswer,
  }) async {
    if (selectedAnswer.length > 4000) {
      throw ArgumentError(
        'Javob matni uzunligi 4000 belgidan oshmasligi shart.',
      );
    }
    final explicitKey = ILearnerRepository.currentAttemptIdempotencyKey;
    if (explicitKey != null) {
      final trimmedKey = explicitKey.trim();
      if (trimmedKey.isEmpty || trimmedKey.length > 128) {
        throw ArgumentError(
          'Idempotency kaliti 1..128 belgi oralig‘ida bo‘lishi shart.',
        );
      }
    }

    final payloadSig = '$selectedIndex:$selectedAnswer';
    final existingPending = await _storage.getPendingAttempt(
      accountScope: user.id,
      courseId: courseId,
      lessonId: lessonId,
      questionId: questionId,
    );
    final managedBySession =
        existingPending?['managedBySession'] == true && explicitKey != null;
    final String requestKey;
    if (managedBySession) {
      requestKey = explicitKey.trim();
    } else if (existingPending != null &&
        existingPending['payloadSig'] == payloadSig &&
        existingPending['attemptId'] is String &&
        (existingPending['attemptId'] as String).trim().isNotEmpty) {
      requestKey = (existingPending['attemptId'] as String).trim();
    } else {
      requestKey = explicitKey != null
          ? explicitKey.trim()
          : generateAttemptUuidV4();
      await _storage.setPendingAttempt(
        accountScope: user.id,
        courseId: courseId,
        lessonId: lessonId,
        questionId: questionId,
        data: {
          'attemptId': requestKey,
          'payloadSig': payloadSig,
          'selectedIndex': selectedIndex,
          'updatedAt': DateTime.now().millisecondsSinceEpoch,
        },
      );
    }

    final rpcRes = await client.rpc<Object?>(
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
    if (!managedBySession) {
      await _storage.clearPendingAttempt(
        accountScope: user.id,
        courseId: courseId,
        lessonId: lessonId,
        questionId: questionId,
      );
    }
    String? correctOption;
    String? feedbackExplanation;
    if (data['is_correct'] == false) {
      try {
        final feedback = await client.rpc<Object?>('get_mistake_feedback', params: {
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
    final explanation = feedbackExplanation ?? _nullableString(data['explanation']);
    final parsedNewSkillScore = (data['new_skill_score'] as num?)?.toInt();
    final parsedXpAwarded = (data['xp_awarded'] as num?)?.toInt() ?? 0;
    final parsedTotalXp = (data['total_xp'] as num?)?.toInt();
    final parsedTotalAttempts = (data['total_attempts'] as num?)?.toInt();
    final parsedEffectiveAttempts =
        (data['effective_attempt_count'] as num?)?.toInt();
    final parsedStreakDays = (data['streak_days'] as num?)?.toInt();
    final parsedLastActivityDate = _nullableString(
      data['last_activity_date'],
    )?.trim();
    final parsedAlreadyProcessed = data['already_processed'] == true;
    applyAnswerAttemptDelta(
      courseId: courseId,
      skillId: skillId,
      newSkillScore: parsedNewSkillScore,
      xpAwarded: parsedXpAwarded,
      totalXp: parsedTotalXp,
      totalAttempts: parsedTotalAttempts,
      effectiveAttemptCount: parsedEffectiveAttempts,
      streakDays: parsedStreakDays,
      lastActiveDate: parsedLastActivityDate,
      alreadyProcessed: parsedAlreadyProcessed,
      idempotencyKey: requestKey,
    );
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
      explanation:
          explanation == null ? null : updatedCourseText(explanation, courseId),
      newSkillScore: parsedNewSkillScore,
      xpAwarded: parsedXpAwarded,
      totalXp: parsedTotalXp,
      totalAttempts: parsedTotalAttempts,
      effectiveAttemptCount: parsedEffectiveAttempts,
      streakDays: parsedStreakDays,
      lastActiveDate: parsedLastActivityDate,
      alreadyProcessed: parsedAlreadyProcessed,
      idempotencyKey: requestKey,
    );
  }

  @override
  Future<List<AnswerAttemptRecord>> getAnswerAttempts([int limit = 10]) async {
    if (SupabaseConfig.isDemoModeActive) {
      return _fallbackRepo.getAnswerAttempts(limit);
    }
    final client = await _requireClientAsync();
    final user = client.auth.currentUser;
    if (user == null) {
      throw Exception('Autentifikatsiyadan ötilmagan.');
    }

    final Object rows = await client
        .from('answer_attempts')
        .select(
          'id, user_id, course_id, skill_id, lesson_id, question_id, '
          'selected_index, selected_answer, is_correct, created_at',
        )
        .eq('user_id', user.id)
        .order('created_at', ascending: false)
        .limit(limit);
    if (rows is! List) return const <AnswerAttemptRecord>[];
    return rows
        .whereType<Map<Object?, Object?>>()
        .map<AnswerAttemptRecord>((raw) {
          final row = Map<String, dynamic>.from(raw);
          return AnswerAttemptRecord(
            id: _safeString(row['id']),
            courseId: _safeString(row['course_id']),
            skillId: _safeString(row['skill_id']),
            lessonId: _nullableString(row['lesson_id']) ?? 'general',
            questionId: _safeString(row['question_id']),
            selectedIndex: _safeInt(row['selected_index']),
            selectedAnswer: _nullableString(row['selected_answer']) ?? '',
            isCorrect: row['is_correct'] == true,
            timestamp:
                DateTime.tryParse(
                  _safeString(row['created_at']),
                )?.millisecondsSinceEpoch ??
                0,
          );
        })
        .toList(growable: false);
  }

  @override
  Future<List<DailyActivitySummary>> getDailyActivity([int days = 7]) async {
    if (SupabaseConfig.isDemoModeActive) {
      return _fallbackRepo.getDailyActivity(days);
    }
    try {
      final client = await _requireClientAsync();
      final user = client.auth.currentUser;
      if (user == null) {
        throw Exception('Autentifikatsiyadan ötilmagan.');
      }

      final todayTashkent = DateTime.now().toUtc().add(
        const Duration(hours: 5),
      );
      final since = todayTashkent
          .subtract(Duration(days: days - 1))
          .toIso8601String()
          .split('T')
          .first;

      final rows = await fetchAllPostgrestPages(
        (from, to) => client
            .from('daily_learning_stats')
            .select(
              'activity_date, active_seconds, xp_earned, lessons_completed, '
              'questions_answered, correct_answers, accuracy_percent',
            )
            .eq('user_id', user.id)
            .gte('activity_date', since)
            .order('activity_date', ascending: true)
            .range(from, to),
      );

      final byDate = <String, DailyActivitySummary>{};
      for (final row in rows) {
        final date = _safeString(row['activity_date']);
        if (date.isEmpty) continue;
        final qAns = _safeInt(row['questions_answered']);
        final cAns = _safeInt(row['correct_answers']);
        final acc = (row['accuracy_percent'] as num?)?.toInt() ??
            (qAns > 0 ? ((cAns * 100) / qAns).round() : 0);
        byDate[date] = DailyActivitySummary(
          date: date,
          activeMinutes: _safeInt(row['active_seconds']) ~/ 60,
          xpEarned: _safeInt(row['xp_earned']),
          lessonsCompleted: _safeInt(row['lessons_completed']),
          questionsAnswered: qAns,
          correctAnswers: cAns,
          accuracyPercent: acc,
        );
      }

      final result = <DailyActivitySummary>[];
      for (int i = days - 1; i >= 0; i--) {
        final dateStr = todayTashkent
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
  Future<void> recordSessionHeartbeat({
    required String sessionId,
    required String courseId,
    String? lessonId,
    required String platform,
  }) async {
    if (SupabaseConfig.isDemoModeActive) {
      return _fallbackRepo.recordSessionHeartbeat(
        sessionId: sessionId,
        courseId: courseId,
        lessonId: lessonId,
        platform: platform,
      );
    }
    final client = await _requireClientAsync();
    if (client.auth.currentUser == null) {
      throw StateError('Autentifikatsiyadan o‘tilmagan.');
    }
    final heartbeatRes = await client.rpc<Object?>(
      'record_session_heartbeat',
      params: {
        'p_session_id': sessionId,
        'p_course_id': courseId,
        'p_lesson_id': lessonId,
        'p_platform': platform,
      },
    );
    final addedSeconds = heartbeatRes is Map
        ? (heartbeatRes['added_active_seconds'] as num?)?.toInt()
        : null;
    if (addedSeconds == null || addedSeconds > 0) {
      final cached = _cachedProfile;
      final today = _tashkentToday();
      if (cached == null ||
          _inFlightProfile != null ||
          cached.streakDays < 1 ||
          cached.lastActiveDate.trim().split('T').first != today) {
        _invalidateProfileCache();
      }
    }
  }

  @override
  Future<bool> getLearningReminders() async {
    if (SupabaseConfig.isDemoModeActive) {
      return _fallbackRepo.getLearningReminders();
    }
    final client = await _requireClientAsync();
    final user = client.auth.currentUser;
    if (user == null) {
      throw StateError('Autentifikatsiyadan o‘tilmagan.');
    }
    final row = await client
        .from('user_preferences')
        .select('notifications_enabled')
        .eq('user_id', user.id)
        .maybeSingle();
    if (row == null) return true;
    final enabled = row['notifications_enabled'];
    return enabled is bool ? enabled : true;
  }

  @override
  Future<bool> setLearningReminders(bool enabled) async {
    if (SupabaseConfig.isDemoModeActive) {
      return _fallbackRepo.setLearningReminders(enabled);
    }
    final client = await _requireClientAsync();
    if (client.auth.currentUser == null) {
      throw StateError('Autentifikatsiyadan o‘tilmagan.');
    }
    final result = await client.rpc<Object?>(
      'set_learning_reminders',
      params: {'p_enabled': enabled},
    );
    if (result is! bool) {
      throw StateError('Eslatma sozlamasi saqlanmadi.');
    }
    return result;
  }

  @override
  Future<int> addXp(int amount, [String? actionIdempotencyKey]) async {
    if (SupabaseConfig.isDemoModeActive) {
      return _fallbackRepo.addXp(amount, actionIdempotencyKey);
    }
    try {
      final client = await _requireClientAsync();
      final user = client.auth.currentUser;
      if (user == null) {
        throw Exception('Autentifikatsiyadan ötilmagan.');
      }
      final result = await client.rpc<Object?>(
        'award_xp',
        params: {
          'p_amount': amount,
          'p_action_key':
              actionIdempotencyKey ??
              'xp_${DateTime.now().microsecondsSinceEpoch}',
        },
      );
      if (result is! Map) throw Exception('XP serverda saqlanmadi.');
      _invalidateProfileCache();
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

    if (SupabaseConfig.isDemoModeActive) {
      return _fallbackRepo.recordDailyActivity(dateStr);
    }
    try {
      final client = await _requireClientAsync();
      final user = client.auth.currentUser;
      if (user == null) {
        throw Exception('Autentifikatsiyadan ötilmagan.');
      }
      final result = await client.rpc<Object?>(
        'record_learning_activity',
        params: {'p_activity_date': today},
      );
      if (result is! Map) {
        throw Exception('Kunlik faollik serverda saqlanmadi.');
      }
      _invalidateProfileCache();
      return (result['streak_days'] as num?)?.toInt() ?? 0;
    } catch (_) {
      rethrow;
    }
  }

  @override
  Future<LearnerProfile> resetAll() async {
    if (SupabaseConfig.isDemoModeActive) {
      return _fallbackRepo.resetAll();
    }
    throw UnsupportedError(
      'Production learner reset is not supported by the server contract.',
    );
  }

  @override
  Future<void> clearLocalState() async {
    _sessionEpoch++;
    _activeUserId = null;
    _srsWriteChain = Future<void>.value();
    _invalidateProfileCache();
    await _fallbackRepo.resetAll();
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

  static ConfidenceLevel? _parseConfidence(Object? raw, {int? attemptCount}) {
    if (attemptCount != null) {
      return SkillScoringEngine.computeConfidence(attemptCount);
    }
    if (raw is num) {
      final numeric = raw.toDouble();
      if (numeric < 0.55) return ConfidenceLevel.low;
      if (numeric < 0.80) return ConfidenceLevel.medium;
      return ConfidenceLevel.high;
    }
    switch (raw?.toString()) {
      case 'low':
        return ConfidenceLevel.low;
      case 'medium':
        return ConfidenceLevel.medium;
      case 'high':
        return ConfidenceLevel.high;
      default:
        return null;
    }
  }

  static Map<String, SkillScore> _parseSkillScoreMap(
    String courseId,
    Map<dynamic, dynamic> rawMap,
  ) {
    final out = <String, SkillScore>{};
    for (final entry in rawMap.entries) {
      final skillId = entry.key;
      final val = entry.value;
      if (skillId is! String || val is! Map) continue;
      final scoreNum = val['score'];
      if (scoreNum is! num) continue;
      final clamped = scoreNum.toInt().clamp(0, 100);
      final attemptCount = (val['attemptCount'] as num?)?.toInt() ??
          (val['attempt_count'] as num?)?.toInt();
      final lastUpdatedRaw = val['lastUpdated'] ?? val['last_updated'];
      final lastUpdated = lastUpdatedRaw is num
          ? lastUpdatedRaw.toInt()
          : (lastUpdatedRaw is String
                ? (DateTime.tryParse(lastUpdatedRaw)?.millisecondsSinceEpoch ??
                      0)
                : 0);
      out[skillId] = SkillScore(
        skillId: skillId,
        courseId: courseId,
        score: clamped,
        lastUpdated: lastUpdated,
        masteryLevel: _parseMasteryLevel(val['masteryLevel'] ?? val['mastery_level']),
        isWeakestFocus:
            val['isWeakestFocus'] == true || val['is_weakest_focus'] == true,
        attemptCount: attemptCount,
        confidence: _parseConfidence(
          val['confidence'],
          attemptCount: attemptCount,
        ),
      );
    }
    return out;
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
