import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../../app/providers.dart';
import '../../core/auth/auth_error_message.dart';
import '../../core/auth/demo_session.dart';
import '../../core/auth/post_sign_in.dart';
import '../../core/config/supabase_config.dart';
import '../../core/l10n/app_strings.dart';
import '../../core/storage/local_storage_service.dart';
import '../../core/theme/app_semantic_colors.dart';
import '../../core/theme/app_typography.dart';
import '../../core/widgets/app_button.dart';
import '../../core/widgets/app_card.dart';
import '../../core/widgets/bilim_yol_logo.dart';
import '../../core/widgets/yolchi_ai_mascot.dart';
import '../../domain/personalization/learning_start.dart';
import 'auth_error_banner.dart';
import 'auth_legal_links.dart';

class LoginScreen extends ConsumerStatefulWidget {
  const LoginScreen({super.key});

  @override
  ConsumerState<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends ConsumerState<LoginScreen>
    with WidgetsBindingObserver {
  final _emailController = TextEditingController();
  final _passwordController = TextEditingController();
  Timer? _oauthCancelTimer;
  bool _isLoading = false;
  bool _isGoogleLoading = false;
  bool _passwordVisible = false;
  String? _errorMsg;

  static AppStrings _resolveStrings(BuildContext context) =>
      AppStrings.resolve(context);

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _syncNotices();
    suspendedAccountNotice.addListener(_syncNotices);
    authErrorNotice.addListener(_syncNotices);
  }

  void _syncNotices() {
    final notice = suspendedAccountNotice.value ?? authErrorNotice.value;
    if (notice != null && notice.trim().isNotEmpty && mounted) {
      setState(() => _errorMsg = notice);
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _oauthCancelTimer?.cancel();
    suspendedAccountNotice.removeListener(_syncNotices);
    authErrorNotice.removeListener(_syncNotices);
    _emailController.dispose();
    _passwordController.dispose();
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed && _isGoogleLoading) {
      _oauthCancelTimer?.cancel();
      // Only stop the button spinner if no session arrived yet; never clear
      // pendingOAuthSignIn here because a slow 3G PKCE exchange may still complete.
      _oauthCancelTimer = Timer(const Duration(milliseconds: 1500), () {
        if (!mounted) return;
        if (SupabaseConfig.client?.auth.currentSession == null &&
            !finishingSignIn.value) {
          setState(() => _isGoogleLoading = false);
        }
      });
    }
  }

  Future<void> _handleLogin() async {
    final s = _resolveStrings(context);
    final email = _emailController.text.trim();
    final password = _passwordController.text;

    if (email.isEmpty || password.isEmpty) {
      setState(() => _errorMsg = s.emptyLoginFieldsError);
      return;
    }

    final client = SupabaseConfig.client;
    if (client == null) {
      setState(() => _errorMsg = s.authServiceOfflineShort);
      return;
    }

    final container = ProviderScope.containerOf(context, listen: false);
    final storage = ref.read(localStorageServiceProvider);
    suspendedAccountNotice.value = null;
    authErrorNotice.value = null;
    setPendingOAuthSignIn(false, storage: storage);
    setState(() {
      _isLoading = true;
      _errorMsg = null;
    });

    finishingSignIn.value = true;
    try {
      await client.auth.signInWithPassword(email: email, password: password);
      final dest = await finishSignIn(container, keepFinishingGuard: true);
      if (dest == null) {
        finishingSignIn.value = false;
        if (mounted) {
          setState(() {
            _isLoading = false;
            _errorMsg = suspendedAccountNotice.value;
          });
        }
        return;
      }

      finishingSignIn.value = false;
      if (mounted) {
        setState(() => _isLoading = false);
        context.go(dest);
      }
    } catch (error) {
      if (client.auth.currentSession != null) {
        try {
          await client.auth.signOut(scope: SignOutScope.local);
        } catch (_) {}
      }
      finishingSignIn.value = false;
      if (mounted) {
        setState(() {
          _isLoading = false;
          _errorMsg = authErrorMessage(error, strings: s);
        });
      }
    }
  }

  Future<void> _handleGoogle() async {
    final s = _resolveStrings(context);
    final client = SupabaseConfig.client;
    if (client == null) {
      setState(() => _errorMsg = s.authServiceOfflineShort);
      return;
    }

    final storage = ref.read(localStorageServiceProvider);
    suspendedAccountNotice.value = null;
    authErrorNotice.value = null;
    setPendingOAuthSignIn(true, storage: storage);
    setState(() {
      _isGoogleLoading = true;
      _errorMsg = null;
    });

    try {
      final launched = await client.auth.signInWithOAuth(
        OAuthProvider.google,
        redirectTo: SupabaseConfig.oauthCallbackUrl,
        authScreenLaunchMode: LaunchMode.externalApplication,
        queryParams: const {'prompt': 'select_account'},
      );
      if (!launched && mounted) {
        setPendingOAuthSignIn(false, storage: storage);
        setState(() {
          _isGoogleLoading = false;
          _errorMsg = s.googleSignInFailed;
        });
      }
    } catch (error) {
      setPendingOAuthSignIn(false, storage: storage);
      if (mounted) {
        setState(() {
          _isGoogleLoading = false;
          _errorMsg = authErrorMessage(error, strings: s);
        });
      }
    }
  }

  Future<void> _handleQuickDemo() async {
    if (SupabaseConfig.hasRemoteConfiguration) return;
    final storage = ref.read(localStorageServiceProvider);
    final profile = ref.read(learnerStateNotifierProvider).valueOrNull;
    final courses = ref.read(courseStateNotifierProvider).courses;
    var hasStarted =
        activeSessionHasStartedCourse.value ||
        (profile != null &&
            (courses.isNotEmpty
                ? courses.any((c) => hasStartedCourse(c, profile))
                : (profile.courseLevels.isNotEmpty ||
                      profile.scoresByCourse.values.any((m) => m.isNotEmpty) ||
                      profile.completedLessonIds.isNotEmpty))) ||
        hasStartedCourseInDemoSnapshot(
          storage.getStringSync(LocalStorageService.demoLearnerSnapshotKey),
        );
    if (!hasStarted) {
      final asyncSnapshot = await storage.getDemoLearnerSnapshot();
      if (!mounted) return;
      hasStarted = hasStartedCourseInDemoSnapshot(asyncSnapshot);
    }
    activeSessionHasStartedCourse.value = hasStarted;
    demoSessionActive.value = true;
    context.go(hasStarted ? '/dashboard' : '/courses');
  }

  @override
  Widget build(BuildContext context) {
    final c = AppSemanticColors.of(context);
    final s = _resolveStrings(context);
    final settings = ref.watch(appSettingsProvider);

    return Scaffold(
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 520),
            child: SingleChildScrollView(
              keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
              padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.center,
                    children: [
                      const Expanded(
                        child: Align(
                          alignment: Alignment.centerLeft,
                          child: BilimYolLogo(size: 38),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Tooltip(
                        message: s.tourLanguageToggleTooltip,
                        child: InkWell(
                          key: const Key('login_language_toggle'),
                          borderRadius: BorderRadius.circular(999),
                          onTap: () {
                            final next = switch (settings.localeCode) {
                              'uz' => 'ru',
                              'ru' => 'en',
                              _ => 'uz',
                            };
                            ref
                                .read(appSettingsProvider.notifier)
                                .setLocale(next);
                          },
                          child: Container(
                            constraints: const BoxConstraints(
                              minWidth: 44,
                              minHeight: 44,
                            ),
                            padding: const EdgeInsets.symmetric(
                              horizontal: 12,
                              vertical: 8,
                            ),
                            decoration: BoxDecoration(
                              color: c.subtle,
                              borderRadius: BorderRadius.circular(999),
                              border: Border.all(color: c.hairline),
                            ),
                            child: Row(
                              mainAxisSize: MainAxisSize.min,
                              mainAxisAlignment: MainAxisAlignment.center,
                              children: [
                                Icon(
                                  Icons.language_rounded,
                                  size: 15,
                                  color: c.ink,
                                ),
                                const SizedBox(width: 5),
                                Text(
                                  settings.localeCode.toUpperCase(),
                                  style: AppTypography.mono(
                                    fontSize: 12,
                                    fontWeight: FontWeight.w800,
                                    color: c.ink,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 6),
                  Text(
                    s.authTagline,
                    textAlign: TextAlign.left,
                    style: AppTypography.ui(
                      fontSize: 12.5,
                      fontWeight: FontWeight.w600,
                      color: c.slatefine,
                    ),
                  ),
                  const SizedBox(height: 16),

                  // Single focal Hero Banner
                  Container(
                    padding: const EdgeInsets.all(18),
                    decoration: BoxDecoration(
                      gradient: c.heroGradient,
                      borderRadius: BorderRadius.circular(24),
                      boxShadow: c.cardShadow,
                    ),
                    child: Row(
                      children: [
                        const YolchiAIMascot(
                          size: 54,
                          mood: YolchiMood.waving,
                        ),
                        const SizedBox(width: 14),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                s.authHeroHeadline1,
                                style: AppTypography.ui(
                                  fontSize: 18,
                                  fontWeight: FontWeight.w800,
                                  color: Colors.white,
                                  height: 1.15,
                                ),
                              ),
                              Text(
                                s.authHeroHeadline2,
                                style: AppTypography.ui(
                                  fontSize: 18,
                                  fontWeight: FontWeight.w800,
                                  color: const Color(0xFF67E8F9),
                                  height: 1.15,
                                ),
                              ),
                              const SizedBox(height: 4),
                              Text(
                                s.authHeroSubtitle,
                                style: AppTypography.ui(
                                  fontSize: 12,
                                  color: Colors.white.withValues(alpha: 0.85),
                                  fontWeight: FontWeight.w500,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 18),

                  // Unified Login Form Card
                  AppCard(
                    borderRadius: 24,
                    padding: const EdgeInsets.all(22),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        Text(
                          s.loginTitle,
                          style: AppTypography.ui(
                            fontSize: 22,
                            fontWeight: FontWeight.w800,
                            color: c.ink,
                            letterSpacing: -0.4,
                          ),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          s.loginSubtitle,
                          style: AppTypography.ui(
                            fontSize: 13,
                            color: c.slatefine,
                            fontWeight: FontWeight.w500,
                          ),
                        ),
                        const SizedBox(height: 18),

                        if (_errorMsg != null) ...[
                          AuthErrorBanner(message: _errorMsg!),
                          const SizedBox(height: 14),
                        ],

                        if (SupabaseConfig.hasRemoteConfiguration) ...[
                          AppButton(
                            key: const ValueKey('google-sign-in-button'),
                            text: s.continueWithGoogle,
                            isFullWidth: true,
                            size: AppButtonSize.large,
                            isLoading: _isGoogleLoading,
                            leftIcon: Container(
                              width: 24,
                              height: 24,
                              alignment: Alignment.center,
                              decoration: const BoxDecoration(
                                color: Colors.white,
                                shape: BoxShape.circle,
                              ),
                              child: Text(
                                'G',
                                style: AppTypography.ui(
                                  fontSize: 14,
                                  fontWeight: FontWeight.w800,
                                  color: c.ctaPrimary,
                                ),
                              ),
                            ),
                            onPressed: (_isLoading || _isGoogleLoading)
                                ? null
                                : _handleGoogle,
                          ),
                          const SizedBox(height: 14),
                          Row(
                            children: [
                              Expanded(child: Divider(color: c.hairline)),
                              Padding(
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 10,
                                ),
                                child: Text(
                                  s.orDivider,
                                  style: AppTypography.ui(
                                    fontSize: 11.5,
                                    fontWeight: FontWeight.w700,
                                    color: c.faint,
                                  ),
                                ),
                              ),
                              Expanded(child: Divider(color: c.hairline)),
                            ],
                          ),
                          const SizedBox(height: 14),
                        ],

                        Text(
                          s.emailLabel,
                          style: AppTypography.ui(
                            fontSize: 12,
                            fontWeight: FontWeight.w700,
                            color: c.graphite,
                          ),
                        ),
                        const SizedBox(height: 6),
                        TextField(
                          controller: _emailController,
                          keyboardType: TextInputType.emailAddress,
                          textInputAction: TextInputAction.next,
                          autofillHints: const [AutofillHints.email],
                          onChanged: (_) {
                            if (_errorMsg != null) {
                              setState(() => _errorMsg = null);
                            }
                          },
                          style: AppTypography.ui(
                            fontSize: 14,
                            fontWeight: FontWeight.w600,
                            color: c.ink,
                          ),
                          decoration: InputDecoration(
                            hintText: s.emailHint,
                            prefixIcon: Icon(
                              Icons.mail_outline_rounded,
                              size: 18,
                              color: c.brand,
                            ),
                          ),
                        ),
                        const SizedBox(height: 14),

                        Wrap(
                          alignment: WrapAlignment.spaceBetween,
                          crossAxisAlignment: WrapCrossAlignment.center,
                          spacing: 8,
                          runSpacing: 4,
                          children: [
                            Text(
                              s.passwordLabel,
                              style: AppTypography.ui(
                                fontSize: 12,
                                fontWeight: FontWeight.w700,
                                color: c.graphite,
                              ),
                            ),
                            TextButton(
                              onPressed: () => context.push('/forgot-password'),
                              style: TextButton.styleFrom(
                                minimumSize: const Size(44, 44),
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 8,
                                  vertical: 8,
                                ),
                                tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                                foregroundColor: c.brand,
                              ),
                              child: Text(
                                s.forgotPassword,
                                style: AppTypography.ui(
                                  fontSize: 12,
                                  fontWeight: FontWeight.w700,
                                  color: c.brand,
                                ),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: 4),
                        TextField(
                          controller: _passwordController,
                          obscureText: !_passwordVisible,
                          textInputAction: TextInputAction.done,
                          autofillHints: const [AutofillHints.password],
                          onChanged: (_) {
                            if (_errorMsg != null) {
                              setState(() => _errorMsg = null);
                            }
                          },
                          onSubmitted: (_) {
                            if (!_isLoading && !_isGoogleLoading) {
                              _handleLogin();
                            }
                          },
                          style: AppTypography.ui(
                            fontSize: 14,
                            fontWeight: FontWeight.w600,
                            color: c.ink,
                          ),
                          decoration: InputDecoration(
                            hintText: s.passwordPlaceholder,
                            prefixIcon: Icon(
                              Icons.lock_outline_rounded,
                              size: 18,
                              color: c.brand,
                            ),
                            suffixIcon: IconButton(
                              tooltip: _passwordVisible
                                  ? s.passwordHideTooltip
                                  : s.passwordShowTooltip,
                              constraints: const BoxConstraints(
                                minWidth: 44,
                                minHeight: 44,
                              ),
                              onPressed: () => setState(
                                () => _passwordVisible = !_passwordVisible,
                              ),
                              icon: Icon(
                                _passwordVisible
                                    ? Icons.visibility_off_outlined
                                    : Icons.visibility_outlined,
                                color: c.slatefine,
                              ),
                            ),
                          ),
                        ),
                        const SizedBox(height: 20),

                        AppButton(
                          text: s.loginAction,
                          isFullWidth: true,
                          size: AppButtonSize.large,
                          isLoading: _isLoading,
                          rightIcon: const Icon(
                            Icons.arrow_forward_rounded,
                            size: 18,
                            color: Colors.white,
                          ),
                          onPressed: (_isLoading || _isGoogleLoading)
                              ? null
                              : _handleLogin,
                        ),
                        const SizedBox(height: 14),

                        if (!SupabaseConfig.hasRemoteConfiguration) ...[
                          Row(
                            children: [
                              Expanded(child: Divider(color: c.hairline)),
                              Padding(
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 10,
                                ),
                                child: Text(
                                  s.orDivider,
                                  style: AppTypography.ui(
                                    fontSize: 11.5,
                                    fontWeight: FontWeight.w700,
                                    color: c.faint,
                                  ),
                                ),
                              ),
                              Expanded(child: Divider(color: c.hairline)),
                            ],
                          ),
                          const SizedBox(height: 14),
                          AppButton(
                            text: s.demoEnterAction,
                            variant: AppButtonVariant.outline,
                            isFullWidth: true,
                            size: AppButtonSize.large,
                            leftIcon: Icon(
                              Icons.auto_awesome_rounded,
                              size: 18,
                              color: c.warning,
                            ),
                            onPressed: _handleQuickDemo,
                          ),
                          const SizedBox(height: 14),
                        ],

                        Wrap(
                          alignment: WrapAlignment.center,
                          crossAxisAlignment: WrapCrossAlignment.center,
                          spacing: 4,
                          runSpacing: 4,
                          children: [
                            Text(
                              s.noAccountQuestion,
                              style: AppTypography.ui(
                                fontSize: 13,
                                color: c.slatefine,
                                fontWeight: FontWeight.w500,
                              ),
                            ),
                            TextButton(
                              onPressed: () => context.push('/register'),
                              style: TextButton.styleFrom(
                                minimumSize: const Size(44, 44),
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 8,
                                ),
                                foregroundColor: c.brand,
                              ),
                              child: Text(
                                s.registerAction,
                                style: AppTypography.ui(
                                  fontSize: 13,
                                  fontWeight: FontWeight.w800,
                                  color: c.brand,
                                ),
                              ),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 12),
                  AuthLegalLinks(strings: s),
                  const SizedBox(height: 4),

                  Center(
                    child: TextButton.icon(
                      onPressed: () => context.push('/welcome?replay=1'),
                      style: TextButton.styleFrom(
                        minimumSize: const Size(44, 44),
                        foregroundColor: c.slatefine,
                      ),
                      icon: Icon(
                        Icons.explore_outlined,
                        size: 17,
                        color: c.path,
                      ),
                      label: Text(
                        s.tourReplayAction,
                        style: AppTypography.ui(
                          fontSize: 12.5,
                          fontWeight: FontWeight.w700,
                          color: c.path,
                        ),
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
