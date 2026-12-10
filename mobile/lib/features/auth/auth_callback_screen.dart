import 'dart:async';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../../core/errors/app_logger.dart';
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

  String? _extractRawCallbackErrorCode() {
    final queryCode =
        widget.callbackUri.queryParameters['error_code'] ??
        widget.callbackUri.queryParameters['error'] ??
        (widget.callbackUri.queryParameters['error_description'] != null
            ? 'callback_error'
            : null);
    if (queryCode != null && queryCode.trim().isNotEmpty) {
      return queryCode.trim();
    }
    if (widget.callbackUri.fragment.isNotEmpty) {
      try {
        final fragmentParams = Uri.splitQueryString(widget.callbackUri.fragment);
        final fragCode =
            fragmentParams['error_code'] ??
            fragmentParams['error'] ??
            (fragmentParams['error_description'] != null
                ? 'callback_error'
                : null);
        if (fragCode != null && fragCode.trim().isNotEmpty) {
          return fragCode.trim();
        }
      } catch (_) {}
    }
    return null;
  }

  void _syncTimeoutTimer() {
    _timeoutTimer?.cancel();
    _timeoutTimer = null;
    final callbackErrorCode = _extractRawCallbackErrorCode();
    if (callbackErrorCode != null) {
      AppLogger.warn(
        'AuthCallbackScreen',
        'Auth callback URI returned error parameter',
        callbackErrorCode,
      );
    }
    if (!widget.isPending || callbackErrorCode != null || _timedOut) {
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
    final hasCallbackError = _extractRawCallbackErrorCode() != null;
    final showLoading = widget.isPending && !hasCallbackError && !_timedOut;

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
                        message: s.authCallbackErrorTitle,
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
