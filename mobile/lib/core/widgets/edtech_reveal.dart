import 'dart:async' show unawaited;

import 'package:flutter/material.dart';

enum _RevealPhase { waiting, animating, completed }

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
  Animation<double>? _curvedAnimation;
  double _delayFraction = 0.0;
  _RevealPhase _phase = _RevealPhase.waiting;
  bool _started = false;

  void _handleTick() {
    final controller = _controller;
    if (!mounted || controller == null) return;
    if (controller.status == AnimationStatus.completed) {
      if (_phase != _RevealPhase.completed) {
        setState(() {
          _phase = _RevealPhase.completed;
        });
      }
      return;
    }
    if (controller.value > _delayFraction) {
      if (_phase != _RevealPhase.animating) {
        setState(() {
          _phase = _RevealPhase.animating;
        });
      }
    }
  }

  void _scheduleIfNeeded(bool disableAnimations) {
    if (_started) return;
    _started = true;
    if (disableAnimations || widget.duration <= Duration.zero) {
      _phase = _RevealPhase.completed;
      return;
    }
    final delayMs = (widget.index * 100).clamp(0, 500);
    final durationMs = widget.duration.inMilliseconds;
    final totalMs = delayMs + durationMs;
    _delayFraction = delayMs > 0 ? delayMs / totalMs : 0.0;
    _phase = delayMs > 0 ? _RevealPhase.waiting : _RevealPhase.animating;

    final controller = AnimationController(
      vsync: this,
      duration: Duration(milliseconds: totalMs),
    );
    controller.addListener(_handleTick);
    controller.addStatusListener((status) {
      if (status == AnimationStatus.completed &&
          mounted &&
          _phase != _RevealPhase.completed) {
        setState(() {
          _phase = _RevealPhase.completed;
        });
      }
    });
    _controller = controller;
    _curvedAnimation = CurvedAnimation(
      parent: controller,
      curve: _delayFraction > 0
          ? Interval(_delayFraction, 1.0, curve: Curves.easeOutCubic)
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
  }

  @override
  void dispose() {
    _controller?.dispose();
    _controller = null;
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final disableAnimations =
        MediaQuery.maybeDisableAnimationsOf(context) ?? false;
    if (disableAnimations || widget.duration <= Duration.zero) {
      return widget.child;
    }

    switch (_phase) {
      case _RevealPhase.waiting:
        return Opacity(
          opacity: 0.0,
          alwaysIncludeSemantics: true,
          child: Transform.translate(
            offset: Offset(0, widget.offsetY),
            child: widget.child,
          ),
        );
      case _RevealPhase.animating:
        final anim = _curvedAnimation!;
        return RepaintBoundary(
          child: FadeTransition(
            opacity: anim,
            alwaysIncludeSemantics: true,
            child: AnimatedBuilder(
              animation: anim,
              builder: (context, currentChild) => Transform.translate(
                offset: Offset(0, (1.0 - anim.value) * widget.offsetY),
                child: currentChild,
              ),
              child: widget.child,
            ),
          ),
        );
      case _RevealPhase.completed:
        return Opacity(
          opacity: 1.0,
          alwaysIncludeSemantics: true,
          child: widget.child,
        );
    }
  }
}
