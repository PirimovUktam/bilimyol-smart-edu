import 'package:flutter/material.dart';
import '../constants/app_colors.dart';
import '../theme/app_semantic_colors.dart';
import '../theme/app_typography.dart';

enum AppButtonVariant { primary, secondary, outline, ghost, danger }

enum AppButtonSize { small, medium, large }

class AppButton extends StatelessWidget {
  final String text;
  final VoidCallback? onPressed;
  final AppButtonVariant variant;
  final AppButtonSize size;
  final Widget? leftIcon;
  final Widget? rightIcon;
  final bool isLoading;
  final bool isFullWidth;

  const AppButton({
    super.key,
    required this.text,
    required this.onPressed,
    this.variant = AppButtonVariant.primary,
    this.size = AppButtonSize.medium,
    this.leftIcon,
    this.rightIcon,
    this.isLoading = false,
    this.isFullWidth = false,
  });

  @override
  Widget build(BuildContext context) {
    final c = AppSemanticColors.of(context);
    final disableAnimations =
        MediaQuery.maybeDisableAnimationsOf(context) ?? false;
    Color backgroundColor;
    Color foregroundColor;
    BorderSide? borderSide;
    Gradient? gradient;
    List<BoxShadow>? shadows;

    switch (variant) {
      case AppButtonVariant.primary:
        backgroundColor = c.ctaPrimary;
        foregroundColor = Colors.white;
        gradient = LinearGradient(
          colors: [c.ctaPrimary, c.ctaPrimaryHover],
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
        );
        shadows = AppColors.commonBtnShadow;
        break;
      case AppButtonVariant.secondary:
        backgroundColor = AppColors.secondary;
        foregroundColor = Colors.white;
        shadows = [
          BoxShadow(
            color: AppColors.secondary.withValues(alpha: 0.35),
            blurRadius: 18,
            spreadRadius: -4,
            offset: const Offset(0, 8),
          ),
        ];
        break;
      case AppButtonVariant.outline:
        backgroundColor = c.paper;
        foregroundColor = c.ink;
        borderSide = BorderSide(color: c.slatefine, width: 1.2);
        break;
      case AppButtonVariant.ghost:
        backgroundColor = Colors.transparent;
        foregroundColor = c.graphite;
        break;
      case AppButtonVariant.danger:
        backgroundColor = AppColors.error;
        foregroundColor = Colors.white;
        shadows = [
          BoxShadow(
            color: AppColors.error.withValues(alpha: 0.32),
            blurRadius: 16,
            spreadRadius: -4,
            offset: const Offset(0, 6),
          ),
        ];
        break;
    }

    final isDisabled = onPressed == null && !isLoading;
    if (isDisabled && variant != AppButtonVariant.ghost) {
      backgroundColor = c.subtle;
      foregroundColor = c.slatefine;
      gradient = null;
      shadows = null;
      borderSide = BorderSide(color: c.slatefine, width: 1.0);
    } else if (isDisabled && variant == AppButtonVariant.ghost) {
      foregroundColor = c.faint;
    }

    final double verticalPadding = size == AppButtonSize.small
        ? 8
        : size == AppButtonSize.large
        ? 15
        : 12;

    final double horizontalPadding = size == AppButtonSize.small
        ? 14
        : size == AppButtonSize.large
        ? 24
        : 18;

    final double fontSize = size == AppButtonSize.small
        ? 12.5
        : size == AppButtonSize.large
        ? 15.5
        : 14;

    Widget wrapIcon(Widget icon) {
      final themed = IconTheme.merge(
        data: IconThemeData(color: foregroundColor),
        child: icon,
      );
      if (!isDisabled) return themed;
      return ColorFiltered(
        colorFilter: ColorFilter.mode(foregroundColor, BlendMode.srcIn),
        child: themed,
      );
    }

    final Widget buttonContent = Row(
      mainAxisSize: isFullWidth ? MainAxisSize.max : MainAxisSize.min,
      mainAxisAlignment: MainAxisAlignment.center,
      children: [
        if (isLoading) ...[
          SizedBox(
            width: fontSize + 2,
            height: fontSize + 2,
            child: CircularProgressIndicator(
              strokeWidth: 2.2,
              color: foregroundColor,
            ),
          ),
          const SizedBox(width: 8),
        ] else if (leftIcon != null) ...[
          wrapIcon(leftIcon!),
          const SizedBox(width: 8),
        ],
        Flexible(
          child: Text(
            text,
            textAlign: TextAlign.center,
            style: AppTypography.ui(
              fontSize: fontSize,
              fontWeight: FontWeight.w700,
              color: foregroundColor,
            ),
          ),
        ),
        if (!isLoading && rightIcon != null) ...[
          const SizedBox(width: 8),
          wrapIcon(rightIcon!),
        ],
      ],
    );

    final radius = BorderRadius.circular(14);

    return Semantics(
      container: true,
      button: true,
      enabled: !isLoading && onPressed != null,
      child: SizedBox(
        width: isFullWidth ? double.infinity : null,
        child: AnimatedContainer(
          duration: disableAnimations
              ? Duration.zero
              : const Duration(milliseconds: 200),
          decoration: BoxDecoration(
            borderRadius: radius,
            boxShadow: onPressed == null ? null : shadows,
          ),
          child: Material(
            color: Colors.transparent,
            borderRadius: radius,
            clipBehavior: Clip.antiAlias,
            child: Ink(
              decoration: BoxDecoration(
                color: gradient == null ? backgroundColor : null,
                gradient: gradient,
                borderRadius: radius,
                border: borderSide != null
                    ? Border.all(
                        color: borderSide.color,
                        width: borderSide.width,
                      )
                    : null,
              ),
              child: InkWell(
                onTap: isLoading ? null : onPressed,
                borderRadius: radius,
                splashFactory: disableAnimations
                    ? NoSplash.splashFactory
                    : null,
                child: ConstrainedBox(
                  constraints: const BoxConstraints(
                    minWidth: 48,
                    minHeight: 48,
                  ),
                  child: Padding(
                    padding: EdgeInsets.symmetric(
                      vertical: verticalPadding,
                      horizontal: horizontalPadding,
                    ),
                    child: buttonContent,
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
