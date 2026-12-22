import 'dart:async';
import 'dart:convert';
import 'dart:math';

import '../../core/l10n/uzbek_alphabet.dart';
import '../../core/storage/local_storage_service.dart';
import '../../domain/assessment/tys_scoring.dart';
import '../../domain/entities/learner_profile.dart';
import '../../domain/entities/lesson.dart';
import '../../domain/entities/question.dart';
import '../../domain/entities/skill_score.dart';
import '../../domain/personalization/skill_scoring_engine.dart';
import '../../domain/repositories/i_learner_repository.dart';
import '../../domain/variants/content_hash.dart';
import '../../domain/variants/engine.dart';
import '../../domain/variants/pool.dart';
import '../../domain/variants/prng.dart';
import '../datasources/lessons_data.dart';
import '../datasources/questions_data.dart';
import '../datasources/roadmaps_data.dart';
import '../datasources/starter_lessons_data.dart';
import '../datasources/computer_literacy_curriculum.dart';
import '../datasources/physics_curriculum.dart';
import '../datasources/turkish_curriculum.dart';
import '../datasources/variant_bank_data.dart';
import '../datasources/variant_templates_data.dart';

class _DemoIssuedVariantRecord {
  final String issueId;
  final String lessonId;
  final String courseId;
  final String skillId;
  final String baseQuestionId;
  final String variantQuestionId;
  final String kind;
  final String? templateId;
  final int? generationSeed;
  final String contentHash;
  final int attemptNo;
  final String requestKey;
  String status; // 'active' | 'answered_correct' | 'answered_wrong'
  final Question question; // sanitized client copy
  final int correctIndex;
  final List<String> acceptedAnswers;
  final String explanation;
  final String? explanationRu;
  final String? wrongFeedback;
  final String? wrongFeedbackRu;
  final List<WordMatchPair> matchPairs;
  final List<String> orderedTokens;

  _DemoIssuedVariantRecord({
    required this.issueId,
    required this.lessonId,
    required this.courseId,
    required this.skillId,
    required this.baseQuestionId,
    required this.variantQuestionId,
    required this.kind,
    this.templateId,
    this.generationSeed,
    required this.contentHash,
    required this.attemptNo,
    required this.requestKey,
    required this.status,
    required this.question,
    required this.correctIndex,
    this.acceptedAnswers = const <String>[],
    required this.explanation,
    this.explanationRu,
    this.wrongFeedback,
    this.wrongFeedbackRu,
    this.matchPairs = const <WordMatchPair>[],
    this.orderedTokens = const <String>[],
  });

  Question toAuthoritativeQuestion() => Question(
    id: question.id,
    courseId: question.courseId,
    skillId: question.skillId,
    skillDomain: question.skillDomain,
    cefrLevel: question.cefrLevel,
    physicsTier: question.physicsTier,
    topic: question.topic,
    evaluationMode: question.evaluationMode,
    text: question.text,
    textRu: question.textRu,
    contextSnippet: question.contextSnippet,
    mode: question.mode,
    options: question.options,
    correctIndex: correctIndex,
    acceptedAnswers: acceptedAnswers,
    blankTemplate: question.blankTemplate,
    sentenceWithError: question.sentenceWithError,
    dialogueContext: question.dialogueContext,
    matchPairs: matchPairs.isNotEmpty ? matchPairs : question.matchPairs,
    orderedTokens: orderedTokens.isNotEmpty
        ? orderedTokens
        : question.orderedTokens,
    difficulty: question.difficulty,
    explanation: explanation,
    explanationRu: explanationRu,
    wrongFeedback: wrongFeedback,
    wrongFeedbackRu: wrongFeedbackRu,
    formulaLatex: question.formulaLatex,
  );

  Map<String, dynamic> toJson() => {
    'issueId': issueId,
    'lessonId': lessonId,
    'courseId': courseId,
    'skillId': skillId,
    'baseQuestionId': baseQuestionId,
    'variantQuestionId': variantQuestionId,
    'kind': kind,
    'templateId': templateId,
    'generationSeed': generationSeed,
    'contentHash': contentHash,
    'attemptNo': attemptNo,
    'requestKey': requestKey,
    'status': status,
    'question': {
      'id': question.id,
      'courseId': question.courseId,
      'skillId': question.skillId,
      'skillDomain': question.skillDomain,
      'cefrLevel': question.cefrLevel,
      'physicsTier': question.physicsTier,
      'topic': question.topic,
      'text': question.text,
      'textRu': question.textRu,
      'contextSnippet': question.contextSnippet,
      'mode': question.mode.name,
      'options': question.options,
      'blankTemplate': question.blankTemplate,
      'sentenceWithError': question.sentenceWithError,
      'dialogueContext': question.dialogueContext,
      'matchPairs': question.matchPairs.map((p) => p.toJson()).toList(),
      'orderedTokens': question.orderedTokens,
      'difficulty': question.difficulty.name,
      'formulaLatex': question.formulaLatex,
    },
    'privateKey': {
      'correctIndex': correctIndex,
      'acceptedAnswers': acceptedAnswers,
      'explanation': explanation,
      'explanationRu': explanationRu,
      'wrongFeedback': wrongFeedback,
      'wrongFeedbackRu': wrongFeedbackRu,
      'matchPairs': matchPairs.map((p) => p.toJson()).toList(),
      'orderedTokens': orderedTokens,
    },
  };

  static _DemoIssuedVariantRecord? fromJson(dynamic raw) {
    if (raw is! Map) return null;
    final m = Map<String, dynamic>.from(raw);
    final qRaw = m['question'];
    final pkRaw = m['privateKey'];
    if (qRaw is! Map || pkRaw is! Map) return null;
    final qm = Map<String, dynamic>.from(qRaw);
    final pk = Map<String, dynamic>.from(pkRaw);
    final id = qm['id'] as String?;
    final baseId = m['baseQuestionId'] as String?;
    final varId = m['variantQuestionId'] as String?;
    if (id == null || baseId == null || varId == null) return null;

    final modeName = qm['mode'] as String?;
    final mode =
        QuestionMode.values.where((v) => v.name == modeName).firstOrNull ??
        QuestionMode.multipleChoice;
    final diffName = qm['difficulty'] as String?;
    final diff =
        QuestionDifficulty.values.where((v) => v.name == diffName).firstOrNull ??
        QuestionDifficulty.medium;
    List<WordMatchPair> parsePairs(dynamic val) => val is List
        ? val
              .whereType<Map>()
              .map((p) => WordMatchPair.fromJson(Map<String, dynamic>.from(p)))
              .toList(growable: false)
        : const <WordMatchPair>[];
    List<String> parseStrings(dynamic val) =>
        val is List ? val.whereType<String>().toList(growable: false) : const [];

    final q = Question(
      id: id,
      courseId: qm['courseId'] as String? ?? (m['courseId'] as String? ?? ''),
      skillId: qm['skillId'] as String? ?? (m['skillId'] as String? ?? ''),
      skillDomain: qm['skillDomain'] as String?,
      cefrLevel: qm['cefrLevel'] as String?,
      physicsTier: qm['physicsTier'] as String?,
      topic: qm['topic'] as String?,
      text: qm['text'] as String? ?? '',
      textRu: qm['textRu'] as String?,
      contextSnippet: qm['contextSnippet'] as String?,
      mode: mode,
      options: parseStrings(qm['options']),
      correctIndex: -1,
      acceptedAnswers: const <String>[],
      blankTemplate: qm['blankTemplate'] as String?,
      sentenceWithError: qm['sentenceWithError'] as String?,
      dialogueContext: parseStrings(qm['dialogueContext']),
      matchPairs: parsePairs(qm['matchPairs']),
      orderedTokens: parseStrings(qm['orderedTokens']),
      difficulty: diff,
      explanation: '',
      formulaLatex: qm['formulaLatex'] as String?,
    );

    return _DemoIssuedVariantRecord(
      issueId: m['issueId'] as String? ?? '',
      lessonId: m['lessonId'] as String? ?? '',
      courseId: m['courseId'] as String? ?? q.courseId,
      skillId: m['skillId'] as String? ?? q.skillId,
      baseQuestionId: baseId,
      variantQuestionId: varId,
      kind: m['kind'] as String? ?? 'pool',
      templateId: m['templateId'] as String?,
      generationSeed: (m['generationSeed'] as num?)?.toInt(),
      contentHash: m['contentHash'] as String? ?? '',
      attemptNo: (m['attemptNo'] as num?)?.toInt() ?? 1,
      requestKey: m['requestKey'] as String? ?? '',
      status: m['status'] as String? ?? 'active',
      question: q,
      correctIndex: (pk['correctIndex'] as num?)?.toInt() ?? -1,
      acceptedAnswers: parseStrings(pk['acceptedAnswers']),
      explanation: pk['explanation'] as String? ?? '',
      explanationRu: pk['explanationRu'] as String?,
      wrongFeedback: pk['wrongFeedback'] as String?,
      wrongFeedbackRu: pk['wrongFeedbackRu'] as String?,
      matchPairs: parsePairs(pk['matchPairs']),
      orderedTokens: parseStrings(pk['orderedTokens']),
    );
  }
}

class _SkillBaseline {
  final int score;
  final int attemptCountAtBaseline;

  const _SkillBaseline({
    required this.score,
    required this.attemptCountAtBaseline,
  });

  Map<String, dynamic> toJson() => {
    'score': score,
    'attemptCountAtBaseline': attemptCountAtBaseline,
  };

  static _SkillBaseline? fromJson(dynamic raw) {
    if (raw is! Map) return null;
    final score = raw['score'];
    final count = raw['attemptCountAtBaseline'];
    if (score is! num || count is! num) return null;
    return _SkillBaseline(
      score: score.toInt().clamp(0, 100),
      attemptCountAtBaseline: count.toInt().clamp(0, 1000000),
    );
  }
}

class InMemoryLearnerRepository extends ILearnerRepository {
  static const int _snapshotVersion = 1;

  final LocalStorageService storage;
  Future<void>? _hydrationFuture;
  bool _hydrated = false;
  int _hydrationEpoch = 0;
  bool _currentEpochHasPersisted = false;
  bool _dirtySnapshotPendingPersist = false;
  int _snapshotMutationSeq = 0;
  Future<void> _storageWriteChain = Future.value();
  Future<void> _pendingClearChain = Future.value();
  Future<void>? _activeEpochMutation;

  InMemoryLearnerRepository({LocalStorageService? storage})
    : storage = storage ?? LocalStorageService();

  @override
  bool get supportsNodeCompletion => true;

  @override
  bool get supportsServerPlacementPersistence => false;

  @override
  bool get supportsServerReinforcementPersistence => false;

  final List<AnswerAttemptRecord> _answerAttempts = [];
  final Set<String> _processedActionKeys = {};
  final Set<String> _recordedActivityDates = {};
  final Map<String, Map<String, _SkillBaseline>> _skillBaselines = {};
  final List<_DemoIssuedVariantRecord> _issuedVariants = [];
  final Map<String, Question> _variantKeysByQuestionId = {};

  LearnerProfile _profile = _defaultProfile();

  static LearnerProfile _defaultProfile() => LearnerProfile(
    id: 'learner_mobile_01',
    name: 'Foydalanuvçi',
    selectedCourseId: 'course_math_01',
    goal: OnboardingGoal.mastery,
    dailyMinutes: 15,
    initialLevel: InitialLevel.intermediate,
    xp: 0,
    streakDays: 1,
    lastActiveDate: DateTime.now().toIso8601String().split('T').first,
    scoresByCourse: {},
    completedLessonIds: [],
    completedNodeIds: [],
    completedReinforcementIds: [],
    createdAt: DateTime.now().millisecondsSinceEpoch,
  );

  Future<void> _ensureHydrated() {
    if (_hydrated) return Future.value();
    return _hydrationFuture ??= _hydrateFromStorage();
  }

  Future<void> _hydrateFromStorage() async {
    final epoch = _hydrationEpoch;
    try {
      final raw = await storage.getDemoLearnerSnapshot();
      if (_hydrationEpoch != epoch) return;
      if (raw == null || raw.trim().isEmpty) {
        return;
      }
      final decoded = jsonDecode(raw);
      if (decoded is! Map<String, dynamic> ||
          decoded['version'] != _snapshotVersion) {
        return;
      }

      final profileJson = decoded['profile'];
      if (profileJson != null && profileJson is! Map<String, dynamic>) {
        return;
      }
      final parsedProfile = profileJson is Map<String, dynamic>
          ? _profileFromJson(profileJson)
          : _defaultProfile();

      final attemptsJson = decoded['answerAttempts'];
      if (attemptsJson != null && attemptsJson is! List) {
        return;
      }
      final parsedAttempts = <AnswerAttemptRecord>[];
      if (attemptsJson is List) {
        for (final item in attemptsJson) {
          if (item is! Map<String, dynamic>) {
            return;
          }
          final parsed = _attemptFromJson(item);
          if (parsed == null) {
            return;
          }
          parsedAttempts.add(parsed);
        }
      }

      final actionKeysJson = decoded['processedActionKeys'];
      if (actionKeysJson != null && actionKeysJson is! List) {
        return;
      }
      final parsedActionKeys = actionKeysJson is List
          ? actionKeysJson.whereType<String>().toSet()
          : const <String>{};

      final activityDatesJson = decoded['recordedActivityDates'];
      if (activityDatesJson != null && activityDatesJson is! List) {
        return;
      }
      final parsedActivityDates = activityDatesJson is List
          ? activityDatesJson.whereType<String>().toSet()
          : const <String>{};

      final baselinesJson = decoded['skillBaselines'];
      if (baselinesJson != null && baselinesJson is! Map) {
        return;
      }
      final parsedBaselines = <String, Map<String, _SkillBaseline>>{};
      if (baselinesJson is Map) {
        for (final courseEntry in baselinesJson.entries) {
          final courseId = courseEntry.key;
          final skillMapRaw = courseEntry.value;
          if (courseId is! String || skillMapRaw is! Map) {
            return;
          }
          final parsedSkills = <String, _SkillBaseline>{};
          for (final skillEntry in skillMapRaw.entries) {
            final skillId = skillEntry.key;
            final parsed = _SkillBaseline.fromJson(skillEntry.value);
            if (skillId is! String || parsed == null) {
              return;
            }
            parsedSkills[skillId] = parsed;
          }
          if (parsedSkills.isNotEmpty) {
            parsedBaselines[courseId] = parsedSkills;
          }
        }
      }

      final issuedVariantsJson = decoded['issuedVariants'];
      final parsedIssuedVariants = <_DemoIssuedVariantRecord>[];
      if (issuedVariantsJson is List) {
        for (final item in issuedVariantsJson) {
          final parsed = _DemoIssuedVariantRecord.fromJson(item);
          if (parsed != null) {
            parsedIssuedVariants.add(parsed);
          }
        }
      }

      if (_hydrationEpoch != epoch) return;
      _profile = parsedProfile;
      _answerAttempts
        ..clear()
        ..addAll(parsedAttempts);
      _processedActionKeys
        ..clear()
        ..addAll(parsedActionKeys);
      _recordedActivityDates
        ..clear()
        ..addAll(parsedActivityDates);
      _skillBaselines
        ..clear()
        ..addAll(parsedBaselines);
      _issuedVariants
        ..clear()
        ..addAll(parsedIssuedVariants);
      _variantKeysByQuestionId.clear();
      for (final rec in _issuedVariants) {
        _variantKeysByQuestionId[rec.variantQuestionId] =
            rec.toAuthoritativeQuestion();
      }
    } catch (_) {
      // Corrupt snapshot payloads are ignored safely so fresh demo state loads.
    } finally {
      if (_hydrationEpoch == epoch) {
        _hydrated = true;
        _hydrationFuture = null;
      }
    }
  }

  Future<T> _runSerializedMutation<T>(
    Future<T> Function(int epoch) action,
  ) async {
    final epoch = _hydrationEpoch;
    while (epoch == _hydrationEpoch && _activeEpochMutation != null) {
      final pending = _activeEpochMutation!;
      try {
        await pending;
      } catch (_) {
        // Previous mutation failed and handled/rolled back its state.
      }
    }
    if (epoch != _hydrationEpoch) {
      return action(epoch);
    }
    final gate = Completer<void>();
    _activeEpochMutation = gate.future;
    try {
      return await action(epoch);
    } finally {
      if (identical(_activeEpochMutation, gate.future)) {
        _activeEpochMutation = null;
      }
      if (!gate.isCompleted) {
        gate.complete();
      }
    }
  }

  void _markDirty() {
    _dirtySnapshotPendingPersist = true;
    _snapshotMutationSeq++;
  }

  Future<void> _persistSnapshot({int? expectedEpoch}) async {
    final epoch = expectedEpoch ?? _hydrationEpoch;
    if (epoch != _hydrationEpoch) return;
    final store = storage;
    final writeSeq = _snapshotMutationSeq;
    final op = _storageWriteChain.then((_) async {
      final clearToWait = _pendingClearChain;
      await clearToWait;
      if (epoch != _hydrationEpoch) return;
      final payload = {
        'version': _snapshotVersion,
        'profile': _profileToJson(_profile),
        'answerAttempts': _answerAttempts.map(_attemptToJson).toList(),
        'processedActionKeys': _processedActionKeys.toList(),
        'recordedActivityDates': _recordedActivityDates.toList(),
        'skillBaselines': {
          for (final entry in _skillBaselines.entries)
            entry.key: {
              for (final skillEntry in entry.value.entries)
                skillEntry.key: skillEntry.value.toJson(),
            },
        },
        'issuedVariants': _issuedVariants.map((v) => v.toJson()).toList(),
      };
      final encoded = jsonEncode(payload);
      await store.setDemoLearnerSnapshot(encoded);
      if (epoch == _hydrationEpoch) {
        _currentEpochHasPersisted = true;
        if (writeSeq == _snapshotMutationSeq) {
          _dirtySnapshotPendingPersist = false;
        }
      } else if (!_currentEpochHasPersisted) {
        await store.clearDemoLearnerSnapshot();
      }
    });
    _storageWriteChain = op.catchError((_) {});
    return op;
  }

  @override
  Future<LearnerProfile> getCurrentProfile() async {
    await _ensureHydrated();
    return _profile;
  }

  @override
  Future<LearnerProfile> getProfile() async {
    await _ensureHydrated();
    return _profile;
  }

  @override
  Future<LearnerProfile> updateProfile(
    LearnerProfile updated, {
    Set<LearnerProfileField>? fields,
  }) {
    return _runSerializedMutation((epoch) async {
      await _ensureHydrated();
      if (epoch != _hydrationEpoch) return _profile;
      if (fields == null) {
        _profile = updated;
      } else {
        final personal = fields.contains(LearnerProfileField.personalDetails);
        _profile = _profile.copyWith(
          name: personal || fields.contains(LearnerProfileField.name)
              ? updated.name
              : null,
          lastName: personal ? updated.lastName : null,
          username: personal && updated.username != null && updated.username!.isNotEmpty
              ? updated.username
              : null,
          clearUsername:
              personal &&
              updated.username == null &&
              (_profile.username == null || _profile.username!.isEmpty),
          selectedCourseId: fields.contains(LearnerProfileField.selectedCourse)
              ? updated.selectedCourseId
              : null,
          goal: fields.contains(LearnerProfileField.goal) ? updated.goal : null,
          dailyMinutes: fields.contains(LearnerProfileField.dailyMinutes)
              ? updated.dailyMinutes
              : null,
          initialLevel: fields.contains(LearnerProfileField.initialLevel)
              ? updated.initialLevel
              : null,
          courseLevels: fields.contains(LearnerProfileField.courseLevels)
              ? updated.courseLevels
              : null,
          placementScoreByCourse:
              fields.contains(LearnerProfileField.placementScoreByCourse)
              ? updated.placementScoreByCourse
              : null,
          placementCefrByCourse:
              fields.contains(LearnerProfileField.placementCefrByCourse)
              ? updated.placementCefrByCourse
              : null,
          flashcardSrsByCourse:
              fields.contains(LearnerProfileField.flashcardSrsByCourse)
              ? updated.flashcardSrsByCourse
              : null,
        );
      }
      _markDirty();
      await _persistSnapshot(expectedEpoch: epoch);
      return _profile;
    });
  }

  @override
  Future<void> saveSkillScores(
    String courseId,
    Map<String, SkillScore> scores,
  ) {
    return _runSerializedMutation((epoch) async {
      await _ensureHydrated();
      if (epoch != _hydrationEpoch) return;
      final currentScores = Map<String, Map<String, SkillScore>>.from(
        _profile.scoresByCourse,
      );
      final courseMap = Map<String, SkillScore>.from(
        currentScores[courseId] ?? {},
      );
      courseMap.addAll(scores);
      currentScores[courseId] = courseMap;

      final courseBaselines = Map<String, _SkillBaseline>.from(
        _skillBaselines[courseId] ?? {},
      );
      for (final entry in scores.entries) {
        final existingCount = _answerAttempts
            .where(
              (a) =>
                  a.courseId == courseId &&
                  a.skillId == entry.key &&
                  !(
                    (courseId == 'course_eng_01' ||
                        courseId == turkishCourseId) &&
                    a.lessonId == 'placement_test'
                  ),
            )
            .length;
        courseBaselines[entry.key] = _SkillBaseline(
          score: entry.value.score,
          attemptCountAtBaseline: existingCount,
        );
      }
      _skillBaselines[courseId] = courseBaselines;

      _profile = _profile.copyWith(scoresByCourse: currentScores);
      _markDirty();
      await _persistSnapshot(expectedEpoch: epoch);
    });
  }

  @override
  Future<String> savePlacementAttempt(PlacementAttemptData data) {
    return _runSerializedMutation((epoch) async {
      await _ensureHydrated();
      if (epoch == _hydrationEpoch) {
        final nextPlacementScores = Map<String, int>.from(
          _profile.placementScoreByCourse,
        )..[data.courseId] = data.score;
        final nextPlacementCefr = Map<String, String>.from(
          _profile.placementCefrByCourse,
        );
        if (data.cefrLevel != null && data.cefrLevel!.trim().isNotEmpty) {
          nextPlacementCefr[data.courseId] = data.cefrLevel!.trim();
        }
        _profile = _profile.copyWith(
          placementScoreByCourse: nextPlacementScores,
          placementCefrByCourse: nextPlacementCefr,
        );
        _markDirty();
        await _persistSnapshot(expectedEpoch: epoch);
      }
      return 'plc_att_${DateTime.now().millisecondsSinceEpoch}';
    });
  }

  @override
  Future<PlacementAnswerEvaluation> evaluatePlacementAnswer({
    required String courseId,
    required String questionId,
    required int selectedIndex,
  }) async {
    await _ensureHydrated();
    final bank = courseId == computerLiteracyCourseId
        ? computerLiteracyPlacementQuestions
        : courseId == physicsCourseId
        ? physicsPlacementQuestions
        : courseId == turkishCourseId
        ? turkishPlacementQuestions
        : placementQuestionsData[courseId];
    final question = bank
        ?.where((item) => item.id == questionId)
        .firstOrNull;
    return PlacementAnswerEvaluation(
      isCorrect: question?.correctIndex == selectedIndex,
    );
  }

  @override
  Future<void> markLessonCompleted(String lessonId, {String? courseId}) {
    return _runSerializedMutation((epoch) async {
      await _ensureHydrated();
      if (epoch != _hydrationEpoch) return;
      if (!_profile.completedLessonIds.contains(lessonId)) {
        final list = List<String>.from(_profile.completedLessonIds)
          ..add(lessonId);
        final roadmapNodes = courseId == computerLiteracyCourseId
            ? computerLiteracyRoadmapNodes
            : courseId == physicsCourseId
            ? physicsRoadmapNodes
            : courseId == turkishCourseId
            ? turkishRoadmapNodes
            : courseId != null
            ? (seedRoadmapNodes[courseId] ?? const [])
            : [
                ...seedRoadmapNodes.values.expand((nodes) => nodes),
                ...computerLiteracyRoadmapNodes,
                ...physicsRoadmapNodes,
                ...turkishRoadmapNodes,
              ];
        final targetNodeIds = roadmapNodes
            .where((node) => node.targetLessonId == lessonId)
            .map((node) => node.id);
        _profile = _profile.copyWith(
          completedLessonIds: list,
          completedNodeIds: [
            ...<String>{..._profile.completedNodeIds, ...targetNodeIds},
          ],
        );
        _addXpInMemory(20, 'lesson_completed_$lessonId');
        _applyDailyActivityInMemory();
        _markDirty();
        await _persistSnapshot(expectedEpoch: epoch);
      } else if (_dirtySnapshotPendingPersist) {
        if (_applyDailyActivityInMemory()) {
          _markDirty();
        }
        await _persistSnapshot(expectedEpoch: epoch);
      }
    });
  }

  @override
  Future<void> markNodeCompleted(String nodeId, {String? courseId}) {
    return _runSerializedMutation((epoch) async {
      await _ensureHydrated();
      if (epoch != _hydrationEpoch) return;
      if (!_profile.completedNodeIds.contains(nodeId)) {
        final list = List<String>.from(_profile.completedNodeIds)..add(nodeId);
        _profile = _profile.copyWith(completedNodeIds: list);
        _markDirty();
        await _persistSnapshot(expectedEpoch: epoch);
      } else if (_dirtySnapshotPendingPersist) {
        await _persistSnapshot(expectedEpoch: epoch);
      }
    });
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
  }) {
    return _runSerializedMutation((epoch) async {
      await _ensureHydrated();
      if (epoch != _hydrationEpoch) return null;
      if (!_profile.completedReinforcementIds.contains(reinforcementId)) {
        final list = List<String>.from(_profile.completedReinforcementIds)
          ..add(reinforcementId);
        _profile = _profile.copyWith(completedReinforcementIds: list);
        _applyDailyActivityInMemory();
        _markDirty();
        await _persistSnapshot(expectedEpoch: epoch);
      } else if (_dirtySnapshotPendingPersist) {
        if (_applyDailyActivityInMemory()) {
          _markDirty();
        }
        await _persistSnapshot(expectedEpoch: epoch);
      }
      return null;
    });
  }

  SkillScore? _computeCourseSkillScore(String courseId, String skillId) {
    final skillAttempts = _answerAttempts
        .where(
          (a) =>
              a.courseId == courseId &&
              a.skillId == skillId &&
              !(
                (courseId == 'course_eng_01' || courseId == turkishCourseId) &&
                a.lessonId == 'placement_test'
              ),
        )
        .toList();
    final baseline = _skillBaselines[courseId]?[skillId];
    final postBaselineAttempts =
        baseline != null &&
            baseline.attemptCountAtBaseline <= skillAttempts.length
        ? skillAttempts.skip(baseline.attemptCountAtBaseline).toList()
        : skillAttempts;

    if (postBaselineAttempts.isEmpty && baseline == null) {
      return null;
    }

    final int newScoreVal;
    if (postBaselineAttempts.isEmpty) {
      newScoreVal = baseline!.score;
    } else if ((courseId == 'course_eng_01' || courseId == turkishCourseId) &&
        baseline == null) {
      // English lesson attempts without a prior baseline deduplicate by
      // questionId (latest attempt wins) so retries yield full mastery.
      final latestByQuestion = <String, AnswerAttemptRecord>{};
      for (final attempt in postBaselineAttempts) {
        latestByQuestion[attempt.questionId] = attempt;
      }
      final uniqueAttempts = latestByQuestion.values.toList();
      final correctCount = uniqueAttempts.where((a) => a.isCorrect).length;
      newScoreVal = SkillScoringEngine.computeSkillScore(
        correctCount,
        uniqueAttempts.length,
      );
    } else {
      var weightedCorrect = 0.0;
      var weightedTotal = 0.0;
      var hasNonStarterAttempt = false;
      for (final attempt in postBaselineAttempts) {
        final isStarter = starterLessons.containsKey(attempt.lessonId);
        final weight = isStarter ? 0.5 : 1.0;
        if (!isStarter) {
          hasNonStarterAttempt = true;
        }
        weightedTotal += weight;
        if (attempt.isCorrect) {
          weightedCorrect += weight;
        }
      }
      newScoreVal = SkillScoringEngine.computeCalibratedSkillScore(
        weightedCorrect: weightedCorrect,
        weightedTotal: weightedTotal,
        priorScore: baseline?.score,
        starterOnly: baseline == null && !hasNonStarterAttempt,
        hasNonStarterAttempt: hasNonStarterAttempt,
      );
    }

    return SkillScore(
      skillId: skillId,
      courseId: courseId,
      score: newScoreVal,
      lastUpdated: DateTime.now().millisecondsSinceEpoch,
      masteryLevel: SkillScoringEngine.getMasteryLevel(newScoreVal),
    );
  }

  bool _evaluateQuestionAnswer(
    Question candidate,
    int selectedIndex,
    String selectedAnswer,
  ) {
    if (candidate.usesTextEvaluation) {
      return candidate.isTextAnswerCorrect(selectedAnswer);
    }
    if (candidate.mode == QuestionMode.wordMatch) {
      try {
        final decoded = jsonDecode(selectedAnswer);
        if (decoded is Map) {
          final map = decoded.map(
            (k, v) => MapEntry(k.toString(), v.toString()),
          );
          return candidate.isWordMatchCorrect(map);
        }
      } catch (_) {}
      return false;
    }
    if (candidate.mode == QuestionMode.sentenceOrder) {
      return candidate.isTextAnswerCorrect(selectedAnswer) ||
          candidate.orderedTokens.join(' ').trim() == selectedAnswer.trim();
    }
    if (candidate.isSelfAssessed) {
      if (selectedAnswer.trim().isEmpty) return false;
      if (candidate.minWords != null && candidate.minWords! > 0) {
        return countWords(selectedAnswer) >= candidate.minWords!;
      }
      return true;
    }
    return selectedIndex == candidate.correctIndex;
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
  }) {
    return _runSerializedMutation((epoch) async {
      await _ensureHydrated();
      final authVariant = _variantKeysByQuestionId[questionId];
      final effectiveCorrect = authVariant != null
          ? _evaluateQuestionAnswer(authVariant, selectedIndex, selectedAnswer)
          : isCorrect;
      String? resolvedCorrectOption = effectiveCorrect ? selectedAnswer : null;
      String? resolvedExplanation;
      if (authVariant != null) {
        if (authVariant.usesOptionSelection &&
            authVariant.correctIndex >= 0 &&
            authVariant.correctIndex < authVariant.options.length) {
          resolvedCorrectOption = updatedCourseText(
            authVariant.options[authVariant.correctIndex],
            courseId,
          );
        }
        final rawExp = effectiveCorrect
            ? authVariant.explanation
            : (authVariant.wrongFeedback ?? authVariant.explanation);
        resolvedExplanation = updatedCourseText(rawExp, courseId);
      }

      final record = AnswerAttemptRecord(
        id: 'att_${DateTime.now().millisecondsSinceEpoch}_${Random().nextInt(9999)}',
        courseId: courseId,
        skillId: skillId,
        lessonId: lessonId,
        questionId: questionId,
        selectedIndex: selectedIndex,
        selectedAnswer: selectedAnswer,
        isCorrect: effectiveCorrect,
        timestamp: DateTime.now().millisecondsSinceEpoch,
        correctOption: resolvedCorrectOption,
        explanation: resolvedExplanation,
      );
      if (epoch != _hydrationEpoch) return record;

      final prevProfile = _profile;
      final prevWasDirty = _dirtySnapshotPendingPersist;
      final today = DateTime.now().toIso8601String().split('T').first;
      final actionKey =
          effectiveCorrect ? 'answer_${questionId}_${record.id}' : null;

      _answerAttempts.add(record);

      // Mirror Postgres credit_variant_attempt trigger in demo runtime
      final activeVariant = _issuedVariants
          .where(
            (v) =>
                v.lessonId == lessonId &&
                v.variantQuestionId == questionId &&
                v.status == 'active',
          )
          .firstOrNull;
      if (activeVariant != null) {
        activeVariant.status =
            effectiveCorrect ? 'answered_correct' : 'answered_wrong';
        if (effectiveCorrect) {
          final creditKey = 'variant-credit:${activeVariant.issueId}';
          if (_processedActionKeys.add(creditKey)) {
            _answerAttempts.add(
              AnswerAttemptRecord(
                id: 'att_credit_${activeVariant.issueId}',
                courseId: activeVariant.courseId,
                skillId: activeVariant.skillId,
                lessonId: activeVariant.lessonId,
                questionId: activeVariant.baseQuestionId,
                selectedIndex: selectedIndex,
                selectedAnswer: 'variant:$questionId',
                isCorrect: true,
                timestamp: DateTime.now().millisecondsSinceEpoch + 1,
              ),
            );
          }
        }
      }

      final addedActionKey =
          actionKey != null && _processedActionKeys.add(actionKey);
      final addedToday = _applyDailyActivityInMemory(today);

      // English & Turkish placement scores remain isolated from independent lesson mastery.
      final computedScore =
          ((courseId == 'course_eng_01' || courseId == turkishCourseId) &&
              lessonId == 'placement_test')
          ? null
          : _computeCourseSkillScore(courseId, skillId);
      final currentScores = Map<String, Map<String, SkillScore>>.from(
        _profile.scoresByCourse,
      );
      final courseMap = Map<String, SkillScore>.from(
        currentScores[courseId] ?? {},
      );
      if (computedScore != null) {
        courseMap[skillId] = computedScore;
        currentScores[courseId] = courseMap;
      }
      _profile = _profile.copyWith(
        xp: addedActionKey ? _profile.xp + 2 : _profile.xp,
        scoresByCourse: currentScores,
      );
      _markDirty();
      final mutationSeq = _snapshotMutationSeq;

      try {
        await _persistSnapshot(expectedEpoch: epoch);
      } catch (_) {
        if (epoch == _hydrationEpoch) {
          if (mutationSeq == _snapshotMutationSeq) {
            _answerAttempts.remove(record);
            if (addedActionKey) {
              _processedActionKeys.remove(actionKey);
            }
            if (addedToday) {
              _recordedActivityDates.remove(today);
            }
            _profile = prevProfile;
            _dirtySnapshotPendingPersist = prevWasDirty;
          } else {
            _answerAttempts.remove(record);
            if (addedActionKey && _processedActionKeys.remove(actionKey)) {
              _profile = _profile.copyWith(
                xp: (_profile.xp - 2).clamp(0, 1 << 30),
              );
            }
            if (addedToday) {
              _recordedActivityDates.remove(today);
              if (_profile.lastActiveDate == today) {
                _profile = _profile.copyWith(
                  streakDays: prevProfile.streakDays,
                  lastActiveDate: prevProfile.lastActiveDate,
                );
              }
            }
            final updatedScores = Map<String, Map<String, SkillScore>>.from(
              _profile.scoresByCourse,
            );
            final courseScores = Map<String, SkillScore>.from(
              updatedScores[courseId] ?? {},
            );
            final recomputed = _computeCourseSkillScore(courseId, skillId);
            if (recomputed != null) {
              courseScores[skillId] = recomputed;
            } else {
              courseScores.remove(skillId);
            }
            if (courseScores.isEmpty) {
              updatedScores.remove(courseId);
            } else {
              updatedScores[courseId] = courseScores;
            }
            _profile = _profile.copyWith(scoresByCourse: updatedScores);
          }
        }
        rethrow;
      }

      return record;
    });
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
    await _ensureHydrated();
    Question? question = _variantKeysByQuestionId[questionId];
    if (question == null) {
      for (final candidate in [
        ...placementQuestionsData.values.expand((items) => items),
        ...computerLiteracyPlacementQuestions,
        ...physicsPlacementQuestions,
        ...turkishPlacementQuestions,
      ]) {
        if (candidate.id == questionId) {
          question = candidate;
          break;
        }
      }
    }
    if (question == null) {
      final bundledLessons = [
        ...seedLessons.values,
        ...computerLiteracyLessons.values,
        ...physicsLessons.values,
        ...turkishLessons.values,
      ];
      for (final lesson in bundledLessons) {
        for (final step in lesson.steps) {
          if (step.interactiveQuestion?.id == questionId) {
            question = step.interactiveQuestion;
            break;
          }
        }
        if (lesson.reinforcementExercise.id == questionId) {
          question = lesson.reinforcementExercise;
        }
        if (lesson.alternateExercise?.id == questionId) {
          question = lesson.alternateExercise;
        }
        if (question != null) break;
      }
    }
    if (question == null) {
      for (final candidate in kCuratedVariantBankQuestions) {
        if (candidate.id == questionId) {
          question = candidate;
          break;
        }
      }
    }
    bool hasValidPayload(Question candidate) {
      if (candidate.usesTextEvaluation || candidate.isSelfAssessed) {
        return selectedAnswer.trim().isNotEmpty;
      }
      if (candidate.mode == QuestionMode.wordMatch) {
        return selectedAnswer.trim().isNotEmpty;
      }
      if (candidate.mode == QuestionMode.sentenceOrder) {
        return selectedAnswer.trim().isNotEmpty;
      }
      return selectedIndex >= 0 && selectedIndex < candidate.options.length;
    }

    final validAnswer =
        question != null &&
        question.courseId == courseId &&
        question.skillId == skillId &&
        hasValidPayload(question);
    if (!validAnswer) {
      throw StateError('Demo savoli topilmadi yoki kontekstga mos emas.');
    }

    bool evaluateAnswer(Question candidate) {
      if (candidate.usesTextEvaluation) {
        return candidate.isTextAnswerCorrect(selectedAnswer);
      }
      if (candidate.mode == QuestionMode.wordMatch) {
        try {
          final decoded = jsonDecode(selectedAnswer);
          if (decoded is Map) {
            final map = decoded.map(
              (k, v) => MapEntry(k.toString(), v.toString()),
            );
            return candidate.isWordMatchCorrect(map);
          }
        } catch (_) {}
        return false;
      }
      if (candidate.mode == QuestionMode.sentenceOrder) {
        return candidate.isTextAnswerCorrect(selectedAnswer) ||
            candidate.orderedTokens.join(' ').trim() == selectedAnswer.trim();
      }
      if (candidate.isSelfAssessed) {
        if (selectedAnswer.trim().isEmpty) return false;
        if (candidate.minWords != null && candidate.minWords! > 0) {
          return countWords(selectedAnswer) >= candidate.minWords!;
        }
        return true;
      }
      return selectedIndex == candidate.correctIndex;
    }

    final isCorrect = evaluateAnswer(question);

    return recordAnswerAttempt(
      courseId: courseId,
      skillId: skillId,
      lessonId: lessonId,
      questionId: questionId,
      selectedIndex: selectedIndex,
      selectedAnswer: selectedAnswer,
      isCorrect: isCorrect,
    );
  }

  @override
  Future<List<AnswerAttemptRecord>> getAnswerAttempts([int limit = 10]) async {
    await _ensureHydrated();
    if (_answerAttempts.length <= limit) {
      return List.from(_answerAttempts);
    }
    return _answerAttempts.sublist(_answerAttempts.length - limit);
  }

  @override
  Future<List<DailyActivitySummary>> getDailyActivity([int days = 7]) async {
    await _ensureHydrated();
    final result = <DailyActivitySummary>[];
    final now = DateTime.now();
    for (int i = days - 1; i >= 0; i--) {
      final day = now.subtract(Duration(days: i));
      final dateStr = day.toIso8601String().split('T').first;
      final dayAttempts = _answerAttempts.where((a) {
        return DateTime.fromMillisecondsSinceEpoch(
              a.timestamp,
            ).toIso8601String().split('T').first ==
            dateStr;
      }).toList();
      final correct = dayAttempts.where((a) => a.isCorrect).length;
      result.add(
        DailyActivitySummary(
          date: dateStr,
          activeMinutes: (dayAttempts.length * 1.5).round(),
          xpEarned: correct * 2,
          lessonsCompleted: 0,
        ),
      );
    }
    return result;
  }

  bool _addXpInMemory(int amount, [String? actionIdempotencyKey]) {
    if (actionIdempotencyKey != null) {
      if (_processedActionKeys.contains(actionIdempotencyKey)) {
        return false;
      }
      _processedActionKeys.add(actionIdempotencyKey);
    }
    _profile = _profile.copyWith(xp: _profile.xp + amount);
    return true;
  }

  @override
  Future<int> addXp(int amount, [String? actionIdempotencyKey]) {
    return _runSerializedMutation((epoch) async {
      await _ensureHydrated();
      if (epoch != _hydrationEpoch) return _profile.xp;
      final added = _addXpInMemory(amount, actionIdempotencyKey);
      if (!added) {
        if (_dirtySnapshotPendingPersist) {
          await _persistSnapshot(expectedEpoch: epoch);
        }
        return _profile.xp;
      }
      final newXp = _profile.xp;
      _markDirty();
      await _persistSnapshot(expectedEpoch: epoch);
      if (epoch != _hydrationEpoch) return _profile.xp;
      return newXp;
    });
  }

  bool _applyDailyActivityInMemory([String? dateStr]) {
    final today = dateStr ?? DateTime.now().toIso8601String().split('T').first;
    if (_recordedActivityDates.contains(today)) {
      return false;
    }

    _recordedActivityDates.add(today);
    final lastDate = _profile.lastActiveDate;

    int newStreak = _profile.streakDays;
    if (lastDate.isEmpty) {
      newStreak = 1;
    } else if (lastDate == today) {
      // unchanged
    } else {
      try {
        final prevDt = DateTime.parse(lastDate);
        final currDt = DateTime.parse(today);
        final diffDays = currDt.difference(prevDt).inDays;
        if (diffDays == 1) {
          newStreak = _profile.streakDays + 1;
        } else {
          newStreak = 1;
        }
      } catch (_) {
        newStreak = 1;
      }
    }

    _profile = _profile.copyWith(streakDays: newStreak, lastActiveDate: today);
    return true;
  }

  @override
  Future<int> recordDailyActivity([String? dateStr]) {
    return _runSerializedMutation((epoch) async {
      await _ensureHydrated();
      if (epoch != _hydrationEpoch) return _profile.streakDays;
      final added = _applyDailyActivityInMemory(dateStr);
      if (!added) {
        if (_dirtySnapshotPendingPersist) {
          await _persistSnapshot(expectedEpoch: epoch);
        }
        return _profile.streakDays;
      }

      _markDirty();
      await _persistSnapshot(expectedEpoch: epoch);
      return _profile.streakDays;
    });
  }

  @override
  Future<LearnerProfile> resetAll() async {
    _hydrationEpoch++;
    _activeEpochMutation = null;
    _currentEpochHasPersisted = false;
    _dirtySnapshotPendingPersist = false;
    _snapshotMutationSeq = 0;
    _hydrationFuture = null;
    _hydrated = true;
    final resetProfile = _defaultProfile();
    _profile = resetProfile;
    _answerAttempts.clear();
    _processedActionKeys.clear();
    _recordedActivityDates.clear();
    _skillBaselines.clear();
    _issuedVariants.clear();
    _variantKeysByQuestionId.clear();
    final clearOp = _pendingClearChain.then(
      (_) => storage.clearDemoLearnerSnapshot(),
    );
    _pendingClearChain = clearOp.catchError((_) {});
    await clearOp;
    return resetProfile;
  }

  @override
  Future<void> clearLocalState() async {
    await resetAll();
  }

  Lesson? _resolveDemoLesson(String lessonId) {
    return computerLiteracyLessons[lessonId] ??
        physicsLessons[lessonId] ??
        turkishLessons[lessonId] ??
        seedLessons[lessonId];
  }

  List<Lesson> _resolveDemoCourseLessons(String courseId) {
    if (courseId == computerLiteracyCourseId) {
      return computerLiteracyLessons.values.toList(growable: false);
    }
    if (courseId == physicsCourseId) {
      return physicsLessons.values.toList(growable: false);
    }
    if (courseId == turkishCourseId) {
      return turkishLessons.values.toList(growable: false);
    }
    return seedLessons.values
        .where((l) => l.courseId == courseId)
        .toList(growable: false);
  }

  bool? _getEffectiveLatestForBase(String lessonId, String baseQuestionId) {
    final relatedIds = <String>{baseQuestionId};
    for (final v in _issuedVariants) {
      if (v.lessonId == lessonId && v.baseQuestionId == baseQuestionId) {
        relatedIds.add(v.variantQuestionId);
      }
    }
    for (var i = _answerAttempts.length - 1; i >= 0; i--) {
      final att = _answerAttempts[i];
      if (att.lessonId == lessonId && relatedIds.contains(att.questionId)) {
        return att.isCorrect;
      }
    }
    return null;
  }

  Question _normalizeDemoVariantQuestion(Question q, String courseId) {
    return q.copyWith(
      text: updatedCourseText(q.text, courseId),
      contextSnippet: q.contextSnippet == null
          ? null
          : updatedCourseText(q.contextSnippet!, courseId),
      options: q.options
          .map((o) => updatedCourseText(o, courseId))
          .toList(growable: false),
      wrongFeedback: q.wrongFeedback == null
          ? null
          : updatedCourseText(q.wrongFeedback!, courseId),
      explanation: updatedCourseText(q.explanation, courseId),
    );
  }

  RequestQuestionVariantResult _toIssuedVariantResult(
    _DemoIssuedVariantRecord rec, {
    bool replayed = false,
    bool reused = false,
  }) {
    return RequestQuestionVariantResult(
      status: RequestQuestionVariantStatus.issued,
      question: _normalizeDemoVariantQuestion(rec.question, rec.courseId),
      variant: VariantIssueMeta(
        issueId: rec.issueId,
        baseQuestionId: rec.baseQuestionId,
        variantQuestionId: rec.variantQuestionId,
        kind: rec.kind,
        templateId: rec.templateId,
        attemptNo: rec.attemptNo,
      ),
      replayed: replayed,
      reused: reused,
    );
  }

  @override
  Future<RequestQuestionVariantResult> requestQuestionVariant({
    required String lessonId,
    required String baseQuestionId,
    required String requestKey,
    String? courseId,
    String? skillId,
  }) {
    return _runSerializedMutation((epoch) async {
      await _ensureHydrated();
      final replay = _issuedVariants
          .where((v) => v.requestKey == requestKey)
          .firstOrNull;
      if (replay != null) {
        return _toIssuedVariantResult(replay, replayed: true);
      }

      final byVariant = _issuedVariants
          .where(
            (v) =>
                v.lessonId == lessonId && v.variantQuestionId == baseQuestionId,
          )
          .firstOrNull;
      final rootId = byVariant?.baseQuestionId ?? baseQuestionId;

      final existingActive = _issuedVariants
          .where(
            (v) =>
                v.lessonId == lessonId &&
                v.baseQuestionId == rootId &&
                v.status == 'active',
          )
          .firstOrNull;
      if (existingActive != null) {
        return _toIssuedVariantResult(existingActive, reused: true);
      }

      final latest = _getEffectiveLatestForBase(lessonId, rootId);
      if (latest == null || latest == true) {
        return const RequestQuestionVariantResult(
          status: RequestQuestionVariantStatus.notNeeded,
        );
      }

      final lesson = _resolveDemoLesson(lessonId);
      final isReinforcement = lesson == null && lessonId.startsWith('reinf_');
      String? resolvedCourseId = lesson?.courseId ?? courseId;
      String? resolvedSkillId = lesson?.skillId ?? skillId;
      String? targetLessonId;

      if (isReinforcement) {
        for (final entry in seedRoadmapNodes.entries) {
          final hit = entry.value
              .where(
                (n) =>
                    'reinf_${n.id}' == lessonId ||
                    (n.isReinforcement && n.id == lessonId),
              )
              .firstOrNull;
          if (hit != null) {
            resolvedCourseId ??= entry.key;
            resolvedSkillId ??= hit.skillId;
            targetLessonId = hit.targetLessonId;
            break;
          }
        }
        if (resolvedCourseId == null) {
          const knownCourses = <String>[
            'course_computer_literacy_01',
            'course_physics_01',
            'course_turkish_01',
            'course_math_01',
            'course_eng_01',
            'course_logic',
          ];
          for (final cid in knownCourses) {
            final prefix = 'reinf_${cid}_';
            if (lessonId.startsWith(prefix)) {
              resolvedCourseId = cid;
              resolvedSkillId ??= lessonId.substring(prefix.length);
              break;
            }
          }
        }
      }

      if (resolvedCourseId == null) {
        return const RequestQuestionVariantResult(
          status: RequestQuestionVariantStatus.exhausted,
        );
      }

      final courseLessons = _resolveDemoCourseLessons(resolvedCourseId);
      Lesson? backingLesson = lesson;
      if (backingLesson == null && targetLessonId != null) {
        backingLesson =
            courseLessons.where((l) => l.id == targetLessonId).firstOrNull ??
            _resolveDemoLesson(targetLessonId);
      }
      if (backingLesson == null && resolvedSkillId != null) {
        backingLesson = courseLessons
            .where((l) => l.skillId == resolvedSkillId)
            .firstOrNull;
      }

      final stepQuestions = (backingLesson?.steps ?? const <LessonStep>[])
          .map((s) => s.interactiveQuestion)
          .whereType<Question>()
          .toList(growable: false);
      Question? base = stepQuestions
          .where((q) => q.id == rootId)
          .firstOrNull;
      if (base == null && backingLesson?.reinforcementExercise.id == rootId) {
        base = backingLesson!.reinforcementExercise;
      }
      if (base == null && backingLesson?.alternateExercise?.id == rootId) {
        base = backingLesson!.alternateExercise;
      }
      if (base == null && isReinforcement) {
        for (final l in courseLessons) {
          if (l.reinforcementExercise.id == rootId) {
            base = l.reinforcementExercise;
            break;
          }
          if (l.alternateExercise?.id == rootId) {
            base = l.alternateExercise;
            break;
          }
          final stepHit = l.steps
              .map((s) => s.interactiveQuestion)
              .whereType<Question>()
              .where((q) => q.id == rootId)
              .firstOrNull;
          if (stepHit != null) {
            base = stepHit;
            break;
          }
        }
        base ??= kCuratedVariantBankQuestions
            .where((q) => q.id == rootId && q.courseId == resolvedCourseId)
            .firstOrNull;
      }
      if (base == null) {
        return const RequestQuestionVariantResult(
          status: RequestQuestionVariantStatus.exhausted,
        );
      }

      final gradedSkillId =
          resolvedSkillId ?? backingLesson?.skillId ?? base.skillId;
      final stepQuestionIds = isReinforcement
          ? <String>{}
          : stepQuestions.map((q) => q.id).toSet();
      final catalog = <PoolCandidate>[];
      for (final l in courseLessons) {
        catalog.add(
          PoolCandidate(
            question: l.reinforcementExercise,
            gradedSkillId: l.skillId,
            source: PoolCandidateSource.lessonReinforcement,
            lessonId: l.id,
            moduleId: l.moduleId,
            topic: l.reinforcementExercise.topic,
          ),
        );
        if (l.alternateExercise != null) {
          catalog.add(
            PoolCandidate(
              question: l.alternateExercise!,
              gradedSkillId: l.skillId,
              source: PoolCandidateSource.lessonAlternate,
              lessonId: l.id,
              moduleId: l.moduleId,
              topic: l.alternateExercise!.topic,
            ),
          );
        }
      }
      for (final bankQ in kCuratedVariantBankQuestions) {
        if (bankQ.courseId == resolvedCourseId) {
          catalog.add(
            PoolCandidate(
              question: bankQ,
              gradedSkillId: bankQ.skillId,
              source: PoolCandidateSource.questionBank,
            ),
          );
        }
      }

      final priorForBase = _issuedVariants
          .where((v) => v.lessonId == lessonId && v.baseQuestionId == rootId)
          .toList(growable: false);
      final seenQuestionIds = <String>{
        rootId,
        ...stepQuestionIds,
        ..._answerAttempts.map((a) => a.questionId),
        ...priorForBase.map((v) => v.variantQuestionId),
      };
      final seenContentHashes = <String>{
        computeQuestionContentHash(
          base.text,
          contextSnippet: base.contextSnippet,
          options: base.options,
        ),
        ...priorForBase.map((v) => v.contentHash),
      };
      final priorTexts = <String>[
        base.text,
        ...priorForBase.map((v) => v.question.text),
      ];
      final lastCorrectIndex = priorForBase.isNotEmpty
          ? priorForBase.last.correctIndex
          : base.correctIndex;
      final attemptNo = priorForBase.length + 1;

      final history = VariantHistory(
        seenQuestionIds: seenQuestionIds,
        seenContentHashes: seenContentHashes,
        priorTexts: priorTexts,
        lastCorrectIndex: lastCorrectIndex,
        attemptCount: priorForBase.length,
      );

      final result = await issueVariant(
        base: base,
        gradedSkillId: gradedSkillId,
        lessonId: backingLesson?.id ?? lessonId,
        lessonStepQuestionIds: stepQuestionIds,
        moduleId: backingLesson?.moduleId,
        topic: base.topic,
        userId: _profile.id,
        catalog: catalog,
        templates: kQuestionVariantTemplates,
        history: history,
        seedFor: (tryNo) =>
            deriveDemoSeed(_profile.id, rootId, attemptNo, tryNo),
      );

      if (result.status != IssueVariantStatus.issued ||
          result.question == null ||
          result.meta == null) {
        return RequestQuestionVariantResult(
          status: result.status == IssueVariantStatus.notNeeded
              ? RequestQuestionVariantStatus.notNeeded
              : RequestQuestionVariantStatus.exhausted,
        );
      }

      final meta = result.meta!;
      final rec = _DemoIssuedVariantRecord(
        issueId:
            'demo_issue_${lessonId}_${rootId}_${attemptNo}_${DateTime.now().millisecondsSinceEpoch}',
        lessonId: lessonId,
        courseId: resolvedCourseId,
        skillId: gradedSkillId,
        baseQuestionId: rootId,
        variantQuestionId: result.question!.id,
        kind: meta.kind,
        templateId: meta.templateId,
        generationSeed: meta.generationSeed,
        contentHash: meta.contentHash,
        attemptNo: attemptNo,
        requestKey: requestKey,
        status: 'active',
        question: result.question!,
        correctIndex: meta.correctIndex,
        acceptedAnswers: meta.acceptedAnswers,
        explanation: meta.explanation,
        explanationRu: meta.explanationRu,
        wrongFeedback: meta.wrongFeedback,
        wrongFeedbackRu: meta.wrongFeedbackRu,
        matchPairs: meta.matchPairs,
        orderedTokens: meta.orderedTokens,
      );
      _issuedVariants.add(rec);
      _variantKeysByQuestionId[rec.variantQuestionId] =
          rec.toAuthoritativeQuestion();
      _markDirty();
      await _persistSnapshot(expectedEpoch: epoch);
      return _toIssuedVariantResult(rec);
    });
  }

  @override
  Future<List<LessonQuestionVariantState>> getLessonVariantState(
    String lessonId,
  ) async {
    await _ensureHydrated();
    final lesson = _resolveDemoLesson(lessonId);
    final isReinforcement = lesson == null && lessonId.startsWith('reinf_');
    if (lesson == null && !isReinforcement) {
      return const <LessonQuestionVariantState>[];
    }

    final baseIds = <String>{
      if (lesson != null) ...[
        for (final step in lesson.steps)
          if (step.interactiveQuestion != null) step.interactiveQuestion!.id,
        lesson.reinforcementExercise.id,
      ],
      if (isReinforcement) ...[
        for (final v in _issuedVariants)
          if (v.lessonId == lessonId) v.baseQuestionId,
        for (final a in _answerAttempts)
          if (a.lessonId == lessonId &&
              !_issuedVariants.any(
                (v) => v.lessonId == lessonId && v.variantQuestionId == a.questionId,
              ))
            a.questionId,
      ],
    };

    final states = <LessonQuestionVariantState>[];
    for (final baseId in baseIds) {
      final active = _issuedVariants
          .where(
            (v) =>
                v.lessonId == lessonId &&
                v.baseQuestionId == baseId &&
                v.status == 'active',
          )
          .firstOrNull;
      if (active != null) {
        states.add(
          LessonQuestionVariantState(
            baseQuestionId: baseId,
            state: LessonVariantStateKind.activeVariant,
            activeVariantQuestion: _normalizeDemoVariantQuestion(
              active.question,
              active.courseId,
            ),
            activeVariantMeta: VariantIssueMeta(
              issueId: active.issueId,
              baseQuestionId: active.baseQuestionId,
              variantQuestionId: active.variantQuestionId,
              kind: active.kind,
              templateId: active.templateId,
              attemptNo: active.attemptNo,
            ),
          ),
        );
        continue;
      }

      final latest = _getEffectiveLatestForBase(lessonId, baseId);
      if (latest != null) {
        states.add(
          LessonQuestionVariantState(
            baseQuestionId: baseId,
            state: latest
                ? LessonVariantStateKind.mastered
                : LessonVariantStateKind.needsVariant,
          ),
        );
      }
    }
    return states;
  }

  // --- JSON Serialization Helpers ---

  static Map<String, dynamic> _profileToJson(LearnerProfile p) => {
    'id': p.id,
    'name': p.name,
    'lastName': p.lastName,
    'username': p.username,
    'avatarUrl': p.avatarUrl,
    'selectedCourseId': p.selectedCourseId,
    'goal': p.goal.name,
    'dailyMinutes': p.dailyMinutes,
    'initialLevel': p.initialLevel.name,
    'courseLevels': {
      for (final entry in p.courseLevels.entries) entry.key: entry.value.name,
    },
    'xp': p.xp,
    'streakDays': p.streakDays,
    'lastActiveDate': p.lastActiveDate,
    'scoresByCourse': {
      for (final courseEntry in p.scoresByCourse.entries)
        courseEntry.key: {
          for (final skillEntry in courseEntry.value.entries)
            skillEntry.key: _skillScoreToJson(skillEntry.value),
        },
    },
    'placementScoreByCourse': p.placementScoreByCourse,
    'placementCefrByCourse': p.placementCefrByCourse,
    'flashcardSrsByCourse': {
      for (final courseEntry in p.flashcardSrsByCourse.entries)
        courseEntry.key: {
          for (final cardEntry in courseEntry.value.entries)
            cardEntry.key: cardEntry.value.toJson(),
        },
    },
    'completedLessonIds': p.completedLessonIds,
    'completedNodeIds': p.completedNodeIds,
    'completedReinforcementIds': p.completedReinforcementIds,
    'createdAt': p.createdAt,
  };

  static LearnerProfile _profileFromJson(Map<String, dynamic> json) {
    final fallback = _defaultProfile();
    final rawCourseLevels = json['courseLevels'];
    final courseLevels = <String, InitialLevel>{};
    if (rawCourseLevels is Map) {
      for (final entry in rawCourseLevels.entries) {
        if (entry.key is String && entry.value is String) {
          final level = _parseInitialLevel(entry.value as String);
          if (level != null) {
            courseLevels[entry.key as String] = level;
          }
        }
      }
    }

    final scoresByCourse = <String, Map<String, SkillScore>>{};
    final rawScores = json['scoresByCourse'];
    if (rawScores is Map) {
      for (final courseEntry in rawScores.entries) {
        final courseId = courseEntry.key;
        final skillMap = courseEntry.value;
        if (courseId is String && skillMap is Map) {
          final parsedMap = <String, SkillScore>{};
          for (final skillEntry in skillMap.entries) {
            final skillScore = _skillScoreFromJson(skillEntry.value);
            if (skillEntry.key is String && skillScore != null) {
              parsedMap[skillEntry.key as String] = skillScore;
            }
          }
          scoresByCourse[courseId] = parsedMap;
        }
      }
    }

    final placementScoreByCourse = <String, int>{};
    final rawPlacementScores = json['placementScoreByCourse'];
    if (rawPlacementScores is Map) {
      for (final entry in rawPlacementScores.entries) {
        if (entry.key is String && entry.value is num) {
          placementScoreByCourse[entry.key as String] = (entry.value as num)
              .toInt();
        }
      }
    }

    final placementCefrByCourse = <String, String>{};
    final rawPlacementCefr = json['placementCefrByCourse'];
    if (rawPlacementCefr is Map) {
      for (final entry in rawPlacementCefr.entries) {
        if (entry.key is String && entry.value is String) {
          final trimmed = (entry.value as String).trim();
          if (trimmed.isNotEmpty) {
            placementCefrByCourse[entry.key as String] = trimmed;
          }
        }
      }
    }

    final flashcardSrsByCourse = <String, Map<String, FlashcardSrsRecord>>{};
    final rawSrsByCourse = json['flashcardSrsByCourse'];
    if (rawSrsByCourse is Map) {
      for (final courseEntry in rawSrsByCourse.entries) {
        final courseId = courseEntry.key;
        final rawCardsMap = courseEntry.value;
        if (courseId is String && rawCardsMap is Map) {
          final cardsMap = <String, FlashcardSrsRecord>{};
          for (final cardEntry in rawCardsMap.entries) {
            final cardId = cardEntry.key;
            final rawRecord = cardEntry.value;
            if (cardId is String && rawRecord is Map) {
              cardsMap[cardId] = FlashcardSrsRecord.fromJson(
                Map<String, dynamic>.from(rawRecord),
              );
            }
          }
          flashcardSrsByCourse[courseId] = cardsMap;
        }
      }
    }

    return LearnerProfile(
      id: json['id'] is String ? json['id'] as String : fallback.id,
      name: json['name'] is String ? json['name'] as String : fallback.name,
      lastName: json['lastName'] is String ? json['lastName'] as String : '',
      username: json['username'] is String ? json['username'] as String : null,
      avatarUrl: json['avatarUrl'] is String
          ? json['avatarUrl'] as String
          : null,
      selectedCourseId: json['selectedCourseId'] is String
          ? json['selectedCourseId'] as String
          : fallback.selectedCourseId,
      goal:
          _parseGoal(json['goal'] is String ? json['goal'] as String : null) ??
          fallback.goal,
      dailyMinutes: json['dailyMinutes'] is num
          ? (json['dailyMinutes'] as num).toInt()
          : fallback.dailyMinutes,
      initialLevel:
          _parseInitialLevel(
            json['initialLevel'] is String
                ? json['initialLevel'] as String
                : null,
          ) ??
          fallback.initialLevel,
      courseLevels: courseLevels,
      xp: json['xp'] is num ? (json['xp'] as num).toInt() : fallback.xp,
      streakDays: json['streakDays'] is num
          ? (json['streakDays'] as num).toInt()
          : fallback.streakDays,
      lastActiveDate: json['lastActiveDate'] is String
          ? json['lastActiveDate'] as String
          : fallback.lastActiveDate,
      scoresByCourse: scoresByCourse,
      placementScoreByCourse: placementScoreByCourse,
      placementCefrByCourse: placementCefrByCourse,
      flashcardSrsByCourse: flashcardSrsByCourse,
      completedLessonIds: _stringList(json['completedLessonIds']),
      completedNodeIds: _stringList(json['completedNodeIds']),
      completedReinforcementIds: _stringList(json['completedReinforcementIds']),
      createdAt: json['createdAt'] is num
          ? (json['createdAt'] as num).toInt()
          : fallback.createdAt,
    );
  }

  static Map<String, dynamic> _skillScoreToJson(SkillScore s) => {
    'skillId': s.skillId,
    'courseId': s.courseId,
    'score': s.score,
    'lastUpdated': s.lastUpdated,
    'masteryLevel': s.masteryLevel.name,
    'isWeakestFocus': s.isWeakestFocus,
  };

  static SkillScore? _skillScoreFromJson(dynamic raw) {
    if (raw is! Map) return null;
    final skillId = raw['skillId'];
    final courseId = raw['courseId'];
    final score = raw['score'];
    final lastUpdated = raw['lastUpdated'];
    if (skillId is! String ||
        courseId is! String ||
        score is! num ||
        lastUpdated is! num) {
      return null;
    }
    final clampedScore = score.toInt().clamp(0, 100);
    final masteryName = raw['masteryLevel'] is String
        ? raw['masteryLevel'] as String
        : null;
    final mastery =
        MasteryLevel.values.where((m) => m.name == masteryName).firstOrNull ??
        SkillScoringEngine.getMasteryLevel(clampedScore);
    return SkillScore(
      skillId: skillId,
      courseId: courseId,
      score: clampedScore,
      lastUpdated: lastUpdated.toInt(),
      masteryLevel: mastery,
      isWeakestFocus: raw['isWeakestFocus'] == true,
    );
  }

  static Map<String, dynamic> _attemptToJson(AnswerAttemptRecord a) => {
    'id': a.id,
    'courseId': a.courseId,
    'skillId': a.skillId,
    'lessonId': a.lessonId,
    'questionId': a.questionId,
    'selectedIndex': a.selectedIndex,
    'selectedAnswer': a.selectedAnswer,
    'isCorrect': a.isCorrect,
    'timestamp': a.timestamp,
    if (a.correctOption != null) 'correctOption': a.correctOption,
    if (a.explanation != null) 'explanation': a.explanation,
    if (a.newSkillScore != null) 'newSkillScore': a.newSkillScore,
    'xpAwarded': a.xpAwarded,
    'alreadyProcessed': a.alreadyProcessed,
  };

  static AnswerAttemptRecord? _attemptFromJson(dynamic raw) {
    if (raw is! Map) return null;
    final id = raw['id'];
    final courseId = raw['courseId'];
    final skillId = raw['skillId'];
    final lessonId = raw['lessonId'];
    final questionId = raw['questionId'];
    final selectedIndex = raw['selectedIndex'];
    final selectedAnswer = raw['selectedAnswer'];
    final isCorrect = raw['isCorrect'];
    final timestamp = raw['timestamp'];
    if (id is! String ||
        courseId is! String ||
        skillId is! String ||
        lessonId is! String ||
        questionId is! String ||
        selectedIndex is! num ||
        selectedAnswer is! String ||
        isCorrect is! bool ||
        timestamp is! num) {
      return null;
    }
    return AnswerAttemptRecord(
      id: id,
      courseId: courseId,
      skillId: skillId,
      lessonId: lessonId,
      questionId: questionId,
      selectedIndex: selectedIndex.toInt(),
      selectedAnswer: selectedAnswer,
      isCorrect: isCorrect,
      timestamp: timestamp.toInt(),
      correctOption: raw['correctOption'] is String
          ? raw['correctOption'] as String
          : null,
      explanation: raw['explanation'] is String
          ? raw['explanation'] as String
          : null,
      newSkillScore: raw['newSkillScore'] is num
          ? (raw['newSkillScore'] as num).toInt().clamp(0, 100)
          : null,
      xpAwarded: raw['xpAwarded'] is num
          ? (raw['xpAwarded'] as num).toInt()
          : 0,
      alreadyProcessed: raw['alreadyProcessed'] == true,
    );
  }

  static List<String> _stringList(dynamic raw) {
    if (raw is! List) return const [];
    return raw.whereType<String>().toList();
  }

  static OnboardingGoal? _parseGoal(String? name) {
    if (name == null) return null;
    return OnboardingGoal.values.where((g) => g.name == name).firstOrNull;
  }

  static InitialLevel? _parseInitialLevel(String? name) {
    if (name == null) return null;
    return InitialLevel.values.where((l) => l.name == name).firstOrNull;
  }
}
