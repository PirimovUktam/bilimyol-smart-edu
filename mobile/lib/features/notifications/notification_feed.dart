import 'dart:math' as math;

import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/auth/demo_session.dart';
import '../../core/config/supabase_config.dart';
import '../../core/l10n/app_strings.dart';

const int defaultNotificationFeedLimit = 20;

enum BroadcastKind {
  news,
  announcement,
  courseUpdate,
  system,
  warning,
  supportReply;

  static BroadcastKind parse(Object? raw) {
    return switch (raw?.toString().trim().toLowerCase()) {
      'news' => BroadcastKind.news,
      'announcement' => BroadcastKind.announcement,
      'course_update' => BroadcastKind.courseUpdate,
      'warning' => BroadcastKind.warning,
      'support_reply' => BroadcastKind.supportReply,
      _ => BroadcastKind.system,
    };
  }
}

class BroadcastNotification {
  final int id;
  final String title;
  final String body;
  final BroadcastKind kind;
  final DateTime createdAt;
  final DateTime? readAt;
  final String? supportTicketId;

  const BroadcastNotification({
    required this.id,
    required this.title,
    required this.body,
    required this.kind,
    required this.createdAt,
    this.readAt,
    this.supportTicketId,
  });

  bool get isUnread => readAt == null;

  BroadcastNotification copyWith({DateTime? readAt}) {
    return BroadcastNotification(
      id: id,
      title: title,
      body: body,
      kind: kind,
      createdAt: createdAt,
      readAt: readAt ?? this.readAt,
      supportTicketId: supportTicketId,
    );
  }

  static BroadcastNotification? tryFromJson(Object? raw) {
    if (raw is! Map) return null;
    final rawId = raw['id'];
    final int? id = switch (rawId) {
      int value => value,
      num value when value.isFinite && value == value.truncateToDouble() =>
        value.toInt(),
      String value => int.tryParse(value.trim()),
      _ => null,
    };
    final title = (raw['title'] is String ? raw['title'] as String : '').trim();
    if (id == null || title.isEmpty) return null;

    final body = (raw['body'] is String ? raw['body'] as String : '').trim();
    final createdRaw = raw['created_at'];
    final createdAt = createdRaw is String
        ? DateTime.tryParse(createdRaw)?.toUtc()
        : null;
    if (createdAt == null) return null;

    final readRaw = raw['read_at'];
    final readAt = readRaw is String ? DateTime.tryParse(readRaw)?.toUtc() : null;
    final rawTicketId = raw['support_ticket_id'];
    final supportTicketId = rawTicketId is String && rawTicketId.trim().isNotEmpty
        ? rawTicketId.trim()
        : null;

    return BroadcastNotification(
      id: id,
      title: title,
      body: body,
      kind: BroadcastKind.parse(raw['kind']),
      createdAt: createdAt,
      readAt: readAt,
      supportTicketId: supportTicketId,
    );
  }
}

class NotificationFeedPayload {
  final int unread;
  final List<BroadcastNotification> rows;

  const NotificationFeedPayload({required this.unread, required this.rows});

  static const empty = NotificationFeedPayload(unread: 0, rows: []);

  factory NotificationFeedPayload.fromRpc(Object? raw) {
    if (raw is! Map) return empty;
    final rawRows = raw['rows'];
    final rows = <BroadcastNotification>[];
    if (rawRows is List) {
      for (final item in rawRows) {
        final parsed = BroadcastNotification.tryFromJson(item);
        if (parsed != null) rows.add(parsed);
      }
    }
    final rawUnread = raw['unread'];
    final parsedUnread = rawUnread is num && rawUnread.isFinite
        ? math.max(0, rawUnread.toInt())
        : 0;
    final unreadFromRows = rows.where((item) => item.isUnread).length;
    return NotificationFeedPayload(
      unread: math.max(parsedUnread, unreadFromRows),
      rows: List<BroadcastNotification>.unmodifiable(rows),
    );
  }
}

enum NotificationFeedStatus { idle, loading, ready, error }

class NotificationFeedState {
  final NotificationFeedStatus status;
  final int unread;
  final List<BroadcastNotification> rows;
  final bool hasLoaded;

  const NotificationFeedState({
    this.status = NotificationFeedStatus.idle,
    this.unread = 0,
    this.rows = const [],
    this.hasLoaded = false,
  });

  static const initial = NotificationFeedState();

  /// Badge text: `null` at 0, capped at `'9+'`.
  String? get badgeLabel => notificationBadgeLabel(unread);

  NotificationFeedState copyWith({
    NotificationFeedStatus? status,
    int? unread,
    List<BroadcastNotification>? rows,
    bool? hasLoaded,
  }) {
    return NotificationFeedState(
      status: status ?? this.status,
      unread: unread ?? this.unread,
      rows: rows ?? this.rows,
      hasLoaded: hasLoaded ?? this.hasLoaded,
    );
  }
}

/// Badge label helper: hidden (`null`) at 0 or below, capped at `'9+'`.
String? notificationBadgeLabel(int unread) {
  if (unread <= 0) return null;
  return unread > 9 ? '9+' : '$unread';
}

/// Pure reducer for successful feed load.
NotificationFeedState reduceNotificationFeedLoaded(
  NotificationFeedState state,
  NotificationFeedPayload payload,
) {
  final unreadFromRows = payload.rows.where((row) => row.isUnread).length;
  final unread = math.max(math.max(0, payload.unread), unreadFromRows);
  return NotificationFeedState(
    status: NotificationFeedStatus.ready,
    unread: unread,
    rows: List<BroadcastNotification>.unmodifiable(payload.rows),
    hasLoaded: true,
  );
}

/// Pure reducer for failed feed load: preserves previously loaded rows so the
/// user does not lose already-fetched notifications on transient network loss.
NotificationFeedState reduceNotificationFeedFailed(
  NotificationFeedState state,
) {
  if (state.hasLoaded) {
    return state.copyWith(status: NotificationFeedStatus.ready);
  }
  return state.copyWith(status: NotificationFeedStatus.error);
}

/// Pure reducer for marking single, subset, or all notifications as read.
NotificationFeedState reduceNotificationFeedMarkRead(
  NotificationFeedState state, {
  List<int>? ids,
  required DateTime at,
}) {
  final target = (ids != null && ids.isNotEmpty) ? ids.toSet() : null;
  var changed = 0;
  final nextRows = <BroadcastNotification>[
    for (final row in state.rows)
      if (row.isUnread && (target == null || target.contains(row.id)))
        (() {
          changed += 1;
          return row.copyWith(readAt: at);
        })()
      else
        row,
  ];
  final nextUnread = target == null ? 0 : math.max(0, state.unread - changed);
  return state.copyWith(
    rows: List<BroadcastNotification>.unmodifiable(nextRows),
    unread: nextUnread,
  );
}

String formatNotificationRelativeTime(
  DateTime createdAt,
  AppStrings s, {
  DateTime? now,
}) {
  final reference = (now ?? DateTime.now()).toUtc();
  final target = createdAt.toUtc();
  final diffSeconds = math.max(0, reference.difference(target).inSeconds);
  if (diffSeconds < 60) return s.timeJustNow;
  final minutes = diffSeconds ~/ 60;
  if (minutes < 60) return s.timeMinutesAgo(minutes);
  final hours = minutes ~/ 60;
  if (hours < 24) return s.timeHoursAgo(hours);
  final days = hours ~/ 24;
  if (days < 30) return s.timeDaysAgo(days);
  // Display Uzbekistan calendar date (UTC+5) matching platform timezone.
  final tashkent = target.add(const Duration(hours: 5));
  return s.shortDateWithYear(tashkent.day, tashkent.month, tashkent.year);
}

abstract class INotificationFeedService {
  bool get isEnabled;

  Future<NotificationFeedPayload> fetchNotifications({
    int limit = defaultNotificationFeedLimit,
  });

  Future<int> markNotificationsRead({List<int>? ids});
}

class SupabaseNotificationFeedService implements INotificationFeedService {
  const SupabaseNotificationFeedService();

  @override
  bool get isEnabled =>
      SupabaseConfig.hasRemoteConfiguration &&
      !demoSessionActive.value &&
      SupabaseConfig.client?.auth.currentUser != null;

  @override
  Future<NotificationFeedPayload> fetchNotifications({
    int limit = defaultNotificationFeedLimit,
  }) async {
    if (!isEnabled) return NotificationFeedPayload.empty;
    final client = SupabaseConfig.client;
    if (client == null || client.auth.currentUser == null) {
      return NotificationFeedPayload.empty;
    }
    final raw = await client.rpc(
      'my_notifications',
      params: {'p_limit': limit},
    );
    return NotificationFeedPayload.fromRpc(raw);
  }

  @override
  Future<int> markNotificationsRead({List<int>? ids}) async {
    if (!isEnabled) return 0;
    final client = SupabaseConfig.client;
    if (client == null || client.auth.currentUser == null) {
      return 0;
    }
    final raw = await client.rpc(
      'mark_notifications_read',
      params: {'p_ids': (ids != null && ids.isNotEmpty) ? ids : null},
    );
    if (raw is Map && raw['updated'] is num) {
      return (raw['updated'] as num).toInt();
    }
    return 0;
  }
}

class NotificationFeedNotifier extends StateNotifier<NotificationFeedState> {
  final INotificationFeedService _service;
  int _requestSeq = 0;

  NotificationFeedNotifier(this._service)
    : super(NotificationFeedState.initial);

  bool get isEnabled => _service.isEnabled;

  Future<void> refresh({bool silent = false}) async {
    if (!_service.isEnabled) {
      if (mounted) state = NotificationFeedState.initial;
      return;
    }
    final seq = ++_requestSeq;
    if (!silent && !state.hasLoaded && mounted) {
      state = state.copyWith(status: NotificationFeedStatus.loading);
    }
    try {
      final payload = await _service.fetchNotifications(
        limit: defaultNotificationFeedLimit,
      );
      if (!mounted || seq != _requestSeq) return;
      state = reduceNotificationFeedLoaded(state, payload);
    } on Object {
      if (!mounted || seq != _requestSeq) return;
      state = reduceNotificationFeedFailed(state);
    }
  }

  Future<void> markRead({List<int>? ids}) async {
    if (!_service.isEnabled) return;
    if (ids != null && ids.isEmpty) return;
    if (ids == null && state.unread == 0) return;

    final before = state;
    final seq = ++_requestSeq;
    state = reduceNotificationFeedMarkRead(
      state,
      ids: ids,
      at: DateTime.now().toUtc(),
    );
    try {
      await _service.markNotificationsRead(ids: ids);
    } on Object {
      // Roll back optimistic state if no newer refresh superseded it.
      if (mounted && seq == _requestSeq) {
        state = before;
      }
    }
  }
}
