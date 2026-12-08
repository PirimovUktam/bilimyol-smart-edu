import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../core/l10n/app_strings.dart';
import '../core/theme/app_theme.dart';
import '../core/widgets/force_update_screen.dart';
import 'providers.dart';
import 'router.dart';

class BilimYolApp extends ConsumerWidget {
  const BilimYolApp({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final settings = ref.watch(appSettingsProvider);
    final versionGate = ref.watch(appVersionGateProvider).valueOrNull;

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
        if (versionGate != null && versionGate.requiresForceUpdate) {
          return ForceUpdateScreen(
            decision: versionGate,
            onRetry: () async {
              ref.invalidate(appVersionGateProvider);
              await ref.read(appVersionGateProvider.future);
            },
          );
        }
        return child ?? const SizedBox.shrink();
      },
    );
  }
}
