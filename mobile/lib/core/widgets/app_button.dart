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

    switch (variant) {
      case AppButtonVariant.primary:
        backgroundColor = c.ctaPrimary;
        foregroundColor = Colors.white;
        break;
      case AppButtonVariant.secondary:
        backgroundColor = AppColors.secondary;
        foregroundColor = Colors.white;
        break;
      case AppButtonVariant.outline:
        backgroundColor = c.paper;
        foregroundColor = c.ink;
        borderSide = BorderSide(color: c.hairline, width: 1.2);
        break;
      case AppButtonVariant.ghost:
        backgroundColor = Colors.transparent;
        foregroundColor = c.graphite;
        break;
      case AppButtonVariant.danger:
        backgroundColor = AppColors.error;
        foregroundColor = Colors.white;
        break;
    }

    final disabled = onPressed == null && !isLoading;
    if (disabled) {
      backgroundColor = c.mutedSurface;
      foregroundColor = c.slatefine;
      borderSide = BorderSide(color: c.hairline);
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
        ] else if (disabled) ...[
          Icon(
            Icons.lock_outline_rounded,
            size: fontSize + 2,
            color: foregroundColor,
          ),
          const SizedBox(width: 8),
        ] else if (leftIcon != null) ...[
          leftIcon!,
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
        if (!isLoading && !disabled && rightIcon != null) ...[
          const SizedBox(width: 8),
          rightIcon!,
        ],
      ],
    );

    final isPill = variant == AppButtonVariant.primary ||
        variant == AppButtonVariant.secondary ||
        variant == AppButtonVariant.danger;
    final radius = BorderRadius.circular(isPill ? 999 : 12);
    return Semantics(
      button: true,
      enabled: !isLoading && !disabled,
      liveRegion: isLoading,
      child: AnimatedContainer(
        width: isFullWidth ? double.infinity : null,
        constraints: const BoxConstraints(minHeight: 48),
        duration: disableAnimations
            ? Duration.zero
            : const Duration(milliseconds: 180),
        decoration: BoxDecoration(
          color: backgroundColor,
          borderRadius: radius,
          border: borderSide == null ? null : Border.fromBorderSide(borderSide),
        ),
        child: Material(
          color: Colors.transparent,
          child: InkWell(
            onTap: isLoading ? null : onPressed,
            borderRadius: radius,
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
    );
  }
}
