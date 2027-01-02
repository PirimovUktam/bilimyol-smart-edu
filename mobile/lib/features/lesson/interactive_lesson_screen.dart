import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../app/providers.dart';
import '../../core/auth/demo_session.dart';
import '../../core/l10n/app_strings.dart';
import '../../core/theme/app_semantic_colors.dart';
import '../../core/theme/app_typography.dart';
import '../../core/widgets/app_badge.dart';
import '../../core/widgets/app_button.dart';
import '../../core/widgets/app_card.dart';
import '../../core/widgets/friendly_error_state.dart';
import '../../core/widgets/math_text.dart';
import '../../data/services/i_ai_tutor_service.dart';
import '../../domain/assessment/tys_scoring.dart';
import '../../domain/entities/course.dart';
import '../../domain/entities/lesson.dart';
import '../../domain/entities/question.dart';
import '../../domain/repositories/i_learner_repository.dart';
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
import 'physics_lab_widget.dart';
import 'turkish_experience_widgets.dart';

enum _StepRailStatus { passed, reviewed }

class InteractiveLessonScreen extends ConsumerStatefulWidget {
  const InteractiveLessonScreen({super.key});

  @override
  ConsumerState<InteractiveLessonScreen> createState() =>
      _InteractiveLessonScreenState();
}

class _InteractiveLessonScreenState
    extends ConsumerState<InteractiveLessonScreen> {
  final TextEditingController _textController = TextEditingController();
  String? _lastTextStepKey;
  String? _inlineSuccessMessage;
  Timer? _successBannerTimer;
  int _lessonCombo = 0;
  String? _comboLessonId;
  String? _hintOpenStepKey;
  final Map<String, _StepRailStatus> _stepStatusById =
      <String, _StepRailStatus>{};

  static AppStrings _resolveStrings(BuildContext context) =>
      AppStrings.resolve(context);

  static String _optionLabel(int idx) =>
      idx < 26 ? String.fromCharCode(65 + idx) : '${idx + 1}';

  @override
  void dispose() {
    _successBannerTimer?.cancel();
    _textController.dispose();
    super.dispose();
  }

  void _showInlineSuccess(String message) {
    _successBannerTimer?.cancel();
    setState(() => _inlineSuccessMessage = message);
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
    final lessonState = ref.watch(lessonSessionNotifierProvider);
    final lesson = lessonState.lesson;
    final lang = s.languageCode;
    final isRu = s.isRu;

    if (lessonState.isLoading) {
      return Scaffold(
        appBar: AppBar(title: Text(s.lessonLabel)),
        body: const Center(child: CircularProgressIndicator()),
      );
    }

    if (lessonState.demoAccessRequired) {
      return Scaffold(
        appBar: AppBar(title: Text(s.lessonLabel)),
        body: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: AppCard(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text(
                    s.demoLessonGateTitle,
                    style: AppTypography.ui(
                      fontSize: 20,
                      fontWeight: FontWeight.w800,
                      color: c.ink,
                    ),
                    textAlign: TextAlign.center,
                  ),
                  const SizedBox(height: 10),
                  Text(
                    s.demoLessonGateDescription,
                    style: AppTypography.ui(fontSize: 14, color: c.slatefine),
                    textAlign: TextAlign.center,
                  ),
                  const SizedBox(height: 20),
                  AppButton(
                    text: s.demoLessonGateRegisterAction,
                    onPressed: () {
                      demoSessionActive.value = false;
                      context.go('/register');
                    },
                  ),
                  const SizedBox(height: 10),
                  AppButton(
                    text: s.demoLessonGateLoginAction,
                    variant: AppButtonVariant.outline,
                    onPressed: () {
                      demoSessionActive.value = false;
                      context.go('/login');
                    },
                  ),
                ],
              ),
            ),
          ),
        ),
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
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(s.lessonDataMissing, textAlign: TextAlign.center),
                const SizedBox(height: 12),
                AppButton(
                  text: s.returnToRoadmap,
                  onPressed: () {
                    ScaffoldMessenger.of(context).clearSnackBars();
                    if (context.canPop()) {
                      context.pop();
                    } else {
                      context.go('/roadmap');
                    }
                  },
                ),
              ],
            ),
          ),
        ),
      );
    }

    // Cross-course isolation: refuse to render a lesson from a different course.
    final activeCourse = ref.watch(courseStateNotifierProvider).activeCourse;
    if (activeCourse != null && lesson.courseId != activeCourse.id) {
      return Scaffold(
        appBar: AppBar(title: Text(s.lessonLabel)),
        body: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(s.crossCourseLessonError, textAlign: TextAlign.center),
                const SizedBox(height: 12),
                AppButton(
                  text: s.returnToRoadmap,
                  onPressed: () {
                    ScaffoldMessenger.of(context).clearSnackBars();
                    if (context.canPop()) {
                      context.pop();
                    } else {
                      context.go('/roadmap');
                    }
                  },
                ),
              ],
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
                  s.pick(
                    uz: 'Dars bosqiçlari topilmadi.',
                    ru: 'Шаги урока не найдены.',
                    en: 'No lesson steps found.',
                  ),
                  textAlign: TextAlign.center,
                ),
                const SizedBox(height: 12),
                AppButton(
                  text: s.returnToRoadmap,
                  onPressed: () {
                    ScaffoldMessenger.of(context).clearSnackBars();
                    context.go('/roadmap');
                  },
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
    final hasFullLessonUnlock =
        ref.watch(learnerStateNotifierProvider).valueOrNull
            ?.hasFullLessonUnlock ??
        false;
    final requiresPracticeCompletion =
        currentStep.computerActivity != null || currentStep.physicsLab != null;
    final activityCompleted =
        hasFullLessonUnlock ||
        !requiresPracticeCompletion ||
        lessonState.completedComputerActivityStepIds.contains(currentStep.id);
    final totalSteps = lesson.steps.length;
    final progress = (currentStepIndex + 1) / totalSteps;
    final disableAnimations =
        MediaQuery.maybeDisableAnimationsOf(context) ?? false;
    final passedQuestionIds = ref
        .read(lessonSessionNotifierProvider.notifier)
        .passedQuestionIds;
    if (_comboLessonId != lesson.id) {
      _comboLessonId = lesson.id;
      _lessonCombo = 0;
      _hintOpenStepKey = null;
      _stepStatusById.clear();
    }
    final stepKey = '${lesson.id}:${currentStep.id}';
    if (_lastTextStepKey != stepKey) {
      _lastTextStepKey = stepKey;
      _hintOpenStepKey = null;
      if (_textController.text != lessonState.textAnswer) {
        _textController.text = lessonState.textAnswer;
      }
    } else if (lessonState.textAnswer.isEmpty &&
        _textController.text.isNotEmpty) {
      _textController.clear();
    }

    return Scaffold(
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
            ScaffoldMessenger.of(context).clearSnackBars();
            context.go('/roadmap');
          },
        ),
        actions: [
          if (lesson.courseId == 'course_computer_literacy_01' ||
              lesson.courseId == 'course_physics_01') ...[
            IconButton(
              key: const Key('computer_previous_lesson'),
              tooltip: s.pick(
                uz: 'Oldingi dars',
                ru: 'Предыдущий урок',
                en: 'Previous lesson',
              ),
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
              tooltip: s.pick(
                uz: 'Keyingi dars',
                ru: 'Следующий урок',
                en: 'Next lesson',
              ),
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
              Navigator.of(context).push<void>(
                MaterialPageRoute(
                  builder: (_) => AITutorScreen(
                    lesson: lesson,
                    activeQuestion: currentStep.interactiveQuestion,
                  ),
                ),
              );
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
                    vertical: 6,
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
                            Wrap(
                              spacing: 8,
                              runSpacing: 4,
                              crossAxisAlignment: WrapCrossAlignment.center,
                              children: [
                                if (_lessonCombo >= 2)
                                  TweenAnimationBuilder<double>(
                                    key: ValueKey('combo_$_lessonCombo'),
                                    tween: Tween<double>(
                                      begin: disableAnimations ? 1.0 : 0.88,
                                      end: 1.0,
                                    ),
                                    duration: disableAnimations
                                        ? Duration.zero
                                        : const Duration(milliseconds: 200),
                                    curve: Curves.easeOutCubic,
                                    builder: (context, scale, child) =>
                                        AnimatedScale(
                                          scale: scale,
                                          duration: Duration.zero,
                                          child: child,
                                        ),
                                    child: Container(
                                      key: const Key('lesson_combo_pill'),
                                      padding: const EdgeInsets.symmetric(
                                        horizontal: 8,
                                        vertical: 3,
                                      ),
                                      decoration: BoxDecoration(
                                        color: Color.alphaBlend(
                                          c.warningSoft,
                                          c.paper,
                                        ),
                                        borderRadius: BorderRadius.circular(
                                          999,
                                        ),
                                        border: Border.all(
                                          color: c.warning.withValues(
                                            alpha: 0.45,
                                          ),
                                        ),
                                      ),
                                      child: Row(
                                        mainAxisSize: MainAxisSize.min,
                                        children: [
                                          Icon(
                                            Icons.local_fire_department_rounded,
                                            size: 13,
                                            color: c.warningText,
                                          ),
                                          const SizedBox(width: 4),
                                          Text(
                                            s.comboLabel(_lessonCombo),
                                            style: AppTypography.mono(
                                              fontSize: 11.5,
                                              fontWeight: FontWeight.w800,
                                              color: c.warningText,
                                            ),
                                          ),
                                        ],
                                      ),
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
                      const SizedBox(height: 4),
                      Semantics(
                        label: s.stepOf(currentStepIndex + 1, totalSteps),
                        child: Row(
                          key: const Key('lesson_step_rail'),
                          children: [
                            for (var idx = 0; idx < totalSteps; idx++) ...[
                              if (idx > 0)
                                SizedBox(width: totalSteps > 14 ? 2 : 4),
                              Expanded(
                                child: AnimatedContainer(
                                  duration: disableAnimations
                                      ? Duration.zero
                                      : const Duration(milliseconds: 200),
                                  height: idx == currentStepIndex ? 5 : 4,
                                  decoration: BoxDecoration(
                                    color: _resolveStepSegmentColor(
                                      stepIndex: idx,
                                      currentStepIndex: currentStepIndex,
                                      step: lesson.steps[idx],
                                      lessonState: lessonState,
                                      passedQuestionIds: passedQuestionIds,
                                      c: c,
                                    ),
                                    borderRadius: BorderRadius.circular(999),
                                  ),
                                ),
                              ),
                            ],
                          ],
                        ),
                      ),
                      if (hasFullLessonUnlock && totalSteps > 1) ...[
                        const SizedBox(height: 8),
                        SingleChildScrollView(
                          scrollDirection: Axis.horizontal,
                          child: Row(
                            children: [
                              for (var idx = 0; idx < totalSteps; idx++) ...[
                                if (idx > 0) const SizedBox(width: 6),
                                Builder(
                                  builder: (_) {
                                    final stepItem = lesson.steps[idx];
                                    final isCurrent = idx == currentStepIndex;
                                    final isLab =
                                        stepItem.physicsLab != null ||
                                        stepItem.computerActivity != null;
                                    final isQuiz =
                                        stepItem.interactiveQuestion != null;
                                    return ChoiceChip(
                                      key: ValueKey('admin_step_chip_$idx'),
                                      selected: isCurrent,
                                      visualDensity: VisualDensity.compact,
                                      avatar: isLab
                                          ? Icon(
                                              Icons.science_outlined,
                                              size: 14,
                                              color: isCurrent
                                                  ? Colors.white
                                                  : c.brandStrong,
                                            )
                                          : isQuiz
                                          ? Icon(
                                              Icons.quiz_outlined,
                                              size: 14,
                                              color: isCurrent
                                                  ? Colors.white
                                                  : c.brandStrong,
                                            )
                                          : null,
                                      label: Text(
                                        isLab
                                            ? '${idx + 1} · Lab'
                                            : isQuiz
                                            ? s.pick(
                                                uz: '${idx + 1} · Test',
                                                ru: '${idx + 1} · Тест',
                                                en: '${idx + 1} · Quiz',
                                              )
                                            : '${idx + 1}',
                                        style: AppTypography.mono(
                                          fontSize: 11.5,
                                          fontWeight: FontWeight.w700,
                                          color: isCurrent
                                              ? Colors.white
                                              : c.ink,
                                        ),
                                      ),
                                      selectedColor: c.ctaPrimary,
                                      backgroundColor: c.paper,
                                      side: BorderSide(
                                        color: isCurrent
                                            ? c.ctaPrimary
                                            : c.hairline,
                                      ),
                                      onSelected: (_) => ref
                                          .read(
                                            lessonSessionNotifierProvider
                                                .notifier,
                                          )
                                          .jumpToStep(idx, uiLocale: lang),
                                    );
                                  },
                                ),
                              ],
                            ],
                          ),
                        ),
                      ],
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
                            child: Text(
                              _inlineSuccessMessage!,
                              style: AppTypography.ui(
                                fontSize: 12.5,
                                fontWeight: FontWeight.w700,
                                color: c.ink,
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
                              minWidth: 28,
                              minHeight: 28,
                            ),
                            tooltip: s.close,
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
                    child: AnimatedSwitcher(
                      duration: disableAnimations
                          ? Duration.zero
                          : const Duration(milliseconds: 200),
                      switchInCurve: Curves.easeOutCubic,
                      switchOutCurve: Curves.easeInCubic,
                      transitionBuilder: (child, animation) {
                        if (disableAnimations) return child;
                        final slide = Tween<Offset>(
                          begin: const Offset(0, 0.03),
                          end: Offset.zero,
                        ).animate(animation);
                        return FadeTransition(
                          opacity: animation,
                          child: SlideTransition(
                            position: slide,
                            child: child,
                          ),
                        );
                      },
                      child: KeyedSubtree(
                        key: ValueKey(currentStep.id),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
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
                        if (s.isEn) ...[
                          Container(
                            key: const Key('lesson_body_language_notice'),
                            width: double.infinity,
                            padding: const EdgeInsets.symmetric(
                              horizontal: 12,
                              vertical: 8,
                            ),
                            decoration: BoxDecoration(
                              color: c.subtle,
                              borderRadius: BorderRadius.circular(12),
                              border: Border.all(color: c.hairline),
                            ),
                            child: Row(
                              children: [
                                Icon(
                                  Icons.language_rounded,
                                  size: 15,
                                  color: c.brand,
                                ),
                                const SizedBox(width: 8),
                                Expanded(
                                  child: Text(
                                    s.lessonBodyLanguageNotice,
                                    style: AppTypography.ui(
                                      fontSize: 12,
                                      fontWeight: FontWeight.w600,
                                      color: c.slatefine,
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          ),
                          const SizedBox(height: 10),
                        ],
                        if (isRu && lesson.translationSource == 'ai') ...[
                          Container(
                            key: const Key('ai_translation_badge'),
                            padding: const EdgeInsets.symmetric(
                              horizontal: 10,
                              vertical: 4,
                            ),
                            decoration: BoxDecoration(
                              color: c.brandSoft,
                              borderRadius: BorderRadius.circular(999),
                              border: Border.all(
                                color: c.brand.withValues(alpha: 0.35),
                              ),
                            ),
                            child: Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                Icon(
                                  Icons.auto_awesome_rounded,
                                  size: 13,
                                  color: c.brand,
                                ),
                                const SizedBox(width: 5),
                                Text(
                                  s.aiTranslationBadge,
                                  style: AppTypography.ui(
                                    fontSize: 11.5,
                                    fontWeight: FontWeight.w700,
                                    color: c.brand,
                                  ),
                                ),
                              ],
                            ),
                          ),
                          const SizedBox(height: 8),
                        ],
                        if (lesson.courseId == 'course_turkish_01') ...[
                          Wrap(
                            spacing: 6,
                            runSpacing: 6,
                            crossAxisAlignment: WrapCrossAlignment.center,
                            children: [
                              if (lesson.cefrLevel != null &&
                                  lesson.cefrLevel!.trim().isNotEmpty)
                                AppBadge(
                                  text: 'CEFR ${lesson.cefrLevel!}',
                                  variant: AppBadgeVariant.blue,
                                ),
                              if (lesson.skillDomain != null &&
                                  lesson.skillDomain!.trim().isNotEmpty)
                                TurkishDomainPill(
                                  domain: lesson.skillDomain!,
                                  isRu: isRu,
                                  localeCode: lang,
                                ),
                              TurkishEditorialBadgeWidget(
                                editorial: lesson.turkishEditorial,
                                isRu: isRu,
                                localeCode: lang,
                              ),
                            ],
                          ),
                          const SizedBox(height: 10),
                        ],
                        Text(
                          currentStep.localizedTitle(lang),
                          style: AppTypography.ui(
                            fontSize: 20,
                            fontWeight: FontWeight.w800,
                            color: c.ink,
                            height: 1.22,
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

                        // Content text
                        MathText(
                          currentStep.localizedContent(lang),
                          style: AppTypography.ui(
                            fontSize: 15,
                            color: c.graphite,
                            height: 1.5,
                          ),
                        ),
                        const SizedBox(height: 16),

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
                                            child: MathText(
                                              note,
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

                        // Formula Card
                        if (currentStep.formulaData != null) ...[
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
                                MathText(
                                  currentStep.formulaData!.description,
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
                                  child: MathText(
                                    currentStep.formulaData!.latex,
                                    displayOnly: true,
                                    textAlign: TextAlign.center,
                                    style: AppTypography.mono(
                                      fontSize: 17,
                                      fontWeight: FontWeight.w800,
                                      color: c.brand,
                                    ),
                                  ),
                                ),
                                const SizedBox(height: 12),
                                ...currentStep.formulaData!.variables.map((v) {
                                  return Padding(
                                    padding: const EdgeInsets.only(bottom: 4),
                                    child: MathText(
                                      '• ${v['symbol']}: ${v['meaning']}',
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
                            lessonId: lesson.id,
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
                        if (currentStep.physicsVisual != null) ...[
                          PhysicsVisualDiagramWidget(
                            key: ValueKey(
                              'physics_visual_${lesson.id}_${currentStep.id}',
                            ),
                            visual: currentStep.physicsVisual!,
                          ),
                          const SizedBox(height: 16),
                        ],
                        if (currentStep.physicsLab != null) ...[
                          PhysicsVirtualLabWidget(
                            key: ValueKey(
                              'physics_lab_${lesson.id}_${currentStep.id}',
                            ),
                            lab: currentStep.physicsLab!,
                            completed: lessonState
                                .completedComputerActivityStepIds
                                .contains(currentStep.id),
                            onCompleted: () => ref
                                .read(lessonSessionNotifierProvider.notifier)
                                .markComputerActivityCompleted(currentStep.id),
                            onReset: () => ref
                                .read(lessonSessionNotifierProvider.notifier)
                                .resetComputerActivity(currentStep.id),
                          ),
                          const SizedBox(height: 16),
                        ],
                        if (currentStep.turkishCarousel != null &&
                            currentStep.turkishCarousel!.isNotEmpty) ...[
                          TurkishCarouselDeckWidget(
                            key: ValueKey(
                              'turkish_carousel_${lesson.id}_${currentStep.id}',
                            ),
                            slides: currentStep.turkishCarousel!,
                            isRu: isRu,
                            localeCode: lang,
                          ),
                          const SizedBox(height: 16),
                        ],
                        if (currentStep.turkishGrammarLab != null) ...[
                          TurkishGrammarVisualizerWidget(
                            key: ValueKey(
                              'turkish_grammar_${lesson.id}_${currentStep.id}',
                            ),
                            lab: currentStep.turkishGrammarLab!,
                            isRu: isRu,
                            localeCode: lang,
                            isCompleted: lessonState
                                .completedComputerActivityStepIds
                                .contains(currentStep.id),
                            onCompleted: () => ref
                                .read(lessonSessionNotifierProvider.notifier)
                                .markComputerActivityCompleted(currentStep.id),
                          ),
                          const SizedBox(height: 16),
                        ],
                        if (currentStep.turkishSpeaking != null) ...[
                          TurkishSpeakingStudioWidget(
                            key: ValueKey(
                              'turkish_speaking_${lesson.id}_${currentStep.id}',
                            ),
                            activity: currentStep.turkishSpeaking!,
                            isRu: isRu,
                            localeCode: lang,
                          ),
                          const SizedBox(height: 16),
                        ],
                        if (currentStep.turkishVocabBank != null) ...[
                          TurkishVocabBankWidget(
                            key: ValueKey(
                              'turkish_vocab_${lesson.id}_${currentStep.id}',
                            ),
                            bank: currentStep.turkishVocabBank!,
                            isRu: isRu,
                            localeCode: lang,
                          ),
                          const SizedBox(height: 16),
                        ],

                        // Visual model: Math function graph
                        if (currentStep.visualModelData?.type ==
                            'function_graph') ...[
                          MathFunctionGraphWidget(
                            visualModelData: currentStep.visualModelData,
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
                        ] else if (currentStep.visualModelData?.type ==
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
                        if (currentStep.interactiveQuestion == null &&
                            currentStepIndex == totalSteps - 1 &&
                            lesson.courseId == 'course_turkish_01') ...[
                          _buildTurkishFinalSummaryCard(
                            lesson,
                            lessonState,
                            s,
                          ),
                          const SizedBox(height: 16),
                        ],
                        if (currentStep.interactiveQuestion == null &&
                            currentStepIndex == totalSteps - 1 &&
                            lesson.courseId == 'course_physics_01') ...[
                          _buildPhysicsErrorAnalysisCard(
                            lesson,
                            lessonState,
                            s,
                            c,
                          ),
                          const SizedBox(height: 16),
                        ],
                        if (lessonState.answerError != null)
                          _buildAnswerError(lessonState.answerError!, c),
                          ],
                        ),
                      ),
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
                      final hasQuizInput =
                          q != null &&
                          ((q.usesTextEvaluation || q.isSelfAssessed)
                              ? lessonState.textAnswer.trim().isNotEmpty
                              : q.mode == QuestionMode.wordMatch
                              ? lessonState.selectedMatchPairs.values.any(
                                  (v) => v.trim().isNotEmpty,
                                )
                              : q.mode == QuestionMode.sentenceOrder
                              ? lessonState.selectedOrderTokens.any(
                                  (t) => t.trim().isNotEmpty,
                                )
                              : lessonState.selectedOptionIndex != null);
                      final canAdvanceAfterQuiz =
                          q != null &&
                          lessonState.answerResult != null &&
                          ((q.isSelfAssessed &&
                                  lessonState.answerResult!.isCorrect) ||
                              (!q.isSelfAssessed &&
                                  isTurkishTysMock(lesson)) ||
                              (lesson.requiresMastery &&
                                  lesson.alternateExercise == null));
                      final baseId = q != null
                          ? (lessonState.variantBaseByQuestionId[q.id] ?? q.id)
                          : '';
                      final stepNeedsVariant =
                          q != null &&
                          !q.isSelfAssessed &&
                          lessonState.needsVariantQuestionIds.contains(baseId);
                      final wrongRevealLocked =
                          q != null &&
                          !q.isSelfAssessed &&
                          !isTurkishTysMock(lesson) &&
                          (stepNeedsVariant ||
                              (lessonState.answerResult != null &&
                                  !lessonState.answerResult!.isCorrect));
                      final quizCtaDisabled =
                          ((!hasQuizInput || lessonState.isSubmittingAnswer) &&
                              !canAdvanceAfterQuiz) ||
                          (!canAdvanceAfterQuiz && wrongRevealLocked);

                      final primaryAction = q != null
                          ? SizedBox(
                              width: double.infinity,
                              child: ElevatedButton(
                                style: ElevatedButton.styleFrom(
                                  backgroundColor: c.ctaPrimary,
                                  foregroundColor: Colors.white,
                                  minimumSize: const Size(44, 48),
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
                                    : () => _handleQuizSubmit(context, lang),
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
                                            ? (currentStepIndex < totalSteps - 1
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
                                      !activityCompleted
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
    );
  }

  Widget _buildInteractiveQuizCard(
    BuildContext context,
    Question question,
    String lang,
    AppSemanticColors c,
    AppStrings s,
  ) {
    final lessonState = ref.watch(lessonSessionNotifierProvider);
    final notifier = ref.read(lessonSessionNotifierProvider.notifier);
    final selectedIdx = lessonState.selectedOptionIndex;
    final result = lessonState.answerResult;
    final reveal = result != null && !result.isCorrect;
    final baseQuestionId =
        lessonState.variantBaseByQuestionId[question.id] ?? question.id;
    final stepNeedsVariant =
        !question.isSelfAssessed &&
        lessonState.needsVariantQuestionIds.contains(baseQuestionId);
    final showNeedsVariantGate = stepNeedsVariant && result == null;
    final isOldQuestionLocked =
        stepNeedsVariant || (reveal && !question.isSelfAssessed);
    final correctText = result?.correctOption ?? '';
    final activeStep = lessonState.lesson != null &&
            lessonState.currentStepIndex >= 0 &&
            lessonState.currentStepIndex < lessonState.lesson!.steps.length
        ? lessonState.lesson!.steps[lessonState.currentStepIndex]
        : null;
    final isPhysicsReinforcementStep =
        activeStep != null &&
        (activeStep.title.startsWith('10. Mustahkamlaş') ||
            activeStep.title.startsWith('10. Mustahkamlash'));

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
              if (isPhysicsReinforcementStep)
                AppBadge(
                  text: s.pick(
                    uz: 'Mustahkamlaş maşqi',
                    ru: 'Закрепление',
                    en: 'Reinforcement',
                  ),
                  variant: AppBadgeVariant.emerald,
                ),
              if (_richModeLabel(question.mode, s) != null)
                AppBadge(
                  text: _richModeLabel(question.mode, s)!,
                  variant: AppBadgeVariant.slate,
                ),
              if (question.cefrLevel != null &&
                  question.cefrLevel!.trim().isNotEmpty)
                AppBadge(
                  text: question.cefrLevel!,
                  variant: AppBadgeVariant.teal,
                ),
              if (question.skillDomain != null &&
                  question.skillDomain!.startsWith('phys_m'))
                AppBadge(
                  text: _physicsDomainLabel(question.skillDomain!, s),
                  variant: AppBadgeVariant.slate,
                ),
              if (question.physicsTier != null &&
                  question.physicsTier!.trim().isNotEmpty)
                AppBadge(
                  text: _physicsTierLabel(question.physicsTier!, s),
                  variant: question.physicsTier == 'aplus_challenge'
                      ? AppBadgeVariant.amber
                      : AppBadgeVariant.teal,
                ),
              if (question.isSelfAssessed)
                AppBadge(
                  text: s.pick(
                    uz: 'Öz-özini baholaş',
                    ru: 'Самооценка',
                    en: 'Self-assessment',
                  ),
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
          if (question.contextSnippet != null &&
              question.contextSnippet!.trim().isNotEmpty) ...[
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
                question.contextSnippet!,
                style: AppTypography.ui(
                  fontSize: 13,
                  height: 1.45,
                  color: c.ink,
                ),
              ),
            ),
          ],
          if (question.dialogueContext.isNotEmpty) ...[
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
                children: question.dialogueContext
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
          MathText(
            question.localizedText(lang),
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
            Container(
              key: ValueKey('question_formula_${question.id}'),
              width: double.infinity,
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
              decoration: BoxDecoration(
                color: Color.alphaBlend(c.brandSoft, c.paper),
                borderRadius: BorderRadius.circular(10),
                border: Border.all(color: c.brand.withValues(alpha: 0.25)),
              ),
              child: MathText(
                question.formulaLatex!,
                displayOnly: true,
                style: AppTypography.mono(
                  fontSize: 13,
                  fontWeight: FontWeight.w700,
                  color: c.ink,
                ),
              ),
            ),
          ],
          const SizedBox(height: 16),

          if (showNeedsVariantGate) ...[
            _buildNeedsVariantGate(context, lang, lessonState, c, s),
          ] else if (question.usesTextEvaluation) ...[
            TextField(
              key: const Key('free_text_answer_input'),
              controller: _textController,
              enabled: !lessonState.isSubmittingAnswer && !isOldQuestionLocked,
              textInputAction: TextInputAction.done,
              style: AppTypography.ui(
                fontSize: 15,
                fontWeight: FontWeight.w600,
                color: c.ink,
              ),
              decoration: InputDecoration(
                hintText: question.mode == QuestionMode.fillBlank
                    ? s.pick(
                        uz: 'Böş joyga mos sözni yozing...',
                        ru: 'Введите пропущенное слово...',
                        en: 'Type the missing word...',
                      )
                    : s.pick(
                        uz: 'Javobingizni ingliz tilida yozing...',
                        ru: 'Напишите ответ на английском...',
                        en: 'Type your answer in English...',
                      ),
                hintStyle: AppTypography.ui(fontSize: 13.5, color: c.slatefine),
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
            Builder(
              builder: (context) {
                final liveWords = countWords(lessonState.textAnswer);
                final minW = question.minWords ?? 0;
                final meetsMin = minW == 0 || liveWords >= minW;
                final isTr = question.courseId == 'course_turkish_01';
                return Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Wrap(
                      spacing: 8,
                      runSpacing: 6,
                      alignment: WrapAlignment.spaceBetween,
                      crossAxisAlignment: WrapCrossAlignment.center,
                      children: [
                        Text(
                          s.pick(
                            uz: 'Sizning javobingiz:',
                            ru: 'Ваш ответ:',
                            en: 'Your answer:',
                          ),
                          style: AppTypography.ui(
                            fontSize: 12.5,
                            fontWeight: FontWeight.w700,
                            color: c.ink,
                          ),
                        ),
                        Container(
                          key: const Key('self_assessed_word_count'),
                          padding: const EdgeInsets.symmetric(
                            horizontal: 8,
                            vertical: 3,
                          ),
                          decoration: BoxDecoration(
                            color: minW > 0
                                ? (meetsMin ? c.successSoft : c.warningSoft)
                                : c.subtle,
                            borderRadius: BorderRadius.circular(999),
                            border: Border.all(
                              color: minW > 0
                                  ? (meetsMin ? c.success : c.warning)
                                      .withValues(alpha: 0.45)
                                  : c.hairline,
                            ),
                          ),
                          child: Text(
                            '${s.pick(uz: '$liveWords söz', ru: '$liveWords слов', en: '$liveWords words')}${minW > 0 ? s.pick(uz: ' · kamida $minW söz', ru: ' · мин. $minW', en: ' · min. $minW') : ''}',
                            style: AppTypography.mono(
                              fontSize: 11.5,
                              fontWeight: FontWeight.w700,
                              color: minW > 0
                                  ? (meetsMin ? c.successText : c.ink)
                                  : c.slatefine,
                            ),
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: 8),
                    TextField(
                      key: const Key('self_assessed_text_input'),
                      controller: _textController,
                      enabled: !lessonState.isSubmittingAnswer,
                      maxLines: minW >= 125 ? 7 : 3,
                      textInputAction: TextInputAction.newline,
                      style: AppTypography.ui(
                        fontSize: 14.5,
                        fontWeight: FontWeight.w600,
                        color: c.ink,
                      ),
                      decoration: InputDecoration(
                        hintText: question.mode == QuestionMode.speakingPrompt
                            ? (isTr
                                  ? s.pick(
                                      uz: 'Oğzaki javobingiz matnini turk tilida yozing…',
                                      ru: 'Запишите ваш устный ответ по-турецки…',
                                      en: 'Write your spoken response in Turkish…',
                                    )
                                  : s.pick(
                                      uz: 'Oğzaki javobingiz matnini ingliz tilida yozing...',
                                      ru: 'Запишите краткие тезисы устного ответа на английском...',
                                      en: 'Write key notes for your spoken response in English...',
                                    ))
                            : (isTr
                                  ? s.pick(
                                      uz: 'Matningizni turk tilida yozing…',
                                      ru: 'Напишите ваш текст по-турецки…',
                                      en: 'Write your text in Turkish…',
                                    )
                                  : s.pick(
                                      uz: 'Qisqa matningizni ingliz tilida yozing...',
                                      ru: 'Напишите ваш короткий текст на английском...',
                                      en: 'Write your short response in English...',
                                    )),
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
                  ],
                );
              },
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
                        s.pick(
                          uz: 'Namuna javob:',
                          ru: 'Пример ответа:',
                          en: 'Sample answer:',
                        ),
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
                  s.pick(
                    uz: 'Özini tekşiriş mezoni:',
                    ru: 'Чек-лист самопроверки:',
                    en: 'Self-check rubric:',
                  ),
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
              s,
              c,
            ),
          ] else if (question.mode == QuestionMode.sentenceOrder) ...[
            _buildSentenceOrderUi(
              context,
              question,
              lessonState,
              notifier,
              s,
              c,
            ),
          ] else
            ...List.generate(question.options.length, (idx) {
              final opt = question.options[idx];
              final displayOpt = question.localizedOption(
                idx,
                s.contentLanguageCode,
              );
              final isSelected = selectedIdx == idx;
              final isCorrectOption =
                  reveal && correctText.isNotEmpty && opt == correctText;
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
                      onTap:
                          (lessonState.isSubmittingAnswer ||
                              isOldQuestionLocked)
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
                                      child: FittedBox(
                                        fit: BoxFit.scaleDown,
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
                                  ),
                                  if (opt != _optionLabel(idx))
                                    const SizedBox(width: 12),
                                  if (opt != _optionLabel(idx))
                                    Expanded(
                                      child: MathText(
                                        displayOpt,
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
          if (result == null && !showNeedsVariantGate) ...[
            const SizedBox(height: 10),
            _buildPreAnswerHintSection(
              context: context,
              step: activeStep,
              question: question,
              stepKey:
                  '${lessonState.lesson?.id ?? ''}:${activeStep?.id ?? question.id}',
              lang: lang,
              c: c,
              s: s,
            ),
          ],
          if (reveal) _buildInlineAnswerReveal(question, lang, c, s),
        ],
      ),
    );
  }

  String? _richModeLabel(QuestionMode mode, AppStrings s) {
    switch (mode) {
      case QuestionMode.fillBlank:
        return s.pick(
          uz: 'Böş joyni töldiring',
          ru: 'Заполните пропуск',
          en: 'Fill in the blank',
        );
      case QuestionMode.wordMatch:
        return s.pick(
          uz: 'Sözlarni moslang',
          ru: 'Сопоставьте слова',
          en: 'Match the words',
        );
      case QuestionMode.sentenceOrder:
        return s.pick(
          uz: 'Sözlarni tartiblang',
          ru: 'Составьте предложение',
          en: 'Build the sentence',
        );
      case QuestionMode.errorCorrection:
        return s.pick(
          uz: 'Xatoni tuzating',
          ru: 'Исправьте ошибку',
          en: 'Fix the error',
        );
      case QuestionMode.conversationCompletion:
        return s.pick(
          uz: 'Suhbatni töldiring',
          ru: 'Дополните диалог',
          en: 'Complete the dialogue',
        );
      case QuestionMode.speakingPrompt:
        return s.pick(
          uz: 'Oğzaki nutq',
          ru: 'Устная речь',
          en: 'Speaking',
        );
      case QuestionMode.writingPrompt:
        return s.pick(
          uz: 'Yozma iş',
          ru: 'Письмо',
          en: 'Writing',
        );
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
    AppStrings s,
    AppSemanticColors c,
  ) {
    final sortedRights = question.matchPairs.map((p) => p.right).toList()
      ..sort();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Expanded(
              child: Text(
                s.pick(
                  uz: 'Çapdan sözni tanlang va öngdagi mosini bosing:',
                  ru: 'Выберите пару слева и справа:',
                  en: 'Select an item on the left, then tap its match on the right:',
                ),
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
                onPressed: lessonState.isSubmittingAnswer
                    ? null
                    : notifier.clearMatchPairs,
                child: Text(
                  s.pick(uz: 'Tozalaş', ru: 'Сбросить', en: 'Clear'),
                ),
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
            child: InkWell(
              onTap: lessonState.isSubmittingAnswer
                  ? null
                  : () => notifier.selectMatchLeft(pair.id),
              borderRadius: BorderRadius.circular(12),
              child: Container(
                width: double.infinity,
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
                      Icon(Icons.arrow_forward_rounded, size: 16, color: c.ink),
                      const SizedBox(width: 6),
                      Flexible(
                        child: Text(
                          matchedRight,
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
              children: sortedRights.map((rightText) {
                final used = lessonState.selectedMatchPairs.values.contains(
                  rightText,
                );
                return ActionChip(
                  label: ConstrainedBox(
                    constraints: BoxConstraints(maxWidth: maxLabelWidth),
                    child: Builder(
                      builder: (chipCtx) => DefaultTextStyle(
                        style: DefaultTextStyle.of(chipCtx).style,
                        softWrap: true,
                        maxLines: null,
                        overflow: TextOverflow.visible,
                        child: Text(
                          rightText,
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
    AppStrings s,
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
                s.pick(
                  uz: 'Gapni tartib bilan tuzing:',
                  ru: 'Соберите предложение:',
                  en: 'Arrange the words in order:',
                ),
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
                onPressed: lessonState.isSubmittingAnswer
                    ? null
                    : notifier.resetOrderTokens,
                child: Text(
                  s.pick(uz: 'Tozalaş', ru: 'Сбросить', en: 'Clear'),
                ),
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
                  s.pick(
                    uz: 'Quyidagi sözlarni ketma-ket bosing',
                    ru: 'Нажимайте на слова ниже по порядку',
                    en: 'Tap the words below in order',
                  ),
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

  Widget _buildNeedsVariantGate(
    BuildContext context,
    String lang,
    LessonSessionState lessonState,
    AppSemanticColors c,
    AppStrings s,
  ) {
    final lesson = lessonState.lesson;
    final isFinalStep =
        lesson == null || lessonState.currentStepIndex >= lesson.steps.length - 1;
    final isLoading =
        lessonState.variantStatus == VariantRequestStatus.loading;
    final isExhausted =
        lessonState.variantStatus == VariantRequestStatus.exhausted;
    final isError = lessonState.variantStatus == VariantRequestStatus.error;

    return Container(
      key: const Key('needs_variant_gate'),
      width: double.infinity,
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: Color.alphaBlend(c.brandSoft, c.paper),
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: c.brand.withValues(alpha: 0.35)),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            s.needsVariantDescription,
            style: AppTypography.ui(
              fontSize: 13.5,
              fontWeight: FontWeight.w700,
              color: c.ink,
              height: 1.4,
            ),
          ),
          const SizedBox(height: 12),
          if (isExhausted)
            _buildExhaustedVariantCard(context, lang, isFinalStep, c, s)
          else ...[
            if (isError) ...[
              Text(
                lessonState.variantError ?? s.variantError,
                style: AppTypography.ui(
                  fontSize: 12.5,
                  fontWeight: FontWeight.w600,
                  color: c.errorText,
                ),
              ),
              const SizedBox(height: 8),
            ],
            FilledButton.icon(
              key: const Key('request_variant_btn'),
              onPressed: isLoading
                  ? null
                  : () => _handleRetryVariant(context, lang),
              icon: isLoading
                  ? const SizedBox(
                      width: 16,
                      height: 16,
                      child: CircularProgressIndicator(
                        strokeWidth: 2,
                        color: Colors.white,
                      ),
                    )
                  : const Icon(Icons.refresh_rounded, size: 18),
              label: Text(isLoading ? s.preparingVariant : s.getNewVariant),
            ),
          ],
        ],
      ),
    );
  }

  Widget _buildExhaustedVariantCard(
    BuildContext context,
    String lang,
    bool isFinalStep,
    AppSemanticColors c,
    AppStrings s,
  ) {
    return Container(
      key: const Key('variant_exhausted_notice'),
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
            s.variantExhaustedNotice,
            style: AppTypography.ui(
              fontSize: 12.5,
              fontWeight: FontWeight.w600,
              color: c.ink,
              height: 1.4,
            ),
          ),
          const SizedBox(height: 10),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              OutlinedButton.icon(
                key: const Key('recheck_variant_btn'),
                onPressed: () => _handleRetryVariant(context, lang),
                icon: const Icon(Icons.refresh_rounded, size: 16),
                label: Text(s.recheckVariant),
              ),
              if (!isFinalStep)
                FilledButton.icon(
                  onPressed: () => _handleNextStep(context),
                  icon: const Icon(Icons.arrow_forward_rounded, size: 16),
                  label: Text(s.nextStep),
                ),
            ],
          ),
        ],
      ),
    );
  }

  Future<void> _handleRetryVariant(BuildContext context, String lang) async {
    _clearInlineSuccess();
    ScaffoldMessenger.of(context).clearSnackBars();
    final res = await ref
        .read(lessonSessionNotifierProvider.notifier)
        .retryWithNewVariant(uiLocale: lang);
    if (!mounted) return;
    if (res?.status == RequestQuestionVariantStatus.issued) {
      _textController.clear();
    }
  }

  Widget _buildInlineAnswerReveal(
    Question question,
    String lang,
    AppSemanticColors c,
    AppStrings s,
  ) {
    final lessonState = ref.watch(lessonSessionNotifierProvider);
    final result = lessonState.answerResult;
    final lesson = lessonState.lesson;
    if (result == null || result.isCorrect) return const SizedBox.shrink();
    final isFinalStep =
        lesson == null || lessonState.currentStepIndex >= lesson.steps.length - 1;
    final variantLoading =
        lessonState.variantStatus == VariantRequestStatus.loading;
    final variantExhausted =
        lessonState.variantStatus == VariantRequestStatus.exhausted;
    final variantError =
        lessonState.variantStatus == VariantRequestStatus.error;
    final isTextOrRich = !question.usesOptionSelection;
    final correctText = result.correctOption.isNotEmpty
        ? result.correctOption
        : '—';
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

    return Semantics(
      liveRegion: true,
      child: Container(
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
            Text(
              isTextOrRich
                  ? s.yourAnswerLine(result.selectedOption)
                  : s.youSelected(result.selectedOption),
              style: AppTypography.ui(
                fontSize: 12.5,
                fontWeight: FontWeight.w700,
                color: c.errorText,
              ),
            ),
            if (!isTextOrRich) ...[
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
              MathText(
                wrongFeedback,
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
              MathText(
                explanation,
                style: AppTypography.ui(
                  fontSize: 12.5,
                  height: 1.4,
                  color: c.graphite,
                ),
              ),
            ],
            const SizedBox(height: 8),
            Container(
              key: const Key('yolchi_next_example_hint'),
              width: double.infinity,
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
              decoration: BoxDecoration(
                color: Color.alphaBlend(c.brandSoft, c.paper),
                borderRadius: BorderRadius.circular(10),
                border: Border.all(color: c.brand.withValues(alpha: 0.25)),
              ),
              child: Text(
                s.yolchiNextExampleHint,
                style: AppTypography.ui(
                  fontSize: 12,
                  fontWeight: FontWeight.w700,
                  color: c.brandStrong,
                ),
              ),
            ),
            if (variantExhausted) ...[
              const SizedBox(height: 10),
              _buildExhaustedVariantCard(context, lang, isFinalStep, c, s),
            ],
            if (variantError) ...[
              const SizedBox(height: 8),
              Text(
                lessonState.variantError ?? s.variantError,
                style: AppTypography.ui(
                  fontSize: 12,
                  fontWeight: FontWeight.w600,
                  color: c.errorText,
                ),
              ),
            ],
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
                      s.pick(
                        uz: 'Takroriy xato aniqlandi',
                        ru: 'Повторная ошибка',
                        en: 'Repeated mistake detected',
                      ),
                      style: AppTypography.ui(
                        fontSize: 12.5,
                        fontWeight: FontWeight.w800,
                        color: c.ink,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      s.pick(
                        uz: 'Ketma-ket xato qilindi. Mavzuni mustahkamlaş uçun qöşimça maşqni bajaring.',
                        ru: 'Несколько ошибок подряд. Выполните дополнительное упражнение для закрепления.',
                        en: 'Several mistakes in a row. Complete an extra practice exercise to reinforce this topic.',
                      ),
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
                        AppButton(
                          text: s.pick(
                            uz: 'Qöşimça maşq',
                            ru: 'Дополнительное упражнение',
                            en: 'Extra practice',
                          ),
                          size: AppButtonSize.small,
                          variant: AppButtonVariant.primary,
                          onPressed: () => _openReinforcementModal(
                            context,
                            useAlternate: isCheckpointOrAlt,
                          ),
                        ),
                        AppButton(
                          text: s.pick(
                            uz: 'Namuna misolni köriş',
                            ru: 'Посмотреть пример',
                            en: 'Review worked example',
                          ),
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
                if (!variantExhausted)
                  FilledButton.icon(
                    key: const Key('retry_new_variant_btn'),
                    onPressed: variantLoading
                        ? null
                        : () => _handleRetryVariant(context, lang),
                    style: FilledButton.styleFrom(
                      minimumSize: const Size(44, 44),
                      padding: const EdgeInsets.symmetric(
                        horizontal: 14,
                        vertical: 10,
                      ),
                    ),
                    icon: variantLoading
                        ? const SizedBox(
                            width: 16,
                            height: 16,
                            child: CircularProgressIndicator(
                              strokeWidth: 2,
                              color: Colors.white,
                            ),
                          )
                        : const Icon(Icons.refresh_rounded, size: 16),
                    label: Text(
                      variantLoading
                          ? s.preparingVariant
                          : s.retryWithNewVariant,
                    ),
                  ),
                OutlinedButton.icon(
                  onPressed: () => _openMistakeAnalysis(question, result, lang),
                  style: OutlinedButton.styleFrom(
                    minimumSize: const Size(44, 44),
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
                FilledButton.tonalIcon(
                  onPressed: () => _openReinforcementModal(context),
                  style: FilledButton.styleFrom(
                    minimumSize: const Size(44, 44),
                    padding: const EdgeInsets.symmetric(
                      horizontal: 12,
                      vertical: 10,
                    ),
                  ),
                  icon: const Icon(Icons.bolt_rounded, size: 16),
                  label: Text(s.reinforceTopicBtn),
                ),
              ],
            ),
          ],
        ),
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
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      builder: (sheet) => YolchiAiSheet(
        loadExplanation: () => tutor.explainMistake(
          AIExplanationRequest(
            courseId: question.courseId,
            skillId: question.skillId,
            questionId: question.id,
            questionText: question.localizedText(lang),
            selectedOption: answer.selectedOption,
            correctOption: answer.correctOption,
            language: lang,
            lessonId: ref.read(lessonSessionNotifierProvider).lesson?.id,
            topic:
                question.topic ??
                ref
                    .read(lessonSessionNotifierProvider)
                    .lesson
                    ?.localizedTitle(lang),
          ),
        ),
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
    final currentStepObj =
        (steps != null &&
            steps.isNotEmpty &&
            stepIndex >= 0 &&
            stepIndex < steps.length)
        ? steps[stepIndex]
        : null;
    final currentQuestion = currentStepObj?.interactiveQuestion;

    if (answerResult != null && !answerResult.isCorrect) {
      HapticFeedback.heavyImpact();
      setState(() {
        _lessonCombo = 0;
        if (currentStepObj != null) {
          _stepStatusById[currentStepObj.id] = _StepRailStatus.reviewed;
        }
      });
    } else if (answerResult != null && answerResult.isCorrect) {
      HapticFeedback.lightImpact();
      setState(() {
        _lessonCombo += 1;
        _hintOpenStepKey = null;
        if (currentStepObj != null) {
          _stepStatusById[currentStepObj.id] = _StepRailStatus.passed;
        }
      });
      if (lessonState.isCompleted) {
        _showLessonCompleted(context);
      } else if (currentQuestion?.isSelfAssessed == true) {
        // Leave self-assessed sample response & rubric checklist visible without blocking bottom actions.
        _showInlineSuccess(
          s.pick(
            uz: 'Javobingizni namuna bilan soliştirib, mezonlarni belgilang.',
            ru: 'Сравните ответ с образцом и отметьте критерии.',
            en: 'Compare your answer with the sample and check the rubric.',
          ),
        );
      } else {
        _showInlineSuccess(s.correctAnswerToast);
        await notifier.nextStep(uiLocale: lang);
      }
    }
  }

  Color _resolveStepSegmentColor({
    required int stepIndex,
    required int currentStepIndex,
    required LessonStep step,
    required LessonSessionState lessonState,
    required Set<String> passedQuestionIds,
    required AppSemanticColors c,
  }) {
    if (stepIndex == currentStepIndex) return c.brand;
    final localStatus = _stepStatusById[step.id];
    final q = step.interactiveQuestion;
    if (q != null) {
      final baseId = lessonState.variantBaseByQuestionId[q.id] ?? q.id;
      if (passedQuestionIds.contains(q.id) ||
          passedQuestionIds.contains(baseId) ||
          localStatus == _StepRailStatus.passed) {
        return c.success;
      }
      final hasMistake =
          lessonState.needsVariantQuestionIds.contains(baseId) ||
          (lessonState.consecutiveMistakesByQuestion[q.id] ?? 0) > 0 ||
          (lessonState.consecutiveMistakesByQuestion[baseId] ?? 0) > 0 ||
          localStatus == _StepRailStatus.reviewed;
      if (hasMistake) return c.warning;
      return c.hairline;
    }
    if (localStatus == _StepRailStatus.passed ||
        stepIndex < currentStepIndex ||
        lessonState.completedComputerActivityStepIds.contains(step.id)) {
      return c.success;
    }
    return c.hairline;
  }

  String _resolvePreAnswerHint(
    LessonStep? step,
    Question question,
    String lang,
    AppStrings s,
  ) {
    final formulaDesc = step?.formulaData?.description.trim();
    if (formulaDesc != null && formulaDesc.isNotEmpty) {
      return formulaDesc;
    }
    final notes = step?.localizedHighlightNotes(lang);
    if (notes != null && notes.isNotEmpty && notes.first.trim().isNotEmpty) {
      return notes.first.trim();
    }
    return s.hintFallback;
  }

  Widget _buildPreAnswerHintSection({
    required BuildContext context,
    required LessonStep? step,
    required Question question,
    required String stepKey,
    required String lang,
    required AppSemanticColors c,
    required AppStrings s,
  }) {
    final isOpen = _hintOpenStepKey == stepKey;
    final disableAnimations =
        MediaQuery.maybeDisableAnimationsOf(context) ?? false;
    final hintText = _resolvePreAnswerHint(step, question, lang, s);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Semantics(
          button: true,
          toggled: isOpen,
          label: s.hintButton,
          child: OutlinedButton.icon(
            key: const Key('lesson_hint_button'),
            onPressed: () {
              setState(() {
                _hintOpenStepKey = isOpen ? null : stepKey;
              });
            },
            style: OutlinedButton.styleFrom(
              minimumSize: const Size(44, 44),
              foregroundColor: c.brandStrong,
              backgroundColor: isOpen
                  ? Color.alphaBlend(c.brandSoft, c.paper)
                  : c.paper,
              side: BorderSide(
                color: isOpen ? c.brand : c.brandStrong.withValues(alpha: 0.45),
              ),
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(12),
              ),
            ),
            icon: Icon(
              isOpen
                  ? Icons.lightbulb_rounded
                  : Icons.lightbulb_outline_rounded,
              size: 17,
              color: c.brandStrong,
            ),
            label: Text(
              s.hintButton,
              style: AppTypography.ui(
                fontSize: 12.5,
                fontWeight: FontWeight.w700,
                color: c.brandStrong,
              ),
            ),
          ),
        ),
        AnimatedSwitcher(
          duration: disableAnimations
              ? Duration.zero
              : const Duration(milliseconds: 180),
          switchInCurve: Curves.easeOutCubic,
          switchOutCurve: Curves.easeInCubic,
          child: isOpen
              ? Container(
                  key: const Key('lesson_hint_panel'),
                  width: double.infinity,
                  margin: const EdgeInsets.only(top: 8),
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: Color.alphaBlend(c.brandSoft, c.paper),
                    borderRadius: BorderRadius.circular(12),
                    border: Border.all(
                      color: c.brand.withValues(alpha: 0.35),
                    ),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Icon(
                            Icons.tips_and_updates_rounded,
                            size: 15,
                            color: c.brandStrong,
                          ),
                          const SizedBox(width: 6),
                          Expanded(
                            child: Text(
                              s.hintTitle,
                              style: AppTypography.ui(
                                fontSize: 12.5,
                                fontWeight: FontWeight.w800,
                                color: c.brandStrong,
                              ),
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 6),
                      MathText(
                        hintText,
                        style: AppTypography.ui(
                          fontSize: 13,
                          height: 1.45,
                          color: c.ink,
                        ),
                      ),
                    ],
                  ),
                )
              : const SizedBox.shrink(),
        ),
      ],
    );
  }

  Future<void> _handleNextStep(BuildContext context) async {
    _clearInlineSuccess();
    ScaffoldMessenger.of(context).clearSnackBars();
    final s = _resolveStrings(context);
    final lang = s.languageCode;
    final notifier = ref.read(lessonSessionNotifierProvider.notifier);
    final prevState = ref.read(lessonSessionNotifierProvider);
    final prevSteps = prevState.lesson?.steps;
    final prevStep =
        (prevSteps != null &&
            prevState.currentStepIndex >= 0 &&
            prevState.currentStepIndex < prevSteps.length)
        ? prevSteps[prevState.currentStepIndex]
        : null;
    if (prevStep != null && prevStep.interactiveQuestion == null) {
      _stepStatusById[prevStep.id] = _StepRailStatus.passed;
    }
    _hintOpenStepKey = null;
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
      _showLessonCompleted(context);
    }
  }

  void _showLessonCompleted(BuildContext context) {
    final c = AppSemanticColors.of(context);
    final s = _resolveStrings(context);
    final lesson = ref.read(lessonSessionNotifierProvider).lesson;
    if (lesson?.courseId == 'course_computer_literacy_01' ||
        lesson?.courseId == 'course_physics_01') {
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
                ? s.pick(
                    uz: 'Kursning oxirgi darsi yakunlandi.',
                    ru: 'Последний урок курса завершён.',
                    en: 'You have completed the final lesson of this course.',
                  )
                : s.pick(
                    uz: 'Dars saqlandi. Keyingi darsga öting yoki modul yöliga qayting.',
                    ru: 'Урок сохранён. Перейдите к следующему уроку или вернитесь к пути обучения.',
                    en: 'Lesson saved. Continue to the next lesson or return to your learning path.',
                  ),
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
                      .startLesson(nextId, uiLocale: s.languageCode);
                },
                icon: const Icon(Icons.skip_next_rounded),
                label: Text(
                  s.pick(
                    uz: 'Keyingi dars',
                    ru: 'Следующий урок',
                    en: 'Next lesson',
                  ),
                ),
              ),
          ],
        ),
      );
      return;
    }
    final snackBg = c.isDark ? c.success : c.successText;
    final snackFg = c.isDark ? c.canvas : Colors.white;
    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(
        SnackBar(
          content: Text(
            s.lessonCompletedToast,
            style: AppTypography.ui(
              fontSize: 13.5,
              fontWeight: FontWeight.w700,
              color: snackFg,
            ),
          ),
          backgroundColor: snackBg,
        ),
      );
    context.go('/roadmap');
  }

  Widget _buildTurkishFinalSummaryCard(
    Lesson lesson,
    LessonSessionState lessonState,
    AppStrings s,
  ) {
    final notifier = ref.read(lessonSessionNotifierProvider.notifier);
    final passedIds = notifier.passedQuestionIds;
    final questions = lesson.steps
        .map((step) => step.interactiveQuestion)
        .whereType<Question>()
        .toList(growable: false);

    if (isTurkishTysMock(lesson)) {
      final readingQs = questions
          .where((q) => q.skillDomain == 'reading')
          .toList(growable: false);
      final listeningQs = questions
          .where((q) => q.skillDomain == 'listening')
          .toList(growable: false);
      final writingQs = questions
          .where((q) => q.skillDomain == 'writing')
          .toList(growable: false);
      final speakingQs = questions
          .where((q) => q.skillDomain == 'speaking')
          .toList(growable: false);

      final readingScore = scoreObjectiveSection(
        readingQs.where((q) => passedIds.contains(q.id)).length,
        readingQs.isEmpty ? 40 : readingQs.length,
      );
      final listeningScore = scoreObjectiveSection(
        listeningQs.where((q) => passedIds.contains(q.id)).length,
        listeningQs.isEmpty ? 30 : listeningQs.length,
      );

      var writingScore = 0.0;
      for (var i = 0; i < writingQs.length; i++) {
        final q = writingQs[i];
        final snap = lessonState.selfAssessmentByQuestionId[q.id];
        final maxPts =
            q.points ??
            (i == 0
                ? TysInternalTaskPoints.writingTask1
                : TysInternalTaskPoints.writingTask2);
        final minW = q.minWords ?? (i == 0 ? 125 : 200);
        writingScore += scoreSelfAssessedTask(
          points: maxPts,
          words: snap?.words ?? 0,
          minWords: minW,
          checked: snap?.checked ?? 0,
          totalCriteria: (snap != null && snap.total > 0)
              ? snap.total
              : (q.rubricCriteria.isEmpty ? 1 : q.rubricCriteria.length),
        );
      }

      var speakingScore = 0.0;
      for (var i = 0; i < speakingQs.length; i++) {
        final q = speakingQs[i];
        final snap = lessonState.selfAssessmentByQuestionId[q.id];
        final maxPts =
            q.points ??
            (i == 0
                ? TysInternalTaskPoints.speakingIndependent
                : TysInternalTaskPoints.speakingInteractiveEach);
        speakingScore += scoreSelfAssessedTask(
          points: maxPts,
          words: snap?.words ?? 0,
          minWords: q.minWords ?? 1,
          checked: snap?.checked ?? 0,
          totalCriteria: (snap != null && snap.total > 0)
              ? snap.total
              : (q.rubricCriteria.isEmpty ? 1 : q.rubricCriteria.length),
        );
      }

      final result = computeTysResult(
        TysSectionScores(
          reading: readingScore,
          listening: listeningScore,
          writing: writingScore,
          speaking: speakingScore,
        ),
      );
      return TurkishTysResultCardWidget(
        result: result,
        isRu: s.isRu,
        localeCode: s.languageCode,
      );
    }

    if (!lesson.id.endsWith('_99')) {
      return const SizedBox.shrink();
    }

    final total = questions.length;
    final passed = questions.where((q) => passedIds.contains(q.id)).length;
    final domainMap = <String, ({int passed, int total})>{};
    for (final q in questions) {
      final d = q.skillDomain ?? 'grammar';
      final prev = domainMap[d] ?? (passed: 0, total: 0);
      domainMap[d] = (
        passed: prev.passed + (passedIds.contains(q.id) ? 1 : 0),
        total: prev.total + 1,
      );
    }
    return TurkishLevelExitSummaryCardWidget(
      cefrLevel: lesson.cefrLevel ?? 'A1',
      correctCount: passed,
      totalCount: total,
      domainStats: [
        for (final entry in domainMap.entries)
          (
            domain: entry.key,
            passed: entry.value.passed,
            total: entry.value.total,
          ),
      ],
      isRu: s.isRu,
      localeCode: s.languageCode,
    );
  }

  String _physicsTierLabel(String tier, AppStrings s) {
    switch (tier) {
      case 'beginner':
        return s.pick(
          uz: 'Beginner · Boşlanğiç',
          ru: 'Beginner · Базовый',
          en: 'Beginner',
        );
      case 'intermediate':
        return s.pick(
          uz: 'Intermediate · Örta',
          ru: 'Intermediate · Средний',
          en: 'Intermediate',
        );
      case 'advanced':
        return s.pick(
          uz: 'Advanced · Yuqori',
          ru: 'Advanced · Продвинутый',
          en: 'Advanced',
        );
      case 'national_certificate':
        return s.pick(
          uz: 'Milliy sertifikat',
          ru: 'Национальный сертификат',
          en: 'National Certificate',
        );
      case 'aplus_challenge':
        return 'A+ Challenge';
      default:
        return s.pick(
          uz: 'Milliy sertifikat',
          ru: 'Национальный сертификат',
          en: 'National Certificate',
        );
    }
  }

  String _physicsDomainLabel(String domainId, AppStrings s, {bool short = false}) {
    switch (domainId) {
      case 'phys_m01':
        return short
            ? s.pick(
                uz: 'Fizika asoslari',
                ru: 'Основы физики',
                en: 'Physics fundamentals',
              )
            : s.pick(
                uz: '1-modul · Fizika asoslari',
                ru: 'Модуль 1 · Основы физики',
                en: 'Module 1 · Physics fundamentals',
              );
      case 'phys_m02':
        return short
            ? s.pick(uz: 'Mexanika', ru: 'Механика', en: 'Mechanics')
            : s.pick(
                uz: '2-modul · Mexanika',
                ru: 'Модуль 2 · Механика',
                en: 'Module 2 · Mechanics',
              );
      case 'phys_m03':
        return short
            ? s.pick(
                uz: 'MKN va Termodinamika',
                ru: 'МКТ и Термодинамика',
                en: 'Molecular physics & thermodynamics',
              )
            : s.pick(
                uz: '3-modul · Molekulyar fizika va termodinamika',
                ru: 'Модуль 3 · Молекулярная физика и термодинамика',
                en: 'Module 3 · Molecular physics & thermodynamics',
              );
      case 'phys_m04':
        return short
            ? s.pick(
                uz: 'Elektrodinamika',
                ru: 'Электродинамика',
                en: 'Electrodynamics',
              )
            : s.pick(
                uz: '4-modul · Elektr va magnitizm',
                ru: 'Модуль 4 · Электричество и магнетизм',
                en: 'Module 4 · Electricity & magnetism',
              );
      case 'phys_m05':
        return short
            ? s.pick(
                uz: 'Tebraniş va tölqinlar',
                ru: 'Колебания и волны',
                en: 'Oscillations & waves',
              )
            : s.pick(
                uz: '5-modul · Tebranişlar va tölqinlar',
                ru: 'Модуль 5 · Колебания и волны',
                en: 'Module 5 · Oscillations & waves',
              );
      case 'phys_m06':
        return short
            ? s.pick(uz: 'Optika', ru: 'Оптика', en: 'Optics')
            : s.pick(
                uz: '6-modul · Optika',
                ru: 'Модуль 6 · Оптика',
                en: 'Module 6 · Optics',
              );
      case 'phys_m07':
        return short
            ? s.pick(
                uz: 'Nisbiylik nazariyasi',
                ru: 'Теория относительности',
                en: 'Relativity',
              )
            : s.pick(
                uz: '7-modul · Nisbiylik nazariyasi',
                ru: 'Модуль 7 · Теория относительности',
                en: 'Module 7 · Theory of relativity',
              );
      case 'phys_m08':
        return short
            ? s.pick(
                uz: 'Kvant va yadro',
                ru: 'Квант и ядро',
                en: 'Quantum & nuclear',
              )
            : s.pick(
                uz: '8-modul · Kvant va yadro fizikasi',
                ru: 'Модуль 8 · Квантовая и ядерная физика',
                en: 'Module 8 · Quantum & nuclear physics',
              );
      default:
        return domainId;
    }
  }

  (String, String) _estimatePhysicsCertificateGrade(int scorePct, AppStrings s) {
    final clamped = scorePct.clamp(0, 100);
    if (clamped >= 90) {
      final approx = (70 + ((clamped - 90) / 10) * 15).round();
      return (
        'A+',
        s.pick(
          uz: 'A+ daraja (~$approx ball · Maksimal imtiyoz, 70+ shkala)',
          ru: 'Уровень A+ (~$approx баллов · Максимальная льгота, шкала 70+)',
          en: 'Grade A+ (~$approx pts · Top tier, 70+ scale)',
        ),
      );
    }
    if (clamped >= 82) {
      final approx = (65 + ((clamped - 82) / 8) * 4.5).round();
      return (
        'A',
        s.pick(
          uz: 'A daraja (~$approx ball · Maksimal imtiyoz, 65–69,9 shkala)',
          ru: 'Уровень A (~$approx баллов · Максимальная льгота, 65–69,9)',
          en: 'Grade A (~$approx pts · Top tier, 65–69.9 scale)',
        ),
      );
    }
    if (clamped >= 74) {
      final approx = (60 + ((clamped - 74) / 8) * 4.5).round();
      return (
        'B+',
        s.pick(
          uz: 'B+ daraja (~$approx ball · Proporsional ball, 60–64,9 shkala)',
          ru: 'Уровень B+ (~$approx баллов · Пропорциональный балл, 60–64,9)',
          en: 'Grade B+ (~$approx pts · Proportional credit, 60–64.9 scale)',
        ),
      );
    }
    if (clamped >= 65) {
      final approx = (55 + ((clamped - 65) / 9) * 4.5).round();
      return (
        'B',
        s.pick(
          uz: 'B daraja (~$approx ball · Proporsional ball, 55–59,9 shkala)',
          ru: 'Уровень B (~$approx баллов · Пропорциональный балл, 55–59,9)',
          en: 'Grade B (~$approx pts · Proportional credit, 55–59.9 scale)',
        ),
      );
    }
    if (clamped >= 55) {
      final approx = (50 + ((clamped - 55) / 10) * 4.5).round();
      return (
        'C+',
        s.pick(
          uz: 'C+ daraja (~$approx ball · Proporsional ball, 50–54,9 shkala)',
          ru: 'Уровень C+ (~$approx баллов · Пропорциональный балл, 50–54,9)',
          en: 'Grade C+ (~$approx pts · Proportional credit, 50–54.9 scale)',
        ),
      );
    }
    if (clamped >= 46) {
      final approx = (46 + ((clamped - 46) / 9) * 3.5).round();
      return (
        'C',
        s.pick(
          uz: 'C daraja (~$approx ball · Sertifikat chegarasi, 46–49,9 shkala)',
          ru: 'Уровень C (~$approx баллов · Базовый сертификат, 46–49,9)',
          en: 'Grade C (~$approx pts · Base certificate, 46–49.9 scale)',
        ),
      );
    }
    final approx = ((clamped / 46) * 45).round();
    return (
      '<46',
      s.pick(
        uz: 'Sertifikat chegarasidan past (~$approx ball < 46 ball)',
        ru: 'Ниже порога сертификата (~$approx баллов < 46)',
        en: 'Below certificate threshold (~$approx pts < 46)',
      ),
    );
  }

  Widget _buildPhysicsErrorAnalysisCard(
    Lesson lesson,
    LessonSessionState lessonState,
    AppStrings s,
    AppSemanticColors c,
  ) {
    final notifier = ref.read(lessonSessionNotifierProvider.notifier);
    final passedIds = notifier.passedQuestionIds;
    final lang = s.languageCode;
    final quizSteps = <(int, LessonStep, Question)>[];
    final uncompletedLabs = <(int, LessonStep)>[];
    for (final (idx, step) in lesson.steps.indexed) {
      if (step.interactiveQuestion != null) {
        quizSteps.add((idx, step, step.interactiveQuestion!));
      }
      if (step.physicsLab != null &&
          !lessonState.completedComputerActivityStepIds.contains(step.id)) {
        uncompletedLabs.add((idx, step));
      }
    }
    final totalQuiz = quizSteps.length;
    final passedCount = quizSteps
        .where((entry) => passedIds.contains(entry.$3.id))
        .length;
    final requiredQuiz = (totalQuiz * 0.8).ceil();
    final scorePct = totalQuiz > 0 ? ((passedCount / totalQuiz) * 100).round() : 0;
    final ready = passedCount >= requiredQuiz && uncompletedLabs.isEmpty;
    final (gradeBand, gradeLabel) = _estimatePhysicsCertificateGrade(
      scorePct,
      s,
    );

    final domainOrder = <String>[];
    final domainTotals = <String, int>{};
    final domainPassed = <String, int>{};
    final domainFirstMissed = <String, int?>{};
    for (final entry in quizSteps) {
      final domainId = entry.$3.skillDomain ?? lesson.moduleId ?? 'phys_m01';
      if (!domainTotals.containsKey(domainId)) {
        domainOrder.add(domainId);
        domainTotals[domainId] = 0;
        domainPassed[domainId] = 0;
        domainFirstMissed[domainId] = null;
      }
      domainTotals[domainId] = domainTotals[domainId]! + 1;
      if (passedIds.contains(entry.$3.id)) {
        domainPassed[domainId] = domainPassed[domainId]! + 1;
      } else {
        domainFirstMissed[domainId] ??= entry.$1;
      }
    }
    final isMultiDomainExam = domainOrder.length > 1;
    final weakDomains = domainOrder
        .where(
          (d) =>
              (domainTotals[d] ?? 0) > 0 &&
              (domainPassed[d] ?? 0) / domainTotals[d]! < 0.8,
        )
        .toList(growable: false);

    return AppCard(
      key: const ValueKey('physics_error_analysis_card'),
      padding: const EdgeInsets.all(16),
      backgroundColor: c.subtle,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Wrap(
            spacing: 8,
            runSpacing: 6,
            alignment: WrapAlignment.spaceBetween,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              AppBadge(
                text: s.pick(
                  uz: 'Milliy sertifikat · Xatolar tahlili',
                  ru: 'Диагностика и разбор ошибок',
                  en: 'National Certificate · Error analysis',
                ),
                variant: AppBadgeVariant.blue,
              ),
              AppBadge(
                text: scorePct >= 90 && uncompletedLabs.isEmpty
                    ? s.pick(uz: 'A+ Daraja', ru: 'A+ Daraja', en: 'A+ Tier')
                    : ready
                    ? s.pick(
                        uz: '80% mezon bajarildi',
                        ru: 'Порог 80% пройден',
                        en: '80% threshold met',
                      )
                    : s.pick(
                        uz: 'Qayta işlaş zarur (<80%)',
                        ru: 'Нужно доработать (<80%)',
                        en: 'Review needed (<80%)',
                      ),
                variant: scorePct >= 90 && uncompletedLabs.isEmpty
                    ? AppBadgeVariant.teal
                    : ready
                    ? AppBadgeVariant.blue
                    : AppBadgeVariant.amber,
              ),
            ],
          ),
          const SizedBox(height: 8),
          Text(
            s.pick(
              uz: 'Bilim tekşiruvi natijasi: $passedCount / $totalQuiz ($scorePct%)',
              ru: 'Результат проверки: $passedCount / $totalQuiz ($scorePct%)',
              en: 'Assessment result: $passedCount / $totalQuiz ($scorePct%)',
            ),
            style: AppTypography.ui(
              fontSize: 15,
              fontWeight: FontWeight.w800,
              color: c.ink,
            ),
          ),
          const SizedBox(height: 10),
          Container(
            key: const ValueKey('physics_certificate_band_card'),
            width: double.infinity,
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
            decoration: BoxDecoration(
              color: c.paper,
              borderRadius: BorderRadius.circular(12),
              border: Border.all(color: c.brand.withValues(alpha: 0.3)),
            ),
            child: Row(
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        s.pick(
                          uz: 'Taxminiy Milliy sertifikat darajasi',
                          ru: 'Оценка уровня Национального сертификата',
                          en: 'Estimated National Certificate tier',
                        ),
                        style: AppTypography.ui(
                          fontSize: 11,
                          fontWeight: FontWeight.w700,
                          color: c.slatefine,
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        gradeLabel,
                        style: AppTypography.ui(
                          fontSize: 12.5,
                          fontWeight: FontWeight.w800,
                          color: c.ink,
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(width: 10),
                Builder(
                  builder: (_) {
                    final (badgeBg, badgeFg, badgeBorder) =
                        (gradeBand == 'A+' || gradeBand == 'A')
                        ? (
                            c.successSoft,
                            c.successText,
                            c.success.withValues(alpha: 0.35),
                          )
                        : (gradeBand == 'B+' || gradeBand == 'B')
                        ? (
                            c.brandSoft,
                            c.brandStrong,
                            c.brand.withValues(alpha: 0.35),
                          )
                        : (gradeBand == 'C+' || gradeBand == 'C')
                        ? (
                            c.warningSoft,
                            c.warningText,
                            c.warning.withValues(alpha: 0.35),
                          )
                        : (
                            c.errorSoft,
                            c.errorText,
                            c.error.withValues(alpha: 0.35),
                          );
                    return Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 10,
                        vertical: 6,
                      ),
                      decoration: BoxDecoration(
                        color: badgeBg,
                        borderRadius: BorderRadius.circular(10),
                        border: Border.all(color: badgeBorder),
                      ),
                      child: Text(
                        gradeBand,
                        style: AppTypography.mono(
                          fontSize: 13,
                          fontWeight: FontWeight.w800,
                          color: badgeFg,
                        ),
                      ),
                    );
                  },
                ),
              ],
            ),
          ),
          const SizedBox(height: 8),
          Text(
            ready
                ? s.pick(
                    uz: 'Ötiş mezoni (kamida $requiredQuiz/$totalQuiz ta töğri javob) bajarildi.',
                    ru: 'Все обязательные критерии выполнены.',
                    en: 'All passing criteria ($requiredQuiz/$totalQuiz correct) have been met.',
                  )
                : s.pick(
                    uz: 'Yakunlaş uçun kamida $requiredQuiz/$totalQuiz ta (80%) töğri javob hamda virtual laboratoriya xulosasi zarur.',
                    ru: 'Для завершения нужно минимум $requiredQuiz из $totalQuiz верных ответов.',
                    en: 'At least $requiredQuiz of $totalQuiz (80%) correct answers and the virtual lab takeaway are required to finish.',
                  ),
            style: AppTypography.ui(
              fontSize: 12.5,
              height: 1.4,
              color: c.graphite,
            ),
          ),
          if (isMultiDomainExam) ...[
            const SizedBox(height: 10),
            Container(
              key: const ValueKey('physics_domain_breakdown_card'),
              width: double.infinity,
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: c.paper,
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: c.hairline),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    s.pick(
                      uz: 'Fizika bölimlari böyiça diagnostika (8 modul)',
                      ru: 'Диагностика по разделам физики (8 модулей)',
                      en: 'Diagnostic by physics domain (8 modules)',
                    ),
                    style: AppTypography.ui(
                      fontSize: 13,
                      fontWeight: FontWeight.w800,
                      color: c.ink,
                    ),
                  ),
                  const SizedBox(height: 8),
                  for (final domainId in domainOrder)
                    Padding(
                      padding: const EdgeInsets.only(bottom: 6),
                      child: Row(
                        children: [
                          Expanded(
                            child: Text(
                              '${_physicsDomainLabel(domainId, s)}: ${domainPassed[domainId]}/${domainTotals[domainId]} (${((domainPassed[domainId]! / domainTotals[domainId]!) * 100).round()}%)',
                              style: AppTypography.ui(
                                fontSize: 12,
                                fontWeight: FontWeight.w700,
                                color: c.ink,
                              ),
                            ),
                          ),
                          if (domainFirstMissed[domainId] != null)
                            TextButton(
                              onPressed: () => notifier.jumpToStep(
                                domainFirstMissed[domainId]!,
                                uiLocale: lang,
                              ),
                              child: Text(
                                s.pick(
                                  uz: 'Savolga →',
                                  ru: 'К вопросу →',
                                  en: 'Review →',
                                ),
                              ),
                            )
                          else
                            Text(
                              '100% ✓',
                              style: AppTypography.mono(
                                fontSize: 11.5,
                                fontWeight: FontWeight.w800,
                                color: c.successText,
                              ),
                            ),
                        ],
                      ),
                    ),
                  if (weakDomains.isNotEmpty) ...[
                    const SizedBox(height: 4),
                    Text(
                      s.pick(
                            uz: 'Mustahkamlash tavsiya etiladi: ',
                            ru: 'Повторить разделы: ',
                            en: 'Recommended review: ',
                          ) +
                          weakDomains
                              .map(
                                (d) => _physicsDomainLabel(
                                  d,
                                  s,
                                  short: true,
                                ),
                              )
                              .join(', '),
                      style: AppTypography.ui(
                        fontSize: 12,
                        fontWeight: FontWeight.w700,
                        color: c.warningText,
                      ),
                    ),
                  ],
                ],
              ),
            ),
          ],
          if (uncompletedLabs.isNotEmpty) ...[
            const SizedBox(height: 10),
            for (final (labIdx, labStep) in uncompletedLabs)
              Padding(
                padding: const EdgeInsets.only(bottom: 6),
                child: OutlinedButton.icon(
                  key: ValueKey('physics_jump_lab_${labStep.stepNumber}'),
                  onPressed: () => notifier.jumpToStep(labIdx, uiLocale: lang),
                  icon: const Icon(Icons.science_outlined, size: 16),
                  label: Text(
                    s.pick(
                      uz: 'Virtual laboratoriyaga qaytish (${labStep.stepNumber}-qadam)',
                      ru: 'Открыть виртуальную лабораторию (шаг ${labStep.stepNumber})',
                      en: 'Open virtual lab (step ${labStep.stepNumber})',
                    ),
                  ),
                ),
              ),
          ],
          const SizedBox(height: 10),
          for (final (qOrder, entry) in quizSteps.indexed)
            Padding(
              padding: const EdgeInsets.only(bottom: 6),
              child: Container(
                padding: const EdgeInsets.symmetric(
                  horizontal: 10,
                  vertical: 8,
                ),
                decoration: BoxDecoration(
                  color: c.paper,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(
                    color: passedIds.contains(entry.$3.id)
                        ? c.success.withValues(alpha: 0.45)
                        : c.error.withValues(alpha: 0.35),
                  ),
                ),
                child: Row(
                  children: [
                    Icon(
                      passedIds.contains(entry.$3.id)
                          ? Icons.check_circle_rounded
                          : Icons.cancel_rounded,
                      size: 17,
                      color: passedIds.contains(entry.$3.id)
                          ? c.successText
                          : c.errorText,
                    ),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        '${s.pick(uz: '${qOrder + 1}-savol', ru: 'Вопрос ${qOrder + 1}', en: 'Question ${qOrder + 1}')}'
                        '${entry.$3.skillDomain != null && entry.$3.skillDomain!.startsWith('phys_m') ? ' · ${_physicsDomainLabel(entry.$3.skillDomain!, s, short: true)}' : ''}'
                        ' · ${(entry.$2.title.startsWith('10. Mustahkamlaş') || entry.$2.title.startsWith('10. Mustahkamlash')) ? s.pick(uz: 'Mustahkamlaş maşqi', ru: 'Закрепление', en: 'Reinforcement') : _physicsTierLabel(entry.$3.physicsTier ?? 'national_certificate', s)}',
                        style: AppTypography.ui(
                          fontSize: 12.5,
                          fontWeight: FontWeight.w700,
                          color: c.ink,
                        ),
                      ),
                    ),
                    if (passedIds.contains(entry.$3.id))
                      Text(
                        s.pick(uz: 'Töğri ✓', ru: 'Верно ✓', en: 'Correct ✓'),
                        style: AppTypography.mono(
                          fontSize: 11.5,
                          fontWeight: FontWeight.w800,
                          color: c.successText,
                        ),
                      )
                    else
                      TextButton(
                        key: ValueKey('physics_review_question_${qOrder + 1}'),
                        onPressed: () =>
                            notifier.jumpToStep(entry.$1, uiLocale: lang),
                        child: Text(
                          s.pick(
                            uz: 'Qayta işlaş →',
                            ru: 'Разобрать →',
                            en: 'Review →',
                          ),
                        ),
                      ),
                  ],
                ),
              ),
            ),
        ],
      ),
    );
  }

  Widget _buildAnswerError(String message, AppSemanticColors c) {
    return Semantics(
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
    if (lesson.requiresMastery && lesson.alternateExercise == null) {
      notifier.reviewWorkedExample();
      return;
    }

    final targetQuestion = (useAlternate && lesson.alternateExercise != null)
        ? lesson.alternateExercise!
        : lesson.reinforcementExercise;

    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (ctx) => ReinforcementSheet(
        question: targetQuestion,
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
        onSubmitRich:
            ({
              required int selectedIndex,
              String? selectedText,
              Map<String, String>? matchedPairs,
              List<String>? orderedTokens,
              Question? activeQuestion,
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
                useAlternate: useAlternate,
                activeQuestionOverride: activeQuestion,
              );
            },
        onRequestVariant: (baseQuestion, requestKey) async {
          if (!context.mounted ||
              !identical(
                ref.read(lessonSessionNotifierProvider.notifier),
                notifier,
              ) ||
              notifier.sessionGeneration != session ||
              notifier.stepGeneration != step) {
            return const RequestQuestionVariantResult(
              status: RequestQuestionVariantStatus.exhausted,
            );
          }
          return await notifier.requestReinforcementVariant(
            baseQuestion: baseQuestion,
            requestKey: requestKey,
            useAlternate: useAlternate,
          );
        },
        onLoadInitialVariant: (baseQuestion) async {
          if (!context.mounted ||
              !identical(
                ref.read(lessonSessionNotifierProvider.notifier),
                notifier,
              ) ||
              notifier.sessionGeneration != session ||
              notifier.stepGeneration != step) {
            return null;
          }
          return await notifier.loadReinforcementVariantState(
            baseQuestion: baseQuestion,
            useAlternate: useAlternate,
          );
        },
        onGoToDashboard: () {
          Navigator.pop(ctx);
          if (!context.mounted ||
              !identical(
                ref.read(lessonSessionNotifierProvider.notifier),
                notifier,
              ) ||
              notifier.sessionGeneration != session ||
              notifier.stepGeneration != step) {
            return;
          }
          context.go('/roadmap');
        },
      ),
    );
  }
}
