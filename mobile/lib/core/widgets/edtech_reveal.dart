import 'package:flutter/material.dart';

class EdTechReveal extends StatelessWidget {
  final Widget child;
  final int index;
  final Duration duration;
  final double offsetY;

  const EdTechReveal({
    super.key,
    required this.child,
    this.index = 0,
    this.duration = const Duration(milliseconds: 400),
    this.offsetY = 16.0,
  });

  @override
  Widget build(BuildContext context) {
    final disableAnimations = MediaQuery.maybeDisableAnimationsOf(context) ?? false;
    if (disableAnimations || duration <= Duration.zero) {
      return child;
    }

    final delayMs = (index * 100).clamp(0, 500);
    final durationMs = duration.inMilliseconds;
    final totalMs = delayMs + durationMs;
    final Curve revealCurve = delayMs == 0 || totalMs <= 0
        ? Curves.easeOutCubic
        : Interval(delayMs / totalMs, 1.0, curve: Curves.easeOutCubic);

    return TweenAnimationBuilder<double>(
      tween: Tween<double>(begin: 0.0, end: 1.0),
      duration: Duration(milliseconds: totalMs),
      curve: revealCurve,
      builder: (context, value, currentChild) {
        return Opacity(
          opacity: value.clamp(0.0, 1.0),
          alwaysIncludeSemantics: true,
          child: Transform.translate(
            offset: Offset(0, (1.0 - value) * offsetY),
            child: currentChild,
          ),
        );
      },
      child: child,
    );
  }
}

