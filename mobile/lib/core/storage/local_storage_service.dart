import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../auth/demo_session.dart';
import '../l10n/app_strings.dart';

/// Persists client preferences and offline demo snapshots safely.
///
/// Wraps [SharedPreferences.getInstance()] in `try/catch` with an
/// instance-scoped in-memory fallback so unit and widget tests that do not
/// initialize Flutter bindings or mock platform channels never fail or leak
/// state across separate [ProviderScope] instances.
class LocalStorageService {
  static const String productTourCompletedKey =
      'bilimyol.product_tour_completed';
  static const String localeKey = 'bilimyol.locale';
  static const String themeModeKey = 'bilimyol.theme_mode';
  static const String demoSessionActiveKey = 'bilimyol.demo_session_active';
  static const String demoLearnerSnapshotKey = 'bilimyol.demo_learner_snapshot';
  static const String demoStartedLessonKey = 'bilimyol.demo_started_lesson';
  static const String pendingOAuthSignInKey = 'bilimyol.pending_oauth_sign_in';
  static const String flashcardSrsCachePrefix = 'bilimyol.flashcard_srs.';

  static String flashcardSrsCacheKey(String userId) =>
      '$flashcardSrsCachePrefix$userId';

  SharedPreferences? _prefs;
  Future<SharedPreferences?>? _prefsFuture;
  final Map<String, Object> _memoryFallback = {};
  final Map<String, int> _pendingWriteSeq = {};
  int _writeCounter = 0;

  LocalStorageService({SharedPreferences? prefs})
    : _prefs = prefs,
      _prefsFuture = prefs != null ? Future.value(prefs) : null;

  /// Pre-hydrates [SharedPreferences] for app startup before `runApp`.
  static Future<LocalStorageService> load() async {
    final service = LocalStorageService();
    await service._resolvePrefs();
    return service;
  }

  Future<SharedPreferences?> _resolvePrefs() {
    if (_prefs != null) return Future.value(_prefs);
    return _prefsFuture ??= _initPrefs();
  }

  Future<SharedPreferences?> _initPrefs() async {
    try {
      if (_isAutomatedWidgetTest) {
        _prefs = await Future.any<SharedPreferences?>([
          SharedPreferences.getInstance().then<SharedPreferences?>(
            (p) => p,
            onError: (Object _) => null,
          ),
          _microtaskFallback(),
        ]);
      } else {
        _prefs = await SharedPreferences.getInstance();
      }
    } catch (_) {
      _prefs = null;
    }
    return _prefs;
  }

  static bool get _isAutomatedWidgetTest {
    try {
      return WidgetsBinding.instance.runtimeType.toString() ==
          'AutomatedTestWidgetsFlutterBinding';
    } catch (_) {
      return false;
    }
  }

  static Future<SharedPreferences?> _microtaskFallback() async {
    for (var i = 0; i < 32; i++) {
      await Future<void>.microtask(() {});
    }
    return null;
  }

  bool getBoolSync(String key, {bool defaultValue = false}) {
    final prefs = _prefs;
    if (prefs != null) {
      try {
        final raw = prefs.get(key);
        return raw is bool ? raw : defaultValue;
      } catch (_) {
        return defaultValue;
      }
    }
    final mem = _memoryFallback[key];
    return mem is bool ? mem : defaultValue;
  }

  String? getStringSync(String key) {
    if (_pendingWriteSeq.containsKey(key)) {
      final mem = _memoryFallback[key];
      return mem is String ? mem : null;
    }
    final prefs = _prefs;
    if (prefs != null) {
      try {
        final raw = prefs.get(key);
        return raw is String ? raw : null;
      } catch (_) {
        return null;
      }
    }
    final mem = _memoryFallback[key];
    return mem is String ? mem : null;
  }

  Future<bool> getBool(String key, {bool defaultValue = false}) async {
    final prefs = await _resolvePrefs();
    if (prefs != null) {
      try {
        final raw = prefs.get(key);
        return raw is bool ? raw : defaultValue;
      } catch (_) {
        return defaultValue;
      }
    }
    final mem = _memoryFallback[key];
    return mem is bool ? mem : defaultValue;
  }

  Future<void> setBool(String key, bool value) async {
    _memoryFallback[key] = value;
    final prefs = await _resolvePrefs();
    if (prefs != null) {
      await prefs.setBool(key, value);
    }
  }

  Future<String?> getString(String key) async {
    if (_pendingWriteSeq.containsKey(key)) {
      final mem = _memoryFallback[key];
      return mem is String ? mem : null;
    }
    final prefs = await _resolvePrefs();
    if (_pendingWriteSeq.containsKey(key)) {
      final mem = _memoryFallback[key];
      return mem is String ? mem : null;
    }
    if (prefs != null) {
      try {
        final raw = prefs.get(key);
        return raw is String ? raw : null;
      } catch (_) {
        return null;
      }
    }
    final mem = _memoryFallback[key];
    return mem is String ? mem : null;
  }

  Future<void> setString(String key, String value) async {
    final seq = ++_writeCounter;
    _pendingWriteSeq[key] = seq;
    _memoryFallback[key] = value;
    try {
      final prefs = _prefs ?? await _resolvePrefs();
      if (prefs != null) {
        await prefs.setString(key, value);
      }
    } finally {
      if (_pendingWriteSeq[key] == seq) {
        _pendingWriteSeq.remove(key);
      }
    }
  }

  Future<void> remove(String key) async {
    final seq = ++_writeCounter;
    _pendingWriteSeq[key] = seq;
    _memoryFallback.remove(key);
    try {
      final prefs = _prefs ?? await _resolvePrefs();
      if (prefs != null) {
        await prefs.remove(key);
      }
    } finally {
      if (_pendingWriteSeq[key] == seq) {
        _pendingWriteSeq.remove(key);
      }
    }
  }

  // --- Domain Helpers ---

  bool getProductTourCompletedSync() =>
      getBoolSync(productTourCompletedKey, defaultValue: false);

  Future<bool> getProductTourCompleted() =>
      getBool(productTourCompletedKey, defaultValue: false);

  Future<void> setProductTourCompleted(bool completed) =>
      setBool(productTourCompletedKey, completed);

  String getLocaleCodeSync() => _normalizeLocale(getStringSync(localeKey));

  Future<String> getLocaleCode() async =>
      _normalizeLocale(await getString(localeKey));

  Future<void> setLocaleCode(String code) =>
      setString(localeKey, _normalizeLocale(code));

  ThemeMode getThemeModeSync() => _parseThemeMode(getStringSync(themeModeKey));

  Future<ThemeMode> getThemeMode() async =>
      _parseThemeMode(await getString(themeModeKey));

  Future<void> setThemeMode(ThemeMode mode) =>
      setString(themeModeKey, _serializeThemeMode(mode));

  bool getDemoSessionActiveSync() =>
      getBoolSync(demoSessionActiveKey, defaultValue: false);

  Future<bool> getDemoSessionActive() =>
      getBool(demoSessionActiveKey, defaultValue: false);

  Future<void> setDemoSessionActive(bool active) =>
      setBool(demoSessionActiveKey, active);

  bool getPendingOAuthSignInSync() =>
      getBoolSync(pendingOAuthSignInKey, defaultValue: false);

  Future<bool> getPendingOAuthSignIn() =>
      getBool(pendingOAuthSignInKey, defaultValue: false);

  Future<void> setPendingOAuthSignIn(bool pending) =>
      setBool(pendingOAuthSignInKey, pending);

  Future<String?> getDemoLearnerSnapshot() => getString(demoLearnerSnapshotKey);

  Future<void> setDemoLearnerSnapshot(String json) =>
      setString(demoLearnerSnapshotKey, json);

  Future<void> clearDemoLearnerSnapshot() => remove(demoLearnerSnapshotKey);

  Future<String?> getFlashcardSrsCache(String userId) =>
      getString(flashcardSrsCacheKey(userId));

  Future<void> setFlashcardSrsCache(String userId, String json) =>
      setString(flashcardSrsCacheKey(userId), json);

  Future<void> clearFlashcardSrsCache(String userId) =>
      remove(flashcardSrsCacheKey(userId));

  Future<bool> reserveDemoLesson(String lessonId) async {
    await _resolvePrefs();
    final cached = _memoryFallback[demoStartedLessonKey];
    final startedLessonId = cached is String
        ? cached
        : getStringSync(demoStartedLessonKey);
    if (!canStartGuestDemoLesson(
      lessonId: lessonId,
      startedLessonId: startedLessonId,
    )) {
      return false;
    }
    if (startedLessonId == null) {
      _memoryFallback[demoStartedLessonKey] = lessonId;
      try {
        await setString(demoStartedLessonKey, lessonId);
      } catch (_) {
        // Keep the reservation in memory when device storage cannot be written.
      }
    }
    return true;
  }

  static String _normalizeLocale(String? code) =>
      AppStrings.normalizeLocaleCode(code);

  static ThemeMode _parseThemeMode(String? raw) {
    switch (raw) {
      case 'light':
        return ThemeMode.light;
      case 'dark':
        return ThemeMode.dark;
      default:
        return ThemeMode.system;
    }
  }

  static String _serializeThemeMode(ThemeMode mode) {
    switch (mode) {
      case ThemeMode.light:
        return 'light';
      case ThemeMode.dark:
        return 'dark';
      case ThemeMode.system:
        return 'system';
    }
  }
}
