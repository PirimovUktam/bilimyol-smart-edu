import 'package:flutter/foundation.dart' show TargetPlatform, immutable;

/// Allowed HTTPS origins for mobile store update links (`FIX-P1-54`).
const Set<String> allowedStoreHosts = <String>{
  'play.google.com',
  'apps.apple.com',
  'bilimyol.uz',
  'www.bilimyol.uz',
};

enum AppVersionGateStatus {
  upToDate,
  updateRecommended,
  forceUpdateRequired,
}

@immutable
class AppClientVersionPolicy {
  final String platform;
  final int minSupportedBuild;
  final int recommendedBuild;
  final String minSupportedVersion;
  final String storeUrl;
  final String messageUz;
  final String messageRu;

  const AppClientVersionPolicy({
    required this.platform,
    required this.minSupportedBuild,
    required this.recommendedBuild,
    required this.minSupportedVersion,
    this.storeUrl = '',
    this.messageUz = '',
    this.messageRu = '',
  });

  Uri? get allowedStoreUri => AppVersionConfig.parseAllowedStoreUri(storeUrl);

  String localizedMessage({required bool isRu}) {
    final raw = isRu ? messageRu.trim() : messageUz.trim();
    if (raw.isNotEmpty) return raw;
    final fallback = isRu ? messageUz.trim() : messageRu.trim();
    return fallback;
  }

  /// Parses an RPC payload from `public.get_app_client_config(p_platform)`.
  /// Returns `null` when required fields are missing or invalid so callers fail
  /// open rather than trapping learners behind corrupt metadata.
  static AppClientVersionPolicy? tryParse(Object? raw) {
    if (raw is! Map) return null;
    final platformRaw = raw['platform'];
    if (platformRaw is! String) return null;
    final platform = platformRaw.trim().toLowerCase();
    if (platform != 'android' && platform != 'ios') return null;

    final minRaw = raw['min_supported_build'];
    final minBuild = minRaw is int
        ? minRaw
        : (minRaw is num ? minRaw.toInt() : null);
    if (minBuild == null || minBuild < 1) return null;

    final recRaw = raw['recommended_build'];
    final parsedRec = recRaw is int
        ? recRaw
        : (recRaw is num ? recRaw.toInt() : minBuild);
    final recommendedBuild = parsedRec < minBuild ? minBuild : parsedRec;

    final versionRaw = raw['min_supported_version'];
    final minVersion = versionRaw is String && versionRaw.trim().isNotEmpty
        ? versionRaw.trim()
        : '1.0.0';

    final rawStoreUrl = raw['store_url'] is String
        ? (raw['store_url'] as String).trim()
        : '';
    final validatedStoreUri = AppVersionConfig.parseAllowedStoreUri(
      rawStoreUrl,
    );

    final messageUz = raw['message_uz'] is String
        ? (raw['message_uz'] as String).trim()
        : '';
    final messageRu = raw['message_ru'] is String
        ? (raw['message_ru'] as String).trim()
        : '';

    return AppClientVersionPolicy(
      platform: platform,
      minSupportedBuild: minBuild,
      recommendedBuild: recommendedBuild,
      minSupportedVersion: minVersion,
      storeUrl: validatedStoreUri?.toString() ?? '',
      messageUz: messageUz,
      messageRu: messageRu,
    );
  }
}

@immutable
class AppVersionGateDecision {
  final AppVersionGateStatus status;
  final int currentBuild;
  final String currentVersionName;
  final AppClientVersionPolicy? policy;

  const AppVersionGateDecision({
    required this.status,
    required this.currentBuild,
    required this.currentVersionName,
    this.policy,
  });

  const AppVersionGateDecision.upToDate({
    this.currentBuild = AppVersionConfig.currentBuildNumber,
    this.currentVersionName = AppVersionConfig.currentVersionName,
    this.policy,
  }) : status = AppVersionGateStatus.upToDate;

  bool get requiresForceUpdate =>
      status == AppVersionGateStatus.forceUpdateRequired;
}

class AppVersionConfig {
  /// Kept in sync with `mobile/pubspec.yaml` (`version: 1.0.0+1`) and verified
  /// by unit tests. CI release builds also pass `--dart-define` overrides.
  static const int currentBuildNumber = int.fromEnvironment(
    'APP_BUILD_NUMBER',
    defaultValue: 1,
  );
  static const String currentVersionName = String.fromEnvironment(
    'APP_VERSION_NAME',
    defaultValue: '1.0.0',
  );

  static String? resolveMobilePlatformKey(TargetPlatform platform) {
    switch (platform) {
      case TargetPlatform.android:
        return 'android';
      case TargetPlatform.iOS:
        return 'ios';
      case TargetPlatform.fuchsia:
      case TargetPlatform.linux:
      case TargetPlatform.macOS:
      case TargetPlatform.windows:
        return null;
    }
  }

  /// Validates and parses an official HTTPS store link, rejecting non-HTTPS
  /// schemes, embedded credentials, non-default ports, and untrusted hosts.
  static Uri? parseAllowedStoreUri(String rawUrl) {
    final trimmed = rawUrl.trim();
    if (trimmed.isEmpty || trimmed.length > 512) return null;
    final uri = Uri.tryParse(trimmed);
    if (uri == null) return null;
    if (uri.scheme.toLowerCase() != 'https') return null;
    if (uri.userInfo.isNotEmpty) return null;
    if (uri.hasPort) return null;
    final host = uri.host.toLowerCase();
    if (!allowedStoreHosts.contains(host)) return null;
    return uri;
  }

  static AppVersionGateDecision evaluateVersionGate({
    required int currentBuild,
    required AppClientVersionPolicy policy,
    String currentVersionName = AppVersionConfig.currentVersionName,
  }) {
    if (currentBuild < policy.minSupportedBuild) {
      return AppVersionGateDecision(
        status: AppVersionGateStatus.forceUpdateRequired,
        currentBuild: currentBuild,
        currentVersionName: currentVersionName,
        policy: policy,
      );
    }
    if (currentBuild < policy.recommendedBuild) {
      return AppVersionGateDecision(
        status: AppVersionGateStatus.updateRecommended,
        currentBuild: currentBuild,
        currentVersionName: currentVersionName,
        policy: policy,
      );
    }
    return AppVersionGateDecision.upToDate(
      currentBuild: currentBuild,
      currentVersionName: currentVersionName,
      policy: policy,
    );
  }
}
