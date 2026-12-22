import 'dart:convert';
import 'dart:typed_data';

const List<int> _sha256K = <int>[
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
];

const List<int> _sha256Init = <int>[
  0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
  0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19,
];

int _rotr32(int value, int bits) {
  final v = value & 0xffffffff;
  return ((v >>> bits) | ((v << (32 - bits)) & 0xffffffff)) & 0xffffffff;
}

/// Pure Dart synchronous SHA-256 returning 64-char lowercase hex.
String sha256Hex(String input) {
  final msg = utf8.encode(input);
  final bitLen = msg.length * 8;
  final totalLen = ((msg.length + 9 + 63) ~/ 64) * 64;
  final buf = Uint8List(totalLen);
  buf.setRange(0, msg.length, msg);
  buf[msg.length] = 0x80;

  final bd = ByteData.sublistView(buf);
  final hiBits = (bitLen ~/ 0x100000000) & 0xffffffff;
  final loBits = bitLen & 0xffffffff;
  bd.setUint32(totalLen - 8, hiBits, Endian.big);
  bd.setUint32(totalLen - 4, loBits, Endian.big);

  final h = Uint32List.fromList(_sha256Init);
  final w = Uint32List(64);

  for (var offset = 0; offset < totalLen; offset += 64) {
    for (var i = 0; i < 16; i++) {
      w[i] = bd.getUint32(offset + i * 4, Endian.big);
    }
    for (var i = 16; i < 64; i++) {
      final s0 = _rotr32(w[i - 15], 7) ^ _rotr32(w[i - 15], 18) ^ (w[i - 15] >>> 3);
      final s1 = _rotr32(w[i - 2], 17) ^ _rotr32(w[i - 2], 19) ^ (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) & 0xffffffff;
    }

    var a = h[0];
    var b = h[1];
    var c = h[2];
    var d = h[3];
    var e = h[4];
    var f = h[5];
    var g = h[6];
    var hh = h[7];

    for (var i = 0; i < 64; i++) {
      final s1 = _rotr32(e, 6) ^ _rotr32(e, 11) ^ _rotr32(e, 25);
      final ch = (e & f) ^ ((~e & 0xffffffff) & g);
      final temp1 = (hh + s1 + ch + _sha256K[i] + w[i]) & 0xffffffff;
      final s0 = _rotr32(a, 2) ^ _rotr32(a, 13) ^ _rotr32(a, 22);
      final maj = (a & b) ^ (a & c) ^ (b & c);
      final temp2 = (s0 + maj) & 0xffffffff;

      hh = g;
      g = f;
      f = e;
      e = (d + temp1) & 0xffffffff;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) & 0xffffffff;
    }

    h[0] = (h[0] + a) & 0xffffffff;
    h[1] = (h[1] + b) & 0xffffffff;
    h[2] = (h[2] + c) & 0xffffffff;
    h[3] = (h[3] + d) & 0xffffffff;
    h[4] = (h[4] + e) & 0xffffffff;
    h[5] = (h[5] + f) & 0xffffffff;
    h[6] = (h[6] + g) & 0xffffffff;
    h[7] = (h[7] + hh) & 0xffffffff;
  }

  final out = StringBuffer();
  for (var i = 0; i < 8; i++) {
    out.write(h[i].toRadixString(16).padLeft(8, '0'));
  }
  return out.toString();
}

String normalizeContentPart(String? value) {
  return (value ?? '').trim().toLowerCase().replaceAll(RegExp(r'\s+'), ' ');
}

int _compareUtf8Bytes(String a, String b) {
  final ab = utf8.encode(a);
  final bb = utf8.encode(b);
  final minLen = ab.length < bb.length ? ab.length : bb.length;
  for (var i = 0; i < minLen; i++) {
    if (ab[i] != bb[i]) return ab[i] - bb[i];
  }
  return ab.length - bb.length;
}

String computeQuestionContentHash(
  String text, {
  String? contextSnippet,
  List<String> options = const <String>[],
}) {
  final normText = normalizeContentPart(text);
  final normCtx = normalizeContentPart(contextSnippet);
  final normOpts = options.map(normalizeContentPart).toList()
    ..sort(_compareUtf8Bytes);
  return sha256Hex('$normText|$normCtx|${normOpts.join('||')}');
}
