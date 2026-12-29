import 'package:supabase_flutter/supabase_flutter.dart';

import '../config/supabase_config.dart';

class AccountDeletionException implements Exception {
  final String code;

  const AccountDeletionException(this.code);

  @override
  String toString() => 'AccountDeletionException($code)';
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
      final code = data is Map && data['error'] is String
          ? data['error'] as String
          : 'deletion_failed';
      throw AccountDeletionException(code);
    } on AccountDeletionException {
      rethrow;
    } on FunctionException catch (error) {
      final details = error.details;
      final code = details is Map && details['error'] is String
          ? details['error'] as String
          : 'deletion_failed';
      throw AccountDeletionException(code);
    } catch (_) {
      throw const AccountDeletionException('deletion_failed');
    }
  }
}
