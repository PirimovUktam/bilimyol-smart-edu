import 'package:flutter/material.dart';

class SubjectColorTone {
  final Color accent;
  final Color softBg;
  final Color bar;

  const SubjectColorTone({
    required this.accent,
    required this.softBg,
    required this.bar,
  });
}

class AppColors {
  // Primary & Secondary Brand Colors aligned with Web src/theme.css
  static const Color primary = Color(0xFF5B5BF5); // --color-brand
  static const Color primaryHover = Color(0xFF4338CA); // --color-brand-dark
  static const Color primaryLight = Color(0xFFEEF0FF); // --color-brand-soft

  static const Color secondary = Color(0xFF0E7490); // --color-path (WCAG AA on #E0F7FA & #F6F7F9)
  static const Color secondaryHover = Color(0xFF0B5D74);
  static const Color secondaryLight = Color(0xFFE0F7FA);

  // Light Surface & Neutral Colors aligned with Web src/theme.css
  static const Color background = Color(0xFFF6F7F9); // --color-canvas
  static const Color surface = Color(0xFFFFFFFF); // --color-paper
  static const Color subtle = Color(0xFFF1F3F8); // --color-sand
  static const Color mutedSurface = Color(0xFFE8EBF3); // --color-muted
  static const Color surfaceDark = Color(0xFF0F172A);
  static const Color cardBorder = Color(0xFFE3E6EE); // --color-hairline
  static const Color controlBorder = Color(0xFF8A90A2); // --control-border

  // Light Text Colors (WCAG AA compliant)
  static const Color textPrimary = Color(0xFF151521); // --color-ink
  static const Color textSecondary = Color(0xFF2B2E3A); // --color-graphite
  static const Color textMuted = Color(0xFF4A4F5E); // --color-slatefine
  static const Color textFaint = Color(0xFF5F6474); // --color-faint

  // Dark Palette Tokens aligned with Web :root[data-theme="dark"]
  static const Color darkCanvas = Color(0xFF101426);
  static const Color darkPaper = Color(0xFF1A2137);
  static const Color darkSubtle = Color(0xFF242D46);
  static const Color darkMutedSurface = Color(0xFF303B56);
  static const Color darkHairline = Color(0xFF39445E);
  static const Color darkInk = Color(0xFFEEF1FA);
  static const Color darkGraphite = Color(0xFFD3DCED);
  static const Color darkSlatefine = Color(0xFFAEBBD2);
  static const Color darkFaint = Color(0xFF9BAAC4);
  static const Color darkBrand = Color(0xFFA5B4FC);
  static const Color darkBrandStrong = Color(0xFFC7D2FE);
  static const Color darkBrandSoft = Color(0xFF252B52);
  static const Color darkPath = Color(0xFF67D9E9);

  // Filled primary CTA colors (4.93:1 white text contrast in both modes)
  static const Color ctaPrimary = Color(0xFF5B5BF5); // --color-cta
  static const Color ctaPrimaryHover = Color(0xFF4F46E5); // --color-cta-hover

  // Status & Feedback Colors
  static const Color success = Color(0xFF10B981);
  static const Color successLight = Color(0xFFECFDF5);
  static const Color warning = Color(0xFFF59E0B);
  static const Color warningLight = Color(0xFFFFFBEB);
  static const Color error = Color(0xFFE11D48);
  static const Color errorLight = Color(0xFFFFF1F2);
  static const Color accent = Color(0xFF5B5BF5);

  // Coral & Sunset
  static const Color coral = Color(0xFFFF7043);
  static const Color coralLight = Color(0xFFFFF5F2);
  static const Color coralBorder = Color(0xFFFFCCBC);

  // Subject tones aligned with Web src/presentation/subjectTone.ts
  static SubjectColorTone subject(String subject, {bool isDark = false}) {
    return switch (subject.toLowerCase()) {
      'mathematics' => isDark
          ? const SubjectColorTone(
              accent: Color(0xFFA5B4FC),
              softBg: Color(0x26818CF8),
              bar: Color(0xFF6366F1),
            )
          : const SubjectColorTone(
              accent: Color(0xFF4F46E5),
              softBg: Color(0x1F6366F1),
              bar: Color(0xFF6366F1),
            ),
      'english' => isDark
          ? const SubjectColorTone(
              accent: Color(0xFFFDA4AF),
              softBg: Color(0x26FB7185),
              bar: Color(0xFFF43F5E),
            )
          : const SubjectColorTone(
              accent: Color(0xFFE11D48),
              softBg: Color(0x1FF43F5E),
              bar: Color(0xFFF43F5E),
            ),
      'physics' => isDark
          ? const SubjectColorTone(
              accent: Color(0xFF67E8F9),
              softBg: Color(0x2622D3EE),
              bar: Color(0xFF06B6D4),
            )
          : const SubjectColorTone(
              accent: Color(0xFF0E7490),
              softBg: Color(0x1F06B6D4),
              bar: Color(0xFF06B6D4),
            ),
      'logic' => isDark
          ? const SubjectColorTone(
              accent: Color(0xFFFCD34D),
              softBg: Color(0x26FBBF24),
              bar: Color(0xFFF59E0B),
            )
          : const SubjectColorTone(
              accent: Color(0xFFB45309),
              softBg: Color(0x1FF59E0B),
              bar: Color(0xFFF59E0B),
            ),
      'it' => isDark
          ? const SubjectColorTone(
              accent: Color(0xFF6EE7B7),
              softBg: Color(0x2634D399),
              bar: Color(0xFF10B981),
            )
          : const SubjectColorTone(
              accent: Color(0xFF047857),
              softBg: Color(0x1F10B981),
              bar: Color(0xFF10B981),
            ),
      'turkish' => isDark
          ? const SubjectColorTone(
              accent: Color(0xFFC4B5FD),
              softBg: Color(0x26A78BFA),
              bar: Color(0xFF8B5CF6),
            )
          : const SubjectColorTone(
              accent: Color(0xFF7C3AED),
              softBg: Color(0x1F8B5CF6),
              bar: Color(0xFF8B5CF6),
            ),
      _ => isDark
          ? const SubjectColorTone(
              accent: darkBrandStrong,
              softBg: darkBrandSoft,
              bar: darkBrand,
            )
          : const SubjectColorTone(
              accent: primaryHover,
              softBg: primaryLight,
              bar: primary,
            ),
    };
  }

  // EdTech Gradients
  static const LinearGradient brandGradient = LinearGradient(
    colors: [primary, secondary],
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
  );

  static const LinearGradient heroGradient = LinearGradient(
    colors: [Color(0xFF4F46E5), Color(0xFF5B5BF5), Color(0xFF7C3AED)],
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
  );

  static const LinearGradient coralGradient = LinearGradient(
    colors: [Color(0xFFFFF5F2), Color(0xFFFFEBE5), Color(0xFFFFDDD4)],
    begin: Alignment.topCenter,
    end: Alignment.bottomCenter,
  );

  static const LinearGradient cyanMintGradient = LinearGradient(
    colors: [secondary, success],
    begin: Alignment.topLeft,
    end: Alignment.bottomRight,
  );

  // Multi-Layer Shadows
  static const List<BoxShadow> cardShadow = [
    BoxShadow(
      color: Color(0x0A101828),
      blurRadius: 2,
      offset: Offset(0, 1),
    ),
    BoxShadow(
      color: Color(0x12101828),
      blurRadius: 14,
      spreadRadius: -4,
      offset: Offset(0, 4),
    ),
  ];

  static const List<BoxShadow> commonBtnShadow = [
    BoxShadow(
      color: Color(0x8C5B5BF5),
      blurRadius: 20,
      spreadRadius: -8,
      offset: Offset(0, 10),
    ),
  ];

  // Backward-compatible theme-aware surface & typography tokens (:2: aliases
  // mapped onto :3: dark palette so all tests and dark modules stay aligned).
  static const Color darkBackground = darkCanvas;
  static const Color darkSurface = darkPaper;
  static const Color darkSubtleSurface = darkSubtle;
  static const Color darkBorder = darkHairline;
  static const Color darkTextPrimary = darkInk;
  static const Color darkTextSecondary = darkGraphite;
  static const Color darkTextMuted = darkSlatefine;

  static bool isDark(BuildContext context) =>
      Theme.of(context).brightness == Brightness.dark;

  static Color bg(BuildContext context) =>
      isDark(context) ? darkBackground : background;

  static Color surfaceColor(BuildContext context) =>
      isDark(context) ? darkSurface : surface;

  static Color subtleSurface(BuildContext context) =>
      isDark(context) ? darkSubtleSurface : subtle;

  static Color borderColor(BuildContext context) =>
      isDark(context) ? darkBorder : cardBorder;

  static Color textPrimaryColor(BuildContext context) =>
      isDark(context) ? darkTextPrimary : textPrimary;

  static Color textSecondaryColor(BuildContext context) =>
      isDark(context) ? darkTextSecondary : textSecondary;

  static Color textMutedColor(BuildContext context) =>
      isDark(context) ? darkTextMuted : textMuted;

  static Color primaryTint(BuildContext context) =>
      isDark(context) ? darkBrandSoft : primaryLight;

  static Color successTint(BuildContext context) =>
      isDark(context) ? const Color(0xFF064E3B) : successLight;

  static Color warningTint(BuildContext context) =>
      isDark(context) ? const Color(0xFF78350F) : warningLight;

  static Color errorTint(BuildContext context) =>
      isDark(context) ? const Color(0xFF881337) : errorLight;

  static Color primaryAccentOnSurface(BuildContext context) =>
      isDark(context) ? darkBrandStrong : primaryHover;

  static Color successTextOnTint(BuildContext context) =>
      isDark(context) ? const Color(0xFF6EE7B7) : const Color(0xFF047857);

  static Color errorTextOnTint(BuildContext context) =>
      isDark(context) ? const Color(0xFFFECDD3) : const Color(0xFFBE123C);

  static Color secondaryTextOnTint(BuildContext context) =>
      isDark(context) ? darkTextSecondary : textMuted;
}
