import 'package:supabase_flutter/supabase_flutter.dart';

import '../../core/auth/demo_session.dart';
import '../../core/config/supabase_config.dart';
import '../../core/errors/app_logger.dart';
import '../../core/storage/local_storage_service.dart';
import '../../domain/repositories/i_auth_repository.dart';

class SupabaseAuthRepository implements IAuthRepository {
  final LocalStorageService _storage;

  const SupabaseAuthRepository({required this._storage});

  @override
  bool get isProductionEnv => SupabaseConfig.isProductionEnv;

  @override
  bool get isDemoModeAllowed => SupabaseConfig.isDemoModeAllowed;

  @override
  bool get isDemoModeActive => SupabaseConfig.isDemoModeActive;

  @override
  bool get hasRemoteConfiguration => SupabaseConfig.hasRemoteConfiguration;

  @override
  bool get isClientAvailable => SupabaseConfig.client != null;

  @override
  String? get configurationError => SupabaseConfig.configurationError;

  @override
  String? get currentUserEmail => SupabaseConfig.client?.auth.currentUser?.email;

  @override
  String? get currentUserId =>
      SupabaseConfig.client?.auth.currentUser?.id ??
      SupabaseConfig.authUserIdListenable.value;

  @override
  Future<bool> ensureReady() {
    return SupabaseConfig.ensureInitialized(storage: _storage);
  }

  @override
  Future<void> signInWithPassword({
    required String email,
    required String password,
  }) async {
    await ensureReady();
    final client = SupabaseConfig.requireClient();
    await client.auth.signInWithPassword(email: email, password: password);
    demoSessionActive.value = false;
    SupabaseConfig.syncCurrentAuthState(storage: _storage);
  }

  static const int _minPasswordLength = 8;

  static void _assertMinimumPasswordLength(String password) {
    if (password.trim().length < _minPasswordLength) {
      throw const AuthException(
        'Password must be at least 8 characters.',
        code: 'weak_password',
      );
    }
  }

  @override
  Future<AuthSignUpResult> signUp({
    required String email,
    required String password,
    required String firstName,
    String lastName = '',
  }) async {
    _assertMinimumPasswordLength(password);
    await ensureReady();
    final client = SupabaseConfig.requireClient();
    final existingSession = client.auth.currentSession;
    final hasMatchingActiveSession =
        !SupabaseConfig.isRecoveryActive &&
        existingSession != null &&
        existingSession.user.email?.trim().toLowerCase() == email.toLowerCase();

    if (hasMatchingActiveSession) {
      SupabaseConfig.syncCurrentAuthState(storage: _storage);
      return AuthSignUpResult(
        hasActiveSession: true,
        userId: existingSession.user.id,
      );
    }

    if (!SupabaseConfig.isRecoveryActive && existingSession != null) {
      // Purge stale half-signed-up session for a different email before
      // attempting registration so a failed or confirmation-gated signup
      // never leaves the prior account authenticated.
      try {
        await client.auth.signOut(scope: SignOutScope.local);
      } catch (error, stackTrace) {
        AppLogger.warn(
          'SupabaseAuthRepository',
          'Failed to clear stale local session prior to sign-up',
          error,
          stackTrace,
        );
      }
      SupabaseConfig.syncCurrentAuthState(storage: _storage);
    }

    final trimmedFirst = firstName.trim();
    final trimmedLast = lastName.trim();
    final displayName = trimmedLast.isNotEmpty
        ? '$trimmedFirst $trimmedLast'
        : trimmedFirst;
    final response = await client.auth.signUp(
      email: email,
      password: password,
      emailRedirectTo: SupabaseConfig.authCallbackUri,
      data: {
        'first_name': trimmedFirst,
        if (trimmedLast.isNotEmpty) 'last_name': trimmedLast,
        'display_name': displayName,
      },
    );
    SupabaseConfig.syncCurrentAuthState(storage: _storage);
    return AuthSignUpResult(
      hasActiveSession: response.session != null,
      userId: response.user?.id,
    );
  }

  @override
  Future<void> resendConfirmation(String email) async {
    await ensureReady();
    final client = SupabaseConfig.requireClient();
    await client.auth.resend(
      type: OtpType.signup,
      email: email.trim(),
      emailRedirectTo: SupabaseConfig.authCallbackUri,
    );
  }

  @override
  Future<void> resetPasswordForEmail(String email) async {
    await ensureReady();
    final client = SupabaseConfig.requireClient();
    await client.auth.resetPasswordForEmail(
      email,
      redirectTo: SupabaseConfig.passwordRecoveryUrl,
    );
  }

  @override
  Future<void> completePasswordRecoveryAndSignOut(String newPassword) async {
    _assertMinimumPasswordLength(newPassword);
    SupabaseConfig.setCompletingRecoverySignOut(true);
    try {
      await ensureReady();
      final client = SupabaseConfig.requireClient();
      await client.auth.updateUser(UserAttributes(password: newPassword));
      final updatedSession = client.auth.currentSession;
      await client.auth.signOut(scope: SignOutScope.local);
      SupabaseConfig.syncCurrentAuthState(storage: _storage);
      await SupabaseConfig.clearPasswordRecovery(
        session: updatedSession,
        storage: _storage,
      );
    } finally {
      SupabaseConfig.setCompletingRecoverySignOut(false);
    }
  }

  @override
  Future<void> cancelPasswordRecoveryAndSignOut() async {
    if (SupabaseConfig.client == null && SupabaseConfig.hasRemoteConfiguration) {
      await ensureReady();
    }
    final auth = SupabaseConfig.client?.auth;
    final session = auth?.currentSession;
    await auth?.signOut(scope: SignOutScope.local);
    SupabaseConfig.syncCurrentAuthState(storage: _storage);
    await SupabaseConfig.clearPasswordRecovery(
      session: session,
      storage: _storage,
    );
  }

  @override
  Future<void> signOutLocally() async {
    demoSessionActive.value = false;
    await SupabaseConfig.forceLocalSignOutCleanup(storage: _storage);
    await SupabaseConfig.clearPasswordRecovery(storage: _storage);
  }

  @override
  Future<void> signOutGlobal() async {
    demoSessionActive.value = false;
    if (SupabaseConfig.client == null && SupabaseConfig.hasRemoteConfiguration) {
      await ensureReady();
    }
    final client = SupabaseConfig.client;
    if (client != null) {
      await client.auth.signOut(scope: SignOutScope.global);
    }
    await SupabaseConfig.forceLocalSignOutCleanup(storage: _storage);
    await SupabaseConfig.clearPasswordRecovery(storage: _storage);
  }
}
