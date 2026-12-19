import 'dart:async';

import 'package:flutter/material.dart';
import 'package:just_audio/just_audio.dart';

import '../../core/theme/app_semantic_colors.dart';
import '../../core/widgets/app_card.dart';
import '../../domain/entities/lesson.dart';
import '../../domain/entities/lesson_media.dart';
import '../../domain/entities/question.dart';

class TurkishDomainPill extends StatelessWidget {
  const TurkishDomainPill({
    super.key,
    required this.domain,
    required this.isRu,
  });

  final String domain;
  final bool isRu;

  @override
  Widget build(BuildContext context) {
    final (label, color, icon) = switch (domain) {
      'speaking' => (
        isRu ? 'Konuşma · Говорение' : 'Konuşma · Gapiriş',
        const Color(0xFFE11D48),
        Icons.mic_rounded,
      ),
      'listening' => (
        isRu ? 'Dinleme · Аудирование' : 'Dinleme · Tinglaş',
        const Color(0xFF0284C7),
        Icons.headphones_rounded,
      ),
      'vocab' => (
        isRu ? 'Sözcük · Словарь' : 'Sözcük · Vizual luğat',
        const Color(0xFFD97706),
        Icons.auto_awesome_rounded,
      ),
      'grammar' => (
        isRu ? 'Dil Bilgisi · Грамматика' : 'Dil Bilgisi · Grammatika',
        const Color(0xFF4F46E5),
        Icons.layers_rounded,
      ),
      'reading' => (
        isRu ? 'Okuma · Чтение' : 'Okuma · Öqiş',
        const Color(0xFF059669),
        Icons.menu_book_rounded,
      ),
      'writing' => (
        isRu ? 'Yazma · Письмо' : 'Yazma · Yoziş',
        const Color(0xFF7C3AED),
        Icons.edit_note_rounded,
      ),
      'tys' => (
        isRu ? 'TYS B2–C1 Экзамен' : 'TYS B2–C1 Imtihon',
        const Color(0xFF312E81),
        Icons.workspace_premium_rounded,
      ),
      _ => (
        isRu ? 'Турецкий язык' : 'Turk tili',
        const Color(0xFFE11D48),
        Icons.translate_rounded,
      ),
    };

    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.12),
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: color.withValues(alpha: 0.30)),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(icon, size: 14, color: color),
          const SizedBox(width: 6),
          Flexible(
            child: Text(
              label,
              overflow: TextOverflow.ellipsis,
              style: Theme.of(context).textTheme.labelSmall?.copyWith(
                color: color,
                fontWeight: FontWeight.w700,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class TurkishCarouselDeckWidget extends StatefulWidget {
  const TurkishCarouselDeckWidget({
    super.key,
    required this.slides,
    required this.isRu,
  });

  final List<TurkishCarouselSlide> slides;
  final bool isRu;

  @override
  State<TurkishCarouselDeckWidget> createState() =>
      _TurkishCarouselDeckWidgetState();
}

class _TurkishCarouselDeckWidgetState extends State<TurkishCarouselDeckWidget> {
  int _index = 0;

  @override
  void didUpdateWidget(covariant TurkishCarouselDeckWidget oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.slides != widget.slides) _index = 0;
  }

  Color _accentFor(String kind) => switch (kind) {
    'hook' => const Color(0xFFE11D48),
    'vocab' => const Color(0xFFD97706),
    'grammar' => const Color(0xFF4F46E5),
    'uzbek_contrast' => const Color(0xFF0284C7),
    'false_friend' => const Color(0xFFEA580C),
    _ => const Color(0xFF059669),
  };

  @override
  Widget build(BuildContext context) {
    if (widget.slides.isEmpty) return const SizedBox.shrink();
    final c = AppSemanticColors.of(context);
    final safeIdx = _index.clamp(0, widget.slides.length - 1);
    final slide = widget.slides[safeIdx];
    final accent = _accentFor(slide.kind);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Row(
          children: [
            Expanded(
              child: Wrap(
                spacing: 6,
                runSpacing: 6,
                children: [
                  for (var i = 0; i < widget.slides.length; i++)
                    GestureDetector(
                      onTap: () => setState(() => _index = i),
                      child: AnimatedContainer(
                        duration: const Duration(milliseconds: 200),
                        height: 8,
                        width: i == safeIdx ? 24 : 8,
                        decoration: BoxDecoration(
                          color: i == safeIdx
                              ? accent
                              : i < safeIdx
                              ? accent.withValues(alpha: 0.45)
                              : c.hairline,
                          borderRadius: BorderRadius.circular(999),
                        ),
                      ),
                    ),
                ],
              ),
            ),
            Text(
              '${safeIdx + 1} / ${widget.slides.length}',
              style: Theme.of(context).textTheme.labelSmall?.copyWith(
                color: c.slatefine,
                fontWeight: FontWeight.w700,
              ),
            ),
          ],
        ),
        const SizedBox(height: 10),
        AppCard(
          padding: const EdgeInsets.all(16),
          borderColor: accent.withValues(alpha: 0.35),
          backgroundColor: accent.withValues(alpha: c.isDark ? 0.12 : 0.05),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Wrap(
                spacing: 8,
                runSpacing: 6,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 10,
                      vertical: 4,
                    ),
                    decoration: BoxDecoration(
                      color: accent.withValues(alpha: 0.16),
                      borderRadius: BorderRadius.circular(999),
                    ),
                    child: Text(
                      widget.isRu ? slide.badgeRu : slide.badgeUz,
                      style: Theme.of(context).textTheme.labelSmall?.copyWith(
                        color: accent,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                  ),
                  if (slide.pronunciation != null &&
                      slide.pronunciation!.isNotEmpty)
                    Text(
                      slide.pronunciation!,
                      style: Theme.of(context).textTheme.bodySmall?.copyWith(
                        color: c.slatefine,
                        fontFamily: 'monospace',
                      ),
                    ),
                ],
              ),
              const SizedBox(height: 10),
              Text(
                widget.isRu ? (slide.titleRu ?? slide.title) : slide.title,
                style: Theme.of(context).textTheme.titleSmall?.copyWith(
                  fontWeight: FontWeight.w800,
                  color: c.ink,
                ),
              ),
              const SizedBox(height: 8),
              Container(
                width: double.infinity,
                padding: const EdgeInsets.symmetric(
                  horizontal: 12,
                  vertical: 10,
                ),
                decoration: BoxDecoration(
                  color: c.paper,
                  borderRadius: BorderRadius.circular(12),
                  border: Border.all(color: c.hairline),
                ),
                child: Text(
                  slide.turkishText,
                  style: Theme.of(context).textTheme.titleMedium?.copyWith(
                    color: accent,
                    fontWeight: FontWeight.w800,
                  ),
                ),
              ),
              const SizedBox(height: 10),
              Text(
                widget.isRu ? slide.ruExplanation : slide.uzExplanation,
                style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                  color: c.ink,
                  height: 1.45,
                ),
              ),
              if (slide.wrongUzbekTransfer != null) ...[
                const SizedBox(height: 10),
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(10),
                  decoration: BoxDecoration(
                    color: c.errorSoft,
                    borderRadius: BorderRadius.circular(10),
                  ),
                  child: Text(
                    '❌ ${slide.wrongUzbekTransfer!}',
                    style: Theme.of(context).textTheme.bodySmall?.copyWith(
                      color: c.errorText,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ),
              ],
              if (slide.naturalTurkish != null) ...[
                const SizedBox(height: 8),
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.all(10),
                  decoration: BoxDecoration(
                    color: c.successSoft,
                    borderRadius: BorderRadius.circular(10),
                  ),
                  child: Text(
                    '✅ ${slide.naturalTurkish!}',
                    style: Theme.of(context).textTheme.bodySmall?.copyWith(
                      color: c.successText,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ),
              ],
            ],
          ),
        ),
        const SizedBox(height: 10),
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            OutlinedButton.icon(
              onPressed: safeIdx > 0 ? () => setState(() => _index--) : null,
              icon: const Icon(Icons.chevron_left_rounded, size: 18),
              label: Text(widget.isRu ? 'Назад' : 'Oldingi'),
            ),
            OutlinedButton.icon(
              onPressed: safeIdx < widget.slides.length - 1
                  ? () => setState(() => _index++)
                  : null,
              icon: const Icon(Icons.chevron_right_rounded, size: 18),
              label: Text(widget.isRu ? 'Дальше' : 'Keyingi'),
            ),
          ],
        ),
      ],
    );
  }
}

class TurkishGrammarVisualizerWidget extends StatefulWidget {
  const TurkishGrammarVisualizerWidget({
    super.key,
    required this.lab,
    required this.isRu,
    this.isCompleted = false,
    this.onCompleted,
  });

  final TurkishGrammarLab lab;
  final bool isRu;
  final bool isCompleted;
  final VoidCallback? onCompleted;

  @override
  State<TurkishGrammarVisualizerWidget> createState() =>
      _TurkishGrammarVisualizerWidgetState();
}

class _TurkishGrammarVisualizerWidgetState
    extends State<TurkishGrammarVisualizerWidget> {
  int _stage = 0;
  int? _pickedOption;
  late bool _solved;

  @override
  void initState() {
    super.initState();
    _solved = widget.isCompleted;
  }

  @override
  void didUpdateWidget(covariant TurkishGrammarVisualizerWidget oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.lab != widget.lab) {
      _stage = 0;
      _pickedOption = null;
      _solved = widget.isCompleted;
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = AppSemanticColors.of(context);
    final lab = widget.lab;
    final clamped = _stage.clamp(0, lab.chain.length);
    final current = clamped > 0 ? lab.chain[clamped - 1] : null;
    final surface = current?.surfaceForm ?? lab.root;
    final meaning = current != null
        ? (widget.isRu ? current.meaningRu : current.meaningUz)
        : (widget.isRu ? lab.rootMeaningRu : lab.rootMeaningUz);

    return AppCard(
      padding: const EdgeInsets.all(16),
      borderColor: c.brand.withValues(alpha: 0.35),
      backgroundColor: c.brandSoft,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          TurkishDomainPill(domain: 'grammar', isRu: widget.isRu),
          const SizedBox(height: 8),
          Text(
            widget.isRu ? (lab.titleRu ?? lab.title) : lab.title,
            style: Theme.of(context).textTheme.titleSmall?.copyWith(
              fontWeight: FontWeight.w800,
              color: c.ink,
            ),
          ),
          const SizedBox(height: 12),
          Container(
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: c.paper,
              borderRadius: BorderRadius.circular(14),
              border: Border.all(color: c.hairline),
            ),
            child: Column(
              children: [
                Wrap(
                  spacing: 6,
                  runSpacing: 6,
                  alignment: WrapAlignment.center,
                  crossAxisAlignment: WrapCrossAlignment.center,
                  children: [
                    ChoiceChip(
                      label: Text(lab.root),
                      selected: clamped == 0,
                      onSelected: (_) => setState(() => _stage = 0),
                    ),
                    for (var i = 0; i < lab.chain.length; i++) ...[
                      const Text('→'),
                      ChoiceChip(
                        label: Text(lab.chain[i].suffix),
                        selected: i + 1 <= clamped,
                        onSelected: (_) => setState(() => _stage = i + 1),
                      ),
                    ],
                  ],
                ),
                const SizedBox(height: 14),
                AnimatedSwitcher(
                  duration: const Duration(milliseconds: 220),
                  child: Column(
                    key: ValueKey(surface),
                    children: [
                      Text(
                        surface,
                        textAlign: TextAlign.center,
                        style: Theme.of(context).textTheme.headlineSmall
                            ?.copyWith(
                              color: c.brandStrong,
                              fontWeight: FontWeight.w900,
                            ),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        meaning,
                        textAlign: TextAlign.center,
                        style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                          fontWeight: FontWeight.w700,
                          color: c.ink,
                        ),
                      ),
                    ],
                  ),
                ),
                if (current != null) ...[
                  const SizedBox(height: 8),
                  Text(
                    '${widget.isRu ? 'Опорный звук' : 'Kalit tovuş'}: ${current.triggerVowel} · ${widget.isRu ? current.ruleNoteRu : current.ruleNoteUz}',
                    textAlign: TextAlign.center,
                    style: Theme.of(context).textTheme.bodySmall?.copyWith(
                      color: c.slatefine,
                    ),
                  ),
                ],
                const SizedBox(height: 10),
                Wrap(
                  spacing: 8,
                  alignment: WrapAlignment.center,
                  children: [
                    TextButton(
                      onPressed: clamped > 0
                          ? () => setState(() => _stage = 0)
                          : null,
                      child: Text(widget.isRu ? 'Сброс' : 'Boşidan'),
                    ),
                    OutlinedButton(
                      onPressed: clamped < lab.chain.length
                          ? () => setState(() => _stage++)
                          : null,
                      child: Text(
                        widget.isRu ? 'Следующий аффикс' : 'Keyingi qöşimça',
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
          const SizedBox(height: 12),
          Container(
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
                  widget.isRu ? lab.challengePromptRu : lab.challengePromptUz,
                  style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                    fontWeight: FontWeight.w700,
                    color: c.ink,
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  lab.challengeStem,
                  style: Theme.of(context).textTheme.bodySmall?.copyWith(
                    color: c.slatefine,
                    fontFamily: 'monospace',
                  ),
                ),
                const SizedBox(height: 10),
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    for (var i = 0; i < lab.challengeOptions.length; i++)
                      ChoiceChip(
                        label: Text(lab.challengeOptions[i]),
                        selected: _pickedOption == i,
                        onSelected: (_) {
                          setState(() {
                            _pickedOption = i;
                            if (i == lab.correctOptionIndex) _solved = true;
                          });
                          if (i == lab.correctOptionIndex) {
                            widget.onCompleted?.call();
                          }
                        },
                      ),
                  ],
                ),
                if (_pickedOption != null) ...[
                  const SizedBox(height: 10),
                  Text(
                    widget.isRu ? lab.explanationRu : lab.explanationUz,
                    style: Theme.of(context).textTheme.bodySmall?.copyWith(
                      color: _pickedOption == lab.correctOptionIndex
                          ? c.successText
                          : c.errorText,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ],
                if (_solved) ...[
                  const SizedBox(height: 6),
                  Text(
                    widget.isRu
                        ? '✓ Правило аффикса освоено'
                        : '✓ Qöşimça qoidasi tasdiqlandi',
                    style: Theme.of(context).textTheme.labelSmall?.copyWith(
                      color: c.successText,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ],
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class TurkishSpeakingStudioWidget extends StatefulWidget {
  const TurkishSpeakingStudioWidget({
    super.key,
    required this.activity,
    required this.isRu,
  });

  final TurkishSpeakingActivity activity;
  final bool isRu;

  @override
  State<TurkishSpeakingStudioWidget> createState() =>
      _TurkishSpeakingStudioWidgetState();
}

class _TurkishSpeakingStudioWidgetState
    extends State<TurkishSpeakingStudioWidget> {
  AudioPlayer? _player;
  final TextEditingController _controller = TextEditingController();
  bool _showModels = false;
  bool _playing = false;

  @override
  void dispose() {
    unawaited(_player?.dispose());
    _controller.dispose();
    super.dispose();
  }

  Future<void> _play({required bool slow}) async {
    final rawSrc = slow
        ? (widget.activity.slowAudioSrc ?? widget.activity.audioSrc)
        : widget.activity.audioSrc;
    final asset = LessonMedia.resolveAssetPath(rawSrc);
    if (asset == null) return;
    try {
      _player ??= AudioPlayer();
      setState(() => _playing = true);
      await _player!.setAsset(asset);
      await _player!.setSpeed(
        slow && widget.activity.slowAudioSrc == null ? 0.75 : 1.0,
      );
      await _player!.play();
    } catch (_) {
      // Ignore asset playback failures in headless tests.
    } finally {
      if (mounted) setState(() => _playing = false);
    }
  }

  int? _intelligibilityScore(String text) {
    final norm = normalizeTurkishTextAnswer(text);
    if (norm.isEmpty) return null;
    final spoken = norm.split(' ').where((t) => t.isNotEmpty).toSet();
    final targets = [
      widget.activity.targetPhrase,
      ...widget.activity.modelReplies,
    ];
    var best = 0;
    for (final target in targets) {
      final tokens = normalizeTurkishTextAnswer(
        target,
      ).split(' ').where((t) => t.isNotEmpty).toList();
      if (tokens.isEmpty) continue;
      final hits = tokens.where(spoken.contains).length;
      final pct = ((hits / tokens.length) * 100).round();
      if (pct > best) best = pct;
    }
    return best;
  }

  @override
  Widget build(BuildContext context) {
    final c = AppSemanticColors.of(context);
    final a = widget.activity;
    final score = _intelligibilityScore(_controller.text);

    return AppCard(
      padding: const EdgeInsets.all(16),
      borderColor: const Color(0xFFE11D48).withValues(alpha: 0.30),
      backgroundColor: const Color(0xFFE11D48).withValues(
        alpha: c.isDark ? 0.12 : 0.04,
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          TurkishDomainPill(domain: 'speaking', isRu: widget.isRu),
          const SizedBox(height: 8),
          Text(
            widget.isRu ? (a.scenarioRu ?? a.scenario) : a.scenario,
            style: Theme.of(context).textTheme.titleSmall?.copyWith(
              fontWeight: FontWeight.w800,
              color: c.ink,
            ),
          ),
          const SizedBox(height: 10),
          Container(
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
                  a.targetPhrase,
                  style: Theme.of(context).textTheme.titleMedium?.copyWith(
                    fontWeight: FontWeight.w800,
                    color: c.ink,
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  a.pronunciationGuide,
                  style: Theme.of(context).textTheme.bodySmall?.copyWith(
                    color: const Color(0xFFE11D48),
                    fontFamily: 'monospace',
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  widget.isRu ? a.meaningRu : a.meaningUz,
                  style: Theme.of(context).textTheme.bodySmall?.copyWith(
                    color: c.slatefine,
                  ),
                ),
                if (a.audioSrc != null) ...[
                  const SizedBox(height: 10),
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      OutlinedButton.icon(
                        onPressed: _playing ? null : () => _play(slow: false),
                        icon: const Icon(Icons.play_arrow_rounded, size: 18),
                        label: Text(widget.isRu ? '1.0× Норм' : '1.0× Tabiiy'),
                      ),
                      OutlinedButton.icon(
                        onPressed: _playing ? null : () => _play(slow: true),
                        icon: const Icon(Icons.hearing_rounded, size: 18),
                        label: Text(widget.isRu ? '0.75× Медл' : '0.75× Sekin'),
                      ),
                    ],
                  ),
                ],
              ],
            ),
          ),
          const SizedBox(height: 10),
          Container(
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
                  '“${a.roleplayPromptTr}”',
                  style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                    fontWeight: FontWeight.w800,
                    color: c.ink,
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  widget.isRu ? a.roleplayPromptRu : a.roleplayPromptUz,
                  style: Theme.of(context).textTheme.bodySmall?.copyWith(
                    color: c.slatefine,
                  ),
                ),
                const SizedBox(height: 10),
                TextField(
                  controller: _controller,
                  onChanged: (_) => setState(() {}),
                  decoration: InputDecoration(
                    hintText: widget.isRu
                        ? 'Произнесите вслух и запишите ответ по-турецки…'
                        : 'Ovoz çiqarib ayting va turkça javobingizni yozing…',
                    border: const OutlineInputBorder(),
                    isDense: true,
                  ),
                ),
                if (score != null) ...[
                  const SizedBox(height: 8),
                  Text(
                    widget.isRu
                        ? 'Понятность ключевых слов: $score%'
                        : 'Kalit sözlar tuşunarliligi: $score%',
                    style: Theme.of(context).textTheme.bodySmall?.copyWith(
                      color: c.successText,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ],
                const SizedBox(height: 6),
                Align(
                  alignment: Alignment.centerLeft,
                  child: TextButton(
                    onPressed: () => setState(() => _showModels = !_showModels),
                    child: Text(
                      _showModels
                          ? (widget.isRu ? 'Скрыть образцы' : 'Namunani yaşiriş')
                          : (widget.isRu ? 'Образцы ответа' : 'Tabiiy javob namunasi'),
                    ),
                  ),
                ),
                if (_showModels)
                  for (final reply in a.modelReplies)
                    Padding(
                      padding: const EdgeInsets.only(bottom: 4),
                      child: Text(
                        '• $reply',
                        style: Theme.of(context).textTheme.bodySmall?.copyWith(
                          color: c.brandStrong,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}
