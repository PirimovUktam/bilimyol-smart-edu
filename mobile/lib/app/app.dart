import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../core/l10n/app_strings.dart';
import '../core/theme/app_theme.dart';
import '../core/widgets/force_update_screen.dart';
import 'providers.dart';
import 'router.dart';

class BilimYolApp extends ConsumerStatefulWidget {
  const BilimYolApp({super.key});

  @override
  ConsumerState<BilimYolApp> createState() => _BilimYolAppState();
}

class _BilimYolAppState extends ConsumerState<BilimYolApp>
    with WidgetsBindingObserver {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      unawaited(ref.read(appVersionGateProvider.notifier).check());
    }
  }

  @override
  Widget build(BuildContext context) {
    final settings = ref.watch(appSettingsProvider);
    final versionGate = ref.watch(appVersionGateProvider);

    return MaterialApp.router(
      title: 'BilimYo‘l Smart Edu',
      debugShowCheckedModeBanner: false,
      theme: AppTheme.lightTheme,
      darkTheme: AppTheme.darkTheme,
      themeMode: settings.themeMode,
      locale: settings.locale,
      supportedLocales: AppStrings.supportedLocales,
      localizationsDelegates: AppStrings.localizationsDelegates,
      routerConfig: appRouter,
      builder: (context, child) {
        if (versionGate.requiresForceUpdate) {
          // Wrap inside a dedicated single-page Navigator so Overlay.of(context)
          // and ModalRoute.of(context) exist and PopScope(canPop: false) truly
          // registers a PopEntry while keeping appRouter unmounted.
          return Navigator(
            pages: [
              MaterialPage<void>(
                key: const ValueKey<String>('bilimyol-force-update-gate'),
                child: ForceUpdateScreen(
                  decision: versionGate,
                  onRetry: () => ref
                      .read(appVersionGateProvider.notifier)
                      .check(force: true),
                ),
              ),
            ],
            onDidRemovePage: (page) {},
          );
        }
        return child ?? const SizedBox.shrink();
      },
    );
  }
}
