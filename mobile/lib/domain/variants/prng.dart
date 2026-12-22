const int kPrngModulus = 2147483647; // 2^31 - 1
const int kPrngStateMod = 2147483646; // 2^31 - 2
const int kPrngMultiplier = 48271;

/// Park-Miller minimal standard PRNG shared 1:1 with TypeScript and PostgreSQL.
class ParkMillerPrng {
  int _state;

  ParkMillerPrng(int seed)
    : _state = (((seed % kPrngStateMod) + kPrngStateMod) % kPrngStateMod) + 1;

  int get state => _state;

  int next() {
    _state = (_state * kPrngMultiplier) % kPrngModulus;
    return _state;
  }

  int randInt(int lo, int hi) {
    final span = hi - lo + 1;
    return lo + (next() % span);
  }
}

/// Deterministic 32-bit FNV-1a seed derivation for offline/demo mode.
int deriveDemoSeed(
  String userId,
  String baseQuestionId,
  int attemptNo,
  int tryNo,
) {
  final input = '$userId:$baseQuestionId:$attemptNo:$tryNo';
  var hash = 0x811c9dc5;
  for (var i = 0; i < input.length; i++) {
    hash ^= input.codeUnitAt(i);
    hash = (hash * 0x01000193) & 0xffffffff;
  }
  return hash % kPrngStateMod;
}
