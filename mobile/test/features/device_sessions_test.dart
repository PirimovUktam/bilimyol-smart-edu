import 'dart:convert';

import 'package:bilimyol_mobile/app/providers.dart';
import 'package:bilimyol_mobile/core/l10n/app_strings.dart';
import 'package:bilimyol_mobile/core/theme/app_theme.dart';
import 'package:bilimyol_mobile/data/device_sessions_service.dart';
import 'package:bilimyol_mobile/features/profile/device_sessions_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';

class _FakeDeviceSessionsService implements IDeviceSessionsService {
  List<DeviceSession> sessions;
  Object? listError;
  bool revokeResult = true;
  int listCalls = 0;
  final List<String> revokedIds = [];

  _FakeDeviceSessionsService({
    this.sessions = const [],
    this.listError,
  });

  @override
  Future<List<DeviceSession>> list() async {
    listCalls += 1;
    if (listError != null) throw listError!;
    return sessions;
  }

  @override
  Future<bool> revoke(String sessionId) async {
    revokedIds.add(sessionId);
    if (revokeResult) {
      sessions = sessions.where((s) => s.id != sessionId).toList();
    }
    return revokeResult;
  }

  @override
  Future<void> touch({bool force = false}) async {}
}

Widget _wrapScreen(IDeviceSessionsService service) {
  return ProviderScope(
    overrides: [
      deviceSessionsServiceProvider.overrideWithValue(service),
    ],
    child: MaterialApp(
      locale: const Locale('uz'),
      supportedLocales: AppStrings.supportedLocales,
      localizationsDelegates: AppStrings.localizationsDelegates,
      theme: AppTheme.lightTheme,
      home: const DeviceSessionsScreen(),
    ),
  );
}

String _makeJwt(Map<String, Object?> payload) {
  final header = base64Url.encode(utf8.encode(jsonEncode({'alg': 'HS256'}))).replaceAll('=', '');
  final body = base64Url.encode(utf8.encode(jsonEncode(payload))).replaceAll('=', '');
  return '$header.$body.sig';
}

void main() {
  group('DeviceSession model & helpers', () {
    test('parses JSON timestamps to local DateTime and exposes metadata', () {
      final session = DeviceSession.fromJson({
        'id': 'sess-1',
        'created_at': '2026-12-19T05:00:00.000Z',
        'last_active_at': '2026-12-19T06:15:00.000Z',
        'user_agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0 Safari/537.36',
        'ip': '198.51.100.7',
        'client': 'web',
        'device_label': 'Chrome · Windows',
        'is_current': true,
      });

      expect(session.id, 'sess-1');
      expect(session.createdAt.isUtc, isFalse);
      expect(session.lastActiveAt.isUtc, isFalse);
      expect(session.displayLabel, 'Chrome · Windows');
      expect(session.clientDisplayName, 'Web');
      expect(session.formFactor, DeviceFormFactor.desktop);
      expect(session.ip, '198.51.100.7');
      expect(session.isCurrent, isTrue);
    });

    test('falls back to User-Agent description when device_label is absent', () {
      final session = DeviceSession.tryFromJson({
        'id': 'sess-2',
        'created_at': '2026-12-19T05:00:00.000Z',
        'last_active_at': '2026-12-19T05:05:00.000Z',
        'user_agent': 'Dart/3.13 (dart:io)',
        'client': 'android',
        'device_label': null,
        'is_current': false,
      });

      expect(session, isNotNull);
      expect(session!.displayLabel, 'BilimYöl ilova');
      expect(session.formFactor, DeviceFormFactor.mobile);
      expect(DeviceSession.tryFromJson({'bad': true}), isNull);
    });

    test('extracts session_id from JWT payload safely', () {
      expect(extractJwtSessionId(_makeJwt({'session_id': 'abc-123'})), 'abc-123');
      expect(extractJwtSessionId('invalid.token'), isNull);
      expect(extractJwtSessionId(null), isNull);
    });
  });

  group('DeviceSessionsScreen widget', () {
    final now = DateTime.now();
    List<DeviceSession> makeSamples() => [
      DeviceSession(
        id: 'sess-current',
        createdAt: now.subtract(const Duration(hours: 2)),
        lastActiveAt: now.subtract(const Duration(minutes: 2)),
        userAgent: 'Dart/3.13 (dart:io)',
        ip: '198.51.100.10',
        client: 'android',
        deviceLabel: 'Android ilova',
        isCurrent: true,
      ),
      DeviceSession(
        id: 'sess-other',
        createdAt: now.subtract(const Duration(days: 1)),
        lastActiveAt: now.subtract(const Duration(hours: 3)),
        userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0 Safari/537.36',
        ip: '203.0.113.5',
        client: 'web',
        deviceLabel: 'Chrome · Windows',
        isCurrent: false,
      ),
    ];

    testWidgets('renders rows, current chip, and revokes only non-current session after confirm', (tester) async {
      final fake = _FakeDeviceSessionsService(sessions: makeSamples());
      await tester.pumpWidget(_wrapScreen(fake));
      await tester.pumpAndSettle();

      expect(find.text('Qurilmalar'), findsOneWidget);
      expect(find.text('Android ilova'), findsOneWidget);
      expect(find.text('Chrome · Windows'), findsOneWidget);
      expect(find.text('Şu qurilma'), findsOneWidget);
      expect(find.textContaining('Kirgan vaqti:'), findsNWidgets(2));
      expect(find.textContaining('Oxirgi faollik:'), findsNWidgets(2));

      // Only one "Çiqariş" button (hidden for current session)
      expect(find.text('Çiqariş'), findsOneWidget);

      await tester.tap(find.text('Çiqariş'));
      await tester.pumpAndSettle();
      expect(find.text('Uşbu qurilmani hisobdan çiqarasizmi?'), findsOneWidget);
      expect(fake.revokedIds, isEmpty);

      // Confirm inside AlertDialog
      await tester.tap(find.widgetWithText(FilledButton, 'Çiqariş'));
      await tester.pumpAndSettle();

      expect(fake.revokedIds, ['sess-other']);
      expect(fake.listCalls, 2);
      expect(find.text('Chrome · Windows'), findsNothing);
      expect(find.text('Android ilova'), findsOneWidget);
    });

    testWidgets('renders empty state when no active sessions exist', (tester) async {
      final fake = _FakeDeviceSessionsService(sessions: const []);
      await tester.pumpWidget(_wrapScreen(fake));
      await tester.pumpAndSettle();

      expect(find.text('Faol sessiya topilmadi'), findsOneWidget);
    });

    testWidgets('renders error state and reloads on retry', (tester) async {
      final fake = _FakeDeviceSessionsService(
        sessions: makeSamples(),
        listError: Exception('network'),
      );
      await tester.pumpWidget(_wrapScreen(fake));
      await tester.pumpAndSettle();

      expect(find.text('Qurilmalar röyxatini yuklab bölmadi.'), findsOneWidget);

      fake.listError = null;
      await tester.tap(find.text('Qayta uriniş'));
      await tester.pumpAndSettle();

      expect(find.text('Android ilova'), findsOneWidget);
      expect(find.text('Chrome · Windows'), findsOneWidget);
    });
  });
}
