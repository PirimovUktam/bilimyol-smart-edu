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

    test('FIX-P1-13: every active Flutter client.rpc(...) call is covered by the canonical schema contract and migration #45', () {
      final mobileRoot = _resolveMobileRoot();
      final repoRoot = mobileRoot.parent;
      final libDir = Directory('${mobileRoot.path}/lib');
      expect(libDir.existsSync(), isTrue);

      const retiredStubRpcs = <String>{
        'award_xp',
        'evaluate_placement_answer',
        'save_placement_attempt',
      };
      final rpcCallPattern = RegExp(
        r'''\.rpc\s*(?:<(?:[^<>]|<(?:[^<>]|<(?:[^<>]|<[^<>]*>)*>)*>)*>)?\s*\(\s*['"]([a-zA-Z0-9_]+)['"]''',
      );
      final activeMobileRpcs = <String>{};

      for (final entity in libDir.listSync(recursive: true)) {
        if (entity is! File || !entity.path.endsWith('.dart')) continue;
        final src = entity.readAsStringSync();
        for (final match in rpcCallPattern.allMatches(src)) {
          final rpcName = match.group(1);
          if (rpcName != null && !retiredStubRpcs.contains(rpcName)) {
            activeMobileRpcs.add(rpcName);
          }
        }
      }
      expect(activeMobileRpcs.length, greaterThanOrEqualTo(14));

      final schemaContractFile = File('${repoRoot.path}/src/core/config/schemaContract.ts');
      final migrationsDir = Directory('${repoRoot.path}/supabase/migrations');
      final contractMigrations = migrationsDir
          .listSync()
          .whereType<File>()
          .where((f) => f.path.endsWith('.sql'))
          .where(
            (f) => f.readAsStringSync().contains(
              'CREATE OR REPLACE FUNCTION public.get_schema_contract_status()',
            ),
          )
          .toList()
        ..sort((a, b) => a.uri.pathSegments.last.compareTo(b.uri.pathSegments.last));
      expect(schemaContractFile.existsSync(), isTrue);
      expect(contractMigrations, isNotEmpty);

      final latestContractMigration = contractMigrations.last;
      final schemaContractSrc = schemaContractFile.readAsStringSync();
      final latestMigrationSrc = latestContractMigration.readAsStringSync();

      for (final rpcName in activeMobileRpcs) {
        expect(
          schemaContractSrc.contains("'$rpcName'"),
          isTrue,
          reason: 'Active Flutter RPC "$rpcName" must be listed in REQUIRED_PUBLIC_RPCS (schemaContract.ts)',
        );
        expect(
          latestMigrationSrc.contains('public.$rpcName('),
          isTrue,
          reason:
              'Active Flutter RPC "$rpcName" must be verified by public.get_schema_contract_status() in ${latestContractMigration.uri.pathSegments.last}',
        );
      }
    });
  });
}
