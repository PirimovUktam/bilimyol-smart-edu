import 'package:flutter/material.dart';
import 'package:flutter_math_fork/flutter_math.dart';

import '../theme/app_semantic_colors.dart';
import '../theme/app_typography.dart';

enum MathSegmentKind { text, inlineMath, blockMath }

class MathTextSegment {
  final MathSegmentKind kind;
  final String value;
  final String raw;

  const MathTextSegment(this.kind, this.value, [String? raw])
    : raw = raw ?? value;
}

/// Reads a balanced `{...}` group starting at [start]. Returns index AFTER `}`,
/// or `-1` if unbalanced.
int _readBalancedGroup(String s, int start, {String open = '{', String close = '}'}) {
  if (start >= s.length || s[start] != open) return -1;
  var depth = 0;
  for (var i = start; i < s.length; i++) {
    final ch = s[i];
    if (ch == r'\' && i + 1 < s.length) {
      i++;
      continue;
    }
    if (ch == open) {
      depth++;
    } else if (ch == close) {
      depth--;
      if (depth == 0) return i + 1;
    }
  }
  return -1;
}

/// Attempts to read a standalone `\frac{...}{...}` or `\sqrt[...]{...}` / `\sqrt{...}`
/// expression starting at [start]. Returns end index (exclusive) or `-1`.
int _matchStandaloneLatexCommand(String s, int start) {
  if (s.startsWith(r'\frac', start)) {
    var pos = start + 5;
    while (pos < s.length && s[pos] == ' ') {
      pos++;
    }
    final numEnd = _readBalancedGroup(s, pos);
    if (numEnd == -1) return -1;
    pos = numEnd;
    while (pos < s.length && s[pos] == ' ') {
      pos++;
    }
    final denEnd = _readBalancedGroup(s, pos);
    return denEnd;
  }
  if (s.startsWith(r'\sqrt', start)) {
    var pos = start + 5;
    while (pos < s.length && s[pos] == ' ') {
      pos++;
    }
    if (pos < s.length && s[pos] == '[') {
      final optEnd = _readBalancedGroup(s, pos, open: '[', close: ']');
      if (optEnd == -1) return -1;
      pos = optEnd;
      while (pos < s.length && s[pos] == ' ') {
        pos++;
      }
    }
    return _readBalancedGroup(s, pos);
  }
  return -1;
}

String _stripOuterDelimiters(String input) {
  final trimmed = input.trim();
  if (trimmed.startsWith(r'$$') && trimmed.endsWith(r'$$') && trimmed.length > 4) {
    return trimmed.substring(2, trimmed.length - 2).trim();
  }
  if (trimmed.startsWith(r'$') && trimmed.endsWith(r'$') && trimmed.length > 2) {
    return trimmed.substring(1, trimmed.length - 1).trim();
  }
  return trimmed;
}

/// Splits [input] into plain text, inline `$...$` math, display `$$...$$` math,
/// and standalone `\frac`/`\sqrt` expressions.
List<MathTextSegment> parseMathTextSegments(
  String input, {
  bool displayOnly = false,
}) {
  if (input.isEmpty) return const [];
  if (displayOnly) {
    final cleaned = _stripOuterDelimiters(input);
    if (cleaned.isEmpty) return const [];
    return [MathTextSegment(MathSegmentKind.blockMath, cleaned, input)];
  }

  final segments = <MathTextSegment>[];
  final textBuf = StringBuffer();

  void flushText() {
    if (textBuf.isNotEmpty) {
      segments.add(MathTextSegment(MathSegmentKind.text, textBuf.toString()));
      textBuf.clear();
    }
  }

  var i = 0;
  final n = input.length;
  while (i < n) {
    // Escaped dollar sign `\$` -> literal `$`
    if (input[i] == r'\' && i + 1 < n && input[i + 1] == r'$') {
      textBuf.write(r'$');
      i += 2;
      continue;
    }

    // Block display math `$$...$$`
    if (input.startsWith(r'$$', i)) {
      final closeIdx = input.indexOf(r'$$', i + 2);
      if (closeIdx > i + 2) {
        final expr = input.substring(i + 2, closeIdx).trim();
        if (expr.isNotEmpty) {
          flushText();
          segments.add(
            MathTextSegment(
              MathSegmentKind.blockMath,
              expr,
              input.substring(i, closeIdx + 2),
            ),
          );
          i = closeIdx + 2;
          continue;
        }
      }
    }

    // Inline math `$...$` (avoid single-line currency false positives)
    if (input[i] == r'$' && !input.startsWith(r'$$', i)) {
      var closeIdx = -1;
      for (var j = i + 1; j < n; j++) {
        if (input[j] == '\n') break;
        if (input[j] == r'\' && j + 1 < n) {
          j++;
          continue;
        }
        if (input[j] == r'$') {
          closeIdx = j;
          break;
        }
      }
      if (closeIdx > i + 1) {
        final rawInner = input.substring(i + 1, closeIdx);
        final trimmedInner = rawInner.trim();
        // Reject currency spans like `$10 and $20` (starts with digit + space)
        final looksLikeCurrency =
            trimmedInner.isEmpty ||
            RegExp(r'^\d+(?:[.,]\d+)?\s+[a-zA-Z]').hasMatch(trimmedInner);
        if (!looksLikeCurrency) {
          flushText();
          segments.add(
            MathTextSegment(
              MathSegmentKind.inlineMath,
              trimmedInner,
              input.substring(i, closeIdx + 1),
            ),
          );
          i = closeIdx + 1;
          continue;
        }
      }
    }

    // Standalone `\frac{...}{...}` or `\sqrt{...}`
    if (input[i] == r'\') {
      final end = _matchStandaloneLatexCommand(input, i);
      if (end > i) {
        final expr = input.substring(i, end);
        flushText();
        segments.add(MathTextSegment(MathSegmentKind.inlineMath, expr, expr));
        i = end;
        continue;
      }
    }

    textBuf.write(input[i]);
    i++;
  }

  flushText();
  return segments;
}

final RegExp _inlineMarkdownRegex = RegExp(
  r'\*\*([^\s*](?:[^\n]*?[^\s*])?)\*\*|`([^`\n]+)`',
);

bool _containsInlineMarkdown(String input) =>
    (input.contains('**') || input.contains('`')) &&
    _inlineMarkdownRegex.hasMatch(input);

List<InlineSpan> _buildMarkdownSpans(
  String text,
  TextStyle baseStyle,
  AppSemanticColors c,
) {
  if (!_containsInlineMarkdown(text)) {
    return [TextSpan(text: text, style: baseStyle)];
  }
  final spans = <InlineSpan>[];
  final codeBg = baseStyle.color == Colors.white
      ? Colors.white.withValues(alpha: 0.18)
      : c.subtle;
  final codeFontSize = ((baseStyle.fontSize ?? 14) - 0.5).clamp(11.0, 24.0);
  var cursor = 0;

  for (final match in _inlineMarkdownRegex.allMatches(text)) {
    if (match.start > cursor) {
      spans.add(
        TextSpan(text: text.substring(cursor, match.start), style: baseStyle),
      );
    }
    final boldText = match.group(1);
    final codeText = match.group(2);
    if (boldText != null) {
      spans.add(
        TextSpan(
          text: boldText,
          style: baseStyle.copyWith(fontWeight: FontWeight.w800),
        ),
      );
    } else if (codeText != null) {
      spans.add(
        TextSpan(
          text: codeText,
          style: AppTypography.mono(
            fontSize: codeFontSize,
            fontWeight: FontWeight.w600,
            color: baseStyle.color,
            height: baseStyle.height,
          ).copyWith(backgroundColor: codeBg),
        ),
      );
    }
    cursor = match.end;
  }

  if (cursor < text.length) {
    spans.add(TextSpan(text: text.substring(cursor), style: baseStyle));
  }
  return spans;
}

/// Renders text containing inline `$...$`, display `$$...$$`, or standalone
/// `\frac`/`\sqrt` LaTeX expressions using `flutter_math_fork`, as well as
/// `**bold**` and `` `code` `` markdown inside plain text segments, falling
/// back cleanly to plain [Text] on any parse error or plain prose input.
class MathText extends StatelessWidget {
  const MathText(
    this.text, {
    super.key,
    this.style,
    this.textAlign,
    this.displayOnly = false,
    this.maxLines,
    this.overflow,
  });

  final String text;
  final TextStyle? style;
  final TextAlign? textAlign;
  final bool displayOnly;
  final int? maxLines;
  final TextOverflow? overflow;

  @override
  Widget build(BuildContext context) {
    final segments = parseMathTextSegments(text, displayOnly: displayOnly);
    final hasMath = segments.any((s) => s.kind != MathSegmentKind.text);
    final hasMarkdown =
        !displayOnly &&
        segments.any(
          (s) =>
              s.kind == MathSegmentKind.text &&
              _containsInlineMarkdown(s.value),
        );
    if (!hasMath && !hasMarkdown) {
      return Text(
        text,
        style: style,
        textAlign: textAlign,
        maxLines: maxLines,
        overflow: overflow,
      );
    }

    final c = AppSemanticColors.of(context);
    final resolvedStyle = DefaultTextStyle.of(context).style.merge(style);

    if (segments.length == 1 && segments.first.kind == MathSegmentKind.blockMath) {
      final seg = segments.first;
      return Align(
        alignment: _alignmentFor(textAlign),
        child: SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          child: _SafeMathTex(
            latex: seg.value,
            rawFallback: seg.raw,
            style: resolvedStyle,
            mathStyle: MathStyle.display,
          ),
        ),
      );
    }

    // Group consecutive non-block segments into inline paragraphs, interspersed
    // with centered block math rows.
    final children = <Widget>[];
    final inlineSpans = <InlineSpan>[];

    void flushInline() {
      if (inlineSpans.isEmpty) return;
      children.add(
        Text.rich(
          TextSpan(style: resolvedStyle, children: List<InlineSpan>.of(inlineSpans)),
          textAlign: textAlign,
          maxLines: maxLines,
          overflow: overflow ?? TextOverflow.clip,
        ),
      );
      inlineSpans.clear();
    }

    for (final seg in segments) {
      switch (seg.kind) {
        case MathSegmentKind.text:
          inlineSpans.addAll(_buildMarkdownSpans(seg.value, resolvedStyle, c));
        case MathSegmentKind.inlineMath:
          inlineSpans.add(
            WidgetSpan(
              alignment: PlaceholderAlignment.middle,
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 1.5),
                child: _SafeMathTex(
                  latex: seg.value,
                  rawFallback: seg.raw,
                  style: resolvedStyle,
                  mathStyle: MathStyle.text,
                ),
              ),
            ),
          );
        case MathSegmentKind.blockMath:
          flushInline();
          children.add(
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 6),
              child: Align(
                alignment: _alignmentFor(textAlign ?? TextAlign.center),
                child: SingleChildScrollView(
                  scrollDirection: Axis.horizontal,
                  child: _SafeMathTex(
                    latex: seg.value,
                    rawFallback: seg.raw,
                    style: resolvedStyle,
                    mathStyle: MathStyle.display,
                  ),
                ),
              ),
            ),
          );
      }
    }
    flushInline();

    if (children.length == 1) return children.first;
    return Column(
      crossAxisAlignment: _crossAxisFor(textAlign),
      mainAxisSize: MainAxisSize.min,
      children: children,
    );
  }

  static AlignmentGeometry _alignmentFor(TextAlign? align) => switch (align) {
    TextAlign.center => Alignment.center,
    TextAlign.right || TextAlign.end => AlignmentDirectional.centerEnd,
    _ => AlignmentDirectional.centerStart,
  };

  static CrossAxisAlignment _crossAxisFor(TextAlign? align) => switch (align) {
    TextAlign.center => CrossAxisAlignment.center,
    TextAlign.right || TextAlign.end => CrossAxisAlignment.end,
    _ => CrossAxisAlignment.start,
  };
}

class _SafeMathTex extends StatelessWidget {
  const _SafeMathTex({
    required this.latex,
    required this.rawFallback,
    required this.style,
    required this.mathStyle,
  });

  final String latex;
  final String rawFallback;
  final TextStyle style;
  final MathStyle mathStyle;

  @override
  Widget build(BuildContext context) {
    try {
      return Math.tex(
        latex,
        mathStyle: mathStyle,
        textStyle: style,
        onErrorFallback: (_) => Text(rawFallback, style: style),
      );
    } catch (_) {
      return Text(rawFallback, style: style);
    }
  }
}
