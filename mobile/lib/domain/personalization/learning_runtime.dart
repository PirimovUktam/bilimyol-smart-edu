/// Pure domain runtime port for reading environment and demo-mode flags
/// without coupling `domain/` to `core/config/` or `data/`.
class LearningRuntimeConfig {
  LearningRuntimeConfig._();

  static bool hasRemoteConfiguration = false;
  static bool isProductionEnv = false;
  static bool Function() isDemoSessionActive = _defaultFalse;

  static bool _defaultFalse() => false;

  static bool get isDemoModeActive =>
      !isProductionEnv && (!hasRemoteConfiguration || isDemoSessionActive());
}
