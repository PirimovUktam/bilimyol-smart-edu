import 'dart:io';

import 'package:bilimyol_mobile/app/app.dart';
import 'package:bilimyol_mobile/app/providers.dart';
import 'package:bilimyol_mobile/core/config/app_version_config.dart';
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
        r'^version:\s*([0-9]+\.[0-9]+\.[0-9]+)\+([0-9]+)\s*$',
        multiLine: true,
      ).firstMatch(pubspec);
      expect(match, isNotNull);
      expect(AppVersionConfig.currentVersionName, match!.group(1));
      expect(AppVersionConfig.currentBuildNumber, int.parse(match.group(2)!));
    });

    test('evaluateVersionGate enforces strict build boundaries', () {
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

      final atMin = AppVersionConfig.evaluateVersionGate(
        currentBuild: 5,
        policy: policy,
      );
      expect(atMin.status, AppVersionGateStatus.updateRecommended);
      expect(atMin.requiresForceUpdate, isFalse);

      final atRecommended = AppVersionConfig.evaluateVersionGate(
        currentBuild: 8,
        policy: policy,
      );
      expect(atRecommended.status, AppVersionGateStatus.upToDate);
      expect(atRecommended.requiresForceUpdate, isFalse);

      final aboveRecommended = AppVersionConfig.evaluateVersionGate(
        currentBuild: 12,
        policy: policy,
      );
      expect(aboveRecommended.status, AppVersionGateStatus.upToDate);
      expect(aboveRecommended.requiresForceUpdate, isFalse);
    });

    test('parseAllowedStoreUri allows only HTTPS official store & bilimyol.uz hosts', () {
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

      for (final unsafe in const [
        '',
        '   ',
        'http://play.google.com/store/apps/details?id=uz.bilimyol.mobile',
        'javascript:alert(1)',
        'https://play.google.com.evil.example/store',
        'https://evil.example/apps.apple.com',
        'https://user:pass@play.google.com/store',
        'https://play.google.com:8443/store',
        'uz.bilimyol.mobile://auth/callback?code=abc',
      ]) {
        expect(
          AppVersionConfig.parseAllowedStoreUri(unsafe),
          isNull,
          reason: 'Expected unsafe URL to be rejected: $unsafe',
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

    test('AppClientVersionPolicy.tryParse rejects malformed or invalid rows', () {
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
      final valid = AppClientVersionPolicy.tryParse({
        'platform': 'android',
        'min_supported_build': 3,
        'recommended_build': 2, // normalized up to min_supported_build
        'min_supported_version': '1.1.0',
        'store_url': 'https://evil.example/phish', // stripped to empty
        'message_uz': 'Yangilang',
        'message_ru': 'Обновите',
      });
      expect(valid, isNotNull);
      expect(valid!.minSupportedBuild, 3);
      expect(valid.recommendedBuild, 3);
      expect(valid.storeUrl, '');
      expect(valid.messageUz, 'Yangilang');
      expect(valid.messageRu, 'Обновите');
    });
  });

  group('W6-B2 FIX-P1-54: AppVersionGateService fail-open & RPC logic', () {
    test('returns forceUpdateRequired when server min_supported_build > currentBuild', () async {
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
      expect(decision.policy?.minSupportedBuild, 4);
      expect(decision.policy?.minSupportedVersion, '1.3.0');
    });

    test('fails open to upToDate on network errors, timeouts, empty payload, or non-mobile platform', () async {
      final errorService = AppVersionGateService(
        currentBuildNumber: 1,
        platformOverride: TargetPlatform.android,
        remoteFetcher: (_) async => throw const SocketException('offline'),
      );
      expect((await errorService.checkVersionGate()).requiresForceUpdate, isFalse);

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
      expect((await timeoutService.checkVersionGate()).requiresForceUpdate, isFalse);

      final desktopService = AppVersionGateService(
        currentBuildNumber: 1,
        platformOverride: TargetPlatform.windows,
        remoteFetcher: (_) async => fail('Should not fetch on unsupported desktop platform'),
      );
      expect((await desktopService.checkVersionGate()).requiresForceUpdate, isFalse);

      // Unconfigured / demo default path fails open without throwing.
      final defaultService = AppVersionGateService(
        currentBuildNumber: 1,
        platformOverride: TargetPlatform.android,
      );
      expect((await defaultService.checkVersionGate()).requiresForceUpdate, isFalse);
    });
  });

  group('W6-B2 FIX-P1-54: ForceUpdateScreen UI & BilimYolApp blocking gate', () {
    testWidgets('renders localized uz & ru copy, blocks back pop, launches store URL, and falls back to clipboard', (tester) async {
      Uri? launchedUri;
      var retryTapped = 0;
      String? copiedText;

      TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
          .setMockMethodCallHandler(SystemChannels.platform, (call) async {
        if (call.method == 'Clipboard.setData') {
          copiedText = (call.arguments as Map<Object?, Object?>)['text'] as String?;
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
          storeUrl: 'https://play.google.com/store/apps/details?id=uz.bilimyol.mobile',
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
            },
          ),
        ),
      );
      await tester.pumpAndSettle();

      final popScope = tester.widget<PopScope<dynamic>>(find.byType(PopScope));
      expect(popScope.canPop, isFalse);
      expect(find.textContaining('Majburiy yangilanish'), findsOneWidget);
      expect(find.text('Yangi dars formatlari uchun ilovani yangilang.'), findsOneWidget);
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
            onRetry: () async {},
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.textContaining('Обязательное обновление'), findsOneWidget);
      expect(find.text('Обновите приложение для новых форматов уроков.'), findsOneWidget);

      await tester.tap(find.text('Обновить приложение'));
      await tester.pumpAndSettle();
      expect(
        copiedText,
        'https://play.google.com/store/apps/details?id=uz.bilimyol.mobile',
      );
      expect(find.textContaining('скопирована'), findsOneWidget);
    });

    testWidgets('BilimYolApp displays blocking ForceUpdateScreen and unlocks when retry returns upToDate', (tester) async {
      SharedPreferences.setMockInitialValues({
        'bilimyol_product_tour_completed': true,
      });
      final storage = await LocalStorageService.load();

      var minBuild = 5;
      final fakeService = AppVersionGateService(
        currentBuildNumber: 1,
        platformOverride: TargetPlatform.iOS,
        remoteFetcher: (_) async => <String, dynamic>{
          'platform': 'ios',
          'min_supported_build': minBuild,
          'recommended_build': minBuild,
          'min_supported_version': '1.4.0',
          'store_url': '',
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

      expect(find.byType(ForceUpdateScreen), findsOneWidget);
      expect(find.textContaining('App Store ilovasini ochib'), findsOneWidget);

      // Admin rolls back min_supported_build to 1; tapping Retry unlocks the app.
      minBuild = 1;
      final retryFinder = find.text('Qayta tekshirish');
      await tester.ensureVisible(retryFinder);
      await tester.tap(retryFinder);
      await tester.pumpAndSettle();

      expect(find.byType(ForceUpdateScreen), findsNothing);
    });
  });
}
