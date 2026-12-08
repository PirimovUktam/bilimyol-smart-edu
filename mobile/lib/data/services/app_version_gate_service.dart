import 'dart:async';

import 'package:flutter/foundation.dart'
    show TargetPlatform, defaultTargetPlatform, kIsWeb;

import '../../core/config/app_version_config.dart';
import '../../core/config/supabase_config.dart';

typedef AppClientConfigFetcher = Future<Object?> Function(String platform);

/// Evaluates whether the installed mobile binary satisfies the backend
/// `min_supported_build` requirement (`FIX-P1-54`).
///
/// On cold boot, returns a non-authoritative (`isAuthoritative: false`)
/// `upToDate` fallback when unconfigured, running in offline Demo mode,
/// targeting non-mobile hosts, or encountering transient network/timeout errors
/// so learners are never locked out during offline study. Callers holding a
/// previously confirmed (`isAuthoritative: true`) `forceUpdateRequired` state
/// keep the block until a new authoritative server verdict arrives.
class AppVersionGateService {
  final int currentBuildNumber;
  final String currentVersionName;
  final TargetPlatform? platformOverride;
  final Duration timeout;
  final AppClientConfigFetcher? remoteFetcher;

  const AppVersionGateService({
    this.currentBuildNumber = AppVersionConfig.currentBuildNumber,
    this.currentVersionName = AppVersionConfig.currentVersionName,
    this.platformOverride,
    this.timeout = const Duration(seconds: 5),
    this.remoteFetcher,
  });

  Future<AppVersionGateDecision> checkVersionGate() async {
    final fallback = AppVersionGateDecision.upToDate(
      currentBuild: currentBuildNumber,
      currentVersionName: currentVersionName,
      isAuthoritative: false,
    );
    if (kIsWeb && platformOverride == null) {
      return fallback;
    }

    final platformKey = AppVersionConfig.resolveMobilePlatformKey(
      platformOverride ?? defaultTargetPlatform,
    );
    if (platformKey == null) {
      return fallback;
    }

    final fetcher = remoteFetcher ?? _defaultRemoteFetcher;
    if (remoteFetcher == null &&
        (!SupabaseConfig.isConfigured || SupabaseConfig.isDemoModeActive)) {
      return fallback;
    }

    try {
      final raw = await fetcher(platformKey).timeout(timeout);
      final policy = AppClientVersionPolicy.tryParse(raw);
      if (policy == null) {
        return fallback;
      }
      return AppVersionConfig.evaluateVersionGate(
        currentBuild: currentBuildNumber,
        currentVersionName: currentVersionName,
        policy: policy,
      );
    } catch (_) {
      return fallback;
    }
  }

  Future<Object?> _defaultRemoteFetcher(String platform) async {
    final client = SupabaseConfig.client;
    if (client == null) return null;
    return client.rpc<Object?>(
      'get_app_client_config',
      params: <String, Object?>{'p_platform': platform},
    );
  }
}
