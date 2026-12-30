import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import '../core/auth/auth_error_message.dart';
import '../core/auth/demo_session.dart';
import '../core/auth/post_sign_in.dart';
import '../core/config/supabase_config.dart';
import '../core/l10n/app_strings.dart';
import '../core/notifications/native_notifications.dart';
import '../core/theme/app_theme.dart';
import 'providers.dart';
import 'router.dart';

@visibleForTesting
AppStrings resolveAppErrorStrings(
  String? localeCode, {
  required String platformLanguageCode,
}) {
  if (localeCode == 'uz' || localeCode == 'ru' || localeCode == 'en') {
    return AppStrings.forCode(localeCode!);
  }
  if (platformLanguageCode == 'ru') return AppStrings.ru;
  if (platformLanguageCode == 'en') return AppStrings.en;
  return AppStrings.uz;
}

class BilimYolApp extends ConsumerStatefulWidget {
  const BilimYolApp({super.key});

  @override
  ConsumerState<BilimYolApp> createState() => _BilimYolAppState();
}

class _BilimYolAppState extends ConsumerState<BilimYolApp>
    with WidgetsBindingObserver {
  NativeNotifications? _notifications;
  StreamSubscription<AuthState>? _authSub;
  bool _opening = false;
  bool _completingOAuth = false;

  void _touchDeviceSessionIfSignedIn() {
    if (demoSessionActive.value) return;
    if (SupabaseConfig.client?.auth.currentSession == null) return;
    unawaited(ref.read(deviceSessionsServiceProvider).touch());
  }

  AppStrings _resolveErrorStrings() => resolveAppErrorStrings(
        ref.read(appSettingsProvider).localeCode,
        platformLanguageCode:
            WidgetsBinding.instance.platformDispatcher.locale.languageCode,
      );

  Future<void> _completeOAuthSignIn() async {
    if (_completingOAuth) return;
    _completingOAuth = true;
    // Engage finishingSignIn BEFORE clearing pendingOAuthSignIn so GoRouter
    // never observes a gap where both guards are false while logged in.
    finishingSignIn.value = true;
    final storage = ref.read(localStorageServiceProvider);
    setPendingOAuthSignIn(false, storage: storage);
    try {
      final dest = await finishSignIn(
        ProviderScope.containerOf(context, listen: false),
        keepFinishingGuard: true,
      );
      if (!mounted) return;
      finishingSignIn.value = false;
      appRouter.go(dest ?? '/login');
    } on AccountSuspendedException {
      if (!mounted) return;
      suspendedAccountNotice.value ??= suspendedAccountMessage(
        localeCode: _resolveErrorStrings().languageCode,
      );
      finishingSignIn.value = false;
      appRouter.go('/login');
    } catch (error) {
      if (!mounted) return;
      authErrorNotice.value = authErrorMessage(
        error,
        strings: _resolveErrorStrings(),
      );
      // Clear local session BEFORE releasing finishingSignIn so GoRouter does
      // not bounce /login back to /courses while the profile failed to load.
      try {
        await SupabaseConfig.client?.auth.signOut(scope: SignOutScope.local);
      } catch (_) {}
      finishingSignIn.value = false;
      if (mounted) appRouter.go('/login');
    } finally {
      finishingSignIn.value = false;
      _completingOAuth = false;
    }
  }

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _touchDeviceSessionIfSignedIn();
    final initialUri = appRouter.routeInformationProvider.value.uri;
    final currentSession = SupabaseConfig.client?.auth.currentSession;
    // Recover an in-flight OAuth flow after Android process death once the
    // deep link has already restored the Supabase session before initState.
    if (pendingOAuthSignIn.value && currentSession != null) {
      finishingSignIn.value = true;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted) unawaited(_completeOAuthSignIn());
      });
    } else if (pendingOAuthSignIn.value &&
        currentSession == null &&
        !isAuthCallbackUri(initialUri)) {
      // Clear a stale flag left over from a previously cancelled browser tab
      // when cold-starting normally outside an auth callback deep link.
      setPendingOAuthSignIn(
        false,
        storage: ref.read(localStorageServiceProvider),
      );
    }
    _authSub = SupabaseConfig.client?.auth.onAuthStateChange.listen(
      (state) {
        if (state.event == AuthChangeEvent.signedIn ||
            state.event == AuthChangeEvent.tokenRefreshed) {
          _touchDeviceSessionIfSignedIn();
        }
        final currentUri = appRouter.routeInformationProvider.value.uri;
        if (state.event == AuthChangeEvent.signedIn &&
            (pendingOAuthSignIn.value || isAuthCallbackUri(currentUri))) {
          unawaited(_completeOAuthSignIn());
        }
      },
      onError: (Object error) {
        if (!mounted) return;
        final currentUri = appRouter.routeInformationProvider.value.uri;
        if (pendingOAuthSignIn.value || isAuthCallbackUri(currentUri)) {
          setPendingOAuthSignIn(
            false,
            storage: ref.read(localStorageServiceProvider),
          );
          authErrorNotice.value = authErrorMessage(
            error,
            strings: _resolveErrorStrings(),
          );
          appRouter.go('/login');
        }
      },
    );
    _notifications = ref.read(nativeNotificationsProvider);
    if (_notifications == null) return;
    _notifications!.addListener(_scheduleNotification);
    appRouter.routeInformationProvider.addListener(_scheduleNotification);
    _scheduleNotification();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _authSub?.cancel();
    if (_notifications != null) {
      _notifications!.removeListener(_scheduleNotification);
      appRouter.routeInformationProvider.removeListener(_scheduleNotification);
    }
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      _notifications?.refresh();
      _touchDeviceSessionIfSignedIn();
    }
  }

  void _scheduleNotification() {
    if (_opening ||
        _notifications?.pendingTarget == null ||
        _isResettingPassword) {
      return;
    }
    _opening = true;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) unawaited(_openNotification());
    });
    WidgetsBinding.instance.ensureVisualUpdate();
  }

  bool get _isResettingPassword =>
      appRouter.routeInformationProvider.value.uri.path == '/reset-password';

  Future<void> _openNotification() async {
    final notifications = _notifications!;
    final target = notifications.pendingTarget;
    if (target == null || _isResettingPassword) {
      _opening = false;
      return;
    }
    var route = '/roadmap';
    try {
      final course = target.courseId;
      if (course != null &&
          ref.read(courseStateNotifierProvider).activeCourse?.id != course) {
        await ref
            .read(courseStateNotifierProvider.notifier)
            .selectCourse(course);
      }
      if (!mounted || notifications.pendingTarget != target) return;
      if (course != null &&
          ref.read(courseStateNotifierProvider).activeCourse?.id != course) {
        route = '/courses';
      } else if (target.lessonId case final lessonId?) {
        final lessons = ref.read(lessonSessionNotifierProvider.notifier);
        await lessons.startLesson(lessonId);
        if (!mounted || notifications.pendingTarget != target) return;
        final lesson = ref.read(lessonSessionNotifierProvider).lesson;
        if (lesson?.id == lessonId && lesson?.courseId == course) {
          route = '/lesson';
        }
      }
    } on Object {
      route = '/roadmap';
    } finally {
      _opening = false;
      if (mounted &&
          !_isResettingPassword &&
          notifications.pendingTarget == target) {
        notifications.consume(target);
        appRouter.go(route);
      }
      if (mounted) _scheduleNotification();
    }
  }

  @override
  Widget build(BuildContext context) {
    final settings = ref.watch(appSettingsProvider);
    ref.listen(appSettingsProvider, (previous, next) {
      if (previous?.localeCode != next.localeCode) _notifications?.refresh();
    });

    return MaterialApp.router(
      title: 'BilimYöl Smart Edu',
      debugShowCheckedModeBanner: false,
      theme: AppTheme.lightTheme,
      darkTheme: AppTheme.darkTheme,
      themeMode: settings.themeMode,
      locale: settings.locale,
      supportedLocales: AppStrings.supportedLocales,
      localizationsDelegates: AppStrings.localizationsDelegates,
      routerConfig: appRouter,
    );
  }
}
