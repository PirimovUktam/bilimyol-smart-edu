import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../app/services/account_reminders_client.dart';
import '../../core/l10n/app_strings.dart';
import '../../core/notifications/native_notifications.dart';
import '../../core/widgets/app_card.dart';

class NotificationSettings extends ConsumerStatefulWidget {
  const NotificationSettings({super.key});

  @override
  ConsumerState<NotificationSettings> createState() =>
      _NotificationSettingsState();
}

class _NotificationSettingsState extends ConsumerState<NotificationSettings> {
  bool? _accountEnabled;
  bool _busy = false;
  String? _status;

  @override
  void initState() {
    super.initState();
    _loadAccount();
  }

  Future<void> _loadAccount() async {
    try {
      final enabled = await loadAccountLearningReminders();
      if (mounted && enabled != null) {
        setState(() => _accountEnabled = enabled);
      }
    } on Object {
      if (mounted) setState(() => _accountEnabled = null);
    }
  }

  Future<void> _perform(
    AppStrings strings,
    Future<void> Function() operation, {
    String? success,
  }) async {
    if (_busy) return;
    setState(() {
      _busy = true;
      _status = null;
    });
    String? feedback = success;
    try {
      await operation();
    } on NotificationPermissionDenied {
      feedback = strings.notificationPermissionDenied;
    } on Object {
      feedback = strings.notificationRequestFailed;
    }
    if (!mounted) return;
    setState(() {
      _busy = false;
      _status = feedback;
    });
  }

  Future<void> _saveAccount(bool enabled) async {
    final value = await saveAccountLearningReminders(enabled);
    if (mounted) setState(() => _accountEnabled = value);
  }

  @override
  Widget build(BuildContext context) {
    final strings = AppStrings.of(context);
    final notifications = ref.watch(nativeNotificationsProvider);
    return AppCard(
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      child: Material(
        type: MaterialType.transparency,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            ListTile(
              leading: const Icon(Icons.notifications_outlined),
              title: Text(strings.notificationsLabel),
            ),
            if (_accountEnabled case final accountEnabled?)
              SwitchListTile.adaptive(
                value: accountEnabled,
                title: Text(strings.accountReminder),
                subtitle: Text(strings.accountReminderTime),
                onChanged: _busy
                    ? null
                    : (next) => _perform(strings, () => _saveAccount(next)),
              )
            else
              TextButton(
                onPressed: _busy ? null : () => _perform(strings, _loadAccount),
                child: Text(strings.retry),
              ),
            if (notifications == null)
              Padding(
                padding: const EdgeInsets.symmetric(horizontal: 16),
                child: Text(strings.notificationUnavailable),
              )
            else
              ListenableBuilder(
                listenable: notifications,
                builder: (_, _) => Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    SwitchListTile.adaptive(
                      value: notifications.enabled,
                      title: Text(strings.deviceNotifications),
                      onChanged: _busy
                          ? null
                          : (next) => _perform(
                              strings,
                              next
                                  ? notifications.enable
                                  : notifications.disable,
                            ),
                    ),
                    if (notifications.enabled)
                      TextButton(
                        onPressed: _busy
                            ? null
                            : () => _perform(
                                strings,
                                notifications.testNotification,
                                success: strings.notificationTestSent,
                              ),
                        child: Text(strings.notificationTest),
                      ),
                  ],
                ),
              ),
            if (_status case final status?)
              Padding(
                padding: const EdgeInsets.symmetric(
                  horizontal: 16,
                  vertical: 8,
                ),
                child: Semantics(liveRegion: true, child: Text(status)),
              ),
          ],
        ),
      ),
    );
  }
}
