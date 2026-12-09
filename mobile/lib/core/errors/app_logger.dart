import 'package:flutter/foundation.dart';

/// Minimal structured diagnostic logger for unexpected runtime catch blocks
/// (`FIX-P3-05`). Truncates message output and avoids printing raw sessions or
/// tokens.
final class AppLogger {
  const AppLogger._();

  static String _summarize(Object error) {
    final type = error.runtimeType.toString();
    final raw = error.toString().replaceAll(RegExp(r'\s+'), ' ').trim();
    final clipped = raw.length > 240 ? '${raw.substring(0, 240)}...' : raw;
    return '$type: $clipped';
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
}
