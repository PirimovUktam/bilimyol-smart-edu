class AuthSignUpResult {
  final bool hasActiveSession;
  final String? userId;

  const AuthSignUpResult({
    required this.hasActiveSession,
    this.userId,
  });
}

abstract class IAuthRepository {
  bool get isProductionEnv;
  bool get isDemoModeAllowed;
  bool get isDemoModeActive;
  bool get hasRemoteConfiguration;
  bool get isClientAvailable;
  String? get configurationError;
  String? get currentUserEmail;
  String? get currentUserId;

  Future<bool> ensureReady();

  Future<void> signInWithPassword({
    required String email,
    required String password,
  });

  Future<AuthSignUpResult> signUp({
    required String email,
    required String password,
    required String firstName,
    String lastName = '',
  });

  Future<void> resendConfirmation(String email);

  Future<void> resetPasswordForEmail(String email);

  Future<void> completePasswordRecoveryAndSignOut(String newPassword);

  Future<void> cancelPasswordRecoveryAndSignOut();

  Future<void> signOutLocally();

  Future<void> signOutGlobal();
}
