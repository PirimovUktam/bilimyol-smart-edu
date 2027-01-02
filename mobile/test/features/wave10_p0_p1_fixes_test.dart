import 'package:flutter_test/flutter_test.dart';
import 'package:bilimyol_mobile/core/media/turkish_media_source.dart';

void main() {
  group('Wave 10 P1 mobile audio resolution', () {
    test('maps canonical and bundled English WAV paths to compressed MP3 assets', () {
      final fromCanonical = resolveTurkishMediaSource(
        '/lesson-media/english/a1-starter-dialogue.wav',
      );
      expect(fromCanonical, isNotNull);
      expect(fromCanonical!.isRemote, isFalse);
      expect(
        fromCanonical.assetPath,
        'assets/lesson_media/english/a1-starter-dialogue.mp3',
      );

      final fromNestedAsset = resolveTurkishMediaSource(
        'assets/lesson_media/english/a1/a1-m1-good-morning.wav',
      );
      expect(fromNestedAsset, isNotNull);
      expect(fromNestedAsset!.isRemote, isFalse);
      expect(
        fromNestedAsset.assetPath,
        'assets/lesson_media/english/a1/a1-m1-good-morning.mp3',
      );

      final fromPlacement = resolveTurkishMediaSource(
        '/lesson-media/english/placement/q_eng_place_listening_a1.wav',
      );
      expect(fromPlacement, isNotNull);
      expect(fromPlacement!.isRemote, isFalse);
      expect(
        fromPlacement.assetPath,
        'assets/lesson_media/english/placement/q_eng_place_listening_a1.mp3',
      );
    });

    test('preserves PNG images and Turkish bundled/remote audio resolution unchanged', () {
      final png = resolveTurkishMediaSource(
        '/lesson-media/english/a1-starter-greeting.png',
      );
      expect(png, isNotNull);
      expect(png!.isRemote, isFalse);
      expect(png.assetPath, 'assets/lesson_media/english/a1-starter-greeting.png');

      final turkishBundled = resolveTurkishMediaSource(
        '/lesson-media/turkish/audio_tr_a1_01.mp3',
      );
      expect(turkishBundled, isNotNull);
      expect(turkishBundled!.isRemote, isFalse);
      expect(
        turkishBundled.assetPath,
        'assets/lesson_media/turkish/audio_tr_a1_01.mp3',
      );
    });
  });
}
