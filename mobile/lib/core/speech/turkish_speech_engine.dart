import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart';
import 'package:speech_to_text/speech_to_text.dart';

class TurkishSpeechAvailability {
  final bool isSupported;
  final bool supportsOnDevice;
  final String localeId;

  const TurkishSpeechAvailability({
    required this.isSupported,
    required this.supportsOnDevice,
    this.localeId = 'tr_TR',
  });

  static const unsupported = TurkishSpeechAvailability(
    isSupported: false,
    supportsOnDevice: false,
  );
}

/// Privacy-first speech recognition boundary for Turkish Speaking Studio.
///
/// - Prefers on-device recognition (`onDevice: true`).
/// - Never records, uploads, or persists any audio files.
/// - Safe graceful fallback in tests and unsupported desktop/web platforms.
abstract interface class TurkishSpeechEngine {
  bool get isListening;

  Future<TurkishSpeechAvailability> checkAvailability();

  Future<bool> startListening({
    required bool onDevice,
    required void Function(String recognizedText, bool isFinal) onResult,
    required void Function(String message) onError,
    required VoidCallback onDone,
  });

  Future<void> stopListening();

  Future<void> dispose();
}

bool _isTestEnvironment() {
  try {
    return WidgetsBinding.instance.runtimeType.toString().contains(
      'TestWidgetsFlutterBinding',
    );
  } catch (_) {
    return true;
  }
}

class SpeechToTextTurkishEngine implements TurkishSpeechEngine {
  SpeechToText? _stt;
  bool _initialized = false;
  String _resolvedLocaleId = 'tr_TR';
  void Function(String message)? _onError;
  VoidCallback? _onDone;

  @override
  bool get isListening => _stt?.isListening ?? false;

  @override
  Future<TurkishSpeechAvailability> checkAvailability() async {
    if (_isTestEnvironment() || kIsWeb) {
      return TurkishSpeechAvailability.unsupported;
    }
    try {
      _stt ??= SpeechToText();
      if (!_initialized) {
        _initialized = await _stt!.initialize(
          onError: (err) => _onError?.call(err.errorMsg),
          onStatus: (status) {
            if (status == 'done' || status == 'notListening') {
              _onDone?.call();
            }
          },
        );
      }
      if (!_initialized) return TurkishSpeechAvailability.unsupported;

      final locales = await _stt!.locales();
      final turkishLocale = locales.where((l) {
        final id = l.localeId.toLowerCase();
        return id == 'tr_tr' || id == 'tr-tr' || id.startsWith('tr');
      }).firstOrNull;
      if (turkishLocale != null) {
        _resolvedLocaleId = turkishLocale.localeId;
      }

      // On Android/iOS, modern OS speech engines support on-device recognition
      // when `SpeechListenOptions(onDevice: true)` is passed; fallback to
      // explicit cloud consent only if on-device fails or is unavailable.
      final supportsOnDevice =
          !kIsWeb &&
          (defaultTargetPlatform == TargetPlatform.iOS ||
              defaultTargetPlatform == TargetPlatform.android);
      return TurkishSpeechAvailability(
        isSupported: true,
        supportsOnDevice: supportsOnDevice,
        localeId: _resolvedLocaleId,
      );
    } catch (_) {
      return TurkishSpeechAvailability.unsupported;
    }
  }

  @override
  Future<bool> startListening({
    required bool onDevice,
    required void Function(String recognizedText, bool isFinal) onResult,
    required void Function(String message) onError,
    required VoidCallback onDone,
  }) async {
    if (_isTestEnvironment() || kIsWeb) return false;
    _onError = onError;
    _onDone = onDone;
    try {
      final availability = await checkAvailability();
      if (!availability.isSupported || _stt == null) return false;
      await _stt!.listen(
        listenOptions: SpeechListenOptions(
          localeId: _resolvedLocaleId,
          listenFor: const Duration(seconds: 20),
          pauseFor: const Duration(seconds: 4),
          onDevice: onDevice,
          listenMode: ListenMode.confirmation,
          partialResults: true,
          cancelOnError: true,
        ),
        onResult: (result) {
          final words = result.recognizedWords.trim();
          if (words.isNotEmpty) {
            onResult(words, result.finalResult);
          }
        },
      );
      return _stt!.isListening;
    } catch (err) {
      onError(err.toString());
      return false;
    }
  }

  @override
  Future<void> stopListening() async {
    try {
      if (_stt?.isListening == true) {
        await _stt!.stop();
      }
    } catch (_) {}
  }

  @override
  Future<void> dispose() async {
    await stopListening();
    try {
      await _stt?.cancel();
    } catch (_) {}
  }
}
