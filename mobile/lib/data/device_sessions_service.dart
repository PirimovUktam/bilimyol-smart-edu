import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../core/auth/demo_session.dart';
import '../core/l10n/app_strings.dart';

enum DeviceFormFactor { mobile, tablet, desktop }

class DescribedUserAgent {
  final String label;
  final DeviceFormFactor kind;

  const DescribedUserAgent({required this.label, required this.kind});
}

DescribedUserAgent describeDeviceUserAgent(
  String? ua, {
  AppStrings strings = AppStrings.uz,
}) {
  final raw = (ua ?? '').trim();
  if (raw.isEmpty) {
    return DescribedUserAgent(
      label: strings.pick(
        uz: 'Noma’lum qurilma',
        ru: 'Неизвестное устройство',
        en: 'Unknown device',
      ),
      kind: DeviceFormFactor.desktop,
    );
  }
  if (RegExp(r'\bDart\b|dart:io', caseSensitive: false).hasMatch(raw)) {
    return DescribedUserAgent(
      label: strings.pick(
        uz: 'BilimYöl ilova',
        ru: 'Приложение BilimYöl',
        en: 'BilimYöl app',
      ),
      kind: DeviceFormFactor.mobile,
    );
  }

  var browser = '';
  if (RegExp(r'\bEdg(?:A|iOS)?/', caseSensitive: false).hasMatch(raw)) {
    browser = 'Edge';
  } else if (RegExp(r'\bOPR/|\bOpera\b', caseSensitive: false).hasMatch(raw)) {
    browser = 'Opera';
  } else if (RegExp(r'\bSamsungBrowser/', caseSensitive: false).hasMatch(raw)) {
    browser = 'Samsung Internet';
  } else if (RegExp(r'\b(?:Firefox|FxiOS)/', caseSensitive: false).hasMatch(raw)) {
    browser = 'Firefox';
  } else if (RegExp(r'\b(?:Chrome|CriOS)/', caseSensitive: false).hasMatch(raw)) {
    browser = 'Chrome';
  } else if (RegExp(r'\bSafari/', caseSensitive: false).hasMatch(raw)) {
    browser = 'Safari';
  }

  var os = '';
  var kind = DeviceFormFactor.desktop;
  if (RegExp(r'\biPad\b', caseSensitive: false).hasMatch(raw)) {
    os = 'iPad';
    kind = DeviceFormFactor.tablet;
  } else if (RegExp(r'\biPhone\b|\biPod\b', caseSensitive: false).hasMatch(raw)) {
    os = 'iPhone';
    kind = DeviceFormFactor.mobile;
  } else if (RegExp(r'\bAndroid\b', caseSensitive: false).hasMatch(raw)) {
    os = 'Android';
    kind = RegExp(r'\bMobile\b', caseSensitive: false).hasMatch(raw)
        ? DeviceFormFactor.mobile
        : DeviceFormFactor.tablet;
  } else if (RegExp(r'\bWindows\b', caseSensitive: false).hasMatch(raw)) {
    os = 'Windows';
  } else if (RegExp(r'\bMac OS X\b|\bMacintosh\b', caseSensitive: false).hasMatch(raw)) {
    os = 'macOS';
  } else if (RegExp(r'\bCrOS\b', caseSensitive: false).hasMatch(raw)) {
    os = 'ChromeOS';
  } else if (RegExp(r'\bLinux\b', caseSensitive: false).hasMatch(raw)) {
    os = 'Linux';
  }

  if (browser.isNotEmpty && os.isNotEmpty) {
    return DescribedUserAgent(label: '$browser · $os', kind: kind);
  }
  if (browser.isNotEmpty) {
    return DescribedUserAgent(label: browser, kind: kind);
  }
  if (os.isNotEmpty) {
    return DescribedUserAgent(label: os, kind: kind);
  }
  return DescribedUserAgent(
    label: strings.pick(
      uz: 'Noma’lum brauzer',
      ru: 'Неизвестный браузер',
      en: 'Unknown browser',
    ),
    kind: DeviceFormFactor.desktop,
  );
}

/// Extract GoTrue's `session_id` claim from an access JWT without verifying it.
String? extractJwtSessionId(String? accessToken) {
  if (accessToken == null || accessToken.isEmpty) return null;
  final parts = accessToken.split('.');
  if (parts.length < 2 || parts[1].isEmpty) return null;
  try {
    final normalized = base64Url.normalize(parts[1]);
    final decoded = utf8.decode(base64Url.decode(normalized));
    final parsed = jsonDecode(decoded);
    if (parsed is Map && parsed['session_id'] is String) {
      final value = (parsed['session_id'] as String).trim();
      return value.isNotEmpty ? value : null;
    }
  } catch (_) {
    return null;
  }
  return null;
}

class DeviceSession {
  final String id;
  final DateTime createdAt;
  final DateTime lastActiveAt;
  final String? userAgent;
  final String? ip;
  final String? client;
  final String? deviceLabel;
  final bool isCurrent;

  const DeviceSession({
    required this.id,
    required this.createdAt,
    required this.lastActiveAt,
    this.userAgent,
    this.ip,
    this.client,
    this.deviceLabel,
    required this.isCurrent,
  });

  String get displayLabel => localizedDisplayLabel(AppStrings.uz);

  String localizedDisplayLabel(AppStrings strings) {
    final trimmed = deviceLabel?.trim();
    if (trimmed != null && trimmed.isNotEmpty) return trimmed;
    return describeDeviceUserAgent(userAgent, strings: strings).label;
  }

  DeviceFormFactor get formFactor {
    final uaKind = describeDeviceUserAgent(userAgent).kind;
    if (client == 'android' || client == 'ios') {
      return uaKind == DeviceFormFactor.tablet
          ? DeviceFormFactor.tablet
          : DeviceFormFactor.mobile;
    }
    return uaKind;
  }

  String? get clientDisplayName => switch (client) {
    'web' => 'Web',
    'android' => 'Android',
    'ios' => 'iOS',
    _ => null,
  };

  factory DeviceSession.fromJson(Map<String, dynamic> json) {
    final id = (json['id'] as String? ?? '').trim();
    final createdAt = DateTime.parse(json['created_at'] as String).toLocal();
    final lastActiveRaw = json['last_active_at'] as String?;
    final lastActiveAt = lastActiveRaw != null
        ? DateTime.parse(lastActiveRaw).toLocal()
        : createdAt;
    return DeviceSession(
      id: id,
      createdAt: createdAt,
      lastActiveAt: lastActiveAt,
      userAgent: json['user_agent'] as String?,
      ip: json['ip'] as String?,
      client: json['client'] as String?,
      deviceLabel: json['device_label'] as String?,
      isCurrent: json['is_current'] == true,
    );
  }

  static DeviceSession? tryFromJson(Object? raw) {
    if (raw is! Map) return null;
    try {
      final map = Map<String, dynamic>.from(raw);
      final id = map['id'];
      final created = map['created_at'];
      if (id is! String || id.trim().isEmpty || created is! String) {
        return null;
      }
      return DeviceSession.fromJson(map);
    } catch (_) {
      return null;
    }
  }
}

abstract class IDeviceSessionsService {
  Future<List<DeviceSession>> list();
  Future<bool> revoke(String sessionId);
  Future<void> touch({bool force = false});
}

class DeviceSessionsService implements IDeviceSessionsService {
  static const Duration _touchInterval = Duration(minutes: 5);

  final SupabaseClient? _client;
  final Map<String, DateTime> _lastTouched = {};

  DeviceSessionsService(this._client);

  bool get _isReady =>
      _client != null &&
      !demoSessionActive.value &&
      _client.auth.currentSession != null;

  @override
  Future<List<DeviceSession>> list() async {
    final client = _client;
    if (client == null || demoSessionActive.value) return const [];
    final raw = await client.rpc('list_my_device_sessions');
    if (raw is! List) return const [];
    final sessions = <DeviceSession>[];
    for (final item in raw) {
      final parsed = DeviceSession.tryFromJson(item);
      if (parsed != null) sessions.add(parsed);
    }
    return List<DeviceSession>.unmodifiable(sessions);
  }

  @override
  Future<bool> revoke(String sessionId) async {
    final client = _client;
    if (client == null || demoSessionActive.value || sessionId.isEmpty) {
      return false;
    }
    final raw = await client.rpc(
      'revoke_my_device_session',
      params: {'p_session_id': sessionId},
    );
    return raw == true;
  }

  @override
  Future<void> touch({bool force = false}) async {
    if (!_isReady) return;
    final client = _client!;
    final session = client.auth.currentSession;
    if (session == null) return;
    final sessionId = extractJwtSessionId(session.accessToken);
    if (sessionId == null) return;

    final now = DateTime.now();
    final previous = _lastTouched[sessionId];
    if (!force &&
        previous != null &&
        now.difference(previous) < _touchInterval) {
      return;
    }
    _lastTouched[sessionId] = now;

    final isIos = defaultTargetPlatform == TargetPlatform.iOS;
    final clientType = isIos ? 'ios' : 'android';
    final deviceLabel = isIos ? 'iPhone ilova' : 'Android ilova';

    try {
      await client.rpc(
        'touch_device_session',
        params: {
          'p_client': clientType,
          'p_device_label': deviceLabel,
        },
      );
    } catch (_) {
      // Non-critical activity ping; never disrupt user flows.
    }
  }
}
