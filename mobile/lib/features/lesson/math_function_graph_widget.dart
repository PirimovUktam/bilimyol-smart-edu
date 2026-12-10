import 'dart:math' as math;

import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';

import '../../core/l10n/app_strings.dart';
import '../../core/theme/app_semantic_colors.dart';
import '../../core/theme/app_typography.dart';
import '../../core/widgets/app_card.dart';

class ParsedLinearSpec {
  final double k;
  final double b;
  final String lhs;
  final String displayExpr;

  const ParsedLinearSpec({
    required this.k,
    required this.b,
    required this.lhs,
    required this.displayExpr,
  });

  double evaluate(double x) {
    final val = k * x + b;
    return val == 0 ? 0.0 : (val * 100).roundToDouble() / 100.0;
  }
}

double? _parseScalarToken(String token) {
  final unwrapped = token.startsWith('(') && token.endsWith(')')
      ? token.substring(1, token.length - 1)
      : token;
  if (RegExp(r'^[+-]?\d+(?:\.\d+)?$').hasMatch(unwrapped)) {
    final val = double.tryParse(unwrapped);
    return (val != null && val.isFinite) ? val : null;
  }
  final frac = RegExp(r'^([+-]?\d+)/([+-]?[1-9]\d*)$').firstMatch(unwrapped);
  if (frac != null) {
    final numVal = double.tryParse(frac.group(1)!);
    final denVal = double.tryParse(frac.group(2)!);
    if (numVal != null && denVal != null && denVal != 0) {
      return numVal / denVal;
    }
  }
  return null;
}

double? _parseXTermCoefficient(String term) {
  final lower = term.toLowerCase();
  if (!lower.contains('x')) return null;

  if (lower.endsWith('x')) {
    final rawCoef = lower.substring(0, lower.length - 1);
    if (rawCoef.isEmpty || rawCoef == '+') return 1.0;
    if (rawCoef == '-') return -1.0;
    if (rawCoef.startsWith('-(') && rawCoef.endsWith(')')) {
      final inner = _parseScalarToken(
        rawCoef.substring(2, rawCoef.length - 1),
      );
      return inner == null ? null : -inner;
    }
    if (rawCoef.startsWith('+(') && rawCoef.endsWith(')')) {
      return _parseScalarToken(rawCoef.substring(2, rawCoef.length - 1));
    }
    return _parseScalarToken(rawCoef);
  }

  final xOverDen = RegExp(
    r'^([+-]?)(?:(\d+(?:\.\d+)?))?x/([+-]?[1-9]\d*(?:\.\d+)?)$',
  ).firstMatch(lower);
  if (xOverDen != null) {
    final sign = xOverDen.group(1) == '-' ? -1.0 : 1.0;
    final numPart = xOverDen.group(2);
    final numVal = (numPart == null || numPart.isEmpty)
        ? 1.0
        : double.tryParse(numPart);
    final denVal = double.tryParse(xOverDen.group(3)!);
    if (numVal != null && denVal != null && denVal != 0) {
      return (sign * numVal) / denVal;
    }
  }

  return null;
}

ParsedLinearSpec parseLinearFunctionExpr({
  String? functionExpr,
  double? kProp,
  double? bProp,
}) {
  if (kProp != null && bProp != null && kProp.isFinite && bProp.isFinite) {
    final signB = bProp == 0
        ? ''
        : (bProp > 0 ? ' + ${_fmtNum(bProp)}' : ' - ${_fmtNum(bProp.abs())}');
    final kPart = kProp == 0
        ? _fmtNum(bProp)
        : (kProp == 1
              ? 'x$signB'
              : (kProp == -1 ? '-x$signB' : '${_fmtNum(kProp)}x$signB'));
    final trimmed = functionExpr?.trim() ?? '';
    return ParsedLinearSpec(
      k: kProp,
      b: bProp,
      lhs: 'y',
      displayExpr: trimmed.isNotEmpty ? trimmed : 'y = $kPart',
    );
  }

  final raw = (functionExpr ?? '').trim();
  if (raw.isEmpty) {
    return const ParsedLinearSpec(
      k: 2,
      b: 3,
      lhs: 'f(x)',
      displayExpr: 'f(x) = 2x + 3',
    );
  }

  final normalized = raw
      .replaceAll('−', '-')
      .replaceAll('–', '-')
      .replaceAll('—', '-')
      .replaceAll('·', '')
      .replaceAll('×', '')
      .replaceAll('*', '')
      .replaceAll(RegExp(r'\s+'), '');

  var lhs = 'f(x)';
  var rhs = normalized;
  final eqIdx = normalized.indexOf('=');
  if (eqIdx >= 0) {
    final left = normalized.substring(0, eqIdx);
    lhs = left.isEmpty ? 'y' : left;
    rhs = normalized.substring(eqIdx + 1);
  }

  final signedRhs = rhs.replaceAllMapped(
    RegExp(r'(?<!^|\()-'),
    (_) => '+-',
  );
  final terms = signedRhs
      .split('+')
      .map((t) => t.trim())
      .where((t) => t.isNotEmpty)
      .toList();

  var parsedK = 0.0;
  var parsedB = 0.0;
  var valid = terms.isNotEmpty;

  for (final term in terms) {
    if (term.toLowerCase().contains('x')) {
      final coef = _parseXTermCoefficient(term);
      if (coef == null || !coef.isFinite) {
        valid = false;
        break;
      }
      parsedK += coef;
    } else {
      final val = _parseScalarToken(term);
      if (val == null || !val.isFinite) {
        valid = false;
        break;
      }
      parsedB += val;
    }
  }

  if (!valid) {
    return const ParsedLinearSpec(
      k: 2,
      b: 3,
      lhs: 'f(x)',
      displayExpr: 'f(x) = 2x + 3',
    );
  }

  return ParsedLinearSpec(
    k: parsedK == 0 ? 0.0 : parsedK,
    b: parsedB == 0 ? 0.0 : parsedB,
    lhs: lhs,
    displayExpr: raw.contains('=') ? raw : 'f(x) = $raw',
  );
}

String _fmtNum(double v) {
  final clean = v == 0 ? 0.0 : (v * 100).roundToDouble() / 100.0;
  if (clean == 0) return '0';
  if ((clean - clean.roundToDouble()).abs() < 1e-9) {
    return clean.round().toString();
  }
  return clean
      .toStringAsFixed(2)
      .replaceFirst(RegExp(r'0+$'), '')
      .replaceFirst(RegExp(r'\.$'), '');
}

class MathFunctionGraphWidget extends StatefulWidget {
  final String? functionExpr;
  final List<Map<String, dynamic>>? points;
  final double? k;
  final double? b;

  const MathFunctionGraphWidget({
    super.key,
    this.functionExpr,
    this.points,
    this.k,
    this.b,
  });

  bool get _isDefaultUnparameterized =>
      functionExpr == null && points == null && k == null && b == null;

  @override
  State<MathFunctionGraphWidget> createState() =>
      _MathFunctionGraphWidgetState();
}

class _MathFunctionGraphWidgetState extends State<MathFunctionGraphWidget> {
  late double _currentX;

  @override
  void initState() {
    super.initState();
    _currentX = widget._isDefaultUnparameterized ? 2.0 : 1.0;
  }

  @override
  void didUpdateWidget(covariant MathFunctionGraphWidget oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.functionExpr != widget.functionExpr ||
        oldWidget.k != widget.k ||
        oldWidget.b != widget.b) {
      _currentX = widget._isDefaultUnparameterized ? 2.0 : 1.0;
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

  List<Offset> _resolvePoints(ParsedLinearSpec spec) {
    final rawPts = widget.points;
    if (rawPts != null && rawPts.isNotEmpty) {
      final parsedPts = <Offset>[];
      for (final item in rawPts) {
        final px = (item['x'] as num?)?.toDouble();
        final py = (item['y'] as num?)?.toDouble();
        if (px != null && py != null) {
          parsedPts.add(Offset(px, py));
        }
      }
      if (parsedPts.isNotEmpty) return parsedPts;
    }

    final pts = <Offset>[Offset(0, spec.evaluate(0))];
    if (spec.k != 0) {
      final xZero = -spec.b / spec.k;
      if (xZero.abs() > 1e-9 &&
          xZero.abs() <= 5 &&
          (xZero * 2 - (xZero * 2).roundToDouble()).abs() < 1e-9) {
        pts.add(Offset(xZero == 0 ? 0.0 : xZero, 0));
      }
    }
    for (final sampleX in const [1.0, 2.0]) {
      if (!pts.any((p) => (p.dx - sampleX).abs() < 1e-9)) {
        pts.add(Offset(sampleX, spec.evaluate(sampleX)));
      }
    }
    return pts;
  }

  @override
  Widget build(BuildContext context) {
    final c = AppSemanticColors.of(context);
    final s = _resolveStrings(context);
    final spec = parseLinearFunctionExpr(
      functionExpr: widget.functionExpr,
      kProp: widget.k,
      bProp: widget.b,
    );
    final displayPoints = _resolvePoints(spec);

    var xMin = -3.0;
    var xMax = 5.0;
    for (final pt in displayPoints) {
      xMin = math.min(xMin, pt.dx.floorToDouble());
      xMax = math.max(xMax, pt.dx.ceilToDouble());
    }

    final sliderMin = widget._isDefaultUnparameterized ? 0.0 : xMin;
    final sliderMax = widget._isDefaultUnparameterized ? 4.0 : xMax;
    final clampedX = _currentX.clamp(sliderMin, sliderMax);
    final yValue = spec.evaluate(clampedX);
    final textScale = MediaQuery.textScalerOf(context).scale(1.0);

    final ySamples = <double>[
      -4.0,
      6.0,
      spec.evaluate(xMin),
      spec.evaluate(xMax),
      ...displayPoints.map((p) => p.dy),
    ];
    final rawMinY = ySamples.reduce(math.min);
    final rawMaxY = ySamples.reduce(math.max);
    final ySpan = rawMaxY - rawMinY;
    final yStep = ySpan > 40 ? 10.0 : (ySpan > 18 ? 4.0 : 2.0);
    final yMin = math.min(-4.0, (rawMinY / yStep).floorToDouble() * yStep);
    final yMax = math.max(6.0, (rawMaxY / yStep).ceilToDouble() * yStep);

    final valueBadgeText = widget._isDefaultUnparameterized
        ? 'f(${clampedX.toStringAsFixed(1)}) = ${yValue.toStringAsFixed(1)}'
        : 'x = ${_fmtNum(clampedX)} → y = ${_fmtNum(yValue)}';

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
                        fontSize: 13,
                        fontWeight: FontWeight.w800,
                        color: c.graphite,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      spec.displayExpr,
                      style: AppTypography.mono(
                        fontSize: 15,
                        fontWeight: FontWeight.w800,
                        color: c.ink,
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
                    valueBadgeText,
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
          const SizedBox(height: 10),

          // Intercept & sample coordinate badges
          Wrap(
            spacing: 6,
            runSpacing: 6,
            children: displayPoints
                .map(
                  (pt) => Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 8,
                      vertical: 3,
                    ),
                    decoration: BoxDecoration(
                      color: c.subtle,
                      borderRadius: BorderRadius.circular(999),
                      border: Border.all(color: c.hairline),
                    ),
                    child: Text(
                      '(${_fmtNum(pt.dx)}, ${_fmtNum(pt.dy)})',
                      style: AppTypography.mono(
                        fontSize: 11.5,
                        fontWeight: FontWeight.w700,
                        color: c.ink,
                      ),
                    ),
                  ),
                )
                .toList(growable: false),
          ),
          const SizedBox(height: 12),

          // 4-Quadrant Custom Painted Coordinate System Canvas
          Semantics(
            image: true,
            label:
                '${s.interactiveGraphTitle}: ${spec.displayExpr}, x = ${_fmtNum(clampedX)}, y = ${_fmtNum(yValue)}',
            excludeSemantics: true,
            child: SizedBox(
              height: 184,
              width: double.infinity,
              child: ClipRRect(
                borderRadius: BorderRadius.circular(12),
                child: RepaintBoundary(
                  child: CustomPaint(
                    painter: _GraphPainter(
                      spec: spec,
                      points: displayPoints,
                      xMin: xMin,
                      xMax: xMax,
                      yMin: yMin,
                      yMax: yMax,
                      yStep: yStep,
                      currentX: clampedX,
                      currentY: yValue,
                      c: c,
                    ),
                  ),
                ),
              ),
            ),
          ),
          const SizedBox(height: 12),

          // Interactive X slider (responsive at 360dp @ 2.0x)
          LayoutBuilder(
            builder: (context, constraints) {
              final label = Text(
                'x = ${clampedX.toStringAsFixed(1)}',
                style: AppTypography.mono(
                  fontSize: 12.5,
                  fontWeight: FontWeight.w700,
                  color: c.graphite,
                ),
              );
              final divisions = math.max(
                2,
                ((sliderMax - sliderMin) * 2).round(),
              );
              final slider = Slider(
                value: clampedX,
                min: sliderMin,
                max: sliderMax,
                divisions: divisions,
                activeColor: c.brand,
                inactiveColor: c.hairline,
                semanticFormatterCallback: (val) =>
                    'x = ${_fmtNum(val)}, y = ${_fmtNum(spec.evaluate(val))}',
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
  final ParsedLinearSpec spec;
  final List<Offset> points;
  final double xMin;
  final double xMax;
  final double yMin;
  final double yMax;
  final double yStep;
  final double currentX;
  final double currentY;
  final AppSemanticColors c;

  _GraphPainter({
    required this.spec,
    required this.points,
    required this.xMin,
    required this.xMax,
    required this.yMin,
    required this.yMax,
    required this.yStep,
    required this.currentX,
    required this.currentY,
    required this.c,
  });

  void _drawLabel(
    Canvas canvas,
    String text,
    Offset anchor, {
    required Color color,
    double fontSize = 9.0,
    FontWeight fontWeight = FontWeight.w600,
    bool centerHorizontally = false,
    bool alignRight = false,
  }) {
    final tp = TextPainter(
      text: TextSpan(
        text: text,
        style: AppTypography.mono(
          fontSize: fontSize,
          fontWeight: fontWeight,
          color: color,
        ),
      ),
      textDirection: TextDirection.ltr,
    )..layout();

    var dx = anchor.dx;
    if (centerHorizontally) {
      dx -= tp.width / 2.0;
    } else if (alignRight) {
      dx -= tp.width;
    }
    tp.paint(canvas, Offset(dx, anchor.dy));
  }

  @override
  void paint(Canvas canvas, Size size) {
    final bgPaint = Paint()..color = c.subtle;
    canvas.drawRect(Rect.fromLTWH(0, 0, size.width, size.height), bgPaint);

    const padLeft = 28.0;
    const padRight = 20.0;
    const padTop = 16.0;
    const padBottom = 18.0;
    final plotW = math.max(1.0, size.width - padLeft - padRight);
    final plotH = math.max(1.0, size.height - padTop - padBottom);

    double toPx(double x) =>
        padLeft + ((x - xMin) / math.max(1.0, xMax - xMin)) * plotW;
    double toPy(double y) =>
        size.height -
        padBottom -
        ((y - yMin) / math.max(1.0, yMax - yMin)) * plotH;

    final gridPaint = Paint()
      ..color = c.hairline
      ..strokeWidth = 1.0;

    for (double x = xMin; x <= xMax; x += 1) {
      final px = toPx(x);
      canvas.drawLine(
        Offset(px, padTop),
        Offset(px, size.height - padBottom),
        gridPaint,
      );
    }

    for (double y = yMin; y <= yMax; y += yStep) {
      final py = toPy(y);
      canvas.drawLine(
        Offset(padLeft, py),
        Offset(size.width - padRight, py),
        gridPaint,
      );
    }

    // 4-Quadrant Axes passing through (0, 0)
    final axisPaint = Paint()
      ..color = c.slatefine
      ..strokeWidth = 1.6;

    final originPx = toPx(0);
    final originPy = toPy(0);

    canvas.drawLine(
      Offset(padLeft - 4, originPy),
      Offset(size.width - padRight + 4, originPy),
      axisPaint,
    );
    canvas.drawLine(
      Offset(originPx, size.height - padBottom + 4),
      Offset(originPx, padTop - 4),
      axisPaint,
    );

    // Axis & tick coordinate labels matching Web 4-quadrant SVG
    _drawLabel(
      canvas,
      'X',
      Offset(size.width - padRight + 6, originPy - 6),
      color: c.graphite,
      fontSize: 9.5,
      fontWeight: FontWeight.w800,
    );
    _drawLabel(
      canvas,
      'Y',
      Offset(originPx + 4, 2),
      color: c.graphite,
      fontSize: 9.5,
      fontWeight: FontWeight.w800,
    );
    _drawLabel(
      canvas,
      '0',
      Offset(originPx - 4, math.min(size.height - 13, originPy + 2)),
      color: c.slatefine,
      fontSize: 8.5,
      alignRight: true,
    );

    final xLabelStep = plotW < 220 ? 2.0 : 1.0;
    for (double x = xMin; x <= xMax; x += 1) {
      if (x == 0 || (x % xLabelStep).abs() > 1e-9) continue;
      _drawLabel(
        canvas,
        _fmtNum(x),
        Offset(toPx(x), math.min(size.height - 13, originPy + 2)),
        color: c.slatefine,
        fontSize: 8.5,
        centerHorizontally: true,
      );
    }

    for (double y = yMin; y <= yMax; y += yStep) {
      if (y == 0) continue;
      _drawLabel(
        canvas,
        _fmtNum(y),
        Offset(math.max(22.0, originPx - 4), toPy(y) - 5),
        color: c.slatefine,
        fontSize: 8.5,
        alignRight: true,
      );
    }

    // Dynamic linear function line y = kx + b
    final linePaint = Paint()
      ..color = c.brand
      ..strokeWidth = 2.6
      ..style = PaintingStyle.stroke;

    final linePath = Path()
      ..moveTo(toPx(xMin), toPy(spec.evaluate(xMin)))
      ..lineTo(toPx(xMax), toPy(spec.evaluate(xMax)));
    canvas.drawPath(linePath, linePaint);

    // Step-provided & intercept dots
    final ptFillPaint = Paint()..color = c.success;
    final ptStrokePaint = Paint()
      ..color = c.paper
      ..strokeWidth = 1.8
      ..style = PaintingStyle.stroke;

    for (final pt in points) {
      final px = toPx(pt.dx);
      final py = toPy(pt.dy);
      canvas.drawCircle(Offset(px, py), 4.5, ptFillPaint);
      canvas.drawCircle(Offset(px, py), 4.5, ptStrokePaint);
    }

    // Current slider active dot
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
    return oldDelegate.spec.k != spec.k ||
        oldDelegate.spec.b != spec.b ||
        !listEquals(oldDelegate.points, points) ||
        oldDelegate.xMin != xMin ||
        oldDelegate.xMax != xMax ||
        oldDelegate.yMin != yMin ||
        oldDelegate.yMax != yMax ||
        oldDelegate.yStep != yStep ||
        oldDelegate.currentX != currentX ||
        oldDelegate.currentY != currentY ||
        oldDelegate.c != c;
  }
}
