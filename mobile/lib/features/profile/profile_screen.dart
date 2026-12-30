import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../../app/providers.dart';
import '../../core/auth/account_deletion_service.dart';
import '../../core/auth/auth_error_message.dart';
import '../../core/auth/demo_session.dart';
import '../../core/config/supabase_config.dart';
import '../../core/constants/app_colors.dart';
import '../../core/l10n/app_strings.dart';
import '../../core/notifications/native_notifications.dart';
import '../../core/theme/app_semantic_colors.dart';
import '../../core/widgets/app_button.dart';
import '../../core/widgets/app_card.dart';
import '../../core/widgets/bilimyol_bottom_nav.dart';
import '../../core/widgets/friendly_error_state.dart';
import '../../domain/entities/course.dart';
import '../../domain/entities/learner_profile.dart';
import '../progress/progress_badges.dart';
import 'notification_settings.dart';

AppStrings _profileStrings(BuildContext context) => AppStrings.resolve(context);

class ProfileScreen extends ConsumerStatefulWidget {
  const ProfileScreen({super.key});

  @override
  ConsumerState<ProfileScreen> createState() => _ProfileScreenState();
}

class _ProfileScreenState extends ConsumerState<ProfileScreen> {
  bool _isLoggingOut = false;
  bool _isResetting = false;
  bool _isSendingReset = false;
  bool _isDeletingAccount = false;

  Future<void> _editProfile(LearnerProfile profile, {required bool demo}) async {
    final s = _profileStrings(context);
    final learner = ref.read(learnerStateNotifierProvider.notifier);
    final saved = await showDialog<bool>(
      context: context,
      builder: (_) => _EditProfileDialog(
        profile: profile,
        isDemoMode: demo,
        onSave: learner.updatePersonalDetails,
        onCheckUsername: learner.checkUsernameAvailability,
      ),
    );
    if (saved == true && mounted) _showMessage(s.profileSaved);
  }

  void _showMessage(String message) {
    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(SnackBar(content: Text(message)));
  }

  Future<void> _resetDemo() async {
    if (_isResetting) return;
    final s = _profileStrings(context);
    setState(() => _isResetting = true);
    try {
      await ref.read(learnerStateNotifierProvider.notifier).resetAll();
      if (mounted) {
        _showMessage(s.demoResetSuccess);
        context.go('/courses');
      }
    } on Object {
      if (mounted && ref.read(learnerStateNotifierProvider).hasError) {
        await ref.read(learnerStateNotifierProvider.notifier).loadProfile();
      }
      if (mounted) _showMessage(s.demoResetFailed);
    } finally {
      if (mounted) setState(() => _isResetting = false);
    }
  }

  Future<void> _handleLogout() async {
    if (_isLoggingOut) return;
    final s = _profileStrings(context);
    final container = ProviderScope.containerOf(context, listen: false);
    if (demoSessionActive.value) {
      container.invalidate(placementStateNotifierProvider);
      container.invalidate(lessonSessionNotifierProvider);
      demoSessionActive.value = false;
      container.invalidate(signedInAccountProvider);
      context.go('/login');
      return;
    }
    final nativeNotifications = ref.read(nativeNotificationsProvider);
    setState(() => _isLoggingOut = true);
    try {
      final auth = SupabaseConfig.client?.auth;
      if (auth == null) throw StateError('No auth client.');
      try {
        await nativeNotifications?.disable();
      } on Object {
        // Device cleanup must not block account sign-out.
      }
      await auth.signOut(scope: SignOutScope.local);
      container.invalidate(signedInAccountProvider);
      container.invalidate(learnerStateNotifierProvider);
      container.invalidate(courseStateNotifierProvider);
      container.invalidate(roadmapStateNotifierProvider);
      container.invalidate(placementStateNotifierProvider);
      container.invalidate(lessonSessionNotifierProvider);
      container.invalidate(notificationFeedNotifierProvider);
      if (mounted) context.go('/login');
    } on Object {
      if (mounted) _showMessage(s.signOutFailedError);
    } finally {
      if (mounted) setState(() => _isLoggingOut = false);
    }
  }

  Future<void> _handleDeleteAccount(String userId) async {
    if (_isDeletingAccount || _isLoggingOut || demoSessionActive.value) return;
    final s = _profileStrings(context);
    final container = ProviderScope.containerOf(context, listen: false);
    final deletionService = ref.read(accountDeletionServiceProvider);
    final nativeNotifications = ref.read(nativeNotificationsProvider);
    final localStorage = ref.read(localStorageServiceProvider);
    final deleted = await showDialog<bool>(
      context: context,
      barrierDismissible: false,
      builder: (_) => _DeleteAccountDialog(
        strings: s,
        onConfirmDelete: deletionService.deleteCurrentAccount,
      ),
    );
    if (deleted != true || !mounted) return;
    setState(() => _isDeletingAccount = true);
    try {
      try {
        await nativeNotifications?.disable();
      } on Object {
        // Device cleanup must not block post-deletion sign-out.
      }
      try {
        await localStorage.clearFlashcardSrsCache(userId);
      } on Object {
        // Local cache cleanup is best-effort.
      }
      try {
        await SupabaseConfig.client?.auth.signOut(scope: SignOutScope.local);
      } on Object {
        // Server user is already removed; local sign-out failure must not block redirect.
      }
      container.invalidate(signedInAccountProvider);
      container.invalidate(learnerStateNotifierProvider);
      container.invalidate(courseStateNotifierProvider);
      container.invalidate(roadmapStateNotifierProvider);
      container.invalidate(placementStateNotifierProvider);
      container.invalidate(lessonSessionNotifierProvider);
      container.invalidate(notificationFeedNotifierProvider);
      if (mounted) context.go('/login');
    } finally {
      if (mounted) setState(() => _isDeletingAccount = false);
    }
  }

  Future<void> _sendPasswordReset() async {
    final auth = SupabaseConfig.client?.auth;
    final user = auth?.currentUser;
    final email = user?.email?.trim();
    if (_isSendingReset || auth == null || email == null || email.isEmpty) {
      return;
    }
    final s = _profileStrings(context);
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text(s.profileResetPassword),
        content: Text(s.profileResetLinkPrompt(email)),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(context).pop(false),
            child: Text(s.cancel),
          ),
          FilledButton(
            onPressed: () => Navigator.of(context).pop(true),
            child: Text(s.sendResetLinkAction),
          ),
        ],
      ),
    );
    if (!mounted || confirmed != true || auth.currentUser?.id != user?.id) {
      return;
    }
    setState(() => _isSendingReset = true);
    try {
      await auth.resetPasswordForEmail(
        email,
        redirectTo: SupabaseConfig.passwordRecoveryUrl,
      );
      if (mounted) _showMessage(s.resetLinkSentBody(email));
    } on Object catch (error) {
      if (mounted) _showMessage(authErrorMessage(error, strings: s));
    } finally {
      if (mounted) setState(() => _isSendingReset = false);
    }
  }

  void _open(String path) {
    ScaffoldMessenger.of(context).clearSnackBars();
    context.push(path);
  }

  @override
  Widget build(BuildContext context) {
    final s = _profileStrings(context);
    final learner = ref.watch(learnerStateNotifierProvider);
    final activeCourse = ref.watch(
      courseStateNotifierProvider.select((state) => state.activeCourse),
    );
    final settings = ref.watch(appSettingsProvider);
    final demo = demoSessionActive.value;
    final signedInAccount = demo ? null : ref.watch(signedInAccountProvider);
    final largeText = MediaQuery.textScalerOf(context).scale(1) > 1.35;

    return Scaffold(
      appBar: AppBar(
        toolbarHeight: largeText ? 96 : null,
        title: Text(
          s.myProfile,
          softWrap: true,
          maxLines: largeText ? null : 1,
          overflow: largeText ? TextOverflow.visible : TextOverflow.ellipsis,
        ),
      ),
      bottomNavigationBar: const BilimYolBottomNav(currentIndex: 4),
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 1040),
            child: learner.when(
              loading: () => const Center(child: CircularProgressIndicator()),
              error: (_, _) => FriendlyErrorState(
                message: s.profileLoadFailed,
                onRetry: ref
                    .read(learnerStateNotifierProvider.notifier)
                    .loadProfile,
              ),
              data: (profile) => LayoutBuilder(
                builder: (context, constraints) {
                  final main = Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    spacing: 16,
                    children: [
                      _personal(profile, demo: demo),
                      _learning(profile, activeCourse),
                      _progress(profile),
                    ],
                  );
                  final account = _account(
                    settings,
                    demo: demo,
                    signedInUserId: signedInAccount?.id,
                    email: signedInAccount?.email,
                    phone: signedInAccount?.phone,
                  );
                  return SingleChildScrollView(
                    padding: const EdgeInsets.fromLTRB(16, 16, 16, 24),
                    child: constraints.maxWidth >= 760 && !largeText
                        ? Row(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            spacing: 16,
                            children: [
                              Expanded(child: main),
                              Expanded(child: account),
                            ],
                          )
                        : Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            spacing: 16,
                            children: [main, account],
                          ),
                  );
                },
              ),
            ),
          ),
        ),
      ),
    );
  }

  Widget _personal(LearnerProfile profile, {required bool demo}) {
    final s = _profileStrings(context);
    final theme = Theme.of(context);
    final c = AppSemanticColors.of(context);
    final uri = Uri.tryParse(profile.avatarUrl ?? '');
    final avatar =
        uri != null &&
            uri.hasAuthority &&
            (uri.scheme == 'https' || uri.scheme == 'http')
        ? NetworkImage(uri.toString())
        : null;
    final initials = [profile.name, profile.lastName]
        .map((name) => name.trim())
        .where((name) => name.isNotEmpty)
        .map((name) => name.characters.first.toUpperCase())
        .join();

    return _ProfileSection(
      title: s.profilePersonal,
      action: IconButton(
        tooltip: s.profileEdit,
        icon: const Icon(Icons.edit_outlined),
        onPressed: () => _editProfile(profile, demo: demo),
      ),
      children: [
        Row(
          children: [
            ExcludeSemantics(
              child: CircleAvatar(
                radius: 27,
                backgroundColor: c.brandSoft,
                foregroundColor: c.brandStrong,
                foregroundImage: avatar,
                onForegroundImageError: avatar == null ? null : (_, _) {},
                child: initials.isEmpty
                    ? const Icon(Icons.person_outline)
                    : Text(
                        initials,
                        style: const TextStyle(fontWeight: FontWeight.w700),
                      ),
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(profile.fullName, style: theme.textTheme.titleLarge),
                  if (demo)
                    Text(
                      s.profileDemoAccount,
                      style: TextStyle(color: c.slatefine),
                    ),
                ],
              ),
            ),
          ],
        ),
        const Divider(),
        _ProfileValue(label: s.profileFirstName, value: profile.name),
        _ProfileValue(
          label: s.profileLastName,
          value: profile.lastName.isEmpty ? s.profileNotSet : profile.lastName,
        ),
        _ProfileValue(
          label: s.profileUsername,
          value: profile.username == null
              ? s.profileNotSet
              : '@${profile.username}',
        ),
      ],
    );
  }

  Widget _learning(LearnerProfile profile, Course? course) {
    final s = _profileStrings(context);
    final level = switch (profile.courseLevels[course?.id]) {
      InitialLevel.beginner => s.levelPillBeginner,
      InitialLevel.intermediate => s.levelPillIntermediate,
      InitialLevel.advanced => s.levelPillAdvanced,
      null => s.profileNotSet,
    };
    final goal = switch (profile.goal) {
      OnboardingGoal.mastery => s.entryMastery,
      OnboardingGoal.examPrep => s.entryExamPrep,
      OnboardingGoal.skillsBoost => s.entrySkillsBoost,
    };

    return _ProfileSection(
      title: s.profileLearning,
      children: [
        _ProfileValue(
          label: s.statSubjectLabel,
          value: course == null
              ? s.profileNotSet
              : s.localizedCourseTitle(course),
        ),
        _ProfileValue(
          label: s.profileLevel,
          value: profile.placementCefrByCourse[course?.id] ?? level,
        ),
        _ProfileValue(label: s.goalLabel, value: goal),
        _ProfileValue(
          label: s.dailyTimeLabel,
          value: s.minutesOption(profile.dailyMinutes),
        ),
        const Divider(),
        _ProfileAction(
          icon: Icons.menu_book_outlined,
          label: s.switchSubjectAction,
          onTap: () => _open('/courses'),
        ),
        if (course != null)
          _ProfileAction(
            icon: Icons.tune_rounded,
            label: s.studyPlanTitle,
            onTap: () => _open('/onboarding'),
          ),
        _ProfileAction(
          key: const Key('open_group_assignments_action'),
          icon: Icons.assignment_outlined,
          label: s.groupAssignmentsTitle,
          onTap: () => _open('/assignments'),
        ),
        _ProfileAction(
          key: const Key('open_ziyo_parvozi_action'),
          icon: Icons.rocket_launch_rounded,
          label: s.ziyoParvoziTitle,
          onTap: () async {
            final ok = await ref
                .read(externalLinksServiceProvider)
                .openZiyoParvozi();
            if (!ok && mounted) _showMessage(s.externalLinkFailed);
          },
        ),
        if (profile.isStaffOrTeacher)
          _ProfileAction(
            key: const Key('open_admin_panel_action'),
            icon: Icons.admin_panel_settings_rounded,
            label: s.adminPanelAction,
            onTap: () async {
              final ok = await ref
                  .read(externalLinksServiceProvider)
                  .openAdminPanel();
              if (!ok && mounted) _showMessage(s.externalLinkFailed);
            },
          ),
      ],
    );
  }

  Widget _progress(LearnerProfile profile) {
    final s = _profileStrings(context);
    final badges = progressBadges(profile, s);
    final earned = badges.where((badge) => badge.earned).toList();

    return _ProfileSection(
      title: s.progressOverview,
      children: [
        _ProfileValue(
          label: s.statCompletedLessons,
          value: '${profile.completedLessonIds.length}',
        ),
        _ProfileValue(label: s.statXpTotal, value: '${profile.xp} XP'),
        _ProfileValue(
          label: s.statStreak,
          value: s.streakDays(profile.streakDays),
        ),
        const Divider(),
        _ProfileValue(
          label: s.achievementsTitle,
          value: s.achievementsEarned(earned.length, badges.length),
        ),
        if (earned.isNotEmpty)
          Wrap(
            spacing: 8,
            runSpacing: 6,
            children: [
              for (final badge in earned)
                Chip(
                  avatar: Icon(badge.icon, size: 17),
                  label: Text(badge.title),
                ),
            ],
          ),
        _ProfileAction(
          icon: Icons.insights_outlined,
          label: s.profileViewProgress,
          onTap: () => _open('/progress'),
        ),
      ],
    );
  }

  Widget _account(
    AppSettingsState settings, {
    required bool demo,
    required String? signedInUserId,
    required String? email,
    required String? phone,
  }) {
    final signedIn = signedInUserId != null;
    final trimmedEmail = email?.trim();
    final hasEmail = trimmedEmail != null && trimmedEmail.isNotEmpty;
    final trimmedPhone = phone?.trim();
    final hasPhone = trimmedPhone != null && trimmedPhone.isNotEmpty;
    final s = _profileStrings(context);
    final c = AppSemanticColors.of(context);
    final notifier = ref.read(appSettingsProvider.notifier);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: 16,
      children: [
        _ProfileSection(
          title: s.profileAccount,
          children: [
            _PreferenceOptions(
              label: s.languageLabel,
              choices: [
                ChoiceChip(
                  label: Text(s.languageUz),
                  selected: settings.localeCode == 'uz',
                  onSelected: (_) => notifier.setLocale('uz'),
                ),
                ChoiceChip(
                  label: Text(s.languageRu),
                  selected: settings.localeCode == 'ru',
                  onSelected: (_) => notifier.setLocale('ru'),
                ),
                ChoiceChip(
                  label: Text(s.languageEn),
                  selected: settings.localeCode == 'en',
                  onSelected: (_) => notifier.setLocale('en'),
                ),
              ],
            ),
            _PreferenceOptions(
              label: s.themeLabel,
              choices: [
                for (final (mode, title) in [
                  (ThemeMode.system, s.themeSystem),
                  (ThemeMode.light, s.themeLight),
                  (ThemeMode.dark, s.themeDark),
                ])
                  ChoiceChip(
                    label: Text(title),
                    selected: settings.themeMode == mode,
                    onSelected: (_) => notifier.setThemeMode(mode),
                  ),
              ],
            ),
            if (signedIn) ...[
              const Divider(),
              Text(
                s.profileSecurity,
                style: Theme.of(context).textTheme.titleSmall,
              ),
              if (hasEmail) ...[
                _ProfileValue(
                  label: s.emailLabel,
                  value: trimmedEmail,
                ),
                _ProfileAction(
                  icon: Icons.lock_outline_rounded,
                  label: s.profileResetPassword,
                  onTap: _isSendingReset ? null : _sendPasswordReset,
                ),
              ],
              if (hasPhone)
                _ProfileValue(
                  label: s.pick(
                    uz: 'Telefon raqami',
                    ru: 'Номер телефона',
                    en: 'Phone number',
                  ),
                  value: trimmedPhone,
                ),
              if (!hasEmail && !hasPhone)
                _ProfileValue(
                  label: s.emailLabel,
                  value: s.profileNoEmail,
                ),
              _ProfileAction(
                icon: Icons.devices_rounded,
                label: s.profileDevices,
                onTap: () => context.push('/profile/devices'),
              ),
            ],
            const Divider(),
            _ProfileAction(
              icon: Icons.support_agent_rounded,
              label: s.profileSupportCenter,
              onTap: () => context.push('/support'),
            ),
            _ProfileAction(
              icon: Icons.play_circle_outline_rounded,
              label: s.tourReplayAction,
              onTap: () {
                ScaffoldMessenger.of(context).hideCurrentSnackBar();
                context.go('/welcome?replay=1');
              },
            ),
          ],
        ),
        if (signedIn) const NotificationSettings(),
        if (demo)
          AppButton(
            text: s.demoResetAction,
            isFullWidth: true,
            variant: AppButtonVariant.outline,
            leftIcon: Icon(
              Icons.refresh_rounded,
              size: 18,
              color: c.warningText,
            ),
            isLoading: _isResetting,
            onPressed: _resetDemo,
          ),
        AppButton(
          text: s.logout,
          isFullWidth: true,
          variant: AppButtonVariant.danger,
          leftIcon: const Icon(
            Icons.logout_rounded,
            size: 18,
            color: Colors.white,
          ),
          isLoading: _isLoggingOut,
          onPressed: _isDeletingAccount ? null : _handleLogout,
        ),
        if (signedIn && !demo)
          AppButton(
            key: const Key('delete_account_button'),
            text: s.deleteAccountAction,
            isFullWidth: true,
            variant: AppButtonVariant.outline,
            leftIcon: Icon(
              Icons.delete_forever_rounded,
              size: 18,
              color: Theme.of(context).colorScheme.error,
            ),
            isLoading: _isDeletingAccount,
            onPressed: _isLoggingOut
                ? null
                : () => _handleDeleteAccount(signedInUserId),
          ),
      ],
    );
  }
}

class _DeleteAccountDialog extends StatefulWidget {
  const _DeleteAccountDialog({
    required this.strings,
    required this.onConfirmDelete,
  });

  final AppStrings strings;
  final Future<void> Function() onConfirmDelete;

  @override
  State<_DeleteAccountDialog> createState() => _DeleteAccountDialogState();
}

class _DeleteAccountDialogState extends State<_DeleteAccountDialog> {
  bool _confirmed = false;
  bool _submitting = false;
  String? _error;

  Future<void> _submit() async {
    if (!_confirmed || _submitting) return;
    setState(() {
      _submitting = true;
      _error = null;
    });
    try {
      await widget.onConfirmDelete();
      if (mounted) Navigator.of(context).pop(true);
    } on AccountDeletionException catch (e) {
      if (!mounted) return;
      setState(() {
        _submitting = false;
        _error = e.code == 'last_super_admin_protected'
            ? widget.strings.deleteAccountLastSuperAdmin
            : widget.strings.deleteAccountFailed;
      });
    } on Object {
      if (!mounted) return;
      setState(() {
        _submitting = false;
        _error = widget.strings.deleteAccountFailed;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = widget.strings;
    final c = AppSemanticColors.of(context);
    return PopScope(
      canPop: !_submitting,
      child: AlertDialog(
        title: Text(s.deleteAccountTitle),
        content: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            spacing: 12,
            children: [
              Text(s.deleteAccountWarning),
              CheckboxListTile(
                key: const Key('delete_account_confirm_checkbox'),
                contentPadding: EdgeInsets.zero,
                controlAffinity: ListTileControlAffinity.leading,
                value: _confirmed,
                onChanged: _submitting
                    ? null
                    : (value) => setState(() => _confirmed = value == true),
                title: Text(
                  s.deleteAccountCheckbox,
                  style: Theme.of(context).textTheme.bodyMedium,
                ),
              ),
              if (_error != null)
                Text(
                  _error!,
                  key: const Key('delete_account_error_text'),
                  style: TextStyle(
                    color: c.errorText,
                    fontWeight: FontWeight.w600,
                  ),
                ),
            ],
          ),
        ),
        actions: [
          TextButton(
            onPressed: _submitting
                ? null
                : () => Navigator.of(context).pop(false),
            child: Text(s.cancel),
          ),
          FilledButton(
            key: const Key('delete_account_confirm_button'),
            style: FilledButton.styleFrom(
              backgroundColor: AppColors.error,
              foregroundColor: Colors.white,
            ),
            onPressed: (_confirmed && !_submitting) ? _submit : null,
            child: _submitting
                ? const SizedBox(
                    width: 18,
                    height: 18,
                    child: CircularProgressIndicator(
                      strokeWidth: 2,
                      color: Colors.white,
                    ),
                  )
                : Text(s.deleteAccountConfirmAction),
          ),
        ],
      ),
    );
  }
}

class _ProfileSection extends StatelessWidget {
  const _ProfileSection({
    required this.title,
    required this.children,
    this.action,
  });

  final String title;
  final List<Widget> children;
  final Widget? action;

  @override
  Widget build(BuildContext context) => AppCard(
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: 8,
      children: [
        Row(
          children: [
            Expanded(
              child: Semantics(
                header: true,
                child: Text(
                  title,
                  style: Theme.of(context).textTheme.titleMedium,
                ),
              ),
            ),
            ?action,
          ],
        ),
        ...children,
      ],
    ),
  );
}

class _ProfileValue extends StatelessWidget {
  const _ProfileValue({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    final c = AppSemanticColors.of(context);
    final labelText = Text(label, style: TextStyle(color: c.graphite));
    final valueText = Text(
      value,
      style: const TextStyle(fontWeight: FontWeight.w600),
    );
    return LayoutBuilder(
      builder: (context, constraints) {
        if (constraints.maxWidth < 240 ||
            MediaQuery.textScalerOf(context).scale(1) > 1.35) {
          return Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [labelText, valueText],
          );
        }
        return Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          spacing: 8,
          children: [
            Expanded(child: labelText),
            Expanded(
              child: Align(alignment: Alignment.centerRight, child: valueText),
            ),
          ],
        );
      },
    );
  }
}

class _ProfileAction extends StatelessWidget {
  const _ProfileAction({
    super.key,
    required this.icon,
    required this.label,
    this.onTap,
  });

  final IconData icon;
  final String label;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) => Material(
    type: MaterialType.transparency,
    child: ListTile(
      contentPadding: EdgeInsets.zero,
      minTileHeight: 48,
      leading: Icon(icon, color: AppSemanticColors.of(context).graphite),
      title: Text(label),
      trailing: const Icon(Icons.chevron_right_rounded),
      enabled: onTap != null,
      onTap: onTap,
    ),
  );
}

class _PreferenceOptions extends StatelessWidget {
  const _PreferenceOptions({required this.label, required this.choices});

  final String label;
  final List<Widget> choices;

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    spacing: 4,
    children: [
      Text(label, style: Theme.of(context).textTheme.titleSmall),
      Wrap(spacing: 8, runSpacing: 4, children: choices),
    ],
  );
}

enum _UsernameCheckState {
  idle,
  checking,
  available,
  taken,
  reserved,
  invalid,
}

class _EditProfileDialog extends StatefulWidget {
  const _EditProfileDialog({
    required this.profile,
    required this.isDemoMode,
    required this.onSave,
    this.onCheckUsername,
  });

  final LearnerProfile profile;
  final bool isDemoMode;
  final Future<void> Function({
    required String firstName,
    required String lastName,
    required String username,
  })
  onSave;
  final Future<UsernameAvailability> Function(String username)? onCheckUsername;

  @override
  State<_EditProfileDialog> createState() => _EditProfileDialogState();
}

class _EditProfileDialogState extends State<_EditProfileDialog> {
  static const _availabilityDebounce = Duration(milliseconds: 400);

  final _form = GlobalKey<FormState>();
  late final _first = TextEditingController(text: widget.profile.name);
  late final _last = TextEditingController(text: widget.profile.lastName);
  late final _username = TextEditingController(
    text: widget.profile.username ?? '',
  );
  late final String _initialHandle = normalizeProfileUsername(
    widget.profile.username,
  );
  bool get _usernameRequired =>
      _initialHandle.isNotEmpty || !widget.isDemoMode;

  bool _saving = false;
  bool _submitted = false;
  bool _usernameEdited = false;
  String? _issue;
  String? _submitUsernameError;
  Timer? _debounceTimer;
  int _checkSeq = 0;
  String? _checkedHandle;
  _UsernameCheckState _checkState = _UsernameCheckState.idle;

  @override
  void dispose() {
    _debounceTimer?.cancel();
    _first.dispose();
    _last.dispose();
    _username.dispose();
    super.dispose();
  }

  void _onUsernameChanged(String raw) {
    _debounceTimer?.cancel();
    final handle = normalizeProfileUsername(raw);
    final changed = handle != _initialHandle;

    if (!changed || handle.isEmpty) {
      setState(() {
        _usernameEdited = true;
        _submitUsernameError = null;
        _issue = null;
        _checkedHandle = null;
        _checkState = _UsernameCheckState.idle;
      });
      return;
    }

    final problem = validateProfileUsername(handle);
    if (problem != null) {
      setState(() {
        _usernameEdited = true;
        _submitUsernameError = null;
        _issue = null;
        _checkedHandle = handle;
        _checkState = problem == UsernameProblem.reserved
            ? _UsernameCheckState.reserved
            : _UsernameCheckState.invalid;
      });
      return;
    }

    final checker = widget.onCheckUsername;
    if (checker == null) {
      setState(() {
        _usernameEdited = true;
        _submitUsernameError = null;
        _issue = null;
        _checkedHandle = null;
        _checkState = _UsernameCheckState.idle;
      });
      return;
    }

    final seq = ++_checkSeq;
    setState(() {
      _usernameEdited = true;
      _submitUsernameError = null;
      _issue = null;
      _checkedHandle = handle;
      _checkState = _UsernameCheckState.checking;
    });

    _debounceTimer = Timer(_availabilityDebounce, () {
      unawaited(_runAvailabilityCheck(handle, seq, checker));
    });
  }

  Future<void> _runAvailabilityCheck(
    String handle,
    int seq,
    Future<UsernameAvailability> Function(String username) checker,
  ) async {
    try {
      final result = await checker(handle);
      if (!mounted || seq != _checkSeq) return;
      if (normalizeProfileUsername(_username.text) != handle) return;
      final nextState = result.available
          ? (result.reason == 'current'
                ? _UsernameCheckState.idle
                : _UsernameCheckState.available)
          : switch (result.reason) {
              'taken' => _UsernameCheckState.taken,
              'reserved' => _UsernameCheckState.reserved,
              'invalid' => _UsernameCheckState.invalid,
              _ => _UsernameCheckState.idle,
            };
      setState(() {
        _checkedHandle = handle;
        _checkState = nextState;
      });
    } on Object {
      // Never block saving when live availability check fails; server stays authoritative.
      if (!mounted || seq != _checkSeq) return;
      setState(() {
        _checkedHandle = null;
        _checkState = _UsernameCheckState.idle;
      });
    }
  }

  String? _resolveUsernameError(AppStrings s) {
    if (_submitUsernameError != null) return _submitUsernameError;
    if (!_usernameEdited) return null;
    final handle = normalizeProfileUsername(_username.text);
    if (handle.isEmpty) {
      return _usernameRequired ? s.profileUsernameRequired : null;
    }
    if (handle == _initialHandle) return null;
    final problem = validateProfileUsername(handle);
    if (problem == UsernameProblem.invalid) return s.profileUsernameInvalid;
    if (problem == UsernameProblem.reserved) return s.profileUsernameReserved;
    if (_checkedHandle == handle) {
      return switch (_checkState) {
        _UsernameCheckState.taken => s.profileUsernameTaken,
        _UsernameCheckState.reserved => s.profileUsernameReserved,
        _UsernameCheckState.invalid => s.profileUsernameInvalid,
        _ => null,
      };
    }
    return null;
  }

  Future<void> _submit() async {
    if (_saving) return;
    _debounceTimer?.cancel();
    if (!_submitted) {
      setState(() => _submitted = true);
    }
    if (!_form.currentState!.validate()) return;
    final s = _profileStrings(context);
    setState(() {
      _saving = true;
      _issue = null;
      _submitUsernameError = null;
    });
    try {
      await widget.onSave(
        firstName: _first.text,
        lastName: _last.text,
        username: _username.text,
      );
      if (mounted) Navigator.of(context).pop(true);
    } on UsernameRequiredException {
      if (!mounted) return;
      setState(() {
        _saving = false;
        _submitUsernameError = s.profileUsernameRequired;
      });
    } on UsernameInvalidException {
      if (!mounted) return;
      setState(() {
        _saving = false;
        _submitUsernameError = s.profileUsernameInvalid;
      });
    } on UsernameReservedException {
      if (!mounted) return;
      setState(() {
        _saving = false;
        _submitUsernameError = s.profileUsernameReserved;
      });
    } on UsernameTakenException {
      if (!mounted) return;
      setState(() {
        _saving = false;
        _submitUsernameError = s.profileUsernameTaken;
      });
    } on Object catch (error) {
      if (!mounted) return;
      final mapped = error is PostgrestException
          ? mapPostgrestUsernameError(code: error.code, message: error.message)
          : null;
      setState(() {
        _saving = false;
        if (mapped is UsernameTakenException) {
          _submitUsernameError = s.profileUsernameTaken;
        } else if (mapped is UsernameReservedException) {
          _submitUsernameError = s.profileUsernameReserved;
        } else if (mapped is UsernameInvalidException) {
          _submitUsernameError = s.profileUsernameInvalid;
        } else if (mapped is UsernameRequiredException) {
          _submitUsernameError = s.profileUsernameRequired;
        } else {
          _issue = s.profileSaveFailed;
        }
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = _profileStrings(context);
    final c = AppSemanticColors.of(context);
    final handle = normalizeProfileUsername(_username.text);
    final usernameError = _resolveUsernameError(s);
    final liveState = _checkedHandle == handle
        ? _checkState
        : _UsernameCheckState.idle;
    final showChecking =
        usernameError == null && liveState == _UsernameCheckState.checking;
    final showAvailable =
        usernameError == null && liveState == _UsernameCheckState.available;

    return AlertDialog(
      title: Text(s.profileEdit),
      scrollable: true,
      content: Form(
        key: _form,
        autovalidateMode: _submitted
            ? AutovalidateMode.onUserInteraction
            : AutovalidateMode.disabled,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          spacing: 12,
          children: [
            TextFormField(
              controller: _first,
              enabled: !_saving,
              textCapitalization: TextCapitalization.words,
              textInputAction: TextInputAction.next,
              decoration: InputDecoration(labelText: s.profileFirstName),
              validator: (value) =>
                  value!.trim().isEmpty ? s.editNameEmptyError : null,
            ),
            TextFormField(
              controller: _last,
              enabled: !_saving,
              textCapitalization: TextCapitalization.words,
              textInputAction: TextInputAction.next,
              decoration: InputDecoration(labelText: s.profileLastName),
            ),
            Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                TextFormField(
                  controller: _username,
                  enabled: !_saving,
                  autocorrect: false,
                  enableSuggestions: false,
                  textCapitalization: TextCapitalization.none,
                  decoration: InputDecoration(
                    labelText: s.profileUsername,
                    helperText: s.profileUsernameHint,
                    helperMaxLines: 4,
                    errorText: usernameError,
                    errorMaxLines: 3,
                  ),
                  validator: (value) {
                    final normalized = normalizeProfileUsername(value);
                    if (normalized.isEmpty) {
                      return _usernameRequired
                          ? s.profileUsernameRequired
                          : null;
                    }
                    if (normalized == _initialHandle) return null;
                    return switch (validateProfileUsername(normalized)) {
                      UsernameProblem.empty =>
                        _usernameRequired ? s.profileUsernameRequired : null,
                      UsernameProblem.invalid => s.profileUsernameInvalid,
                      UsernameProblem.reserved => s.profileUsernameReserved,
                      null => null,
                    };
                  },
                  onChanged: _onUsernameChanged,
                  onFieldSubmitted: (_) => _submit(),
                ),
                if (showChecking || showAvailable) ...[
                  const SizedBox(height: 6),
                  Semantics(
                    liveRegion: true,
                    child: Row(
                      children: [
                        Icon(
                          showAvailable
                              ? Icons.check_circle_outline_rounded
                              : Icons.schedule_rounded,
                          size: 16,
                          color: showAvailable ? c.successText : c.slatefine,
                        ),
                        const SizedBox(width: 6),
                        Expanded(
                          child: Text(
                            showAvailable
                                ? s.profileUsernameAvailable
                                : s.profileUsernameChecking,
                            style: TextStyle(
                              fontSize: 12.5,
                              fontWeight: FontWeight.w600,
                              color: showAvailable
                                  ? c.successText
                                  : c.slatefine,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ],
            ),
            if (_issue case final issue?)
              Semantics(
                liveRegion: true,
                child: Text(
                  issue,
                  style: TextStyle(color: Theme.of(context).colorScheme.error),
                ),
              ),
          ],
        ),
      ),
      actions: [
        TextButton(
          onPressed: _saving ? null : () => Navigator.of(context).pop(),
          child: Text(s.cancel),
        ),
        FilledButton(onPressed: _saving ? null : _submit, child: Text(s.save)),
      ],
    );
  }
}
