import 'dart:async';

import 'package:flutter/material.dart';
import 'package:just_audio/just_audio.dart';

import '../../core/constants/app_colors.dart';
import '../../core/l10n/app_strings.dart';
import '../../core/media/turkish_media_source.dart';
import '../../core/speech/turkish_speech_engine.dart';
import '../../core/theme/app_semantic_colors.dart';
import '../../core/theme/app_typography.dart';
import '../../core/widgets/app_card.dart';
import '../../domain/assessment/tys_scoring.dart';
import '../../domain/entities/lesson.dart';
import '../../domain/entities/question.dart';

AppStrings _resolveTurkishStrings(
  BuildContext context,
  bool isRu,
  String? localeCode,
) {
  if (localeCode != null) return AppStrings.forCode(localeCode);
  if (isRu) return AppStrings.ru;
  return AppStrings.resolve(context);
}

class TurkishDomainPill extends StatelessWidget {
  const TurkishDomainPill({
    super.key,
    required this.domain,
    required this.isRu,
    this.localeCode,
  });

  final String domain;
  final bool isRu;
  final String? localeCode;

  @override
  Widget build(BuildContext context) {
    final c = AppSemanticColors.of(context);
    final s = _resolveTurkishStrings(context, isRu, localeCode);
    final isDark = c.isDark;
    final (label, color, icon) = switch (domain) {
      'speaking' => (
        s.pick(
          uz: 'Konuşma · Gapiriş',
          ru: 'Konuşma · Говорение',
          en: 'Konuşma · Speaking',
        ),
        AppColors.subject('english', isDark: isDark).accent,
        Icons.mic_rounded,
      ),
      'listening' => (
        s.pick(
          uz: 'Dinleme · Tinglaş',
          ru: 'Dinleme · Аудирование',
          en: 'Dinleme · Listening',
        ),
        AppColors.subject('physics', isDark: isDark).accent,
        Icons.headphones_rounded,
      ),
      'vocab' => (
        s.pick(
          uz: 'Sözcük · Vizual luğat',
          ru: 'Sözcük · Словарь',
          en: 'Sözcük · Vocabulary',
        ),
        AppColors.subject('logic', isDark: isDark).accent,
        Icons.auto_awesome_rounded,
      ),
      'grammar' => (
        s.pick(
          uz: 'Dil Bilgisi · Grammatika',
          ru: 'Dil Bilgisi · Грамматика',
          en: 'Dil Bilgisi · Grammar',
        ),
        AppColors.subject('mathematics', isDark: isDark).accent,
        Icons.layers_rounded,
      ),
      'reading' => (
        s.pick(
          uz: 'Okuma · Öqiş',
          ru: 'Okuma · Чтение',
          en: 'Okuma · Reading',
        ),
        AppColors.subject('it', isDark: isDark).accent,
        Icons.menu_book_rounded,
      ),
      'writing' => (
        s.pick(
          uz: 'Yazma · Yoziş',
          ru: 'Yazma · Письмо',
          en: 'Yazma · Writing',
        ),
        AppColors.subject('turkish', isDark: isDark).accent,
        Icons.edit_note_rounded,
      ),
      'tys' => (
        s.pick(
          uz: 'TYS B2–C1 Imtihon',
          ru: 'TYS B2–C1 Экзамен',
          en: 'TYS B2–C1 Exam',
        ),
        c.brandStrong,
        Icons.workspace_premium_rounded,
      ),
      _ => (
        s.pick(uz: 'Turk tili', ru: 'Турецкий язык', en: 'Turkish'),
        AppColors.subject('english', isDark: isDark).accent,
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
    this.localeCode,
  });

  final List<TurkishCarouselSlide> slides;
  final bool isRu;
  final String? localeCode;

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

  Color _accentFor(String kind, {required bool isDark}) => switch (kind) {
    'hook' => AppColors.subject('english', isDark: isDark).accent,
    'vocab' => AppColors.subject('logic', isDark: isDark).accent,
    'grammar' => AppColors.subject('mathematics', isDark: isDark).accent,
    'uzbek_contrast' => AppColors.subject('physics', isDark: isDark).accent,
    'false_friend' =>
      isDark ? const Color(0xFFFDBA74) : const Color(0xFFC2410C),
    _ => AppColors.subject('it', isDark: isDark).accent,
  };

  @override
  Widget build(BuildContext context) {
    if (widget.slides.isEmpty) return const SizedBox.shrink();
    final c = AppSemanticColors.of(context);
    final safeIdx = _index.clamp(0, widget.slides.length - 1);
    final slide = widget.slides[safeIdx];
    final accent = _accentFor(slide.kind, isDark: c.isDark);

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
                      style: AppTypography.mono(
                        fontSize: 12.5,
                        color: c.slatefine,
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
              label: Text(
                _resolveTurkishStrings(
                  context,
                  widget.isRu,
                  widget.localeCode,
                ).pick(uz: 'Oldingi', ru: 'Назад', en: 'Previous'),
              ),
            ),
            OutlinedButton.icon(
              onPressed: safeIdx < widget.slides.length - 1
                  ? () => setState(() => _index++)
                  : null,
              icon: const Icon(Icons.chevron_right_rounded, size: 18),
              label: Text(
                _resolveTurkishStrings(
                  context,
                  widget.isRu,
                  widget.localeCode,
                ).pick(uz: 'Keyingi', ru: 'Дальше', en: 'Next'),
              ),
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
    this.localeCode,
    this.isCompleted = false,
    this.onCompleted,
  });

  final TurkishGrammarLab lab;
  final bool isRu;
  final String? localeCode;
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
    final s = _resolveTurkishStrings(context, widget.isRu, widget.localeCode);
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
          TurkishDomainPill(
            domain: 'grammar',
            isRu: widget.isRu,
            localeCode: s.languageCode,
          ),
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
                    '${s.pick(uz: 'Kalit tovuş', ru: 'Опорный звук', en: 'Trigger vowel')}: ${current.triggerVowel} · ${widget.isRu ? current.ruleNoteRu : current.ruleNoteUz}',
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
                      child: Text(
                        s.pick(uz: 'Boşidan', ru: 'Сброс', en: 'Reset'),
                      ),
                    ),
                    OutlinedButton(
                      onPressed: clamped < lab.chain.length
                          ? () => setState(() => _stage++)
                          : null,
                      child: Text(
                        s.pick(
                          uz: 'Keyingi qöşimça',
                          ru: 'Следующий аффикс',
                          en: 'Next suffix',
                        ),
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
                  style: AppTypography.mono(
                    fontSize: 12.5,
                    color: c.slatefine,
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
                    s.pick(
                      uz: '✓ Qöşimça qoidasi tasdiqlandi',
                      ru: '✓ Правило аффикса освоено',
                      en: '✓ Suffix rule confirmed',
                    ),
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

class TurkishKeywordOverlap {
  final int score;
  final List<String> matchedWords;
  final List<String> missingWords;

  const TurkishKeywordOverlap({
    required this.score,
    required this.matchedWords,
    required this.missingWords,
  });
}

TurkishKeywordOverlap? computeTurkishKeywordOverlap(
  String spoken,
  List<String> targets,
) {
  final norm = normalizeTurkishTextAnswer(spoken);
  if (norm.isEmpty) return null;
  final spokenTokens = norm.split(' ').where((t) => t.isNotEmpty).toSet();
  var best = const TurkishKeywordOverlap(
    score: 0,
    matchedWords: [],
    missingWords: [],
  );
  for (final target in targets) {
    final targetTokens = normalizeTurkishTextAnswer(
      target,
    ).split(' ').where((t) => t.isNotEmpty).toList();
    if (targetTokens.isEmpty) continue;
    final matched = targetTokens.where(spokenTokens.contains).toList();
    final missing = targetTokens
        .where((tok) => !spokenTokens.contains(tok))
        .toList();
    final pct = ((matched.length / targetTokens.length) * 100).round();
    if (pct >= best.score) {
      best = TurkishKeywordOverlap(
        score: pct,
        matchedWords: matched,
        missingWords: missing,
      );
    }
  }
  return best;
}

class TurkishSpeakingStudioWidget extends StatefulWidget {
  const TurkishSpeakingStudioWidget({
    super.key,
    required this.activity,
    required this.isRu,
    this.localeCode,
    this.speechEngine,
  });

  final TurkishSpeakingActivity activity;
  final bool isRu;
  final String? localeCode;
  final TurkishSpeechEngine? speechEngine;

  @override
  State<TurkishSpeakingStudioWidget> createState() =>
      _TurkishSpeakingStudioWidgetState();
}

class _TurkishSpeakingStudioWidgetState
    extends State<TurkishSpeakingStudioWidget> {
  AudioPlayer? _player;
  late final TurkishSpeechEngine _speechEngine;
  late final bool _ownsSpeechEngine;
  final TextEditingController _controller = TextEditingController();
  TurkishSpeechAvailability _speechAvailability =
      TurkishSpeechAvailability.unsupported;
  bool _isListening = false;
  bool _cloudConsentGranted = false;
  bool _fromSpeech = false;
  bool _showModels = false;
  bool _playing = false;
  String? _audioNotice;
  String? _speechError;

  @override
  void initState() {
    super.initState();
    _ownsSpeechEngine = widget.speechEngine == null;
    _speechEngine = widget.speechEngine ?? SpeechToTextTurkishEngine();
    unawaited(_probeSpeechSupport());
  }

  @override
  void didUpdateWidget(covariant TurkishSpeakingStudioWidget oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.activity != widget.activity) {
      unawaited(_speechEngine.stopListening());
      _controller.clear();
      _isListening = false;
      _fromSpeech = false;
      _showModels = false;
      _speechError = null;
    }
  }

  @override
  void dispose() {
    unawaited(_player?.dispose());
    if (_ownsSpeechEngine) {
      unawaited(_speechEngine.dispose());
    } else {
      unawaited(_speechEngine.stopListening());
    }
    _controller.dispose();
    super.dispose();
  }

  Future<void> _probeSpeechSupport() async {
    final avail = await _speechEngine.checkAvailability();
    if (!mounted) return;
    setState(() => _speechAvailability = avail);
  }

  Future<bool> _requestCloudSpeechConsent() async {
    final s = _resolveTurkishStrings(context, widget.isRu, widget.localeCode);
    final agreed = await showDialog<bool>(
      context: context,
      builder: (dialogCtx) => AlertDialog(
        key: const Key('turkish_stt_cloud_consent_dialog'),
        title: Text(
          s.pick(
            uz: 'Bulutli nutqni aniqlaş roziligi',
            ru: 'Облачное распознавание речи',
            en: 'Cloud speech recognition consent',
          ),
        ),
        content: Text(
          s.pick(
            uz: 'Uşbu qurilmada tr-TR uçun qurilma içi (on-device) aniqlaş mavjud emas. Tizim nutq xizmati (Google / Apple) ovoz oqimini bulutda qayta işlaşi mumkin. BilimYöl audio yozuvlaringizni yuklamaydi va saqlamaydi. Faqat şu seans uçun ruxsat berasizmi?',
            ru: 'Локальное распознавание (on-device) tr-TR на этом устройстве недоступно. Системный сервис речи (Google / Apple) может обработать голосовой поток в облаке. BilimYöl не записывает, не загружает и не хранит ваши аудиозаписи. Разрешить только для этого сеанса?',
            en: 'On-device tr-TR speech recognition is unavailable on this device. Your system speech service (Google / Apple) may process audio in the cloud. BilimYöl never records, uploads, or stores your audio. Allow for this session only?',
          ),
        ),
        actions: [
          TextButton(
            key: const Key('turkish_stt_consent_decline'),
            onPressed: () => Navigator.of(dialogCtx).pop(false),
            child: Text(
              s.pick(
                uz: 'Yöq, matn bilan maşq qilaman',
                ru: 'Нет, потренируюсь текстом',
                en: 'No, I’ll practice by typing',
              ),
            ),
          ),
          FilledButton(
            key: const Key('turkish_stt_consent_accept'),
            onPressed: () => Navigator.of(dialogCtx).pop(true),
            child: Text(
              s.pick(
                uz: 'Roziman (faqat şu seans)',
                ru: 'Согласен (только этот сеанс)',
                en: 'Allow (this session only)',
              ),
            ),
          ),
        ],
      ),
    );
    return agreed == true;
  }

  Future<void> _toggleSpeechCapture() async {
    if (_isListening) {
      await _speechEngine.stopListening();
      if (mounted) setState(() => _isListening = false);
      return;
    }
    if (!_speechAvailability.isSupported) return;

    var useOnDevice = _speechAvailability.supportsOnDevice;
    if (!useOnDevice && !_cloudConsentGranted) {
      final consented = await _requestCloudSpeechConsent();
      if (!mounted || !consented) return;
      _cloudConsentGranted = true;
    }

    setState(() {
      _speechError = null;
      _isListening = true;
    });

    final started = await _speechEngine.startListening(
      onDevice: useOnDevice,
      onResult: (recognized, _) {
        if (!mounted) return;
        setState(() {
          _fromSpeech = true;
          _controller.text = recognized;
        });
      },
      onError: (_) {
        if (!mounted) return;
        final s = _resolveTurkishStrings(
          context,
          widget.isRu,
          widget.localeCode,
        );
        setState(() {
          _isListening = false;
          _speechError = s.pick(
            uz: 'Mikrofon ulanmadi. Ovoz çiqarib takrorlang va javobni pastda yozib tekşiring.',
            ru: 'Микрофон недоступен. Повторите вслух и введите ответ ниже.',
            en: 'Microphone unavailable. Repeat aloud and type your answer below.',
          );
        });
      },
      onDone: () {
        if (!mounted) return;
        setState(() => _isListening = false);
      },
    );

    if (mounted && !started && _isListening) {
      setState(() => _isListening = false);
    }
  }

  Future<void> _play({required bool slow}) async {
    final rawSrc = slow
        ? (widget.activity.slowAudioSrc ?? widget.activity.audioSrc)
        : widget.activity.audioSrc;
    final resolved = resolveTurkishMediaSource(rawSrc);
    if (resolved == null) return;
    try {
      _player ??= AudioPlayer();
      setState(() {
        _playing = true;
        _audioNotice = null;
      });
      if (resolved.isRemote) {
        await _player!.setUrl(resolved.remoteUrl!);
      } else {
        await _player!.setAsset(resolved.assetPath!);
      }
      await _player!.setSpeed(
        slow && widget.activity.slowAudioSrc == null ? 0.75 : 1.0,
      );
      await _player!.play();
    } catch (_) {
      if (mounted && resolved.isRemote) {
        final s = _resolveTurkishStrings(
          context,
          widget.isRu,
          widget.localeCode,
        );
        setState(() {
          _audioNotice = s.pick(
            uz: 'Bu audio internet orqali yuklanadi.',
            ru: 'Это аудио загружается через интернет.',
            en: 'This audio streams over the internet.',
          );
        });
      }
    } finally {
      if (mounted) setState(() => _playing = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = AppSemanticColors.of(context);
    final s = _resolveTurkishStrings(context, widget.isRu, widget.localeCode);
    final a = widget.activity;
    final overlap = computeTurkishKeywordOverlap(_controller.text, [
      a.targetPhrase,
      ...a.modelReplies,
    ]);

    final roseTone = AppColors.subject('english', isDark: c.isDark);

    return AppCard(
      padding: const EdgeInsets.all(16),
      borderColor: roseTone.accent.withValues(alpha: 0.35),
      backgroundColor: roseTone.softBg,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          TurkishDomainPill(
            domain: 'speaking',
            isRu: widget.isRu,
            localeCode: s.languageCode,
          ),
          const SizedBox(height: 8),
          if (!_speechAvailability.isSupported)
            Container(
              key: const Key('flutter_speaking_no_stt_notice'),
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
              decoration: BoxDecoration(
                color: c.subtle,
                borderRadius: BorderRadius.circular(10),
                border: Border.all(color: c.hairline),
              ),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Icon(Icons.mic_off_rounded, size: 16, color: c.slatefine),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      s.pick(
                        uz: 'Bu qurilmada nutqni aniqlaş mavjud emas: ovoz çiqarib takrorlang va javobni yozib tekşiring (kalit sözlar mosligi, talaffuz bahosi emas).',
                        ru: 'На этом устройстве распознавание речи недоступно: повторите вслух и запишите ответ ниже (проверка совпадения ключевых слов, не оценка произношения).',
                        en: 'Speech recognition is unavailable on this device: repeat aloud and type your reply below (keyword match check, not pronunciation grading).',
                      ),
                      style: Theme.of(context).textTheme.bodySmall?.copyWith(
                        color: c.slatefine,
                        fontWeight: FontWeight.w600,
                        height: 1.35,
                      ),
                    ),
                  ),
                ],
              ),
            )
          else
            Container(
              key: const Key('flutter_speaking_privacy_badge'),
              padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
              decoration: BoxDecoration(
                color: c.subtle,
                borderRadius: BorderRadius.circular(10),
                border: Border.all(color: c.hairline),
              ),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Icon(
                    Icons.privacy_tip_outlined,
                    size: 16,
                    color: c.brand,
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      _speechAvailability.supportsOnDevice
                          ? s.pick(
                              uz: 'Qurilma içi (on-device) aniqlaş · audio yuklanmaydi va saqlanmaydi · kalit sözlar mosligi maşqi (akustik talaffuz bahosi emas).',
                              ru: 'Распознавание на устройстве (on-device) · аудио не загружается и не сохраняется · проверка совпадения ключевых слов (не оценка произношения).',
                              en: 'On-device recognition · audio is never uploaded or stored · keyword match practice (not acoustic pronunciation scoring).',
                            )
                          : s.pick(
                              uz: 'Bulutli STT faqat roziligingiz bilan · BilimYöl audio saqlamaydi · kalit sözlar mosligi (akustik talaffuz bahosi emas).',
                              ru: 'Облачное STT только с вашего согласия · BilimYöl не сохраняет аудио · проверка ключевых слов (не оценка произношения).',
                              en: 'Cloud STT only with your consent · BilimYöl does not store audio · keyword match check (not pronunciation scoring).',
                            ),
                      style: Theme.of(context).textTheme.bodySmall?.copyWith(
                        color: c.slatefine,
                        fontWeight: FontWeight.w600,
                        height: 1.35,
                      ),
                    ),
                  ),
                ],
              ),
            ),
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
                  style: AppTypography.mono(
                    fontSize: 12.5,
                    color: roseTone.accent,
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
                        label: Text(
                          s.pick(
                            uz: '1.0× Tabiiy',
                            ru: '1.0× Норм',
                            en: '1.0× Normal',
                          ),
                        ),
                      ),
                      OutlinedButton.icon(
                        onPressed: _playing ? null : () => _play(slow: true),
                        icon: const Icon(Icons.hearing_rounded, size: 18),
                        label: Text(
                          s.pick(
                            uz: '0.75× Sekin',
                            ru: '0.75× Медл',
                            en: '0.75× Slow',
                          ),
                        ),
                      ),
                    ],
                  ),
                  if (_audioNotice != null) ...[
                    const SizedBox(height: 8),
                    Text(
                      _audioNotice!,
                      style: Theme.of(context).textTheme.bodySmall?.copyWith(
                        color: c.warning,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ],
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
                if (_speechAvailability.isSupported) ...[
                  const SizedBox(height: 10),
                  FilledButton.icon(
                    key: const Key('turkish_stt_mic_button'),
                    onPressed: _toggleSpeechCapture,
                    icon: Icon(
                      _isListening ? Icons.stop_rounded : Icons.mic_rounded,
                      size: 18,
                    ),
                    label: Text(
                      _isListening
                          ? s.pick(
                              uz: 'Tinglaşni töxtatiş',
                              ru: 'Остановить запись',
                              en: 'Stop listening',
                            )
                          : s.pick(
                              uz: 'Turkça gapiriş (tr-TR)',
                              ru: 'Говорить по-турецки (tr-TR)',
                              en: 'Speak Turkish (tr-TR)',
                            ),
                    ),
                  ),
                ],
                if (_speechError != null) ...[
                  const SizedBox(height: 8),
                  Text(
                    _speechError!,
                    style: Theme.of(context).textTheme.bodySmall?.copyWith(
                      color: c.warning,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ],
                const SizedBox(height: 10),
                TextField(
                  controller: _controller,
                  onChanged: (_) => setState(() => _fromSpeech = false),
                  decoration: InputDecoration(
                    hintText: s.pick(
                      uz: 'Ovoz çiqarib ayting yoki turkça javobingizni yozing…',
                      ru: 'Произнесите вслух или запишите ответ по-турецки…',
                      en: 'Say aloud or type your Turkish response…',
                    ),
                    border: const OutlineInputBorder(),
                    isDense: true,
                  ),
                ),
                if (overlap != null) ...[
                  const SizedBox(height: 8),
                  Text(
                    _fromSpeech
                        ? s.pick(
                            uz: 'Tanilgan matndagi kalit sözlar mosligi: ${overlap.score}% — bu akustik talaffuz bahosi emas',
                            ru: 'Совпадение ключевых слов в распознанном тексте: ${overlap.score}% — это не акустическая оценка произношения',
                            en: 'Recognized speech keyword match: ${overlap.score}% — not an acoustic pronunciation score',
                          )
                        : s.pick(
                            uz: 'Yozilgan javobdagi kalit sözlar mosligi: ${overlap.score}% — bu akustik talaffuz bahosi emas',
                            ru: 'Совпадение ключевых слов в тексте: ${overlap.score}% — это не акустическая оценка произношения',
                            en: 'Typed reply keyword match: ${overlap.score}% — not an acoustic pronunciation score',
                          ),
                    style: Theme.of(context).textTheme.bodySmall?.copyWith(
                      color: c.successText,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  if (overlap.missingWords.isNotEmpty) ...[
                    const SizedBox(height: 4),
                    Text(
                      '${s.pick(uz: 'Yana qöşib ayting', ru: 'Попробуйте также включить', en: 'Try also including')}: ${overlap.missingWords.take(4).join(', ')}',
                      style: Theme.of(context).textTheme.labelSmall?.copyWith(
                        color: c.slatefine,
                      ),
                    ),
                  ],
                ],
                const SizedBox(height: 6),
                Align(
                  alignment: Alignment.centerLeft,
                  child: TextButton(
                    onPressed: () => setState(() => _showModels = !_showModels),
                    child: Text(
                      _showModels
                          ? s.pick(
                              uz: 'Namunani yaşiriş',
                              ru: 'Скрыть образцы',
                              en: 'Hide sample replies',
                            )
                          : s.pick(
                              uz: 'Tabiiy javob namunasi',
                              ru: 'Образцы ответа',
                              en: 'Sample replies',
                            ),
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

class TurkishEditorialBadgeWidget extends StatelessWidget {
  const TurkishEditorialBadgeWidget({
    super.key,
    required this.editorial,
    required this.isRu,
    this.localeCode,
  });

  final TurkishEditorialStatus? editorial;
  final bool isRu;
  final String? localeCode;

  @override
  Widget build(BuildContext context) {
    final c = AppSemanticColors.of(context);
    final s = _resolveTurkishStrings(context, isRu, localeCode);
    final approved = editorial?.isHumanApproved == true;
    final color = approved ? c.successText : c.warningText;
    final softBg = approved ? c.successSoft : c.warningSoft;
    final borderColor = (approved ? c.success : c.warning).withValues(
      alpha: 0.35,
    );
    final label = approved
        ? s.pick(
            uz: 'Ekspert tasdiqlagan ✓',
            ru: 'Одобрено экспертом ✓',
            en: 'Expert reviewed ✓',
          )
        : s.pick(
            uz: 'AI tekşiruvi ✓ · Ekspert tekşiruvi kutilmoqda',
            ru: 'AI-проверка ✓ · Ожидает эксперта',
            en: 'AI checked ✓ · Pending expert review',
          );

    return Container(
      key: const Key('turkish_editorial_badge'),
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        color: softBg,
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: borderColor),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Icon(Icons.verified_user_outlined, size: 14, color: color),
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

class TurkishLevelExitSummaryCardWidget extends StatelessWidget {
  const TurkishLevelExitSummaryCardWidget({
    super.key,
    required this.cefrLevel,
    required this.correctCount,
    required this.totalCount,
    required this.domainStats,
    required this.isRu,
    this.localeCode,
  });

  final String cefrLevel;
  final int correctCount;
  final int totalCount;
  final List<({String domain, int passed, int total})> domainStats;
  final bool isRu;
  final String? localeCode;

  @override
  Widget build(BuildContext context) {
    final c = AppSemanticColors.of(context);
    final s = _resolveTurkishStrings(context, isRu, localeCode);
    final pct = totalCount > 0 ? ((correctCount / totalCount) * 100).round() : 0;
    final passed = totalCount > 0 && correctCount >= (totalCount * 0.8).ceil();

    return AppCard(
      key: const Key('turkish_level_exit_summary'),
      padding: const EdgeInsets.all(16),
      borderColor: c.success.withValues(alpha: 0.35),
      backgroundColor: c.successSoft,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Wrap(
            alignment: WrapAlignment.spaceBetween,
            crossAxisAlignment: WrapCrossAlignment.center,
            spacing: 8,
            runSpacing: 6,
            children: [
              Text(
                'CEFR $cefrLevel · ${s.pick(uz: 'Daraja sinovi', ru: 'Итог этапа', en: 'Level checkpoint')}',
                style: Theme.of(context).textTheme.titleSmall?.copyWith(
                  color: c.successText,
                  fontWeight: FontWeight.w800,
                ),
              ),
              Text(
                '$correctCount/$totalCount ($pct%)',
                style: AppTypography.mono(
                  fontSize: 14,
                  fontWeight: FontWeight.w800,
                  color: c.ink,
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          Text(
            passed
                ? s.pick(
                    uz: '≥ 80% talabi bajarildi — CEFR $cefrLevel bosqiçi yakunlandi!',
                    ru: 'Порог ≥ 80% выполнен — этап CEFR $cefrLevel пройден!',
                    en: '≥ 80% threshold met — CEFR $cefrLevel stage completed!',
                  )
                : s.pick(
                    uz: 'CEFR $cefrLevel bosqiçini yakunlaş uçun kamida 80% natija talab qilinadi.',
                    ru: 'Для завершения этапа CEFR $cefrLevel необходимо набрать не менее 80%.',
                    en: 'At least 80% is required to complete CEFR $cefrLevel.',
                  ),
            style: Theme.of(context).textTheme.bodyMedium?.copyWith(
              color: passed ? c.successText : c.ink,
              fontWeight: FontWeight.w700,
            ),
          ),
          if (domainStats.isNotEmpty) ...[
            const SizedBox(height: 10),
            for (final stat in domainStats)
              Padding(
                padding: const EdgeInsets.only(bottom: 6),
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Flexible(
                      child: TurkishDomainPill(
                        domain: stat.domain,
                        isRu: isRu,
                        localeCode: s.languageCode,
                      ),
                    ),
                    const SizedBox(width: 8),
                    Text(
                      '${stat.passed}/${stat.total}',
                      style: AppTypography.mono(
                        fontSize: 12.5,
                        fontWeight: FontWeight.w800,
                        color: c.ink,
                      ),
                    ),
                  ],
                ),
              ),
          ],
          const SizedBox(height: 6),
          Text(
            s.pick(
              uz: 'Bu BilimYöl içki bosqiç tekşiruvi bölib, TYS sertifikat darajasini anglatmaydi.',
              ru: 'Это внутренняя проверка этапа BilimYöl (не оценка сертификата TYS).',
              en: 'This is an internal BilimYöl stage check, not an official TYS certificate rating.',
            ),
            style: Theme.of(context).textTheme.bodySmall?.copyWith(
              color: c.slatefine,
              fontSize: 11.5,
            ),
          ),
        ],
      ),
    );
  }
}

class TurkishTysResultCardWidget extends StatelessWidget {
  const TurkishTysResultCardWidget({
    super.key,
    required this.result,
    required this.isRu,
    this.localeCode,
  });

  final TysResult result;
  final bool isRu;
  final String? localeCode;

  @override
  Widget build(BuildContext context) {
    final c = AppSemanticColors.of(context);
    final s = _resolveTurkishStrings(context, isRu, localeCode);
    final totalStr = formatTysScore(result.total);
    final isFail =
        result.band == TysBand.belowMinimum || result.band == TysBand.belowB2;
    final headerColor = isFail ? c.errorText : c.brandStrong;

    final bandLabel = switch (result.band) {
      TysBand.c1 => s.pick(
        uz: 'TYS · C1 (taxminiy)',
        ru: 'TYS · C1 (taxminiy)',
        en: 'TYS · C1 (estimated)',
      ),
      TysBand.b2 => s.pick(
        uz: 'TYS · B2 (taxminiy)',
        ru: 'TYS · B2 (taxminiy)',
        en: 'TYS · B2 (estimated)',
      ),
      TysBand.belowMinimum => s.pick(
        uz: 'TYS · Minimal baraj bajarilmadi',
        ru: 'TYS · Минимум не выполнен',
        en: 'TYS · Section minimum not met',
      ),
      TysBand.belowB2 => s.pick(
        uz: 'TYS · B2 dan past',
        ru: 'TYS · Ниже B2',
        en: 'TYS · Below B2',
      ),
    };

    final failedNames = result.failedMinimums.map((sec) => sec.name).join(', ');
    final summary = switch (result.band) {
      TysBand.c1 => s.pick(
        uz: 'TYS C1 taxminiy daraja ($totalStr/100 · barça 4 bölim minimumi bajarildi)',
        ru: 'Ориентировочный уровень TYS C1 ($totalStr/100 · все 4 минимальных порога выполнены)',
        en: 'Estimated TYS C1 ($totalStr/100 · all 4 section minimums met)',
      ),
      TysBand.b2 => s.pick(
        uz: 'TYS B2 taxminiy daraja ($totalStr/100 · barça 4 bölim minimumi bajarildi)',
        ru: 'Ориентировочный уровень TYS B2 ($totalStr/100 · все 4 минимальных порога выполнены)',
        en: 'Estimated TYS B2 ($totalStr/100 · all 4 section minimums met)',
      ),
      TysBand.belowMinimum => s.pick(
        uz: 'TYS darajasi berilmaydi: umumiy $totalStr/100 ballga qaramasdan minimal bölim çegarasi bajarilmadi ($failedNames).',
        ru: 'Уровень TYS не присваивается: не выполнен минимальный порог ($failedNames), независимо от суммы $totalStr/100.',
        en: 'No TYS band awarded: section minimum not met ($failedNames), regardless of total $totalStr/100.',
      ),
      TysBand.belowB2 => s.pick(
        uz: 'TYS B2 çegarasidan past ($totalStr/100 < 46) — zaif könikmalarni mustahkamlang.',
        ru: 'Ниже порога TYS B2 ($totalStr/100 < 46) — укрепите слабые навыки.',
        en: 'Below TYS B2 threshold ($totalStr/100 < 46) — strengthen weaker skills.',
      ),
    };

    final rows = <(TysSectionKey, String, double, int, bool)>[
      (
        TysSectionKey.reading,
        s.pick(uz: 'Okuma', ru: 'Чтение (Okuma)', en: 'Reading (Okuma)'),
        result.sectionScores.reading,
        TysOfficialRules.readingMinPoints.toInt(),
        false,
      ),
      (
        TysSectionKey.listening,
        s.pick(uz: 'Dinleme', ru: 'Аудирование (Dinleme)', en: 'Listening (Dinleme)'),
        result.sectionScores.listening,
        TysOfficialRules.listeningMinPoints.toInt(),
        false,
      ),
      (
        TysSectionKey.writing,
        s.pick(uz: 'Yazma', ru: 'Письмо (Yazma)', en: 'Writing (Yazma)'),
        result.sectionScores.writing,
        TysOfficialRules.writingMinPoints.toInt(),
        true,
      ),
      (
        TysSectionKey.speaking,
        s.pick(uz: 'Konuşma', ru: 'Говорение (Konuşma)', en: 'Speaking (Konuşma)'),
        result.sectionScores.speaking,
        TysOfficialRules.speakingMinPoints.toInt(),
        true,
      ),
    ];

    return AppCard(
      key: const Key('turkish_tys_result_card'),
      padding: const EdgeInsets.all(16),
      borderColor: headerColor.withValues(alpha: 0.35),
      backgroundColor: headerColor.withValues(alpha: c.isDark ? 0.12 : 0.05),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Wrap(
            alignment: WrapAlignment.spaceBetween,
            crossAxisAlignment: WrapCrossAlignment.center,
            spacing: 8,
            runSpacing: 6,
            children: [
              Text(
                bandLabel,
                style: Theme.of(context).textTheme.titleSmall?.copyWith(
                  color: headerColor,
                  fontWeight: FontWeight.w800,
                ),
              ),
              Text(
                '$totalStr / 100',
                style: AppTypography.mono(
                  fontSize: 14,
                  fontWeight: FontWeight.w800,
                  color: c.ink,
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          Text(
            summary,
            style: Theme.of(context).textTheme.bodyMedium?.copyWith(
              color: result.band == TysBand.belowMinimum ? c.errorText : c.ink,
              fontWeight: FontWeight.w700,
            ),
          ),
          const SizedBox(height: 12),
          for (final (key, label, score, minVal, selfAssessed) in rows) ...[
            Builder(
              builder: (context) {
                final failed = result.failedMinimums.contains(key);
                return Container(
                  margin: const EdgeInsets.only(bottom: 8),
                  padding: const EdgeInsets.symmetric(
                    horizontal: 12,
                    vertical: 8,
                  ),
                  decoration: BoxDecoration(
                    color: failed ? c.errorSoft : c.paper,
                    borderRadius: BorderRadius.circular(10),
                    border: Border.all(
                      color: failed
                          ? c.error.withValues(alpha: 0.5)
                          : c.hairline,
                    ),
                  ),
                  child: Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              label,
                              style: Theme.of(context).textTheme.bodySmall
                                  ?.copyWith(
                                    fontWeight: FontWeight.w800,
                                    color: c.ink,
                                  ),
                            ),
                            Text(
                              '${s.pick(uz: 'min', ru: 'мин.', en: 'min')} $minVal${selfAssessed ? s.pick(uz: ' · özini baholaş', ru: ' · самооценка', en: ' · self-assessed') : ''}',
                              style: Theme.of(context).textTheme.labelSmall
                                  ?.copyWith(
                                    color: failed ? c.errorText : c.slatefine,
                                  ),
                            ),
                          ],
                        ),
                      ),
                      Text(
                        '${formatTysScore(score)}/25',
                        style: AppTypography.mono(
                          fontSize: 12.5,
                          fontWeight: FontWeight.w800,
                          color: failed ? c.errorText : c.ink,
                        ),
                      ),
                    ],
                  ),
                );
              },
            ),
          ],
          const SizedBox(height: 4),
          Text(
            s.pick(
              uz: 'Taxminiy çiziqli şkala (rasmiy MTT/Rasch kalibrlaş emas); Yazma va Konuşma özini baholaş asosida hisoblangan. Yunus Emre Enstitüsü rasmiy TYS sertifikatini almaştirmaydi (2026-11-23 yöriqnoma çegaralari asosida).',
              ru: 'Оценочный результат по линейной шкале (не официальная калибровка MTT/Rasch); Yazma и Konuşma рассчитаны на основе самооценки. Не заменяет официальный сертификат TYS (Yunus Emre Enstitüsü, 2026-11-23).',
              en: 'Estimated linear scale (not official MTT/Rasch calibration); Yazma and Konuşma are self-assessed. Does not replace an official Yunus Emre Enstitüsü TYS certificate.',
            ),
            style: Theme.of(context).textTheme.bodySmall?.copyWith(
              color: c.slatefine,
              fontSize: 11.5,
              height: 1.35,
            ),
          ),
        ],
      ),
    );
  }
}

class TurkishVocabBankWidget extends StatefulWidget {
  const TurkishVocabBankWidget({
    super.key,
    required this.bank,
    required this.isRu,
    this.localeCode,
  });

  final TurkishVocabBank bank;
  final bool isRu;
  final String? localeCode;

  @override
  State<TurkishVocabBankWidget> createState() => _TurkishVocabBankWidgetState();
}

class _TurkishVocabBankWidgetState extends State<TurkishVocabBankWidget> {
  final TextEditingController _searchController = TextEditingController();
  AudioPlayer? _player;
  String _query = '';
  bool _playing = false;
  String? _audioNotice;

  @override
  void dispose() {
    unawaited(_player?.dispose());
    _searchController.dispose();
    super.dispose();
  }

  Future<void> _toggleListAudio() async {
    final resolved = resolveTurkishMediaSource(widget.bank.audioSrc);
    if (resolved == null) return;
    if (_playing) {
      await _player?.stop();
      if (mounted) setState(() => _playing = false);
      return;
    }
    try {
      _player ??= AudioPlayer();
      setState(() {
        _playing = true;
        _audioNotice = null;
      });
      if (resolved.isRemote) {
        await _player!.setUrl(resolved.remoteUrl!);
      } else {
        await _player!.setAsset(resolved.assetPath!);
      }
      await _player!.play();
    } catch (_) {
      if (mounted) {
        final s = _resolveTurkishStrings(
          context,
          widget.isRu,
          widget.localeCode,
        );
        setState(() {
          _audioNotice = s.pick(
            uz: 'Bu audio internet orqali yuklanadi.',
            ru: 'Это аудио загружается через интернет.',
            en: 'This audio streams over the internet.',
          );
        });
      }
    } finally {
      if (mounted) setState(() => _playing = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = AppSemanticColors.of(context);
    final s = _resolveTurkishStrings(context, widget.isRu, widget.localeCode);
    final isRu = s.isRu;
    final norm = normalizeTurkishTextAnswer(_query);
    final filtered = norm.isEmpty
        ? widget.bank.items
        : widget.bank.items
              .where((item) {
                final trFields = normalizeTurkishTextAnswer(
                  [item.lemma, item.pos, item.topic, item.exampleTr].join(' '),
                );
                if (trFields.contains(norm)) return true;
                final otherFields = [item.uz, item.ru].join(' ').toLowerCase();
                return otherFields.contains(norm);
              })
              .toList(growable: false);

    final grouped = <String, List<TurkishVocabBankItem>>{};
    for (final item in filtered) {
      final topic = item.topic.isNotEmpty
          ? item.topic
          : s.pick(
              uz: 'Asosiy luğat',
              ru: 'Основная лексика',
              en: 'Core vocabulary',
            );
      grouped.putIfAbsent(topic, () => <TurkishVocabBankItem>[]).add(item);
    }

    return AppCard(
      key: const Key('turkish_vocab_bank_widget'),
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Wrap(
            spacing: 8,
            runSpacing: 8,
            alignment: WrapAlignment.spaceBetween,
            crossAxisAlignment: WrapCrossAlignment.center,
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
                      color: c.warningSoft,
                      borderRadius: BorderRadius.circular(999),
                    ),
                    child: Text(
                      s.pick(
                        uz: 'Luğat banki',
                        ru: 'Словарный банк',
                        en: 'Vocabulary bank',
                      ),
                      style: Theme.of(context).textTheme.labelSmall?.copyWith(
                        color: c.warningText,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                  ),
                  Text(
                    '${filtered.length} / ${widget.bank.items.length}',
                    key: const Key('turkish_vocab_count'),
                    style: AppTypography.mono(
                      fontSize: 12,
                      color: c.slatefine,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ],
              ),
              if (widget.bank.audioSrc != null)
                OutlinedButton.icon(
                  onPressed: _toggleListAudio,
                  icon: Icon(
                    _playing ? Icons.stop_rounded : Icons.volume_up_rounded,
                    size: 16,
                  ),
                  label: Text(
                    _playing
                        ? s.pick(uz: 'Töxtatiş', ru: 'Остановить', en: 'Stop')
                        : s.pick(
                            uz: 'Barça sözlar',
                            ru: 'Слушать список',
                            en: 'Listen to list',
                          ),
                  ),
                ),
            ],
          ),
          if (_audioNotice != null) ...[
            const SizedBox(height: 8),
            Text(
              _audioNotice!,
              key: const Key('turkish_vocab_audio_notice'),
              style: Theme.of(context).textTheme.bodySmall?.copyWith(
                color: c.warning,
                fontWeight: FontWeight.w700,
              ),
            ),
          ],
          const SizedBox(height: 12),
          TextField(
            key: const Key('turkish_vocab_search_input'),
            controller: _searchController,
            onChanged: (val) => setState(() => _query = val),
            decoration: InputDecoration(
              prefixIcon: const Icon(Icons.search_rounded, size: 18),
              hintText: s.pick(
                uz: 'Söz, tarjima yoki mavzu böyiça qidiriş…',
                ru: 'Поиск по слову, переводу или теме…',
                en: 'Search by word, translation, or topic…',
              ),
              filled: true,
              fillColor: c.subtle,
              contentPadding: const EdgeInsets.symmetric(
                horizontal: 12,
                vertical: 10,
              ),
              border: OutlineInputBorder(
                borderRadius: BorderRadius.circular(12),
                borderSide: BorderSide(color: c.hairline),
              ),
              enabledBorder: OutlineInputBorder(
                borderRadius: BorderRadius.circular(12),
                borderSide: BorderSide(color: c.hairline),
              ),
            ),
          ),
          const SizedBox(height: 12),
          if (grouped.isEmpty)
            Text(
              s.pick(
                uz: 'Mos sözlar topilmadi.',
                ru: 'Подходящие слова не найдены.',
                en: 'No matching words found.',
              ),
              style: Theme.of(context).textTheme.bodySmall?.copyWith(
                color: c.slatefine,
              ),
            )
          else
            ...grouped.entries.map(
              (entry) => Padding(
                padding: const EdgeInsets.only(bottom: 12),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Text(
                      '${entry.key} (${entry.value.length})',
                      style: Theme.of(context).textTheme.labelMedium?.copyWith(
                        color: c.brand,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    const SizedBox(height: 6),
                    ...entry.value.map(
                      (item) => Container(
                        margin: const EdgeInsets.only(bottom: 8),
                        padding: const EdgeInsets.all(10),
                        decoration: BoxDecoration(
                          color: c.paper,
                          borderRadius: BorderRadius.circular(12),
                          border: Border.all(color: c.hairline),
                        ),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Wrap(
                              spacing: 8,
                              runSpacing: 4,
                              crossAxisAlignment: WrapCrossAlignment.center,
                              children: [
                                Text(
                                  item.lemma,
                                  style: Theme.of(context).textTheme.bodyMedium
                                      ?.copyWith(
                                        fontWeight: FontWeight.w900,
                                        color: c.ink,
                                      ),
                                ),
                                Container(
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 7,
                                    vertical: 2,
                                  ),
                                  decoration: BoxDecoration(
                                    color: c.brand.withValues(alpha: 0.12),
                                    borderRadius: BorderRadius.circular(999),
                                  ),
                                  child: Text(
                                    item.pos,
                                    style: AppTypography.mono(
                                      fontSize: 11.5,
                                      color: c.brandStrong,
                                      fontWeight: FontWeight.w700,
                                    ),
                                  ),
                                ),
                              ],
                            ),
                            const SizedBox(height: 4),
                            Text(
                              isRu ? item.ru : item.uz,
                              style: Theme.of(context).textTheme.bodySmall
                                  ?.copyWith(
                                    fontWeight: FontWeight.w600,
                                    color: c.graphite,
                                  ),
                            ),
                            const SizedBox(height: 4),
                            Text(
                              '“${item.exampleTr}”',
                              style: Theme.of(context).textTheme.bodySmall
                                  ?.copyWith(
                                    fontStyle: FontStyle.italic,
                                    color: c.ink,
                                  ),
                            ),
                            Text(
                              isRu ? item.exampleRu : item.exampleUz,
                              style: Theme.of(context).textTheme.labelSmall
                                  ?.copyWith(color: c.slatefine),
                            ),
                          ],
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
}
