import 'dart:async' show unawaited;

import 'package:flutter/material.dart';

class EdTechReveal extends StatefulWidget {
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
  State<EdTechReveal> createState() => _EdTechRevealState();
}

class _EdTechRevealState extends State<EdTechReveal>
    with SingleTickerProviderStateMixin {
  AnimationController? _controller;
  CurvedAnimation? _curvedAnimation;
  bool _started = false;

  void _scheduleIfNeeded(bool disableAnimations) {
    if (_started) return;
    _started = true;
    if (disableAnimations || widget.duration <= Duration.zero) {
      return;
    }
    final delayMs = (widget.index * 100).clamp(0, 500);
    final durationMs = widget.duration.inMilliseconds;
    final totalMs = delayMs + durationMs;
    final delayFraction = delayMs > 0 ? delayMs / totalMs : 0.0;

    final controller = AnimationController(
      vsync: this,
      duration: Duration(milliseconds: totalMs),
    );
    _controller = controller;
    _curvedAnimation = CurvedAnimation(
      parent: controller,
      curve: delayFraction > 0
          ? Interval(delayFraction, 1.0, curve: Curves.easeOutCubic)
          : Curves.easeOutCubic,
    );
    unawaited(controller.forward());
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final disableAnimations =
        MediaQuery.maybeDisableAnimationsOf(context) ?? false;
    _scheduleIfNeeded(disableAnimations);
    if (disableAnimations && (_controller?.isAnimating ?? false)) {
      _controller!.value = 1.0;
    }
  }

  @override
  void dispose() {
    _curvedAnimation?.dispose();
    _curvedAnimation = null;
    _controller?.dispose();
    _controller = null;
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final disableAnimations =
        MediaQuery.maybeDisableAnimationsOf(context) ?? false;
    final Animation<double> animation =
        (disableAnimations || widget.duration <= Duration.zero)
        ? kAlwaysCompleteAnimation
        : (_curvedAnimation ?? kAlwaysCompleteAnimation);

    return RepaintBoundary(
      child: FadeTransition(
        opacity: animation,
        alwaysIncludeSemantics: true,
        child: AnimatedBuilder(
          animation: animation,
          builder: (context, currentChild) {
            final dy = (1.0 - animation.value) * widget.offsetY;
            return Transform.translate(
              offset: dy == 0.0 ? Offset.zero : Offset(0.0, dy),
              child: currentChild,
            );
          },
          child: widget.child,
        ),
      ),
    );
  }
}
