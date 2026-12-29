import 'dart:async';
import 'dart:convert';

import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_local_notifications/flutter_local_notifications.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../config/supabase_config.dart';
import '../l10n/app_strings.dart';
import '../storage/local_storage_service.dart';
import 'notification_target.dart';

final nativeNotificationsProvider = Provider<NativeNotifications?>((_) => null);

class NotificationPermissionDenied implements Exception {
  const NotificationPermissionDenied();
}

class NativeNotifications extends ChangeNotifier {
  NativeNotifications._(this._client, this._storage, this._messaging);

  static const _enrollmentKey = 'bilimyol.push.enrollment';
  @visibleForTesting
  static const int iosApnsMaxAttempts = 20;
  @visibleForTesting
  static const Duration iosApnsPollInterval = Duration(milliseconds: 250);

  @visibleForTesting
  static Future<String> waitForApnsToken(
    Future<String?> Function() fetchApnsToken, {
    int maxAttempts = iosApnsMaxAttempts,
    Duration pollInterval = iosApnsPollInterval,
    Future<void> Function(Duration) delay = Future<void>.delayed,
  }) async {
    for (var attempt = 0; attempt < maxAttempts; attempt++) {
      final apns = await fetchApnsToken();
      if (apns != null && apns.isNotEmpty) return apns;
      if (attempt + 1 < maxAttempts) {
        await delay(pollInterval);
      }
    }
    throw StateError('The Apple push token is not ready.');
  }
  static const _channel = AndroidNotificationChannel(
    'learning_notifications',
    'BilimYöl',
    importance: Importance.high,
  );

  final SupabaseClient _client;
  final LocalStorageService _storage;
  final FirebaseMessaging _messaging;
  final _local = FlutterLocalNotificationsPlugin();
  Future<void> _operations = Future.value();
  NotificationTarget? _pending;
  String? _lastOpened;
  String? _syncedToken;
  String? _syncedLocale;

  Session? get _session => _client.auth.currentSession;

  Future<void> _queue(Future<void> Function() operation) {
    final result = _operations.then((_) => operation());
    _operations = result.then<void>(
      (_) {},
      onError: (Object _, StackTrace _) {},
    );
    return result;
  }

  ({String owner, String token})? get _enrollment {
    final raw = _storage.getStringSync(_enrollmentKey);
    if (raw == null) return null;
    try {
      final Map<String, dynamic> value = jsonDecode(raw);
      return (owner: value['owner'] as String, token: value['token'] as String);
    } on Object {
      return null;
    }
  }

  bool get enabled =>
      _session != null && _enrollment?.owner == _session?.user.id;

  NotificationTarget? get pendingTarget {
    final target = _pending;
    return target != null && target.belongsTo(_session?.user.id)
        ? target
        : null;
  }

  void consume(NotificationTarget target) {
    if (_pending != target) return;
    _pending = null;
    _lastOpened = target.id;
  }

  static Future<NativeNotifications?> initialize(
    LocalStorageService storage,
  ) async {
    final client = SupabaseConfig.client;
    final options = _options;
    if (client == null || options == null) return null;
    try {
      await Firebase.initializeApp(options: options);
      final notifications = NativeNotifications._(
        client,
        storage,
        FirebaseMessaging.instance,
      );
      await notifications._listen();
      return notifications;
    } on Object {
      // Firebase is optional until this build is configured for the app's project.
      return null;
    }
  }

  static FirebaseOptions? get _options {
    if (kIsWeb) return null;
    const projectId = String.fromEnvironment('FIREBASE_PROJECT_ID');
    const senderId = String.fromEnvironment('FIREBASE_MESSAGING_SENDER_ID');
    final isIos = defaultTargetPlatform == TargetPlatform.iOS;
    if (!isIos && defaultTargetPlatform != TargetPlatform.android) return null;
    final key = isIos
        ? const String.fromEnvironment('FIREBASE_IOS_API_KEY')
        : const String.fromEnvironment('FIREBASE_ANDROID_API_KEY');
    final appId = isIos
        ? const String.fromEnvironment('FIREBASE_IOS_APP_ID')
        : const String.fromEnvironment('FIREBASE_ANDROID_APP_ID');
    if ([projectId, senderId, key, appId].any((value) => value.isEmpty)) {
      return null;
    }
    return FirebaseOptions(
      apiKey: key,
      appId: appId,
      messagingSenderId: senderId,
      projectId: projectId,
      iosBundleId: isIos
          ? const String.fromEnvironment(
              'FIREBASE_IOS_BUNDLE_ID',
              defaultValue: 'uz.bilimyol.bilimyolMobile',
            )
          : null,
    );
  }

  Future<void> _listen() async {
    await _local.initialize(
      settings: const InitializationSettings(
        android: AndroidInitializationSettings('ic_learning_notification'),
        iOS: DarwinInitializationSettings(
          requestAlertPermission: false,
          requestBadgePermission: false,
          requestSoundPermission: false,
        ),
      ),
      onDidReceiveNotificationResponse: (response) =>
          _readLocalTap(response.payload),
    );
    await _local
        .resolvePlatformSpecificImplementation<
          AndroidFlutterLocalNotificationsPlugin
        >()
        ?.createNotificationChannel(_channel);
    if (defaultTargetPlatform == TargetPlatform.iOS) {
      await _messaging.setForegroundNotificationPresentationOptions();
    }
    FirebaseMessaging.onMessage.listen((message) {
      unawaited(_showForeground(message).catchError((Object _) {}));
    });
    FirebaseMessaging.onMessageOpenedApp.listen(
      (message) => _receiveTap(message.data),
    );
    // The delivery endpoint targets FCM registration tokens, not installation IDs.
    // ignore: deprecated_member_use
    _messaging.onTokenRefresh.listen((_) => refresh());
    _client.auth.onAuthStateChange.listen((_) {
      if (_session != null && _pending?.recipient != _session?.user.id) {
        _pending = null;
      }
      notifyListeners();
      refresh();
    }, onError: (Object _) {});
    final launch = await _local.getNotificationAppLaunchDetails();
    if (launch?.didNotificationLaunchApp ?? false) {
      _readLocalTap(launch!.notificationResponse?.payload);
    }
    final initial = await _messaging.getInitialMessage();
    if (initial != null) _receiveTap(initial.data);
    refresh();
  }

  void _readLocalTap(String? payload) {
    if (payload == null) return;
    try {
      final decoded = jsonDecode(payload);
      if (decoded is Map<String, dynamic>) _receiveTap(decoded);
    } on FormatException {
      // Ignore malformed notification payloads.
    }
  }

  void _receiveTap(Map<String, dynamic> data) {
    final target = NotificationTarget.parse(data);
    if (target == null ||
        target.id == _lastOpened ||
        target.id == _pending?.id) {
      return;
    }
    final account = _session?.user.id;
    if (account != null && target.recipient != account) return;
    _pending = target;
    notifyListeners();
  }

  Future<void> _showForeground(RemoteMessage message) async {
    final target = NotificationTarget.parse(message.data);
    final notification = message.notification;
    if (!enabled ||
        target == null ||
        target.recipient != _session?.user.id ||
        notification == null) {
      return;
    }
    await _local.show(
      id: target.id.hashCode & 0x7fffffff,
      title: notification.title,
      body: notification.body,
      notificationDetails: NotificationDetails(
        android: AndroidNotificationDetails(
          _channel.id,
          _channel.name,
          importance: Importance.high,
          priority: Priority.high,
        ),
        iOS: const DarwinNotificationDetails(
          presentAlert: true,
          presentSound: true,
        ),
      ),
      payload: jsonEncode(message.data),
    );
  }

  Future<void> enable() => _queue(() async {
    final session = _requireSession();
    final settings = await _messaging.requestPermission();
    if (!_authorized(settings)) throw const NotificationPermissionDenied();
    await _messaging.setAutoInitEnabled(true);
    try {
      await _register(session);
    } on Object {
      if (!enabled) await _clearLocalEnrollment();
      rethrow;
    }
  });

  Future<void> disable() => _queue(() async {
    final previous = _enrollment;
    if (previous == null) return;
    final session = _session;
    try {
      if (session?.user.id == previous.owner) {
        await _invoke(session!, 'unregister', previous.token);
      }
    } finally {
      await _clearLocalEnrollment();
    }
  });

  Future<void> testNotification() => _queue(() async {
    final session = _requireSession();
    final enrollment = _enrollment;
    if (enrollment?.owner != session.user.id) {
      throw StateError('Device is not enrolled.');
    }
    final token = await _register(session);
    await _invoke(session, 'test', token);
  });

  void refresh() {
    unawaited(
      _queue(() async {
        final previous = _enrollment;
        if (previous == null) return;
        final session = _session;
        if (previous.owner != session?.user.id) {
          await _clearLocalEnrollment();
          return;
        }
        if (!_authorized(await _messaging.getNotificationSettings())) {
          try {
            await _invoke(session!, 'unregister', previous.token);
          } finally {
            await _clearLocalEnrollment();
          }
          return;
        }
        await _register(session!);
      }).catchError((Object _) {
        // Retried on app resume, language change, and token refresh.
      }),
    );
  }

  static bool _authorized(NotificationSettings settings) =>
      settings.authorizationStatus == AuthorizationStatus.authorized ||
      settings.authorizationStatus == AuthorizationStatus.provisional;

  Session _requireSession() =>
      _session ?? (throw StateError('No signed-in learner.'));

  @visibleForTesting
  static String normalizedPushLocale(String? code) =>
      AppStrings.normalizeLocaleCode(code);

  Future<String> _register(Session session) async {
    if (defaultTargetPlatform == TargetPlatform.iOS) {
      await waitForApnsToken(_messaging.getAPNSToken);
    }
    // This must match the registration-token target used by the dispatcher.
    // ignore: deprecated_member_use
    final token = await _messaging.getToken();
    if (token == null || _session?.user.id != session.user.id) {
      throw StateError('No push token for the current account.');
    }

    final locale = normalizedPushLocale(await _storage.getLocaleCode());
    final previous = _enrollment;
    if (_syncedToken == token &&
        _syncedLocale == locale &&
        previous?.owner == session.user.id) {
      return token;
    }
    await _invoke(
      session,
      'register',
      token,
      locale: locale,
    );
    if (_session?.user.id != session.user.id) {
      await _invoke(session, 'unregister', token);
      throw StateError('Account changed while enrolling.');
    }
    await _storage.setString(
      _enrollmentKey,
      jsonEncode({'owner': session.user.id, 'token': token}),
    );
    _syncedToken = token;
    _syncedLocale = locale;
    notifyListeners();
    if (previous?.owner == session.user.id && previous!.token != token) {
      await _invoke(session, 'unregister', previous.token);
    }
    return token;
  }

  Future<void> _invoke(
    Session session,
    String action,
    String token, {
    String? locale,
  }) async {
    await _client.functions
        .invoke(
          'learning-notifications',
          headers: {'Authorization': 'Bearer ${session.accessToken}'},
          body: {
            'action': action,
            'transport': 'fcm',
            'token': token,
            'locale': ?locale,
          },
        )
        .timeout(const Duration(seconds: 12));
  }

  Future<void> _clearLocalEnrollment() async {
    _syncedToken = null;
    _syncedLocale = null;
    await _storage.remove(_enrollmentKey);
    notifyListeners();
    try {
      await _messaging.setAutoInitEnabled(false);
      // Remove the registration-token target as a fallback when offline logout
      // could not reach the delivery endpoint.
      // ignore: deprecated_member_use
      await _messaging.deleteToken();
    } on Object {
      // The server unregister is the authoritative opt-out.
    }
    await _local.cancelAll();
  }
}
