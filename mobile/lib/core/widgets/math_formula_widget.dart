import 'package:flutter/material.dart';
import 'package:flutter_math_fork/flutter_math.dart';

import '../theme/app_semantic_colors.dart';
import '../theme/app_typography.dart';
import 'learning_text_widget.dart';

/// Renders LaTeX / TeX formulas using [flutter_math_fork] with horizontal
/// scroll safety for narrow viewports (360dp @ 2.0x) and graceful text fallback
/// if an author supplies malformed TeX syntax.
class MathFormulaWidget extends StatelessWidget {
  final String latex;
  final bool display;
  final bool centered;
  final double fontSize;
  final Color? color;
  final String? semanticLabel;

  const MathFormulaWidget({
    super.key,
    required this.latex,
    this.display = true,
    this.centered = false,
    this.fontSize = 16,
    this.color,
    this.semanticLabel,
  });

  static String _readableFormulaLabel(String raw) {
    return raw
        .replaceAll(r'\times', ' × ')
        .replaceAll(r'\cdot', ' · ')
        .replaceAll(r'\div', ' ÷ ')
        .replaceAll(r'\pm', ' ± ')
        .replaceAll(r'\le', ' ≤ ')
        .replaceAll(r'\ge', ' ≥ ')
        .replaceAll(r'\neq', ' ≠ ')
        .replaceAll(r'\frac', '')
        .replaceAll(r'\sqrt', 'sqrt')
        .replaceAll('{', '(')
        .replaceAll('}', ')')
        .replaceAll(RegExp(r'\s+'), ' ')
        .trim();
  }

  @override
  Widget build(BuildContext context) {
    final c = AppSemanticColors.of(context);
    final effectiveColor = color ?? (c.isDark ? c.brandStrong : c.brand);
    final trimmed = latex.trim();
    if (trimmed.isEmpty) {
      return const SizedBox.shrink();
    }
    if (isCodeLikeContent(trimmed)) {
      return CodeBlockWidget(code: trimmed);
    }

    final mathWidget = Math.tex(
      trimmed,
      mathStyle: display ? MathStyle.display : MathStyle.text,
      textStyle: AppTypography.ui(
        fontSize: fontSize,
        fontWeight: FontWeight.w700,
        color: effectiveColor,
      ),
      onErrorFallback: (_) => Text(
        trimmed,
        softWrap: true,
        textAlign: centered ? TextAlign.center : TextAlign.start,
        style: AppTypography.mono(
          fontSize: fontSize - 1.5,
          fontWeight: FontWeight.w700,
          color: effectiveColor,
        ),
      ),
    );

    final scrollable = Semantics(
      container: true,
      label: semanticLabel ?? _readableFormulaLabel(trimmed),
      excludeSemantics: true,
      child: SingleChildScrollView(
        scrollDirection: Axis.horizontal,
        physics: const BouncingScrollPhysics(),
        child: mathWidget,
      ),
    );

    if (centered) {
      return Align(
        alignment: Alignment.center,
        child: scrollable,
      );
    }
    return scrollable;
  }
}
