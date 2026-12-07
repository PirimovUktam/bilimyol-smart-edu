import 'dart:convert';

import 'package:bilimyol_mobile/core/config/supabase_config.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

class _MemoryPkceStorage extends GotrueAsyncStorage {
  final Map<String, String> _values = <String, String>{};

  @override
  Future<String?> getItem({required String key}) async => _values[key];

  @override
  Future<void> removeItem({required String key}) async {
    _values.remove(key);
  }

  @override
  Future<void> setItem({required String key, required String value}) async {
    _values[key] = value;
  }
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  test('clean checkout without compile-time defines stays in explicit demo mode', () async {
    // This test is compiled without SUPABASE_URL/SUPABASE_ANON_KEY. It guards
    // the no-secret path used by a fresh checkout and offline/demo launch.
    SupabaseConfig.isConfigured = false;
    SupabaseConfig.hasRemoteConfiguration = false;

    await SupabaseConfig.initialize();

    expect(SupabaseConfig.hasRemoteConfiguration, isFalse);
    expect(SupabaseConfig.isConfigured, isFalse);
    expect(SupabaseConfig.client, isNull);
  });

  test('resetForTesting allows sequential initialize cycles without leaving a disposed client', () async {
    SharedPreferences.setMockInitialValues({});
    addTearDown(() async {
      SupabaseConfig.testRemoteInitOverride = null;
      await SupabaseConfig.resetForTesting();
    });

    SupabaseConfig.testRemoteInitOverride = (
      url: 'http://127.0.0.1:54321',
      anonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJyb2xlIjoiYW5vbiJ9.sig',
      localStorage: const EmptyLocalStorage(),
      pkceAsyncStorage: _MemoryPkceStorage(),
      httpClient: null,
    );

    await SupabaseConfig.initialize();
    final firstClient = SupabaseConfig.client;
    expect(SupabaseConfig.isConfigured, isTrue);
    expect(SupabaseConfig.hasRemoteConfiguration, isTrue);
    expect(firstClient, isNotNull);
    expect(identical(Supabase.instance.client, firstClient), isTrue);

    await SupabaseConfig.resetForTesting();
    expect(SupabaseConfig.isConfigured, isFalse);
    expect(SupabaseConfig.hasRemoteConfiguration, isFalse);
    expect(SupabaseConfig.client, isNull);

    await SupabaseConfig.initialize();
    final secondClient = SupabaseConfig.client;
    expect(SupabaseConfig.isConfigured, isTrue);
    expect(SupabaseConfig.hasRemoteConfiguration, isTrue);
    expect(secondClient, isNotNull);
    expect(identical(secondClient, firstClient), isFalse);
    expect(identical(Supabase.instance.client, secondClient), isTrue);
  });

  test('isServiceRoleKey decodes base64url JWTs containing - and _ while allowing anon JWTs', () {
    String encodePayload(Map<String, Object?> payload) =>
        base64Url.encode(utf8.encode(jsonEncode(payload))).replaceAll('=', '');

    final servicePayload = encodePayload({
      'role': 'service_role',
      'pad': '>>>???~~~>>>???',
    });
    final anonPayload = encodePayload({
      'role': 'anon',
      'pad': '>>>???~~~>>>???',
    });
    expect(servicePayload, allOf(contains('-'), contains('_')));
    expect(anonPayload, allOf(contains('-'), contains('_')));

    expect(SupabaseConfig.isServiceRoleKey('eyJhbGciOiJIUzI1NiJ9.$servicePayload.sig'), isTrue);
    expect(SupabaseConfig.isServiceRoleKey('sb_secret_test'), isTrue);
    expect(SupabaseConfig.isServiceRoleKey('sb_service_role_key'), isTrue);
    expect(SupabaseConfig.isServiceRoleKey('eyJhbGciOiJIUzI1NiJ9.$anonPayload.sig'), isFalse);
  });
}
