part of '../providers.dart';

// 5. Lesson State Notifier
class LessonSessionState {
  final Lesson? lesson;
  final bool isLoading;
  final bool isCompleted;
  final int currentStepIndex;
  final int? selectedOptionIndex;
  final String textAnswer;
  final Map<String, String> selectedMatchPairs;
  final String? activeMatchLeftId;
  final List<String> selectedOrderTokens;
  final Set<String> checkedRubricIds;
  final Set<String> completedComputerActivityStepIds;
  final LessonAnswerResult? answerResult;
  final int? officialXpAwarded;
  final Map<String, int> consecutiveMistakesBySkill;
  final Map<String, int> consecutiveMistakesByQuestion;
  final bool isSubmittingAnswer;
  final bool showReinforcementSheet;
  final ReinforcementResult? reinforcementResult;
  final String? answerError;
  final String? lessonError;

  const LessonSessionState({
    this.lesson,
    this.isLoading = false,
    this.isCompleted = false,
    this.currentStepIndex = 0,
    this.selectedOptionIndex,
    this.textAnswer = '',
    this.selectedMatchPairs = const {},
    this.activeMatchLeftId,
    this.selectedOrderTokens = const [],
    this.checkedRubricIds = const {},
    this.completedComputerActivityStepIds = const {},
    this.answerResult,
    this.officialXpAwarded,
    this.consecutiveMistakesBySkill = const {},
    this.consecutiveMistakesByQuestion = const {},
    this.isSubmittingAnswer = false,
    this.showReinforcementSheet = false,
    this.reinforcementResult,
    this.answerError,
    this.lessonError,
  });

  LessonSessionState copyWith({
    Lesson? lesson,
    bool? isLoading,
    bool? isCompleted,
    int? currentStepIndex,
    int? selectedOptionIndex,
    String? textAnswer,
    Map<String, String>? selectedMatchPairs,
    String? activeMatchLeftId,
    List<String>? selectedOrderTokens,
    Set<String>? checkedRubricIds,
    Set<String>? completedComputerActivityStepIds,
    LessonAnswerResult? answerResult,
    int? officialXpAwarded,
    Map<String, int>? consecutiveMistakesBySkill,
    Map<String, int>? consecutiveMistakesByQuestion,
    bool? isSubmittingAnswer,
    bool? showReinforcementSheet,
    ReinforcementResult? reinforcementResult,
    String? answerError,
    String? lessonError,
    bool clearAnswerResult = false,
    bool clearAnswerError = false,
    bool clearSelectedOption = false,
    bool clearTextAnswer = false,
    bool clearRichExerciseState = false,
    bool clearActiveMatchLeftId = false,
    bool clearReinforcementResult = false,
  }) {
    return LessonSessionState(
      lesson: lesson ?? this.lesson,
      isLoading: isLoading ?? this.isLoading,
      isCompleted: isCompleted ?? this.isCompleted,
      currentStepIndex: currentStepIndex ?? this.currentStepIndex,
      selectedOptionIndex: clearSelectedOption
          ? null
          : (selectedOptionIndex ?? this.selectedOptionIndex),
      textAnswer: clearTextAnswer ? '' : (textAnswer ?? this.textAnswer),
      selectedMatchPairs: clearRichExerciseState
          ? const {}
          : (selectedMatchPairs ?? this.selectedMatchPairs),
      activeMatchLeftId: (clearRichExerciseState || clearActiveMatchLeftId)
          ? null
          : (activeMatchLeftId ?? this.activeMatchLeftId),
      selectedOrderTokens: clearRichExerciseState
          ? const []
          : (selectedOrderTokens ?? this.selectedOrderTokens),
      checkedRubricIds: clearRichExerciseState
          ? const {}
          : (checkedRubricIds ?? this.checkedRubricIds),
      completedComputerActivityStepIds:
          completedComputerActivityStepIds ??
          this.completedComputerActivityStepIds,
      answerResult: clearAnswerResult
          ? null
          : (answerResult ?? this.answerResult),
      officialXpAwarded: clearAnswerResult
          ? null
          : (officialXpAwarded ?? this.officialXpAwarded),
      consecutiveMistakesBySkill:
          consecutiveMistakesBySkill ?? this.consecutiveMistakesBySkill,
      consecutiveMistakesByQuestion:
          consecutiveMistakesByQuestion ?? this.consecutiveMistakesByQuestion,
      isSubmittingAnswer: isSubmittingAnswer ?? this.isSubmittingAnswer,
      showReinforcementSheet:
          showReinforcementSheet ?? this.showReinforcementSheet,
      reinforcementResult: clearReinforcementResult
          ? null
          : (reinforcementResult ?? this.reinforcementResult),
      answerError: clearAnswerError ? null : (answerError ?? this.answerError),
      lessonError: lessonError ?? this.lessonError,
    );
  }
}

class LessonSessionNotifier extends StateNotifier<LessonSessionState> {
  final Ref ref;
  final String? sessionScope;
  int _lessonGeneration = 0;
  int _stepGeneration = 0;
  int _answerGeneration = 0;
  final Set<String> _passedQuestionIds = {};
  final Map<String, LessonAnswerResult> _pendingSubmittedResults = {};
  final Map<String, AnswerAttemptRecord> _pendingReinforcementAttempts = {};
  ReinforcementResult? _completedReinforcement;
  String? _lastLessonId;
  bool _hasUnrefreshedServerAttempt = false;

  bool get _isLoggedOutRemote =>
      sessionScope == null &&
      ref.read(learnerRepositoryProvider).supportsServerPlacementPersistence;

  int get sessionGeneration => _lessonGeneration;
  int get stepGeneration => _stepGeneration;

  bool get hasUnsavedProgress =>
      state.lesson != null &&
      !state.isCompleted &&
      (state.currentStepIndex > 0 ||
          _passedQuestionIds.isNotEmpty ||
          state.selectedOptionIndex != null ||
          state.textAnswer.trim().isNotEmpty ||
          state.selectedMatchPairs.isNotEmpty ||
          state.selectedOrderTokens.isNotEmpty ||
          state.checkedRubricIds.isNotEmpty ||
          state.isSubmittingAnswer);

  LessonSessionNotifier(this.ref, {this.sessionScope})
    : super(const LessonSessionState());

  String? get _accountId {
    final scope = sessionScope;
    if (scope != null && scope.isNotEmpty && scope != 'demo') {
      return scope;
    }
    return ref.read(learnerStateNotifierProvider).valueOrNull?.id;
  }

  String get _storageAccountScope {
    final id = _accountId?.trim();
    return (id != null && id.isNotEmpty) ? id : 'demo';
  }

  String _resolveLocale(String? uiLocale) =>
      uiLocale ??
      ((ref.read(appSettingsProvider).localeCode == 'ru' ||
              _isRuPlatformLocale())
          ? 'ru'
          : 'uz');

  static Map<String, dynamic> _lessonResultToJson(LessonAnswerResult r) => {
    'isCorrect': r.isCorrect,
    'selectedOption': r.selectedOption,
    'correctOption': r.correctOption,
    'explanation': r.explanation,
    if (r.optionFeedback != null) 'optionFeedback': r.optionFeedback,
    if (r.newSkillScore != null) 'newSkillScore': r.newSkillScore,
    'xpAwarded': r.xpAwarded,
    if (r.totalXp != null) 'totalXp': r.totalXp,
    if (r.totalAttempts != null) 'totalAttempts': r.totalAttempts,
    if (r.effectiveAttemptCount != null)
      'effectiveAttemptCount': r.effectiveAttemptCount,
    if (r.streakDays != null) 'streakDays': r.streakDays,
    if (r.lastActiveDate != null) 'lastActiveDate': r.lastActiveDate,
    'alreadyProcessed': r.alreadyProcessed,
    if (r.idempotencyKey != null) 'idempotencyKey': r.idempotencyKey,
  };

  static LessonAnswerResult? _lessonResultFromJson(Object? raw) {
    if (raw is! Map) return null;
    final isCorrect = raw['isCorrect'];
    final selectedOption = raw['selectedOption'];
    final correctOption = raw['correctOption'];
    final explanation = raw['explanation'];
    if (isCorrect is! bool ||
        selectedOption is! String ||
        correctOption is! String ||
        explanation is! String) {
      return null;
    }
    return LessonAnswerResult(
      isCorrect: isCorrect,
      selectedOption: selectedOption,
      correctOption: correctOption,
      explanation: explanation,
      optionFeedback: raw['optionFeedback'] is String
          ? raw['optionFeedback'] as String
          : null,
      newSkillScore: raw['newSkillScore'] is num
          ? (raw['newSkillScore'] as num).toInt()
          : null,
      xpAwarded: raw['xpAwarded'] is num
          ? (raw['xpAwarded'] as num).toInt()
          : 0,
      totalXp: raw['totalXp'] is num
          ? (raw['totalXp'] as num).toInt()
          : null,
      totalAttempts: raw['totalAttempts'] is num
          ? (raw['totalAttempts'] as num).toInt()
          : null,
      effectiveAttemptCount: raw['effectiveAttemptCount'] is num
          ? (raw['effectiveAttemptCount'] as num).toInt()
          : null,
      streakDays: raw['streakDays'] is num
          ? (raw['streakDays'] as num).toInt()
          : null,
      lastActiveDate: raw['lastActiveDate'] is String
          ? raw['lastActiveDate'] as String
          : null,
      alreadyProcessed: raw['alreadyProcessed'] == true,
      idempotencyKey: raw['idempotencyKey'] is String
          ? raw['idempotencyKey'] as String
          : null,
    );
  }

  static Map<String, dynamic> _attemptRecordToJson(AnswerAttemptRecord a) => {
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
    if (a.totalXp != null) 'totalXp': a.totalXp,
    if (a.totalAttempts != null) 'totalAttempts': a.totalAttempts,
    if (a.effectiveAttemptCount != null)
      'effectiveAttemptCount': a.effectiveAttemptCount,
    if (a.streakDays != null) 'streakDays': a.streakDays,
    if (a.lastActiveDate != null) 'lastActiveDate': a.lastActiveDate,
    'alreadyProcessed': a.alreadyProcessed,
    if (a.idempotencyKey != null) 'idempotencyKey': a.idempotencyKey,
  };

  static AnswerAttemptRecord? _attemptRecordFromJson(Object? raw) {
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
          ? (raw['newSkillScore'] as num).toInt()
          : null,
      xpAwarded:
          raw['xpAwarded'] is num ? (raw['xpAwarded'] as num).toInt() : 0,
      totalXp: raw['totalXp'] is num ? (raw['totalXp'] as num).toInt() : null,
      totalAttempts: raw['totalAttempts'] is num
          ? (raw['totalAttempts'] as num).toInt()
          : null,
      effectiveAttemptCount: raw['effectiveAttemptCount'] is num
          ? (raw['effectiveAttemptCount'] as num).toInt()
          : null,
      streakDays: raw['streakDays'] is num
          ? (raw['streakDays'] as num).toInt()
          : null,
      lastActiveDate: raw['lastActiveDate'] is String
          ? raw['lastActiveDate'] as String
          : null,
      alreadyProcessed: raw['alreadyProcessed'] == true,
      idempotencyKey: raw['idempotencyKey'] is String
          ? raw['idempotencyKey'] as String
          : null,
    );
  }

  ({
    int? selectedOptionIndex,
    String textAnswer,
    Map<String, String> selectedMatchPairs,
    List<String> selectedOrderTokens,
  }) _extractPendingStepInputs(
    Lesson lesson,
    int stepIndex,
    Map<String, dynamic>? pending,
  ) {
    if (pending == null ||
        stepIndex < 0 ||
        stepIndex >= lesson.steps.length) {
      return (
        selectedOptionIndex: null,
        textAnswer: '',
        selectedMatchPairs: const {},
        selectedOrderTokens: const [],
      );
    }
    final question = lesson.steps[stepIndex].interactiveQuestion;
    if (question == null) {
      return (
        selectedOptionIndex: null,
        textAnswer: '',
        selectedMatchPairs: const {},
        selectedOrderTokens: const [],
      );
    }
    final rawIndex = pending['selectedIndex'];
    final selectedOptionIndex =
        question.usesOptionSelection &&
            rawIndex is num &&
            rawIndex.toInt() >= 0 &&
            rawIndex.toInt() < question.options.length
        ? rawIndex.toInt()
        : null;
    final textAnswer =
        (question.usesTextEvaluation || question.isSelfAssessed) &&
            pending['selectedText'] is String
        ? pending['selectedText'] as String
        : '';
    final rawPairs = pending['matchedPairs'];
    final selectedMatchPairs =
        question.mode == QuestionMode.wordMatch && rawPairs is Map
        ? {
            for (final e in rawPairs.entries)
              if (e.key is String && e.value is String)
                e.key as String: e.value as String,
          }
        : const <String, String>{};
    final rawTokens = pending['orderedTokens'];
    final selectedOrderTokens =
        question.mode == QuestionMode.sentenceOrder && rawTokens is List
        ? rawTokens.whereType<String>().toList(growable: false)
        : const <String>[];
    return (
      selectedOptionIndex: selectedOptionIndex,
      textAnswer: textAnswer,
      selectedMatchPairs: selectedMatchPairs,
      selectedOrderTokens: selectedOrderTokens,
    );
  }

  LessonSessionState _applyStepWithPendingSync(
    Lesson lesson,
    int targetStepIndex,
  ) {
    final qId = (targetStepIndex >= 0 && targetStepIndex < lesson.steps.length)
        ? lesson.steps[targetStepIndex].interactiveQuestion?.id
        : null;
    final pending = qId != null
        ? ref.read(localStorageServiceProvider).getPendingAttemptSync(
            accountScope: _storageAccountScope,
            courseId: lesson.courseId,
            lessonId: lesson.id,
            questionId: qId,
          )
        : null;
    final restored = _extractPendingStepInputs(
      lesson,
      targetStepIndex,
      pending,
    );
    return state.copyWith(
      currentStepIndex: targetStepIndex,
      selectedOptionIndex: restored.selectedOptionIndex,
      clearSelectedOption: restored.selectedOptionIndex == null,
      textAnswer: restored.textAnswer,
      clearTextAnswer: restored.textAnswer.isEmpty,
      selectedMatchPairs: restored.selectedMatchPairs,
      selectedOrderTokens: restored.selectedOrderTokens,
      clearRichExerciseState:
          restored.selectedMatchPairs.isEmpty &&
          restored.selectedOrderTokens.isEmpty,
      clearActiveMatchLeftId: true,
      clearAnswerResult: true,
      clearAnswerError: true,
      clearReinforcementResult: true,
      showReinforcementSheet: false,
    );
  }

  Future<void> startLesson(String lessonId, {String? uiLocale}) async {
    if (_isLoggedOutRemote) return;
    final generation = ++_lessonGeneration;
    _stepGeneration++;
    _answerGeneration++;
    _passedQuestionIds.clear();
    _pendingSubmittedResults.clear();
    _pendingReinforcementAttempts.clear();
    _completedReinforcement = null;
    _hasUnrefreshedServerAttempt = false;
    _lastLessonId = lessonId;
    final resolvedLocale = _resolveLocale(uiLocale);
    state = const LessonSessionState(isLoading: true);
    final startUseCase = ref.read(startLessonUseCaseProvider);
    try {
      final lesson = await startUseCase.execute(lessonId);
      if (!mounted || generation != _lessonGeneration) return;
      final profile = ref.read(learnerStateNotifierProvider).valueOrNull;
      final alreadyCompleted =
          profile?.completedLessonIds.contains(lesson.id) ?? false;
      final storage = ref.read(localStorageServiceProvider);
      final validStepQuestionIds = lesson.steps
          .map((s) => s.interactiveQuestion?.id)
          .whereType<String>()
          .toSet();
      if (alreadyCompleted) {
        await storage.clearPassedLessonQuestionIds(
          accountScope: _storageAccountScope,
          courseId: lesson.courseId,
          lessonId: lesson.id,
        );
        for (final qId in validStepQuestionIds) {
          await storage.clearPendingAttempt(
            accountScope: _storageAccountScope,
            courseId: lesson.courseId,
            lessonId: lesson.id,
            questionId: qId,
          );
        }
        await LessonReadingPositionStore.clearStepIndex(
          lesson,
          accountId: _accountId,
        );
      } else {
        final persistedPassed = await storage.getPassedLessonQuestionIds(
          accountScope: _storageAccountScope,
          courseId: lesson.courseId,
          lessonId: lesson.id,
        );
        _passedQuestionIds.addAll(
          persistedPassed.where(validStepQuestionIds.contains),
        );
      }
      if (!mounted || generation != _lessonGeneration) return;
      final needsReview =
          lesson.requiresMastery &&
          (ref
                  .read(roadmapStateNotifierProvider)
                  .valueOrNull
                  ?.nodes
                  .any(
                    (node) =>
                        node.targetLessonId == lesson.id &&
                        node.status == NodeStatus.reinforcement,
                  ) ??
              false);
      final int rawRestoredStep;
      if (alreadyCompleted) {
        rawRestoredStep = 0;
      } else if (needsReview) {
        final workedIdx = lesson.steps.indexWhere(
          (step) => step.type == LessonStepType.visualExample,
        );
        rawRestoredStep = workedIdx < 0 ? 0 : workedIdx;
      } else {
        rawRestoredStep = await LessonReadingPositionStore.readStepIndex(
          lesson,
          accountId: _accountId,
          passedQuestionIds: _passedQuestionIds,
        );
      }
      final restoredStep = lesson.steps.isEmpty
          ? 0
          : rawRestoredStep.clamp(0, lesson.steps.length - 1);
      final restoredQuestionId = lesson.steps.isEmpty
          ? null
          : lesson.steps[restoredStep].interactiveQuestion?.id;
      final pendingOnRestoredStep =
          (!alreadyCompleted && restoredQuestionId != null)
          ? await storage.getPendingAttempt(
              accountScope: _storageAccountScope,
              courseId: lesson.courseId,
              lessonId: lesson.id,
              questionId: restoredQuestionId,
            )
          : null;
      if (!mounted || generation != _lessonGeneration) return;
      final restoredInputs = _extractPendingStepInputs(
        lesson,
        restoredStep,
        pendingOnRestoredStep,
      );
      state = LessonSessionState(
        lesson: lesson,
        currentStepIndex: restoredStep,
        selectedOptionIndex: restoredInputs.selectedOptionIndex,
        textAnswer: restoredInputs.textAnswer,
        selectedMatchPairs: restoredInputs.selectedMatchPairs,
        selectedOrderTokens: restoredInputs.selectedOrderTokens,
        answerResult: null,
        isSubmittingAnswer: false,
        lessonError: null,
      );
    } on FormatException catch (error) {
      if (!mounted || generation != _lessonGeneration) return;
      state = LessonSessionState(lessonError: error.message);
    } catch (error, stackTrace) {
      AppLogger.warn('LessonSessionNotifier', 'Failed to open lesson', error, stackTrace);
      if (!mounted || generation != _lessonGeneration) return;
      // Missing/invalid lesson: expose an empty session so the screen can show
      // a recoverable localized empty-state instead of crashing or showing
      // another course's content.
      state = LessonSessionState(
        lesson: null,
        lessonError: resolvedLocale == 'ru'
            ? 'Не удалось загрузить данные урока. Попробуйте снова.'
            : 'Dars ma’lumotlari yuklanmadi. Qayta urinib köring.',
      );
    }
  }

  Future<void> retryStartLesson({String? uiLocale}) async {
    final lessonId = _lastLessonId;
    if (lessonId != null) await startLesson(lessonId, uiLocale: uiLocale);
  }

  static QuestionMode _generatedQuestionMode(Object? raw) {
    final normalized = raw?.toString().trim().toLowerCase().replaceAll('_', '');
    switch (normalized) {
      case 'textinput':
        return QuestionMode.textInput;
      case 'fillblank':
        return QuestionMode.fillBlank;
      default:
        return QuestionMode.multipleChoice;
    }
  }

  static QuestionDifficulty _generatedDifficulty(Object? raw) {
    switch (raw?.toString().trim().toLowerCase()) {
      case 'easy':
      case 'oson':
        return QuestionDifficulty.easy;
      case 'hard':
      case 'qiyin':
        return QuestionDifficulty.hard;
      default:
        return QuestionDifficulty.medium;
    }
  }

  static LessonStepType _generatedStepType(Object? raw) {
    final normalized = raw?.toString().trim().toLowerCase().replaceAll('_', '');
    switch (normalized) {
      case 'formula':
        return LessonStepType.formula;
      case 'visualexample':
        return LessonStepType.visualExample;
      case 'audiosimulation':
        return LessonStepType.audioSimulation;
      case 'flashcard':
        return LessonStepType.flashcard;
      case 'interactivequestion':
        return LessonStepType.interactiveQuestion;
      case 'concept':
      default:
        return LessonStepType.concept;
    }
  }

  Future<Lesson?> startGeneratedLesson({
    required String courseId,
    required String skillId,
    String? topic,
    String? level,
    String? difficulty,
    int? learnerScore,
    List<String> recentMistakes = const [],
    String? uiLocale,
  }) async {
    if (_isLoggedOutRemote) return null;
    final generation = ++_lessonGeneration;
    _stepGeneration++;
    _answerGeneration++;
    _passedQuestionIds.clear();
    _pendingSubmittedResults.clear();
    _pendingReinforcementAttempts.clear();
    _completedReinforcement = null;
    _hasUnrefreshedServerAttempt = false;
    _lastLessonId = null;
    final resolvedLocale = _resolveLocale(uiLocale);
    state = const LessonSessionState(isLoading: true);

    try {
      final response = await ref.read(aiTutorServiceProvider).generateLesson(
        GenerateLessonRequest(
          courseId: courseId,
          skillId: skillId,
          topic: topic,
          level: level,
          difficulty: difficulty,
          learnerScore: learnerScore,
          language: resolvedLocale,
          recentMistakes: recentMistakes,
        ),
      );
      if (!mounted || generation != _lessonGeneration) return null;
      if (response.steps.isEmpty || response.questions.isEmpty) {
        throw FormatException(
          resolvedLocale == 'ru'
              ? 'Не удалось сформировать практический урок.'
              : 'AI amaliy dars bosqichlari shakllanmadi.',
        );
      }

      final allowLocalKey =
          SupabaseConfig.isDemoModeActive && response.isDeterministicFallback;
      final mappedQuestions = <Question>[];
      for (var i = 0; i < response.questions.length; i++) {
        final item = response.questions[i];
        if (item is GeneratedQuestionResponse) {
          mappedQuestions.add(
            Question(
              id: item.id,
              practiceItemId: item.practiceItemId ?? item.id,
              courseId: response.courseId,
              skillId: item.skillId.isNotEmpty ? item.skillId : response.skillId,
              text: item.text,
              options: item.options,
              correctIndex: -1,
              difficulty: _generatedDifficulty(item.difficulty),
              explanation: '',
              formulaLatex: item.formulaLatex,
            ),
          );
        } else if (item is Map) {
          final raw = Map<String, dynamic>.from(item);
          final id = (raw['id'] as String?)?.trim();
          final text = (raw['text'] as String?)?.trim();
          if (id == null || id.isEmpty || text == null || text.isEmpty) {
            continue;
          }
          final mode = _generatedQuestionMode(
            raw['mode'] ?? raw['questionType'] ?? raw['question_type'],
          );
          final options = (raw['options'] is List)
              ? (raw['options'] as List<Object?>)
                  .whereType<String>()
                  .toList(growable: false)
              : const <String>[];
          final rawAccepted =
              raw['acceptedAnswers'] ?? raw['accepted_answers'];
          final accepted = rawAccepted is List
              ? rawAccepted.whereType<String>().toList(growable: false)
              : const <String>[];
          final rawCorrectIndex = (raw['correctIndex'] as num?)?.toInt();
          mappedQuestions.add(
            Question(
              id: id,
              practiceItemId:
                  (raw['practiceItemId'] as String?) ??
                  (raw['practice_item_id'] as String?) ??
                  id,
              courseId: response.courseId,
              skillId: ((raw['skillId'] as String?)?.trim().isNotEmpty == true)
                  ? (raw['skillId'] as String).trim()
                  : response.skillId,
              evaluationMode:
                  (raw['evaluationMode'] as String?) ??
                  (raw['evaluation_mode'] as String?) ??
                  'deterministic',
              text: text,
              textRu: (raw['textRu'] as String?) ?? (raw['text_ru'] as String?),
              mode: mode,
              options: options,
              correctIndex: (allowLocalKey &&
                      rawCorrectIndex != null &&
                      rawCorrectIndex >= 0 &&
                      rawCorrectIndex < options.length)
                  ? rawCorrectIndex
                  : -1,
              acceptedAnswers: accepted,
              media: LessonMedia.tryParse(raw['media']),
              difficulty: _generatedDifficulty(raw['difficulty']),
              explanation: (raw['explanation'] as String?) ?? '',
              explanationRu:
                  (raw['explanationRu'] as String?) ??
                  (raw['explanation_ru'] as String?),
              wrongFeedback:
                  (raw['wrongFeedback'] as String?) ??
                  (raw['wrong_feedback'] as String?),
              wrongFeedbackRu:
                  (raw['wrongFeedbackRu'] as String?) ??
                  (raw['wrong_feedback_ru'] as String?),
              formulaLatex:
                  (raw['formulaLatex'] as String?) ??
                  (raw['formula_latex'] as String?),
            ),
          );
        }
      }
      if (mappedQuestions.isEmpty) {
        throw FormatException(
          resolvedLocale == 'ru'
              ? 'В сгенерированном уроке отсутствуют вопросы.'
              : 'Yaratilgan darsda amaliy savollar topilmadi.',
        );
      }

      final mappedSteps = <LessonStep>[];
      for (var i = 0; i < response.steps.length; i++) {
        final rawItem = response.steps[i];
        if (rawItem is! Map) continue;
        final rawStep = Map<String, dynamic>.from(rawItem);
        final stepType = _generatedStepType(rawStep['type']);
        final rawFormula = rawStep['formulaData'] ?? rawStep['formula_data'];
        LessonFormulaData? formulaData;
        if (rawFormula is Map) {
          final fm = Map<String, dynamic>.from(rawFormula);
          final vars = fm['variables'] is List
              ? (fm['variables'] as List<Object?>)
                  .whereType<Map<Object?, Object?>>()
                  .map(
                    (v) => Map<String, String>.from(
                      v.map((k, val) => MapEntry(k.toString(), val.toString())),
                    ),
                  )
                  .toList(growable: false)
              : const <Map<String, String>>[];
          formulaData = LessonFormulaData(
            latex: (fm['latex'] as String?) ?? '',
            description: (fm['description'] as String?) ?? '',
            variables: vars,
          );
        }
        final rawVisual =
            rawStep['visualModelData'] ?? rawStep['visual_model_data'];
        LessonVisualModelData? visualData;
        if (rawVisual is Map) {
          final vm = Map<String, dynamic>.from(rawVisual);
          visualData = LessonVisualModelData(
            type: (vm['type'] as String?) ?? '',
            functionExpr:
                (vm['functionExpr'] as String?) ??
                (vm['function_expr'] as String?),
            k: (vm['k'] as num?)?.toDouble(),
            b: (vm['b'] as num?)?.toDouble(),
            audioTranscript:
                (vm['audioTranscript'] as String?) ??
                (vm['audio_transcript'] as String?),
            speakerName:
                (vm['speakerName'] as String?) ??
                (vm['speaker_name'] as String?),
          );
        }
        final rawInlineQ =
            rawStep['interactiveQuestion'] ?? rawStep['interactive_question'];
        Question? stepQuestion;
        if (rawInlineQ is Map) {
          final inlineId = (rawInlineQ['id'] as String?)?.trim();
          stepQuestion =
              (inlineId != null
                  ? mappedQuestions.where((q) => q.id == inlineId).firstOrNull
                  : null) ??
              mappedQuestions.first;
        } else if (stepType == LessonStepType.interactiveQuestion ||
            i == response.steps.length - 1) {
          stepQuestion = mappedQuestions.first;
        }
        final highlights = rawStep['highlightNotes'] is List
            ? (rawStep['highlightNotes'] as List<Object?>)
                .whereType<String>()
                .toList(growable: false)
            : null;

        mappedSteps.add(
          LessonStep(
            id: (rawStep['id'] as String?) ?? 'gen_step_${i + 1}',
            stepNumber: (rawStep['stepNumber'] as num?)?.toInt() ?? (i + 1),
            type: stepType,
            title: (rawStep['title'] as String?) ?? '${i + 1}',
            content: (rawStep['content'] as String?) ?? '',
            highlightNotes: highlights,
            formulaData: formulaData,
            visualModelData: visualData,
            media: LessonMedia.tryParse(rawStep['media']),
            interactiveQuestion: stepQuestion,
          ),
        );
      }

      if (mappedSteps.isEmpty) {
        throw FormatException(
          resolvedLocale == 'ru'
              ? 'Шаги практического урока не найдены.'
              : 'Amaliy dars bosqichlari topilmadi.',
        );
      }

      final lesson = Lesson(
        id: response.lessonId,
        courseId: response.courseId,
        skillId: response.skillId,
        title: response.title,
        estimatedMinutes:
            response.estimatedMinutes > 0 ? response.estimatedMinutes : 15,
        summary: response.summary,
        steps: mappedSteps,
        reinforcementExercise: mappedQuestions.length > 1
            ? mappedQuestions[1]
            : mappedQuestions.first,
        isAiGenerated: response.isAiGenerated,
        isDeterministicFallback: response.isDeterministicFallback,
        isFormativeOnly: true,
      );

      state = LessonSessionState(lesson: lesson);
      return lesson;
    } on AITutorUnavailableException catch (error) {
      if (!mounted || generation != _lessonGeneration) return null;
      state = LessonSessionState(lesson: null, lessonError: error.message);
      return null;
    } on FormatException catch (error) {
      if (!mounted || generation != _lessonGeneration) return null;
      state = LessonSessionState(lessonError: error.message);
      return null;
    } catch (error, stackTrace) {
      AppLogger.warn('LessonSessionNotifier', 'Failed during lesson step transition', error, stackTrace);
      if (!mounted || generation != _lessonGeneration) return null;
      state = LessonSessionState(
        lesson: null,
        lessonError: resolvedLocale == 'ru'
            ? 'Не удалось создать практический урок. Попробуйте снова.'
            : 'AI amaliy darsni yaratib bo‘lmadi. Qayta urinib ko‘ring.',
      );
      return null;
    }
  }

  Future<void> nextStep({String? uiLocale}) async {
    if (_isLoggedOutRemote) return;
    final lesson = state.lesson;
    if (lesson == null || state.isSubmittingAnswer || state.isCompleted) return;
    final resolvedLocale = _resolveLocale(uiLocale);
    final activeStep = lesson.steps[state.currentStepIndex];
    if (activeStep.computerActivity != null &&
        !state.completedComputerActivityStepIds.contains(activeStep.id)) {
      state = state.copyWith(
        answerError: resolvedLocale == 'ru'
            ? 'Сначала выполните практическое задание.'
            : 'Keyingi bosqichga o‘tishdan oldin amaliy mashqni bajaring.',
      );
      return;
    }
    if (state.currentStepIndex < lesson.steps.length - 1) {
      final nextIndex = state.currentStepIndex + 1;
      _stepGeneration++;
      _answerGeneration++;
      state = _applyStepWithPendingSync(lesson, nextIndex);
      unawaited(
        LessonReadingPositionStore.saveStepIndex(
          lesson,
          nextIndex,
          accountId: _accountId,
          passedQuestionIds: Set<String>.from(_passedQuestionIds),
        ),
      );
      return;
    }

    final session = _lessonGeneration;
    final step = _stepGeneration;
    final answer = ++_answerGeneration;
    state = state.copyWith(isSubmittingAnswer: true, clearAnswerError: true);
    try {
      await _completeLesson(
        lesson,
        session,
        step,
        answer,
        uiLocale: resolvedLocale,
      );
      if (!_isCurrent(session, step, answer)) return;
      state = state.copyWith(isSubmittingAnswer: false);
    } catch (error, stackTrace) {
      AppLogger.warn('LessonSessionNotifier', 'Failed to submit lesson answer', error, stackTrace);
      if (!_isCurrent(session, step, answer)) return;
      state = state.copyWith(
        isSubmittingAnswer: false,
        answerError: resolvedLocale == 'ru'
            ? 'Не удалось завершить урок. Попробуйте снова.'
            : 'Darsni yakunlab bölmadi. Qayta urinib köring.',
      );
    }
  }

  void previousStep() {
    final lesson = state.lesson;
    if (lesson == null || state.isSubmittingAnswer || state.isCompleted) return;
    if (state.currentStepIndex > 0) {
      final prevIndex = state.currentStepIndex - 1;
      _stepGeneration++;
      _answerGeneration++;
      state = _applyStepWithPendingSync(lesson, prevIndex);
      unawaited(
        LessonReadingPositionStore.saveStepIndex(
          lesson,
          prevIndex,
          accountId: _accountId,
          passedQuestionIds: Set<String>.from(_passedQuestionIds),
        ),
      );
    }
  }

  void markComputerActivityCompleted(String stepId) {
    final step = state.lesson?.steps
        .where((candidate) => candidate.id == stepId)
        .firstOrNull;
    if (step?.computerActivity == null) return;
    state = state.copyWith(
      completedComputerActivityStepIds: {
        ...state.completedComputerActivityStepIds,
        stepId,
      },
      clearAnswerError: true,
    );
  }

  void resetComputerActivity(String stepId) {
    final completed = {...state.completedComputerActivityStepIds}
      ..remove(stepId);
    state = state.copyWith(
      completedComputerActivityStepIds: completed,
      clearAnswerError: true,
    );
  }

  void reviewWorkedExample() {
    final lesson = state.lesson;
    if (lesson == null || state.isSubmittingAnswer || state.isCompleted) return;
    final index = lesson.steps.indexWhere(
      (step) => step.type == LessonStepType.visualExample,
    );
    final targetIndex = index < 0 ? 0 : index;
    _stepGeneration++;
    _answerGeneration++;
    state = _applyStepWithPendingSync(lesson, targetIndex);
    unawaited(
      LessonReadingPositionStore.saveStepIndex(
        lesson,
        targetIndex,
        accountId: _accountId,
        passedQuestionIds: Set<String>.from(_passedQuestionIds),
      ),
    );
  }

  LessonStep? _activeStep(Lesson lesson) {
    if (lesson.steps.isEmpty ||
        state.currentStepIndex < 0 ||
        state.currentStepIndex >= lesson.steps.length) {
      return null;
    }
    return lesson.steps[state.currentStepIndex];
  }

  void selectOption(int index) {
    final lesson = state.lesson;
    if (lesson == null || state.isSubmittingAnswer || state.isCompleted) return;
    final question = _activeStep(lesson)?.interactiveQuestion;
    if (question == null || index < 0 || index >= question.options.length) {
      return;
    }
    if (!lesson.requiresMastery &&
        state.answerResult != null &&
        !state.answerResult!.isCorrect &&
        state.selectedOptionIndex == index) {
      return;
    }
    state = state.copyWith(
      selectedOptionIndex: index,
      clearAnswerResult: true,
      clearAnswerError: true,
    );
  }

  void setTextAnswer(String value) {
    final lesson = state.lesson;
    if (lesson == null || state.isSubmittingAnswer || state.isCompleted) return;
    state = state.copyWith(
      textAnswer: value,
      clearAnswerResult: true,
      clearAnswerError: true,
    );
  }

  void selectMatchLeft(String leftId) {
    final lesson = state.lesson;
    if (lesson == null || state.isSubmittingAnswer || state.isCompleted) return;
    state = state.copyWith(
      activeMatchLeftId: leftId,
      clearAnswerResult: true,
      clearAnswerError: true,
    );
  }

  void selectMatchRight(String rightText) {
    final lesson = state.lesson;
    if (lesson == null || state.isSubmittingAnswer || state.isCompleted) return;
    final question = _activeStep(lesson)?.interactiveQuestion;
    if (question == null || question.mode != QuestionMode.wordMatch) return;

    var targetLeftId = state.activeMatchLeftId;
    if (targetLeftId == null) {
      for (final pair in question.matchPairs) {
        if (!state.selectedMatchPairs.containsKey(pair.id)) {
          targetLeftId = pair.id;
          break;
        }
      }
      targetLeftId ??=
          question.matchPairs.isNotEmpty ? question.matchPairs.first.id : null;
    }
    if (targetLeftId == null) return;

    final updated = Map<String, String>.from(state.selectedMatchPairs)
      ..[targetLeftId] = rightText;
    state = state.copyWith(
      selectedMatchPairs: updated,
      clearActiveMatchLeftId: true,
      clearAnswerResult: true,
      clearAnswerError: true,
    );
  }

  void clearMatchPairs() {
    if (state.isSubmittingAnswer || state.isCompleted) return;
    state = state.copyWith(
      selectedMatchPairs: const {},
      clearActiveMatchLeftId: true,
      clearAnswerResult: true,
      clearAnswerError: true,
    );
  }

  void addOrderToken(String token) {
    final lesson = state.lesson;
    if (lesson == null || state.isSubmittingAnswer || state.isCompleted) return;
    final updated = List<String>.from(state.selectedOrderTokens)..add(token);
    state = state.copyWith(
      selectedOrderTokens: updated,
      clearAnswerResult: true,
      clearAnswerError: true,
    );
  }

  void removeOrderTokenAt(int index) {
    final lesson = state.lesson;
    if (lesson == null || state.isSubmittingAnswer || state.isCompleted) return;
    if (index < 0 || index >= state.selectedOrderTokens.length) return;
    final updated = List<String>.from(state.selectedOrderTokens)
      ..removeAt(index);
    state = state.copyWith(
      selectedOrderTokens: updated,
      clearAnswerResult: true,
      clearAnswerError: true,
    );
  }

  void resetOrderTokens() {
    if (state.isSubmittingAnswer || state.isCompleted) return;
    state = state.copyWith(
      selectedOrderTokens: const [],
      clearAnswerResult: true,
      clearAnswerError: true,
    );
  }

  void toggleRubricCriterion(String criterionId) {
    final lesson = state.lesson;
    if (lesson == null || state.isSubmittingAnswer) return;
    final updated = Set<String>.from(state.checkedRubricIds);
    if (updated.contains(criterionId)) {
      updated.remove(criterionId);
    } else {
      updated.add(criterionId);
    }
    state = state.copyWith(checkedRubricIds: updated);
  }

  Future<void> submitInteractiveQuiz({String? uiLocale}) async {
    if (_isLoggedOutRemote) return;
    final lesson = state.lesson;
    if (lesson == null || state.isSubmittingAnswer || state.isCompleted) {
      return;
    }
    final resolvedLocale = _resolveLocale(uiLocale);

    final currentStepIndex = state.currentStepIndex;
    final currentStep = _activeStep(lesson);
    final question = currentStep?.interactiveQuestion;
    if (question == null) return;

    final isTextOrSelf =
        question.usesTextEvaluation || question.isSelfAssessed;
    final isWordMatch = question.mode == QuestionMode.wordMatch;
    final isSentenceOrder = question.mode == QuestionMode.sentenceOrder;
    final hasInput = isTextOrSelf
        ? state.textAnswer.trim().isNotEmpty
        : isWordMatch
        ? state.selectedMatchPairs.values.any((v) => v.trim().isNotEmpty)
        : isSentenceOrder
        ? state.selectedOrderTokens.any((t) => t.trim().isNotEmpty)
        : state.selectedOptionIndex != null;
    if (!hasInput) return;

    final selectedIndex = question.usesOptionSelection
        ? state.selectedOptionIndex!
        : 0;
    final selectedText = isTextOrSelf ? state.textAnswer.trim() : null;
    final checkedCriteriaSnapshot = question.isSelfAssessed
        ? (state.checkedRubricIds.toList()..sort())
        : null;
    final inputKey = question.isSelfAssessed
        ? '$selectedText|${(checkedCriteriaSnapshot ?? const <String>[]).join(',')}'
        : isTextOrSelf
        ? selectedText!
        : isWordMatch
        ? (state.selectedMatchPairs.entries
                .map((e) => '${e.key}=${e.value}')
                .toList()
              ..sort())
            .join('&')
        : isSentenceOrder
        ? state.selectedOrderTokens.join('\u0001')
        : '$selectedIndex';
    final session = _lessonGeneration;
    final step = _stepGeneration;
    final cacheKey = '$currentStepIndex:${question.id}:$inputKey';

    final generation = ++_answerGeneration;
    state = state.copyWith(
      isSubmittingAnswer: true,
      clearAnswerResult: true,
      clearAnswerError: true,
    );

    var justSubmitted = false;
    final storage = ref.read(localStorageServiceProvider);
    final accountScope = _storageAccountScope;
    final matchedPairsSnapshot = isWordMatch
        ? Map<String, String>.from(state.selectedMatchPairs)
        : null;
    final orderedTokensSnapshot = isSentenceOrder
        ? List<String>.from(state.selectedOrderTokens)
        : null;
    try {
      if (!_isCurrent(session, step, generation)) return;
      var result = _pendingSubmittedResults[cacheKey];
      final existingPending = await storage.getPendingAttempt(
        accountScope: accountScope,
        courseId: lesson.courseId,
        lessonId: lesson.id,
        questionId: question.id,
      );
      if (!_isCurrent(session, step, generation)) return;
      String? submittedAttemptId;
      if (result == null &&
          existingPending != null &&
          existingPending['payloadSig'] == inputKey &&
          existingPending['status'] == 'graded') {
        result = _lessonResultFromJson(existingPending['cachedLessonResult']);
        if (existingPending['attemptId'] is String) {
          submittedAttemptId = (existingPending['attemptId'] as String).trim();
        }
      }
      if (result == null) {
        final String attemptId;
        if (existingPending != null &&
            existingPending['payloadSig'] == inputKey &&
            existingPending['attemptId'] is String &&
            (existingPending['attemptId'] as String).trim().isNotEmpty) {
          attemptId = (existingPending['attemptId'] as String).trim();
        } else {
          attemptId = generateAttemptUuidV4();
        }
        submittedAttemptId = attemptId;
        final submittingData = <String, dynamic>{
          'managedBySession': true,
          'attemptId': attemptId,
          'payloadSig': inputKey,
          'status': 'submitting',
          'selectedIndex': selectedIndex,
          if (selectedText != null) 'selectedText': selectedText,
          if (matchedPairsSnapshot != null)
            'matchedPairs': matchedPairsSnapshot,
          if (orderedTokensSnapshot != null)
            'orderedTokens': orderedTokensSnapshot,
          'updatedAt': DateTime.now().millisecondsSinceEpoch,
        };
        await storage.setPendingAttempt(
          accountScope: accountScope,
          courseId: lesson.courseId,
          lessonId: lesson.id,
          questionId: question.id,
          data: submittingData,
        );
        if (!_isCurrent(session, step, generation)) return;

        final submitUseCase = ref.read(submitLessonAnswerUseCaseProvider);
        if (lesson.isFormativePractice && question.usesTextEvaluation) {
          final answerText = selectedText!;
          final isCorrect = question.isTextAnswerCorrect(answerText);
          final starterFeedback = isCorrect
              ? null
              : buildStarterFreeTextFeedback(
                  questionId: question.id,
                  rawAnswer: answerText,
                  uiLocale: resolvedLocale,
                );
          final wrongExplanation =
              starterFeedback ??
              question.localizedWrongFeedback(resolvedLocale) ??
              (resolvedLocale == 'ru'
                  ? 'Проверьте правило и попробуйте ещё раз.'
                  : 'Qoidani tekshirib, qayta urinib ko‘ring.');
          result = LessonAnswerResult(
            isCorrect: isCorrect,
            selectedOption: answerText,
            correctOption: '',
            explanation: isCorrect
                ? question.localizedExplanation(resolvedLocale)
                : wrongExplanation,
            optionFeedback: starterFeedback,
          );
        } else if (lesson.isFormativePractice && question.usesOptionSelection) {
          result = await submitUseCase.executeAIPractice(
            question: question,
            lessonId: lesson.id,
            selectedIndex: selectedIndex,
            uiLocale: resolvedLocale,
          );
        } else {
          result = await submitUseCase.execute(
            question: question,
            lessonId: lesson.id,
            selectedIndex: selectedIndex,
            selectedText: selectedText,
            matchedPairs: matchedPairsSnapshot,
            orderedTokens: orderedTokensSnapshot,
            checkedCriteriaIds: checkedCriteriaSnapshot,
            idempotencyKey: attemptId,
            uiLocale: resolvedLocale,
          );
        }
        justSubmitted = true;
        final gradedData = <String, dynamic>{
          ...submittingData,
          'status': 'graded',
          'cachedLessonResult': _lessonResultToJson(result),
          'updatedAt': DateTime.now().millisecondsSinceEpoch,
        };
        if (result.isCorrect) {
          _passedQuestionIds.add(question.id);
          await storage.setPassedLessonQuestionIds(
            accountScope: accountScope,
            courseId: lesson.courseId,
            lessonId: lesson.id,
            questionIds: _passedQuestionIds,
          );
          _pendingSubmittedResults[cacheKey] = result;
        }
        await storage.setPendingAttempt(
          accountScope: accountScope,
          courseId: lesson.courseId,
          lessonId: lesson.id,
          questionId: question.id,
          data: gradedData,
        );
        if (!_isCurrent(session, step, generation)) {
          if (!result.isCorrect ||
              currentStepIndex < lesson.steps.length - 1 ||
              question.isSelfAssessed) {
            await storage.clearPendingAttempt(
              accountScope: accountScope,
              courseId: lesson.courseId,
              lessonId: lesson.id,
              questionId: question.id,
            );
          }
          return;
        }
      }
      final updatedSkillStreaks = Map<String, int>.from(
        state.consecutiveMistakesBySkill,
      );
      final updatedQuestionStreaks = Map<String, int>.from(
        state.consecutiveMistakesByQuestion,
      );
      var roadmapRefreshed = false;
      final completedOnFinalStep =
          result.isCorrect &&
          currentStepIndex == lesson.steps.length - 1 &&
          !question.isSelfAssessed;
      if (result.isCorrect) {
        updatedSkillStreaks[question.skillId] = 0;
        updatedQuestionStreaks[question.id] = 0;
        if (!_passedQuestionIds.contains(question.id)) {
          _passedQuestionIds.add(question.id);
          await storage.setPassedLessonQuestionIds(
            accountScope: accountScope,
            courseId: lesson.courseId,
            lessonId: lesson.id,
            questionIds: _passedQuestionIds,
          );
          if (!_isCurrent(session, step, generation)) return;
        }
        if (completedOnFinalStep) {
          final completed = await _completeLesson(
            lesson,
            session,
            step,
            generation,
            uiLocale: resolvedLocale,
          );
          if (!_isCurrent(session, step, generation)) return;
          if (!completed) {
            if (justSubmitted) {
              await ref
                  .read(learnerStateNotifierProvider.notifier)
                  .loadProfile(
                    isCurrent: () => _isCurrent(session, step, generation),
                  );
              if (!_isCurrent(session, step, generation)) return;
              final activeCourseId =
                  ref.read(courseStateNotifierProvider).activeCourse?.id;
              if (activeCourseId == null || activeCourseId == lesson.courseId) {
                await ref
                    .read(roadmapStateNotifierProvider.notifier)
                    .loadRoadmap(lesson.courseId);
                if (!_isCurrent(session, step, generation)) return;
              }
            }
            state = state.copyWith(
              isSubmittingAnswer: false,
              consecutiveMistakesBySkill: updatedSkillStreaks,
              consecutiveMistakesByQuestion: updatedQuestionStreaks,
            );
            return;
          }
          roadmapRefreshed = true;
        }
      } else {
        updatedSkillStreaks[question.skillId] =
            (updatedSkillStreaks[question.skillId] ?? 0) + 1;
        updatedQuestionStreaks[question.id] =
            (updatedQuestionStreaks[question.id] ?? 0) + 1;
      }
      final isServerAuthoritative = ref
          .read(learnerRepositoryProvider)
          .supportsServerPlacementPersistence;
      if (isServerAuthoritative &&
          !lesson.isFormativePractice &&
          justSubmitted &&
          !completedOnFinalStep) {
        _hasUnrefreshedServerAttempt = true;
      }
      if (!completedOnFinalStep && !lesson.isFormativePractice) {
        if (isServerAuthoritative && result.newSkillScore != null) {
          if (justSubmitted) {
            ref
                .read(learnerStateNotifierProvider.notifier)
                .applyAnswerAttemptDelta(
                  courseId: lesson.courseId,
                  skillId: question.skillId,
                  newSkillScore: result.newSkillScore,
                  xpAwarded: result.xpAwarded,
                  totalXp: result.totalXp,
                  totalAttempts: result.totalAttempts,
                  effectiveAttemptCount: result.effectiveAttemptCount,
                  streakDays: result.streakDays,
                  lastActiveDate: result.lastActiveDate,
                  alreadyProcessed: result.alreadyProcessed,
                  idempotencyKey: result.idempotencyKey ?? submittedAttemptId,
                );
          }
        } else {
          await ref
              .read(learnerStateNotifierProvider.notifier)
              .loadProfile(
                isCurrent: () => _isCurrent(session, step, generation),
              );
          if (!_isCurrent(session, step, generation)) return;
        }
      }
      if (!lesson.isFormativePractice &&
          !roadmapRefreshed &&
          (!isServerAuthoritative || completedOnFinalStep)) {
        final activeCourseId =
            ref.read(courseStateNotifierProvider).activeCourse?.id;
        if (activeCourseId == null || activeCourseId == lesson.courseId) {
          _hasUnrefreshedServerAttempt = false;
          await ref
              .read(roadmapStateNotifierProvider.notifier)
              .loadRoadmap(lesson.courseId);
          if (!_isCurrent(session, step, generation)) return;
        }
      }
      if (!_isCurrent(session, step, generation)) return;
      _pendingSubmittedResults.remove(cacheKey);
      await storage.clearPendingAttempt(
        accountScope: accountScope,
        courseId: lesson.courseId,
        lessonId: lesson.id,
        questionId: question.id,
      );
      if (!_isCurrent(session, step, generation)) return;
      state = state.copyWith(
        isSubmittingAnswer: false,
        answerResult: result,
        officialXpAwarded: lesson.isFormativePractice ? 0 : null,
        consecutiveMistakesBySkill: updatedSkillStreaks,
        consecutiveMistakesByQuestion: updatedQuestionStreaks,
        clearAnswerError: true,
      );
    } catch (error, stackTrace) {
      AppLogger.warn('LessonSessionNotifier', 'Failed to load mistake explanation', error, stackTrace);
      if (!_isCurrent(session, step, generation)) return;
      if (justSubmitted && !lesson.isFormativePractice) {
        await ref
            .read(learnerStateNotifierProvider.notifier)
            .loadProfile(
              isCurrent: () => _isCurrent(session, step, generation),
            );
        if (!_isCurrent(session, step, generation)) return;
      }
      state = state.copyWith(
        isSubmittingAnswer: false,
        answerError: resolvedLocale == 'ru'
            ? 'Не удалось проверить ответ. Проверьте интернет и попробуйте снова.'
            : 'Javobni tekşirib bölmadi. Internetni tekşirib, qayta urinib köring.',
      );
    }
  }

  Future<void> syncRoadmapOnLessonExitIfNeeded() async {
    if (!_hasUnrefreshedServerAttempt || _isLoggedOutRemote) return;
    final lesson = state.lesson;
    _hasUnrefreshedServerAttempt = false;
    if (lesson == null || lesson.isFormativePractice || state.isCompleted) {
      return;
    }
    final activeCourseId =
        ref.read(courseStateNotifierProvider).activeCourse?.id;
    if (activeCourseId == null || activeCourseId == lesson.courseId) {
      await ref
          .read(roadmapStateNotifierProvider.notifier)
          .loadRoadmap(lesson.courseId);
    }
  }

  void openReinforcement() {
    if (state.lesson == null ||
        state.lesson!.isFormativePractice ||
        state.isSubmittingAnswer ||
        state.isCompleted) {
      return;
    }
    state = state.copyWith(showReinforcementSheet: true);
  }

  bool _isCurrent(int session, int step, int answer) =>
      mounted &&
      session == _lessonGeneration &&
      step == _stepGeneration &&
      answer == _answerGeneration;

  Future<bool> _completeLesson(
    Lesson lesson,
    int session,
    int step,
    int answer, {
    String uiLocale = 'uz',
  }) async {
    if (!_isCurrent(session, step, answer)) return false;
    final allowMultiSkill = _isIntegratedEnglishLesson(lesson);
    final requiredIds = lesson.steps
        .map((step) => step.interactiveQuestion?.id)
        .whereType<String>()
        .toSet();
    final hasInvalidAssessment = lesson.steps.any((step) {
      final question = step.interactiveQuestion;
      if (question == null) {
        return step.type == LessonStepType.interactiveQuestion;
      }
      final skillMatches =
          question.skillId == lesson.skillId ||
          (allowMultiSkill &&
              lesson.courseId == 'course_eng_01' &&
              question.skillId.startsWith('skill_eng_'));
      final invalidMcq = question.usesOptionSelection &&
          (question.options.length < 2 ||
              question.options.any((option) => option.trim().isEmpty));
      final invalidText = question.usesTextEvaluation &&
          SupabaseConfig.isDemoModeActive &&
          !question.acceptedAnswers.any((answer) => answer.trim().isNotEmpty);
      final invalidWordMatch = question.mode == QuestionMode.wordMatch &&
          question.matchPairs.isEmpty;
      final invalidOrder = question.mode == QuestionMode.sentenceOrder &&
          question.orderedTokens.isEmpty;
      return question.id.trim().isEmpty ||
          question.courseId != lesson.courseId ||
          question.skillId.trim().isEmpty ||
          !skillMatches ||
          question.text.trim().isEmpty ||
          invalidMcq ||
          invalidText ||
          invalidWordMatch ||
          invalidOrder;
    });
    final isComputerLiteracy = lesson.courseId == 'course_computer_literacy_01';
    final requiredComputerActivities = lesson.steps
        .where((step) => step.computerActivity != null)
        .map((step) => step.id)
        .toSet();
    final activityRequirementsMet =
        !isComputerLiteracy ||
        (requiredComputerActivities.isEmpty ||
            state.completedComputerActivityStepIds.containsAll(
              requiredComputerActivities,
            ));
    final requiredCorrectAnswers = isComputerLiteracy
        ? (requiredIds.length * 0.8).ceil()
        : requiredIds.length;
    final assessmentRequirementsMet = isComputerLiteracy
        ? _passedQuestionIds.length >= requiredCorrectAnswers
        : _passedQuestionIds.containsAll(requiredIds);
    if (requiredIds.isEmpty ||
        hasInvalidAssessment ||
        !activityRequirementsMet ||
        (!lesson.requiresMastery && !assessmentRequirementsMet)) {
      state = state.copyWith(
        answerError: uiLocale == 'ru'
            ? (activityRequirementsMet
                  ? (isComputerLiteracy
                        ? 'Ответьте правильно минимум на 80% вопросов урока.'
                        : 'Сначала правильно ответьте на все интерактивные вопросы урока.')
                  : 'Сначала выполните практическое задание урока.')
            : (activityRequirementsMet
                  ? (isComputerLiteracy
                        ? 'Darsni yakunlash uchun savollarning kamida 80 foiziga to‘g‘ri javob bering.'
                        : 'Avval darsdagi barça interaktiv savollarga töğri javob bering.')
                  : 'Darsni yakunlashdan oldin amaliy simulyatsiyani bajaring.'),
      );
      return false;
    }
    if (!lesson.isFormativePractice) {
      await ref
          .read(learnerRepositoryProvider)
          .markLessonCompleted(lesson.id, courseId: lesson.courseId);
      if (!_isCurrent(session, step, answer)) return false;
    }
    final storage = ref.read(localStorageServiceProvider);
    await storage.clearPassedLessonQuestionIds(
      accountScope: _storageAccountScope,
      courseId: lesson.courseId,
      lessonId: lesson.id,
    );
    for (final qId in requiredIds) {
      await storage.clearPendingAttempt(
        accountScope: _storageAccountScope,
        courseId: lesson.courseId,
        lessonId: lesson.id,
        questionId: qId,
      );
    }
    await LessonReadingPositionStore.clearStepIndex(
      lesson,
      accountId: _accountId,
    );
    if (!_isCurrent(session, step, answer)) return false;
    _hasUnrefreshedServerAttempt = false;
    if (!lesson.isFormativePractice) {
      await ref
          .read(learnerStateNotifierProvider.notifier)
          .loadProfile(isCurrent: () => _isCurrent(session, step, answer));
      if (!_isCurrent(session, step, answer)) return false;
      final activeCourseId =
          ref.read(courseStateNotifierProvider).activeCourse?.id;
      if (activeCourseId == null || activeCourseId == lesson.courseId) {
        await ref
            .read(roadmapStateNotifierProvider.notifier)
            .loadRoadmap(lesson.courseId);
        if (!_isCurrent(session, step, answer)) return false;
      }
    }
    state = state.copyWith(isCompleted: true);
    return true;
  }

  Future<ReinforcementResult?> submitReinforcement(
    int selectedIndex, {
    String? selectedText,
    Map<String, String>? matchedPairs,
    List<String>? orderedTokens,
    List<String>? checkedCriteriaIds,
    bool useAlternate = false,
  }) async {
    if (_isLoggedOutRemote) return null;
    final lesson = state.lesson;
    if (lesson == null || state.isSubmittingAnswer || state.isCompleted) {
      return null;
    }
    if (_completedReinforcement != null) return _completedReinforcement;
    final session = _lessonGeneration;
    final step = _stepGeneration;
    final generation = ++_answerGeneration;
    state = state.copyWith(isSubmittingAnswer: true);

    final courseId = lesson.courseId;
    final targetQuestion = (useAlternate && lesson.alternateExercise != null)
        ? lesson.alternateExercise!
        : lesson.reinforcementExercise;
    final allowMultiSkill =
        _isIntegratedEnglishLesson(lesson) &&
        targetQuestion.courseId == courseId &&
        targetQuestion.skillId.startsWith('skill_eng_');
    final skillId = allowMultiSkill ? targetQuestion.skillId : lesson.skillId;

    try {
      if (!_isCurrent(session, step, generation)) return null;
      final reinforcementNodeId = deriveCanonicalReinforcementNodeId(
        roadmap: ref.read(roadmapStateNotifierProvider).valueOrNull,
        courseId: courseId,
        skillId: skillId,
        lessonId: lesson.id,
      );
      final sortedReinfCriteria = targetQuestion.isSelfAssessed
          ? ([...(checkedCriteriaIds ?? const <String>[])]..sort())
          : null;
      final reinfInputSig = targetQuestion.isSelfAssessed
          ? 'self:${(selectedText ?? '').trim()}|${(sortedReinfCriteria ?? const <String>[]).join(',')}'
          : selectedText != null
          ? 'txt:${selectedText.trim()}'
          : matchedPairs != null
          ? 'pairs:${(matchedPairs.entries.map((e) => '${e.key}=${e.value}').toList()..sort()).join('&')}'
          : orderedTokens != null
          ? 'ord:${orderedTokens.join('\u0001')}'
          : 'idx:$selectedIndex';
      final reinfCacheKey =
          '$reinforcementNodeId:${targetQuestion.id}:$reinfInputSig';
      final storage = ref.read(localStorageServiceProvider);
      final accountScope = _storageAccountScope;
      final existingPending = await storage.getPendingAttempt(
        accountScope: accountScope,
        courseId: courseId,
        lessonId: reinforcementNodeId,
        questionId: targetQuestion.id,
      );
      if (!_isCurrent(session, step, generation)) return null;
      var cachedAttempt = _pendingReinforcementAttempts[reinfCacheKey];
      if (cachedAttempt == null &&
          existingPending != null &&
          existingPending['payloadSig'] == reinfInputSig &&
          existingPending['status'] == 'graded') {
        cachedAttempt = _attemptRecordFromJson(
          existingPending['cachedAttempt'],
        );
      }
      final String attemptId;
      if (existingPending != null &&
          existingPending['payloadSig'] == reinfInputSig &&
          existingPending['attemptId'] is String &&
          (existingPending['attemptId'] as String).trim().isNotEmpty) {
        attemptId = (existingPending['attemptId'] as String).trim();
      } else {
        attemptId = generateAttemptUuidV4();
      }
      final submittingData = <String, dynamic>{
        'managedBySession': true,
        'attemptId': attemptId,
        'payloadSig': reinfInputSig,
        'status': cachedAttempt != null ? 'graded' : 'submitting',
        'selectedIndex': selectedIndex,
        if (selectedText != null) 'selectedText': selectedText,
        if (matchedPairs != null) 'matchedPairs': matchedPairs,
        if (orderedTokens != null) 'orderedTokens': orderedTokens,
        if (sortedReinfCriteria != null)
          'checkedCriteriaIds': sortedReinfCriteria,
        if (cachedAttempt != null)
          'cachedAttempt': _attemptRecordToJson(cachedAttempt),
        'updatedAt': DateTime.now().millisecondsSinceEpoch,
      };
      if (cachedAttempt == null) {
        await storage.setPendingAttempt(
          accountScope: accountScope,
          courseId: courseId,
          lessonId: reinforcementNodeId,
          questionId: targetQuestion.id,
          data: submittingData,
        );
        if (!_isCurrent(session, step, generation)) return null;
      }
      final existingRoadmap =
          ref.read(roadmapStateNotifierProvider).valueOrNull;
      final preloadedBaseNodes = (existingRoadmap != null &&
              existingRoadmap.courseId == courseId)
          ? existingRoadmap.nodes
              .where((n) => !n.isReinforcement)
              .toList(growable: false)
          : null;
      final submitReinfUseCase = ref.read(submitReinforcementUseCaseProvider);
      final result = await submitReinfUseCase.execute(
        courseId: courseId,
        skillId: skillId,
        reinforcementNodeId: reinforcementNodeId,
        reinforcementQuestion: targetQuestion,
        selectedIndex: selectedIndex,
        selectedText: selectedText,
        matchedPairs: matchedPairs,
        orderedTokens: orderedTokens,
        checkedCriteriaIds: checkedCriteriaIds,
        idempotencyKey: attemptId,
        cachedAttempt: cachedAttempt,
        baseNodes: preloadedBaseNodes,
        onAttemptGraded: (attempt) {
          _pendingReinforcementAttempts[reinfCacheKey] = attempt;
          unawaited(
            storage.setPendingAttempt(
              accountScope: accountScope,
              courseId: courseId,
              lessonId: reinforcementNodeId,
              questionId: targetQuestion.id,
              data: {
                ...submittingData,
                'status': 'graded',
                'cachedAttempt': _attemptRecordToJson(attempt),
                'updatedAt': DateTime.now().millisecondsSinceEpoch,
              },
            ),
          );
        },
      );

      if (!_isCurrent(session, step, generation)) return null;

      _pendingReinforcementAttempts.remove(reinfCacheKey);
      await storage.clearPendingAttempt(
        accountScope: accountScope,
        courseId: courseId,
        lessonId: reinforcementNodeId,
        questionId: targetQuestion.id,
      );
      if (result.isCorrect) _completedReinforcement = result;
      state = state.copyWith(reinforcementResult: result);
      if (!_isCurrent(session, step, generation)) return null;

      final learnerRepo = ref.read(learnerRepositoryProvider);
      final activeCourseId =
          ref.read(courseStateNotifierProvider).activeCourse?.id;
      if (result.isCorrect &&
          (activeCourseId == null || activeCourseId == courseId)) {
        _hasUnrefreshedServerAttempt = false;
        ref
            .read(roadmapStateNotifierProvider.notifier)
            .updateRoadmapDirect(result.updatedRoadmap);
        if (!_isCurrent(session, step, generation)) return null;
      } else if (!result.isCorrect &&
          !lesson.isFormativePractice &&
          learnerRepo.supportsServerPlacementPersistence) {
        _hasUnrefreshedServerAttempt = true;
      }
      final syncedProfile = result.updatedProfile ??
          (learnerRepo is LearnerProfileCacheCapable
              ? (learnerRepo as LearnerProfileCacheCapable).cachedProfile
              : null);
      if (syncedProfile != null) {
        ref
            .read(learnerStateNotifierProvider.notifier)
            .syncProfileSnapshot(syncedProfile);
      } else if (result.isCorrect) {
        await ref
            .read(learnerStateNotifierProvider.notifier)
            .loadProfile(
              isCurrent: () => _isCurrent(session, step, generation),
            );
        if (!_isCurrent(session, step, generation)) return null;
      }

      return result;
    } catch (error, stackTrace) {
      AppLogger.warn('LessonSessionNotifier', 'Failed to generate remediation lesson', error, stackTrace);
      if (!_isCurrent(session, step, generation)) return null;
      rethrow;
    } finally {
      if (_isCurrent(session, step, generation)) {
        state = state.copyWith(isSubmittingAnswer: false);
      }
    }
  }
}

final lessonSessionNotifierProvider =
    StateNotifierProvider<LessonSessionNotifier, LessonSessionState>((ref) {
      final scope = ref.watch(authSessionUserIdProvider);
      return LessonSessionNotifier(ref, sessionScope: scope);
    });
