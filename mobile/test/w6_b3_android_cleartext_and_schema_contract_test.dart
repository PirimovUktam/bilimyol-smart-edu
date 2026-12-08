import 'dart:io';

import 'package:flutter_test/flutter_test.dart';

Directory _resolveMobileRoot() {
  final cwd = Directory.current;
  if (File('${cwd.path}${Platform.pathSeparator}pubspec.yaml').existsSync()) {
    return cwd;
  }
  final sub = Directory('${cwd.path}${Platform.pathSeparator}mobile');
  if (File('${sub.path}${Platform.pathSeparator}pubspec.yaml').existsSync()) {
    return sub;
  }
  throw StateError('Could not locate mobile/ root from ${cwd.path}');
}

String _stripXmlComments(String xml) {
  return xml.replaceAll(RegExp(r'<!--[\s\S]*?-->'), '');
}

Map<String, String> _parseTagAttributes(String openTag) {
  final attrs = <String, String>{};
  final attrPattern = RegExp(r'([A-Za-z0-9_:-]+)\s*=\s*"([^"]*)"');
  for (final match in attrPattern.allMatches(openTag)) {
    final key = match.group(1);
    final value = match.group(2);
    if (key != null && value != null) {
      attrs[key] = value;
    }
  }
  return attrs;
}

void main() {
  group('W6-B3 FIX-P3-08: Android release cleartext block & debug loopback parity', () {
    test('main/AndroidManifest.xml explicitly sets android:usesCleartextTraffic="false" and android:allowBackup="false"', () {
      final mobileRoot = _resolveMobileRoot();
      final mainManifestFile = File(
        '${mobileRoot.path}/android/app/src/main/AndroidManifest.xml',
      );
      expect(mainManifestFile.existsSync(), isTrue);

      final cleanXml = _stripXmlComments(mainManifestFile.readAsStringSync());
      final appOpenTags = RegExp(r'<application\b[^>]*>')
          .allMatches(cleanXml)
          .map((m) => m.group(0)!)
          .toList();
      expect(appOpenTags, hasLength(1));

      final attrs = _parseTagAttributes(appOpenTags.single);
      expect(
        attrs['android:allowBackup'],
        equals('false'),
        reason: 'Release manifest must disable Android Auto-Backup',
      );
      expect(
        attrs['android:usesCleartextTraffic'],
        equals('false'),
        reason: 'Release manifest must explicitly block cleartext HTTP across all API levels (FIX-P3-08)',
      );
    });

    test('debug network security config restricts cleartext exceptions strictly to 127.0.0.1 and localhost', () {
      final mobileRoot = _resolveMobileRoot();
      final debugConfigFile = File(
        '${mobileRoot.path}/android/app/src/debug/res/xml/debug_network_security_config.xml',
      );
      expect(debugConfigFile.existsSync(), isTrue);

      final cleanXml = _stripXmlComments(debugConfigFile.readAsStringSync());
      final baseTags = RegExp(r'<base-config\b[^>]*>')
          .allMatches(cleanXml)
          .map((m) => m.group(0)!)
          .toList();
      expect(baseTags, hasLength(1));
      final baseAttrs = _parseTagAttributes(baseTags.single);
      expect(baseAttrs['cleartextTrafficPermitted'], equals('false'));

      final domains = RegExp(r'<domain(?:\s[^>]*)?>([^<]+)</domain>')
          .allMatches(cleanXml)
          .map((m) => m.group(1)!.trim())
          .toList()
        ..sort();
      expect(domains, equals(['127.0.0.1', 'localhost']));
    });
  });
}
