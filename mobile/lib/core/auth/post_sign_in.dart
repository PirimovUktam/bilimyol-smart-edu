import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../app/providers.dart';
import '../config/supabase_config.dart';
import '../storage/local_storage_service.dart';
import 'auth_error_message.dart';
import 'demo_session.dart';

/// Marks an in-flight browser OAuth flow so [BilimYolApp] completes
/// post-sign-in routing once the deep link restores the Supabase session.
/// Persisted in [SharedPreferences] via [LocalStorageService] so recovery
/// survives Android process death during Custom Tabs / external browser auth.
final ValueNotifier<bool> pendingOAuthSignIn = ValueNotifier<bool>(false);

/// True while [finishSignIn] is refreshing profile/course state so GoRouter
/// does not prematurely redirect to `/courses` before routing settles.
final ValueNotifier<bool> finishingSignIn = ValueNotifier<bool>(false);

/// Surfaces post-OAuth or session bootstrap errors on the login/register
/// screen instead of silently swallowing them or looping redirects.
final ValueNotifier<String?> authErrorNotice = ValueNotifier<String?>(null);

/// True when [uri] matches our custom-scheme or path OAuth callback deep link.
bool isAuthCallbackUri(Uri uri) {
  return uri.path == '/callback' ||
      uri.path == '/auth/callback' ||
      (uri.scheme == 'uz.bilimyol.mobile' &&
          uri.host == 'auth' &&
          uri.path == '/callback');
}

/// Updates [pendingOAuthSignIn] in memory and persists it when [storage] is provided.
void setPendingOAuthSignIn(bool pending, {LocalStorageService? storage}) {
  pendingOAuthSignIn.value = pending;
  if (storage != null) {
    unawaited(storage.setPendingOAuthSignIn(pending));
  }
}

/// Refreshes learner providers after authentication and returns the destination
/// route (`/dashboard` or `/courses`), or `null` when the session was cleared
/// due to a suspended account. Throws [AccountSuspendedException] if loaded as
/// suspended, or rethrows any profile-load failure so callers can surface an
/// error banner and avoid routing with an unloaded profile.
///
/// When [keepFinishingGuard] is `true`, the caller takes ownership of clearing
/// [finishingSignIn] after navigation or error sign-out settles.
Future<String?> finishSignIn(
  ProviderContainer container, {
  bool keepFinishingGuard = false,
}) async {
  finishingSignIn.value = true;
  try {
    container.invalidate(signedInAccountProvider);
    container.invalidate(courseStateNotifierProvider);
    container.invalidate(roadmapStateNotifierProvider);
    container.invalidate(placementStateNotifierProvider);
    container.invalidate(lessonSessionNotifierProvider);
    await container.read(learnerStateNotifierProvider.notifier).loadProfile();

    final profileState = container.read(learnerStateNotifierProvider);
    final profileError = profileState.hasError ? profileState.error : null;
    if (profileError != null) {
      throw profileError;
    }
    if (suspendedAccountNotice.value != null &&
        SupabaseConfig.client?.auth.currentUser == null) {
      return null;
    }

    return activeSessionHasStartedCourse.value ? '/dashboard' : '/courses';
  } finally {
    if (!keepFinishingGuard) {
      finishingSignIn.value = false;
    }
  }
}
