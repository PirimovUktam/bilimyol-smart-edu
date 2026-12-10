import 'package:flutter/foundation.dart' show TargetPlatform, immutable;

/// Allowed HTTPS origins for mobile store update links (`FIX-P1-54`).
const Set<String> allowedStoreHosts = <String>{
  'play.google.com',
  'apps.apple.com',
  'bilimyol.uz',
  'www.bilimyol.uz',
};

/// Mirrors `app_client_config_store_url_check` in
/// `supabase/migrations/20261210180100_w6_b2_app_min_supported_build.sql`
/// exactly so Dart and PostgreSQL agree 1:1 on accepted store URLs.
final RegExp _strictStoreUrlRegex = RegExp(
  r"^https://(play\.google\.com|apps\.apple\.com|(www\.)?bilimyol\.uz)(/[A-Za-z0-9._~:/?#@!$&'()*+,;=%-]*)?$",
);

/// Mirrors `app_client_config_version_check` in SQL migration #44.
final RegExp _strictVersionRegex = RegExp(
  r'^[0-9]+(\.[0-9]+){1,2}(-[A-Za-z0-9.-]+)?$',
);

const int _maxStoreUrlLength = 512;
const int _maxVersionLength = 32;
const int _maxMessageLength = 500;

enum AppVersionGateStatus {
  upToDate,
  updateRecommended,
  forceUpdateRequired,
}

int? _parseStrictPositiveInt(Object? raw) {
  if (raw is int) return raw >= 1 ? raw : null;
  if (raw is double) {
    if (!raw.isFinite) return null;
    final truncated = raw.truncateToDouble();
    if (raw != truncated) return null;
    if (truncated < 1 || truncated > 9007199254740991) return null;
    return truncated.toInt();
  }
  return null;
}

String _sanitizeBoundedMessage(Object? raw) {
  if (raw is! String) return '';
  final trimmed = raw.trim();
  if (trimmed.length <= _maxMessageLength) return trimmed;
  return trimmed.substring(0, _maxMessageLength);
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
    return isRu ? messageUz.trim() : messageRu.trim();
  }

  /// Parses an RPC payload from `public.get_app_client_config(p_platform)`.
  /// Returns `null` when required fields are missing or invalid (never throws
  /// on `NaN`/`Infinity` or fractional numbers) so callers fail open cleanly
  /// on initial cold boot without trapping learners behind corrupt metadata.
  static AppClientVersionPolicy? tryParse(Object? raw) {
    if (raw is! Map) return null;
    final platformRaw = raw['platform'];
    if (platformRaw is! String) return null;
    final platform = platformRaw.trim().toLowerCase();
    if (platform != 'android' && platform != 'ios') return null;

    final minBuild = _parseStrictPositiveInt(raw['min_supported_build']);
    if (minBuild == null) return null;

    final recRaw = raw['recommended_build'];
    final int recommendedBuild;
    if (recRaw == null) {
      recommendedBuild = minBuild;
    } else {
      final parsedRec = _parseStrictPositiveInt(recRaw);
      if (parsedRec == null) return null;
      recommendedBuild = parsedRec < minBuild ? minBuild : parsedRec;
    }

    final versionRaw = raw['min_supported_version'];
    final String minVersion;
    if (versionRaw is String &&
        versionRaw.isNotEmpty &&
        versionRaw.length <= _maxVersionLength &&
        !versionRaw.contains('\n') &&
        !versionRaw.contains('\r') &&
        _strictVersionRegex.hasMatch(versionRaw)) {
      minVersion = versionRaw;
    } else {
      minVersion = '1.0.0';
    }

    // Do NOT trim rawStoreUrl so leading/trailing whitespace or newlines are
    // strictly rejected in parity with SQL `app_client_config_store_url_check`.
    final rawStoreUrl = raw['store_url'] is String
        ? raw['store_url'] as String
        : '';
    final validatedStoreUri = AppVersionConfig.parseAllowedStoreUri(
      rawStoreUrl,
    );

    return AppClientVersionPolicy(
      platform: platform,
      minSupportedBuild: minBuild,
      recommendedBuild: recommendedBuild,
      minSupportedVersion: minVersion,
      storeUrl: validatedStoreUri?.toString() ?? '',
      messageUz: _sanitizeBoundedMessage(raw['message_uz']),
      messageRu: _sanitizeBoundedMessage(raw['message_ru']),
    );
  }
}

@immutable
class AppVersionGateDecision {
  final AppVersionGateStatus status;
  final int currentBuild;
  final String currentVersionName;
  final AppClientVersionPolicy? policy;

  /// `true` only when a live backend returned a valid [AppClientVersionPolicy].
  /// `false` when failing open during offline cold boot, timeout, demo mode,
  /// or non-mobile host checks — ensuring an already-confirmed force-update
  /// block cannot be dismissed by switching to Airplane Mode and tapping Retry.
  final bool isAuthoritative;

  const AppVersionGateDecision({
    required this.status,
    required this.currentBuild,
    required this.currentVersionName,
    this.policy,
    this.isAuthoritative = true,
  });

  const AppVersionGateDecision.upToDate({
    this.currentBuild = AppVersionConfig.currentBuildNumber,
    this.currentVersionName = AppVersionConfig.currentVersionName,
    this.policy,
    this.isAuthoritative = false,
  }) : status = AppVersionGateStatus.upToDate;

  bool get requiresForceUpdate =>
      status == AppVersionGateStatus.forceUpdateRequired;
}

class AppVersionConfig {
  /// Kept in sync with `mobile/pubspec.yaml` (`version: 1.0.0+1`) and verified
  /// by unit tests. Any manual `flutter build --build-number=N` override must
  /// pass the matching `--dart-define=APP_BUILD_NUMBER=N`.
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

  /// Validates and parses an official HTTPS store link in exact 1:1 parity
  /// with PostgreSQL `app_client_config_store_url_check`: rejects empty input,
  /// length > 512, leading/trailing whitespace or newlines, backslashes,
  /// control/non-ASCII chars, uppercase scheme/host, empty/non-empty userinfo,
  /// explicit ports (including `:443` and empty `:`), slashless query/fragment,
  /// non-HTTPS schemes, and untrusted hosts.
  static Uri? parseAllowedStoreUri(String rawUrl) {
    if (rawUrl.isEmpty || rawUrl.length > _maxStoreUrlLength) return null;
    if (rawUrl.contains('\n') || rawUrl.contains('\r')) return null;
    if (!_strictStoreUrlRegex.hasMatch(rawUrl)) return null;

    final uri = Uri.tryParse(rawUrl);
    if (uri == null) return null;
    if (uri.scheme != 'https') return null;
    if (uri.userInfo.isNotEmpty) return null;
    if (uri.hasPort) return null;
    if (!allowedStoreHosts.contains(uri.host)) return null;
    if (uri.toString().length > _maxStoreUrlLength) return null;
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
        isAuthoritative: true,
      );
    }
    if (currentBuild < policy.recommendedBuild) {
      return AppVersionGateDecision(
        status: AppVersionGateStatus.updateRecommended,
        currentBuild: currentBuild,
        currentVersionName: currentVersionName,
        policy: policy,
        isAuthoritative: true,
      );
    }
    return AppVersionGateDecision.upToDate(
      currentBuild: currentBuild,
      currentVersionName: currentVersionName,
      policy: policy,
      isAuthoritative: true,
    );
  }
}
