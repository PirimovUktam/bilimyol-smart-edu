const _canonical = {'easy', 'medium', 'hard'};

String? parsePlacementDifficulty(Object? value) {
  if (value == null) return null;
  final normalized = value.toString().trim().toLowerCase();
  return _canonical.contains(normalized) ? normalized : null;
}

String? resolvePlacementDifficulty(Object? serverValue, Object? localDifficulty) {
  return parsePlacementDifficulty(serverValue) ??
      parsePlacementDifficulty(localDifficulty);
}
