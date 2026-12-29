import 'dart:convert';

import 'package:supabase_flutter/supabase_flutter.dart';

import '../config/supabase_config.dart';

class AccountDeletionException implements Exception {
  final String code;

  const AccountDeletionException(this.code);

  @override
  String toString() => 'AccountDeletionException($code)';
}

String extractAccountDeletionErrorCode(Object? payload) {
  if (payload is Map) {
    final code = payload['error'];
    if (code is String && code.trim().isNotEmpty) {
      return code.trim();
    }
  } else if (payload is String && payload.trim().isNotEmpty) {
    try {
      final decoded = jsonDecode(payload);
      if (decoded is Map) {
        final code = decoded['error'];
        if (code is String && code.trim().isNotEmpty) {
          return code.trim();
        }
      }
    } catch (_) {
      // Fall back to generic deletion_failed below.
    }
  }
  return 'deletion_failed';
}

abstract class AccountDeletionService {
  Future<void> deleteCurrentAccount();
}

class SupabaseAccountDeletionService implements AccountDeletionService {
  const SupabaseAccountDeletionService();

  @override
  Future<void> deleteCurrentAccount() async {
    final client = SupabaseConfig.client;
    if (!SupabaseConfig.hasRemoteConfiguration ||
        client == null ||
        client.auth.currentUser == null) {
      throw const AccountDeletionException('unavailable');
    }

    try {
      final response = await client.functions.invoke(
        'delete-account',
        body: const {'confirm': true},
      );
      final data = response.data;
      if (response.status >= 200 &&
          response.status < 300 &&
          data is Map &&
          data['ok'] == true) {
        return;
      }
      throw AccountDeletionException(extractAccountDeletionErrorCode(data));
    } on AccountDeletionException {
      rethrow;
    } on FunctionException catch (error) {
      throw AccountDeletionException(
        extractAccountDeletionErrorCode(error.details),
      );
    } catch (_) {
      throw const AccountDeletionException('deletion_failed');
    }
  }
}
