import 'package:flutter/material.dart';

import '../theme/app_semantic_colors.dart';
import '../theme/app_typography.dart';

final RegExp _htmlTagRe = RegExp(
  r'(?:<\/[a-zA-Z][a-zA-Z0-9-]*>|<[a-zA-Z][a-zA-Z0-9-]*\b[^>]*\/>|<(?:!DOCTYPE|html|head|body|main|nav|header|footer|section|article|aside|div|span|p|a|h[1-6]|img|br|hr|input|label|form|button|textarea|select|option|fieldset|legend|ul|ol|li|dl|dt|dd|table|thead|tbody|tfoot|tr|td|th|script|style|link|meta|title|iframe|svg|canvas|video|audio|source|figure|figcaption|strong|em|small|mark|details|summary|code|pre)\b[^>]*>)',
  caseSensitive: false,
);

final RegExp _codeStatementRe = RegExp(
  r'''(?:\b(?:print|len|range|int|str|float|input|isinstance|type)\s*\(|^\s*(?:def\s+[a-zA-Z_]\w*\s*\(|class\s+[a-zA-Z_]\w*[\s:(]|import\s+[a-zA-Z_]\w*|from\s+[a-zA-Z_.]+\s+import\b|return(?:\s+|$)|for\s+[a-zA-Z_]\w*\s+in\s+|while\s+.+:\s*$|if\s+.+:\s*$|elif\s+.+:\s*$|else\s*:\s*$)|^\s*[a-zA-Z_]\w*\s*=\s*(?:["'][^"\n']*["']|[^\n]*(?:\/\/|==|!=|\s\*\s))|^\s*[a-zA-Z-]+\s*:\s*[^;\n]+;\s*$|(?:^|\s)[.#]?[a-zA-Z][a-zA-Z0-9_-]*\s*\{\s*[a-z-]+\s*:)''',
  multiLine: true,
);

/// Returns true when [source] appears to be HTML, CSS, or programming code
/// rather than mathematical LaTeX, preventing code from entering math mode.
bool isCodeLikeContent(String source) {
  final trimmed = source.trim();
  if (trimmed.isEmpty) return false;
  return _htmlTagRe.hasMatch(trimmed) || _codeStatementRe.hasMatch(trimmed);
}

const Map<String, String> _languageLabels = {
  'html': 'HTML',
  'css': 'CSS',
  'py': 'Python',
  'python': 'Python',
  'js': 'JavaScript',
  'javascript': 'JavaScript',
  'ts': 'TypeScript',
  'typescript': 'TypeScript',
  'sql': 'SQL',
  'json': 'JSON',
  'bash': 'Shell',
  'sh': 'Shell',
};

String _formatLanguageLabel(String? language) {
  final key = (language ?? '').trim().toLowerCase();
  if (key.isEmpty) return 'Code';
  return _languageLabels[key] ?? key;
}

class _LearningSegment {
  final bool isCodeBlock;
  final String text;
  final String language;

  const _LearningSegment._({
    required this.isCodeBlock,
    required this.text,
    this.language = '',
  });

  const _LearningSegment.prose(String text)
      : this._(isCodeBlock: false, text: text);

  const _LearningSegment.code({
    required String code,
    required String language,
  }) : this._(isCodeBlock: true, text: code, language: language);
}

final RegExp _fencedBlockRe = RegExp(
  r'```([^\n`]*)\r?\n([\s\S]*?)(?:```|$)',
);

final RegExp _inlineCodeRe = RegExp(r'`([^\n`]+)`');

List<_LearningSegment> _parseSegments(String raw) {
  if (raw.isEmpty) return const [];
  final segments = <_LearningSegment>[];
  var cursor = 0;

  for (final match in _fencedBlockRe.allMatches(raw)) {
    if (match.start > cursor) {
      final before = raw.substring(cursor, match.start);
      final cleaned = _trimBoundaryNewlines(before);
      if (cleaned.isNotEmpty) {
        segments.add(_LearningSegment.prose(cleaned));
      }
    }
    final lang = (match.group(1) ?? '').replaceAll('\r', '').trim();
    final body = (match.group(2) ?? '')
        .replaceAll('\r\n', '\n')
        .replaceFirst(RegExp(r'\n[ \t]*$'), '');
    segments.add(_LearningSegment.code(code: body, language: lang));
    cursor = match.end;
  }

  if (cursor < raw.length) {
    final tail = raw.substring(cursor);
    final cleaned = segments.isEmpty ? tail : _trimBoundaryNewlines(tail);
    if (cleaned.isNotEmpty) {
      segments.add(_LearningSegment.prose(cleaned));
    }
  }

  return segments;
}

String _trimBoundaryNewlines(String value) {
  return value
      .replaceFirst(RegExp(r'^(?:\r?\n)+'), '')
      .replaceFirst(RegExp(r'(?:\r?\n)+$'), '');
}

/// Dedicated horizontally scrollable monospace code block matching Web `<CodeBlock>`.
class CodeBlockWidget extends StatelessWidget {
  final String code;
  final String? language;

  const CodeBlockWidget({
    super.key,
    required this.code,
    this.language,
  });

  @override
  Widget build(BuildContext context) {
    final normalizedCode = code
        .replaceAll('\r\n', '\n')
        .replaceFirst(RegExp(r'\n[ \t]*$'), '');
    final label = _formatLanguageLabel(language);
    const surfaceBg = Color(0xFF0F172A);
    const headerBorder = Color(0x26FFFFFF);
    const headerText = Color(0xFFCBD5E1);
    const codeText = Color(0xFFF8FAFC);

    return Container(
      width: double.infinity,
      margin: const EdgeInsets.symmetric(vertical: 8),
      decoration: BoxDecoration(
        color: surfaceBg,
        borderRadius: BorderRadius.circular(14),
        border: Border.all(color: headerBorder),
      ),
      clipBehavior: Clip.antiAlias,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
            decoration: const BoxDecoration(
              border: Border(bottom: BorderSide(color: headerBorder)),
            ),
            child: Text(
              label,
              style: AppTypography.mono(
                fontSize: 11.5,
                fontWeight: FontWeight.w700,
                color: headerText,
              ),
            ),
          ),
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.all(14),
            child: Text(
              normalizedCode,
              softWrap: false,
              style: AppTypography.mono(
                fontSize: 13.5,
                height: 1.5,
                color: codeText,
              ),
            ),
          ),
        ],
      ),
    );
  }
}

/// Renders prose, inline `` `code` `` spans, and fenced Markdown code blocks
/// (```` ```python ````, ```` ```html ````, ```` ```css ````) without exposing raw backticks.
class LearningTextWidget extends StatelessWidget {
  final String text;
  final TextStyle? style;
  final bool onDarkBackground;
  final InlineSpan? trailingSpan;

  const LearningTextWidget({
    super.key,
    required this.text,
    this.style,
    this.onDarkBackground = false,
    this.trailingSpan,
  });

  @override
  Widget build(BuildContext context) {
    if (text.isEmpty && trailingSpan == null) {
      return const SizedBox.shrink();
    }

    final c = AppSemanticColors.of(context);
    final baseStyle = style ??
        AppTypography.ui(
          fontSize: 15,
          color: onDarkBackground ? Colors.white : c.graphite,
          height: 1.5,
        );
    final segments = _parseSegments(text);

    if (segments.isEmpty) {
      final trailing = trailingSpan;
      return Text.rich(
        TextSpan(
          style: baseStyle,
          children: [if (trailing != null) trailing],
        ),
        style: baseStyle,
      );
    }

    if (segments.length == 1 && !segments.first.isCodeBlock) {
      return _buildProseParagraph(
        segments.first.text,
        baseStyle,
        c,
        includeTrailing: true,
      );
    }

    final children = <Widget>[];
    for (var i = 0; i < segments.length; i++) {
      final seg = segments[i];
      final isLast = i == segments.length - 1;
      if (seg.isCodeBlock) {
        children.add(CodeBlockWidget(code: seg.text, language: seg.language));
        if (isLast && trailingSpan != null) {
          children.add(
            Text.rich(
              TextSpan(style: baseStyle, children: [trailingSpan!]),
              style: baseStyle,
            ),
          );
        }
      } else {
        children.add(
          _buildProseParagraph(
            seg.text,
            baseStyle,
            c,
            includeTrailing: isLast,
          ),
        );
      }
    }

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      mainAxisSize: MainAxisSize.min,
      children: children,
    );
  }

  Widget _buildProseParagraph(
    String prose,
    TextStyle baseStyle,
    AppSemanticColors c, {
    required bool includeTrailing,
  }) {
    final hasTrailing = includeTrailing && trailingSpan != null;
    if (!hasTrailing && !_inlineCodeRe.hasMatch(prose)) {
      return Text(prose, style: baseStyle);
    }

    final spans = <InlineSpan>[];
    var cursor = 0;
    final inlineBg = onDarkBackground
        ? Colors.white.withValues(alpha: 0.16)
        : c.subtle;
    final inlineFg = onDarkBackground
        ? Colors.white
        : (c.isDark ? c.brandStrong : c.brand);
    final inlineBorder = onDarkBackground
        ? Colors.white.withValues(alpha: 0.25)
        : c.hairline;

    for (final match in _inlineCodeRe.allMatches(prose)) {
      if (match.start > cursor) {
        spans.add(TextSpan(text: prose.substring(cursor, match.start)));
      }
      final codeText = match.group(1) ?? '';
      spans.add(
        WidgetSpan(
          alignment: PlaceholderAlignment.baseline,
          baseline: TextBaseline.alphabetic,
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 5, vertical: 1),
            margin: const EdgeInsets.symmetric(horizontal: 1),
            decoration: BoxDecoration(
              color: inlineBg,
              borderRadius: BorderRadius.circular(5),
              border: Border.all(color: inlineBorder, width: 0.8),
            ),
            child: Text(
              codeText,
              style: AppTypography.mono(
                fontSize: (baseStyle.fontSize ?? 14.5) * 0.88,
                fontWeight: FontWeight.w600,
                color: inlineFg,
              ),
            ),
          ),
        ),
      );
      cursor = match.end;
    }

    if (cursor < prose.length) {
      spans.add(TextSpan(text: prose.substring(cursor)));
    }
    if (hasTrailing) {
      spans.add(trailingSpan!);
    }

    return Text.rich(
      TextSpan(style: baseStyle, children: spans),
      style: baseStyle,
    );
  }
}
