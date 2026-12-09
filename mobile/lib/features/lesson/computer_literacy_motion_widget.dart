import 'dart:async';
import 'dart:convert';

import 'package:flutter/material.dart';

import '../../core/theme/app_semantic_colors.dart';
import '../../core/theme/app_typography.dart';
import '../../data/datasources/computer_literacy_motion.g.dart';

final List<Map<String, dynamic>> computerMotionSequences =
    ((jsonDecode(computerLiteracyMotionJson) as Map)['sequences'] as List)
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
                label: const Text('Oldingi bosqich'),
              ),
              OutlinedButton.icon(
                key: ValueKey('${id}_play'),
                onPressed: reducedMotion ? null : _togglePlaying,
                icon: Icon(_playing ? Icons.pause : Icons.play_arrow),
                label: Text(
                  reducedMotion
                      ? 'Qadamlarni qo‘lda ko‘ring'
                      : _playing
                      ? 'To‘xtatish'
                      : 'Ijro etish',
                ),
              ),
              OutlinedButton.icon(
                key: ValueKey('${id}_next'),
                onPressed: _stepIndex == _steps.length - 1
                    ? null
                    : () => _jump(_stepIndex + 1),
                icon: const Icon(Icons.chevron_right),
                label: const Text('Keyingi bosqich'),
              ),
              OutlinedButton.icon(
                key: ValueKey('${id}_reset'),
                onPressed: () => _jump(0),
                icon: const Icon(Icons.replay),
                label: const Text('Boshidan'),
              ),
            ],
          ),
          ExpansionTile(
            tilePadding: EdgeInsets.zero,
            title: Text(
              'Barcha bosqichlarni o‘qish',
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
