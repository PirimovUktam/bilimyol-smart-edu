import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../../app/providers.dart';
import '../../core/auth/auth_error_message.dart';
import '../../core/errors/app_logger.dart';
import '../../core/l10n/app_strings.dart';
import '../../core/theme/app_semantic_colors.dart';
import '../../core/theme/app_typography.dart';
import '../../core/widgets/app_button.dart';
import '../../core/widgets/app_card.dart';
import '../../core/widgets/bilim_yol_logo.dart';
import 'auth_error_banner.dart';

class ResetPasswordScreen extends StatefulWidget {
  const ResetPasswordScreen({super.key});

  @override
  State<ResetPasswordScreen> createState() => _ResetPasswordScreenState();
}

class _ResetPasswordScreenState extends State<ResetPasswordScreen> {
  final _form = GlobalKey<FormState>();
  final _password = TextEditingController();
  bool _visible = false;
  bool _busy = false;
  bool _saved = false;
  String? _error;

  @override
  void dispose() {
    _password.dispose();
    super.dispose();
  }

  ProviderContainer? _tryCaptureProviderContainer() {
    try {
      return ProviderScope.containerOf(context, listen: false);
    } catch (_) {
      // Standalone widget tests without ProviderScope do not hold session providers.
      return null;
    }
  }

  Future<void> _resetProvidersIfMounted([
    ProviderContainer? capturedContainer,
  ]) async {
    try {
      final container =
          capturedContainer ??
          (mounted ? ProviderScope.containerOf(context, listen: false) : null);
      if (container != null) {
        await resetSessionState(container);
      }
    } catch (_) {
      // Standalone widget tests without ProviderScope do not hold session providers.
    }
  }

  Future<void> _save() async {
    final s = AppStrings.of(context);
    if (_busy || !_form.currentState!.validate()) return;
    final messenger = ScaffoldMessenger.maybeOf(context);
    final hasRouter = GoRouter.maybeOf(context) != null;
    final container = _tryCaptureProviderContainer();
    setState(() {
      _busy = true;
      _error = null;
    });
    final authRepo = resolveAuthRepository(context);
    try {
      if (!authRepo.isClientAvailable) {
        final ready = await authRepo.ensureReady();
        if (!ready) {
          throw StateError(s.authServiceOfflineShort);
        }
      }
      await authRepo.completePasswordRecoveryAndSignOut(_password.text);
      await _resetProvidersIfMounted(container);
      if (mounted) {
        _password.clear();
      }
      if (hasRouter) {
        if (messenger != null && messenger.mounted) {
          messenger
            ..hideCurrentSnackBar()
            ..showSnackBar(SnackBar(content: Text(s.passwordUpdatedHeading)));
        }
        if (mounted && GoRouter.maybeOf(context) != null) {
          context.go('/login');
        }
      } else if (mounted) {
        setState(() => _saved = true);
      }
    } on AuthException catch (error, stackTrace) {
      AppLogger.warn(
        'ResetPasswordScreen',
        'Password recovery update rejected',
        error,
        stackTrace,
      );
      if (mounted) {
        setState(() => _error = authErrorMessage(error, strings: s));
      }
    } on StateError catch (error, stackTrace) {
      AppLogger.warn(
        'ResetPasswordScreen',
        'Auth client unavailable during password reset',
        error,
        stackTrace,
      );
      if (mounted) {
        setState(() => _error = error.message);
      }
    } catch (error, stackTrace) {
      AppLogger.warn(
        'ResetPasswordScreen',
        'Unexpected password reset error',
        error,
        stackTrace,
      );
      if (mounted) {
        setState(() => _error = s.resetSaveFailedError);
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _leave() async {
    final s = AppStrings.of(context);
    if (_busy) return;
    final authRepo = resolveAuthRepository(context);
    try {
      await authRepo.cancelPasswordRecoveryAndSignOut();
      await _resetProvidersIfMounted();
      if (mounted) context.go('/login');
    } catch (error, stackTrace) {
      AppLogger.warn(
        'ResetPasswordScreen',
        'Failed to cancel password recovery session',
        error,
        stackTrace,
      );
      if (mounted) {
        setState(() => _error = s.signOutFailedError);
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = AppSemanticColors.of(context);
    final s = AppStrings.of(context);

    return Scaffold(
      appBar: AppBar(
        automaticallyImplyLeading: false,
        title: Text(s.resetPasswordTitle),
      ),
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 480),
            child: SingleChildScrollView(
              keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
              padding: const EdgeInsets.all(20),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const Center(child: BilimYolLogo(size: 36)),
                  const SizedBox(height: 18),
                  AppCard(
                    borderRadius: 24,
                    padding: const EdgeInsets.all(20),
                    child: Form(
                      key: _form,
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          Semantics(
                            header: true,
                            child: Text(
                              _saved
                                  ? s.passwordUpdatedHeading
                                  : s.newPasswordHeading,
                              style: AppTypography.ui(
                                fontSize: 20,
                                fontWeight: FontWeight.w800,
                                color: c.ink,
                              ),
                            ),
                          ),
                          const SizedBox(height: 16),
                          if (!_saved) ...[
                            TextFormField(
                              controller: _password,
                              obscureText: !_visible,
                              textInputAction: TextInputAction.next,
                              autofillHints: const [AutofillHints.newPassword],
                              decoration: InputDecoration(
                                labelText: s.newPasswordLabel,
                                prefixIcon: Icon(
                                  Icons.lock_outline_rounded,
                                  size: 18,
                                  color: c.brand,
                                ),
                                suffixIcon: IconButton(
                                  tooltip: _visible
                                      ? s.passwordHideTooltip
                                      : s.passwordShowTooltip,
                                  constraints: const BoxConstraints(
                                    minWidth: 48,
                                    minHeight: 48,
                                  ),
                                  onPressed: () =>
                                      setState(() => _visible = !_visible),
                                  icon: Icon(
                                    _visible
                                        ? Icons.visibility_off_outlined
                                        : Icons.visibility_outlined,
                                    color: c.slatefine,
                                  ),
                                ),
                              ),
                              validator: (value) => (value?.trim().length ?? 0) < 8
                                  ? s.shortPassword8Error
                                  : null,
                            ),
                            const SizedBox(height: 12),
                            TextFormField(
                              obscureText: !_visible,
                              textInputAction: TextInputAction.done,
                              autofillHints: const [AutofillHints.newPassword],
                              onFieldSubmitted: (_) => _save(),
                              decoration: InputDecoration(
                                labelText: s.repeatPasswordLabel,
                                prefixIcon: Icon(
                                  Icons.lock_outline_rounded,
                                  size: 18,
                                  color: c.brand,
                                ),
                              ),
                              validator: (value) => value != _password.text
                                  ? s.passwordMismatchError
                                  : null,
                            ),
                            const SizedBox(height: 16),
                            AppButton(
                              text: s.savePasswordAction,
                              isFullWidth: true,
                              size: AppButtonSize.large,
                              isLoading: _busy,
                              onPressed: _save,
                            ),
                          ],
                          if (_error case final error?) ...[
                            const SizedBox(height: 12),
                            AuthErrorBanner(message: error),
                          ],
                          const SizedBox(height: 8),
                          TextButton(
                            onPressed: _busy ? null : _leave,
                            style: TextButton.styleFrom(
                              minimumSize: const Size(48, 48),
                              tapTargetSize: MaterialTapTargetSize.padded,
                              foregroundColor: c.brand,
                            ),
                            child: Text(
                              _saved ? s.backToLoginAction : s.cancel,
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
