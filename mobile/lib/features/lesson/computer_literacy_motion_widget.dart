import 'dart:async';
import 'dart:convert';

import 'package:flutter/material.dart';

import '../../core/l10n/app_strings.dart';
import '../../core/l10n/uzbek_alphabet.dart';
import '../../core/theme/app_semantic_colors.dart';
import '../../core/theme/app_typography.dart';
import '../../data/datasources/computer_literacy_motion.g.dart';

final List<Map<String, dynamic>> computerMotionSequences =
    ((normalizeUzbekJson(
              jsonDecode(computerLiteracyMotionJson) as Map,
              courseId: 'course_computer_literacy_01',
            )
            as Map)['sequences']
        as List)
        .map((item) => Map<String, dynamic>.from(item as Map))
        .toList(growable: false);

class ComputerLiteracyMotionWidget extends StatelessWidget {
  const ComputerLiteracyMotionWidget({required this.lessonId, super.key});

  final String lessonId;

  @override
  Widget build(BuildContext context) => Column(
    children: [
      for (final sequence in computerMotionSequences)
        if (sequence['lessonId'] == lessonId)
          _MotionSequence(key: ValueKey(sequence['id']), sequence: sequence),
    ],
  );
}

class _MotionSequence extends StatefulWidget {
  const _MotionSequence({required this.sequence, super.key});

  final Map<String, dynamic> sequence;

  @override
  State<_MotionSequence> createState() => _MotionSequenceState();
}

class _MotionSequenceState extends State<_MotionSequence> {
  int _stepIndex = 0;
  bool _playing = false;
  Timer? _timer;

  List<Map<String, dynamic>> get _steps => (widget.sequence['steps'] as List)
      .map((item) => Map<String, dynamic>.from(item as Map))
      .toList(growable: false);

  void _stop() {
    _timer?.cancel();
    _timer = null;
    _playing = false;
  }

  void _jump(int index) {
    setState(() {
      _stop();
      _stepIndex = index.clamp(0, _steps.length - 1);
    });
  }

  void _togglePlaying() {
    if (_playing) {
      setState(_stop);
      return;
    }
    setState(() {
      if (_stepIndex == _steps.length - 1) _stepIndex = 0;
      _playing = true;
    });
    _timer = Timer.periodic(const Duration(milliseconds: 2200), (_) {
      if (!mounted) return;
      setState(() {
        if (_stepIndex < _steps.length - 1) {
          _stepIndex++;
        } else {
          _stop();
        }
      });
    });
  }

  @override
  void dispose() {
    _stop();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final c = AppSemanticColors.of(context);
    final s = AppStrings.resolve(context);
    final sequence = widget.sequence;
    final id = sequence['id'] as String;
    final nodes = (sequence['nodes'] as List).cast<String>();
    final step = _steps[_stepIndex];
    final values = (step['values'] as List).cast<String>();
    final activeNode = step['activeNode'] as int;
    final reducedMotion =
        MediaQuery.of(context).disableAnimations ||
        MediaQuery.of(context).accessibleNavigation;
    final duration = reducedMotion
        ? Duration.zero
        : const Duration(milliseconds: 500);
    return Padding(
      padding: const EdgeInsets.only(top: 16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Divider(),
          Text(
            sequence['title'] as String,
            style: AppTypography.ui(
              fontSize: 16,
              fontWeight: FontWeight.w700,
              color: c.ink,
            ),
          ),
          const SizedBox(height: 10),
          ExcludeSemantics(
            child: SizedBox(
              height: 28,
              child: Stack(
                alignment: Alignment.center,
                children: [
                  Container(height: 2, color: c.hairline),
                  AnimatedAlign(
                    key: ValueKey('${id}_indicator'),
                    alignment: Alignment(
                      -1 + 2 * activeNode / (nodes.length - 1),
                      0,
                    ),
                    duration: duration,
                    curve: Curves.easeInOut,
                    child: Container(
                      width: 18,
                      height: 18,
                      decoration: BoxDecoration(
                        color: c.brand,
                        shape: BoxShape.circle,
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
          for (final (index, node) in nodes.indexed)
            Container(
              width: double.infinity,
              margin: const EdgeInsets.only(bottom: 6),
              padding: const EdgeInsets.all(10),
              decoration: BoxDecoration(
                color: index == activeNode ? c.brandSoft : c.subtle,
                border: BorderDirectional(
                  start: BorderSide(
                    width: 2,
                    color: index == activeNode ? c.brand : c.hairline,
                  ),
                ),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    node,
                    style: AppTypography.ui(
                      fontSize: 13,
                      fontWeight: FontWeight.w700,
                      color: c.ink,
                    ),
                  ),
                  Text(
                    values[index],
                    style: AppTypography.ui(fontSize: 12, color: c.slatefine),
                  ),
                ],
              ),
            ),
          Semantics(
            liveRegion: true,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  '${_stepIndex + 1}/${_steps.length}. ${step['title']}',
                  key: ValueKey('${id}_step'),
                  style: AppTypography.ui(
                    fontSize: 14,
                    fontWeight: FontWeight.w700,
                    color: c.ink,
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  step['detail'] as String,
                  style: AppTypography.ui(
                    fontSize: 13,
                    color: c.slatefine,
                    height: 1.45,
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 8),
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [
              OutlinedButton.icon(
                onPressed: _stepIndex == 0 ? null : () => _jump(_stepIndex - 1),
                icon: const Icon(Icons.chevron_left),
                label: Text(
                  s.pick(
                    uz: 'Oldingi bosqiç',
                    ru: 'Предыдущий шаг',
                    en: 'Previous step',
                  ),
                ),
              ),
              OutlinedButton.icon(
                key: ValueKey('${id}_play'),
                onPressed: reducedMotion ? null : _togglePlaying,
                icon: Icon(_playing ? Icons.pause : Icons.play_arrow),
                label: Text(
                  reducedMotion
                      ? s.pick(
                          uz: 'Qadamlarni qölda köring',
                          ru: 'Листайте шаги вручную',
                          en: 'Browse steps manually',
                        )
                      : _playing
                      ? s.pick(uz: 'Töxtatiş', ru: 'Пауза', en: 'Pause')
                      : s.pick(uz: 'Ijro etiş', ru: 'Запустить', en: 'Play'),
                ),
              ),
              OutlinedButton.icon(
                key: ValueKey('${id}_next'),
                onPressed: _stepIndex == _steps.length - 1
                    ? null
                    : () => _jump(_stepIndex + 1),
                icon: const Icon(Icons.chevron_right),
                label: Text(
                  s.pick(
                    uz: 'Keyingi bosqiç',
                    ru: 'Следующий шаг',
                    en: 'Next step',
                  ),
                ),
              ),
              OutlinedButton.icon(
                key: ValueKey('${id}_reset'),
                onPressed: () => _jump(0),
                icon: const Icon(Icons.replay),
                label: Text(
                  s.pick(uz: 'Boşidan', ru: 'Сначала', en: 'Restart'),
                ),
              ),
            ],
          ),
          ExpansionTile(
            tilePadding: EdgeInsets.zero,
            title: Text(
              s.pick(
                uz: 'Barça bosqiçlarni öqiş',
                ru: 'Читать все шаги',
                en: 'Read all steps',
              ),
              style: AppTypography.ui(fontSize: 13, color: c.brandStrong),
            ),
            children: [
              for (final (index, item) in _steps.indexed)
                Padding(
                  padding: const EdgeInsets.only(bottom: 8),
                  child: Text(
                    '${index + 1}. ${item['title']}. ${item['detail']}',
                    style: AppTypography.ui(
                      fontSize: 13,
                      color: c.slatefine,
                      height: 1.45,
                    ),
                  ),
                ),
            ],
          ),
        ],
      ),
    );
  }
}
