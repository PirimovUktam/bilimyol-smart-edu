import 'package:supabase_flutter/supabase_flutter.dart';

class SupabaseConfig {
  /// Values are supplied at compile time with `--dart-define` or
  /// `--dart-define-from-file`.
  static const String supabaseUrl = String.fromEnvironment('SUPABASE_URL');
  static const String supabaseAnonKey = String.fromEnvironment(
    'SUPABASE_ANON_KEY',
  );

  /// Compile-time check so Dart AOT tree-shaking eliminates full in-memory
  /// answer banks (`.g.dart`, offline seed lessons/questions) from production
  /// remote release builds (`--dart-define=SUPABASE_URL=...`), while keeping
  /// local dev/test builds (`flutter test`, offline demo) 100% functional.
  static const bool kCompileTimeRemoteConfigured =
      supabaseUrl != '' && supabaseAnonKey != '';
  static const bool kIncludeInMemoryBanks = bool.fromEnvironment(
    'INCLUDE_IN_MEMORY_BANKS',
    defaultValue: !kCompileTimeRemoteConfigured,
  );
  static const passwordRecoveryUrl =
      'uz.bilimyol.mobile://auth/reset-password';
  static const oauthCallbackUrl = 'uz.bilimyol.mobile://auth/callback';

  static bool isConfigured = false;

  /// True when real backend credentials were supplied, even if client
  /// initialization failed. This prevents an online outage from being treated
  /// as demo mode and exposing bundled answer keys or accepting local scores.
  static bool hasRemoteConfiguration = false;

  static Future<void> initialize() async {
    hasRemoteConfiguration =
        supabaseUrl.isNotEmpty &&
        supabaseAnonKey.isNotEmpty &&
        !supabaseUrl.contains('bilimyol-demo') &&
        !supabaseAnonKey.contains('demo-anon-key');

    if (!hasRemoteConfiguration) {
      isConfigured = false;
      return;
    }

    try {
      await Supabase.initialize(
        url: supabaseUrl,
        publishableKey: supabaseAnonKey,
        authOptions: const FlutterAuthClientOptions(
          authFlowType: AuthFlowType.pkce,
        ),
      );
      isConfigured = true;
    } catch (_) {
      isConfigured = false;
    }
  }

  static SupabaseClient? get client {
    if (!isConfigured) return null;
    try {
      return Supabase.instance.client;
    } catch (_) {
      return null;
    }
  }
}
