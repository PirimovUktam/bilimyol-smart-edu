import 'dart:async';

import 'package:flutter/material.dart';
import 'package:just_audio/just_audio.dart';

import '../../core/media/turkish_media_source.dart';
import '../../core/speech/turkish_speech_engine.dart';
import '../../core/theme/app_semantic_colors.dart';
import '../../core/widgets/app_card.dart';
import '../../domain/assessment/tys_scoring.dart';
import '../../domain/entities/lesson.dart';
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
    this.speechEngine,
  });

  final TurkishSpeakingActivity activity;
  final bool isRu;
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
    final isRu = widget.isRu;
    final agreed = await showDialog<bool>(
      context: context,
      builder: (dialogCtx) => AlertDialog(
        key: const Key('turkish_stt_cloud_consent_dialog'),
        title: Text(
          isRu
              ? 'Облачное распознавание речи'
              : 'Bulutli nutqni aniqlash roziligi',
        ),
        content: Text(
          isRu
              ? 'Локальное распознавание (on-device) tr-TR на этом устройстве недоступно. Системный сервис речи (Google / Apple) может обработать голосовой поток в облаке. BilimYo‘l не записывает, не загружает и не хранит ваши аудиозаписи. Разрешить только для этого сеанса?'
              : 'Ushbu qurilmada tr-TR uchun qurilma içi (on-device) aniqlash mavjud emas. Tizim nutq xizmati (Google / Apple) ovoz oqimini bulutda qayta işlaşi mumkin. BilimYöl audio yozuvlaringizni yuklamaydi va saqlamaydi. Faqat şu seans uçun ruxsat berasizmi?',
        ),
        actions: [
          TextButton(
            key: const Key('turkish_stt_consent_decline'),
            onPressed: () => Navigator.of(dialogCtx).pop(false),
            child: Text(
              isRu
                  ? 'Нет, потренируюсь текстом'
                  : 'Yöq, matn bilan maşq qilaman',
            ),
          ),
          FilledButton(
            key: const Key('turkish_stt_consent_accept'),
            onPressed: () => Navigator.of(dialogCtx).pop(true),
            child: Text(
              isRu
                  ? 'Согласен (только этот сеанс)'
                  : 'Roziman (faqat şu seans)',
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
        setState(() {
          _isListening = false;
          _speechError = widget.isRu
              ? 'Микрофон недоступен. Повторите вслух и введите ответ ниже.'
              : 'Mikrofon ulanmadi. Ovoz çiqarib takrorlang va javobni pastda yozib tekşiring.';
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
        setState(() {
          _audioNotice = widget.isRu
              ? 'Это аудио загружается через интернет.'
              : 'Bu audio internet orqali yuklanadi.';
        });
      }
    } finally {
      if (mounted) setState(() => _playing = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = AppSemanticColors.of(context);
    final a = widget.activity;
    final overlap = computeTurkishKeywordOverlap(_controller.text, [
      a.targetPhrase,
      ...a.modelReplies,
    ]);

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
                      widget.isRu
                          ? 'На этом устройстве распознавание речи недоступно: повторите вслух и запишите ответ ниже (проверка совпадения ключевых слов, не оценка произношения).'
                          : 'Bu qurilmada nutqni aniqlash mavjud emas: ovoz çiqarib takrorlang va javobni yozib tekşiring (kalit sözlar mosligi, talaffuz bahosi emas).',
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
                          ? (widget.isRu
                                ? 'Распознавание на устройстве (on-device) · аудио не загружается и не сохраняется · проверка совпадения ключевых слов (не оценка произношения).'
                                : 'Qurilma içi (on-device) aniqlash · audio yuklanmaydi va saqlanmaydi · kalit sözlar mosligi maşqi (akustik talaffuz bahosi emas).')
                          : (widget.isRu
                                ? 'Облачное STT только с вашего согласия · BilimYo‘l не сохраняет аудио · проверка ключевых слов (не оценка произношения).'
                                : 'Bulutli STT faqat roziligingiz bilan · BilimYöl audio saqlamaydi · kalit sözlar mosligi (akustik talaffuz bahosi emas).'),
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
                          ? (widget.isRu
                                ? 'Остановить запись'
                                : 'Tinglaşni töxtatiş')
                          : (widget.isRu
                                ? 'Говорить по-турецки (tr-TR)'
                                : 'Turkça gapiriş (tr-TR)'),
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
                    hintText: widget.isRu
                        ? 'Произнесите вслух или запишите ответ по-турецки…'
                        : 'Ovoz çiqarib ayting yoki turkça javobingizni yozing…',
                    border: const OutlineInputBorder(),
                    isDense: true,
                  ),
                ),
                if (overlap != null) ...[
                  const SizedBox(height: 8),
                  Text(
                    _fromSpeech
                        ? (widget.isRu
                              ? 'Совпадение ключевых слов в распознанном тексте: ${overlap.score}% — это не акустическая оценка произношения'
                              : 'Tanilgan matndagi kalit sözlar mosligi: ${overlap.score}% — bu akustik talaffuz bahosi emas')
                        : (widget.isRu
                              ? 'Совпадение ключевых слов в тексте: ${overlap.score}% — это не акустическая оценка произношения'
                              : 'Yozilgan javobdagi kalit sözlar mosligi: ${overlap.score}% — bu akustik talaffuz bahosi emas'),
                    style: Theme.of(context).textTheme.bodySmall?.copyWith(
                      color: c.successText,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  if (overlap.missingWords.isNotEmpty) ...[
                    const SizedBox(height: 4),
                    Text(
                      '${widget.isRu ? 'Попробуйте также включить' : 'Yana qöşib ayting'}: ${overlap.missingWords.take(4).join(', ')}',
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

class TurkishEditorialBadgeWidget extends StatelessWidget {
  const TurkishEditorialBadgeWidget({
    super.key,
    required this.editorial,
    required this.isRu,
  });

  final TurkishEditorialStatus? editorial;
  final bool isRu;

  @override
  Widget build(BuildContext context) {
    final approved = editorial?.isHumanApproved == true;
    final color = approved ? const Color(0xFF059669) : const Color(0xFFD97706);
    final label = approved
        ? (isRu ? 'Одобрено экспертом ✓' : 'Ekspert tasdiqlagan ✓')
        : (isRu
            ? 'AI-проверка ✓ · Ожидает эксперта'
            : 'AI tekshiruvi ✓ · Ekspert tekshiruvi kutilmoqda');

    return Container(
      key: const Key('turkish_editorial_badge'),
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
      decoration: BoxDecoration(
        color: color.withValues(alpha: 0.12),
        borderRadius: BorderRadius.circular(999),
        border: Border.all(color: color.withValues(alpha: 0.35)),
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
  });

  final String cefrLevel;
  final int correctCount;
  final int totalCount;
  final List<({String domain, int passed, int total})> domainStats;
  final bool isRu;

  @override
  Widget build(BuildContext context) {
    final c = AppSemanticColors.of(context);
    final pct = totalCount > 0 ? ((correctCount / totalCount) * 100).round() : 0;
    final passed = totalCount > 0 && correctCount >= (totalCount * 0.8).ceil();

    return AppCard(
      key: const Key('turkish_level_exit_summary'),
      padding: const EdgeInsets.all(16),
      borderColor: const Color(0xFF059669).withValues(alpha: 0.35),
      backgroundColor: const Color(0xFF059669).withValues(
        alpha: c.isDark ? 0.12 : 0.05,
      ),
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
                'CEFR $cefrLevel · ${isRu ? 'Итог этапа' : 'Daraja sinovi'}',
                style: Theme.of(context).textTheme.titleSmall?.copyWith(
                  color: const Color(0xFF059669),
                  fontWeight: FontWeight.w800,
                ),
              ),
              Text(
                '$correctCount/$totalCount ($pct%)',
                style: Theme.of(context).textTheme.titleSmall?.copyWith(
                  fontFamily: 'monospace',
                  fontWeight: FontWeight.w900,
                  color: c.ink,
                ),
              ),
            ],
          ),
          const SizedBox(height: 8),
          Text(
            passed
                ? (isRu
                    ? 'Порог ≥ 80% выполнен — этап CEFR $cefrLevel пройден!'
                    : '≥ 80% talabi bajarildi — CEFR $cefrLevel bosqichi yakunlandi!')
                : (isRu
                    ? 'Для завершения этапа CEFR $cefrLevel необходимо набрать не менее 80%.'
                    : 'CEFR $cefrLevel bosqichini yakunlash uchun kamida 80% natija talab qilinadi.'),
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
                      ),
                    ),
                    const SizedBox(width: 8),
                    Text(
                      '${stat.passed}/${stat.total}',
                      style: Theme.of(context).textTheme.bodySmall?.copyWith(
                        fontFamily: 'monospace',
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
            isRu
                ? 'Это внутренняя проверка этапа BilimYo‘l (не оценка сертификата TYS).'
                : 'Bu BilimYo‘l ichki bosqich tekshiruvi bo‘lib, TYS sertifikat darajasini anglatmaydi.',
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
  });

  final TysResult result;
  final bool isRu;

  @override
  Widget build(BuildContext context) {
    final c = AppSemanticColors.of(context);
    final totalStr = formatTysScore(result.total);
    final isFail =
        result.band == TysBand.belowMinimum || result.band == TysBand.belowB2;
    final headerColor = isFail ? const Color(0xFFE11D48) : const Color(0xFF4F46E5);

    final bandLabel = switch (result.band) {
      TysBand.c1 => 'TYS · C1 (taxminiy)',
      TysBand.b2 => 'TYS · B2 (taxminiy)',
      TysBand.belowMinimum =>
        isRu ? 'TYS · Минимум не выполнен' : 'TYS · Minimal baraj bajarilmadi',
      TysBand.belowB2 => isRu ? 'TYS · Ниже B2' : 'TYS · B2 dan past',
    };

    final failedNames = result.failedMinimums.map((s) => s.name).join(', ');
    final summary = switch (result.band) {
      TysBand.c1 => isRu
          ? 'Ориентировочный уровень TYS C1 ($totalStr/100 · все 4 минимальных порога выполнены)'
          : 'TYS C1 taxminiy daraja ($totalStr/100 · barcha 4 bo‘lim minimumi bajarildi)',
      TysBand.b2 => isRu
          ? 'Ориентировочный уровень TYS B2 ($totalStr/100 · все 4 минимальных порога выполнены)'
          : 'TYS B2 taxminiy daraja ($totalStr/100 · barcha 4 bo‘lim minimumi bajarildi)',
      TysBand.belowMinimum => isRu
          ? 'Уровень TYS не присваивается: не выполнен минимальный порог ($failedNames), независимо от суммы $totalStr/100.'
          : 'TYS darajasi berilmaydi: umumiy $totalStr/100 ballga qaramasdan minimal bo‘lim chegarasi bajarilmadi ($failedNames).',
      TysBand.belowB2 => isRu
          ? 'Ниже порога TYS B2 ($totalStr/100 < 46) — укрепите слабые навыки.'
          : 'TYS B2 chegarasidan past ($totalStr/100 < 46) — zaif ko‘nikmalarni mustahkamlang.',
    };

    final rows = <(TysSectionKey, String, double, int, bool)>[
      (
        TysSectionKey.reading,
        isRu ? 'Чтение (Okuma)' : 'Okuma',
        result.sectionScores.reading,
        TysOfficialRules.readingMinPoints.toInt(),
        false,
      ),
      (
        TysSectionKey.listening,
        isRu ? 'Аудирование (Dinleme)' : 'Dinleme',
        result.sectionScores.listening,
        TysOfficialRules.listeningMinPoints.toInt(),
        false,
      ),
      (
        TysSectionKey.writing,
        isRu ? 'Письмо (Yazma)' : 'Yazma',
        result.sectionScores.writing,
        TysOfficialRules.writingMinPoints.toInt(),
        true,
      ),
      (
        TysSectionKey.speaking,
        isRu ? 'Говорение (Konuşma)' : 'Konuşma',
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
                style: Theme.of(context).textTheme.titleSmall?.copyWith(
                  fontFamily: 'monospace',
                  fontWeight: FontWeight.w900,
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
                          ? const Color(0xFFE11D48).withValues(alpha: 0.5)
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
                              '${isRu ? 'мин.' : 'min'} $minVal${selfAssessed ? (isRu ? ' · самооценка' : ' · o‘zini baholash') : ''}',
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
                        style: Theme.of(context).textTheme.bodySmall?.copyWith(
                          fontFamily: 'monospace',
                          fontWeight: FontWeight.w900,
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
            isRu
                ? 'Оценочный результат по линейной шкале (не официальная калибровка MTT/Rasch); Yazma и Konuşma рассчитаны на основе самооценки. Не заменяет официальный сертификат TYS (Yunus Emre Enstitüsü, 2026-11-23).'
                : 'Taxminiy chiziqli shkala (rasmiy MTT/Rasch kalibrlash emas); Yazma va Konuşma o‘zini baholash asosida hisoblangan. Yunus Emre Enstitüsü rasmiy TYS sertifikatini almashtirmaydi (2026-11-23 yo‘riqnoma chegaralari asosida).',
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
  });

  final TurkishVocabBank bank;
  final bool isRu;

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
        setState(() {
          _audioNotice = widget.isRu
              ? 'Это аудио загружается через интернет.'
              : 'Bu audio internet orqali yuklanadi.';
        });
      }
    } finally {
      if (mounted) setState(() => _playing = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = AppSemanticColors.of(context);
    final isRu = widget.isRu;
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
          : (isRu ? 'Основная лексика' : 'Asosiy lug‘at');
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
                      color: const Color(0xFFD97706).withValues(alpha: 0.14),
                      borderRadius: BorderRadius.circular(999),
                    ),
                    child: Text(
                      isRu ? 'Словарный банк' : 'Lug‘at banki',
                      style: Theme.of(context).textTheme.labelSmall?.copyWith(
                        color: const Color(0xFFB45309),
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                  ),
                  Text(
                    '${filtered.length} / ${widget.bank.items.length}',
                    key: const Key('turkish_vocab_count'),
                    style: Theme.of(context).textTheme.labelSmall?.copyWith(
                      fontFamily: 'monospace',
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
                        ? (isRu ? 'Остановить' : 'To‘xtatish')
                        : (isRu ? 'Слушать список' : 'Barcha so‘zlar'),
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
              hintText: isRu
                  ? 'Поиск по слову, переводу или теме…'
                  : 'So‘z, tarjima yoki mavzu bo‘yicha qidirish…',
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
              isRu ? 'Подходящие слова не найдены.' : 'Mos so‘zlar topilmadi.',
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
                                    style: Theme.of(context)
                                        .textTheme
                                        .labelSmall
                                        ?.copyWith(
                                          fontFamily: 'monospace',
                                          color: c.brand,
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
