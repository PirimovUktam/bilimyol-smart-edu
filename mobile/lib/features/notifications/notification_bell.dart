import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../app/providers.dart';
import '../../core/constants/app_colors.dart';
import '../../core/l10n/app_strings.dart';
import '../../core/theme/app_semantic_colors.dart';
import '../../core/theme/app_typography.dart';
import 'notification_feed.dart';

AppStrings _notificationStrings(BuildContext context) {
  return Localizations.of<AppStrings>(context, AppStrings) ??
      switch (Localizations.maybeLocaleOf(context)?.languageCode) {
        'ru' => AppStrings.ru,
        'uz' => AppStrings.uz,
        _ => AppStrings.forCode(
          WidgetsBinding.instance.platformDispatcher.locale.languageCode,
        ),
      };
}

class NotificationBell extends ConsumerStatefulWidget {
  const NotificationBell({super.key});

  @override
  ConsumerState<NotificationBell> createState() => _NotificationBellState();
}

class _NotificationBellState extends ConsumerState<NotificationBell> {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      final service = ref.read(notificationFeedServiceProvider);
      final feed = ref.read(notificationFeedNotifierProvider);
      if (service.isEnabled && !feed.hasLoaded) {
        unawaited(
          ref
              .read(notificationFeedNotifierProvider.notifier)
              .refresh(silent: true),
        );
      }
    });
  }

  Future<void> _openInbox(BuildContext context) async {
    final notifier = ref.read(notificationFeedNotifierProvider.notifier);
    unawaited(notifier.refresh());
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      backgroundColor: Colors.transparent,
      builder: (_) => const _NotificationInboxSheet(),
    );
  }

  @override
  Widget build(BuildContext context) {
    final service = ref.watch(notificationFeedServiceProvider);
    if (!service.isEnabled) {
      return const SizedBox.shrink();
    }

    final feed = ref.watch(notificationFeedNotifierProvider);
    final c = AppSemanticColors.of(context);
    final s = _notificationStrings(context);
    final badge = feed.badgeLabel;
    final tooltip = s.notificationsUnreadTooltip(feed.unread);

    return IconButton(
      tooltip: tooltip,
      constraints: const BoxConstraints(minWidth: 44, minHeight: 44),
      onPressed: () => _openInbox(context),
      icon: Stack(
        clipBehavior: Clip.none,
        children: [
          Icon(Icons.notifications_outlined, color: c.ink, size: 22),
          if (badge != null)
            Positioned(
              right: -7,
              top: -6,
              child: ExcludeSemantics(
                child: Container(
                  constraints: const BoxConstraints(
                    minWidth: 18,
                    minHeight: 18,
                  ),
                  padding: const EdgeInsets.symmetric(
                    horizontal: 4,
                    vertical: 1,
                  ),
                  decoration: BoxDecoration(
                    color: AppColors.error,
                    borderRadius: BorderRadius.circular(999),
                    border: Border.all(color: c.paper, width: 1.5),
                  ),
                  alignment: Alignment.center,
                  child: Text(
                    badge,
                    textScaler: TextScaler.noScaling,
                    style: AppTypography.mono(
                      fontSize: 10,
                      fontWeight: FontWeight.w800,
                      color: Colors.white,
                      height: 1,
                    ),
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }
}

class _NotificationInboxSheet extends ConsumerStatefulWidget {
  const _NotificationInboxSheet();

  @override
  ConsumerState<_NotificationInboxSheet> createState() =>
      _NotificationInboxSheetState();
}

class _NotificationInboxSheetState
    extends ConsumerState<_NotificationInboxSheet> {
  int? _expandedId;

  String _kindLabel(BroadcastKind kind, AppStrings s) {
    return switch (kind) {
      BroadcastKind.news => s.notificationKindNews,
      BroadcastKind.announcement => s.notificationKindAnnouncement,
      BroadcastKind.courseUpdate => s.notificationKindCourseUpdate,
      BroadcastKind.system => s.notificationKindSystem,
      BroadcastKind.warning => s.notificationKindWarning,
      BroadcastKind.supportReply => s.notificationKindSupportReply,
    };
  }

  ({Color bg, Color fg}) _kindTone(BroadcastKind kind, AppSemanticColors c) {
    return switch (kind) {
      BroadcastKind.news => (
        bg: c.brandSoft,
        fg: c.isDark ? c.brandStrong : c.brand,
      ),
      BroadcastKind.announcement => (bg: c.pathSoft, fg: c.path),
      BroadcastKind.courseUpdate => (bg: c.successSoft, fg: c.successText),
      BroadcastKind.system => (bg: c.subtle, fg: c.graphite),
      BroadcastKind.warning => (bg: c.warningSoft, fg: c.warningText),
      BroadcastKind.supportReply => (bg: c.successSoft, fg: c.successText),
    };
  }

  @override
  Widget build(BuildContext context) {
    final feed = ref.watch(notificationFeedNotifierProvider);
    final notifier = ref.read(notificationFeedNotifierProvider.notifier);
    final c = AppSemanticColors.of(context);
    final s = _notificationStrings(context);
    final maxHeight = MediaQuery.sizeOf(context).height * 0.78;

    return Container(
      constraints: BoxConstraints(maxHeight: maxHeight, maxWidth: 640),
      decoration: BoxDecoration(
        color: c.paper,
        borderRadius: const BorderRadius.vertical(top: Radius.circular(24)),
        border: Border(top: BorderSide(color: c.hairline)),
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          const SizedBox(height: 10),
          Container(
            width: 38,
            height: 4,
            decoration: BoxDecoration(
              color: c.hairline,
              borderRadius: BorderRadius.circular(999),
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(18, 12, 12, 12),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  children: [
                    Expanded(
                      child: Wrap(
                        spacing: 8,
                        runSpacing: 6,
                        crossAxisAlignment: WrapCrossAlignment.center,
                        children: [
                          Semantics(
                            header: true,
                            child: Text(
                              s.notificationsLabel,
                              style: AppTypography.ui(
                                fontSize: 17,
                                fontWeight: FontWeight.w800,
                                color: c.ink,
                              ),
                            ),
                          ),
                          if (feed.unread > 0)
                            Container(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 9,
                                vertical: 3,
                              ),
                              decoration: BoxDecoration(
                                color: c.brandSoft,
                                borderRadius: BorderRadius.circular(999),
                              ),
                              child: Text(
                                s.notificationsNewCount(feed.unread),
                                style: AppTypography.ui(
                                  fontSize: 11.5,
                                  fontWeight: FontWeight.w700,
                                  color: c.isDark ? c.brandStrong : c.brand,
                                ),
                              ),
                            ),
                        ],
                      ),
                    ),
                    IconButton(
                      tooltip: s.close,
                      onPressed: () => Navigator.of(context).pop(),
                      icon: Icon(Icons.close_rounded, color: c.slatefine),
                    ),
                  ],
                ),
                if (feed.unread > 0) ...[
                  const SizedBox(height: 6),
                  Align(
                    alignment: AlignmentDirectional.centerStart,
                    child: TextButton.icon(
                      onPressed: () => unawaited(notifier.markRead()),
                      style: TextButton.styleFrom(
                        foregroundColor: c.isDark ? c.brandStrong : c.brand,
                        padding: const EdgeInsets.symmetric(
                          horizontal: 10,
                          vertical: 6,
                        ),
                        minimumSize: const Size(44, 38),
                        tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                      ),
                      icon: const Icon(Icons.done_all_rounded, size: 16),
                      label: Text(
                        s.notificationsMarkAllRead,
                        style: AppTypography.ui(
                          fontSize: 12.5,
                          fontWeight: FontWeight.w700,
                          color: c.isDark ? c.brandStrong : c.brand,
                        ),
                      ),
                    ),
                  ),
                ],
              ],
            ),
          ),
          Divider(height: 1, color: c.hairline),
          Flexible(child: _buildBody(context, feed, notifier, c, s)),
        ],
      ),
    );
  }

  Widget _buildBody(
    BuildContext context,
    NotificationFeedState feed,
    NotificationFeedNotifier notifier,
    AppSemanticColors c,
    AppStrings s,
  ) {
    if (feed.status == NotificationFeedStatus.loading && !feed.hasLoaded) {
      return const Padding(
        padding: EdgeInsets.symmetric(vertical: 48),
        child: Center(child: CircularProgressIndicator()),
      );
    }

    if (feed.status == NotificationFeedStatus.error && feed.rows.isEmpty) {
      return Padding(
        padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 36),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              width: 48,
              height: 48,
              decoration: BoxDecoration(
                color: c.errorSoft,
                borderRadius: BorderRadius.circular(14),
              ),
              child: Icon(Icons.cloud_off_rounded, color: c.errorText),
            ),
            const SizedBox(height: 12),
            Text(
              s.notificationsLoadError,
              textAlign: TextAlign.center,
              style: AppTypography.ui(
                fontSize: 14,
                fontWeight: FontWeight.w600,
                color: c.ink,
              ),
            ),
            const SizedBox(height: 14),
            OutlinedButton.icon(
              onPressed: () => unawaited(notifier.refresh()),
              icon: const Icon(Icons.refresh_rounded, size: 18),
              label: Text(s.retry),
            ),
          ],
        ),
      );
    }

    if (feed.rows.isEmpty) {
      return Padding(
        padding: const EdgeInsets.symmetric(horizontal: 24, vertical: 40),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              width: 48,
              height: 48,
              decoration: BoxDecoration(
                color: c.brandSoft,
                borderRadius: BorderRadius.circular(14),
              ),
              child: Icon(
                Icons.notifications_none_rounded,
                color: c.isDark ? c.brandStrong : c.brand,
              ),
            ),
            const SizedBox(height: 12),
            Text(
              s.notificationsEmptyTitle,
              textAlign: TextAlign.center,
              style: AppTypography.ui(
                fontSize: 15,
                fontWeight: FontWeight.w800,
                color: c.ink,
              ),
            ),
            const SizedBox(height: 6),
            Text(
              s.notificationsEmptySubtitle,
              textAlign: TextAlign.center,
              style: AppTypography.ui(
                fontSize: 13,
                color: c.slatefine,
                height: 1.4,
              ),
            ),
          ],
        ),
      );
    }

    return ListView.separated(
      shrinkWrap: true,
      padding: const EdgeInsets.only(bottom: 16),
      itemCount: feed.rows.length,
      separatorBuilder: (_, _) => Divider(height: 1, color: c.hairline),
      itemBuilder: (context, index) {
        final item = feed.rows[index];
        final unread = item.isUnread;
        final expanded = _expandedId == item.id;
        final tone = _kindTone(item.kind, c);
        final relativeTime = formatNotificationRelativeTime(item.createdAt, s);

        return Material(
          color: unread
              ? c.brandSoft.withValues(alpha: c.isDark ? 0.24 : 0.35)
              : Colors.transparent,
          child: InkWell(
            onTap: () {
              if (unread) {
                unawaited(notifier.markRead(ids: [item.id]));
              }
              final ticketId = item.supportTicketId;
              if (ticketId != null && ticketId.isNotEmpty) {
                final router = GoRouter.maybeOf(context);
                Navigator.of(context).pop();
                router?.push('/support?ticket=${Uri.encodeComponent(ticketId)}');
                return;
              }
              setState(() {
                _expandedId = expanded ? null : item.id;
              });
            },
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Wrap(
                    spacing: 8,
                    runSpacing: 6,
                    alignment: WrapAlignment.spaceBetween,
                    crossAxisAlignment: WrapCrossAlignment.center,
                    children: [
                      Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 9,
                          vertical: 3,
                        ),
                        decoration: BoxDecoration(
                          color: tone.bg,
                          borderRadius: BorderRadius.circular(999),
                        ),
                        child: Text(
                          _kindLabel(item.kind, s),
                          style: AppTypography.ui(
                            fontSize: 11.5,
                            fontWeight: FontWeight.w700,
                            color: tone.fg,
                          ),
                        ),
                      ),
                      Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          if (unread) ...[
                            Semantics(
                              label: s.notificationsUnreadLabel,
                              child: Container(
                                width: 8,
                                height: 8,
                                decoration: BoxDecoration(
                                  color: c.isDark ? c.brandStrong : c.brand,
                                  shape: BoxShape.circle,
                                ),
                              ),
                            ),
                            const SizedBox(width: 6),
                          ],
                          Text(
                            relativeTime,
                            style: AppTypography.ui(
                              fontSize: 11.5,
                              color: c.faint,
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  Text(
                    item.title,
                    style: AppTypography.ui(
                      fontSize: 14.5,
                      fontWeight: unread ? FontWeight.w800 : FontWeight.w600,
                      color: c.ink,
                      height: 1.3,
                    ),
                  ),
                  if (item.body.isNotEmpty) ...[
                    const SizedBox(height: 4),
                    Text(
                      item.body,
                      maxLines: expanded ? null : 3,
                      overflow: expanded
                          ? TextOverflow.visible
                          : TextOverflow.ellipsis,
                      style: AppTypography.ui(
                        fontSize: 13,
                        color: c.slatefine,
                        height: 1.45,
                      ),
                    ),
                  ],
                  if (item.supportTicketId != null &&
                      item.supportTicketId!.isNotEmpty) ...[
                    const SizedBox(height: 6),
                    Text(
                      s.notificationOpenTicket,
                      style: AppTypography.ui(
                        fontSize: 12,
                        fontWeight: FontWeight.w700,
                        color: c.isDark ? c.brandStrong : c.brand,
                      ),
                    ),
                  ],
                ],
              ),
            ),
          ),
        );
      },
    );
  }
}
