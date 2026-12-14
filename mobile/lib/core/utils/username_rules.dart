/// Client mirror of the username contract in
/// `supabase/migrations/20261215000100_admin_platform.sql`
/// (`profiles_username_guard`, `is_reserved_username`, `check_username_available`).
/// The database stays authoritative; this gives instant client feedback.
library;

const int profileUsernameMin = 3;
const int profileUsernameMax = 24;

final RegExp profileUsernamePattern = RegExp(r'^[a-z0-9_]{3,24}$');

/// Keep in sync with `bilimyol_private.is_reserved_username` and
/// `src/core/utils/usernameRules.ts`.
const Set<String> reservedProfileUsernames = {
  'admin',
  'administrator',
  'root',
  'system',
  'support',
  'help',
  'moderator',
  'superadmin',
  'super_admin',
  'owner',
  'staff',
  'security',
  'official',
  'api',
  'null',
  'undefined',
  'yolchi',
  'yolchi_ai',
  'user',
  'users',
  'teacher',
  'ustoz',
};

/// `LIKE 'bilimyol%'` and `LIKE 'admin%'` in SQL.
const List<String> reservedProfileUsernamePrefixes = ['bilimyol', 'admin'];

enum UsernameProblem { empty, invalid, reserved }

/// Same normalization as `check_username_available` and web `normalizeUsername`:
/// trim, drop one leading `@`, trim, lowercase.
String normalizeProfileUsername(String? raw) {
  if (raw == null) return '';
  var value = raw.trim();
  if (value.startsWith('@')) {
    value = value.substring(1).trim();
  }
  return value.toLowerCase();
}

bool isValidProfileUsername(String value) =>
    profileUsernamePattern.hasMatch(value);

bool isReservedProfileUsername(String value) {
  final lower = value.toLowerCase();
  return reservedProfileUsernames.contains(lower) ||
      reservedProfileUsernamePrefixes.any(lower.startsWith);
}

/// Validates an already-normalized username.
UsernameProblem? validateProfileUsername(
  String normalized, {
  bool allowReserved = false,
}) {
  if (normalized.isEmpty) return UsernameProblem.empty;
  if (!isValidProfileUsername(normalized)) return UsernameProblem.invalid;
  if (!allowReserved && isReservedProfileUsername(normalized)) {
    return UsernameProblem.reserved;
  }
  return null;
}

class UsernameAvailability {
  final bool available;
  final String normalized;

  /// One of `'invalid'`, `'reserved'`, `'taken'`, `'current'`, or `null`.
  final String? reason;

  const UsernameAvailability({
    required this.available,
    required this.normalized,
    this.reason,
  });

  factory UsernameAvailability.fromJson(
    Map<String, dynamic> json, {
    String fallbackNormalized = '',
  }) {
    final normalized = json['normalized'] is String
        ? json['normalized'] as String
        : fallbackNormalized;
    final rawReason = json['reason'];
    final reason = rawReason is String && rawReason.isNotEmpty
        ? rawReason
        : null;
    return UsernameAvailability(
      available: json['available'] == true,
      normalized: normalized,
      reason: reason,
    );
  }
}

sealed class UsernameValidationException implements Exception {
  final String code;

  const UsernameValidationException(this.code);

  @override
  String toString() => 'UsernameValidationException($code)';
}

class UsernameRequiredException extends UsernameValidationException {
  const UsernameRequiredException() : super('username_required');
}

class UsernameInvalidException extends UsernameValidationException {
  const UsernameInvalidException() : super('username_invalid');
}

class UsernameReservedException extends UsernameValidationException {
  const UsernameReservedException() : super('username_reserved');
}

class UsernameTakenException extends UsernameValidationException {
  const UsernameTakenException() : super('username_taken');
}

/// Maps Postgres / Supabase `profiles_username_guard` errors to typed
/// exceptions so UI layers can render exact localized error messages.
UsernameValidationException? mapPostgrestUsernameError({
  String? code,
  String? message,
}) {
  final msg = (message ?? '').toLowerCase();
  if (msg.contains('username_reserved')) {
    return const UsernameReservedException();
  }
  if (code == '23505' || msg.contains('username_taken')) {
    return const UsernameTakenException();
  }
  if (msg.contains('username_invalid')) {
    return const UsernameInvalidException();
  }
  if (msg.contains('username_required')) {
    return const UsernameRequiredException();
  }
  return null;
}
