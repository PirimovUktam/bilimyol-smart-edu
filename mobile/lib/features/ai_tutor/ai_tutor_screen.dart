import 'dart:async';

import 'package:flutter/foundation.dart' show ValueListenable;
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart' show ScrollDirection;
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../app/curriculum_catalog.dart';
import '../../app/providers.dart';
import '../../core/l10n/app_strings.dart';
import '../../core/theme/app_semantic_colors.dart';
import '../../core/theme/app_typography.dart';
import '../../core/widgets/app_badge.dart';
import '../../core/widgets/bilimyol_bottom_nav.dart';
import '../../core/widgets/yolchi_ai_mascot.dart';
import '../../domain/entities/lesson.dart';
import '../../domain/entities/question.dart';
import '../../domain/services/i_ai_tutor_service.dart';
import '../lesson/interactive_lesson_screen.dart';
import 'ai_tutor_chat_provider.dart';
import 'yolchi_bubble.dart';

class AITutorScreen extends ConsumerStatefulWidget {
  const AITutorScreen({super.key, this.lesson, this.activeQuestion});

  final Lesson? lesson;
  final Question? activeQuestion;

  @override
  ConsumerState<AITutorScreen> createState() => _AITutorScreenState();
}

typedef _StreamingTarget = ({AITutorChatScope scope, String messageId});

class _AITutorScreenState extends ConsumerState<AITutorScreen> {
  final TextEditingController _controller = TextEditingController();
  final ScrollController _scrollController = ScrollController();
  bool _isSending = false;
  bool _isGeneratingLesson = false;
  int _requestGeneration = 0;
  // Typewriter reveal state lives in leaf-scoped notifiers keyed by (scope, id)
  // so each tick only rebuilds the active streaming YolchiBubble and switching
  // courses never flashes truncated completed messages sharing the same id.
  final ValueNotifier<_StreamingTarget?> _streamingTarget =
      ValueNotifier<_StreamingTarget?>(null);
  final ValueNotifier<int> _streamingVisibleLength = ValueNotifier<int>(0);
  AITutorChatScope? _activeChatScope;
  Timer? _streamingTimer;
  bool _revealScrollScheduled = false;

  static const Duration _streamingTick = Duration(milliseconds: 32);

  void _stopStreamingReveal({bool deferNotify = false}) {
    _streamingTimer?.cancel();
    _streamingTimer = null;
    final targetToClear = _streamingTarget.value;
    if (targetToClear == null) return;
    if (deferNotify) {
      scheduleMicrotask(() {
        if (mounted &&
            _streamingTimer == null &&
            _streamingTarget.value == targetToClear) {
          _streamingTarget.value = null;
        }
      });
    } else {
      _streamingTarget.value = null;
    }
  }

  AITutorChatScope _resolveChatScope({required bool watch}) {
    final authScope = watch
        ? ref.watch(authSessionUserIdProvider)
        : ref.read(authSessionUserIdProvider);
    final profileId = watch
        ? ref.watch(
            learnerStateNotifierProvider.select((v) => v.valueOrNull?.id),
          )
        : ref.read(learnerStateNotifierProvider).valueOrNull?.id;
    final courseId = watch
        ? ref.watch(
            courseStateNotifierProvider.select((s) => s.activeCourse?.id),
          )
        : ref.read(courseStateNotifierProvider).activeCourse?.id;
    final lessonCourseId = watch
        ? ref.watch(
            lessonSessionNotifierProvider.select((s) => s.lesson?.courseId),
          )
        : ref.read(lessonSessionNotifierProvider).lesson?.courseId;

    final effectiveUserId = (authScope != null && authScope.trim().isNotEmpty)
        ? authScope.trim()
        : (profileId != null && profileId.trim().isNotEmpty
              ? profileId.trim()
              : 'demo');
    final effectiveCourseId =
        widget.lesson?.courseId ?? courseId ?? lessonCourseId ?? 'global';
    return (userId: effectiveUserId, courseId: effectiveCourseId);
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

  @override
  void dispose() {
    _streamingTimer?.cancel();
    _streamingTimer = null;
    _streamingTarget.dispose();
    _streamingVisibleLength.dispose();
    _controller.dispose();
    _scrollController.dispose();
    super.dispose();
  }

  String _now() {
    final now = TimeOfDay.now();
    final h = now.hour.toString().padLeft(2, '0');
    final m = now.minute.toString().padLeft(2, '0');
    return '$h:$m';
  }

  void _scrollToBottom({bool force = false}) {
    final expectedScope = _activeChatScope;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted && _activeChatScope == expectedScope) {
        final disableAnimations =
            MediaQuery.maybeDisableAnimationsOf(context) ?? false;
        scrollToBottomSmart(
          _scrollController,
          force: force,
          // While a reveal is growing the list every tick, animating toward a
          // moving maxScrollExtent would be immediately superseded; jump instead.
          disableAnimations:
              disableAnimations || _streamingTarget.value != null,
        );
      }
    });
  }

  /// Keeps the growing streaming bubble pinned to the bottom with a single
  /// post-frame `jumpTo` per frame instead of stacking 150ms `animateTo` calls.
  void _followRevealToBottom() {
    if (_revealScrollScheduled) return;
    _revealScrollScheduled = true;
    final expectedScope = _activeChatScope;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      _revealScrollScheduled = false;
      if (!mounted || _activeChatScope != expectedScope) return;
      scrollToBottomSmart(_scrollController, disableAnimations: true);
    });
  }

  void _startStreamingReveal(
    String msgId,
    String fullText,
    AITutorChatScope scope,
  ) {
    if (scope != _activeChatScope) return;
    _streamingTimer?.cancel();
    _streamingTimer = null;
    final disableAnimations =
        MediaQuery.maybeDisableAnimationsOf(context) ?? false;
    if (disableAnimations || fullText.length <= 16) {
      _streamingTarget.value = null;
      return;
    }

    final target = (scope: scope, messageId: msgId);
    _streamingVisibleLength.value = _clampUtf16Boundary(
      fullText,
      12.clamp(0, fullText.length),
    );
    _streamingTarget.value = target;

    // 32ms ticks with a doubled step keep the ~0.3s reveal duration of the
    // previous 16ms/60Hz timer while halving the work per second.
    final step = ((fullText.length / 9).ceil()).clamp(8, 56);
    _streamingTimer = Timer.periodic(_streamingTick, (timer) {
      if (!mounted || target.scope != _activeChatScope) {
        timer.cancel();
        if (identical(_streamingTimer, timer)) {
          _streamingTimer = null;
          if (mounted && _streamingTarget.value == target) {
            _streamingTarget.value = null;
          }
        }
        return;
      }
      final reducedMotion =
          MediaQuery.maybeDisableAnimationsOf(context) ?? false;
      final nextLen = reducedMotion
          ? fullText.length
          : _clampUtf16Boundary(
              fullText,
              (_streamingVisibleLength.value + step).clamp(0, fullText.length),
            );
      if (nextLen >= fullText.length) {
        timer.cancel();
        _streamingTimer = null;
        // Clear target before updating visible length so the leaf bubble
        // detaches its length listener without firing a redundant tick rebuild.
        _streamingTarget.value = null;
        _streamingVisibleLength.value = fullText.length;
        _scrollToBottom(force: false);
      } else {
        _streamingVisibleLength.value = nextLen;
        _followRevealToBottom();
      }
    });
  }

  bool _shouldFollowReplyScroll(double pixelsAtSend) {
    if (!_scrollController.hasClients) return true;
    final pos = _scrollController.position;
    if (pos.maxScrollExtent - pos.pixels <= 120) return true;
    // Keep following when the post-send animateTo is still advancing downward
    // and the learner has not scrolled upward away from the bottom.
    return pos.isScrollingNotifier.value &&
        pos.pixels >= pixelsAtSend &&
        pos.userScrollDirection != ScrollDirection.forward;
  }

  Future<void> _sendMessage({String? prompt, bool retry = false}) async {
    final query = (prompt ?? _controller.text).trim();
    if (query.isEmpty || _isSending) return;
    _stopStreamingReveal();
    final requestGeneration = ++_requestGeneration;
    final chatScope = _resolveChatScope(watch: false);
    final chatNotifier = ref.read(aiTutorChatHistoryProvider(chatScope).notifier);
    final historySnapshot = List<({String sender, String text})>.unmodifiable(
      ref.read(aiTutorChatHistoryProvider(chatScope)).history,
    );

    final pixelsAtSend =
        _scrollController.hasClients ? _scrollController.position.pixels : 0.0;
    chatNotifier.addUserMessage(
      text: query,
      time: _now(),
      replaceFailedTurn: retry,
    );
    setState(() {
      _isSending = true;
    });
    _controller.clear();
    _scrollToBottom(force: true);

    final s = _resolveStrings(context);
    final lang = s.isRu ? 'ru' : 'uz';
    final course = ref.read(courseStateNotifierProvider).activeCourse;
    final lessonState = ref.read(lessonSessionNotifierProvider);
    final roadmap = ref.read(roadmapStateNotifierProvider).valueOrNull;
    final profile = ref.read(learnerStateNotifierProvider).valueOrNull;

    final effectiveCourseId =
        widget.lesson?.courseId ?? course?.id ?? lessonState.lesson?.courseId;
    final activeNode = (roadmap != null && roadmap.courseId == effectiveCourseId)
        ? roadmap.nodes.where((n) => n.id == roadmap.activeNodeId).firstOrNull
        : null;
    final authRepo = ref.read(authRepositoryProvider);
    final allowDemoSeedLookup = authRepo.isDemoModeActive;
    final effectiveLesson =
        widget.lesson ??
        (lessonState.lesson?.courseId == effectiveCourseId
            ? lessonState.lesson
            : null) ??
        (allowDemoSeedLookup && activeNode?.targetLessonId != null
            ? SeedLessonCatalog.byId(activeNode!.targetLessonId!)
            : null);
    final resolvedQuestion =
        widget.activeQuestion ??
        (lessonState.lesson != null &&
                lessonState.lesson!.id == effectiveLesson?.id &&
                lessonState.currentStepIndex >= 0 &&
                lessonState.currentStepIndex < lessonState.lesson!.steps.length
            ? lessonState
                  .lesson!
                  .steps[lessonState.currentStepIndex]
                  .interactiveQuestion
            : null);
    final effectiveSkillId =
        resolvedQuestion?.skillId ??
        effectiveLesson?.skillId ??
        activeNode?.skillId;
    final effectiveTopic =
        effectiveLesson?.localizedTitle(lang) ??
        activeNode?.localizedTitle(lang) ??
        course?.localizedTitle(lang);
    int? learnerScore;
    if (effectiveCourseId != null && effectiveSkillId != null) {
      learnerScore =
          profile?.scoresByCourse[effectiveCourseId]?[effectiveSkillId]?.score;
    }

    final recentMistakes = effectiveCourseId == null
        ? const <String>[]
        : (profile?.scoresByCourse[effectiveCourseId]?.values
                  .where((item) => item.score < 70 || item.isWeakestFocus)
                  .map((item) {
                    final skillName =
                        findSkillById(item.skillId)?.localizedName(lang) ??
                        item.skillId;
                    return '$skillName (${item.score}%)';
                  })
                  .take(4)
                  .toList(growable: false) ??
              const <String>[]);

    var wasNearBottomBeforeReply = true;
    try {
      final service = ref.read(aiTutorServiceProvider);
      final response = await service.askTutor(
        AskTutorRequest(
          message: query,
          courseId: effectiveCourseId,
          skillId: effectiveSkillId,
          lessonId: effectiveLesson?.id ?? activeNode?.targetLessonId,
          topic: effectiveTopic,
          language: lang,
          history: historySnapshot,
          learnerScore: learnerScore,
          recentMistakes: recentMistakes,
          questionId: resolvedQuestion?.id,
          questionPrompt: resolvedQuestion?.localizedText(lang),
          questionSkillId: resolvedQuestion?.skillId,
        ),
      );
      if (!mounted || requestGeneration != _requestGeneration) return;
      wasNearBottomBeforeReply = _shouldFollowReplyScroll(pixelsAtSend);
      final aiMsgId = chatNotifier.addAiMessage(
        response: response,
        time: _now(),
        userPromptForHistory: query,
      );
      setState(() {
        _isSending = false;
      });
      _startStreamingReveal(aiMsgId, response.answer, chatScope);
    } on AITutorUnavailableException catch (e) {
      if (!mounted || requestGeneration != _requestGeneration) return;
      wasNearBottomBeforeReply = _shouldFollowReplyScroll(pixelsAtSend);
      chatNotifier.addErrorMessage(
        text: e.message,
        time: _now(),
        failedPrompt: query,
      );
      setState(() {
        _isSending = false;
      });
    } catch (_) {
      if (!mounted || requestGeneration != _requestGeneration) return;
      wasNearBottomBeforeReply = _shouldFollowReplyScroll(pixelsAtSend);
      chatNotifier.addErrorMessage(
        text: s.aiTutorGenericError,
        time: _now(),
        failedPrompt: query,
      );
      setState(() {
        _isSending = false;
      });
    }
    if (chatScope == _activeChatScope && wasNearBottomBeforeReply) {
      _scrollToBottom(force: true);
    }
  }

  Future<void> _launchFormativePracticeLesson({
    required String courseId,
    required String skillId,
    required String? topic,
    required String lang,
  }) async {
    if (_isGeneratingLesson) return;
    setState(() => _isGeneratingLesson = true);
    try {
      final profile = ref.read(learnerStateNotifierProvider).valueOrNull;
      final learnerScore = profile?.scoresByCourse[courseId]?[skillId]?.score;
      final generated = await ref
          .read(lessonSessionNotifierProvider.notifier)
          .startGeneratedLesson(
            courseId: courseId,
            skillId: skillId,
            topic: topic,
            learnerScore: learnerScore,
            uiLocale: lang,
          );
      if (!mounted) return;
      if (generated == null) {
        final lessonError = ref
            .read(lessonSessionNotifierProvider)
            .lessonError
            ?.trim();
        final fallbackText = lang == 'ru'
            ? 'Не удалось создать практический урок.'
            : 'AI amaliy darsni yaratib bo‘lmadi.';
        ScaffoldMessenger.of(context)
          ..hideCurrentSnackBar()
          ..showSnackBar(
            SnackBar(
              content: Text(
                (lessonError != null && lessonError.isNotEmpty)
                    ? lessonError
                    : fallbackText,
              ),
            ),
          );
        return;
      }
      final router = GoRouter.maybeOf(context);
      if (router != null) {
        router.push('/lesson');
      } else {
        await Navigator.of(context).push<void>(
          MaterialPageRoute(builder: (_) => const InteractiveLessonScreen()),
        );
      }
    } finally {
      if (mounted) {
        setState(() => _isGeneratingLesson = false);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = AppSemanticColors.of(context);
    final s = _resolveStrings(context);
    final lang = s.isRu ? 'ru' : 'uz';
    final quickChips = s.aiTutorQuickPrompts;
    final courseState = ref.watch(courseStateNotifierProvider);
    final course = courseState.activeCourse;
    final chatScope = _resolveChatScope(watch: true);
    if (_activeChatScope != null && _activeChatScope != chatScope) {
      _stopStreamingReveal(deferNotify: true);
    }
    _activeChatScope = chatScope;
    final chatState = ref.watch(aiTutorChatHistoryProvider(chatScope));
    final chatNotifier = ref.read(aiTutorChatHistoryProvider(chatScope).notifier);
    final messages = <AITutorChatMessage>[
      const AITutorChatMessage(id: 'welcome_0', isAI: true, text: '', time: ''),
      ...chatState.messages,
    ];
    final keyboardOpen = MediaQuery.viewInsetsOf(context).bottom > 100;
    final showChips = !keyboardOpen;
    final isLargeText = MediaQuery.textScalerOf(context).scale(1.0) > 1.35;

    final String statusLabel;
    final AppBadgeVariant statusVariant;
    String formatProviderLabel(String? provider, String? model, int? latencyMs) {
      final p = (provider ?? '').trim().toLowerCase();
      final providerText = p == 'gemini'
          ? 'Gemini'
          : p == 'opencode'
              ? 'OpenCode'
              : (provider != null &&
                      provider.isNotEmpty &&
                      provider != 'unknown' &&
                      provider != 'deterministic-fallback')
                  ? provider
                  : s.aiTutorStatusOnline;
      final hasModel = model != null &&
          model.trim().isNotEmpty &&
          model != 'unknown' &&
          model != 'deterministic-fallback';
      final latencySuffix = latencyMs != null && latencyMs > 0
          ? ' · ${latencyMs}ms'
          : '';
      return hasModel
          ? '$providerText · ${model.trim()}$latencySuffix'
          : '$providerText$latencySuffix';
    }

    if (chatState.serviceOnline == true && !chatState.lastIsFallback) {
      statusLabel = formatProviderLabel(
        chatState.lastProvider,
        chatState.lastModel,
        chatState.lastLatencyMs,
      );
      statusVariant = AppBadgeVariant.emerald;
    } else if (ref.watch(authRepositoryProvider).isDemoModeActive) {
      statusLabel = chatState.lastIsFallback
          ? '${s.aiTutorStatusDemo} · ${s.aiTutorStatusOfflineFallback}'
          : s.aiTutorStatusDemo;
      statusVariant = AppBadgeVariant.blue;
    } else if (chatState.serviceOnline == false && chatState.lastIsFallback) {
      statusLabel = s.aiTutorStatusOfflineFallback;
      statusVariant = AppBadgeVariant.amber;
    } else if (chatState.serviceOnline == false) {
      statusLabel = s.aiTutorStatusOffline;
      statusVariant = AppBadgeVariant.rose;
    } else {
      statusLabel = s.aiTutorStatusPrompt;
      statusVariant = AppBadgeVariant.slate;
    }

    final roadmap = ref.watch(roadmapStateNotifierProvider).valueOrNull;
    final activeNode = (course != null &&
            roadmap != null &&
            roadmap.courseId == course.id)
        ? roadmap.nodes.where((n) => n.id == roadmap.activeNodeId).firstOrNull
        : null;
    final practiceSkill = course != null
        ? (courseState.activeSkills
                  .where((sk) => sk.id == activeNode?.skillId)
                  .firstOrNull ??
              courseState.activeSkills.firstOrNull)
        : null;

    final headerSubtitle = widget.lesson?.localizedTitle(lang) ??
        (course != null
            ? '${s.aiTutorSubtitle} · ${s.localizedCourseTitle(course)}'
            : s.aiTutorSubtitle);

    return CallbackShortcuts(
      bindings: {
        const SingleActivator(LogicalKeyboardKey.escape): () =>
            Navigator.of(context).maybePop(),
      },
      child: Focus(
        autofocus: true,
        includeSemantics: false,
        child: Scaffold(
          appBar: AppBar(
            toolbarHeight: isLargeText
                ? (widget.lesson != null ? 156 : 84)
                : null,
            title: Row(
              children: [
                const YolchiAIMascot(size: 34, mood: YolchiMood.explaining),
                const SizedBox(width: 10),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(
                        s.navAiTutor,
                        softWrap: true,
                        maxLines: isLargeText ? null : 1,
                        overflow: isLargeText
                            ? TextOverflow.visible
                            : TextOverflow.ellipsis,
                        style: AppTypography.ui(
                          fontWeight: FontWeight.w800,
                          fontSize: 16,
                          color: c.ink,
                        ),
                      ),
                      Text(
                        headerSubtitle,
                        softWrap: true,
                        maxLines: isLargeText ? null : 1,
                        overflow: isLargeText
                            ? TextOverflow.visible
                            : TextOverflow.ellipsis,
                        style: AppTypography.ui(
                          fontWeight: FontWeight.w600,
                          fontSize: 11,
                          color: chatState.serviceOnline == true
                              ? c.successText
                              : c.slatefine,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
            actions: [
              if (course != null &&
                  widget.lesson == null &&
                  practiceSkill != null)
                IconButton(
                  icon: const Icon(Icons.auto_stories_rounded),
                  tooltip: s.isRu ? 'Практический урок' : 'AI amaliy dars',
                  constraints: const BoxConstraints(
                    minWidth: 48,
                    minHeight: 48,
                  ),
                  onPressed: _isGeneratingLesson
                      ? null
                      : () => _launchFormativePracticeLesson(
                            courseId: course.id,
                            skillId: practiceSkill.id,
                            topic:
                                activeNode?.localizedTitle(lang) ??
                                practiceSkill.localizedName(lang),
                            lang: lang,
                          ),
                ),
            ],
          ),
          bottomNavigationBar:
              (widget.lesson == null && !BilimYolShellScope.isInShell(context))
              ? const BilimYolBottomNav(currentIndex: 2)
              : null,
          body: SafeArea(
            child: Center(
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 680),
                child: LayoutBuilder(
                  builder: (context, constraints) {
                    final textScale = MediaQuery.textScalerOf(context).scale(1.0);
                    final isUltraTight = constraints.maxHeight < 300;
                    final isCompactVertical =
                        constraints.maxHeight < 440 && textScale > 1.3;
                    final showStatusBadge =
                        !keyboardOpen && !isUltraTight && !isCompactVertical;
                    final useHorizontalChips =
                        constraints.maxHeight < 460 || textScale > 1.3;

                    Widget buildMessageList({required bool shrinkWrap}) {
                      return ListView.builder(
                        controller: shrinkWrap ? null : _scrollController,
                        shrinkWrap: shrinkWrap,
                        physics: shrinkWrap
                            ? const NeverScrollableScrollPhysics()
                            : null,
                        padding: EdgeInsets.symmetric(
                          vertical: shrinkWrap ? 6 : 12,
                        ),
                        itemCount: messages.length,
                        itemBuilder: (context, index) {
                          final msg = messages[index];
                          final resolvedText = msg.id == 'welcome_0'
                              ? s.aiTutorWelcomeMessage
                              : msg.text;
                          YolchiBubble buildBubble({
                            required String text,
                            required bool isStreaming,
                          }) {
                            return YolchiBubble(
                              key: ValueKey((chatScope, msg.id)),
                              id: msg.id,
                              message: text,
                              isYolchi: msg.isAI,
                              isStreaming: isStreaming,
                              isError: msg.isError,
                              time: msg.time,
                              uiLocale: lang,
                              showHelpfulAction: msg.isAI &&
                                  !msg.isError &&
                                  msg.id != 'welcome_0',
                              isHelpful:
                                  chatState.helpfulMessageIds.contains(msg.id),
                              onToggleHelpful: () =>
                                  chatNotifier.toggleHelpful(msg.id),
                            );
                          }

                          if (!msg.isAI) {
                            return buildBubble(
                              text: resolvedText,
                              isStreaming: false,
                            );
                          }
                          return _StreamingYolchiBubble(
                            key: ValueKey(('stream_slot', chatScope, msg.id)),
                            chatScope: chatScope,
                            messageId: msg.id,
                            fullText: resolvedText,
                            streamingTarget: _streamingTarget,
                            streamingVisibleLength: _streamingVisibleLength,
                            builder: (text, isStreaming) => buildBubble(
                              text: text,
                              isStreaming: isStreaming,
                            ),
                          );
                        },
                      );
                    }

                    final retryButton =
                        (!_isSending && chatState.lastFailedPrompt != null)
                        ? Padding(
                            padding: EdgeInsets.symmetric(
                              horizontal: 16,
                              vertical: isUltraTight ? 0 : 4,
                            ),
                            child: Align(
                              alignment: AlignmentDirectional.centerStart,
                              child: TextButton.icon(
                                style: TextButton.styleFrom(
                                  minimumSize: const Size(48, 48),
                                  tapTargetSize: MaterialTapTargetSize.padded,
                                  foregroundColor: c.isDark
                                      ? c.brandStrong
                                      : c.brand,
                                ),
                                onPressed: () {
                                  final failed = chatState.lastFailedPrompt;
                                  if (failed != null) {
                                    _sendMessage(prompt: failed, retry: true);
                                  }
                                },
                                icon: const Icon(Icons.refresh_rounded, size: 17),
                                label: Text(
                                  s.retry,
                                  style: AppTypography.ui(
                                    fontSize: 13,
                                    fontWeight: FontWeight.w800,
                                    color: c.isDark ? c.brandStrong : c.brand,
                                  ),
                                ),
                              ),
                            ),
                          )
                        : null;

                    final composer = Container(
                      padding: EdgeInsets.symmetric(
                        horizontal: 16,
                        vertical: isUltraTight ? 6 : 10,
                      ),
                      decoration: BoxDecoration(
                        color: c.paper,
                        border: Border(top: BorderSide(color: c.hairline)),
                      ),
                      child: Row(
                        crossAxisAlignment: CrossAxisAlignment.end,
                        children: [
                          Expanded(
                            child: Container(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 14,
                                vertical: 2,
                              ),
                              decoration: BoxDecoration(
                                color: c.subtle,
                                borderRadius: BorderRadius.circular(24),
                                border: Border.all(color: c.hairline),
                              ),
                              child: TextField(
                                controller: _controller,
                                maxLength: 4000,
                                minLines: 1,
                                maxLines: isUltraTight
                                    ? 1
                                    : (keyboardOpen || isCompactVertical
                                          ? 2
                                          : 4),
                                textInputAction: TextInputAction.send,
                                style: AppTypography.ui(
                                  fontSize: 13.5,
                                  color: c.ink,
                                ),
                                decoration: InputDecoration(
                                  counterText: '',
                                  filled: false,
                                  isDense: isUltraTight,
                                  contentPadding: EdgeInsets.symmetric(
                                    vertical: isUltraTight ? 4 : 8,
                                  ),
                                  labelText: s.aiTutorInputHint,
                                  labelStyle: AppTypography.ui(
                                    fontSize: 13.5,
                                    color: c.slatefine,
                                  ),
                                  border: InputBorder.none,
                                  enabledBorder: InputBorder.none,
                                  focusedBorder: InputBorder.none,
                                ),
                                onSubmitted: (_) => _sendMessage(),
                              ),
                            ),
                          ),
                          const SizedBox(width: 8),
                          Semantics(
                            button: true,
                            enabled: !_isSending,
                            label: s.aiTutorSendTooltip,
                            child: Tooltip(
                              message: s.aiTutorSendTooltip,
                              excludeFromSemantics: true,
                              child: Material(
                                type: MaterialType.transparency,
                                shape: const CircleBorder(),
                                clipBehavior: Clip.antiAlias,
                                child: InkWell(
                                  onTap: _isSending
                                      ? null
                                      : () => _sendMessage(),
                                  customBorder: const CircleBorder(),
                                  child: Container(
                                    width: 48,
                                    height: 48,
                                    decoration: BoxDecoration(
                                      gradient: LinearGradient(
                                        colors: _isSending
                                            ? [
                                                c.ctaPrimary.withValues(
                                                  alpha: 0.55,
                                                ),
                                                c.ctaPrimaryHover.withValues(
                                                  alpha: 0.55,
                                                ),
                                              ]
                                            : [
                                                c.ctaPrimary,
                                                c.ctaPrimaryHover,
                                              ],
                                        begin: Alignment.topLeft,
                                        end: Alignment.bottomRight,
                                      ),
                                      shape: BoxShape.circle,
                                    ),
                                    child: const Icon(
                                      Icons.arrow_upward_rounded,
                                      color: Colors.white,
                                      size: 20,
                                    ),
                                  ),
                                ),
                              ),
                            ),
                          ),
                        ],
                      ),
                    );

                    Widget buildQuickChip(String chip) {
                      return ActionChip(
                        label: Text(
                          chip,
                          style: AppTypography.ui(
                            fontSize: 12,
                            fontWeight: FontWeight.w700,
                            color: c.isDark ? c.brandStrong : c.brand,
                          ),
                        ),
                        backgroundColor: c.paper,
                        side: BorderSide(
                          color: c.isDark ? c.brandStrong : c.brand,
                        ),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(18),
                        ),
                        materialTapTargetSize: MaterialTapTargetSize.padded,
                        padding: const EdgeInsets.symmetric(
                          horizontal: 6,
                          vertical: 8,
                        ),
                        onPressed: _isSending
                            ? null
                            : () => _sendMessage(prompt: chip),
                      );
                    }

                    final Widget? chipsStrip = !showChips
                        ? null
                        : useHorizontalChips
                        ? Padding(
                            padding: const EdgeInsets.fromLTRB(0, 4, 0, 8),
                            child: SingleChildScrollView(
                              scrollDirection: Axis.horizontal,
                              padding: const EdgeInsets.symmetric(horizontal: 16),
                              child: Row(
                                children: [
                                  for (var i = 0; i < quickChips.length; i++) ...[
                                    if (i > 0) const SizedBox(width: 8),
                                    buildQuickChip(quickChips[i]),
                                  ],
                                ],
                              ),
                            ),
                          )
                        : Padding(
                            padding: const EdgeInsets.fromLTRB(16, 4, 16, 8),
                            child: SizedBox(
                              width: double.infinity,
                              child: Wrap(
                                spacing: 8,
                                runSpacing: 8,
                                children: quickChips.map(buildQuickChip).toList(),
                              ),
                            ),
                          );

                    if (isUltraTight) {
                      return SingleChildScrollView(
                        reverse: true,
                        child: ConstrainedBox(
                          constraints: BoxConstraints(
                            minHeight: constraints.maxHeight,
                          ),
                          child: Column(
                            mainAxisSize: MainAxisSize.min,
                            mainAxisAlignment: MainAxisAlignment.end,
                            children: [
                              buildMessageList(shrinkWrap: true),
                              if (_isSending) const YolchiTypingIndicator(),
                              if (retryButton != null) retryButton,
                              if (chipsStrip != null) chipsStrip,
                              composer,
                            ],
                          ),
                        ),
                      );
                    }

                    return Column(
                      children: [
                        if (showStatusBadge)
                          Padding(
                            padding: const EdgeInsets.fromLTRB(16, 8, 16, 4),
                            child: Align(
                              alignment: AlignmentDirectional.centerStart,
                              child: AppBadge(
                                text: statusLabel,
                                variant: statusVariant,
                              ),
                            ),
                          ),
                        Expanded(child: buildMessageList(shrinkWrap: false)),
                        if (_isSending) const YolchiTypingIndicator(),
                        if (retryButton != null) retryButton,
                        if (chipsStrip != null) chipsStrip,
                        composer,
                      ],
                    );
                  },
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// Adjusts a UTF-16 code-unit offset so `String.substring(0, end)` never cuts
/// between a high surrogate (`0xD800..0xDBFF`) and its trailing low surrogate.
int _clampUtf16Boundary(String text, int rawEnd) {
  var end = rawEnd.clamp(0, text.length);
  if (end > 0 && end < text.length) {
    final prev = text.codeUnitAt(end - 1);
    final next = text.codeUnitAt(end);
    if (prev >= 0xD800 && prev <= 0xDBFF && next >= 0xDC00 && next <= 0xDFFF) {
      end += 1;
    }
  }
  return end;
}

/// Subscribes to [streamingVisibleLength] only while this bubble's
/// `(chatScope, messageId)` matches [streamingTarget] and renders its child at
/// a constant widget-tree depth so the underlying [YolchiBubble] `Element`
/// (and entrance `TweenAnimationBuilder`) is never unmounted/remounted when
/// streaming finishes.
class _StreamingYolchiBubble extends StatefulWidget {
  const _StreamingYolchiBubble({
    super.key,
    required this.chatScope,
    required this.messageId,
    required this.fullText,
    required this.streamingTarget,
    required this.streamingVisibleLength,
    required this.builder,
  });

  final AITutorChatScope chatScope;
  final String messageId;
  final String fullText;
  final ValueListenable<_StreamingTarget?> streamingTarget;
  final ValueListenable<int> streamingVisibleLength;
  final Widget Function(String visibleText, bool isStreaming) builder;

  @override
  State<_StreamingYolchiBubble> createState() => _StreamingYolchiBubbleState();
}

class _StreamingYolchiBubbleState extends State<_StreamingYolchiBubble> {
  bool _isStreaming = false;
  bool _listeningToLength = false;

  @override
  void initState() {
    super.initState();
    widget.streamingTarget.addListener(_handleStreamingTargetChanged);
    _syncStreamingState(notify: false);
  }

  @override
  void didUpdateWidget(covariant _StreamingYolchiBubble oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.streamingTarget != widget.streamingTarget) {
      oldWidget.streamingTarget.removeListener(_handleStreamingTargetChanged);
      widget.streamingTarget.addListener(_handleStreamingTargetChanged);
    }
    if (oldWidget.streamingVisibleLength != widget.streamingVisibleLength &&
        _listeningToLength) {
      oldWidget.streamingVisibleLength.removeListener(_handleLengthChanged);
      widget.streamingVisibleLength.addListener(_handleLengthChanged);
    }
    _syncStreamingState(notify: false);
  }

  @override
  void dispose() {
    widget.streamingTarget.removeListener(_handleStreamingTargetChanged);
    if (_listeningToLength) {
      widget.streamingVisibleLength.removeListener(_handleLengthChanged);
      _listeningToLength = false;
    }
    super.dispose();
  }

  void _handleStreamingTargetChanged() => _syncStreamingState(notify: true);

  void _handleLengthChanged() {
    if (_isStreaming && mounted) {
      setState(() {});
    }
  }

  void _syncStreamingState({required bool notify}) {
    final nextStreaming =
        widget.streamingTarget.value ==
        (scope: widget.chatScope, messageId: widget.messageId);
    if (nextStreaming && !_listeningToLength) {
      widget.streamingVisibleLength.addListener(_handleLengthChanged);
      _listeningToLength = true;
    } else if (!nextStreaming && _listeningToLength) {
      widget.streamingVisibleLength.removeListener(_handleLengthChanged);
      _listeningToLength = false;
    }
    if (nextStreaming != _isStreaming) {
      _isStreaming = nextStreaming;
      if (notify && mounted) {
        setState(() {});
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final visibleText = _isStreaming
        ? widget.fullText.substring(
            0,
            _clampUtf16Boundary(
              widget.fullText,
              widget.streamingVisibleLength.value,
            ),
          )
        : widget.fullText;
    return widget.builder(visibleText, _isStreaming);
  }
}
