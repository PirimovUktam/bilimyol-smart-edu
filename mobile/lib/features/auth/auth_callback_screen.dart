import 'dart:async';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../core/l10n/app_strings.dart';
import '../../core/theme/app_semantic_colors.dart';
import '../../core/theme/app_typography.dart';
import '../../core/widgets/app_button.dart';
import '../../core/widgets/app_card.dart';
import '../../core/widgets/bilim_yol_logo.dart';
import 'auth_error_banner.dart';

class AuthCallbackScreen extends StatefulWidget {
  final Uri callbackUri;
  final bool isPending;
  final Duration timeout;

  const AuthCallbackScreen({
    super.key,
    required this.callbackUri,
    this.isPending = false,
    this.timeout = const Duration(seconds: 10),
  });

  @override
  State<AuthCallbackScreen> createState() => _AuthCallbackScreenState();
}

class _AuthCallbackScreenState extends State<AuthCallbackScreen> {
  Timer? _timeoutTimer;
  bool _timedOut = false;

  String? _extractCallbackError() {
    final queryError =
        widget.callbackUri.queryParameters['error_description'] ??
        widget.callbackUri.queryParameters['error'];
    if (queryError != null && queryError.trim().isNotEmpty) {
      return queryError.trim();
    }
    if (widget.callbackUri.fragment.isNotEmpty) {
      try {
        final fragmentParams = Uri.splitQueryString(widget.callbackUri.fragment);
        final fragError =
            fragmentParams['error_description'] ?? fragmentParams['error'];
        if (fragError != null && fragError.trim().isNotEmpty) {
          return fragError.trim();
        }
      } catch (_) {}
    }
    return null;
  }

  void _syncTimeoutTimer() {
    _timeoutTimer?.cancel();
    _timeoutTimer = null;
    final callbackError = _extractCallbackError();
    if (!widget.isPending || callbackError != null || _timedOut) {
      return;
    }
    _timeoutTimer = Timer(widget.timeout, () {
      if (!mounted) return;
      setState(() => _timedOut = true);
    });
  }

  @override
  void initState() {
    super.initState();
    _syncTimeoutTimer();
  }

  @override
  void didUpdateWidget(covariant AuthCallbackScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.callbackUri != widget.callbackUri ||
        oldWidget.isPending != widget.isPending ||
        oldWidget.timeout != widget.timeout) {
      if (oldWidget.callbackUri != widget.callbackUri ||
          (!oldWidget.isPending && widget.isPending) ||
          !widget.isPending) {
        _timedOut = false;
      }
      _syncTimeoutTimer();
    }
  }

  @override
  void dispose() {
    _timeoutTimer?.cancel();
    _timeoutTimer = null;
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final c = AppSemanticColors.of(context);
    final s = AppStrings.of(context);
    final callbackError = _extractCallbackError();
    final showLoading = widget.isPending && callbackError == null && !_timedOut;

    return Scaffold(
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 460),
            child: Padding(
              padding: const EdgeInsets.all(20),
              child: AppCard(
                borderRadius: 24,
                padding: const EdgeInsets.all(24),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    const Center(child: BilimYolLogo(size: 36)),
                    const SizedBox(height: 20),
                    if (showLoading) ...[
                      Center(child: CircularProgressIndicator(color: c.brand)),
                      const SizedBox(height: 16),
                      Text(
                        s.authCallbackLoading,
                        textAlign: TextAlign.center,
                        style: AppTypography.ui(
                          fontSize: 15,
                          fontWeight: FontWeight.w700,
                          color: c.ink,
                        ),
                      ),
                    ] else ...[
                      AuthErrorBanner(
                        message: callbackError ?? s.authCallbackErrorTitle,
                      ),
                      const SizedBox(height: 12),
                      Text(
                        s.authCallbackErrorBody,
                        textAlign: TextAlign.center,
                        style: AppTypography.ui(
                          fontSize: 13.5,
                          color: c.graphite,
                        ),
                      ),
                      const SizedBox(height: 18),
                      AppButton(
                        text: s.backToLoginAction,
                        isFullWidth: true,
                        onPressed: () => context.go('/login'),
                      ),
                    ],
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}
