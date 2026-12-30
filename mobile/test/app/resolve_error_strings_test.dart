import 'package:bilimyol_mobile/app/app.dart';
import 'package:bilimyol_mobile/core/l10n/app_strings.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  group('resolveAppErrorStrings & EN game title', () {
    test('honors explicit uz, ru, and en locale codes over platform locale', () {
      expect(
        resolveAppErrorStrings('uz', platformLanguageCode: 'ru').languageCode,
        equals('uz'),
      );
      expect(
        resolveAppErrorStrings('uz', platformLanguageCode: 'en').languageCode,
        equals('uz'),
      );
      expect(
        resolveAppErrorStrings('ru', platformLanguageCode: 'en').languageCode,
        equals('ru'),
      );
      expect(
        resolveAppErrorStrings('en', platformLanguageCode: 'ru').languageCode,
        equals('en'),
      );
    });

    test('falls back to platform locale when no explicit locale is chosen', () {
      for (final emptyCode in <String?>[null, '', 'system']) {
        expect(
          resolveAppErrorStrings(
            emptyCode,
            platformLanguageCode: 'ru',
          ).languageCode,
          equals('ru'),
        );
        expect(
          resolveAppErrorStrings(
            emptyCode,
            platformLanguageCode: 'en',
          ).languageCode,
          equals('en'),
        );
        expect(
          resolveAppErrorStrings(
            emptyCode,
            platformLanguageCode: 'uz',
          ).languageCode,
          equals('uz'),
        );
        expect(
          resolveAppErrorStrings(
            emptyCode,
            platformLanguageCode: 'de',
          ).languageCode,
          equals('uz'),
        );
      }
    });

    test('unifies EN mini-game title to Light Flight', () {
      expect(AppStrings.en.ziyoParvoziTitle, equals('Light Flight'));
      expect(AppStrings.ru.ziyoParvoziTitle, equals('Полёт знаний'));
      expect(AppStrings.uz.ziyoParvoziTitle, equals('Ziyo parvozi'));
    });
  });
}
