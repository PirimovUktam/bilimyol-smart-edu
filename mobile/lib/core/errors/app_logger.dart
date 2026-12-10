import 'package:flutter/foundation.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../auth/auth_error_message.dart';

/// Minimal structured diagnostic logger for unexpected runtime catch blocks
/// (`FIX-P3-05`). Redacts bearer tokens, JWTs, API/secret keys, URL userinfo,
/// and sensitive auth key-value pairs before clipping to 240 chars in debug
/// builds; release builds emit only runtime type and error code.
final class AppLogger {
  const AppLogger._();

  static const int _maxLength = 240;

  static final RegExp _bearerPattern = RegExp(
    r'''\bBearer\s+[^\s,;'"&)]+''',
    caseSensitive: false,
  );
  static final RegExp _jwtPattern = RegExp(
    r'\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]*)?',
  );
  static final RegExp _supabaseSecretPattern = RegExp(
    r'\bsb_secret_[A-Za-z0-9_-]+',
    caseSensitive: false,
  );
  static final RegExp _googleKeyPattern = RegExp(r'\bAIza[0-9A-Za-z_-]{12,}');
  static final RegExp _urlUserInfoPattern = RegExp(
    r'([a-zA-Z][a-zA-Z0-9+.-]*://)[^\s/@]+@',
  );
  static final RegExp _cookieHeaderPattern = RegExp(
    r'''(\b(?:set-cookie|cookie)\b["']?\s*[:=]\s*)(?:"(?:\\.|[^"\\\r\n])*"|'(?:\\.|[^'\\\r\n])*'|[^\r\n"'}]+)''',
    caseSensitive: false,
  );
  static final RegExp _sensitivePairPattern = RegExp(
    r'''(\b(?:access_token|refresh_token|id_token|token_hash|api_?key|authorization|client_secret|password|auth_code|pkce_code|oob_code)\b["']?\s*[:=]\s*)(?:"(?:\\.|[^"\\\r\n])*"|'(?:\\.|[^'\\\r\n])*'|[^\s&,;)}\]]+)''',
    caseSensitive: false,
  );
  static final RegExp _oauthCodePattern = RegExp(
    r'''((?:[?&]\s*code\s*=|["']code["']\s*:\s*))(?:"(?:\\.|[^"\\\r\n])*"|'(?:\\.|[^'\\\r\n])*'|[^\s&,;)}\]]+)''',
    caseSensitive: false,
  );
  static final RegExp _whitespacePattern = RegExp(r'\s+');

  static String redact(String input) {
    return input
        .replaceAll(_bearerPattern, 'Bearer [REDACTED]')
        .replaceAll(_jwtPattern, '[REDACTED_JWT]')
        .replaceAll(_supabaseSecretPattern, '[REDACTED_SECRET]')
        .replaceAll(_googleKeyPattern, '[REDACTED_KEY]')
        .replaceAllMapped(_urlUserInfoPattern, (m) => '${m.group(1)}[REDACTED]@')
        .replaceAllMapped(
          _cookieHeaderPattern,
          (m) => '${m.group(1)}[REDACTED]',
        )
        .replaceAllMapped(
          _sensitivePairPattern,
          (m) => '${m.group(1)}[REDACTED]',
        )
        .replaceAllMapped(
          _oauthCodePattern,
          (m) => '${m.group(1)}[REDACTED]',
        )
        .replaceAll(_whitespacePattern, ' ')
        .trim();
  }

  static String? _errorCode(Object error) {
    final authCode = authErrorCode(error);
    if (authCode != null && authCode.isNotEmpty) return authCode;
    if (error is PostgrestException) {
      final pgCode = error.code;
      if (pgCode != null && pgCode.isNotEmpty) return pgCode;
    }
    return null;
  }

  static String _summarize(Object error) {
    final type = error.runtimeType.toString();
    final code = _errorCode(error);
    final codeSuffix = code == null ? '' : '[$code]';
    if (!kDebugMode) {
      return '$type$codeSuffix';
    }
    final sanitized = redact(error.toString());
    final clipped = sanitized.length > _maxLength
        ? '${sanitized.substring(0, _maxLength)}...'
        : sanitized;
    return '$type$codeSuffix: $clipped';
  }

  static void warn(
    String scope,
    String message, [
    Object? error,
    StackTrace? stackTrace,
  ]) {
    final suffix = error == null ? '' : ' (${_summarize(error)})';
    debugPrint('[$scope] $message$suffix');
    if (kDebugMode && stackTrace != null) {
      debugPrintStack(stackTrace: stackTrace, maxFrames: 4);
    }
  }

  static void error(
    String scope,
    String message, [
    Object? error,
    StackTrace? stackTrace,
  ]) {
    final suffix = error == null ? '' : ' (${_summarize(error)})';
    debugPrint('[$scope] $message$suffix');
    if (kDebugMode && stackTrace != null) {
      debugPrintStack(stackTrace: stackTrace, maxFrames: 6);
    }
  }
}
