import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:just_audio/just_audio.dart';

enum LessonAudioStatus {
  idle,
  loading,
  ready,
  playing,
  paused,
  completed,
  error,
}

enum LessonAudioErrorCode {
  loadFailed,
  interrupted,
  missingPlugin,
  openFailed,
  playFailed,
  replayFailed,
  invalidSource,
}

class LessonAudioState {
  final LessonAudioStatus status;
  final Duration position;
  final Duration? duration;
  final double speed;
  final String? assetPath;
  final String? errorMessage;
  final LessonAudioErrorCode? errorCode;

  const LessonAudioState({
    this.status = LessonAudioStatus.idle,
    this.position = Duration.zero,
    this.duration,
    this.speed = 1.0,
    this.assetPath,
    this.errorMessage,
    this.errorCode,
  });

  bool get isPlaying => status == LessonAudioStatus.playing;
  bool get isLoading => status == LessonAudioStatus.loading;
  bool get hasError => status == LessonAudioStatus.error;

  String? localizedErrorMessage(String uiLocale) {
    if (uiLocale == 'ru' && errorCode != null) {
      switch (errorCode!) {
        case LessonAudioErrorCode.loadFailed:
          return 'Не удалось загрузить аудиофайл.';
        case LessonAudioErrorCode.interrupted:
          return 'Воспроизведение аудио прервано.';
        case LessonAudioErrorCode.missingPlugin:
          return 'Аудиоплеер недоступен на этом устройстве.';
        case LessonAudioErrorCode.openFailed:
          return 'Не удалось открыть аудиофайл.';
        case LessonAudioErrorCode.playFailed:
          return 'Не удалось воспроизвести аудио.';
        case LessonAudioErrorCode.replayFailed:
          return 'Не удалось повторить воспроизведение аудио.';
        case LessonAudioErrorCode.invalidSource:
          return 'Неверный адрес медиафайла.';
      }
    }
    if (errorMessage != null && errorMessage!.trim().isNotEmpty) {
      return errorMessage;
    }
    if (errorCode != null) {
      switch (errorCode!) {
        case LessonAudioErrorCode.loadFailed:
          return 'Audio faylni yuklab bo‘lmadi.';
        case LessonAudioErrorCode.interrupted:
          return 'Audio ijrosi to‘xtatildi.';
        case LessonAudioErrorCode.missingPlugin:
          return 'Audio pleyer ushbu qurilmada mavjud emas.';
        case LessonAudioErrorCode.openFailed:
          return 'Audio faylni ochib bo‘lmadi.';
        case LessonAudioErrorCode.playFailed:
          return 'Audio ijro etilmadi.';
        case LessonAudioErrorCode.replayFailed:
          return 'Audio qayta ijro etilmadi.';
        case LessonAudioErrorCode.invalidSource:
          return 'Media manzili noto‘g‘ri.';
      }
    }
    return null;
  }

  LessonAudioState copyWith({
    LessonAudioStatus? status,
    Duration? position,
    Duration? duration,
    double? speed,
    String? assetPath,
    String? errorMessage,
    LessonAudioErrorCode? errorCode,
    bool clearError = false,
  }) {
    return LessonAudioState(
      status: status ?? this.status,
      position: position ?? this.position,
      duration: duration ?? this.duration,
      speed: speed ?? this.speed,
      assetPath: assetPath ?? this.assetPath,
      errorMessage: clearError ? null : (errorMessage ?? this.errorMessage),
      errorCode: clearError ? null : (errorCode ?? this.errorCode),
    );
  }
}

abstract class LessonAudioController {
  LessonAudioState get state;
  Stream<LessonAudioState> get stateStream;

  Future<void> loadAsset(String assetPath, {Duration? fallbackDuration});
  Future<void> play();
  Future<void> pause();
  Future<void> replay();
  Future<void> seek(Duration position);
  Future<void> setSpeed(double speed);
  Future<void> stop();
  Future<void> dispose();
}

/// Enforces exclusive single-stream audio playback across all lesson media
/// cards, quiz prompts, and flashcard decks (`FIX-P1-53`).
class LessonAudioFocusCoordinator {
  LessonAudioFocusCoordinator._();

  static final LessonAudioFocusCoordinator instance =
      LessonAudioFocusCoordinator._();

  LessonAudioController? _activeController;

  LessonAudioController? get activeController => _activeController;

  Future<void> claimFocus(LessonAudioController requester) async {
    final previous = _activeController;
    _activeController = requester;
    if (previous != null && !identical(previous, requester)) {
      if (previous.hasActivePlayback) {
        try {
          await previous.pause();
        } catch (_) {
          // Best-effort pause on displaced controller.
        }
      }
    }
  }

  void releaseFocus(LessonAudioController controller) {
    if (identical(_activeController, controller)) {
      _activeController = null;
    }
  }
}

final Expando<_FallbackPositionBridge> _fallbackPositionBridges =
    Expando<_FallbackPositionBridge>('lessonAudioPositionBridge');

class _FallbackPositionBridge {
  final ValueNotifier<Duration> notifier;
  final StreamSubscription<LessonAudioState> subscription;

  _FallbackPositionBridge(this.notifier, this.subscription);
}

extension LessonAudioControllerPlaybackState on LessonAudioController {
  bool get hasActivePlayback {
    final self = this;
    if (self is JustAudioLessonController) {
      return self.isActivelyPlayingOrBuffering;
    }
    return state.isPlaying;
  }

  /// Prepares metadata without eagerly decoding native audio until playback
  /// starts (`FIX-P1-53`), while keeping custom `LessonAudioController`
  /// implementations backwards-compatible.
  Future<void> prepareAsset(String assetPath, {Duration? fallbackDuration}) {
    final self = this;
    if (self is JustAudioLessonController) {
      return self.prepareAssetLazy(assetPath, fallbackDuration: fallbackDuration);
    }
    return loadAsset(assetPath, fallbackDuration: fallbackDuration);
  }

  /// Fine-grained leaf listenable for playback position (`Slider` & timestamp)
  /// so `5Hz` `positionStream` ticks do not rebuild full cards (`FIX-P1-53`).
  ValueListenable<Duration> get positionListenable {
    final self = this;
    if (self is JustAudioLessonController) {
      return self.positionNotifier;
    }
    if (self is FakeLessonAudioController) {
      return self.positionNotifier;
    }
    var bridge = _fallbackPositionBridges[self];
    if (bridge == null) {
      final notifier = ValueNotifier<Duration>(self.state.position);
      final sub = self.stateStream.listen(
        (next) {
          if (notifier.value != next.position) {
            notifier.value = next.position;
          }
        },
        onDone: notifier.dispose,
      );
      bridge = _FallbackPositionBridge(notifier, sub);
      _fallbackPositionBridges[self] = bridge;
    }
    return bridge.notifier;
  }
}

class JustAudioLessonController implements LessonAudioController {
  AudioPlayer? _player;
  final StreamController<LessonAudioState> _stateController =
      StreamController<LessonAudioState>.broadcast();
  final ValueNotifier<Duration> positionNotifier = ValueNotifier<Duration>(
    Duration.zero,
  );
  final List<StreamSubscription<dynamic>> _subscriptions = [];

  LessonAudioState _state = const LessonAudioState();
  String? _pendingAssetPath;
  Duration? _pendingFallbackDuration;
  Duration? _pendingSeekPosition;
  bool _isLazyPrepared = false;
  bool _assetLoaded = false;
  bool _pendingPlay = false;
  bool _disposed = false;
  int _loadGeneration = 0;
  int _playGeneration = 0;

  JustAudioLessonController({AudioPlayer? player}) {
    if (player != null) {
      _attachPlayer(player);
    }
  }

  AudioPlayer _ensurePlayer() {
    final existing = _player;
    if (existing != null) return existing;
    final created = AudioPlayer();
    _attachPlayer(created);
    return created;
  }

  void _attachPlayer(AudioPlayer player) {
    _player = player;
    _subscriptions.add(
      player.positionStream.listen((position) {
        if (_disposed) return;
        if (!_assetLoaded && _pendingSeekPosition != null) {
          return;
        }
        final duration = _state.duration;
        final clamped = duration != null && position > duration
            ? duration
            : position;
        _emit(_state.copyWith(position: clamped));
      }),
    );
    _subscriptions.add(
      player.durationStream.listen((duration) {
        if (_disposed) return;
        if (duration != null && duration > Duration.zero) {
          _emit(_state.copyWith(duration: duration));
        }
      }),
    );
    _subscriptions.add(
      player.speedStream.listen((speed) {
        if (_disposed) return;
        _emit(_state.copyWith(speed: speed));
      }),
    );
    _subscriptions.add(
      player.playerStateStream.listen((playerState) {
        if (_disposed || _state.status == LessonAudioStatus.error) return;
        final processing = playerState.processingState;
        if (processing == ProcessingState.loading ||
            processing == ProcessingState.buffering) {
          _emit(_state.copyWith(status: LessonAudioStatus.loading));
        } else if (processing == ProcessingState.completed) {
          LessonAudioFocusCoordinator.instance.releaseFocus(this);
          _emit(
            _state.copyWith(
              status: LessonAudioStatus.completed,
              position: _state.duration ?? _state.position,
            ),
          );
        } else if (playerState.playing) {
          _emit(
            _state.copyWith(
              status: LessonAudioStatus.playing,
              clearError: true,
            ),
          );
        } else if (processing == ProcessingState.ready) {
          final nextStatus = _state.position > Duration.zero
              ? LessonAudioStatus.paused
              : LessonAudioStatus.ready;
          _emit(_state.copyWith(status: nextStatus));
        }
      }),
    );
  }

  @override
  LessonAudioState get state => _state;

  bool get isActivelyPlayingOrBuffering =>
      _pendingPlay ||
      _state.isPlaying ||
      (!_disposed && (_player?.playing ?? false));

  @override
  Stream<LessonAudioState> get stateStream => _stateController.stream;

  void _emit(LessonAudioState next) {
    if (_disposed) return;
    _state = next;
    if (positionNotifier.value != next.position) {
      positionNotifier.value = next.position;
    }
    if (!_stateController.isClosed) {
      _stateController.add(next);
    }
  }

  Future<void> prepareAssetLazy(
    String assetPath, {
    Duration? fallbackDuration,
  }) async {
    if (_disposed) return;
    _loadGeneration++;
    _playGeneration++;
    _pendingPlay = false;
    _assetLoaded = false;
    _isLazyPrepared = true;
    _pendingAssetPath = assetPath;
    _pendingFallbackDuration = fallbackDuration;
    _pendingSeekPosition = null;
    if (_player != null && (_player!.playing || _state.isPlaying)) {
      try {
        await _player!.stop();
      } catch (_) {}
    }
    LessonAudioFocusCoordinator.instance.releaseFocus(this);
    _emit(
      _state.copyWith(
        status: LessonAudioStatus.ready,
        assetPath: assetPath,
        position: Duration.zero,
        duration: fallbackDuration,
        clearError: true,
      ),
    );
  }

  @override
  Future<void> loadAsset(String assetPath, {Duration? fallbackDuration}) async {
    _isLazyPrepared = false;
    _pendingSeekPosition = null;
    await _loadAssetInternal(
      assetPath,
      fallbackDuration: fallbackDuration,
      preservePendingSeek: false,
    );
  }

  Future<void> _loadAssetInternal(
    String assetPath, {
    Duration? fallbackDuration,
    required bool preservePendingSeek,
  }) async {
    if (_disposed) return;
    final generation = ++_loadGeneration;
    _assetLoaded = false;
    _pendingAssetPath = assetPath;
    _pendingFallbackDuration = fallbackDuration;
    final desiredSpeed = _state.speed;
    final preservedPosition = preservePendingSeek
        ? (_pendingSeekPosition ?? Duration.zero)
        : Duration.zero;
    _emit(
      _state.copyWith(
        status: LessonAudioStatus.loading,
        assetPath: assetPath,
        position: preservedPosition,
        duration: fallbackDuration,
        clearError: true,
      ),
    );
    try {
      final player = _ensurePlayer();
      final loadedDuration = await player.setAsset(assetPath);
      if (_disposed || generation != _loadGeneration) return;
      if ((desiredSpeed - 1.0).abs() > 0.001) {
        try {
          await player.setSpeed(desiredSpeed);
        } catch (_) {}
      }
      if (_disposed || generation != _loadGeneration) return;
      final effectiveDuration = loadedDuration ?? fallbackDuration;
      var initialPosition = Duration.zero;
      if (preservePendingSeek && _pendingSeekPosition != null) {
        final requested = _pendingSeekPosition!;
        initialPosition = requested < Duration.zero
            ? Duration.zero
            : (effectiveDuration != null &&
                      effectiveDuration > Duration.zero &&
                      requested > effectiveDuration
                  ? effectiveDuration
                  : requested);
      }
      _pendingSeekPosition = null;
      if (initialPosition > Duration.zero) {
        try {
          await player.seek(initialPosition);
        } catch (_) {}
        if (_disposed || generation != _loadGeneration) return;
      }
      _assetLoaded = true;
      _isLazyPrepared = false;
      _emit(
        _state.copyWith(
          status: LessonAudioStatus.ready,
          position: initialPosition,
          duration: effectiveDuration,
          assetPath: assetPath,
          speed: desiredSpeed,
          clearError: true,
        ),
      );
    } on PlayerException catch (e) {
      if (_disposed || generation != _loadGeneration) return;
      _emit(
        _state.copyWith(
          status: LessonAudioStatus.error,
          errorMessage: e.message ?? 'Audio faylni yuklab bo‘lmadi.',
          errorCode: LessonAudioErrorCode.loadFailed,
        ),
      );
    } on PlayerInterruptedException {
      if (_disposed || generation != _loadGeneration) return;
      _emit(
        _state.copyWith(
          status: LessonAudioStatus.error,
          errorMessage: 'Audio ijrosi to‘xtatildi.',
          errorCode: LessonAudioErrorCode.interrupted,
        ),
      );
    } on MissingPluginException {
      if (_disposed || generation != _loadGeneration) return;
      _emit(
        _state.copyWith(
          status: LessonAudioStatus.error,
          errorMessage: 'Audio pleyer ushbu qurilmada mavjud emas.',
          errorCode: LessonAudioErrorCode.missingPlugin,
        ),
      );
    } on PlatformException catch (e) {
      if (_disposed || generation != _loadGeneration) return;
      _emit(
        _state.copyWith(
          status: LessonAudioStatus.error,
          errorMessage: e.message ?? 'Audio faylni ochib bo‘lmadi.',
          errorCode: LessonAudioErrorCode.openFailed,
        ),
      );
    } catch (_) {
      if (_disposed || generation != _loadGeneration) return;
      _emit(
        _state.copyWith(
          status: LessonAudioStatus.error,
          errorMessage: 'Audio faylni ijro etib bo‘lmadi.',
          errorCode: LessonAudioErrorCode.loadFailed,
        ),
      );
    }
  }

  Future<bool> _ensureLoadedForPlayback({
    required bool preservePendingSeek,
  }) async {
    if (_disposed) return false;
    if (_assetLoaded && _state.assetPath != null) return true;
    final pending = _pendingAssetPath ?? _state.assetPath;
    if (pending == null) return false;
    await _loadAssetInternal(
      pending,
      fallbackDuration: _pendingFallbackDuration ?? _state.duration,
      preservePendingSeek: preservePendingSeek,
    );
    return !_disposed && _assetLoaded && !_state.hasError;
  }

  @override
  Future<void> play() async {
    if (_disposed) return;
    if (!_assetLoaded && _state.hasError && !_isLazyPrepared) return;
    if ((_pendingAssetPath ?? _state.assetPath) == null) return;

    final playGen = ++_playGeneration;
    _pendingPlay = true;
    bool isPlayCurrent() =>
        !_disposed &&
        playGen == _playGeneration &&
        identical(LessonAudioFocusCoordinator.instance.activeController, this);

    try {
      await LessonAudioFocusCoordinator.instance.claimFocus(this);
      if (!isPlayCurrent()) return;

      if (!_assetLoaded) {
        final ok = await _ensureLoadedForPlayback(preservePendingSeek: true);
        if (!ok || !isPlayCurrent()) {
          if (!ok) {
            LessonAudioFocusCoordinator.instance.releaseFocus(this);
          }
          return;
        }
      }
      if (_state.assetPath == null || !isPlayCurrent()) return;
      if (_state.hasError) {
        _emit(_state.copyWith(status: LessonAudioStatus.ready, clearError: true));
      }
      final player = _ensurePlayer();
      if (_state.status == LessonAudioStatus.completed) {
        await player.seek(Duration.zero);
        if (!isPlayCurrent()) return;
      }
      await player.play();
    } on PlayerException catch (e) {
      LessonAudioFocusCoordinator.instance.releaseFocus(this);
      if (!_disposed && playGen == _playGeneration) {
        _emit(
          _state.copyWith(
            status: LessonAudioStatus.error,
            errorMessage: e.message ?? 'Audio ijro etilmadi.',
            errorCode: LessonAudioErrorCode.playFailed,
          ),
        );
      }
    } on PlatformException catch (e) {
      LessonAudioFocusCoordinator.instance.releaseFocus(this);
      if (!_disposed && playGen == _playGeneration) {
        _emit(
          _state.copyWith(
            status: LessonAudioStatus.error,
            errorMessage: e.message ?? 'Audio ijro etilmadi.',
            errorCode: LessonAudioErrorCode.playFailed,
          ),
        );
      }
    } catch (_) {
      LessonAudioFocusCoordinator.instance.releaseFocus(this);
      if (!_disposed && playGen == _playGeneration) {
        _emit(
          _state.copyWith(
            status: LessonAudioStatus.error,
            errorMessage: 'Audio ijro etilmadi.',
            errorCode: LessonAudioErrorCode.playFailed,
          ),
        );
      }
    } finally {
      if (playGen == _playGeneration) {
        _pendingPlay = false;
      }
    }
  }

  @override
  Future<void> pause() async {
    if (_disposed) return;
    _playGeneration++;
    _pendingPlay = false;
    LessonAudioFocusCoordinator.instance.releaseFocus(this);
    if (_state.status == LessonAudioStatus.loading && !_assetLoaded) {
      _loadGeneration++;
      _emit(
        _state.copyWith(
          status: _isLazyPrepared
              ? LessonAudioStatus.ready
              : LessonAudioStatus.idle,
        ),
      );
      return;
    }
    final player = _player;
    if (player == null) return;
    try {
      await player.pause();
    } catch (_) {
      // Ignore pause errors if player is not ready.
    }
  }

  @override
  Future<void> replay() async {
    if (_disposed) return;
    if (!_assetLoaded && _state.hasError && !_isLazyPrepared) return;
    if ((_pendingAssetPath ?? _state.assetPath) == null) return;

    final playGen = ++_playGeneration;
    _pendingPlay = true;
    bool isPlayCurrent() =>
        !_disposed &&
        playGen == _playGeneration &&
        identical(LessonAudioFocusCoordinator.instance.activeController, this);

    try {
      await LessonAudioFocusCoordinator.instance.claimFocus(this);
      if (!isPlayCurrent()) return;

      if (!_assetLoaded) {
        _pendingSeekPosition = null;
        final ok = await _ensureLoadedForPlayback(preservePendingSeek: false);
        if (!ok || !isPlayCurrent()) {
          if (!ok) {
            LessonAudioFocusCoordinator.instance.releaseFocus(this);
          }
          return;
        }
      }
      if (_state.assetPath == null || !isPlayCurrent()) return;
      if (_state.hasError) {
        _emit(_state.copyWith(status: LessonAudioStatus.ready, clearError: true));
      }
      final player = _ensurePlayer();
      await player.seek(Duration.zero);
      if (!isPlayCurrent()) return;
      await player.play();
    } catch (_) {
      LessonAudioFocusCoordinator.instance.releaseFocus(this);
      if (!_disposed && playGen == _playGeneration) {
        _emit(
          _state.copyWith(
            status: LessonAudioStatus.error,
            errorMessage: 'Audio qayta ijro etilmadi.',
            errorCode: LessonAudioErrorCode.replayFailed,
          ),
        );
      }
    } finally {
      if (playGen == _playGeneration) {
        _pendingPlay = false;
      }
    }
  }

  @override
  Future<void> seek(Duration position) async {
    if (_disposed) return;
    final total = _state.duration ?? _pendingFallbackDuration;
    final clamped = position < Duration.zero
        ? Duration.zero
        : (total != null && total > Duration.zero && position > total
              ? total
              : position);
    if (!_assetLoaded) {
      _pendingSeekPosition = clamped;
      _emit(_state.copyWith(position: clamped));
      return;
    }
    _pendingSeekPosition = null;
    try {
      await _player?.seek(clamped);
      if (!_disposed) {
        final nextStatus =
            _state.status == LessonAudioStatus.completed &&
                (total == null || clamped < total)
            ? (clamped > Duration.zero
                  ? LessonAudioStatus.paused
                  : LessonAudioStatus.ready)
            : _state.status;
        if (_state.position != clamped || nextStatus != _state.status) {
          _emit(_state.copyWith(status: nextStatus, position: clamped));
        }
      }
    } catch (_) {
      // Ignore seek errors on unloaded player.
    }
  }

  @override
  Future<void> setSpeed(double speed) async {
    if (_disposed) return;
    final player = _player;
    if (player == null || !_assetLoaded) {
      _emit(_state.copyWith(speed: speed));
      return;
    }
    try {
      await player.setSpeed(speed);
      _emit(_state.copyWith(speed: speed));
    } catch (_) {
      // Ignore speed errors on unsupported backends.
    }
  }

  @override
  Future<void> stop() async {
    if (_disposed) return;
    _playGeneration++;
    _pendingPlay = false;
    _pendingSeekPosition = null;
    LessonAudioFocusCoordinator.instance.releaseFocus(this);
    final stopGen = ++_loadGeneration;
    try {
      if (_player != null) {
        await _player!.stop();
      }
      if (_disposed || stopGen != _loadGeneration) return;
      _emit(
        _state.copyWith(
          status: (_assetLoaded || _isLazyPrepared)
              ? LessonAudioStatus.ready
              : LessonAudioStatus.idle,
          position: Duration.zero,
          clearError: true,
        ),
      );
    } catch (_) {
      // Ignore stop errors.
    }
  }

  @override
  Future<void> dispose() async {
    if (_disposed) return;
    _disposed = true;
    _pendingPlay = false;
    _pendingSeekPosition = null;
    _playGeneration++;
    _loadGeneration++;
    LessonAudioFocusCoordinator.instance.releaseFocus(this);
    for (final sub in _subscriptions) {
      await sub.cancel();
    }
    _subscriptions.clear();
    final player = _player;
    _player = null;
    try {
      if (player != null) {
        await player.dispose();
      }
    } catch (_) {
      // Ignore player dispose errors so state stream always closes cleanly.
    } finally {
      positionNotifier.dispose();
      await _stateController.close();
    }
  }
}

class FakeLessonAudioController implements LessonAudioController {
  bool failOnLoad;
  bool failOnPlay;
  final Duration simulatedDuration;
  final Duration tickStep;
  final bool autoAdvanceOnPlay;

  final List<String> loadedAssets = [];
  int loadCalls = 0;
  int playCalls = 0;
  int pauseCalls = 0;
  int replayCalls = 0;
  int seekCalls = 0;
  int speedCalls = 0;
  int disposeCalls = 0;

  final StreamController<LessonAudioState> _stateController =
      StreamController<LessonAudioState>.broadcast();
  final ValueNotifier<Duration> positionNotifier = ValueNotifier<Duration>(
    Duration.zero,
  );
  LessonAudioState _state = const LessonAudioState();
  Timer? _timer;
  bool _assetLoaded = false;
  bool _disposed = false;
  int _loadGeneration = 0;

  FakeLessonAudioController({
    this.failOnLoad = false,
    this.failOnPlay = false,
    this.simulatedDuration = const Duration(seconds: 6),
    this.tickStep = const Duration(milliseconds: 500),
    this.autoAdvanceOnPlay = false,
  });

  @override
  LessonAudioState get state => _state;

  @override
  Stream<LessonAudioState> get stateStream => _stateController.stream;

  void _emit(LessonAudioState next) {
    if (_disposed) return;
    _state = next;
    if (positionNotifier.value != next.position) {
      positionNotifier.value = next.position;
    }
    if (!_stateController.isClosed) {
      _stateController.add(next);
    }
  }

  void _cancelTimer() {
    _timer?.cancel();
    _timer = null;
  }

  @override
  Future<void> loadAsset(String assetPath, {Duration? fallbackDuration}) async {
    if (_disposed) return;
    final generation = ++_loadGeneration;
    _cancelTimer();
    _assetLoaded = false;
    loadCalls++;
    loadedAssets.add(assetPath);
    if (_disposed || generation != _loadGeneration) return;
    if (failOnLoad) {
      _emit(
        _state.copyWith(
          status: LessonAudioStatus.error,
          assetPath: assetPath,
          errorMessage: 'Audio faylni yuklab bo‘lmadi.',
          errorCode: LessonAudioErrorCode.loadFailed,
        ),
      );
      return;
    }
    _assetLoaded = true;
    _emit(
      _state.copyWith(
        status: LessonAudioStatus.ready,
        assetPath: assetPath,
        position: Duration.zero,
        duration: fallbackDuration ?? simulatedDuration,
        clearError: true,
      ),
    );
  }

  void _startAutoAdvanceTimer() {
    if (!autoAdvanceOnPlay) return;
    _cancelTimer();
    _timer = Timer.periodic(tickStep, (_) {
      if (_disposed || _state.status != LessonAudioStatus.playing) {
        _cancelTimer();
        return;
      }
      final total = _state.duration ?? simulatedDuration;
      final nextPos = _state.position + tickStep;
      if (nextPos >= total) {
        _cancelTimer();
        emitCompleted();
      } else {
        emitPosition(nextPos);
      }
    });
  }

  @override
  Future<void> play() async {
    if (_disposed) return;
    playCalls++;
    if (!_assetLoaded || (failOnLoad && _state.hasError)) {
      return;
    }
    await LessonAudioFocusCoordinator.instance.claimFocus(this);
    if (_disposed) return;
    if (failOnPlay) {
      LessonAudioFocusCoordinator.instance.releaseFocus(this);
      _emit(
        _state.copyWith(
          status: LessonAudioStatus.error,
          errorMessage: 'Audio ijro etilmadi.',
          errorCode: LessonAudioErrorCode.playFailed,
        ),
      );
      return;
    }
    final startPos = _state.status == LessonAudioStatus.completed
        ? Duration.zero
        : _state.position;
    _emit(
      _state.copyWith(
        status: LessonAudioStatus.playing,
        position: startPos,
        clearError: true,
      ),
    );
    _startAutoAdvanceTimer();
  }

  @override
  Future<void> pause() async {
    if (_disposed) return;
    LessonAudioFocusCoordinator.instance.releaseFocus(this);
    _cancelTimer();
    pauseCalls++;
    if (_state.status == LessonAudioStatus.playing) {
      _emit(_state.copyWith(status: LessonAudioStatus.paused));
    }
  }

  @override
  Future<void> replay() async {
    if (_disposed) return;
    _cancelTimer();
    replayCalls++;
    if (!_assetLoaded || (failOnLoad && _state.hasError)) {
      return;
    }
    await LessonAudioFocusCoordinator.instance.claimFocus(this);
    if (_disposed) return;
    if (failOnPlay) {
      LessonAudioFocusCoordinator.instance.releaseFocus(this);
      _emit(
        _state.copyWith(
          status: LessonAudioStatus.error,
          errorMessage: 'Audio qayta ijro etilmadi.',
          errorCode: LessonAudioErrorCode.replayFailed,
        ),
      );
      return;
    }
    _emit(
      _state.copyWith(
        status: LessonAudioStatus.playing,
        position: Duration.zero,
        clearError: true,
      ),
    );
    _startAutoAdvanceTimer();
  }

  @override
  Future<void> seek(Duration position) async {
    if (_disposed) return;
    seekCalls++;
    final total = _state.duration ?? simulatedDuration;
    final clamped = position < Duration.zero
        ? Duration.zero
        : (position > total ? total : position);
    final nextStatus =
        _state.status == LessonAudioStatus.completed && clamped < total
        ? (clamped > Duration.zero
              ? LessonAudioStatus.paused
              : LessonAudioStatus.ready)
        : _state.status;
    _emit(_state.copyWith(status: nextStatus, position: clamped));
  }

  @override
  Future<void> setSpeed(double speed) async {
    if (_disposed) return;
    speedCalls++;
    _emit(_state.copyWith(speed: speed));
  }

  @override
  Future<void> stop() async {
    if (_disposed) return;
    LessonAudioFocusCoordinator.instance.releaseFocus(this);
    _loadGeneration++;
    _cancelTimer();
    _emit(
      _state.copyWith(
        status: _assetLoaded
            ? LessonAudioStatus.ready
            : LessonAudioStatus.idle,
        position: Duration.zero,
        clearError: true,
      ),
    );
  }

  void emitPosition(Duration position) {
    final total = _state.duration ?? simulatedDuration;
    final clamped = position > total ? total : position;
    _emit(_state.copyWith(position: clamped));
  }

  void emitCompleted() {
    LessonAudioFocusCoordinator.instance.releaseFocus(this);
    _cancelTimer();
    _emit(
      _state.copyWith(
        status: LessonAudioStatus.completed,
        position: _state.duration ?? simulatedDuration,
      ),
    );
  }

  void emitError(String message) {
    LessonAudioFocusCoordinator.instance.releaseFocus(this);
    _cancelTimer();
    _emit(
      _state.copyWith(
        status: LessonAudioStatus.error,
        errorMessage: message,
      ),
    );
  }

  @override
  Future<void> dispose() async {
    if (_disposed) return;
    _disposed = true;
    LessonAudioFocusCoordinator.instance.releaseFocus(this);
    _loadGeneration++;
    _cancelTimer();
    disposeCalls++;
    positionNotifier.dispose();
    await _stateController.close();
  }
}
