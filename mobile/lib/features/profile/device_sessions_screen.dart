import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../app/providers.dart';
import '../../core/constants/app_colors.dart';
import '../../core/l10n/app_strings.dart';
import '../../core/theme/app_semantic_colors.dart';
import '../../core/widgets/app_card.dart';
import '../../core/widgets/friendly_error_state.dart';
import '../../data/device_sessions_service.dart';

AppStrings _deviceStrings(BuildContext context) => AppStrings.resolve(context);

String _pad2(int n) => n.toString().padLeft(2, '0');

String _formatDateTime(DateTime dt) {
  final local = dt.toLocal();
  return '${_pad2(local.day)}.${_pad2(local.month)}.${local.year} '
      '${_pad2(local.hour)}:${_pad2(local.minute)}';
}

String _formatRelative(DateTime dt, AppStrings s, {DateTime? now}) {
  final reference = now ?? DateTime.now();
  final diff = reference.difference(dt.toLocal());
  final seconds = diff.inSeconds < 0 ? 0 : diff.inSeconds;
  if (seconds < 60) return s.profileDevicesJustNow;
  final minutes = seconds ~/ 60;
  if (minutes < 60) return s.profileDevicesMinutesAgo(minutes);
  final hours = minutes ~/ 60;
  if (hours < 24) return s.profileDevicesHoursAgo(hours);
  final days = hours ~/ 24;
  if (days < 30) return s.profileDevicesDaysAgo(days);
  return _formatDateTime(dt);
}

IconData _deviceIcon(DeviceFormFactor formFactor) => switch (formFactor) {
  DeviceFormFactor.mobile => Icons.smartphone_rounded,
  DeviceFormFactor.tablet => Icons.tablet_rounded,
  DeviceFormFactor.desktop => Icons.computer_rounded,
};

class DeviceSessionsScreen extends ConsumerStatefulWidget {
  const DeviceSessionsScreen({super.key});

  @override
  ConsumerState<DeviceSessionsScreen> createState() =>
      _DeviceSessionsScreenState();
}

class _DeviceSessionsScreenState extends ConsumerState<DeviceSessionsScreen> {
  List<DeviceSession> _sessions = const [];
  bool _loading = true;
  bool _hasError = false;
  String? _revokingId;

  @override
  void initState() {
    super.initState();
    unawaited(_load());
  }

  Future<void> _load() async {
    if (!mounted) return;
    setState(() {
      _loading = true;
      _hasError = false;
    });
    try {
      final list = await ref.read(deviceSessionsServiceProvider).list();
      if (!mounted) return;
      setState(() {
        _sessions = list;
        _loading = false;
        _hasError = false;
      });
    } on Object {
      if (!mounted) return;
      setState(() {
        _loading = false;
        _hasError = true;
      });
    }
  }

  Future<void> _confirmAndRevoke(DeviceSession session) async {
    if (_revokingId != null || session.isCurrent) return;
    final s = _deviceStrings(context);
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: Text(s.profileDevicesSignOutTitle),
        content: Text(s.profileDevicesSignOutConfirm),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(dialogContext).pop(false),
            child: Text(s.cancel),
          ),
          FilledButton(
            style: FilledButton.styleFrom(
              backgroundColor: AppColors.error,
              foregroundColor: Colors.white,
            ),
            onPressed: () => Navigator.of(dialogContext).pop(true),
            child: Text(s.profileDevicesSignOut),
          ),
        ],
      ),
    );
    if (!mounted || confirmed != true) return;

    setState(() => _revokingId = session.id);
    try {
      final ok = await ref.read(deviceSessionsServiceProvider).revoke(session.id);
      if (!mounted) return;
      if (!ok) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(s.profileDevicesSignOutFailed)),
        );
      } else {
        await _load();
      }
    } on Object {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(content: Text(s.profileDevicesSignOutFailed)),
      );
    } finally {
      if (mounted) setState(() => _revokingId = null);
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = _deviceStrings(context);
    final c = AppSemanticColors.of(context);
    final isLargeText = MediaQuery.textScalerOf(context).scale(1.0) > 1.35;

    return Scaffold(
      appBar: AppBar(
        toolbarHeight: isLargeText ? 96 : null,
        title: Text(
          s.profileDevices,
          softWrap: true,
          maxLines: isLargeText ? null : 1,
          overflow: isLargeText ? TextOverflow.visible : TextOverflow.ellipsis,
        ),
        actions: [
          IconButton(
            tooltip: s.retry,
            icon: const Icon(Icons.refresh_rounded),
            onPressed: _loading || _revokingId != null ? null : _load,
          ),
        ],
      ),
      body: _buildBody(context, s, c),
    );
  }

  Widget _buildBody(BuildContext context, AppStrings s, AppSemanticColors c) {
    if (_loading && _sessions.isEmpty) {
      return const Center(child: CircularProgressIndicator());
    }

    if (_hasError && _sessions.isEmpty) {
      return FriendlyErrorState(
        message: s.profileDevicesLoadFailed,
        onRetry: _load,
      );
    }

    if (_sessions.isEmpty) {
      return RefreshIndicator(
        onRefresh: _load,
        child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.all(24),
          children: [
            const SizedBox(height: 64),
            Icon(Icons.devices_rounded, size: 48, color: c.faint),
            const SizedBox(height: 12),
            Text(
              s.profileDevicesEmpty,
              textAlign: TextAlign.center,
              style: Theme.of(context).textTheme.titleSmall?.copyWith(
                color: c.slatefine,
              ),
            ),
          ],
        ),
      );
    }

    return RefreshIndicator(
      onRefresh: _load,
      child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.fromLTRB(16, 12, 16, 24),
        children: [
          Text(
            s.profileDevicesSubtitle,
            style: Theme.of(context).textTheme.bodySmall?.copyWith(
              color: c.slatefine,
            ),
          ),
          const SizedBox(height: 12),
          for (var i = 0; i < _sessions.length; i++) ...[
            _DeviceSessionCard(
              session: _sessions[i],
              isRevoking: _revokingId == _sessions[i].id,
              disableRevoke: _revokingId != null,
              onRevoke: () => _confirmAndRevoke(_sessions[i]),
              strings: s,
            ),
            const SizedBox(height: 12),
          ],
          AppCard(
            padding: const EdgeInsets.all(14),
            backgroundColor: c.subtle,
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Icon(Icons.info_outline_rounded, size: 18, color: c.slatefine),
                const SizedBox(width: 10),
                Expanded(
                  child: Text(
                    s.profileDevicesDisconnectNote,
                    style: Theme.of(context).textTheme.bodySmall?.copyWith(
                      color: c.slatefine,
                    ),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _DeviceSessionCard extends StatelessWidget {
  const _DeviceSessionCard({
    required this.session,
    required this.isRevoking,
    required this.disableRevoke,
    required this.onRevoke,
    required this.strings,
  });

  final DeviceSession session;
  final bool isRevoking;
  final bool disableRevoke;
  final VoidCallback onRevoke;
  final AppStrings strings;

  @override
  Widget build(BuildContext context) {
    final c = AppSemanticColors.of(context);
    final metaParts = <String>[
      ?session.clientDisplayName,
      if (session.ip case final ip? when ip.trim().isNotEmpty) ip.trim(),
    ];

    return AppCard(
      padding: const EdgeInsets.all(16),
      backgroundColor: session.isCurrent ? c.brandSoft : c.paper,
      borderColor: session.isCurrent
          ? c.brand.withValues(alpha: 0.35)
          : c.hairline,
      boxShadow: c.cardShadow,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Container(
                width: 42,
                height: 42,
                decoration: BoxDecoration(
                  color: session.isCurrent ? c.brandSoft : c.subtle,
                  borderRadius: BorderRadius.circular(12),
                ),
                child: Icon(
                  _deviceIcon(session.formFactor),
                  size: 22,
                  color: session.isCurrent ? c.brandStrong : c.graphite,
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Wrap(
                      spacing: 8,
                      runSpacing: 6,
                      crossAxisAlignment: WrapCrossAlignment.center,
                      children: [
                        Text(
                          session.localizedDisplayLabel(strings),
                          style: Theme.of(context).textTheme.titleSmall?.copyWith(
                            fontWeight: FontWeight.w700,
                            color: c.ink,
                          ),
                        ),
                        if (session.isCurrent)
                          Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 10,
                              vertical: 3,
                            ),
                            decoration: BoxDecoration(
                              color: c.brand.withValues(alpha: 0.14),
                              borderRadius: BorderRadius.circular(999),
                            ),
                            child: Text(
                              strings.profileDevicesCurrent,
                              style: Theme.of(context).textTheme.labelSmall
                                  ?.copyWith(
                                    color: c.brandStrong,
                                    fontWeight: FontWeight.w700,
                                  ),
                            ),
                          ),
                      ],
                    ),
                    if (metaParts.isNotEmpty) ...[
                      const SizedBox(height: 4),
                      Text(
                        metaParts.join(' · '),
                        style: Theme.of(context).textTheme.bodySmall?.copyWith(
                          color: c.slatefine,
                        ),
                      ),
                    ],
                  ],
                ),
              ),
            ],
          ),
          const SizedBox(height: 12),
          Text(
            '${strings.profileDevicesSignedInAt}: ${_formatDateTime(session.createdAt)}',
            style: Theme.of(context).textTheme.bodySmall?.copyWith(
              color: c.graphite,
            ),
          ),
          const SizedBox(height: 4),
          Text(
            '${strings.profileDevicesLastActive}: ${_formatRelative(session.lastActiveAt, strings)}',
            style: Theme.of(context).textTheme.bodySmall?.copyWith(
              color: c.graphite,
            ),
          ),
          if (!session.isCurrent) ...[
            const SizedBox(height: 8),
            Align(
              alignment: Alignment.centerRight,
              child: TextButton.icon(
                onPressed: disableRevoke ? null : onRevoke,
                style: TextButton.styleFrom(foregroundColor: c.errorText),
                icon: isRevoking
                    ? SizedBox(
                        width: 14,
                        height: 14,
                        child: CircularProgressIndicator(
                          strokeWidth: 2,
                          color: c.errorText,
                        ),
                      )
                    : const Icon(Icons.logout_rounded, size: 16),
                label: Text(strings.profileDevicesSignOut),
              ),
            ),
          ],
        ],
      ),
    );
  }
}
