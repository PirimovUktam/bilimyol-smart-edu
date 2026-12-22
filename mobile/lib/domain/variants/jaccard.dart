final RegExp _nonAlnumPattern = RegExp(r'[^\p{L}\p{N}]+', unicode: true);

Set<String> tokenizeForJaccard(String? input) {
  final raw = (input ?? '').toLowerCase();
  final parts = raw.split(_nonAlnumPattern);
  final result = <String>{};
  for (final tok in parts) {
    if (tok.length >= 2) {
      result.add(tok);
    }
  }
  return result;
}

double computeTextJaccard(String? a, String? b) {
  final setA = tokenizeForJaccard(a);
  final setB = tokenizeForJaccard(b);
  if (setA.isEmpty || setB.isEmpty) return 0.0;

  var intersection = 0;
  for (final tok in setA) {
    if (setB.contains(tok)) intersection++;
  }
  final union = setA.length + setB.length - intersection;
  return union == 0 ? 0.0 : intersection / union;
}
