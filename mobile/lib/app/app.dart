import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../core/l10n/app_strings.dart';
import '../core/notifications/native_notifications.dart';
import '../core/theme/app_theme.dart';
import 'providers.dart';
import 'router.dart';

class BilimYolApp extends ConsumerStatefulWidget {
  const BilimYolApp({super.key});

  @override
  ConsumerState<BilimYolApp> createState() => _BilimYolAppState();
}

class _BilimYolAppState extends ConsumerState<BilimYolApp>
    with WidgetsBindingObserver {
  NativeNotifications? _notifications;
  bool _opening = false;

  @override
  void initState() {
    super.initState();
    _notifications = ref.read(nativeNotificationsProvider);
    if (_notifications == null) return;
    WidgetsBinding.instance.addObserver(this);
    _notifications!.addListener(_scheduleNotification);
    appRouter.routeInformationProvider.addListener(_scheduleNotification);
    _scheduleNotification();
  }

  @override
  void dispose() {
    if (_notifications != null) {
      WidgetsBinding.instance.removeObserver(this);
      _notifications!.removeListener(_scheduleNotification);
      appRouter.routeInformationProvider.removeListener(_scheduleNotification);
    }
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) _notifications?.refresh();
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
