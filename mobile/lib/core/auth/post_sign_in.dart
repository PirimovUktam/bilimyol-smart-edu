import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../app/providers.dart';
import '../config/supabase_config.dart';
import 'auth_error_message.dart';
import 'demo_session.dart';

/// Marks an in-flight browser OAuth flow so [BilimYolApp] completes
/// post-sign-in routing once the deep link restores the Supabase session.
final ValueNotifier<bool> pendingOAuthSignIn = ValueNotifier<bool>(false);

/// Refreshes learner providers after authentication and returns the destination
/// route (`/dashboard` or `/courses`), or `null` when the session was cleared
/// due to a suspended account. Throws [AccountSuspendedException] if loaded as
/// suspended.
Future<String?> finishSignIn(ProviderContainer container) async {
  container.invalidate(courseStateNotifierProvider);
  container.invalidate(roadmapStateNotifierProvider);
  container.invalidate(placementStateNotifierProvider);
  container.invalidate(lessonSessionNotifierProvider);
  await container.read(learnerStateNotifierProvider.notifier).loadProfile();

  final profileState = container.read(learnerStateNotifierProvider);
  final profileError = profileState.hasError ? profileState.error : null;
  if (profileError is AccountSuspendedException) {
    throw profileError;
  }
  if (suspendedAccountNotice.value != null &&
      SupabaseConfig.client?.auth.currentUser == null) {
    return null;
  }

  return activeSessionHasStartedCourse.value ? '/dashboard' : '/courses';
}
