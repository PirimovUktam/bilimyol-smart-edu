import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';

import '../l10n/app_strings.dart';
import 'app_logger.dart';

/// Installs global framework, platform-dispatcher, and widget-build error
/// boundaries so uncaught build/async exceptions log structured diagnostics
/// and render a localized (`uz`/`ru`) fallback card instead of Flutter's raw
/// red/grey crash screen (`FIX-P1-36`).
void installGlobalErrorHandlers() {
  final previousFlutterOnError = FlutterError.onError;
  FlutterError.onError = (FlutterErrorDetails details) {
    AppLogger.error(
      'GlobalErrorBoundary',
      'FlutterError (${details.library ?? 'framework'})',
      details.exception,
      details.stack,
    );
    if (previousFlutterOnError != null) {
      previousFlutterOnError(details);
    } else {
      FlutterError.presentError(details);
    }
  };

  PlatformDispatcher.instance.onError = (Object error, StackTrace stack) {
    AppLogger.error(
      'GlobalErrorBoundary',
      'Uncaught platform error',
      error,
      stack,
    );
    return true;
  };

  ErrorWidget.builder = buildSafeErrorFallbackWidget;
}

Widget buildSafeErrorFallbackWidget(FlutterErrorDetails details) {
  return _SafeErrorFallbackCard(details: details);
}

class _SafeErrorFallbackCard extends StatelessWidget {
  final FlutterErrorDetails details;

  const _SafeErrorFallbackCard({required this.details});

  static AppStrings _resolveStrings(BuildContext context) {
    final localized = Localizations.of<AppStrings>(context, AppStrings);
    if (localized != null) return localized;
    final localeCode = Localizations.maybeLocaleOf(context)?.languageCode;
    if (localeCode == 'ru') return AppStrings.ru;
    if (localeCode == 'uz') return AppStrings.uz;
    final platformLang =
        WidgetsBinding.instance.platformDispatcher.locale.languageCode;
    return platformLang == 'ru' ? AppStrings.ru : AppStrings.uz;
  }

  @override
  Widget build(BuildContext context) {
    final s = _resolveStrings(context);
    final title = s.isRu
        ? 'Не удалось отобразить этот блок'
        : 'Ushbu bo‘limni aks ettirib bo‘lmadi';
    final subtitle = s.isRu
        ? 'Произошла непредвиденная ошибка интерфейса. Пожалуйста, обновите экран или вернитесь назад.'
        : 'Interfeysda kutilmagan xatolik yuz berdi. Sahifani yangilang yoki orqaga qayting.';

    return Directionality(
      textDirection: TextDirection.ltr,
      child: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 420),
          child: Container(
            margin: const EdgeInsets.all(16),
            padding: const EdgeInsets.all(18),
            decoration: BoxDecoration(
              color: const Color(0xFFFFFFFF),
              borderRadius: BorderRadius.circular(18),
              border: Border.all(color: const Color(0xFFE2E8F0)),
              boxShadow: const [
                BoxShadow(
                  color: Color(0x0F0F172A),
                  blurRadius: 24,
                  offset: Offset(0, 8),
                ),
              ],
            ),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Icon(
                  Icons.warning_amber_rounded,
                  color: Color(0xFFDC2626),
                  size: 36,
                ),
                const SizedBox(height: 10),
                Text(
                  title,
                  textAlign: TextAlign.center,
                  style: const TextStyle(
                    fontSize: 15,
                    fontWeight: FontWeight.w700,
                    color: Color(0xFF0F172A),
                    decoration: TextDecoration.none,
                  ),
                ),
                const SizedBox(height: 6),
                Text(
                  subtitle,
                  textAlign: TextAlign.center,
                  style: const TextStyle(
                    fontSize: 13,
                    fontWeight: FontWeight.w500,
                    color: Color(0xFF475569),
                    decoration: TextDecoration.none,
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
