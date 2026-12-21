import 'dart:math' as math;

import 'package:flutter/material.dart';

import '../../core/l10n/app_strings.dart';
import '../../core/theme/app_semantic_colors.dart';
import '../../core/theme/app_typography.dart';
import '../../core/widgets/app_card.dart';
import '../../domain/entities/lesson.dart';

class MathGraphPoint {
  final double x;
  final double y;

  const MathGraphPoint(this.x, this.y);
}

class MathFunctionSpec {
  final String label;
  final double Function(double x) evaluate;
  final List<MathGraphPoint> points;
  final double minX;
  final double maxX;
  final double initialX;

  const MathFunctionSpec({
    required this.label,
    required this.evaluate,
    this.points = const [],
    this.minX = 0.0,
    this.maxX = 4.0,
    this.initialX = 2.0,
  });
}

List<MathGraphPoint> _extractPoints(List<Map<String, dynamic>>? raw) {
  if (raw == null || raw.isEmpty) return const [];
  final out = <MathGraphPoint>[];
  for (final item in raw) {
    final x = item['x'];
    final y = item['y'];
    if (x is num && y is num && x.isFinite && y.isFinite) {
      out.add(MathGraphPoint(x.toDouble(), y.toDouble()));
    }
  }
  out.sort((a, b) => a.x.compareTo(b.x));
  return out;
}

double? _parseCoeff(String raw) {
  final s = raw.trim();
  if (s.isEmpty || s == '+') return 1.0;
  if (s == '-') return -1.0;
  if (s.contains('/')) {
    final parts = s.split('/');
    if (parts.length == 2) {
      final numPart = double.tryParse(parts[0].trim());
      final denPart = double.tryParse(parts[1].trim());
      if (numPart != null && denPart != null && denPart != 0) {
        return numPart / denPart;
      }
    }
    return null;
  }
  return double.tryParse(s);
}

/// Parses polynomial / linear / constant RHS expressions in `x` such as:
/// `2x - 4`, `-3x + 6`, `x^2 - 4x + 1`, `0.5*x + 1`, `1/2 x - 3`, `4`.
double Function(double x)? _parsePolynomialExpression(String rawExpr) {
  var expr = rawExpr
      .replaceAll('\u2212', '-')
      .replaceAll('\u2013', '-')
      .replaceAll('\u2014', '-')
      .replaceAll('×', '*')
      .replaceAll('·', '*')
      .replaceAll('²', '^2')
      .replaceAll('³', '^3')
      .replaceAll(r'$', '')
      .trim();
  if (expr.isEmpty) return null;

  final eqIdx = expr.indexOf('=');
  if (eqIdx >= 0) {
    expr = expr.substring(eqIdx + 1).trim();
  }
  if (expr.isEmpty) return null;

  // Compact spaces and optional multiplication before x
  final compact = expr.replaceAll(RegExp(r'\s+'), '').replaceAll('*x', 'x').replaceAll('*X', 'x').replaceAll('X', 'x');

  // Split into signed terms (`+...` or `-...`) without splitting inside `^`
  final termMatches = RegExp(r'[+-]?[^+-]+').allMatches(compact).toList();
  if (termMatches.isEmpty) return null;

  final coeffsByPower = <int, double>{};
  for (final match in termMatches) {
    final token = match.group(0)!;
    if (token.isEmpty) continue;
    final xIdx = token.indexOf('x');
    if (xIdx < 0) {
      final c = _parseCoeff(token);
      if (c == null) return null;
      coeffsByPower[0] = (coeffsByPower[0] ?? 0) + c;
    } else {
      final coeffStr = token.substring(0, xIdx);
      final coeff = _parseCoeff(coeffStr);
      if (coeff == null) return null;
      final rest = token.substring(xIdx + 1);
      int power = 1;
      if (rest.isNotEmpty) {
        if (!rest.startsWith('^')) return null;
        final parsedPow = int.tryParse(rest.substring(1));
        if (parsedPow == null || parsedPow < 0 || parsedPow > 6) return null;
        power = parsedPow;
      }
      coeffsByPower[power] = (coeffsByPower[power] ?? 0) + coeff;
    }
  }

  if (coeffsByPower.isEmpty) return null;
  return (double x) {
    var total = 0.0;
    for (final entry in coeffsByPower.entries) {
      total += entry.value * math.pow(x, entry.key);
    }
    return total;
  };
}

double Function(double x) _interpolatePoints(List<MathGraphPoint> points) {
  return (double x) {
    if (points.length == 1) return points.first.y;
    if (x <= points.first.x) {
      final p0 = points[0];
      final p1 = points[1];
      final dx = p1.x - p0.x;
      if (dx == 0) return p0.y;
      return p0.y + ((p1.y - p0.y) / dx) * (x - p0.x);
    }
    for (var i = 0; i < points.length - 1; i++) {
      final p0 = points[i];
      final p1 = points[i + 1];
      if (x <= p1.x) {
        final dx = p1.x - p0.x;
        if (dx == 0) return p0.y;
        return p0.y + ((p1.y - p0.y) / dx) * (x - p0.x);
      }
    }
    final p0 = points[points.length - 2];
    final p1 = points[points.length - 1];
    final dx = p1.x - p0.x;
    if (dx == 0) return p1.y;
    return p1.y + ((p1.y - p0.y) / dx) * (x - p1.x);
  };
}

MathFunctionSpec parseMathFunction(LessonVisualModelData? data) {
  final points = _extractPoints(data?.points);
  final rawExpr = data?.functionExpr?.trim() ?? '';
  final parsedFn = rawExpr.isNotEmpty
      ? _parsePolynomialExpression(rawExpr)
      : null;

  double minX = 0.0;
  double maxX = 4.0;
  if (points.isNotEmpty) {
    final ptsMin = points.first.x;
    final ptsMax = points.last.x;
    minX = math.min(0.0, ptsMin).floorToDouble();
    maxX = math.max(4.0, ptsMax).ceilToDouble();
    if (maxX <= minX) maxX = minX + 4.0;
  }

  final initialX = (2.0).clamp(minX, maxX);

  if (parsedFn != null) {
    return MathFunctionSpec(
      label: rawExpr,
      evaluate: parsedFn,
      points: points,
      minX: minX,
      maxX: maxX,
      initialX: initialX,
    );
  }

  if (points.isNotEmpty) {
    return MathFunctionSpec(
      label: rawExpr.isNotEmpty ? rawExpr : 'y = f(x)',
      evaluate: _interpolatePoints(points),
      points: points,
      minX: minX,
      maxX: maxX,
      initialX: initialX,
    );
  }

  return const MathFunctionSpec(
    label: 'f(x) = 2x + 3',
    evaluate: _defaultLinear,
    minX: 0.0,
    maxX: 4.0,
    initialX: 2.0,
  );
}

double _defaultLinear(double x) => 2 * x + 3;

class MathFunctionGraphWidget extends StatefulWidget {
  const MathFunctionGraphWidget({
    super.key,
    this.visualModelData,
  });

  final LessonVisualModelData? visualModelData;

  @override
  State<MathFunctionGraphWidget> createState() =>
      _MathFunctionGraphWidgetState();
}

class _MathFunctionGraphWidgetState extends State<MathFunctionGraphWidget> {
  late MathFunctionSpec _spec;
  late double _currentX;

  @override
  void initState() {
    super.initState();
    _spec = parseMathFunction(widget.visualModelData);
    _currentX = _spec.initialX;
  }

  @override
  void didUpdateWidget(covariant MathFunctionGraphWidget oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.visualModelData?.functionExpr !=
            widget.visualModelData?.functionExpr ||
        oldWidget.visualModelData?.points != widget.visualModelData?.points) {
      _spec = parseMathFunction(widget.visualModelData);
      _currentX = _spec.initialX;
    }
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
  Widget build(BuildContext context) {
    final c = AppSemanticColors.of(context);
    final s = _resolveStrings(context);
    final yValue = _spec.evaluate(_currentX);
    final textScale = MediaQuery.textScalerOf(context).scale(1.0);
    final divisions = ((_spec.maxX - _spec.minX) * 2).round().clamp(4, 40);

    return AppCard(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            width: double.infinity,
            child: Wrap(
              alignment: WrapAlignment.spaceBetween,
              crossAxisAlignment: WrapCrossAlignment.center,
              spacing: 8,
              runSpacing: 6,
              children: [
                Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Text(
                      s.interactiveGraphTitle,
                      style: AppTypography.ui(
                        fontSize: 14,
                        fontWeight: FontWeight.w800,
                        color: c.ink,
                      ),
                    ),
                    Text(
                      _spec.label,
                      style: AppTypography.mono(
                        fontSize: 12,
                        fontWeight: FontWeight.w700,
                        color: c.slatefine,
                      ),
                    ),
                  ],
                ),
                Container(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 10,
                    vertical: 4,
                  ),
                  decoration: BoxDecoration(
                    color: c.brandSoft,
                    borderRadius: BorderRadius.circular(8),
                  ),
                  child: Text(
                    'f(${_currentX.toStringAsFixed(1)}) = ${yValue.toStringAsFixed(1)}',
                    style: AppTypography.mono(
                      fontSize: 12.5,
                      fontWeight: FontWeight.w800,
                      color: c.brand,
                    ),
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 12),

          // Custom Painted Coordinate System Canvas
          SizedBox(
            height: 180,
            width: double.infinity,
            child: ClipRRect(
              borderRadius: BorderRadius.circular(12),
              child: CustomPaint(
                painter: _GraphPainter(
                  spec: _spec,
                  currentX: _currentX,
                  currentY: yValue,
                  c: c,
                ),
              ),
            ),
          ),
          const SizedBox(height: 12),

          // Interactive X slider (responsive at 360dp @ 2.0x)
          LayoutBuilder(
            builder: (context, constraints) {
              final label = Text(
                'x = ${_currentX.toStringAsFixed(1)}',
                style: AppTypography.mono(
                  fontSize: 12.5,
                  fontWeight: FontWeight.w700,
                  color: c.graphite,
                ),
              );
              final slider = Slider(
                value: _currentX.clamp(_spec.minX, _spec.maxX),
                min: _spec.minX,
                max: _spec.maxX,
                divisions: divisions,
                activeColor: c.brand,
                inactiveColor: c.hairline,
                onChanged: (val) => setState(() => _currentX = val),
              );

              if (textScale >= 1.5 || constraints.maxWidth < 260) {
                return Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    label,
                    slider,
                  ],
                );
              }

              return Row(
                children: [
                  Flexible(flex: 0, child: label),
                  const SizedBox(width: 8),
                  Expanded(child: slider),
                ],
              );
            },
          ),
        ],
      ),
    );
  }
}

class _GraphPainter extends CustomPainter {
  final MathFunctionSpec spec;
  final double currentX;
  final double currentY;
  final AppSemanticColors c;

  _GraphPainter({
    required this.spec,
    required this.currentX,
    required this.currentY,
    required this.c,
  });

  @override
  void paint(Canvas canvas, Size size) {
    final bgPaint = Paint()..color = c.subtle;
    canvas.drawRect(Rect.fromLTWH(0, 0, size.width, size.height), bgPaint);

    final padLeft = 28.0;
    final padRight = 18.0;
    final padTop = 16.0;
    final padBottom = 20.0;
    final plotW = math.max(1.0, size.width - padLeft - padRight);
    final plotH = math.max(1.0, size.height - padTop - padBottom);

    final plotMinX = math.min(spec.minX, 0.0);
    final plotMaxX = math.max(spec.maxX + 0.5, 1.0);

    var minY = 0.0;
    var maxY = 0.0;
    const samples = 48;
    final sampled = <MathGraphPoint>[];
    for (var i = 0; i <= samples; i++) {
      final x = plotMinX + ((plotMaxX - plotMinX) * i / samples);
      final y = spec.evaluate(x);
      if (y.isFinite) {
        sampled.add(MathGraphPoint(x, y));
        minY = math.min(minY, y);
        maxY = math.max(maxY, y);
      }
    }
    for (final pt in spec.points) {
      minY = math.min(minY, pt.y);
      maxY = math.max(maxY, pt.y);
    }
    if ((maxY - minY).abs() < 2.0) {
      minY -= 2.0;
      maxY += 2.0;
    } else {
      final pad = (maxY - minY) * 0.12;
      minY -= pad;
      maxY += pad;
    }

    double toPx(double x) =>
        padLeft + ((x - plotMinX) / (plotMaxX - plotMinX)) * plotW;
    double toPy(double y) =>
        padTop + (1.0 - (y - minY) / (maxY - minY)) * plotH;

    final gridPaint = Paint()
      ..color = c.hairline
      ..strokeWidth = 1.0;

    // Vertical grid lines
    for (var x = plotMinX.ceilToDouble(); x <= plotMaxX; x += 1.0) {
      final px = toPx(x);
      canvas.drawLine(
        Offset(px, padTop),
        Offset(px, size.height - padBottom),
        gridPaint,
      );
    }
    // Horizontal grid lines (4 divisions)
    const yTicks = 4;
    for (var i = 0; i <= yTicks; i++) {
      final y = minY + ((maxY - minY) * i / yTicks);
      final py = toPy(y);
      canvas.drawLine(
        Offset(padLeft, py),
        Offset(size.width - padRight, py),
        gridPaint,
      );
    }

    // Draw coordinate axes (X at y=0, Y at x=0)
    final axisPaint = Paint()
      ..color = c.slatefine
      ..strokeWidth = 1.5;

    final zeroY = toPy(0.0).clamp(padTop, size.height - padBottom);
    final zeroX = toPx(0.0).clamp(padLeft, size.width - padRight);

    canvas.drawLine(
      Offset(padLeft - 6, zeroY),
      Offset(size.width - padRight + 6, zeroY),
      axisPaint,
    );
    canvas.drawLine(
      Offset(zeroX, padTop - 4),
      Offset(zeroX, size.height - padBottom + 6),
      axisPaint,
    );

    // Draw plotted function curve
    final linePaint = Paint()
      ..color = c.brand
      ..strokeWidth = 2.6
      ..style = PaintingStyle.stroke;

    if (sampled.isNotEmpty) {
      final path = Path();
      for (var i = 0; i < sampled.length; i++) {
        final px = toPx(sampled[i].x);
        final py = toPy(sampled[i].y);
        if (i == 0) {
          path.moveTo(px, py);
        } else {
          path.lineTo(px, py);
        }
      }
      canvas.drawPath(path, linePaint);
    }

    // Draw explicit visualModelData points
    final pointFill = Paint()..color = c.path;
    final pointStroke = Paint()
      ..color = c.paper
      ..strokeWidth = 1.6
      ..style = PaintingStyle.stroke;
    for (final pt in spec.points) {
      final px = toPx(pt.x);
      final py = toPy(pt.y);
      canvas.drawCircle(Offset(px, py), 4.5, pointFill);
      canvas.drawCircle(Offset(px, py), 4.5, pointStroke);
    }

    // Draw active slider point
    final activePx = toPx(currentX);
    final activePy = toPy(currentY);

    final dotHaloPaint = Paint()..color = c.error.withValues(alpha: 0.2);
    canvas.drawCircle(Offset(activePx, activePy), 11, dotHaloPaint);

    final dotPaint = Paint()..color = c.error;
    canvas.drawCircle(Offset(activePx, activePy), 6, dotPaint);

    final dotRingPaint = Paint()
      ..color = c.paper
      ..strokeWidth = 2
      ..style = PaintingStyle.stroke;
    canvas.drawCircle(Offset(activePx, activePy), 6, dotRingPaint);
  }

  @override
  bool shouldRepaint(covariant _GraphPainter oldDelegate) {
    return oldDelegate.spec.label != spec.label ||
        oldDelegate.currentX != currentX ||
        oldDelegate.currentY != currentY ||
        oldDelegate.c != c;
  }
}
