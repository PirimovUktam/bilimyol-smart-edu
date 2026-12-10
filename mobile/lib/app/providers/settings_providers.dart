part of '../providers.dart';

// --- App Storage & Settings ---
final localStorageServiceProvider = Provider<LocalStorageService>(
  (ref) => LocalStorageService(),
);

class AppSettingsState {
  final String localeCode;
  final ThemeMode themeMode;
  final bool productTourCompleted;

  const AppSettingsState({
    this.localeCode = 'uz',
    this.themeMode = ThemeMode.system,
    this.productTourCompleted = false,
  });

  Locale get locale => Locale(localeCode == 'ru' ? 'ru' : 'uz');

  AppSettingsState copyWith({
    String? localeCode,
    ThemeMode? themeMode,
    bool? productTourCompleted,
  }) {
    return AppSettingsState(
      localeCode: localeCode ?? this.localeCode,
      themeMode: themeMode ?? this.themeMode,
      productTourCompleted: productTourCompleted ?? this.productTourCompleted,
    );
  }
}

final initialAppSettingsProvider = Provider<AppSettingsState?>((ref) => null);

class AppSettingsNotifier extends StateNotifier<AppSettingsState> {
  final LocalStorageService _storage;
  bool _localeMutated = false;
  bool _themeModeMutated = false;
  bool _tourMutated = false;
  int _localeWriteSeq = 0;
  int _themeModeWriteSeq = 0;
  int _tourWriteSeq = 0;
  String _latestLocaleCode = 'uz';
  ThemeMode _latestThemeMode = ThemeMode.system;
  bool _latestTourCompleted = false;

  AppSettingsNotifier(this._storage, {AppSettingsState? initial})
    : super(initial ?? const AppSettingsState()) {
    if (initial == null) {
      _hydrate();
    } else {
      _latestLocaleCode = initial.localeCode == 'ru' ? 'ru' : 'uz';
      _latestThemeMode = initial.themeMode;
      _latestTourCompleted = initial.productTourCompleted;
      productTourCompleted.value = initial.productTourCompleted;
    }
  }

  Future<void> _hydrate() async {
    final localeCode = await _storage.getLocaleCode();
    final themeMode = await _storage.getThemeMode();
    final tourDone = await _storage.getProductTourCompleted();
    if (!mounted) return;
    if (!_localeMutated) _latestLocaleCode = localeCode;
    if (!_themeModeMutated) _latestThemeMode = themeMode;
    if (!_tourMutated) {
      _latestTourCompleted = tourDone;
      productTourCompleted.value = tourDone;
    }
    state = state.copyWith(
      localeCode: _localeMutated ? null : localeCode,
      themeMode: _themeModeMutated ? null : themeMode,
      productTourCompleted: _tourMutated ? null : tourDone,
    );
  }

  Future<void> setLocale(String code) async {
    _localeMutated = true;
    final normalized = code == 'ru' ? 'ru' : 'uz';
    _latestLocaleCode = normalized;
    var targetSeq = ++_localeWriteSeq;
    var targetValue = normalized;
    state = state.copyWith(localeCode: normalized);
    while (true) {
      await _storage.setLocaleCode(targetValue);
      if (targetSeq == _localeWriteSeq) break;
      targetSeq = _localeWriteSeq;
      targetValue = _latestLocaleCode;
    }
  }

  Future<void> setThemeMode(ThemeMode mode) async {
    _themeModeMutated = true;
    _latestThemeMode = mode;
    var targetSeq = ++_themeModeWriteSeq;
    var targetValue = mode;
    state = state.copyWith(themeMode: mode);
    while (true) {
      await _storage.setThemeMode(targetValue);
      if (targetSeq == _themeModeWriteSeq) break;
      targetSeq = _themeModeWriteSeq;
      targetValue = _latestThemeMode;
    }
  }

  Future<void> _setProductTourCompleted(bool completed) async {
    _tourMutated = true;
    _latestTourCompleted = completed;
    var targetSeq = ++_tourWriteSeq;
    var targetValue = completed;
    state = state.copyWith(productTourCompleted: completed);
    productTourCompleted.value = completed;
    while (true) {
      await _storage.setProductTourCompleted(targetValue);
      if (targetSeq == _tourWriteSeq) break;
      targetSeq = _tourWriteSeq;
      targetValue = _latestTourCompleted;
    }
  }

  Future<void> completeProductTour() => _setProductTourCompleted(true);

  Future<void> resetProductTour() => _setProductTourCompleted(false);
}

final appSettingsProvider =
    StateNotifierProvider<AppSettingsNotifier, AppSettingsState>((ref) {
      final storage = ref.watch(localStorageServiceProvider);
      final initial = ref.watch(initialAppSettingsProvider);
      return AppSettingsNotifier(storage, initial: initial);
    });
