import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/foundation.dart' show TargetPlatform, defaultTargetPlatform;
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../app/curriculum_catalog.dart';
import '../../app/providers.dart';
import '../../app/router.dart' show appRouter;
import '../../core/l10n/app_strings.dart';
import '../../core/theme/app_semantic_colors.dart';
import '../../core/theme/app_typography.dart';
import '../../core/widgets/app_badge.dart';
import '../../core/widgets/app_button.dart';
import '../../core/widgets/app_card.dart';
import '../../core/widgets/friendly_error_state.dart';
import '../../core/widgets/learning_text_widget.dart';
import '../../core/widgets/math_formula_widget.dart';
import '../../domain/entities/course.dart';
import '../../domain/entities/lesson.dart';
import '../../domain/entities/question.dart';
import '../../domain/repositories/i_learner_repository.dart';
import '../../domain/services/i_ai_tutor_service.dart';
import '../../domain/usecases/submit_lesson_answer_use_case.dart';
import '../ai_tutor/ai_tutor_screen.dart';
import '../ai_tutor/yolchi_ai_sheet.dart';
import '../reinforcement/reinforcement_sheet.dart';
import 'audio_sim_wave_widget.dart';
import 'computer_literacy_practice_widget.dart';
import 'dictionary_sheet.dart';
import 'flashcard_deck_widget.dart';
import 'lesson_media_widget.dart';
import 'math_function_graph_widget.dart';

class InteractiveLessonScreen extends ConsumerStatefulWidget {
  final String? initialLessonId;

  const InteractiveLessonScreen({
    super.key,
    this.initialLessonId,
  });

  @override
  ConsumerState<InteractiveLessonScreen> createState() =>
      _InteractiveLessonScreenState();
}

class _InteractiveLessonScreenState
    extends ConsumerState<InteractiveLessonScreen>
    with WidgetsBindingObserver {
  static final math.Random _uuidRandom = math.Random.secure();
  final TextEditingController _textController = TextEditingController();
  String? _lastTextStepKey;
  String? _requestedInitialLessonId;
  bool _pendingInitialLoad = false;
  bool _switchingCourse = false;
  String? _inlineSuccessMessage;
  Timer? _successBannerTimer;
  bool _exitDialogOpen = false;
  bool _completionDialogOpen = false;
  Timer? _heartbeatTimer;
  String? _heartbeatSessionId;
  String? _heartbeatCourseId;
  String? _heartbeatLessonId;
  bool _heartbeatIsFormative = false;
  bool _heartbeatActive = false;
  bool _heartbeatDisposed = false;
  ILearnerRepository? _heartbeatRepo;
  ProviderSubscription<Object?>? _lessonSessionSub;

  void _maybeLoadInitialLesson() {
    final targetId = widget.initialLessonId?.trim();
    if (targetId == null || targetId.isEmpty) return;
    if (_requestedInitialLessonId == targetId) return;
    final current = ref.read(lessonSessionNotifierProvider);
    if (current.lesson?.id == targetId && !current.isLoading) {
      _requestedInitialLessonId = targetId;
      return;
    }
    _requestedInitialLessonId = targetId;
    _pendingInitialLoad = true;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      if (_pendingInitialLoad) {
        setState(() => _pendingInitialLoad = false);
      }
      if (_requestedInitialLessonId != targetId) return;
      final latest = ref.read(lessonSessionNotifierProvider);
      if (latest.lesson?.id == targetId && !latest.isLoading) return;
      final lang = _resolveStrings(context).isRu ? 'ru' : 'uz';
      unawaited(
        ref
            .read(lessonSessionNotifierProvider.notifier)
            .startLesson(targetId, uiLocale: lang),
      );
    });
  }

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _heartbeatRepo = ref.read(learnerRepositoryProvider);
    _lessonSessionSub = ref.listenManual(
      lessonSessionNotifierProvider.select(
        (s) => (lesson: s.lesson, isLoading: s.isLoading, isCompleted: s.isCompleted),
      ),
      (_, _) => _syncHeartbeatForState(ref.read(lessonSessionNotifierProvider)),
    );
    _syncHeartbeatForState(ref.read(lessonSessionNotifierProvider));
    _maybeLoadInitialLesson();
  }

  @override
  void didUpdateWidget(covariant InteractiveLessonScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.initialLessonId != widget.initialLessonId) {
      _maybeLoadInitialLesson();
    }
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.paused ||
        state == AppLifecycleState.inactive ||
        state == AppLifecycleState.hidden ||
        state == AppLifecycleState.detached) {
      _flushCurrentHeartbeat();
    }
  }

  static String _generateUuidV4() {
    final bytes = List<int>.generate(16, (_) => _uuidRandom.nextInt(256));
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    String hex(int n) => n.toRadixString(16).padLeft(2, '0');
    final h = bytes.map(hex).join();
    return '${h.substring(0, 8)}-${h.substring(8, 12)}-${h.substring(12, 16)}-${h.substring(16, 20)}-${h.substring(20, 32)}';
  }

  static String _resolvePlatform() =>
      defaultTargetPlatform == TargetPlatform.iOS ? 'ios' : 'android';

  void _syncHeartbeatForState(LessonSessionState state) {
    if (_heartbeatDisposed) return;
    if (mounted) {
      _heartbeatRepo = ref.read(learnerRepositoryProvider);
    }
    final lesson = state.lesson;
    if (lesson == null || state.isLoading || state.isCompleted) {
      if (_heartbeatActive) {
        final sessionId = _heartbeatSessionId;
        final courseId = _heartbeatCourseId;
        final lessonId = _heartbeatLessonId;
        _stopHeartbeatSession();
        if (sessionId != null && courseId != null) {
          unawaited(
            _emitHeartbeat(
              sessionId: sessionId,
              courseId: courseId,
              lessonId: lessonId,
            ),
          );
        }
      }
      return;
    }
    final targetLessonId = lesson.isFormativePractice ? null : lesson.id;
    if (_heartbeatActive &&
        _heartbeatCourseId == lesson.courseId &&
        _heartbeatLessonId == targetLessonId &&
        _heartbeatIsFormative == lesson.isFormativePractice) {
      return;
    }
    if (_heartbeatActive) {
      final prevSessionId = _heartbeatSessionId;
      final prevCourseId = _heartbeatCourseId;
      final prevLessonId = _heartbeatLessonId;
      _stopHeartbeatSession();
      if (prevSessionId != null && prevCourseId != null) {
        unawaited(
          _emitHeartbeat(
            sessionId: prevSessionId,
            courseId: prevCourseId,
            lessonId: prevLessonId,
          ),
        );
      }
    }
    _startHeartbeatSession(
      courseId: lesson.courseId,
      lessonId: targetLessonId,
      isFormative: lesson.isFormativePractice,
    );
  }

  void _startHeartbeatSession({
    required String courseId,
    required String? lessonId,
    required bool isFormative,
  }) {
    final sessionId = _generateUuidV4();
    _heartbeatSessionId = sessionId;
    _heartbeatCourseId = courseId;
    _heartbeatLessonId = lessonId;
    _heartbeatIsFormative = isFormative;
    _heartbeatActive = true;
    _heartbeatTimer?.cancel();
    _heartbeatTimer = Timer.periodic(
      const Duration(seconds: 30),
      (_) => _flushCurrentHeartbeat(),
    );
    unawaited(
      _emitHeartbeat(
        sessionId: sessionId,
        courseId: courseId,
        lessonId: lessonId,
      ),
    );
  }

  void _stopHeartbeatSession() {
    _heartbeatTimer?.cancel();
    _heartbeatTimer = null;
    _heartbeatActive = false;
    _heartbeatSessionId = null;
    _heartbeatCourseId = null;
    _heartbeatLessonId = null;
    _heartbeatIsFormative = false;
  }

  void _flushCurrentHeartbeat() {
    if (!_heartbeatActive) return;
    final sessionId = _heartbeatSessionId;
    final courseId = _heartbeatCourseId;
    final lessonId = _heartbeatLessonId;
    if (sessionId == null || courseId == null) return;
    unawaited(
      _emitHeartbeat(
        sessionId: sessionId,
        courseId: courseId,
        lessonId: lessonId,
      ),
    );
  }

  Future<void> _emitHeartbeat({
    required String sessionId,
    required String courseId,
    required String? lessonId,
  }) async {
    final repo = _heartbeatRepo;
    if (repo == null) return;
    try {
      await repo.recordSessionHeartbeat(
        sessionId: sessionId,
        courseId: courseId,
        lessonId: lessonId,
        platform: _resolvePlatform(),
      );
    } catch (_) {
      return;
    }
    if (!_heartbeatDisposed && mounted) {
      ref.invalidate(dailyActivityProvider);
    }
  }

  void _exitLessonToCallerOrRoadmap(BuildContext context) {
    _flushCurrentHeartbeat();
    ref
        .read(lessonSessionNotifierProvider.notifier)
        .syncRoadmapOnLessonExitIfNeeded()
        .ignore();
    ScaffoldMessenger.of(context).clearSnackBars();
    if (context.canPop()) {
      final matches =
          GoRouter.of(context).routerDelegate.currentConfiguration.matches;
      final previousLocation = matches.length >= 2
          ? matches[matches.length - 2].matchedLocation
          : '';
      const nonShellSetupRoutes = {
        '/welcome',
        '/login',
        '/register',
        '/forgot-password',
        '/reset-password',
        '/courses',
        '/onboarding',
        '/placement',
      };
      if (!nonShellSetupRoutes.contains(previousLocation)) {
        context.pop();
        return;
      }
    }
    context.go('/roadmap');
  }

  Future<void> _handleLessonCloseAttempt(
    BuildContext context, {
    required bool isRu,
    required bool hasUnsavedProgress,
  }) async {
    if (!hasUnsavedProgress) {
      _exitLessonToCallerOrRoadmap(context);
      return;
    }
    if (_exitDialogOpen || !mounted) return;
    setState(() => _exitDialogOpen = true);
    bool? shouldExit;
    try {
      shouldExit = await showDialog<bool>(
        context: context,
        builder: (dialogCtx) => AlertDialog(
          title: Text(isRu ? 'Выйти из урока?' : 'Darsdan chiqasizmi?'),
          content: Text(
            isRu
                ? 'Текущий шаг урока ещё не завершён. Вы уверены, что хотите закрыть урок?'
                : 'Dars jarayoni hali yakunlanmadi. Darsdan chiqishni tasdiqlaysizmi?',
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.of(dialogCtx).pop(false),
              child: Text(isRu ? 'Остаться' : 'Darsda qolish'),
            ),
            TextButton(
              onPressed: () => Navigator.of(dialogCtx).pop(true),
              child: Text(isRu ? 'Выйти' : 'Chiqish'),
            ),
          ],
        ),
      );
    } finally {
      if (mounted) {
        setState(() => _exitDialogOpen = false);
      }
    }
    if (!context.mounted || shouldExit != true) return;
    _exitLessonToCallerOrRoadmap(context);
  }

  static AppStrings _resolveStrings(BuildContext context) {
    final registered = Localizations.of<AppStrings>(context, AppStrings);
    if (registered != null) return registered;
    final locCode = Localizations.maybeLocaleOf(context)?.languageCode;
    final platformCode =
        WidgetsBinding.instance.platformDispatcher.locale.languageCode;
    final isRu = locCode == 'ru' || (locCode != 'uz' && platformCode == 'ru');
    return isRu ? AppStrings.ru : AppStrings.uz;
  }

  static String _optionLabel(int idx) =>
      idx < 26 ? String.fromCharCode(65 + idx) : '${idx + 1}';

  @override
  void dispose() {
    _heartbeatDisposed = true;
    _lessonSessionSub?.close();
    _lessonSessionSub = null;
    WidgetsBinding.instance.removeObserver(this);
    final sessionId = _heartbeatSessionId;
    final courseId = _heartbeatCourseId;
    final lessonId = _heartbeatLessonId;
    final wasActive = _heartbeatActive;
    _stopHeartbeatSession();
    if (wasActive && sessionId != null && courseId != null) {
      unawaited(
        _emitHeartbeat(
          sessionId: sessionId,
          courseId: courseId,
          lessonId: lessonId,
        ),
      );
    }
    _successBannerTimer?.cancel();
    _textController.dispose();
    super.dispose();
  }

  void _showInlineSuccess(String message) {
    _successBannerTimer?.cancel();
    setState(() => _inlineSuccessMessage = message);
    final disableAnimations =
        MediaQuery.maybeDisableAnimationsOf(context) ?? false;
    if (disableAnimations) return;
    _successBannerTimer = Timer(const Duration(seconds: 3), () {
      if (!mounted) return;
      setState(() => _inlineSuccessMessage = null);
    });
  }

  void _clearInlineSuccess() {
    _successBannerTimer?.cancel();
    if (_inlineSuccessMessage != null && mounted) {
      setState(() => _inlineSuccessMessage = null);
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = AppSemanticColors.of(context);
    final s = _resolveStrings(context);
    final lessonSlice = ref.watch(
      lessonSessionNotifierProvider.select(
        (st) => (
          lesson: st.lesson,
          isLoading: st.isLoading,
          isCompleted: st.isCompleted,
          currentStepIndex: st.currentStepIndex,
          selectedOptionIndex: st.selectedOptionIndex,
          selectedMatchPairs: st.selectedMatchPairs,
          activeMatchLeftId: st.activeMatchLeftId,
          selectedOrderTokens: st.selectedOrderTokens,
          checkedRubricIds: st.checkedRubricIds,
          answerResult: st.answerResult,
          officialXpAwarded: st.officialXpAwarded,
          consecutiveMistakesBySkill: st.consecutiveMistakesBySkill,
          consecutiveMistakesByQuestion: st.consecutiveMistakesByQuestion,
          isSubmittingAnswer: st.isSubmittingAnswer,
          showReinforcementSheet: st.showReinforcementSheet,
          reinforcementResult: st.reinforcementResult,
          answerError: st.answerError,
          lessonError: st.lessonError,
        ),
      ),
    );
    final lessonState = LessonSessionState(
      lesson: lessonSlice.lesson,
      isLoading: lessonSlice.isLoading,
      isCompleted: lessonSlice.isCompleted,
      currentStepIndex: lessonSlice.currentStepIndex,
      selectedOptionIndex: lessonSlice.selectedOptionIndex,
      textAnswer: '',
      selectedMatchPairs: lessonSlice.selectedMatchPairs,
      activeMatchLeftId: lessonSlice.activeMatchLeftId,
      selectedOrderTokens: lessonSlice.selectedOrderTokens,
      checkedRubricIds: lessonSlice.checkedRubricIds,
      answerResult: lessonSlice.answerResult,
      officialXpAwarded: lessonSlice.officialXpAwarded,
      consecutiveMistakesBySkill: lessonSlice.consecutiveMistakesBySkill,
      consecutiveMistakesByQuestion: lessonSlice.consecutiveMistakesByQuestion,
      isSubmittingAnswer: lessonSlice.isSubmittingAnswer,
      showReinforcementSheet: lessonSlice.showReinforcementSheet,
      reinforcementResult: lessonSlice.reinforcementResult,
      answerError: lessonSlice.answerError,
      lessonError: lessonSlice.lessonError,
    );
    final lesson = lessonState.lesson;
    final lang = s.isRu ? 'ru' : 'uz';
    final isRu = s.isRu;

    if (lessonState.isLoading ||
        _pendingInitialLoad ||
        (_switchingCourse && lesson == null)) {
      return Scaffold(
        appBar: AppBar(title: Text(s.lessonLabel)),
        body: const Center(child: CircularProgressIndicator()),
      );
    }

    if (lesson == null && lessonState.lessonError != null) {
      return Scaffold(
        appBar: AppBar(title: Text(s.lessonLabel)),
        body: FriendlyErrorState(
          message: lessonState.lessonError!,
          onRetry: () => ref
              .read(lessonSessionNotifierProvider.notifier)
              .retryStartLesson(uiLocale: lang),
        ),
      );
    }

    if (lesson == null) {
      return Scaffold(
        appBar: AppBar(title: Text(s.lessonLabel)),
        body: Center(
          child: Padding(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(s.lessonDataMissing, textAlign: TextAlign.center),
                const SizedBox(height: 12),
                AppButton(
                  text: s.returnToRoadmap,
                  onPressed: () => _exitLessonToCallerOrRoadmap(context),
                ),
              ],
            ),
          ),
        ),
      );
    }

    // Cross-course isolation: refuse to render a lesson from a different course,
    // while giving learners a safe 1-tap course switch + reload path.
    final courseSlice = ref.watch(
      courseStateNotifierProvider.select(
        (st) => (activeCourse: st.activeCourse, courses: st.courses),
      ),
    );
    final activeCourse = courseSlice.activeCourse;
    if (activeCourse != null && lesson.courseId != activeCourse.id) {
      Course? targetCourse;
      for (final candidate in courseSlice.courses) {
        if (candidate.id == lesson.courseId) {
          targetCourse = candidate;
          break;
        }
      }
      final targetCourseName = targetCourse != null
          ? s.localizedCourseTitle(targetCourse)
          : lesson.courseId;
      return Scaffold(
        appBar: AppBar(title: Text(s.lessonLabel)),
        body: SafeArea(
          child: Center(
            child: SingleChildScrollView(
              padding: const EdgeInsets.all(24),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Text(s.crossCourseLessonError, textAlign: TextAlign.center),
                  const SizedBox(height: 16),
                  AppButton(
                    text: s.switchCourseAndOpen(targetCourseName),
                    isLoading: _switchingCourse,
                    onPressed: _switchingCourse
                        ? null
                        : () async {
                            setState(() => _switchingCourse = true);
                            try {
                              final ok = await ref
                                  .read(courseStateNotifierProvider.notifier)
                                  .selectCourse(lesson.courseId);
                              if (!context.mounted) return;
                              if (!ok) {
                                ScaffoldMessenger.of(context)
                                  ..hideCurrentSnackBar()
                                  ..showSnackBar(
                                    SnackBar(
                                      content: Text(s.courseSelectError),
                                    ),
                                  );
                                return;
                              }
                              await ref
                                  .read(lessonSessionNotifierProvider.notifier)
                                  .startLesson(lesson.id, uiLocale: lang);
                            } finally {
                              if (mounted) {
                                setState(() => _switchingCourse = false);
                              }
                            }
                          },
                  ),
                  const SizedBox(height: 10),
                  AppButton(
                    variant: AppButtonVariant.outline,
                    text: s.returnToRoadmap,
                    onPressed: _switchingCourse
                        ? null
                        : () => _exitLessonToCallerOrRoadmap(context),
                  ),
                ],
              ),
            ),
          ),
        ),
      );
    }

    final textScale = MediaQuery.textScalerOf(context).scale(1.0);
    final isLargeText = textScale > 1.35;

    if (lesson.steps.isEmpty) {
      return Scaffold(
        appBar: AppBar(
          toolbarHeight: isLargeText ? 64 : null,
          title: isLargeText
              ? Text(
                  s.lessonLabel,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                )
              : Text(lesson.localizedTitle(lang)),
        ),
        body: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                if (isLargeText) ...[
                  Text(
                    lesson.localizedTitle(lang),
                    textAlign: TextAlign.center,
                    style: AppTypography.ui(
                      fontSize: 14,
                      fontWeight: FontWeight.w700,
                      color: c.brand,
                    ),
                  ),
                  const SizedBox(height: 8),
                ],
                Text(
                  isRu
                      ? 'Шаги урока не найдены.'
                      : 'Dars bosqiçlari topilmadi.',
                  textAlign: TextAlign.center,
                ),
                const SizedBox(height: 12),
                AppButton(
                  text: s.returnToRoadmap,
                  onPressed: () => _exitLessonToCallerOrRoadmap(context),
                ),
              ],
            ),
          ),
        ),
      );
    }

    final currentStepIndex = lessonState.currentStepIndex.clamp(
      0,
      lesson.steps.length - 1,
    );
    final currentStep = lesson.steps[currentStepIndex];
    final activityCompleted =
        currentStep.computerActivity != null &&
        lessonState.completedComputerActivityStepIds.contains(currentStep.id);
    final totalSteps = lesson.steps.length;
    final progress = (currentStepIndex + 1) / totalSteps;
    final stepKey =
        '${lesson.id}:${currentStep.id}:${currentStep.interactiveQuestion?.id ?? ''}';
    if (_lastTextStepKey != stepKey) {
      _lastTextStepKey = stepKey;
      final restoredText = ref.read(lessonSessionNotifierProvider).textAnswer;
      if (_textController.text != restoredText) {
        _textController.text = restoredText;
      }
    }

    bool computeHasUnsavedProgress() =>
        ref.read(lessonSessionNotifierProvider.notifier).hasUnsavedProgress ||
        _textController.text.trim().isNotEmpty;

    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, _) {
        if (didPop) return;
        unawaited(
          _handleLessonCloseAttempt(
            context,
            isRu: isRu,
            hasUnsavedProgress: computeHasUnsavedProgress(),
          ),
        );
      },
      child: Scaffold(
      appBar: AppBar(
        toolbarHeight: isLargeText ? 64 : null,
        title: isLargeText
            ? Text(s.lessonLabel, maxLines: 1, overflow: TextOverflow.ellipsis)
            : Text(
                lesson.localizedTitle(lang),
                softWrap: true,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
              ),
        leading: IconButton(
          icon: const Icon(Icons.close_rounded),
          tooltip: s.backToRoadmapTooltip,
          constraints: const BoxConstraints(minWidth: 48, minHeight: 48),
          onPressed: () {
            unawaited(
              _handleLessonCloseAttempt(
                context,
                isRu: isRu,
                hasUnsavedProgress: computeHasUnsavedProgress(),
              ),
            );
          },
        ),
        actions: [
          if (lesson.courseId == 'course_computer_literacy_01') ...[
            IconButton(
              key: const Key('computer_previous_lesson'),
              tooltip: 'Oldingi dars',
              constraints: const BoxConstraints(minWidth: 44, minHeight: 44),
              onPressed: () async {
                final lessons = activeCourse?.lessons ?? const <String>[];
                final index = lessons.indexOf(lesson.id);
                if (index <= 0) return;
                await ref
                    .read(lessonSessionNotifierProvider.notifier)
                    .startLesson(lessons[index - 1], uiLocale: lang);
              },
              icon: const Icon(Icons.skip_previous_rounded),
            ),
            IconButton(
              key: const Key('computer_next_lesson'),
              tooltip: 'Keyingi dars',
              constraints: const BoxConstraints(minWidth: 44, minHeight: 44),
              onPressed: () async {
                if (!lessonState.isCompleted) return;
                final lessons = activeCourse?.lessons ?? const <String>[];
                final index = lessons.indexOf(lesson.id);
                if (index < 0 || index >= lessons.length - 1) return;
                await ref
                    .read(lessonSessionNotifierProvider.notifier)
                    .startLesson(lessons[index + 1], uiLocale: lang);
              },
              icon: Icon(
                Icons.skip_next_rounded,
                color: lessonState.isCompleted ? c.brand : c.slatefine,
              ),
            ),
          ],
          IconButton(
            icon: const Icon(Icons.chat_bubble_outline_rounded),
            tooltip: s.askYolchiTooltip,
            constraints: const BoxConstraints(minWidth: 48, minHeight: 48),
            onPressed: () {
              ScaffoldMessenger.of(context).clearSnackBars();
              if (identical(GoRouter.maybeOf(context), appRouter)) {
                unawaited(
                  context.push(
                    '/lesson/ai-tutor',
                    extra: (
                      lesson: lesson,
                      activeQuestion: currentStep.interactiveQuestion,
                    ),
                  ),
                );
              } else {
                Navigator.of(context).push<void>(
                  MaterialPageRoute<void>(
                    builder: (_) => AITutorScreen(
                      lesson: lesson,
                      activeQuestion: currentStep.interactiveQuestion,
                    ),
                  ),
                );
              }
            },
          ),
          if (activeCourse?.subject == SubjectType.english)
            IconButton(
              icon: const Icon(Icons.menu_book_rounded),
              tooltip: s.dictionaryTooltip,
              constraints: const BoxConstraints(minWidth: 48, minHeight: 48),
              onPressed: () {
                ScaffoldMessenger.of(context).clearSnackBars();
                showModalBottomSheet<void>(
                  context: context,
                  isScrollControlled: true,
                  showDragHandle: true,
                  builder: (_) => const DictionarySheet(),
                );
              },
            ),
        ],
      ),
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 720),
            child: Column(
              children: [
                // Step Progress Bar
                Padding(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 20,
                    vertical: 10,
                  ),
                  child: Column(
                    children: [
                      SizedBox(
                        width: double.infinity,
                        child: Wrap(
                          alignment: WrapAlignment.spaceBetween,
                          crossAxisAlignment: WrapCrossAlignment.center,
                          spacing: 8,
                          runSpacing: 4,
                          children: [
                            Text(
                              s.stepOf(currentStepIndex + 1, totalSteps),
                              style: AppTypography.ui(
                                fontSize: 12.5,
                                fontWeight: FontWeight.w700,
                                color: c.slatefine,
                              ),
                            ),
                            Text(
                              '${(progress * 100).round()}%',
                              style: AppTypography.mono(
                                fontSize: 12.5,
                                fontWeight: FontWeight.w800,
                                color: c.brand,
                              ),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(height: 6),
                      ClipRRect(
                        borderRadius: BorderRadius.circular(999),
                        child: LinearProgressIndicator(
                          value: progress,
                          minHeight: 4,
                          backgroundColor: c.hairline,
                          valueColor: AlwaysStoppedAnimation<Color>(c.brand),
                        ),
                      ),
                    ],
                  ),
                ),

                if (_inlineSuccessMessage != null)
                  Padding(
                    padding: const EdgeInsets.fromLTRB(20, 0, 20, 4),
                    child: Container(
                      width: double.infinity,
                      padding: const EdgeInsets.symmetric(
                        horizontal: 12,
                        vertical: 8,
                      ),
                      decoration: BoxDecoration(
                        color: Color.alphaBlend(c.successSoft, c.paper),
                        borderRadius: BorderRadius.circular(12),
                        border: Border.all(
                          color: c.success.withValues(alpha: 0.35),
                        ),
                      ),
                      child: Row(
                        children: [
                          Icon(
                            Icons.check_circle_rounded,
                            size: 18,
                            color: c.successText,
                          ),
                          const SizedBox(width: 8),
                          Expanded(
                            child: Semantics(
                              container: true,
                              liveRegion: true,
                              child: Text(
                                _inlineSuccessMessage!,
                                style: AppTypography.ui(
                                  fontSize: 12.5,
                                  fontWeight: FontWeight.w700,
                                  color: c.ink,
                                ),
                              ),
                            ),
                          ),
                          IconButton(
                            onPressed: _clearInlineSuccess,
                            icon: Icon(
                              Icons.close_rounded,
                              size: 16,
                              color: c.graphite,
                            ),
                            padding: EdgeInsets.zero,
                            constraints: const BoxConstraints(
                              minWidth: 48,
                              minHeight: 48,
                            ),
                            tooltip: isRu ? 'Закрыть' : 'Yopiş',
                          ),
                        ],
                      ),
                    ),
                  ),

                // Step Content Body
                Expanded(
                  child: SingleChildScrollView(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 20,
                      vertical: 12,
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        if (lesson.isFormativePractice) ...[
                          AppCard(
                            padding: const EdgeInsets.all(12),
                            backgroundColor: c.subtle,
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                AppBadge(
                                  text: s.lessonFormativeXpBadge,
                                  variant: AppBadgeVariant.amber,
                                ),
                                const SizedBox(height: 6),
                                Text(
                                  s.lessonFormativePracticeNotice,
                                  style: AppTypography.ui(
                                    fontSize: 12.5,
                                    color: c.graphite,
                                    height: 1.35,
                                  ),
                                ),
                              ],
                            ),
                          ),
                          const SizedBox(height: 12),
                        ],
                        if (isLargeText) ...[
                          Text(
                            lesson.localizedTitle(lang),
                            style: AppTypography.ui(
                              fontSize: 14,
                              fontWeight: FontWeight.w700,
                              color: c.brand,
                            ),
                          ),
                          const SizedBox(height: 6),
                        ],
                        Semantics(
                          header: true,
                          child: Text(
                            currentStep.localizedTitle(lang),
                            style: AppTypography.ui(
                              fontSize: 20,
                              fontWeight: FontWeight.w800,
                              color: c.ink,
                              height: 1.22,
                            ),
                          ),
                        ),
                        if (currentStep.localizedSubtitle(lang) != null) ...[
                          const SizedBox(height: 4),
                          Text(
                            currentStep.localizedSubtitle(lang)!,
                            style: AppTypography.ui(
                              fontSize: 13.5,
                              color: c.slatefine,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                        ],
                        const SizedBox(height: 14),

                        // Content text (renders fenced code blocks and inline code cleanly)
                        LearningTextWidget(
                          text: currentStep.localizedContent(lang),
                          style: AppTypography.ui(
                            fontSize: 15,
                            color: c.graphite,
                            height: 1.5,
                          ),
                        ),
                        const SizedBox(height: 16),

                        if (currentStepIndex == 0 && lesson.pedagogy17 != null)
                          _buildPedagogyPanel(lesson.pedagogy17!, lang, isRu, c),

                        // Concept Highlights
                        if (currentStep.localizedHighlightNotes(lang) !=
                            null) ...[
                          AppCard(
                            padding: const EdgeInsets.all(14),
                            backgroundColor: c.subtle,
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: currentStep
                                  .localizedHighlightNotes(lang)!
                                  .map((note) {
                                return Padding(
                                  padding: const EdgeInsets.only(bottom: 6),
                                  child: Row(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      Icon(
                                        Icons.check_circle_rounded,
                                        size: 17,
                                        color: c.brand,
                                      ),
                                      const SizedBox(width: 8),
                                      Expanded(
                                        child: LearningTextWidget(
                                          text: note,
                                          style: AppTypography.ui(
                                            fontSize: 13,
                                            fontWeight: FontWeight.w600,
                                            color: c.ink,
                                          ),
                                        ),
                                      ),
                                    ],
                                  ),
                                );
                                  })
                                  .toList(),
                            ),
                          ),
                          const SizedBox(height: 16),
                        ],

                        // Formula Card (code-like snippets strictly use CodeBlockWidget, never Formula card)
                        if (currentStep.formulaData != null) ...[
                          if (lesson.courseId == 'course_it' ||
                              isCodeLikeContent(
                                currentStep.formulaData!.latex,
                              )) ...[
                            CodeBlockWidget(
                              code: currentStep.formulaData!.latex,
                            ),
                            if (currentStep.formulaData!
                                .localizedDescription(lang)
                                .trim()
                                .isNotEmpty) ...[
                              const SizedBox(height: 6),
                              LearningTextWidget(
                                text: currentStep.formulaData!
                                    .localizedDescription(lang),
                                style: AppTypography.ui(
                                  fontSize: 13,
                                  fontWeight: FontWeight.w600,
                                  color: c.graphite,
                                ),
                              ),
                            ],
                          ] else
                            AppCard(
                              backgroundColor: Color.alphaBlend(
                                c.brandSoft,
                                c.paper,
                              ),
                              borderColor: c.brand.withValues(alpha: 0.3),
                              padding: const EdgeInsets.all(16),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    currentStep.formulaData!
                                            .localizedDescription(lang)
                                            .trim()
                                            .isNotEmpty
                                        ? currentStep.formulaData!
                                              .localizedDescription(lang)
                                        : (lesson.courseId == 'course_math_01'
                                              ? (isRu ? 'Формула' : 'Formula')
                                              : (isRu
                                                    ? 'Правило / Пример'
                                                    : 'Qoida / Misol')),
                                    style: AppTypography.ui(
                                      fontSize: 13,
                                      fontWeight: FontWeight.w600,
                                      color: c.graphite,
                                    ),
                                  ),
                                  const SizedBox(height: 10),
                                  Container(
                                    width: double.infinity,
                                    padding: const EdgeInsets.symmetric(
                                      vertical: 12,
                                      horizontal: 14,
                                    ),
                                    decoration: BoxDecoration(
                                      color: c.paper,
                                      borderRadius: BorderRadius.circular(12),
                                      border: Border.all(
                                        color: c.brand.withValues(alpha: 0.3),
                                      ),
                                    ),
                                    child: MathFormulaWidget(
                                      latex: currentStep.formulaData!.latex,
                                      centered: true,
                                      fontSize: 17.5,
                                      color: c.brand,
                                    ),
                                  ),
                                  const SizedBox(height: 12),
                                  ...currentStep.formulaData!.variables.map((v) {
                                    return Padding(
                                      padding: const EdgeInsets.only(bottom: 4),
                                      child: Text(
                                        '• ${v['symbol']}: ${LessonFormulaData.localizedVariableMeaning(v, lang)}',
                                        style: AppTypography.ui(
                                          fontSize: 12.5,
                                          fontWeight: FontWeight.w600,
                                          color: c.ink,
                                        ),
                                      ),
                                    );
                                  }),
                                ],
                              ),
                            ),
                          const SizedBox(height: 16),
                        ],

                        if (currentStep.computerVisual != null) ...[
                          ComputerLiteracyVisualWidget(
                            key: ValueKey(
                              'computer_visual_${lesson.id}_${currentStep.id}',
                            ),
                            visual: currentStep.computerVisual!,
                            lessonId: lesson.id,
                          ),
                          const SizedBox(height: 16),
                        ],
                        if (currentStep.computerActivity != null) ...[
                          ComputerLiteracyPracticeWidget(
                            key: ValueKey(
                              'computer_activity_${lesson.id}_${currentStep.id}',
                            ),
                            activity: currentStep.computerActivity!,
                            uiLocale: lang,
                            onCompleted: () => ref
                                .read(lessonSessionNotifierProvider.notifier)
                                .markComputerActivityCompleted(currentStep.id),
                            onReset: () => ref
                                .read(lessonSessionNotifierProvider.notifier)
                                .resetComputerActivity(currentStep.id),
                          ),
                          const SizedBox(height: 16),
                        ],

                        // Visual model: Math function graph
                        if (currentStep.visualModelData?.type ==
                            'function_graph') ...[
                          MathFunctionGraphWidget(
                            functionExpr: currentStep.visualModelData?.functionExpr,
                            points: currentStep.visualModelData?.points,
                            k: currentStep.visualModelData?.k,
                            b: currentStep.visualModelData?.b,
                          ),
                          const SizedBox(height: 16),
                        ],

                        // Lesson Media (approved real audio / illustration) or legacy Audio wave fallback
                        if (currentStep.media != null &&
                            currentStep.media!.isApproved) ...[
                          LessonMediaWidget(
                            key: ValueKey(
                              'media_${lesson.id}_${currentStep.id}',
                            ),
                            media: currentStep.media!,
                            uiLocale: lang,
                          ),
                          const SizedBox(height: 16),
                        ] else if (currentStep.interactiveQuestion == null &&
                            currentStep.visualModelData?.type ==
                                'audio_wave') ...[
                          AudioSimWaveWidget(
                            transcript:
                                currentStep.visualModelData?.audioTranscript ??
                                '',
                            speakerName:
                                currentStep.visualModelData?.speakerName ??
                                s.speakerDefault,
                          ),
                          const SizedBox(height: 16),
                        ],

                        // Flashcard Deck Step
                        if (currentStep.type == LessonStepType.flashcard &&
                            (currentStep.flashcards?.isNotEmpty ?? false)) ...[
                          FlashcardDeckWidget(
                            key: ValueKey(
                              'flashcard_${lesson.id}_${currentStep.id}',
                            ),
                            flashcards: currentStep.flashcards!,
                            courseId: lesson.courseId,
                            uiLocale: lang,
                          ),
                          const SizedBox(height: 16),
                        ],

                        // Interactive Quiz Step
                        if (currentStep.interactiveQuestion != null) ...[
                          _buildInteractiveQuizCard(
                            context,
                            currentStep.interactiveQuestion!,
                            lang,
                            c,
                            s,
                          ),
                          const SizedBox(height: 16),
                        ],
                        if (currentStepIndex > 0 && lesson.pedagogy17 != null)
                          _buildPedagogyPanel(lesson.pedagogy17!, lang, isRu, c),
                        ..._buildMathPilotAttributions(lesson.id, lang, isRu, c),
                        if (lessonState.answerError != null)
                          _buildAnswerError(lessonState.answerError!, c),
                      ],
                    ),
                  ),
                ),

                // Bottom Navigation Actions (responsive at 360dp @ 2.0x)
                Padding(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 20,
                    vertical: 12,
                  ),
                  child: LayoutBuilder(
                    builder: (context, constraints) {
                      final q = currentStep.interactiveQuestion;
                      final canAdvanceAfterQuiz = q != null &&
                          lessonState.answerResult != null &&
                          (lessonState.answerResult!.isCorrect ||
                              (lesson.requiresMastery &&
                                  lesson.alternateExercise == null));
                      final wrongRevealNonMastery =
                          !lesson.requiresMastery &&
                          lessonState.answerResult != null &&
                          !lessonState.answerResult!.isCorrect;

                      final primaryAction = q != null
                          ? Consumer(
                              builder: (context, leafRef, _) {
                                final hasQuizInput =
                                    (q.usesTextEvaluation || q.isSelfAssessed)
                                    ? leafRef.watch(
                                        lessonSessionNotifierProvider.select(
                                          (st) =>
                                              st.textAnswer.trim().isNotEmpty,
                                        ),
                                      )
                                    : q.mode == QuestionMode.wordMatch
                                    ? lessonState.selectedMatchPairs.values.any(
                                        (v) => v.trim().isNotEmpty,
                                      )
                                    : q.mode == QuestionMode.sentenceOrder
                                    ? lessonState.selectedOrderTokens.any(
                                        (t) => t.trim().isNotEmpty,
                                      )
                                    : lessonState.selectedOptionIndex != null;
                                final quizCtaDisabled =
                                    ((!hasQuizInput ||
                                            lessonState.isSubmittingAnswer) &&
                                        !canAdvanceAfterQuiz) ||
                                    (!canAdvanceAfterQuiz &&
                                        wrongRevealNonMastery);
                                return SizedBox(
                                  width: double.infinity,
                                  child: ElevatedButton(
                                    style: ElevatedButton.styleFrom(
                                      backgroundColor: c.ctaPrimary,
                                      foregroundColor: Colors.white,
                                      minimumSize: const Size(48, 48),
                                      tapTargetSize:
                                          MaterialTapTargetSize.padded,
                                      padding: const EdgeInsets.symmetric(
                                        horizontal: 14,
                                        vertical: 14,
                                      ),
                                      shape: RoundedRectangleBorder(
                                        borderRadius: BorderRadius.circular(14),
                                      ),
                                      elevation: 2,
                                    ),
                                    onPressed: quizCtaDisabled
                                        ? null
                                        : canAdvanceAfterQuiz
                                        ? () => _handleNextStep(context)
                                        : () =>
                                              _handleQuizSubmit(context, lang),
                                    child: lessonState.isSubmittingAnswer
                                        ? const SizedBox(
                                            width: 20,
                                            height: 20,
                                            child: CircularProgressIndicator(
                                              color: Colors.white,
                                              strokeWidth: 2,
                                            ),
                                          )
                                        : Text(
                                            canAdvanceAfterQuiz
                                                ? (currentStepIndex <
                                                          totalSteps - 1
                                                      ? s.nextStep
                                                      : s.lessonFinish)
                                                : s.checkAnswer,
                                            textAlign: TextAlign.center,
                                            style: AppTypography.ui(
                                              fontSize: 14,
                                              fontWeight: FontWeight.w800,
                                              letterSpacing: 0.4,
                                              color: quizCtaDisabled
                                                  ? c.slatefine
                                                  : Colors.white,
                                            ),
                                          ),
                                  ),
                                );
                              },
                            )
                          : AppButton(
                              text: currentStepIndex < totalSteps - 1
                                  ? s.nextStep
                                  : s.lessonFinish,
                              isFullWidth: true,
                              isLoading: lessonState.isSubmittingAnswer,
                              size: AppButtonSize.large,
                              rightIcon: const Icon(
                                Icons.arrow_forward_rounded,
                                size: 18,
                                color: Colors.white,
                              ),
                              onPressed:
                                  lessonState.isSubmittingAnswer ||
                                      (currentStep.computerActivity != null &&
                                          !activityCompleted)
                                  ? null
                                  : () => _handleNextStep(context),
                            );

                      if (currentStepIndex == 0) {
                        return primaryAction;
                      }

                      final backButton = AppButton(
                        text: s.back,
                        isFullWidth: true,
                        variant: AppButtonVariant.outline,
                        onPressed: lessonState.isSubmittingAnswer
                            ? null
                            : () {
                                _clearInlineSuccess();
                                ScaffoldMessenger.of(context).clearSnackBars();
                                ref
                                    .read(
                                      lessonSessionNotifierProvider.notifier,
                                    )
                                    .previousStep();
                              },
                      );

                      if (textScale >= 1.7 && constraints.maxWidth < 360) {
                        return Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            primaryAction,
                            const SizedBox(height: 8),
                            backButton,
                          ],
                        );
                      }

                      return Row(
                        children: [
                          Flexible(flex: 2, child: backButton),
                          const SizedBox(width: 10),
                          Expanded(flex: 3, child: primaryAction),
                        ],
                      );
                    },
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
      ),
    );
  }

  Widget _buildPedagogyPanel(
    Map<String, dynamic> pedagogy,
    String lang,
    bool isRu,
    AppSemanticColors c,
  ) {
    final objectiveMap = pedagogy['learningObjective'] is Map
        ? Map<String, dynamic>.from(pedagogy['learningObjective'] as Map)
        : null;
    final grammarMap = pedagogy['grammarNote'] is Map
        ? Map<String, dynamic>.from(pedagogy['grammarNote'] as Map)
        : null;
    final pronMap = pedagogy['pronunciationFocus'] is Map
        ? Map<String, dynamic>.from(pedagogy['pronunciationFocus'] as Map)
        : null;

    final objective = (objectiveMap?[lang] ?? objectiveMap?['uz'])?.toString().trim();
    final rule = grammarMap?['rule']?.toString().trim();
    final structure = grammarMap?['structure']?.toString().trim();
    final simpleExp = grammarMap == null
        ? null
        : (isRu
                ? grammarMap['simpleExplanationRu']
                : grammarMap['simpleExplanationUz'])
            ?.toString()
            .trim();
    final pron = (pronMap?[lang] ?? pronMap?['uz'])?.toString().trim();

    if ((objective == null || objective.isEmpty) &&
        (rule == null || rule.isEmpty) &&
        (structure == null || structure.isEmpty) &&
        (pron == null || pron.isEmpty)) {
      return const SizedBox.shrink();
    }

    return Padding(
      padding: const EdgeInsets.only(bottom: 16),
      child: AppCard(
        padding: EdgeInsets.zero,
        backgroundColor: c.subtle,
        child: Material(
          type: MaterialType.transparency,
          child: Theme(
            data: Theme.of(context).copyWith(dividerColor: Colors.transparent),
            child: ExpansionTile(
            tilePadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 2),
            childrenPadding: const EdgeInsets.fromLTRB(14, 0, 14, 14),
            title: Text(
              isRu
                  ? 'Грамматическая памятка, произношение и цель урока'
                  : 'Grammatika, talaffuz va dars maqsadi',
              style: AppTypography.ui(
                fontSize: 13,
                fontWeight: FontWeight.w700,
                color: c.brand,
              ),
            ),
            children: [
              Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  if (objective != null && objective.isNotEmpty) ...[
                    Text(
                      objective,
                      style: AppTypography.ui(
                        fontSize: 12.5,
                        fontWeight: FontWeight.w600,
                        color: c.graphite,
                      ),
                    ),
                    const SizedBox(height: 8),
                  ],
                  if ((rule != null && rule.isNotEmpty) ||
                      (structure != null && structure.isNotEmpty) ||
                      (simpleExp != null && simpleExp.isNotEmpty)) ...[
                    Container(
                      width: double.infinity,
                      padding: const EdgeInsets.all(10),
                      decoration: BoxDecoration(
                        color: c.paper,
                        borderRadius: BorderRadius.circular(10),
                        border: Border.all(
                          color: c.brand.withValues(alpha: 0.2),
                        ),
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          if (rule != null && rule.isNotEmpty)
                            Text(
                              rule,
                              style: AppTypography.mono(
                                fontSize: 12,
                                fontWeight: FontWeight.w700,
                                color: c.brand,
                              ),
                            ),
                          if (structure != null && structure.isNotEmpty) ...[
                            if (rule != null && rule.isNotEmpty)
                              const SizedBox(height: 4),
                            Text(
                              structure,
                              style: AppTypography.mono(
                                fontSize: 11.5,
                                color: c.ink,
                              ),
                            ),
                          ],
                          if (simpleExp != null && simpleExp.isNotEmpty) ...[
                            const SizedBox(height: 4),
                            Text(
                              simpleExp,
                              style: AppTypography.ui(
                                fontSize: 12,
                                color: c.graphite,
                              ),
                            ),
                          ],
                        ],
                      ),
                    ),
                    const SizedBox(height: 8),
                  ],
                  if (pron != null && pron.isNotEmpty)
                    Text(
                      '${isRu ? 'Произношение' : 'Talaffuz'}: $pron',
                      style: AppTypography.ui(
                        fontSize: 12,
                        color: c.slatefine,
                      ),
                    ),
                ],
              ),
            ],
          ),
        ),
        ),
      ),
    );
  }

  List<Widget> _buildMathPilotAttributions(
    String lessonId,
    String lang,
    bool isRu,
    AppSemanticColors c,
  ) {
    final entries = mathPilotAttributionsForLesson(lessonId);
    if (entries.isEmpty) return const [];
    return [
      AppCard(
        padding: const EdgeInsets.all(14),
        backgroundColor: c.subtle,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              isRu
                  ? 'Источник материала и лицензия'
                  : 'Material manbasi va litsenziyasi',
              style: AppTypography.ui(
                fontSize: 12.5,
                fontWeight: FontWeight.w800,
                color: c.ink,
              ),
            ),
            const SizedBox(height: 8),
            for (final src in entries) ...[
              Text(
                '${src.title} — ${src.author} (${src.publication})',
                style: AppTypography.ui(
                  fontSize: 12,
                  fontWeight: FontWeight.w700,
                  color: c.graphite,
                ),
              ),
              const SizedBox(height: 4),
              Text(
                src.localizedAttribution(lang),
                style: AppTypography.ui(
                  fontSize: 11.5,
                  color: c.slatefine,
                ),
              ),
              const SizedBox(height: 4),
              Text(
                src.localizedModificationNotice(lang),
                style: AppTypography.ui(
                  fontSize: 11.5,
                  color: c.slatefine,
                ),
              ),
              const SizedBox(height: 4),
              SelectableText(
                '${isRu ? 'Лицензия' : 'Litsenziya'}: ${src.localizedLicense(lang)}'
                '${src.licenseUrl != null ? ' (${src.licenseUrl})' : ''}\n'
                '${isRu ? 'Оригинал' : 'Asl manba'}: ${src.originalUrl}',
                style: AppTypography.ui(
                  fontSize: 11.5,
                  color: c.brand,
                ),
              ),
            ],
          ],
        ),
      ),
      const SizedBox(height: 16),
    ];
  }

  Widget _buildInteractiveQuizCard(
    BuildContext context,
    Question question,
    String lang,
    AppSemanticColors c,
    AppStrings s,
  ) {
    final lessonSlice = ref.watch(
      lessonSessionNotifierProvider.select(
        (st) => (
          lesson: st.lesson,
          isLoading: st.isLoading,
          isCompleted: st.isCompleted,
          currentStepIndex: st.currentStepIndex,
          selectedOptionIndex: st.selectedOptionIndex,
          selectedMatchPairs: st.selectedMatchPairs,
          activeMatchLeftId: st.activeMatchLeftId,
          selectedOrderTokens: st.selectedOrderTokens,
          checkedRubricIds: st.checkedRubricIds,
          answerResult: st.answerResult,
          officialXpAwarded: st.officialXpAwarded,
          consecutiveMistakesBySkill: st.consecutiveMistakesBySkill,
          consecutiveMistakesByQuestion: st.consecutiveMistakesByQuestion,
          isSubmittingAnswer: st.isSubmittingAnswer,
          showReinforcementSheet: st.showReinforcementSheet,
          reinforcementResult: st.reinforcementResult,
          answerError: st.answerError,
          lessonError: st.lessonError,
        ),
      ),
    );
    final lessonState = LessonSessionState(
      lesson: lessonSlice.lesson,
      isLoading: lessonSlice.isLoading,
      isCompleted: lessonSlice.isCompleted,
      currentStepIndex: lessonSlice.currentStepIndex,
      selectedOptionIndex: lessonSlice.selectedOptionIndex,
      textAnswer: '',
      selectedMatchPairs: lessonSlice.selectedMatchPairs,
      activeMatchLeftId: lessonSlice.activeMatchLeftId,
      selectedOrderTokens: lessonSlice.selectedOrderTokens,
      checkedRubricIds: lessonSlice.checkedRubricIds,
      answerResult: lessonSlice.answerResult,
      officialXpAwarded: lessonSlice.officialXpAwarded,
      consecutiveMistakesBySkill: lessonSlice.consecutiveMistakesBySkill,
      consecutiveMistakesByQuestion: lessonSlice.consecutiveMistakesByQuestion,
      isSubmittingAnswer: lessonSlice.isSubmittingAnswer,
      showReinforcementSheet: lessonSlice.showReinforcementSheet,
      reinforcementResult: lessonSlice.reinforcementResult,
      answerError: lessonSlice.answerError,
      lessonError: lessonSlice.lessonError,
    );
    final lesson = lessonState.lesson;
    final isEnglishCourse = lesson != null
        ? lesson.courseId == 'course_eng_01'
        : question.courseId == 'course_eng_01';
    final notifier = ref.read(lessonSessionNotifierProvider.notifier);
    final selectedIdx = lessonState.selectedOptionIndex;
    final result = lessonState.answerResult;
    final reveal =
        result != null && (!result.isCorrect || !question.isSelfAssessed);
    final correctText = result?.correctOption ?? '';
    final isRu = lang == 'ru';

    return AppCard(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Wrap(
            spacing: 8,
            runSpacing: 6,
            children: [
              AppBadge(
                text: s.interactiveQuestionBadge,
                variant: AppBadgeVariant.blue,
              ),
              if (_richModeLabel(question.mode, isRu) != null)
                AppBadge(
                  text: _richModeLabel(question.mode, isRu)!,
                  variant: AppBadgeVariant.slate,
                ),
              if (question.cefrLevel != null &&
                  question.cefrLevel!.trim().isNotEmpty)
                AppBadge(
                  text: question.cefrLevel!,
                  variant: AppBadgeVariant.teal,
                ),
              if (question.isSelfAssessed)
                AppBadge(
                  text: isRu ? 'Самооценка' : 'Öz-özini baholaş',
                  variant: AppBadgeVariant.amber,
                ),
            ],
          ),
          const SizedBox(height: 10),
          if (question.media != null && question.media!.isApproved) ...[
            LessonMediaWidget(
              key: ValueKey('q_media_${question.id}'),
              media: question.media!,
              uiLocale: lang,
            ),
            const SizedBox(height: 12),
          ],
          if (question.localizedContextSnippet(lang) != null &&
              question.localizedContextSnippet(lang)!.trim().isNotEmpty) ...[
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(12),
              margin: const EdgeInsets.only(bottom: 12),
              decoration: BoxDecoration(
                color: c.subtle,
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: c.hairline),
              ),
              child: Text(
                question.localizedContextSnippet(lang)!,
                style: AppTypography.ui(
                  fontSize: 13,
                  height: 1.45,
                  color: c.ink,
                ),
              ),
            ),
          ],
          if (question.localizedDialogueContext(lang).isNotEmpty) ...[
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(12),
              margin: const EdgeInsets.only(bottom: 12),
              decoration: BoxDecoration(
                color: c.subtle,
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: c.hairline),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: question.localizedDialogueContext(lang)
                    .map(
                      (line) => Padding(
                        padding: const EdgeInsets.only(bottom: 4),
                        child: Text(
                          line,
                          style: AppTypography.ui(
                            fontSize: 13,
                            height: 1.4,
                            color: c.ink,
                          ),
                        ),
                      ),
                    )
                    .toList(),
              ),
            ),
          ],
          if (question.sentenceWithError != null &&
              question.sentenceWithError!.trim().isNotEmpty) ...[
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(12),
              margin: const EdgeInsets.only(bottom: 12),
              decoration: BoxDecoration(
                color: Color.alphaBlend(c.errorSoft, c.paper),
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: c.error.withValues(alpha: 0.35)),
              ),
              child: Text(
                question.sentenceWithError!,
                style: AppTypography.ui(
                  fontSize: 14,
                  fontWeight: FontWeight.w700,
                  color: c.ink,
                ),
              ),
            ),
          ],
          if (question.blankTemplate != null &&
              question.blankTemplate!.trim().isNotEmpty) ...[
            Container(
              width: double.infinity,
              padding: const EdgeInsets.all(12),
              margin: const EdgeInsets.only(bottom: 12),
              decoration: BoxDecoration(
                color: Color.alphaBlend(c.brandSoft, c.paper),
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: c.brand.withValues(alpha: 0.3)),
              ),
              child: Text(
                question.blankTemplate!,
                style: AppTypography.ui(
                  fontSize: 14,
                  fontWeight: FontWeight.w700,
                  color: c.ink,
                ),
              ),
            ),
          ],
          LearningTextWidget(
            text: question.localizedText(lang),
            style: AppTypography.ui(
              fontSize: 15.5,
              fontWeight: FontWeight.w800,
              color: c.ink,
              height: 1.35,
            ),
          ),
          if (question.formulaLatex != null &&
              question.formulaLatex!.trim().isNotEmpty) ...[
            const SizedBox(height: 10),
            if (lesson?.courseId == 'course_it' ||
                question.courseId == 'course_it' ||
                isCodeLikeContent(question.formulaLatex!))
              CodeBlockWidget(code: question.formulaLatex!)
            else
              Container(
                width: double.infinity,
                padding: const EdgeInsets.symmetric(
                  horizontal: 12,
                  vertical: 10,
                ),
                decoration: BoxDecoration(
                  color: c.brandSoft,
                  borderRadius: BorderRadius.circular(10),
                  border: Border.all(color: c.brand.withValues(alpha: 0.25)),
                ),
                child: MathFormulaWidget(
                  latex: question.formulaLatex!,
                  fontSize: 15.5,
                ),
              ),
          ],
          const SizedBox(height: 16),

          if (question.usesTextEvaluation) ...[
            TextField(
              key: const Key('free_text_answer_input'),
              controller: _textController,
              enabled: !lessonState.isSubmittingAnswer,
              textInputAction: TextInputAction.done,
              style: AppTypography.ui(
                fontSize: 15,
                fontWeight: FontWeight.w600,
                color: c.ink,
              ),
              decoration: InputDecoration(
                labelText: isRu ? 'Ваш ответ' : 'Javobingiz',
                hintText: question.mode == QuestionMode.fillBlank
                    ? (isRu
                          ? 'Введите пропущенное слово...'
                          : 'Böş joyga mos sözni yozing...')
                    : (isEnglishCourse
                          ? (isRu
                                ? 'Напишите ответ на английском...'
                                : 'Javobingizni ingliz tilida yozing...')
                          : (isRu
                                ? 'Введите ваш ответ...'
                                : 'Javobingizni kiriting...')),
                hintStyle: AppTypography.ui(
                  fontSize: 13.5,
                  color: c.slatefine,
                ),
                filled: true,
                fillColor: c.subtle,
                contentPadding: const EdgeInsets.symmetric(
                  horizontal: 14,
                  vertical: 14,
                ),
                border: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(14),
                  borderSide: BorderSide(color: c.slatefine),
                ),
                enabledBorder: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(14),
                  borderSide: BorderSide(color: c.slatefine),
                ),
                focusedBorder: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(14),
                  borderSide: BorderSide(color: c.brand, width: 1.8),
                ),
              ),
              onChanged: notifier.setTextAnswer,
              onSubmitted: (_) => _handleQuizSubmit(context, lang),
            ),
            const SizedBox(height: 10),
          ] else if (question.isSelfAssessed) ...[
            TextField(
              key: const Key('self_assessed_text_input'),
              controller: _textController,
              enabled: !lessonState.isSubmittingAnswer,
              maxLines: 3,
              textInputAction: TextInputAction.newline,
              style: AppTypography.ui(
                fontSize: 14.5,
                fontWeight: FontWeight.w600,
                color: c.ink,
              ),
              decoration: InputDecoration(
                labelText: isRu ? 'Ваш ответ' : 'Javobingiz',
                hintText: question.mode == QuestionMode.speakingPrompt
                    ? (isEnglishCourse
                          ? (isRu
                                ? 'Запишите краткие тезисы устного ответа на английском...'
                                : 'Oğzaki javobingiz matnini ingliz tilida yozing...')
                          : (isRu
                                ? 'Запишите краткие тезисы устного ответа...'
                                : 'Oğzaki javobingiz matnini yozing...'))
                    : (isEnglishCourse
                          ? (isRu
                                ? 'Напишите ваш короткий текст на английском...'
                                : 'Qisqa matningizni ingliz tilida yozing...')
                          : (isRu
                                ? 'Напишите ваш ответ...'
                                : 'Öz javobingizni yozing...')),
                hintStyle: AppTypography.ui(
                  fontSize: 13,
                  color: c.slatefine,
                ),
                filled: true,
                fillColor: c.subtle,
                contentPadding: const EdgeInsets.all(14),
                border: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(14),
                  borderSide: BorderSide(color: c.slatefine),
                ),
                enabledBorder: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(14),
                  borderSide: BorderSide(color: c.slatefine),
                ),
                focusedBorder: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(14),
                  borderSide: BorderSide(color: c.brand, width: 1.8),
                ),
              ),
              onChanged: notifier.setTextAnswer,
            ),
            if (result != null) ...[
              const SizedBox(height: 14),
              if (question.localizedSelfAssessmentNotice(lang) != null)
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(12),
                  margin: const EdgeInsets.only(bottom: 12),
                  decoration: BoxDecoration(
                    color: Color.alphaBlend(c.warningSoft, c.paper),
                    borderRadius: BorderRadius.circular(12),
                    border: Border.all(color: c.warning.withValues(alpha: 0.4)),
                  ),
                  child: Text(
                    question.localizedSelfAssessmentNotice(lang)!,
                    style: AppTypography.ui(
                      fontSize: 12.5,
                      fontWeight: FontWeight.w700,
                      color: c.ink,
                    ),
                  ),
                ),
              if (question.sampleResponse != null &&
                  question.sampleResponse!.trim().isNotEmpty) ...[
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(12),
                  margin: const EdgeInsets.only(bottom: 12),
                  decoration: BoxDecoration(
                    color: Color.alphaBlend(c.successSoft, c.paper),
                    borderRadius: BorderRadius.circular(12),
                    border: Border.all(color: c.success.withValues(alpha: 0.4)),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        isRu ? 'Пример ответа:' : 'Namuna javob:',
                        style: AppTypography.ui(
                          fontSize: 12,
                          fontWeight: FontWeight.w800,
                          color: c.successText,
                        ),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        question.sampleResponse!,
                        style: AppTypography.ui(
                          fontSize: 13.5,
                          fontWeight: FontWeight.w600,
                          color: c.ink,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
              if (question.rubricCriteria.isNotEmpty) ...[
                Text(
                  isRu ? 'Чек-лист самопроверки:' : 'Özini tekşiriş mezoni:',
                  style: AppTypography.ui(
                    fontSize: 12.5,
                    fontWeight: FontWeight.w800,
                    color: c.ink,
                  ),
                ),
                const SizedBox(height: 6),
                ...question.rubricCriteria.map(
                  (crit) => Material(
                    type: MaterialType.transparency,
                    child: CheckboxListTile(
                      dense: true,
                      contentPadding: EdgeInsets.zero,
                      controlAffinity: ListTileControlAffinity.leading,
                      value: lessonState.checkedRubricIds.contains(crit.id),
                      onChanged: (_) => notifier.toggleRubricCriterion(crit.id),
                      title: Text(
                        crit.localizedLabel(lang),
                        style: AppTypography.ui(
                          fontSize: 13,
                          fontWeight: FontWeight.w600,
                          color: c.ink,
                        ),
                      ),
                    ),
                  ),
                ),
              ],
            ],
          ] else if (question.mode == QuestionMode.wordMatch) ...[
            _buildWordMatchUi(
              context,
              question,
              lessonState,
              notifier,
              isRu,
              c,
            ),
          ] else if (question.mode == QuestionMode.sentenceOrder) ...[
            _buildSentenceOrderUi(
              context,
              question,
              lessonState,
              notifier,
              isRu,
              c,
            ),
          ] else
            ...List.generate(question.localizedOptions(lang).length, (idx) {
              final localizedOpts = question.localizedOptions(lang);
              final opt = localizedOpts[idx];
              final canonicalOpt =
                  idx < question.options.length ? question.options[idx] : opt;
              final isSelected = selectedIdx == idx;
              final isCorrectOption =
                  reveal &&
                  correctText.isNotEmpty &&
                  (canonicalOpt == correctText || opt == correctText);
              final isWrongPick = reveal && isSelected && !isCorrectOption;
              final solidSuccessBg = c.isDark ? c.success : c.successText;
              final solidErrorBg = c.isDark ? c.error : c.errorText;
              final solidBrandBg = c.isDark ? c.brand : c.ctaPrimary;
              final solidFg = c.isDark ? c.canvas : Colors.white;

              return Padding(
                padding: const EdgeInsets.only(bottom: 10),
                child: Semantics(
                  button: true,
                  selected: isSelected,
                  child: Material(
                    color: isCorrectOption
                        ? Color.alphaBlend(c.successSoft, c.paper)
                        : isWrongPick
                        ? Color.alphaBlend(c.errorSoft, c.paper)
                        : isSelected
                        ? Color.alphaBlend(c.brandSoft, c.paper)
                        : c.paper,
                    borderRadius: BorderRadius.circular(14),
                    child: InkWell(
                      onTap: lessonState.isSubmittingAnswer
                          ? null
                          : () => notifier.selectOption(idx),
                      borderRadius: BorderRadius.circular(14),
                      child: ConstrainedBox(
                        constraints: const BoxConstraints(minHeight: 48),
                        child: Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 14,
                            vertical: 12,
                          ),
                          decoration: BoxDecoration(
                            borderRadius: BorderRadius.circular(14),
                            border: Border.all(
                              color: isCorrectOption
                                  ? c.success
                                  : isWrongPick
                                  ? c.error
                                  : isSelected
                                  ? c.brand
                                  : c.hairline,
                              width:
                                  (isSelected || isCorrectOption || isWrongPick)
                                  ? 2
                                  : 1.2,
                            ),
                          ),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              if (isSelected || isCorrectOption || isWrongPick)
                                Padding(
                                  padding: const EdgeInsets.only(bottom: 6),
                                  child: Container(
                                    padding: const EdgeInsets.symmetric(
                                      horizontal: 8,
                                      vertical: 2,
                                    ),
                                    decoration: BoxDecoration(
                                      color: isCorrectOption
                                          ? solidSuccessBg
                                          : isWrongPick
                                          ? solidErrorBg
                                          : solidBrandBg,
                                      borderRadius: BorderRadius.circular(8),
                                    ),
                                    child: Text(
                                      isCorrectOption
                                          ? s.correctOptionBadge
                                          : isWrongPick
                                          ? s.yourChoiceBadge
                                          : s.selectedBadge,
                                      style: AppTypography.ui(
                                        fontSize: 10.5,
                                        fontWeight: FontWeight.w700,
                                        color: solidFg,
                                      ),
                                    ),
                                  ),
                                ),
                              Row(
                                children: [
                                  Container(
                                    width: 28,
                                    height: 28,
                                    decoration: BoxDecoration(
                                      color: isCorrectOption
                                          ? solidSuccessBg
                                          : isWrongPick
                                          ? solidErrorBg
                                          : isSelected
                                          ? solidBrandBg
                                          : c.subtle,
                                      borderRadius: BorderRadius.circular(8),
                                    ),
                                    child: Center(
                                      child: Text(
                                        _optionLabel(idx),
                                        style: AppTypography.mono(
                                          fontSize: 12,
                                          fontWeight: FontWeight.w800,
                                          color:
                                              (isSelected ||
                                                  isCorrectOption ||
                                                  isWrongPick)
                                              ? solidFg
                                              : c.graphite,
                                        ),
                                      ),
                                    ),
                                  ),
                                  if (opt != _optionLabel(idx))
                                    const SizedBox(width: 12),
                                  if (opt != _optionLabel(idx))
                                    Expanded(
                                      child: Text(
                                        opt,
                                        style: AppTypography.ui(
                                          fontSize: 14.5,
                                          fontWeight: isSelected
                                              ? FontWeight.w700
                                              : FontWeight.w600,
                                          color: c.ink,
                                        ),
                                      ),
                                    ),
                                  if (isCorrectOption)
                                    Icon(
                                      Icons.check_circle_rounded,
                                      color: c.successText,
                                      size: 20,
                                    )
                                  else if (isWrongPick)
                                    Icon(
                                      Icons.cancel_rounded,
                                      color: c.errorText,
                                      size: 20,
                                    )
                                  else if (isSelected)
                                    Icon(
                                      Icons.check_circle_rounded,
                                      color: c.brandStrong,
                                      size: 20,
                                    ),
                                ],
                              ),
                            ],
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
              );
            }),
          if (reveal) _buildInlineAnswerReveal(question, lang, c, s),
        ],
      ),
    );
  }

  String? _richModeLabel(QuestionMode mode, bool isRu) {
    switch (mode) {
      case QuestionMode.fillBlank:
        return isRu ? 'Заполните пропуск' : 'Böş joyni töldiring';
      case QuestionMode.wordMatch:
        return isRu ? 'Сопоставьте слова' : 'Sözlarni moslang';
      case QuestionMode.sentenceOrder:
        return isRu ? 'Составьте предложение' : 'Sözlarni tartiblang';
      case QuestionMode.errorCorrection:
        return isRu ? 'Исправьте ошибку' : 'Xatoni tuzating';
      case QuestionMode.conversationCompletion:
        return isRu ? 'Дополните диалог' : 'Suhbatni töldiring';
      case QuestionMode.speakingPrompt:
        return isRu ? 'Устная речь' : 'Oğzaki nutq';
      case QuestionMode.writingPrompt:
        return isRu ? 'Письмо' : 'Yozma iş';
      case QuestionMode.multipleChoice:
      case QuestionMode.textInput:
        return null;
    }
  }

  Widget _buildWordMatchUi(
    BuildContext context,
    Question question,
    LessonSessionState lessonState,
    LessonSessionNotifier notifier,
    bool isRu,
    AppSemanticColors c,
  ) {
    final lang = isRu ? 'ru' : 'uz';
    final sortedPairs = question.matchPairs.toList()
      ..sort(
        (a, b) => a.localizedRight(lang).compareTo(b.localizedRight(lang)),
      );
    final rightLabelByCanonical = <String, String>{
      for (final pair in question.matchPairs) pair.right: pair.localizedRight(lang),
    };
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Expanded(
              child: Text(
                isRu
                    ? 'Выберите пару слева и справа:'
                    : 'Çapdan sözni tanlang va öngdagi mosini bosing:',
                style: AppTypography.ui(
                  fontSize: 12,
                  fontWeight: FontWeight.w600,
                  color: c.graphite,
                ),
              ),
            ),
            if (lessonState.selectedMatchPairs.isNotEmpty) ...[
              const SizedBox(width: 8),
              TextButton(
                style: TextButton.styleFrom(
                  minimumSize: const Size(48, 48),
                  tapTargetSize: MaterialTapTargetSize.padded,
                ),
                onPressed: lessonState.isSubmittingAnswer
                    ? null
                    : notifier.clearMatchPairs,
                child: Text(isRu ? 'Сбросить' : 'Tozalaş'),
              ),
            ],
          ],
        ),
        const SizedBox(height: 8),
        ...question.matchPairs.map((pair) {
          final isActive = lessonState.activeMatchLeftId == pair.id;
          final matchedRight = lessonState.selectedMatchPairs[pair.id];
          return Padding(
            padding: const EdgeInsets.only(bottom: 8),
            child: Semantics(
              button: true,
              selected: isActive,
              child: InkWell(
                onTap: lessonState.isSubmittingAnswer
                    ? null
                    : () => notifier.selectMatchLeft(pair.id),
                borderRadius: BorderRadius.circular(12),
                child: Container(
                  width: double.infinity,
                  constraints: const BoxConstraints(minHeight: 48),
                  padding: const EdgeInsets.symmetric(
                    horizontal: 12,
                    vertical: 10,
                  ),
                  decoration: BoxDecoration(
                    color: isActive
                        ? Color.alphaBlend(c.brandSoft, c.paper)
                        : matchedRight != null
                        ? Color.alphaBlend(c.successSoft, c.paper)
                        : c.subtle,
                    borderRadius: BorderRadius.circular(12),
                    border: Border.all(
                      color: isActive
                          ? c.brand
                          : matchedRight != null
                          ? c.successText
                          : c.hairline,
                      width: isActive ? 1.8 : 1.0,
                    ),
                  ),
                  child: Row(
                    children: [
                      Icon(
                        matchedRight != null
                            ? Icons.check_circle_rounded
                            : isActive
                            ? Icons.radio_button_checked_rounded
                            : Icons.radio_button_unchecked_rounded,
                        size: 18,
                        color: matchedRight != null
                            ? c.successText
                            : isActive
                            ? c.brand
                            : c.slatefine,
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: Text(
                          pair.left,
                          style: AppTypography.ui(
                            fontSize: 13.5,
                            fontWeight: FontWeight.w700,
                            color: c.ink,
                          ),
                        ),
                      ),
                      if (matchedRight != null) ...[
                        Icon(
                          Icons.arrow_forward_rounded,
                          size: 16,
                          color: c.ink,
                        ),
                        const SizedBox(width: 6),
                        Flexible(
                          child: Text(
                            rightLabelByCanonical[matchedRight] ?? matchedRight,
                            style: AppTypography.ui(
                              fontSize: 13,
                              fontWeight: FontWeight.w800,
                              color: c.successText,
                            ),
                          ),
                        ),
                      ],
                    ],
                  ),
                ),
              ),
            ),
          );
        }),
        const SizedBox(height: 8),
        LayoutBuilder(
          builder: (context, constraints) {
            final maxLabelWidth = (constraints.maxWidth - 36).clamp(
              80.0,
              double.infinity,
            );
            return Wrap(
              spacing: 8,
              runSpacing: 8,
              children: sortedPairs.map((pair) {
                final rightText = pair.right;
                final displayRight = pair.localizedRight(lang);
                final used = lessonState.selectedMatchPairs.values.contains(
                  rightText,
                );
                return Semantics(
                  selected: used,
                  child: ActionChip(
                    materialTapTargetSize: MaterialTapTargetSize.padded,
                    avatar: used
                        ? Icon(
                            Icons.check_circle_rounded,
                            size: 16,
                            color: c.brand,
                          )
                        : null,
                    label: ConstrainedBox(
                      constraints: BoxConstraints(maxWidth: maxLabelWidth),
                      child: Builder(
                        builder: (chipCtx) => DefaultTextStyle(
                          style: DefaultTextStyle.of(chipCtx).style,
                          softWrap: true,
                          maxLines: null,
                          overflow: TextOverflow.visible,
                          child: Text(
                            displayRight,
                            softWrap: true,
                            overflow: TextOverflow.visible,
                            style: AppTypography.ui(
                              fontSize: 13,
                              fontWeight: FontWeight.w700,
                              color: c.ink,
                            ),
                          ),
                        ),
                      ),
                    ),
                    backgroundColor: used
                        ? Color.alphaBlend(c.brandSoft, c.paper)
                        : c.paper,
                    onPressed: lessonState.isSubmittingAnswer
                        ? null
                        : () => notifier.selectMatchRight(rightText),
                  ),
                );
              }).toList(),
            );
          },
        ),
      ],
    );
  }

  Widget _buildSentenceOrderUi(
    BuildContext context,
    Question question,
    LessonSessionState lessonState,
    LessonSessionNotifier notifier,
    bool isRu,
    AppSemanticColors c,
  ) {
    final sortedBank = List<String>.from(question.orderedTokens)..sort();
    final remainingCounts = <String, int>{};
    for (final t in sortedBank) {
      remainingCounts[t] = (remainingCounts[t] ?? 0) + 1;
    }
    for (final picked in lessonState.selectedOrderTokens) {
      final count = remainingCounts[picked] ?? 0;
      if (count > 0) remainingCounts[picked] = count - 1;
    }
    final availableTokens = <String>[];
    final seenCounts = <String, int>{};
    for (final t in sortedBank) {
      final used = seenCounts[t] ?? 0;
      if (used < (remainingCounts[t] ?? 0)) {
        availableTokens.add(t);
        seenCounts[t] = used + 1;
      }
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Expanded(
              child: Text(
                isRu ? 'Соберите предложение:' : 'Gapni tartib bilan tuzing:',
                style: AppTypography.ui(
                  fontSize: 12,
                  fontWeight: FontWeight.w600,
                  color: c.graphite,
                ),
              ),
            ),
            if (lessonState.selectedOrderTokens.isNotEmpty) ...[
              const SizedBox(width: 8),
              TextButton(
                style: TextButton.styleFrom(
                  minimumSize: const Size(48, 48),
                  tapTargetSize: MaterialTapTargetSize.padded,
                ),
                onPressed: lessonState.isSubmittingAnswer
                    ? null
                    : notifier.resetOrderTokens,
                child: Text(isRu ? 'Сбросить' : 'Tozalaş'),
              ),
            ],
          ],
        ),
        const SizedBox(height: 6),
        Container(
          width: double.infinity,
          constraints: const BoxConstraints(minHeight: 54),
          padding: const EdgeInsets.all(10),
          decoration: BoxDecoration(
            color: c.subtle,
            borderRadius: BorderRadius.circular(12),
            border: Border.all(color: c.hairline),
          ),
          child: lessonState.selectedOrderTokens.isEmpty
              ? Text(
                  isRu
                      ? 'Нажимайте на слова ниже по порядку'
                      : 'Quyidagi sözlarni ketma-ket bosing',
                  style: AppTypography.ui(fontSize: 12.5, color: c.slatefine),
                )
              : LayoutBuilder(
                  builder: (context, constraints) {
                    final maxLabelWidth = (constraints.maxWidth - 36).clamp(
                      80.0,
                      double.infinity,
                    );
                    return Wrap(
                      spacing: 6,
                      runSpacing: 6,
                      children: List.generate(
                        lessonState.selectedOrderTokens.length,
                        (i) => InputChip(
                          label: ConstrainedBox(
                            constraints: BoxConstraints(
                              maxWidth: maxLabelWidth,
                            ),
                            child: Builder(
                              builder: (chipCtx) => DefaultTextStyle(
                                style: DefaultTextStyle.of(chipCtx).style,
                                softWrap: true,
                                maxLines: null,
                                overflow: TextOverflow.visible,
                                child: Text(
                                  lessonState.selectedOrderTokens[i],
                                  softWrap: true,
                                  overflow: TextOverflow.visible,
                                  style: AppTypography.ui(
                                    fontSize: 13,
                                    fontWeight: FontWeight.w600,
                                    color: c.ink,
                                  ),
                                ),
                              ),
                            ),
                          ),
                          onPressed: lessonState.isSubmittingAnswer
                              ? null
                              : () => notifier.removeOrderTokenAt(i),
                        ),
                      ),
                    );
                  },
                ),
        ),
        const SizedBox(height: 12),
        LayoutBuilder(
          builder: (context, constraints) {
            final maxLabelWidth = (constraints.maxWidth - 36).clamp(
              80.0,
              double.infinity,
            );
            return Wrap(
              spacing: 8,
              runSpacing: 8,
              children: availableTokens
                  .map(
                    (token) => ActionChip(
                      label: ConstrainedBox(
                        constraints: BoxConstraints(maxWidth: maxLabelWidth),
                        child: Builder(
                          builder: (chipCtx) => DefaultTextStyle(
                            style: DefaultTextStyle.of(chipCtx).style,
                            softWrap: true,
                            maxLines: null,
                            overflow: TextOverflow.visible,
                            child: Text(
                              token,
                              softWrap: true,
                              overflow: TextOverflow.visible,
                              style: AppTypography.ui(
                                fontSize: 13,
                                fontWeight: FontWeight.w700,
                                color: c.ink,
                              ),
                            ),
                          ),
                        ),
                      ),
                      backgroundColor: c.paper,
                      onPressed: lessonState.isSubmittingAnswer
                          ? null
                          : () => notifier.addOrderToken(token),
                    ),
                  )
                  .toList(),
            );
          },
        ),
      ],
    );
  }

  Widget _buildInlineAnswerReveal(
    Question question,
    String lang,
    AppSemanticColors c,
    AppStrings s,
  ) {
    final lessonState = ref.read(lessonSessionNotifierProvider);
    final result = lessonState.answerResult;
    final lesson = lessonState.lesson;
    if (result == null) return const SizedBox.shrink();
    if (result.isCorrect) {
      if (question.isSelfAssessed) return const SizedBox.shrink();
      final optionFeedback =
          (result.optionFeedback != null &&
                  result.optionFeedback!.trim().isNotEmpty)
              ? result.optionFeedback!.trim()
              : question
                    .localizedOptionFeedback(result.selectedOption, lang)
                    ?.trim();
      final rawExplanation = question.localizedExplanation(lang).trim().isNotEmpty
          ? question.localizedExplanation(lang).trim()
          : result.explanation.trim();
      final hasOptionFeedback =
          optionFeedback != null && optionFeedback.isNotEmpty;
      final hasExplanation =
          rawExplanation.isNotEmpty && rawExplanation != optionFeedback;
      if (!hasOptionFeedback && !hasExplanation) {
        return const SizedBox.shrink();
      }
      final isRu = lang == 'ru';
      return Semantics(
        container: true,
        liveRegion: true,
        child: Container(
          width: double.infinity,
          margin: const EdgeInsets.only(top: 10),
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            color: Color.alphaBlend(c.successSoft, c.paper),
            borderRadius: BorderRadius.circular(14),
            border: Border.all(color: c.success.withValues(alpha: 0.35)),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Icon(
                    Icons.check_circle_rounded,
                    size: 18,
                    color: c.successText,
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      isRu ? 'Пояснение' : 'Tushuntirish',
                      style: AppTypography.ui(
                        fontSize: 13,
                        fontWeight: FontWeight.w800,
                        color: c.successText,
                      ),
                    ),
                  ),
                ],
              ),
              if (hasOptionFeedback) ...[
                const SizedBox(height: 6),
                LearningTextWidget(
                  text: optionFeedback,
                  style: AppTypography.ui(
                    fontSize: 12.5,
                    fontWeight: FontWeight.w700,
                    height: 1.4,
                    color: c.ink,
                  ),
                ),
              ],
              if (hasExplanation) ...[
                const SizedBox(height: 6),
                LearningTextWidget(
                  text: rawExplanation,
                  style: AppTypography.ui(
                    fontSize: 12.5,
                    height: 1.4,
                    color: c.graphite,
                  ),
                ),
              ],
            ],
          ),
        ),
      );
    }
    final isRu = lang == 'ru';
    final isTextOrRich = !question.usesOptionSelection;
    final localizedOpts = question.localizedOptions(lang);
    final selectedIdx = question.options.indexOf(result.selectedOption);
    final displaySelectedOption =
        (selectedIdx >= 0 && selectedIdx < localizedOpts.length)
        ? localizedOpts[selectedIdx]
        : result.selectedOption;
    final correctIdx = question.options.indexOf(result.correctOption);
    final correctText = (correctIdx >= 0 && correctIdx < localizedOpts.length)
        ? localizedOpts[correctIdx]
        : (result.correctOption.isNotEmpty ? result.correctOption : '—');
    final optionFeedback =
        (result.optionFeedback != null &&
            result.optionFeedback!.trim().isNotEmpty)
        ? result.optionFeedback
        : question.localizedOptionFeedback(result.selectedOption, lang);
    final wrongFeedback =
        optionFeedback ?? question.localizedWrongFeedback(lang);
    final explanation = isTextOrRich
        ? (result.explanation.trim().isNotEmpty &&
                  result.explanation.trim() !=
                      question.localizedExplanation(lang).trim()
              ? result.explanation
              : '')
        : (question.localizedExplanation(lang).trim().isNotEmpty
              ? question.localizedExplanation(lang)
              : result.explanation);
    final isCheckpointOrAlt =
        lesson != null &&
        (lesson.alternateExercise != null ||
            lesson.id.contains('checkpoint') ||
            lesson.id.contains('exit'));
    final skillMistakeStreak =
        lessonState.consecutiveMistakesBySkill[question.skillId] ?? 0;
    final questionMistakeStreak =
        lessonState.consecutiveMistakesByQuestion[question.id] ?? 0;
    final hasRepeatedMistake =
        skillMistakeStreak >= 2 || questionMistakeStreak >= 2;

    return Container(
      width: double.infinity,
      margin: const EdgeInsets.only(top: 10),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: Color.alphaBlend(c.errorSoft, c.paper),
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: c.error.withValues(alpha: 0.3)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Semantics(
            container: true,
            liveRegion: true,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  isTextOrRich
                      ? (isRu
                            ? 'Ваш ответ: ${result.selectedOption}'
                            : 'Sizning javobingiz: ${result.selectedOption}')
                      : s.youSelected(displaySelectedOption),
                  style: AppTypography.ui(
                    fontSize: 12.5,
                    fontWeight: FontWeight.w700,
                    color: c.errorText,
                  ),
                ),
                if (!isTextOrRich &&
                    correctText.isNotEmpty &&
                    correctText != '—') ...[
                  const SizedBox(height: 3),
                  Text(
                    s.correctAnswerIs(correctText),
                    style: AppTypography.ui(
                      fontSize: 13,
                      fontWeight: FontWeight.w800,
                      color: c.successText,
                    ),
                  ),
                ],
                if (wrongFeedback != null) ...[
                  const SizedBox(height: 6),
                  LearningTextWidget(
                    text: wrongFeedback,
                    style: AppTypography.ui(
                      fontSize: 12.5,
                      fontWeight: FontWeight.w700,
                      height: 1.4,
                      color: c.ink,
                    ),
                  ),
                ],
                if (explanation.trim().isNotEmpty &&
                    explanation != wrongFeedback) ...[
                  const SizedBox(height: 6),
                  LearningTextWidget(
                    text: explanation,
                    style: AppTypography.ui(
                      fontSize: 12.5,
                      height: 1.4,
                      color: c.graphite,
                    ),
                  ),
                ],
              ],
            ),
          ),
            if (hasRepeatedMistake) ...[
              const SizedBox(height: 10),
              Container(
                width: double.infinity,
                padding: const EdgeInsets.all(12),
                decoration: BoxDecoration(
                  color: Color.alphaBlend(c.warningSoft, c.paper),
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: c.warning.withValues(alpha: 0.45)),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      isRu ? 'Повторная ошибка' : 'Takroriy xato aniqlandi',
                      style: AppTypography.ui(
                        fontSize: 12.5,
                        fontWeight: FontWeight.w800,
                        color: c.ink,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      isRu
                          ? 'Несколько ошибок подряд. Выполните дополнительное упражнение для закрепления.'
                          : 'Ketma-ket xato qilindi. Mavzuni mustahkamlaş uçun qöşimça maşqni bajaring.',
                      style: AppTypography.ui(
                        fontSize: 12,
                        height: 1.35,
                        color: c.graphite,
                      ),
                    ),
                    const SizedBox(height: 8),
                    Wrap(
                      spacing: 8,
                      runSpacing: 6,
                      children: [
                        if (ref.read(lessonSessionNotifierProvider).lesson?.isFormativePractice != true)
                          AppButton(
                            text: isRu
                                ? 'Дополнительное упражнение'
                                : 'Qöşimça maşq',
                            size: AppButtonSize.small,
                            variant: AppButtonVariant.primary,
                            onPressed: () => _openReinforcementModal(
                              context,
                              useAlternate: isCheckpointOrAlt,
                            ),
                          ),
                        AppButton(
                          text: isRu
                              ? 'Посмотреть пример'
                              : 'Namuna misolni köriş',
                          size: AppButtonSize.small,
                          variant: AppButtonVariant.outline,
                          onPressed: () => ref
                              .read(lessonSessionNotifierProvider.notifier)
                              .reviewWorkedExample(),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ],
            const SizedBox(height: 10),
            Divider(color: c.error.withValues(alpha: 0.2), height: 1),
            const SizedBox(height: 10),
            Text(
              s.nextStepHint,
              style: AppTypography.ui(
                fontSize: 12,
                fontWeight: FontWeight.w800,
                color: c.ink,
              ),
            ),
            const SizedBox(height: 2),
            Text(
              s.nextStepWrongGuidance,
              style: AppTypography.ui(fontSize: 12, color: c.slatefine),
            ),
            const SizedBox(height: 10),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                OutlinedButton.icon(
                  onPressed: () => _openMistakeAnalysis(question, result, lang),
                  style: OutlinedButton.styleFrom(
                    minimumSize: const Size(48, 48),
                    tapTargetSize: MaterialTapTargetSize.padded,
                    padding: const EdgeInsets.symmetric(
                      horizontal: 12,
                      vertical: 10,
                    ),
                  ),
                  icon: Icon(
                    Icons.chat_bubble_outline_rounded,
                    size: 16,
                    color: c.brand,
                  ),
                  label: Text(s.yolchiAnalysisBtn),
                ),
                if (lesson?.isFormativePractice == true)
                  FilledButton.tonalIcon(
                    onPressed: () => ref
                        .read(lessonSessionNotifierProvider.notifier)
                        .reviewWorkedExample(),
                    style: FilledButton.styleFrom(
                      minimumSize: const Size(48, 48),
                      tapTargetSize: MaterialTapTargetSize.padded,
                      padding: const EdgeInsets.symmetric(
                        horizontal: 12,
                        vertical: 10,
                      ),
                    ),
                    icon: const Icon(Icons.menu_book_rounded, size: 16),
                    label: Text(
                      isRu ? 'Посмотреть пример' : 'Namuna misolni köriş',
                    ),
                  )
                else
                  FilledButton.tonalIcon(
                    onPressed: () => _openReinforcementModal(context),
                    style: FilledButton.styleFrom(
                      minimumSize: const Size(48, 48),
                      tapTargetSize: MaterialTapTargetSize.padded,
                      padding: const EdgeInsets.symmetric(
                        horizontal: 12,
                        vertical: 10,
                      ),
                    ),
                    icon: const Icon(Icons.bolt_rounded, size: 16),
                    label: Text(s.reinforceTopicBtn),
                  ),
                if (isCheckpointOrAlt && !lesson.isFormativePractice)
                  TextButton(
                    onPressed: () =>
                        _openReinforcementModal(context, useAlternate: true),
                    style: TextButton.styleFrom(
                      minimumSize: const Size(48, 48),
                      tapTargetSize: MaterialTapTargetSize.padded,
                    ),
                    child: Text(isRu ? 'Повторить упражнение' : 'Qayta maşq'),
                  ),
              ],
            ),
          ],
        ),
    );
  }

  void _openMistakeAnalysis(
    Question question,
    LessonAnswerResult answer,
    String lang,
  ) {
    final tutor = ref.read(aiTutorServiceProvider);
    final notifier = ref.read(lessonSessionNotifierProvider.notifier);
    final session = notifier.sessionGeneration;
    final step = notifier.stepGeneration;
    final isRu = lang == 'ru';
    final activeLesson = ref.read(lessonSessionNotifierProvider).lesson;
    final isFormative = activeLesson?.isFormativePractice == true;
    final effectiveSkillId = question.skillId.trim().isNotEmpty
        ? question.skillId
        : (activeLesson?.skillId ?? '');
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      builder: (sheet) => YolchiAiSheet(
        loadExplanation: () => tutor.explainMistake(
          AIExplanationRequest(
            courseId: question.courseId,
            skillId: effectiveSkillId,
            questionId: question.id,
            questionText: question.localizedText(lang),
            selectedOption: answer.selectedOption,
            correctOption: answer.correctOption,
            language: lang,
            lessonId: activeLesson?.id,
            topic: question.topic ?? activeLesson?.localizedTitle(lang),
          ),
        ),
        primaryActionLabel: isFormative
            ? (isRu ? 'Посмотреть пример' : 'Namuna misolni köriş')
            : null,
        onStartReinforcement: () {
          Navigator.pop(sheet);
          if (!mounted ||
              !identical(
                ref.read(lessonSessionNotifierProvider.notifier),
                notifier,
              ) ||
              notifier.sessionGeneration != session ||
              notifier.stepGeneration != step) {
            return;
          }
          if (ref.read(lessonSessionNotifierProvider).lesson?.isFormativePractice ==
              true) {
            notifier.reviewWorkedExample();
            return;
          }
          _openReinforcementModal(context);
        },
      ),
    );
  }

  Future<void> _handleQuizSubmit(BuildContext context, String lang) async {
    _clearInlineSuccess();
    ScaffoldMessenger.of(context).clearSnackBars();
    final s = _resolveStrings(context);
    final notifier = ref.read(lessonSessionNotifierProvider.notifier);
    final session = notifier.sessionGeneration;
    final step = notifier.stepGeneration;
    await notifier.submitInteractiveQuiz(uiLocale: lang);
    if (!context.mounted ||
        !identical(
          ref.read(lessonSessionNotifierProvider.notifier),
          notifier,
        ) ||
        notifier.sessionGeneration != session ||
        notifier.stepGeneration != step) {
      return;
    }
    final lessonState = ref.read(lessonSessionNotifierProvider);
    final answerResult = lessonState.answerResult;
    final steps = lessonState.lesson?.steps;
    final stepIndex = lessonState.currentStepIndex;
    final currentQuestion =
        (steps != null &&
            steps.isNotEmpty &&
            stepIndex >= 0 &&
            stepIndex < steps.length)
        ? steps[stepIndex].interactiveQuestion
        : null;

    if (answerResult != null && !answerResult.isCorrect) {
      HapticFeedback.heavyImpact();
    } else if (answerResult != null && answerResult.isCorrect) {
      HapticFeedback.lightImpact();
      if (lessonState.isCompleted) {
        _showLessonCompleted(context);
      } else if (currentQuestion?.isSelfAssessed == true) {
        // Leave self-assessed sample response & rubric checklist visible without blocking bottom actions.
        _showInlineSuccess(
          lang == 'ru'
              ? 'Сравните ответ с образцом и отметьте критерии.'
              : 'Javobingizni namuna bilan soliştirib, mezonlarni belgilang.',
        );
      } else {
        _showInlineSuccess(s.correctAnswerToast);
      }
    }
  }

  Future<void> _handleNextStep(BuildContext context) async {
    _clearInlineSuccess();
    ScaffoldMessenger.of(context).clearSnackBars();
    final s = _resolveStrings(context);
    final lang = s.isRu ? 'ru' : 'uz';
    final notifier = ref.read(lessonSessionNotifierProvider.notifier);
    final session = notifier.sessionGeneration;
    await notifier.nextStep(uiLocale: lang);
    if (!context.mounted ||
        !identical(
          ref.read(lessonSessionNotifierProvider.notifier),
          notifier,
        ) ||
        notifier.sessionGeneration != session) {
      return;
    }
    if (ref.read(lessonSessionNotifierProvider).isCompleted) {
      unawaited(_showLessonCompleted(context));
    }
  }

  Future<void> _showLessonCompleted(BuildContext context) async {
    if (_completionDialogOpen || !mounted) return;
    _completionDialogOpen = true;
    _flushCurrentHeartbeat();
    final c = AppSemanticColors.of(context);
    final s = _resolveStrings(context);
    final lang = s.isRu ? 'ru' : 'uz';
    final lessonState = ref.read(lessonSessionNotifierProvider);
    final lesson = lessonState.lesson;
    if (lesson?.courseId == 'course_computer_literacy_01') {
      final lessons =
          ref.read(courseStateNotifierProvider).activeCourse?.lessons ??
          const <String>[];
      final index = lessons.indexOf(lesson!.id);
      final nextId = index >= 0 && index < lessons.length - 1
          ? lessons[index + 1]
          : null;
      showDialog<void>(
        context: context,
        builder: (dialogContext) => AlertDialog(
          title: Text(s.lessonCompletedToast),
          content: Text(
            nextId == null
                ? 'Kursning oxirgi darsi yakunlandi.'
                : 'Dars saqlandi. Keyingi darsga o‘ting yoki modul yo‘liga qayting.',
          ),
          actions: [
            TextButton(
              onPressed: () {
                Navigator.of(dialogContext).pop();
                context.go('/roadmap');
              },
              child: Text(s.returnToRoadmap),
            ),
            if (nextId != null)
              FilledButton.icon(
                key: const Key('computer_completed_next_lesson'),
                onPressed: () async {
                  Navigator.of(dialogContext).pop();
                  await ref
                      .read(lessonSessionNotifierProvider.notifier)
                      .startLesson(nextId, uiLocale: lang);
                },
                icon: const Icon(Icons.skip_next_rounded),
                label: const Text('Keyingi dars'),
              ),
          ],
        ),
      );
      return;
    }
    final isFormative = lesson?.isFormativePractice == true;
    final profile = ref.read(learnerStateNotifierProvider).valueOrNull;
    final xpLabel = isFormative
        ? s.lessonFormativeXpBadge
        : (profile != null ? s.lessonCompletedTotalXp(profile.xp) : '+20 XP');
    final stepIdx = lesson != null && lesson.steps.isNotEmpty
        ? lessonState.currentStepIndex.clamp(0, lesson.steps.length - 1)
        : -1;
    final lastQuestion = stepIdx >= 0
        ? lesson!.steps[stepIdx].interactiveQuestion
        : null;
    final finalExplanation = !isFormative && lastQuestion != null
        ? (lastQuestion.localizedExplanation(lang).trim().isNotEmpty
              ? lastQuestion.localizedExplanation(lang).trim()
              : (lessonState.answerResult?.explanation.trim() ?? ''))
        : '';
    try {
      await showDialog<void>(
        context: context,
        barrierDismissible: false,
        builder: (dialogCtx) => AlertDialog(
          title: Row(
            children: [
              Icon(Icons.celebration_rounded, color: c.successText, size: 24),
              const SizedBox(width: 10),
              Expanded(
                child: Text(
                  isFormative
                      ? s.lessonFormativeCompletedTitle
                      : s.lessonCompletedModalTitle,
                  style: AppTypography.ui(
                    fontSize: 18,
                    fontWeight: FontWeight.w800,
                    color: c.ink,
                  ),
                ),
              ),
            ],
          ),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                if (lesson != null) ...[
                  Text(
                    lesson.localizedTitle(lang),
                    style: AppTypography.ui(
                      fontSize: 14,
                      fontWeight: FontWeight.w700,
                      color: c.ink,
                    ),
                  ),
                  const SizedBox(height: 8),
                ],
                Text(
                  isFormative
                      ? s.lessonFormativeCompletedBody
                      : s.lessonCompletedToast,
                  style: AppTypography.ui(
                    fontSize: 13.5,
                    height: 1.4,
                    color: c.graphite,
                  ),
                ),
                const SizedBox(height: 12),
                Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 10,
                    vertical: 6,
                  ),
                  decoration: BoxDecoration(
                    color: Color.alphaBlend(
                      isFormative ? c.warningSoft : c.successSoft,
                      c.paper,
                    ),
                    borderRadius: BorderRadius.circular(10),
                    border: Border.all(
                      color: (isFormative ? c.warning : c.success)
                          .withValues(alpha: 0.35),
                    ),
                  ),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(
                        Icons.bolt_rounded,
                        size: 16,
                        color: isFormative ? c.warningText : c.successText,
                      ),
                      const SizedBox(width: 6),
                      Flexible(
                        child: Text(
                          xpLabel,
                          style: AppTypography.mono(
                            fontSize: 12.5,
                            fontWeight: FontWeight.w800,
                            color: isFormative ? c.warningText : c.successText,
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
                if (finalExplanation.isNotEmpty) ...[
                  const SizedBox(height: 12),
                  Container(
                    width: double.infinity,
                    padding: const EdgeInsets.all(10),
                    decoration: BoxDecoration(
                      color: Color.alphaBlend(c.successSoft, c.paper),
                      borderRadius: BorderRadius.circular(10),
                      border: Border.all(
                        color: c.success.withValues(alpha: 0.3),
                      ),
                    ),
                    child: LearningTextWidget(
                      text: finalExplanation,
                      style: AppTypography.ui(
                        fontSize: 12.5,
                        height: 1.35,
                        color: c.ink,
                      ),
                    ),
                  ),
                ],
              ],
            ),
          ),
          actions: [
            SizedBox(
              width: double.infinity,
              child: AppButton(
                text: s.returnToRoadmap,
                isFullWidth: true,
                onPressed: () => Navigator.of(dialogCtx).pop(),
              ),
            ),
          ],
        ),
      );
    } finally {
      _completionDialogOpen = false;
    }
    if (!context.mounted) return;
    if (GoRouter.maybeOf(context) != null) {
      context.go('/roadmap');
    } else {
      Navigator.of(context).maybePop();
    }
  }

  Widget _buildAnswerError(String message, AppSemanticColors c) {
    return Semantics(
      container: true,
      liveRegion: true,
      child: Container(
        width: double.infinity,
        padding: const EdgeInsets.all(12),
        decoration: BoxDecoration(
          color: Color.alphaBlend(c.errorSoft, c.paper),
          borderRadius: BorderRadius.circular(12),
          border: Border.all(color: c.error.withValues(alpha: 0.3)),
        ),
        child: Row(
          children: [
            Icon(Icons.cloud_off_rounded, size: 18, color: c.errorText),
            const SizedBox(width: 8),
            Expanded(
              child: Text(
                message,
                style: AppTypography.ui(
                  fontSize: 12.5,
                  fontWeight: FontWeight.w600,
                  color: c.errorText,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  void _openReinforcementModal(
    BuildContext context, {
    bool useAlternate = false,
  }) {
    final notifier = ref.read(lessonSessionNotifierProvider.notifier);
    final session = notifier.sessionGeneration;
    final step = notifier.stepGeneration;
    final lesson = ref.read(lessonSessionNotifierProvider).lesson;
    if (lesson == null) return;
    if (lesson.isFormativePractice) {
      notifier.reviewWorkedExample();
      return;
    }
    if (lesson.requiresMastery && lesson.alternateExercise == null) {
      notifier.reviewWorkedExample();
      return;
    }

    final targetQuestion = (useAlternate && lesson.alternateExercise != null)
        ? lesson.alternateExercise!
        : lesson.reinforcementExercise;

    final s = _resolveStrings(context);
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (ctx) => ReinforcementSheet(
        question: targetQuestion,
        completionActionLabel: s.backToLesson,
        onSubmit: (selectedIndex) async {
          if (!context.mounted ||
              !identical(
                ref.read(lessonSessionNotifierProvider.notifier),
                notifier,
              ) ||
              notifier.sessionGeneration != session ||
              notifier.stepGeneration != step) {
            return null;
          }
          return await notifier.submitReinforcement(
            selectedIndex,
            useAlternate: useAlternate,
          );
        },
        onSubmitRichWithRubric: ({
          required int selectedIndex,
          String? selectedText,
          Map<String, String>? matchedPairs,
          List<String>? orderedTokens,
          List<String>? checkedCriteriaIds,
        }) async {
          if (!context.mounted ||
              !identical(
                ref.read(lessonSessionNotifierProvider.notifier),
                notifier,
              ) ||
              notifier.sessionGeneration != session ||
              notifier.stepGeneration != step) {
            return null;
          }
          return await notifier.submitReinforcement(
            selectedIndex,
            selectedText: selectedText,
            matchedPairs: matchedPairs,
            orderedTokens: orderedTokens,
            checkedCriteriaIds: checkedCriteriaIds,
            useAlternate: useAlternate,
          );
        },
        onGoToDashboard: () => Navigator.of(ctx).pop(),
      ),
    );
  }
}
