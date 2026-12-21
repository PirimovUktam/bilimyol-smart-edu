import 'package:flutter/material.dart';

import '../../core/theme/app_semantic_colors.dart';
import '../../core/theme/app_typography.dart';
import '../../domain/entities/lesson.dart';
import 'computer_literacy_motion_widget.dart';

class ComputerLiteracyVisualWidget extends StatefulWidget {
  const ComputerLiteracyVisualWidget({
    required this.visual,
    this.lessonId,
    super.key,
  });

  final ComputerLessonVisual visual;
  final String? lessonId;

  @override
  State<ComputerLiteracyVisualWidget> createState() =>
      _ComputerLiteracyVisualWidgetState();
}

class _ComputerLiteracyVisualWidgetState
    extends State<ComputerLiteracyVisualWidget> {
  int _selected = 0;

  @override
  void didUpdateWidget(covariant ComputerLiteracyVisualWidget oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.visual.title != widget.visual.title) _selected = 0;
  }

  @override
  Widget build(BuildContext context) {
    final c = AppSemanticColors.of(context);
    final visual = widget.visual;
    final isInteractive = !const {
      'flow',
      'hierarchy',
      'spreadsheet',
    }.contains(visual.kind);
    final visualContent = visual.kind == 'flow'
        ? _buildFlow(visual.labels, c)
        : visual.kind == 'hierarchy'
        ? _buildHierarchy(visual.labels, c)
        : visual.kind == 'spreadsheet'
        ? _buildSheet(visual.labels, c)
        : _buildChoices(visual.labels, c);
    final altText = visual.altText.trim();
    final accessibleVisual = altText.isEmpty
        ? visualContent
        : Semantics(
            key: const ValueKey('computer_literacy_visual_semantics'),
            container: true,
            label: altText,
            image: !isInteractive,
            excludeSemantics: !isInteractive,
            explicitChildNodes: isInteractive,
            child: visualContent,
          );
    return Card(
      color: c.paper,
      elevation: 0,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(16),
        side: BorderSide(color: c.hairline),
      ),
      child: SingleChildScrollView(
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                visual.title,
                style: AppTypography.ui(
                  fontSize: 16,
                  fontWeight: FontWeight.w800,
                  color: c.ink,
                ),
              ),
              const SizedBox(height: 12),
              accessibleVisual,
              const SizedBox(height: 10),
              Semantics(
                liveRegion: true,
                child: Text(
                  visual.caption,
                  style: AppTypography.ui(
                    fontSize: 13,
                    height: 1.45,
                    color: c.slatefine,
                  ),
                ),
              ),
              if (widget.lessonId != null)
                ComputerLiteracyMotionWidget(lessonId: widget.lessonId!),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildFlow(List<String> labels, AppSemanticColors c) => Column(
    children: [
      for (var i = 0; i < labels.length; i++) ...[
        Container(
          width: double.infinity,
          constraints: const BoxConstraints(minHeight: 48),
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
          decoration: BoxDecoration(
            color: c.subtle,
            borderRadius: BorderRadius.circular(12),
          ),
          child: Row(
            children: [
              CircleAvatar(
                radius: 13,
                backgroundColor: c.brand,
                child: Text(
                  '${i + 1}',
                  style: AppTypography.ui(
                    fontSize: 12,
                    fontWeight: FontWeight.w800,
                    color: c.paper,
                  ),
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Text(
                  labels[i],
                  style: AppTypography.ui(
                    fontSize: 13,
                    fontWeight: FontWeight.w700,
                    color: c.ink,
                  ),
                ),
              ),
            ],
          ),
        ),
        if (i < labels.length - 1)
          Icon(Icons.south_rounded, color: c.brand, size: 20),
      ],
    ],
  );

  Widget _buildHierarchy(List<String> labels, AppSemanticColors c) => Column(
    children: [
      for (var i = 0; i < labels.length; i++)
        Padding(
          padding: EdgeInsetsDirectional.only(
            start: (i.clamp(0, 3) * 12).toDouble(),
            bottom: 6,
          ),
          child: Container(
            width: double.infinity,
            constraints: const BoxConstraints(minHeight: 44),
            padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 8),
            decoration: BoxDecoration(
              color: c.subtle,
              borderRadius: BorderRadius.circular(10),
            ),
            child: Row(
              children: [
                Icon(Icons.folder_outlined, color: c.brand, size: 18),
                const SizedBox(width: 8),
                Expanded(
                  child: Text(
                    labels[i],
                    style: AppTypography.ui(
                      fontSize: 13,
                      fontWeight: FontWeight.w700,
                      color: c.ink,
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
    ],
  );

  Widget _buildSheet(List<String> labels, AppSemanticColors c) => Column(
    children: [
      for (var i = 0; i < labels.length; i++)
        Container(
          width: double.infinity,
          padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 8),
          decoration: BoxDecoration(
            border: Border(bottom: BorderSide(color: c.hairline)),
          ),
          child: Row(
            children: [
              SizedBox(
                width: 28,
                child: Text(
                  String.fromCharCode(65 + i),
                  style: AppTypography.mono(fontSize: 11, color: c.slatefine),
                ),
              ),
              Expanded(
                child: Text(
                  labels[i],
                  style: AppTypography.ui(fontSize: 13, color: c.ink),
                ),
              ),
              Text(
                '${i + 1}',
                style: AppTypography.mono(fontSize: 11, color: c.slatefine),
              ),
            ],
          ),
        ),
    ],
  );

  Widget _buildChoices(List<String> labels, AppSemanticColors c) => Column(
    children: [
      for (var i = 0; i < labels.length; i++)
        Padding(
          padding: const EdgeInsets.only(bottom: 7),
          child: OutlinedButton(
            key: ValueKey('computer_visual_item_$i'),
            onPressed: () => setState(() => _selected = i),
            style: OutlinedButton.styleFrom(
              minimumSize: const Size.fromHeight(48),
              alignment: AlignmentDirectional.centerStart,
              backgroundColor: _selected == i ? c.brandSoft : c.subtle,
              side: BorderSide(color: _selected == i ? c.brand : c.hairline),
              shape: RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(12),
              ),
              padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
            ),
            child: Row(
              children: [
                Icon(
                  widget.visual.kind == 'keyboard'
                      ? Icons.keyboard_alt_outlined
                      : Icons.memory_rounded,
                  color: c.brand,
                  size: 18,
                ),
                const SizedBox(width: 9),
                Expanded(
                  child: Text(
                    labels[i],
                    style: AppTypography.ui(
                      fontSize: 13,
                      fontWeight: FontWeight.w700,
                      color: c.ink,
                    ),
                  ),
                ),
                if (_selected == i)
                  Icon(
                    Icons.check_circle_rounded,
                    color: c.successText,
                    size: 18,
                  ),
              ],
            ),
          ),
        ),
      if (labels.isNotEmpty)
        Semantics(
          liveRegion: true,
          child: Text(
            'Tanlandi: ${labels[_selected.clamp(0, labels.length - 1)]}',
            style: AppTypography.ui(fontSize: 12, color: c.slatefine),
          ),
        ),
    ],
  );
}
