import 'dart:math' as math;

import '../../data/datasources/variant_templates_data.dart';
import 'content_hash.dart';
import 'prng.dart';

class GeneratedParametricOutput {
  final String kind;
  final String courseId;
  final int seed;
  final int avoidIndex;
  final Map<String, int> params;
  final int answerValue;
  final String textUz;
  final String textRu;
  final List<String> options;
  final int correctIndex;
  final String explanationUz;
  final String explanationRu;
  final String wrongFeedbackUz;
  final String wrongFeedbackRu;
  final String contentHash;

  const GeneratedParametricOutput({
    required this.kind,
    required this.courseId,
    required this.seed,
    required this.avoidIndex,
    required this.params,
    required this.answerValue,
    required this.textUz,
    required this.textRu,
    required this.options,
    required this.correctIndex,
    required this.explanationUz,
    required this.explanationRu,
    required this.wrongFeedbackUz,
    required this.wrongFeedbackRu,
    required this.contentHash,
  });
}

const List<int> _percentChoices = <int>[10, 20, 25, 50, 75];
const List<int> _rhoTenthsChoices = <int>[6, 8, 10, 12, 16];
const Map<int, String> _rhoDisplayMap = <int, String>{
  6: '0,6',
  8: '0,8',
  10: '1,0',
  12: '1,2',
  16: '1,6',
};
const List<int> _molarMassChoices = <int>[2, 16, 28, 32, 44];

int? _half(int x) => x % 2 == 0 ? x ~/ 2 : null;

int? _div(int x, int y) => y != 0 && x % y == 0 ? x ~/ y : null;

int _fillStep(int ans) => math.max(1, (ans.abs() + 5) ~/ 10);

String formatOptionValue(int value, String unit) {
  return unit.isNotEmpty ? '$value $unit' : '$value';
}

String _interpolate(String template, Map<String, Object> vars) {
  return template.replaceAllMapped(RegExp(r'\{([A-Za-z0-9_]+)\}'), (match) {
    final key = match.group(1)!;
    final val = vars[key];
    return val == null ? match.group(0)! : '$val';
  });
}

int solveParametricKind(String kind, Map<String, int> p) {
  switch (kind) {
    case 'math_add_2digit':
      return p['a']! + p['b']!;
    case 'math_sub_2digit':
      return p['a']! - p['b']!;
    case 'math_mul_table':
      return p['a']! * p['b']!;
    case 'math_div_exact':
      final q = _div(p['a']!, p['b']!);
      if (q == null) throw StateError('Non-exact division for $kind');
      return q;
    case 'math_linear_eq':
      final x = _div(p['c']! - p['b']!, p['a']!);
      if (x == null) throw StateError('Non-integer root for $kind');
      return x;
    case 'math_linear_fn_value':
      return p['k']! * p['x0']! + p['m']!;
    case 'math_percent_of':
      final res = _div(p['n']! * p['p']!, 100);
      if (res == null) throw StateError('Non-integer percent for $kind');
      return res;
    case 'math_order_of_ops':
      return p['a']! + p['b']! * p['c']!;
    case 'phys_distance_si_kmh':
      final unitV = _div(p['v']!, 18);
      if (unitV == null) throw StateError('Invalid v for $kind');
      return 300 * unitV * p['t']!;
    case 'phys_density_si_liter':
      final res = _div(p['r']! * p['V']!, 10);
      if (res == null) throw StateError('Invalid density params for $kind');
      return res;
    case 'phys_uniform_accel_distance':
      final res = _div(p['a']! * p['t']! * p['t']!, 2);
      if (res == null) throw StateError('Invalid accel distance for $kind');
      return res;
    case 'phys_stopping_time':
      final t = _div(p['v0']!, p['a']!);
      if (t == null) throw StateError('Invalid stopping time for $kind');
      return t;
    case 'phys_free_fall_time':
      final tSq = _div(p['h']!, 5);
      if (tSq == null || tSq < 0) throw StateError('Invalid h for $kind');
      final t = math.sqrt(tSq).round();
      if (t * t != tSq) throw StateError('Non-square h/5 for $kind');
      return t;
    case 'phys_net_force_accel':
      final a = _div(p['F1']! - p['F2']!, p['m']!);
      if (a == null) throw StateError('Invalid net force accel for $kind');
      return a;
    case 'phys_elevator_weight':
      return p['m']! * (10 - p['a']!);
    case 'phys_work_delta_ke':
      final res = _div(p['m']! * (p['v2']! * p['v2']! - p['v1']! * p['v1']!), 2);
      if (res == null) throw StateError('Invalid work delta ke for $kind');
      return res;
    case 'phys_centripetal_accel':
      final res = _div(p['v']! * p['v']!, p['R']!);
      if (res == null) throw StateError('Invalid centripetal accel for $kind');
      return res;
    case 'phys_hydraulic_press':
      final ratio = _div(p['S2']!, p['S1']!);
      if (ratio == null) throw StateError('Invalid hydraulic ratio for $kind');
      return p['F1']! * ratio;
    case 'phys_hydrostatic_pressure':
      return 10 * p['h']!;
    case 'phys_celsius_kelvin':
      return p['t']! + 273;
    case 'phys_moles_mass':
      final nu = _div(p['m']!, p['M']!);
      if (nu == null) throw StateError('Invalid moles for $kind');
      return nu;
    case 'phys_uniform_field_voltage':
      final res = _div(p['E']! * p['d']!, 100);
      if (res == null) throw StateError('Invalid voltage for $kind');
      return res;
    default:
      throw ArgumentError('Unknown generator kind: $kind');
  }
}

GeneratedParametricOutput generateParametricVariant(
  String kind,
  int seed, {
  int avoidIndex = -1,
}) {
  final spec = kVariantGeneratorKindSpecs[kind];
  if (spec == null) {
    throw ArgumentError('Unknown generator kind: $kind');
  }

  final rng = ParkMillerPrng(seed);
  var params = <String, int>{};
  var ans = 0;
  var mistakes = <int?>[];
  var vars = <String, Object>{};

  switch (kind) {
    case 'math_add_2digit':
      final a = rng.randInt(21, 89);
      final b = rng.randInt(12, 79);
      ans = a + b;
      params = {'a': a, 'b': b};
      mistakes = [ans - 10, ans + 10, ans + 1, ans - 1];
      vars = {'a': a, 'b': b, 'ans': ans};
      break;
    case 'math_sub_2digit':
      final a = rng.randInt(41, 99);
      final b = rng.randInt(12, 39);
      ans = a - b;
      params = {'a': a, 'b': b};
      mistakes = [ans + 10, ans - 10, ans + 2, a + b];
      vars = {'a': a, 'b': b, 'ans': ans};
      break;
    case 'math_mul_table':
      final a = rng.randInt(3, 9);
      final b = rng.randInt(4, 9);
      ans = a * b;
      params = {'a': a, 'b': b};
      mistakes = [ans + a, ans - a, ans + 10, a + b];
      vars = {'a': a, 'b': b, 'ans': ans};
      break;
    case 'math_div_exact':
      final b = rng.randInt(3, 9);
      final q = rng.randInt(3, 9);
      final a = b * q;
      ans = q;
      params = {'a': a, 'b': b, 'q': q};
      mistakes = [q + 1, q - 1, q + 2, b];
      vars = {'a': a, 'b': b, 'ans': ans};
      break;
    case 'math_linear_eq':
      final a = rng.randInt(2, 9);
      final x = rng.randInt(2, 12);
      final b = rng.randInt(1, 20);
      final c = a * x + b;
      ans = x;
      params = {'a': a, 'b': b, 'c': c, 'x': x};
      mistakes = [x + 1, x - 1, x + 2, c - b];
      vars = {'a': a, 'b': b, 'c': c, 'ans': ans};
      break;
    case 'math_linear_fn_value':
      final k = rng.randInt(2, 9);
      final mAbs = rng.randInt(1, 9);
      final mSign = rng.randInt(0, 1) == 1 ? 1 : -1;
      final m = mAbs * mSign;
      final x0 = rng.randInt(2, 9);
      ans = k * x0 + m;
      params = {'k': k, 'm': m, 'x0': x0};
      mistakes = [ans + k, ans - k, k * x0, k + x0 + m];
      final mExpr = m >= 0 ? '+ $m' : '− ${m.abs()}';
      vars = {'k': k, 'm': m, 'x0': x0, 'mExpr': mExpr, 'ans': ans};
      break;
    case 'math_percent_of':
      final p = _percentChoices[rng.randInt(0, 4)];
      final n = 20 * rng.randInt(2, 20);
      ans = (n * p) ~/ 100;
      params = {'p': p, 'n': n};
      mistakes = [ans * 2, _half(ans), n - ans, p];
      vars = {'p': p, 'n': n, 'ans': ans};
      break;
    case 'math_order_of_ops':
      final a = rng.randInt(2, 20);
      final b = rng.randInt(2, 9);
      final c = rng.randInt(2, 9);
      final bc = b * c;
      ans = a + bc;
      params = {'a': a, 'b': b, 'c': c};
      mistakes = [(a + b) * c, ans + 1, ans - 1, a * b + c];
      vars = {'a': a, 'b': b, 'c': c, 'bc': bc, 'ans': ans};
      break;
    case 'phys_distance_si_kmh':
      final k = rng.randInt(1, 6);
      final v = 18 * k;
      final t = rng.randInt(1, 5);
      ans = 300 * k * t;
      params = {'v': v, 't': t};
      mistakes = [v * t, v * t * 60, 5 * k * t, ans * 2];
      vars = {'v': v, 't': t, 'vMs': 5 * k, 'tSec': t * 60, 'ans': ans};
      break;
    case 'phys_density_si_liter':
      final r = _rhoTenthsChoices[rng.randInt(0, 4)];
      final V = 5 * rng.randInt(2, 10);
      ans = (r * V) ~/ 10;
      params = {'r': r, 'V': V};
      mistakes = [ans * 10, _div(ans, 10), _div(V * 10, r), ans + V];
      vars = {'r': r, 'V': V, 'rhoDisplay': _rhoDisplayMap[r]!, 'ans': ans};
      break;
    case 'phys_uniform_accel_distance':
      final a = 2 * rng.randInt(1, 4);
      final t = rng.randInt(2, 10);
      ans = (a * t * t) ~/ 2;
      params = {'a': a, 't': t};
      mistakes = [a * t, a * t * t, a * t * 2, ans + a];
      vars = {'a': a, 't': t, 'ans': ans};
      break;
    case 'phys_stopping_time':
      final a = rng.randInt(2, 8);
      final t = rng.randInt(2, 10);
      final v0 = a * t;
      ans = t;
      params = {'a': a, 't': t, 'v0': v0};
      mistakes = [v0 * a, a, v0 - a, t + 1];
      vars = {'a': a, 'v0': v0, 'ans': ans};
      break;
    case 'phys_free_fall_time':
      final t = rng.randInt(2, 9);
      final h = 5 * t * t;
      ans = t;
      params = {'t': t, 'h': h};
      mistakes = [t * 2, t * t, t + 1, _div(h, 10)];
      vars = {'h': h, 'ans': ans};
      break;
    case 'phys_net_force_accel':
      final m = rng.randInt(2, 12);
      final a = rng.randInt(2, 8);
      final f2 = rng.randInt(6, 30);
      final f1 = f2 + m * a;
      ans = a;
      params = {'m': m, 'a': a, 'F2': f2, 'F1': f1};
      mistakes = [_div(f1 + f2, m), _div(f1, m), a + 1, a * 2];
      vars = {'m': m, 'F1': f1, 'F2': f2, 'ans': ans};
      break;
    case 'phys_elevator_weight':
      final m = 10 * rng.randInt(3, 9);
      final a = rng.randInt(1, 5);
      ans = m * (10 - a);
      params = {'m': m, 'a': a};
      mistakes = [m * (10 + a), m * 10, m * a, ans + m];
      vars = {'m': m, 'a': a, 'ans': ans};
      break;
    case 'phys_work_delta_ke':
      final m = 2 * rng.randInt(1, 8);
      final v1 = rng.randInt(2, 6);
      final v2 = v1 + rng.randInt(2, 8);
      ans = (m * (v2 * v2 - v1 * v1)) ~/ 2;
      params = {'m': m, 'v1': v1, 'v2': v2};
      mistakes = [
        (m * (v2 - v1) * (v2 - v1)) ~/ 2,
        m * (v2 * v2 - v1 * v1),
        (m * v2 * v2) ~/ 2,
        m * (v2 - v1),
      ];
      vars = {'m': m, 'v1': v1, 'v2': v2, 'ans': ans};
      break;
    case 'phys_centripetal_accel':
      final R = rng.randInt(2, 8);
      final k = rng.randInt(2, 6);
      final v = R * k;
      ans = R * k * k;
      params = {'R': R, 'k': k, 'v': v};
      mistakes = [v * R, k, v * v, ans * 2];
      vars = {'R': R, 'v': v, 'ans': ans};
      break;
    case 'phys_hydraulic_press':
      final s1 = rng.randInt(2, 10);
      final k = rng.randInt(10, 50);
      final s2 = s1 * k;
      final f1 = 10 * rng.randInt(5, 30);
      ans = f1 * k;
      params = {'S1': s1, 'k': k, 'S2': s2, 'F1': f1};
      mistakes = [_half(ans), f1 * s1, f1 + s2, ans * 2];
      vars = {'S1': s1, 'S2': s2, 'F1': f1, 'ans': ans};
      break;
    case 'phys_hydrostatic_pressure':
      final h = rng.randInt(4, 40);
      ans = 10 * h;
      params = {'h': h};
      mistakes = [h, h * 100, ans + 10, ans * 2];
      vars = {'h': h, 'ans': ans};
      break;
    case 'phys_celsius_kelvin':
      final t = rng.randInt(7, 127);
      ans = t + 273;
      params = {'t': t};
      mistakes = [273 - t, t, t + 300, ans + 100];
      vars = {'t': t, 'ans': ans};
      break;
    case 'phys_moles_mass':
      final M = _molarMassChoices[rng.randInt(0, 4)];
      final nu = rng.randInt(2, 12);
      final m = M * nu;
      ans = nu;
      params = {'M': M, 'nu': nu, 'm': m};
      mistakes = [M, m, nu * 2, nu + 1];
      vars = {'M': M, 'm': m, 'ans': ans};
      break;
    case 'phys_uniform_field_voltage':
      final E = 500 * rng.randInt(2, 10);
      final d = 2 * rng.randInt(1, 10);
      ans = (E * d) ~/ 100;
      params = {'E': E, 'd': d};
      mistakes = [E * d, _div(E, d), (E * d) ~/ 10, ans * 2];
      vars = {'E': E, 'd': d, 'ans': ans};
      break;
    default:
      throw ArgumentError('Unsupported generator kind: $kind');
  }

  final distractors = <int>[];
  for (final cand in mistakes) {
    if (cand == null) continue;
    if (cand == ans) continue;
    if (!spec.allowNegative && cand <= 0) continue;
    if (distractors.contains(cand)) continue;
    distractors.add(cand);
    if (distractors.length == 3) break;
  }

  final step = _fillStep(ans);
  var kFill = 2;
  while (distractors.length < 3) {
    final cand = ans + kFill * step;
    if (cand != ans &&
        (spec.allowNegative || cand > 0) &&
        !distractors.contains(cand)) {
      distractors.add(cand);
    }
    kFill++;
  }

  final values = <int>[ans, distractors[0], distractors[1], distractors[2]];
  var correctIndex = 0;
  for (var i = 3; i >= 1; i--) {
    final j = rng.randInt(0, i);
    final tmp = values[i];
    values[i] = values[j];
    values[j] = tmp;
    if (correctIndex == i) {
      correctIndex = j;
    } else if (correctIndex == j) {
      correctIndex = i;
    }
  }

  if (avoidIndex >= 0 && avoidIndex <= 3 && correctIndex == avoidIndex) {
    final swapWith = (correctIndex + 1) % 4;
    final tmp = values[correctIndex];
    values[correctIndex] = values[swapWith];
    values[swapWith] = tmp;
    correctIndex = swapWith;
  }

  final options = values.map((v) => formatOptionValue(v, spec.unitUz)).toList();
  final textUz = _interpolate(spec.textUz, vars);
  final textRu = _interpolate(spec.textRu, vars);
  final explanationUz = _interpolate(spec.explanationUz, vars);
  final explanationRu = _interpolate(spec.explanationRu, vars);
  final wrongFeedbackUz = _interpolate(spec.wrongFeedbackUz, vars);
  final wrongFeedbackRu = _interpolate(spec.wrongFeedbackRu, vars);
  final contentHash = computeQuestionContentHash(textUz, options: options);

  return GeneratedParametricOutput(
    kind: kind,
    courseId: spec.courseId,
    seed: seed,
    avoidIndex: avoidIndex,
    params: params,
    answerValue: ans,
    textUz: textUz,
    textRu: textRu,
    options: options,
    correctIndex: correctIndex,
    explanationUz: explanationUz,
    explanationRu: explanationRu,
    wrongFeedbackUz: wrongFeedbackUz,
    wrongFeedbackRu: wrongFeedbackRu,
    contentHash: contentHash,
  );
}

bool _inRange(int? val, int lo, int hi) => val != null && val >= lo && val <= hi;

bool _checkParamRanges(String kind, Map<String, int> p) {
  switch (kind) {
    case 'math_add_2digit':
      return _inRange(p['a'], 21, 89) && _inRange(p['b'], 12, 79);
    case 'math_sub_2digit':
      return _inRange(p['a'], 41, 99) && _inRange(p['b'], 12, 39);
    case 'math_mul_table':
      return _inRange(p['a'], 3, 9) && _inRange(p['b'], 4, 9);
    case 'math_div_exact':
      return _inRange(p['b'], 3, 9) &&
          _inRange(p['q'], 3, 9) &&
          p['a'] == p['b']! * p['q']!;
    case 'math_linear_eq':
      return _inRange(p['a'], 2, 9) &&
          _inRange(p['x'], 2, 12) &&
          _inRange(p['b'], 1, 20) &&
          p['c'] == p['a']! * p['x']! + p['b']!;
    case 'math_linear_fn_value':
      final m = p['m'];
      return _inRange(p['k'], 2, 9) &&
          _inRange(p['x0'], 2, 9) &&
          m != null &&
          m.abs() >= 1 &&
          m.abs() <= 9;
    case 'math_percent_of':
      return _percentChoices.contains(p['p']) &&
          _inRange(p['n'], 40, 400) &&
          p['n']! % 20 == 0;
    case 'math_order_of_ops':
      return _inRange(p['a'], 2, 20) &&
          _inRange(p['b'], 2, 9) &&
          _inRange(p['c'], 2, 9);
    case 'phys_distance_si_kmh':
      return _inRange(p['v'], 18, 108) &&
          p['v']! % 18 == 0 &&
          _inRange(p['t'], 1, 5);
    case 'phys_density_si_liter':
      return _rhoTenthsChoices.contains(p['r']) &&
          _inRange(p['V'], 10, 50) &&
          p['V']! % 5 == 0;
    case 'phys_uniform_accel_distance':
      return _inRange(p['a'], 2, 8) &&
          p['a']! % 2 == 0 &&
          _inRange(p['t'], 2, 10);
    case 'phys_stopping_time':
      return _inRange(p['a'], 2, 8) &&
          _inRange(p['t'], 2, 10) &&
          p['v0'] == p['a']! * p['t']!;
    case 'phys_free_fall_time':
      return _inRange(p['t'], 2, 9) && p['h'] == 5 * p['t']! * p['t']!;
    case 'phys_net_force_accel':
      return _inRange(p['m'], 2, 12) &&
          _inRange(p['a'], 2, 8) &&
          _inRange(p['F2'], 6, 30) &&
          p['F1'] == p['F2']! + p['m']! * p['a']!;
    case 'phys_elevator_weight':
      return _inRange(p['m'], 30, 90) &&
          p['m']! % 10 == 0 &&
          _inRange(p['a'], 1, 5);
    case 'phys_work_delta_ke':
      return _inRange(p['m'], 2, 16) &&
          p['m']! % 2 == 0 &&
          _inRange(p['v1'], 2, 6) &&
          _inRange(p['v2'], p['v1']! + 2, p['v1']! + 8);
    case 'phys_centripetal_accel':
      return _inRange(p['R'], 2, 8) &&
          _inRange(p['k'], 2, 6) &&
          p['v'] == p['R']! * p['k']!;
    case 'phys_hydraulic_press':
      return _inRange(p['S1'], 2, 10) &&
          _inRange(p['k'], 10, 50) &&
          p['S2'] == p['S1']! * p['k']! &&
          _inRange(p['F1'], 50, 300) &&
          p['F1']! % 10 == 0;
    case 'phys_hydrostatic_pressure':
      return _inRange(p['h'], 4, 40);
    case 'phys_celsius_kelvin':
      return _inRange(p['t'], 7, 127);
    case 'phys_moles_mass':
      return _molarMassChoices.contains(p['M']) &&
          _inRange(p['nu'], 2, 12) &&
          p['m'] == p['M']! * p['nu']!;
    case 'phys_uniform_field_voltage':
      return _inRange(p['E'], 1000, 5000) &&
          p['E']! % 500 == 0 &&
          _inRange(p['d'], 2, 20) &&
          p['d']! % 2 == 0;
    default:
      return false;
  }
}

bool validateParametricVariant(String kind, GeneratedParametricOutput output) {
  final spec = kVariantGeneratorKindSpecs[kind];
  if (spec == null) return false;
  if (!_checkParamRanges(kind, output.params)) return false;

  late final int solved;
  try {
    solved = solveParametricKind(kind, output.params);
  } catch (_) {
    return false;
  }
  if (solved != output.answerValue) return false;
  if (!spec.allowNegative && solved <= 0) return false;
  if (output.options.length != 4) return false;
  if (output.options.toSet().length != 4) return false;
  if (output.correctIndex < 0 || output.correctIndex > 3) return false;

  final formattedAns = formatOptionValue(solved, spec.unitUz);
  final matches = output.options.where((o) => o == formattedAns).length;
  if (matches != 1) return false;
  if (output.options[output.correctIndex] != formattedAns) return false;

  for (final opt in output.options) {
    final rawNum = spec.unitUz.isNotEmpty && opt.endsWith(' ${spec.unitUz}')
        ? opt.substring(0, opt.length - (spec.unitUz.length + 1))
        : opt;
    final parsed = int.tryParse(rawNum);
    if (parsed == null) return false;
    if (!spec.allowNegative && parsed <= 0) return false;
  }

  return true;
}
