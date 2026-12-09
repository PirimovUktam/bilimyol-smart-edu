import 'package:flutter/material.dart';
import '../constants/app_colors.dart';
import '../l10n/app_strings.dart';
import '../theme/app_semantic_colors.dart';
import '../theme/app_typography.dart';

class BilimYolLogo extends StatelessWidget {
  final double size;
  final bool showSubtitle;
  final bool onDark;

  const BilimYolLogo({
    super.key,
    this.size = 36,
    this.showSubtitle = true,
    this.onDark = false,
  });

  static AppStrings _resolveStrings(BuildContext context) {
    final localized = Localizations.of<AppStrings>(context, AppStrings);
    if (localized != null) return localized;
    final appLang = Localizations.maybeLocaleOf(context)?.languageCode;
    if (appLang == 'ru') return AppStrings.ru;
    if (appLang == 'uz') return AppStrings.uz;
    return WidgetsBinding.instance.platformDispatcher.locale.languageCode == 'ru'
        ? AppStrings.ru
        : AppStrings.uz;
  }

  @override
  Widget build(BuildContext context) {
    final c = AppSemanticColors.of(context);
    final s = _resolveStrings(context);
    final primaryText = onDark ? AppColors.darkInk : c.ink;
    final accentColor = onDark ? AppColors.darkBrand : c.brand;
    final tagBg = onDark ? AppColors.darkSubtle : c.brandSoft;
    final subtitleColor = onDark ? AppColors.darkSlatefine : c.slatefine;

    return Row(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.center,
      children: [
        Container(
          width: size,
          height: size,
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(size * 0.35),
            gradient: const LinearGradient(
              colors: [Color(0xFF4F46E5), Color(0xFF0E7490)],
              begin: Alignment.bottomLeft,
              end: Alignment.topRight,
            ),
            boxShadow: [
              BoxShadow(
                color: AppColors.primary.withValues(alpha: 0.25),
                blurRadius: 10,
                offset: const Offset(0, 4),
              ),
            ],
          ),
          padding: EdgeInsets.all(size * 0.05),
          child: DecoratedBox(
            decoration: BoxDecoration(
              color: const Color(0x330F172A),
              borderRadius: BorderRadius.circular(size * 0.3),
            ),
            child: Center(
              child: RepaintBoundary(
                child: CustomPaint(
                  key: const ValueKey('bilimyol_book_emblem'),
                  size: Size.square(size * 0.72),
                  painter: const _BilimYolBookEmblemPainter(),
                ),
              ),
            ),
          ),
        ),
        const SizedBox(width: 10),
        Flexible(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisSize: MainAxisSize.min,
            children: [
              Wrap(
                spacing: 6,
                runSpacing: 3,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  Text.rich(
                    TextSpan(
                      style: AppTypography.ui(
                        fontSize: size * 0.48,
                        fontWeight: FontWeight.w800,
                        color: primaryText,
                      ),
                      children: [
                        const TextSpan(text: 'Bilim'),
                        TextSpan(
                          text: 'Yo‘l',
                          style: TextStyle(color: accentColor),
                        ),
                      ],
                    ),
                  ),
                  Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 6,
                      vertical: 1.5,
                    ),
                    decoration: BoxDecoration(
                      color: tagBg,
                      borderRadius: BorderRadius.circular(6),
                      border: Border.all(
                        color: accentColor.withValues(alpha: 0.3),
                      ),
                    ),
                    child: Text(
                      s.brandTag,
                      style: AppTypography.ui(
                        fontSize: size * 0.22,
                        fontWeight: FontWeight.w800,
                        color: accentColor,
                      ),
                    ),
                  ),
                ],
              ),
              if (showSubtitle)
                Text(
                  s.brandSubtitle,
                  style: AppTypography.ui(
                    fontSize: size * 0.26,
                    fontWeight: FontWeight.w500,
                    color: subtitleColor,
                  ),
                ),
            ],
          ),
        ),
      ],
    );
  }
}

/// Vector book-and-spark emblem matching Web `BilimYolLogo.tsx` (32x32 viewBox).
class _BilimYolBookEmblemPainter extends CustomPainter {
  const _BilimYolBookEmblemPainter();

  @override
  void paint(Canvas canvas, Size size) {
    final sx = size.width / 32.0;
    final sy = size.height / 32.0;
    Offset p(double x, double y) => Offset(x * sx, y * sy);

    final bookPath = Path()
      ..moveTo(16 * sx, 25 * sy)
      ..cubicTo(13 * sx, 23 * sy, 8 * sx, 23 * sy, 5 * sx, 25 * sy)
      ..lineTo(5 * sx, 9 * sy)
      ..cubicTo(8 * sx, 7 * sy, 13 * sx, 7 * sy, 16 * sx, 9 * sy)
      ..cubicTo(19 * sx, 7 * sy, 24 * sx, 7 * sy, 27 * sx, 9 * sy)
      ..lineTo(27 * sx, 25 * sy)
      ..cubicTo(24 * sx, 23 * sy, 19 * sx, 23 * sy, 16 * sx, 25 * sy)
      ..close();
    canvas.drawPath(
      bookPath,
      Paint()..color = const Color(0xF2FFFFFF),
    );

    canvas.drawLine(
      p(16, 9),
      p(16, 25),
      Paint()
        ..color = const Color(0xFF3550D6)
        ..strokeWidth = 1.8 * ((sx + sy) / 2)
        ..strokeCap = StrokeCap.round
        ..style = PaintingStyle.stroke,
    );

    final wingsPath = Path()
      ..moveTo(16 * sx, 11 * sy)
      ..cubicTo(14 * sx, 7 * sy, 10 * sx, 5 * sy, 8 * sx, 6 * sy)
      ..cubicTo(7 * sx, 8 * sy, 9 * sx, 12 * sy, 16 * sx, 14 * sy)
      ..cubicTo(23 * sx, 12 * sy, 25 * sx, 8 * sy, 24 * sx, 6 * sy)
      ..cubicTo(22 * sx, 5 * sy, 18 * sx, 7 * sy, 16 * sx, 11 * sy)
      ..close();
    canvas.drawPath(
      wingsPath,
      Paint()..color = const Color(0xFF0D9AD6),
    );

    canvas.drawCircle(
      p(16, 6),
      2 * ((sx + sy) / 2),
      Paint()..color = const Color(0xFFF59F00),
    );
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}
