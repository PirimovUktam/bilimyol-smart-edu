import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:google_fonts/google_fonts.dart';
import 'app/app.dart';
import 'app/providers.dart';
import 'core/auth/demo_session.dart';
import 'core/auth/post_sign_in.dart';
import 'core/config/supabase_config.dart';
import 'core/notifications/native_notifications.dart';
import 'core/storage/local_storage_service.dart';

void main() async {
  WidgetsFlutterBinding.ensureInitialized();
  GoogleFonts.config.allowRuntimeFetching = false;

  await SupabaseConfig.initialize();
  final storage = await LocalStorageService.load();
  final notifications = await NativeNotifications.initialize(storage);

  productTourCompleted.value = storage.getProductTourCompletedSync();
  pendingOAuthSignIn.value = storage.getPendingOAuthSignInSync();
  pendingOAuthSignIn.addListener(() {
    storage.setPendingOAuthSignIn(pendingOAuthSignIn.value);
  });
  if (!SupabaseConfig.hasRemoteConfiguration) {
    demoSessionActive.value = storage.getDemoSessionActiveSync();
    activeSessionHasStartedCourse.value = demoSessionActive.value
        ? hasStartedCourseInDemoSnapshot(
            storage.getStringSync(LocalStorageService.demoLearnerSnapshotKey),
          )
        : false;
    demoSessionActive.addListener(() {
      storage.setDemoSessionActive(demoSessionActive.value);
      if (demoSessionActive.value) {
        if (!activeSessionHasStartedCourse.value) {
          activeSessionHasStartedCourse.value = hasStartedCourseInDemoSnapshot(
            storage.getStringSync(LocalStorageService.demoLearnerSnapshotKey),
          );
        }
      } else {
        activeSessionHasStartedCourse.value = false;
      }
    });
  } else {
    demoSessionActive.value = false;
    activeSessionHasStartedCourse.value = false;
  }

  final initialSettings = AppSettingsState(
    localeCode: storage.getLocaleCodeSync(),
    themeMode: storage.getThemeModeSync(),
    productTourCompleted: productTourCompleted.value,
  );

  runApp(
    ProviderScope(
      overrides: [
        localStorageServiceProvider.overrideWithValue(storage),
        initialAppSettingsProvider.overrideWithValue(initialSettings),
        nativeNotificationsProvider.overrideWithValue(notifications),
      ],
      child: const BilimYolApp(),
    ),
  );
}
