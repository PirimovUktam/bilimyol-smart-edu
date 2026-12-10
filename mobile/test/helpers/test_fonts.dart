import 'dart:io';

import 'package:flutter/services.dart';

bool _testFontsLoaded = false;

Future<void> _loadFontIfPresent(String family, List<String> relativePaths) async {
  final loader = FontLoader(family);
  var added = false;
  for (final relPath in relativePaths) {
    final direct = File(relPath);
    final file = direct.existsSync() ? direct : File('mobile/$relPath');
    if (file.existsSync()) {
      final bytes = await file.readAsBytes();
      loader.addFont(Future.value(ByteData.sublistView(bytes)));
      added = true;
    }
  }
  if (added) {
    await loader.load();
  }
}

File? _locateMaterialIconsFont() {
  final sep = Platform.pathSeparator;
  final suffix = [
    'bin',
    'cache',
    'artifacts',
    'material_fonts',
    'MaterialIcons-Regular.otf',
  ].join(sep);

  final envRoot = Platform.environment['FLUTTER_ROOT']?.trim();
  if (envRoot != null && envRoot.isNotEmpty) {
    final candidate = File('$envRoot$sep$suffix');
    if (candidate.existsSync()) return candidate;
  }

  var dir = File(Platform.resolvedExecutable).parent;
  for (var i = 0; i < 8; i += 1) {
    final candidate = File('${dir.path}$sep$suffix');
    if (candidate.existsSync()) return candidate;
    final parent = dir.parent;
    if (parent.path == dir.path) break;
    dir = parent;
  }
  return null;
}

/// Loads repository-bundled typography (`mobile/assets/fonts/*.ttf`) and the
/// active SDK's `MaterialIcons-Regular.otf` without workstation-specific paths
/// (`FIX-P3-05`).
Future<void> ensureReadableTestFonts() async {
  if (_testFontsLoaded) return;
  _testFontsLoaded = true;

  await _loadFontIfPresent('Plus Jakarta Sans', const [
    'assets/fonts/PlusJakartaSans-Regular.ttf',
    'assets/fonts/PlusJakartaSans-Medium.ttf',
    'assets/fonts/PlusJakartaSans-SemiBold.ttf',
    'assets/fonts/PlusJakartaSans-Bold.ttf',
    'assets/fonts/PlusJakartaSans-ExtraBold.ttf',
  ]);
  await _loadFontIfPresent('JetBrains Mono', const [
    'assets/fonts/JetBrainsMono-Regular.ttf',
    'assets/fonts/JetBrainsMono-Medium.ttf',
    'assets/fonts/JetBrainsMono-SemiBold.ttf',
    'assets/fonts/JetBrainsMono-Bold.ttf',
  ]);

  final materialIcons = _locateMaterialIconsFont();
  if (materialIcons != null) {
    final bytes = await materialIcons.readAsBytes();
    final loader = FontLoader('MaterialIcons')
      ..addFont(Future.value(ByteData.sublistView(bytes)));
    await loader.load();
  }
}
