import 'dart:io';

import 'package:bilimyol_mobile/app/app.dart';
import 'package:bilimyol_mobile/app/providers.dart';
import 'package:bilimyol_mobile/core/config/app_version_config.dart';
import 'package:bilimyol_mobile/core/config/supabase_config.dart';
import 'package:bilimyol_mobile/core/l10n/app_strings.dart';
import 'package:bilimyol_mobile/core/storage/local_storage_service.dart';
import 'package:bilimyol_mobile/core/theme/app_theme.dart';
import 'package:bilimyol_mobile/core/widgets/force_update_screen.dart';
import 'package:bilimyol_mobile/data/services/app_version_gate_service.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  group('W6-B2 FIX-P1-54: AppVersionConfig & pubspec sync', () {
    test('default compile-time build & version match mobile/pubspec.yaml', () {
      final pubspecFile = File('pubspec.yaml').existsSync()
          ? File('pubspec.yaml')
          : File('mobile/pubspec.yaml');
      expect(pubspecFile.existsSync(), isTrue);
      final pubspec = pubspecFile.readAsStringSync();
      final match = RegExp(
        r'^version:\s*([0-9]+\.[0-9]+\.[0-9]+(?:-[A-Za-z0-9.-]+)?)\+([0-9]+)\s*(?:#.*)?$',
        multiLine: true,
      ).firstMatch(pubspec);
      expect(match, isNotNull);
      expect(AppVersionConfig.currentVersionName, match!.group(1));
      expect(AppVersionConfig.currentBuildNumber, int.parse(match.group(2)!));
    });

    test('evaluateVersionGate enforces strict build boundaries and marks authoritative', () {
      const policy = AppClientVersionPolicy(
        platform: 'ios',
        minSupportedBuild: 5,
        recommendedBuild: 8,
        minSupportedVersion: '1.2.0',
        storeUrl: 'https://apps.apple.com/app/bilimyol/id123456789',
      );

      final blocked = AppVersionConfig.evaluateVersionGate(
        currentBuild: 4,
        policy: policy,
      );
      expect(blocked.status, AppVersionGateStatus.forceUpdateRequired);
      expect(blocked.requiresForceUpdate, isTrue);
      expect(blocked.isAuthoritative, isTrue);

      final atMin = AppVersionConfig.evaluateVersionGate(
        currentBuild: 5,
        policy: policy,
      );
      expect(atMin.status, AppVersionGateStatus.updateRecommended);
      expect(atMin.requiresForceUpdate, isFalse);
      expect(atMin.isAuthoritative, isTrue);

      final atRecommended = AppVersionConfig.evaluateVersionGate(
        currentBuild: 8,
        policy: policy,
      );
      expect(atRecommended.status, AppVersionGateStatus.upToDate);
      expect(atRecommended.requiresForceUpdate, isFalse);
      expect(atRecommended.isAuthoritative, isTrue);

      final aboveRecommended = AppVersionConfig.evaluateVersionGate(
        currentBuild: 12,
        policy: policy,
      );
      expect(aboveRecommended.status, AppVersionGateStatus.upToDate);
      expect(aboveRecommended.requiresForceUpdate, isFalse);
      expect(aboveRecommended.isAuthoritative, isTrue);
    });

    test('parseAllowedStoreUri enforces exact 1:1 parity with SQL app_client_config_store_url_check', () {
      expect(
        AppVersionConfig.parseAllowedStoreUri(
          'https://play.google.com/store/apps/details?id=uz.bilimyol.mobile',
        )?.host,
        'play.google.com',
      );
      expect(
        AppVersionConfig.parseAllowedStoreUri(
          'https://apps.apple.com/uz/app/bilimyol/id000000001',
        )?.host,
        'apps.apple.com',
      );
      expect(
        AppVersionConfig.parseAllowedStoreUri('https://bilimyol.uz')?.host,
        'bilimyol.uz',
      );
      expect(
        AppVersionConfig.parseAllowedStoreUri('https://bilimyol.uz/download')
            ?.host,
        'bilimyol.uz',
      );
      expect(
        AppVersionConfig.parseAllowedStoreUri(
          'https://www.bilimyol.uz/download',
        )?.host,
        'www.bilimyol.uz',
      );

      final paddedOver512 =
          ' ${' ' * 500}https://play.google.com/store/apps/details?id=1';
      final longPathOver512 = 'https://play.google.com/${'a' * 500}';

      for (final unsafe in <String>[
        '',
        '   ',
        'http://play.google.com/store/apps/details?id=uz.bilimyol.mobile',
        'javascript:alert(1)',
        'https://play.google.com.evil.example/store',
        'https://sub.bilimyol.uz/download',
        'https://evil.example/apps.apple.com',
        'https://user:pass@play.google.com/store',
        'https://@play.google.com/store',
        'https://play.google.com:8443/store',
        'https://play.google.com:443/store',
        'https://play.google.com:/store',
        r'https://play.google.com\@evil.example',
        r'https:\\play.google.com/store',
        r'https://play.google.com/\evil',
        'https://play.google.com/store\n',
        'https://play.google.com/store\r\n',
        ' https://play.google.com/store',
        'https://play.google.com/store ',
        'https://play.google.com/store\r\nx',
        'https://play.google.com/store\x00x',
        'https://play.google.com/store\tx',
        'https://play.google.com/store x',
        'https://play.google.com/store\u202ex',
        'https://play.google.com/store"x',
        'HTTPS://PLAY.GOOGLE.COM/store',
        'https://play.google.com?id=1',
        'https://play.google.com#top',
        paddedOver512,
        longPathOver512,
        'uz.bilimyol.mobile://auth/callback?code=abc',
      ]) {
        expect(
          AppVersionConfig.parseAllowedStoreUri(unsafe),
          isNull,
          reason: 'Expected unsafe URL to be rejected: ${unsafe.replaceAll('\n', '<LF>').replaceAll('\r', '<CR>')}',
        );
      }
    });

    test('resolveMobilePlatformKey maps android & ios only', () {
      expect(
        AppVersionConfig.resolveMobilePlatformKey(TargetPlatform.android),
        'android',
      );
      expect(
        AppVersionConfig.resolveMobilePlatformKey(TargetPlatform.iOS),
        'ios',
      );
      expect(
        AppVersionConfig.resolveMobilePlatformKey(TargetPlatform.windows),
        isNull,
      );
      expect(
        AppVersionConfig.resolveMobilePlatformKey(TargetPlatform.linux),
        isNull,
      );
      expect(
        AppVersionConfig.resolveMobilePlatformKey(TargetPlatform.macOS),
        isNull,
      );
    });

    test('AppClientVersionPolicy.tryParse rejects malformed, NaN/Infinity, and fractional values cleanly', () {
      expect(AppClientVersionPolicy.tryParse(null), isNull);
      expect(AppClientVersionPolicy.tryParse('not-a-map'), isNull);
      expect(
        AppClientVersionPolicy.tryParse({
          'platform': 'desktop',
          'min_supported_build': 2,
          'recommended_build': 2,
          'min_supported_version': '1.0.0',
        }),
        isNull,
      );
      expect(
        AppClientVersionPolicy.tryParse({
          'platform': 'android',
          'min_supported_build': 0,
          'recommended_build': 1,
          'min_supported_version': '1.0.0',
        }),
        isNull,
      );
      for (final badNum in <Object>[
        double.nan,
        double.infinity,
        double.negativeInfinity,
        3.9,
        -2,
      ]) {
        expect(
          AppClientVersionPolicy.tryParse({
            'platform': 'android',
            'min_supported_build': badNum,
            'recommended_build': 2,
            'min_supported_version': '1.0.0',
          }),
          isNull,
          reason: 'min_supported_build=$badNum must return null without throwing',
        );
        expect(
          AppClientVersionPolicy.tryParse({
            'platform': 'android',
            'min_supported_build': 2,
            'recommended_build': badNum,
            'min_supported_version': '1.0.0',
          }),
          isNull,
          reason: 'recommended_build=$badNum must return null without throwing',
        );
      }

      final valid = AppClientVersionPolicy.tryParse({
        'platform': 'android',
        'min_supported_build': 3.0, // exact whole double accepted cleanly
        'recommended_build': 2, // normalized up to min_supported_build
        'min_supported_version': '1.1.0\n', // invalid newline falls back to 1.0.0
        'store_url': 'https://play.google.com/store\n', // rejected -> empty
        'message_uz': 'A' * 600,
        'message_ru': 'Обновите',
      });
      expect(valid, isNotNull);
      expect(valid!.minSupportedBuild, 3);
      expect(valid.recommendedBuild, 3);
      expect(valid.minSupportedVersion, '1.0.0');
      expect(valid.storeUrl, '');
      expect(valid.messageUz.length, 500);
      expect(valid.messageRu, 'Обновите');
    });
  });

  group('W6-B2 FIX-P1-54: AppVersionGateService fail-open & RPC logic', () {
    test('returns authoritative forceUpdateRequired when server min_supported_build > currentBuild', () async {
      final service = AppVersionGateService(
        currentBuildNumber: 1,
        platformOverride: TargetPlatform.iOS,
        remoteFetcher: (platform) async {
          expect(platform, 'ios');
          return <String, dynamic>{
            'platform': 'ios',
            'min_supported_build': 4,
            'recommended_build': 5,
            'min_supported_version': '1.3.0',
            'store_url': 'https://apps.apple.com/app/bilimyol/id123456789',
            'message_uz': 'Muhim xavfsizlik yangilanishi.',
            'message_ru': 'Важное обновление безопасности.',
          };
        },
      );

      final decision = await service.checkVersionGate();
      expect(decision.requiresForceUpdate, isTrue);
      expect(decision.isAuthoritative, isTrue);
      expect(decision.policy?.minSupportedBuild, 4);
      expect(decision.policy?.minSupportedVersion, '1.3.0');
    });

    test('fails open with isAuthoritative=false on network errors, timeouts, or non-mobile platform', () async {
      final errorService = AppVersionGateService(
        currentBuildNumber: 1,
        platformOverride: TargetPlatform.android,
        remoteFetcher: (_) async => throw const SocketException('offline'),
      );
      final errDecision = await errorService.checkVersionGate();
      expect(errDecision.requiresForceUpdate, isFalse);
      expect(errDecision.isAuthoritative, isFalse);

      final timeoutService = AppVersionGateService(
        currentBuildNumber: 1,
        platformOverride: TargetPlatform.android,
        timeout: const Duration(milliseconds: 20),
        remoteFetcher: (_) async {
          await Future<void>.delayed(const Duration(milliseconds: 200));
          return <String, dynamic>{
            'platform': 'android',
            'min_supported_build': 99,
            'recommended_build': 99,
            'min_supported_version': '9.0.0',
          };
        },
      );
      final timeoutDecision = await timeoutService.checkVersionGate();
      expect(timeoutDecision.requiresForceUpdate, isFalse);
      expect(timeoutDecision.isAuthoritative, isFalse);

      final desktopService = AppVersionGateService(
        currentBuildNumber: 1,
        platformOverride: TargetPlatform.windows,
        remoteFetcher: (_) async =>
            fail('Should not fetch on unsupported desktop platform'),
      );
      expect((await desktopService.checkVersionGate()).requiresForceUpdate, isFalse);

      final defaultService = AppVersionGateService(
        currentBuildNumber: 1,
        platformOverride: TargetPlatform.android,
      );
      expect((await defaultService.checkVersionGate()).requiresForceUpdate, isFalse);
    });
  });

  group('W6-B2 FIX-P1-54: ForceUpdateScreen UI & BilimYolApp blocking gate', () {
    testWidgets('renders localized uz & ru copy, launches store URL, handles clipboard fallback & clipboard failure', (tester) async {
      Uri? launchedUri;
      var retryTapped = 0;
      String? copiedText;
      var throwOnClipboard = false;

      TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
          .setMockMethodCallHandler(SystemChannels.platform, (call) async {
        if (call.method == 'Clipboard.setData') {
          if (throwOnClipboard) {
            throw PlatformException(code: 'clipboard_denied');
          }
          copiedText =
              (call.arguments as Map<Object?, Object?>)['text'] as String?;
        }
        return null;
      });
      addTearDown(() {
        TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
            .setMockMethodCallHandler(SystemChannels.platform, null);
      });

      const decision = AppVersionGateDecision(
        status: AppVersionGateStatus.forceUpdateRequired,
        currentBuild: 1,
        currentVersionName: '1.0.0',
        policy: AppClientVersionPolicy(
          platform: 'android',
          minSupportedBuild: 3,
          recommendedBuild: 4,
          minSupportedVersion: '1.2.0',
          storeUrl:
              'https://play.google.com/store/apps/details?id=uz.bilimyol.mobile',
          messageUz: 'Yangi dars formatlari uchun ilovani yangilang.',
          messageRu: 'Обновите приложение для новых форматов уроков.',
        ),
      );

      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.lightTheme,
          locale: const Locale('uz'),
          supportedLocales: AppStrings.supportedLocales,
          localizationsDelegates: AppStrings.localizationsDelegates,
          home: ForceUpdateScreen(
            decision: decision,
            onOpenStore: (uri) async {
              launchedUri = uri;
              return true;
            },
            onRetry: () async {
              retryTapped++;
              return true;
            },
          ),
        ),
      );
      await tester.pumpAndSettle();

      final popScope = tester.widget<PopScope<dynamic>>(find.byType(PopScope));
      expect(popScope.canPop, isFalse);
      expect(find.textContaining('Majburiy yangilanish'), findsOneWidget);
      expect(
        find.text('Yangi dars formatlari uchun ilovani yangilang.'),
        findsOneWidget,
      );
      expect(find.textContaining('1.0.0+1'), findsOneWidget);
      expect(find.textContaining('1.2.0+3'), findsOneWidget);

      await tester.tap(find.text('Ilovani yangilash'));
      await tester.pumpAndSettle();
      expect(
        launchedUri?.toString(),
        'https://play.google.com/store/apps/details?id=uz.bilimyol.mobile',
      );

      await tester.tap(find.text('Qayta tekshirish'));
      await tester.pumpAndSettle();
      expect(retryTapped, 1);

      // Russian locale + launcher failure triggers clipboard fallback.
      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.lightTheme,
          locale: const Locale('ru'),
          supportedLocales: AppStrings.supportedLocales,
          localizationsDelegates: AppStrings.localizationsDelegates,
          home: ForceUpdateScreen(
            decision: decision,
            onOpenStore: (_) async => false,
            onRetry: () async => false,
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.textContaining('Обязательное обновление'), findsOneWidget);
      await tester.tap(find.text('Обновить приложение'));
      await tester.pumpAndSettle();
      expect(
        copiedText,
        'https://play.google.com/store/apps/details?id=uz.bilimyol.mobile',
      );
      expect(find.textContaining('скопирована'), findsOneWidget);

      // If Clipboard.setData throws, never claim link was copied; show manual store hint.
      throwOnClipboard = true;
      await tester.tap(find.text('Обновить приложение'));
      await tester.pumpAndSettle();
      expect(find.textContaining('скопирована'), findsNothing);
      expect(find.textContaining('Откройте Google Play'), findsOneWidget);

      // Failed retry displays localized error notice without throwing.
      final ruRetry = find.text('Проверить снова');
      await tester.ensureVisible(ruRetry);
      await tester.tap(ruRetry);
      await tester.pumpAndSettle();
      expect(find.textContaining('Не удалось связаться с сервером'), findsOneWidget);
    });

    testWidgets('fits 320x568 @ 2.0x text scaling in dark mode with long prerelease version and 0 overflow', (tester) async {
      tester.view.physicalSize = const Size(320, 568);
      tester.view.devicePixelRatio = 1.0;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);

      const decision = AppVersionGateDecision(
        status: AppVersionGateStatus.forceUpdateRequired,
        currentBuild: 12,
        currentVersionName: '1.0.0-alpha.1',
        policy: AppClientVersionPolicy(
          platform: 'ios',
          minSupportedBuild: 999,
          recommendedBuild: 1000,
          minSupportedVersion: '12.34.56-release-candidate.1',
          storeUrl: 'https://apps.apple.com/uz/app/bilimyol/id123456789',
        ),
      );

      await tester.pumpWidget(
        MaterialApp(
          theme: AppTheme.lightTheme,
          darkTheme: AppTheme.darkTheme,
          themeMode: ThemeMode.dark,
          locale: const Locale('uz'),
          supportedLocales: AppStrings.supportedLocales,
          localizationsDelegates: AppStrings.localizationsDelegates,
          builder: (context, child) => MediaQuery(
            data: MediaQuery.of(context).copyWith(
              textScaler: const TextScaler.linear(2.0),
            ),
            child: child!,
          ),
          home: ForceUpdateScreen(
            decision: decision,
            onRetry: () async => true,
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(tester.takeException(), isNull);
      expect(find.text('12.34.56-release-candidate.1+999'), findsOneWidget);
    });

    testWidgets('BilimYolApp mounts real Navigator/Overlay/ModalRoute, retains lock on offline Retry, and unlocks only on authoritative upToDate', (tester) async {
      SharedPreferences.setMockInitialValues({
        'bilimyol_product_tour_completed': true,
      });
      final storage = await LocalStorageService.load();

      var minBuild = 5;
      var offline = false;
      final fakeService = AppVersionGateService(
        currentBuildNumber: 1,
        platformOverride: TargetPlatform.iOS,
        remoteFetcher: (_) async {
          if (offline) throw const SocketException('airplane mode');
          return <String, dynamic>{
            'platform': 'ios',
            'min_supported_build': minBuild,
            'recommended_build': minBuild,
            'min_supported_version': '1.4.0',
            'store_url': '',
          };
        },
      );

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            localStorageServiceProvider.overrideWithValue(storage),
            initialAppSettingsProvider.overrideWithValue(
              const AppSettingsState(
                localeCode: 'uz',
                themeMode: ThemeMode.light,
                productTourCompleted: true,
              ),
            ),
            appVersionGateServiceProvider.overrideWithValue(fakeService),
            appVersionGateEnforcedInTestsProvider.overrideWithValue(true),
          ],
          child: const BilimYolApp(),
        ),
      );
      await tester.pumpAndSettle();

      final gateFinder = find.byType(ForceUpdateScreen);
      expect(gateFinder, findsOneWidget);
      expect(find.textContaining('App Store ilovasini ochib'), findsOneWidget);

      // Verify ModalRoute & Overlay are genuinely present (PopScope is active, not a no-op).
      final gateContext = tester.element(gateFinder);
      expect(ModalRoute.of(gateContext), isNotNull);
      expect(Overlay.maybeOf(gateContext), isNotNull);

      // Airplane mode + Retry must NOT dismiss an already-confirmed force-update gate!
      offline = true;
      final retryFinder = find.text('Qayta tekshirish');
      await tester.ensureVisible(retryFinder);
      await tester.tap(retryFinder);
      await tester.pumpAndSettle();

      expect(find.byType(ForceUpdateScreen), findsOneWidget);
      expect(find.textContaining('Server bilan bog‘lanib bo‘lmadi'), findsOneWidget);

      // Reconnect & admin rolls back min_supported_build to 1 -> authoritative unlock succeeds.
      offline = false;
      minBuild = 1;
      await tester.ensureVisible(retryFinder);
      await tester.tap(retryFinder);
      await tester.pumpAndSettle();

      expect(find.byType(ForceUpdateScreen), findsNothing);
    });

    testWidgets('BilimYolApp fails open on offline cold boot, then locks when auth/init recovers online', (tester) async {
      SharedPreferences.setMockInitialValues({
        'bilimyol_product_tour_completed': true,
      });
      final storage = await LocalStorageService.load();
      addTearDown(SupabaseConfig.resetForTesting);

      var offline = true;
      final fakeService = AppVersionGateService(
        currentBuildNumber: 1,
        platformOverride: TargetPlatform.android,
        remoteFetcher: (_) async {
          if (offline) throw const SocketException('cold boot offline');
          return <String, dynamic>{
            'platform': 'android',
            'min_supported_build': 9,
            'recommended_build': 9,
            'min_supported_version': '2.0.0',
            'store_url':
                'https://play.google.com/store/apps/details?id=uz.bilimyol.mobile',
          };
        },
      );

      await tester.pumpWidget(
        ProviderScope(
          overrides: [
            localStorageServiceProvider.overrideWithValue(storage),
            initialAppSettingsProvider.overrideWithValue(
              const AppSettingsState(
                localeCode: 'uz',
                themeMode: ThemeMode.light,
                productTourCompleted: true,
              ),
            ),
            appVersionGateServiceProvider.overrideWithValue(fakeService),
            appVersionGateEnforcedInTestsProvider.overrideWithValue(true),
          ],
          child: const BilimYolApp(),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.byType(ForceUpdateScreen), findsNothing);

      // Connectivity recovers and auth/init revision updates -> gate re-checks & locks.
      offline = false;
      SupabaseConfig.setAuthUserIdForTesting('user-reconnected');
      await tester.pumpAndSettle();

      expect(find.byType(ForceUpdateScreen), findsOneWidget);
      expect(find.textContaining('2.0.0+9'), findsOneWidget);
    });
  });
}
