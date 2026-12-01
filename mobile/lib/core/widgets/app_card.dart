import 'package:flutter/material.dart';
import '../theme/app_semantic_colors.dart';

class AppCard extends StatelessWidget {
  final Widget child;
  final EdgeInsetsGeometry? padding;
  final VoidCallback? onTap;
  final Color? backgroundColor;
  final Color? borderColor;
  final double borderWidth;
  final double borderRadius;
  final List<BoxShadow>? boxShadow;
  final bool? semanticSelected;
  final String? semanticLabel;
  final bool? semanticInMutuallyExclusiveGroup;

  const AppCard({
    super.key,
    required this.child,
    this.padding = const EdgeInsets.all(18),
    this.onTap,
    this.backgroundColor,
    this.borderColor,
    this.borderWidth = 1.0,
    this.borderRadius = 20,
    this.boxShadow,
    this.semanticSelected,
    this.semanticLabel,
    this.semanticInMutuallyExclusiveGroup,
  });

  @override
  Widget build(BuildContext context) {
    final c = AppSemanticColors.of(context);
    final disableAnimations =
        MediaQuery.maybeDisableAnimationsOf(context) ?? false;
    final radius = BorderRadius.circular(borderRadius);
    final border = Border.all(
      color: borderColor ?? c.hairline,
      width: borderWidth,
    );
    final shadows = boxShadow ?? c.cardShadow;
    final fillColor = backgroundColor ?? c.paper;

    if (onTap != null) {
      final effectivePadding = EdgeInsets.all(borderWidth).add(
        padding ?? EdgeInsets.zero,
      );
      return Semantics(
        container: true,
        button: true,
        selected: semanticSelected,
        inMutuallyExclusiveGroup: semanticInMutuallyExclusiveGroup,
        label: semanticLabel,
        child: AnimatedContainer(
          duration: disableAnimations
              ? Duration.zero
              : const Duration(milliseconds: 220),
          curve: Curves.easeOutCubic,
          decoration: BoxDecoration(
            borderRadius: radius,
            boxShadow: shadows,
          ),
          foregroundDecoration: BoxDecoration(
            borderRadius: radius,
            border: border,
          ),
          child: Material(
            color: Colors.transparent,
            borderRadius: radius,
            clipBehavior: Clip.antiAlias,
            child: Ink(
              decoration: BoxDecoration(
                color: fillColor,
                borderRadius: radius,
              ),
              child: InkWell(
                onTap: onTap,
                borderRadius: radius,
                splashFactory: disableAnimations
                    ? NoSplash.splashFactory
                    : null,
                child: Padding(
                  padding: effectivePadding,
                  child: child,
                ),
              ),
            ),
          ),
        ),
      );
    }

    return AnimatedContainer(
      duration: disableAnimations
          ? Duration.zero
          : const Duration(milliseconds: 220),
      curve: Curves.easeOutCubic,
      padding: padding,
      decoration: BoxDecoration(
        color: fillColor,
        borderRadius: radius,
        border: border,
        boxShadow: shadows,
      ),
      child: child,
    );
  }
}
