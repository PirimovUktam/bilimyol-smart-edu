import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const repoRoot = path.resolve(import.meta.dirname, '../..');

function readRepoFile(relativePath: string): string {
  const fullPath = path.join(repoRoot, relativePath);
  if (!fs.existsSync(fullPath)) {
    throw new Error(`Missing required file: ${relativePath}`);
  }
  return fs.readFileSync(fullPath, 'utf8');
}

function extractJobBlock(ciSource: string, jobName: string): string {
  const lines = ciSource.split(/\r?\n/);
  const start = lines.findIndex((line) => line === `  ${jobName}:`);
  if (start === -1) return '';
  const collected = [lines[start]];
  for (let i = start + 1; i < lines.length; i++) {
    if (/^ {2}[A-Za-z0-9_-]+:\s*$/.test(lines[i]) || /^\S/.test(lines[i])) break;
    collected.push(lines[i]);
  }
  return collected.join('\n');
}

function collectDartFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectDartFiles(full));
    } else if (entry.isFile() && entry.name.endsWith('.dart')) {
      results.push(full);
    }
  }
  return results;
}

describe('W6-B2 FIX-P1-54: Apple PrivacyInfo.xcprivacy, Export Compliance & Xcode Signing Hygiene', () => {
  it('ships valid mobile/ios/Runner/PrivacyInfo.xcprivacy declaring UserDefaults (CA92.1) and FileTimestamp (C617.1) with tracking disabled', () => {
    const privacyPath = path.join(repoRoot, 'mobile/ios/Runner/PrivacyInfo.xcprivacy');
    expect(fs.existsSync(privacyPath), 'PrivacyInfo.xcprivacy must exist (Apple ITMS-91053)').toBe(true);
    const xml = fs.readFileSync(privacyPath, 'utf8');

    expect(xml).toContain('<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN"');
    expect(xml).toMatch(/<key>NSPrivacyTracking<\/key>\s*<false\/>/);
    expect(xml).toMatch(/<key>NSPrivacyTrackingDomains<\/key>\s*<array\/>/);
    expect(xml).toContain('<key>NSPrivacyAccessedAPITypes</key>');
    expect(xml).toContain('<string>NSPrivacyAccessedAPICategoryUserDefaults</string>');
    expect(xml).toContain('<string>CA92.1</string>');
    expect(xml).toContain('<string>NSPrivacyAccessedAPICategoryFileTimestamp</string>');
    expect(xml).toContain('<string>C617.1</string>');
    expect(xml).toContain('<key>NSPrivacyCollectedDataTypes</key>');
    expect(xml).not.toMatch(/<key>NSPrivacyCollectedDataTypeTracking<\/key>\s*<true\/>/);
  });

  it('registers PrivacyInfo.xcprivacy in PBXFileReference, PBXBuildFile, Runner PBXGroup, and PBXResourcesBuildPhase', () => {
    const pbx = readRepoFile('mobile/ios/Runner.xcodeproj/project.pbxproj');

    const fileRefMatch = pbx.match(
      /([0-9A-F]{24})\s*\/\*\s*PrivacyInfo\.xcprivacy\s*\*\/\s*=\s*\{isa = PBXFileReference;[^}]*path = PrivacyInfo\.xcprivacy;\s*sourceTree = "<group>";\s*\};/,
    );
    expect(fileRefMatch, 'PrivacyInfo.xcprivacy must have a PBXFileReference').not.toBeNull();
    const fileRefId = fileRefMatch![1];

    const buildFileMatch = pbx.match(
      new RegExp(
        `([0-9A-F]{24})\\s*/\\*\\s*PrivacyInfo\\.xcprivacy in Resources\\s*\\*/\\s*=\\s*\\{isa = PBXBuildFile;\\s*fileRef = ${fileRefId}\\s*/\\*\\s*PrivacyInfo\\.xcprivacy\\s*\\*/;\\s*\\};`,
      ),
    );
    expect(buildFileMatch, 'PrivacyInfo.xcprivacy must have a PBXBuildFile').not.toBeNull();
    const buildFileId = buildFileMatch![1];

    const runnerGroup = pbx.match(/97C146F01CF9000F007C117D \/\* Runner \*\/ = \{[\s\S]*?children = \(([\s\S]*?)\);/);
    expect(runnerGroup?.[1]).toContain(`${fileRefId} /* PrivacyInfo.xcprivacy */`);

    const resourcesPhase = pbx.match(
      /97C146EC1CF9000F007C117D \/\* Resources \*\/ = \{[\s\S]*?files = \(([\s\S]*?)\);/,
    );
    expect(resourcesPhase?.[1]).toContain(`${buildFileId} /* PrivacyInfo.xcprivacy in Resources */`);
  });

  it('sets ITSAppUsesNonExemptEncryption=false, clean CFBundleName, unified uz.bilimyol.mobile IDs, and never hardcodes a fake Apple DEVELOPMENT_TEAM or Release dev cert', () => {
    const plist = readRepoFile('mobile/ios/Runner/Info.plist');
    expect(plist).toMatch(/<key>ITSAppUsesNonExemptEncryption<\/key>\s*<false\/>/);
    expect(plist).toMatch(/<key>CFBundleDisplayName<\/key>\s*<string>BilimYo‘l Smart Edu<\/string>/);
    expect(plist).toMatch(/<key>CFBundleName<\/key>\s*<string>BilimYol<\/string>/);
    expect(plist).toContain('<string>uz.bilimyol.mobile</string>');

    const pbx = readRepoFile('mobile/ios/Runner.xcodeproj/project.pbxproj');
    const runnerBundleIds = [...pbx.matchAll(/PRODUCT_BUNDLE_IDENTIFIER = ([^;]+);/g)].map((m) => m[1]);
    expect(runnerBundleIds.length).toBeGreaterThanOrEqual(6);
    for (const id of runnerBundleIds) {
      expect(['uz.bilimyol.mobile', 'uz.bilimyol.mobile.RunnerTests']).toContain(id);
    }

    // Release XCBuildConfiguration must use Apple Distribution, never iPhone Developer.
    const releaseProjectConfig = pbx.match(
      /97C147041CF9000F007C117D \/\* Release \*\/ = \{[\s\S]*?name = Release;\s*\};/,
    );
    expect(releaseProjectConfig).not.toBeNull();
    expect(releaseProjectConfig![0]).toContain('"CODE_SIGN_IDENTITY[sdk=iphoneos*]" = "Apple Distribution";');
    expect(releaseProjectConfig![0]).not.toContain('iPhone Developer');

    // Never fabricate or commit an Apple DEVELOPMENT_TEAM identifier.
    expect(pbx).not.toMatch(/DEVELOPMENT_TEAM\s*=\s*[A-Z0-9]{10}\s*;/);

    const releaseXcconfig = readRepoFile('mobile/ios/Flutter/Release.xcconfig');
    expect(releaseXcconfig).toContain('#include? "Signing.xcconfig"');
    const iosGitignore = readRepoFile('mobile/ios/.gitignore');
    expect(iosGitignore).toContain('Flutter/Signing.xcconfig');

    const manifest = readRepoFile('mobile/android/app/src/main/AndroidManifest.xml');
    expect(manifest).toContain('android:scheme="uz.bilimyol.mobile"');
    expect(manifest).toMatch(
      /<queries>[\s\S]*android\.intent\.action\.VIEW[\s\S]*android:scheme="https"[\s\S]*<\/queries>/,
    );

    // Never serve fake placeholder Universal Links / App Links files in public/.well-known/.
    const wellKnownDir = path.join(repoRoot, 'public/.well-known');
    for (const file of ['apple-app-site-association', 'assetlinks.json']) {
      expect(
        fs.existsSync(path.join(wellKnownDir, file)),
        `${file} must not be published with fabricated Team ID or keystore SHA-256`,
      ).toBe(false);
    }
  });
});

describe('W6-B2 FIX-P1-54: Stable Flutter SDK Pin, Null-Aware Syntax Removal, & Store CI Jobs', () => {
  it('uses a non-beta Dart/Flutter SDK constraint, real description, Flutter 3.47.9 lockfile parity, and zero ?null-aware collection elements across mobile/lib and mobile/test', () => {
    const pubspec = readRepoFile('mobile/pubspec.yaml');
    expect(pubspec).not.toContain('A new Flutter project.');
    expect(pubspec).not.toMatch(/sdk:\s*.*(beta|dev|pre)/i);
    expect(pubspec).toMatch(/sdk:\s*\^3\.12\.0\b/);
    expect(pubspec).toMatch(/flutter:\s*["']>=3\.44\.0["']/);

    const pubspecLock = readRepoFile('mobile/pubspec.lock');
    expect(pubspecLock).not.toMatch(/dart:\s*".*(beta|dev|pre)/i);
    // Verify lockfile satisfies Flutter 3.47.9 stable SDK caret minimums (`meta: ^1.18.3`, `vector_math: ^2.4.0`).
    const metaVersion = pubspecLock.match(/^ {2}meta:\r?\n(?: {4}.+\r?\n)*? {4}version: "([^"]+)"/m)?.[1];
    const vmVersion = pubspecLock.match(/^ {2}vector_math:\r?\n(?: {4}.+\r?\n)*? {4}version: "([^"]+)"/m)?.[1];
    expect(metaVersion).toBeDefined();
    expect(vmVersion).toBeDefined();
    const parseSemver = (v: string) => v.split('.').map((n) => Number.parseInt(n, 10));
    const [mmMaj, mmMin, mmPat] = parseSemver(metaVersion!);
    expect(mmMaj === 1 && (mmMin > 18 || (mmMin === 18 && mmPat >= 3))).toBe(true);
    const [vmMaj, vmMin] = parseSemver(vmVersion!);
    expect(vmMaj === 2 && vmMin >= 4).toBe(true);

    const dartFiles = [
      ...collectDartFiles(path.join(repoRoot, 'mobile/lib')),
      ...collectDartFiles(path.join(repoRoot, 'mobile/test')),
    ];
    expect(dartFiles.length).toBeGreaterThan(80);
    const offenders: string[] = [];
    for (const file of dartFiles) {
      const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
      lines.forEach((line, idx) => {
        const code = line.replace(/\/\/.*$/, '');
        // Match leading list `?ident`, inline `[?ident` / `, ?ident`, or map value `: ?ident`
        // while excluding ternary `cond ? a : b` and string literals.
        const strippedStrings = code.replace(/'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"/g, "''");
        if (
          /^\s*\?[a-zA-Z_]/.test(strippedStrings) ||
          /[[,]\s*\?[a-zA-Z_]/.test(strippedStrings) ||
          /:\s*\?[a-zA-Z_]/.test(strippedStrings)
        ) {
          offenders.push(`${path.relative(repoRoot, file)}:${idx + 1}: ${line.trim()}`);
        }
      });
    }
    expect(offenders, `Remove beta ?null-aware elements: ${offenders.join('; ')}`).toEqual([]);
  });

  it('pins CI Flutter jobs to stable 3.47.9, cryptographically verifies .aab via jarsigner, and adds secret-free macOS iOS --no-codesign CI build', () => {
    const ci = readRepoFile('.github/workflows/ci.yml');
    expect(ci).not.toMatch(/channel:\s*beta\b/);
    expect(ci).not.toContain('3.45.0-0.1.pre');
    expect(ci).toMatch(/channel:\s*stable\b/);
    expect(ci).toMatch(/flutter-version:\s*'3\.47\.9'/);

    const mobileRelease = extractJobBlock(ci, 'mobile-release');
    expect(mobileRelease).toContain('flutter build appbundle --release');
    expect(mobileRelease).toContain('app-release.aab');
    expect(mobileRelease).toContain('bilimyol-mobile-release-aab');
    expect(mobileRelease).toContain('jarsigner -verify "$aab_path"');
    expect(mobileRelease).toContain('^jar verified\\.$');
    expect(mobileRelease).toContain('grep -qi "unsigned"');
    expect(mobileRelease).toContain('Not a signed jar file');
    expect(mobileRelease).toContain('Owner:');

    const iosBuild = extractJobBlock(ci, 'mobile-ios-build');
    expect(iosBuild, 'ci.yml must define a mobile-ios-build job').not.toBe('');
    expect(iosBuild).toMatch(/runs-on:\s*macos-latest\b/);
    expect(iosBuild).toMatch(/timeout-minutes:\s*\d+/);
    expect(iosBuild).toContain('plutil -lint ios/Runner/Info.plist ios/Runner/PrivacyInfo.xcprivacy');
    expect(iosBuild).toContain('flutter pub get --enforce-lockfile');
    expect(iosBuild).toContain('flutter build ios --release --no-codesign');
    expect(iosBuild).toContain('build/ios/iphoneos/Runner.app/PrivacyInfo.xcprivacy');
    expect(iosBuild).toContain('CFBundleIdentifier');
    expect(iosBuild).toContain('ITSAppUsesNonExemptEncryption');
    expect(iosBuild).not.toContain('ANDROID_KEYSTORE_BASE64');
    expect(iosBuild).not.toContain('SUPABASE_SERVICE_ROLE');
  });

  it('includes forward-only idempotent SQL migration #44 for min_supported_build force-update gate', () => {
    const migration = readRepoFile('supabase/migrations/20261211000100_w6_b2_app_min_supported_build.sql');
    expect(migration).toContain('BEGIN;');
    expect(migration).toContain('COMMIT;');
    expect(migration).toContain('public.app_client_config');
    expect(migration).toContain('min_supported_build');
    expect(migration).toContain('FORCE ROW LEVEL SECURITY');
    expect(migration).toContain('(SELECT public.is_admin())');
    expect(migration).toContain('public.get_app_client_config');
    expect(migration).toContain("SET search_path = ''");
    expect(migration).toContain("NOTIFY pgrst, 'reload schema';");
  });
});
