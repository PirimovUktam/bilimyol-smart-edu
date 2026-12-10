import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../app/providers.dart';
import '../../core/auth/auth_error_message.dart';
import '../../core/auth/demo_session.dart';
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

AppStrings _profileStrings(BuildContext context) {
  return Localizations.of<AppStrings>(context, AppStrings) ??
      switch (Localizations.maybeLocaleOf(context)?.languageCode) {
        'ru' => AppStrings.ru,
        'uz' => AppStrings.uz,
        _ => AppStrings.forCode(
          WidgetsBinding.instance.platformDispatcher.locale.languageCode,
        ),
      };
}

class ProfileScreen extends ConsumerStatefulWidget {
  const ProfileScreen({super.key});

  @override
  ConsumerState<ProfileScreen> createState() => _ProfileScreenState();
}

class _ProfileScreenState extends ConsumerState<ProfileScreen> {
  bool _isLoggingOut = false;
  bool _isResetting = false;
  bool _isSendingReset = false;

  Future<void> _editProfile(LearnerProfile profile) async {
    final s = _profileStrings(context);
    final learner = ref.read(learnerStateNotifierProvider.notifier);
    final saved = await showDialog<bool>(
      context: context,
      builder: (_) => _EditProfileDialog(
        profile: profile,
        onSave: learner.updatePersonalDetails,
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
    final authRepo = container.read(authRepositoryProvider);
    final demo = demoSessionActive.value;
    setState(() => _isLoggingOut = true);
    try {
      if (!demo) {
        try {
          await ref.read(nativeNotificationsProvider)?.disable();
        } on Object {
          // Device cleanup must not block account sign-out.
        }
      }
      await authRepo.signOutLocally();
      await resetSessionState(container);
      if (mounted) context.go('/login');
    } on Object {
      if (mounted) _showMessage(s.signOutFailedError);
    } finally {
      if (mounted) setState(() => _isLoggingOut = false);
    }
  }

  Future<void> _confirmAndSignOutGlobal() async {
    if (_isLoggingOut || _isSendingReset) return;
    final s = _profileStrings(context);
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogCtx) => AlertDialog(
        title: Text(s.logoutAllConfirmTitle),
        content: Text(s.logoutAllConfirmBody),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(dialogCtx).pop(false),
            child: Text(s.cancel),
          ),
          FilledButton(
            onPressed: () => Navigator.of(dialogCtx).pop(true),
            child: Text(s.logout),
          ),
        ],
      ),
    );
    if (confirmed != true || !mounted) return;
    final container = ProviderScope.containerOf(context, listen: false);
    final authRepo = container.read(authRepositoryProvider);
    setState(() => _isLoggingOut = true);
    try {
      try {
        await ref.read(nativeNotificationsProvider)?.disable();
      } on Object {
        // Device cleanup must not block account sign-out.
      }
      await authRepo.signOutGlobal();
      await resetSessionState(container);
      if (mounted) context.go('/login');
    } on Object {
      if (mounted) _showMessage(s.signOutFailedError);
    } finally {
      if (mounted) setState(() => _isLoggingOut = false);
    }
  }

  Future<void> _sendPasswordReset(String email) async {
    final trimmed = email.trim();
    if (_isSendingReset || _isLoggingOut || trimmed.isEmpty) return;
    final s = _profileStrings(context);
    final authRepo = ref.read(authRepositoryProvider);
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text(s.profileResetPassword),
        content: Text(s.profileResetLinkPrompt(trimmed)),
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
    if (!mounted || confirmed != true) return;
    setState(() => _isSendingReset = true);
    try {
      await authRepo.resetPasswordForEmail(trimmed);
      if (mounted) _showMessage(s.resetLinkSentBody(trimmed));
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
    final authRepo = ref.watch(authRepositoryProvider);
    final demo = demoSessionActive.value;
    final sessionUserId = ref.watch(authSessionUserIdProvider);
    final email = demo ? null : authRepo.currentUserEmail;
    final signedIn =
        !demo && ((sessionUserId != null && sessionUserId != 'demo') || email != null);
    final canPop =
        GoRouter.maybeOf(context)?.canPop() ?? Navigator.canPop(context);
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
        leading: canPop
            ? IconButton(
                tooltip: s.back,
                constraints: const BoxConstraints(minWidth: 48, minHeight: 48),
                icon: const Icon(Icons.arrow_back_rounded),
                onPressed: () => context.pop(),
              )
            : null,
      ),
      bottomNavigationBar: BilimYolShellScope.isInShell(context)
          ? null
          : const BilimYolBottomNav(currentIndex: 4),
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
                  final isAdminOnly = profile.isAdmin && !demo;
                  final main = Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    spacing: 16,
                    children: [
                      _personal(profile, demo: demo),
                      if (isAdminOnly)
                        _adminNotice()
                      else ...[
                        _learning(profile, activeCourse),
                        _progress(profile),
                      ],
                    ],
                  );
                  final account = _account(
                    settings,
                    demo: demo,
                    signedIn: signedIn,
                    isAdminOnly: isAdminOnly,
                    email: email,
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

  Widget _adminNotice() {
    final s = _profileStrings(context);
    final c = AppSemanticColors.of(context);
    return AppCard(
      padding: const EdgeInsets.all(16),
      borderColor: c.warning.withValues(alpha: 0.35),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(
            Icons.admin_panel_settings_outlined,
            color: c.warningText,
            size: 22,
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  s.adminMobileNoticeTitle,
                  style: Theme.of(context).textTheme.titleSmall,
                ),
                const SizedBox(height: 4),
                Text(
                  s.adminMobileNoticeBody,
                  style: TextStyle(color: c.graphite),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }

  Widget _personal(LearnerProfile profile, {required bool demo}) {
    final s = _profileStrings(context);
    final theme = Theme.of(context);
    final c = AppSemanticColors.of(context);
    final uri = Uri.tryParse(profile.avatarUrl ?? '');
    final avatar = uri != null && uri.hasAuthority && uri.scheme == 'https'
        ? NetworkImage(uri.toString())
        : null;
    final displayFirst = profile.firstName.isNotEmpty
        ? profile.firstName
        : profile.name;
    final displayFull = [
      displayFirst,
      profile.lastName,
    ].where((part) => part.isNotEmpty).join(' ');
    final initials = [displayFirst, profile.lastName]
        .map((name) => name.trim())
        .where((name) => name.isNotEmpty)
        .map((name) => name.characters.first.toUpperCase())
        .join();

    return _ProfileSection(
      title: s.profilePersonal,
      action: IconButton(
        tooltip: s.profileEdit,
        constraints: const BoxConstraints(minWidth: 48, minHeight: 48),
        icon: const Icon(Icons.edit_outlined),
        onPressed: () => _editProfile(profile),
      ),
      children: [
        Row(
          children: [
            ExcludeSemantics(
              child: CircleAvatar(
                radius: 27,
                backgroundColor: c.brandSoft,
                foregroundColor: c.isDark ? c.brandStrong : c.brand,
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
                  Text(displayFull, style: theme.textTheme.titleLarge),
                  if (demo)
                    Text(
                      s.profileDemoAccount,
                      style: TextStyle(color: c.slatefine),
                    )
                  else if (profile.isAdmin)
                    Text(
                      s.profileBadgeAdmin,
                      style: TextStyle(color: c.warningText),
                    ),
                ],
              ),
            ),
          ],
        ),
        const Divider(),
        _ProfileValue(label: s.profileFirstName, value: displayFirst),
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
    required bool signedIn,
    required bool isAdminOnly,
    required String? email,
  }) {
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
              _ProfileValue(
                label: s.emailLabel,
                value: email ?? s.profileNoEmail,
              ),
              if (email != null)
                _ProfileAction(
                  icon: Icons.lock_outline_rounded,
                  label: s.profileResetPassword,
                  onTap: (_isSendingReset || _isLoggingOut)
                      ? null
                      : () => _sendPasswordReset(email),
                ),
              _ProfileAction(
                icon: Icons.devices_outlined,
                label: s.logoutAllAction,
                onTap: (_isLoggingOut || _isSendingReset)
                    ? null
                    : _confirmAndSignOutGlobal,
              ),
            ],
            const Divider(),
            _ProfileAction(
              icon: Icons.play_circle_outline_rounded,
              label: s.tourReplayAction,
              onTap: () {
                ScaffoldMessenger.maybeOf(context)?.hideCurrentSnackBar();
                context.go('/welcome?replay=1');
              },
            ),
          ],
        ),
        if (signedIn && !isAdminOnly) const NotificationSettings(),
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
          onPressed: _handleLogout,
        ),
      ],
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
            if (action case final actionWidget?) actionWidget,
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
  const _ProfileAction({required this.icon, required this.label, this.onTap});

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

class _EditProfileDialog extends StatefulWidget {
  const _EditProfileDialog({required this.profile, required this.onSave});

  final LearnerProfile profile;
  final Future<void> Function({
    required String firstName,
    required String lastName,
    required String username,
  })
  onSave;

  @override
  State<_EditProfileDialog> createState() => _EditProfileDialogState();
}

class _EditProfileDialogState extends State<_EditProfileDialog> {
  final _form = GlobalKey<FormState>();
  late final _first = TextEditingController(
    text: widget.profile.firstName.isNotEmpty
        ? widget.profile.firstName
        : widget.profile.name,
  );
  late final _last = TextEditingController(text: widget.profile.lastName);
  late final _username = TextEditingController(
    text: widget.profile.username ?? '',
  );
  bool _saving = false;
  String? _issue;
  String? _usernameIssue;

  @override
  void dispose() {
    _first.dispose();
    _last.dispose();
    _username.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_saving || !_form.currentState!.validate()) return;
    final s = _profileStrings(context);
    setState(() {
      _saving = true;
      _issue = null;
      _usernameIssue = null;
    });
    try {
      await widget.onSave(
        firstName: _first.text,
        lastName: _last.text,
        username: _username.text,
      );
      if (mounted) Navigator.of(context).pop(true);
    } on Object catch (error) {
      if (!mounted) return;
      final taken = isUniqueViolationError(error);
      setState(() {
        _saving = false;
        if (taken) {
          _usernameIssue = s.profileUsernameTaken;
        } else {
          _issue = s.profileSaveFailed;
        }
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = _profileStrings(context);
    return AlertDialog(
      title: Text(s.profileEdit),
      scrollable: true,
      content: Form(
        key: _form,
        child: Column(
          mainAxisSize: MainAxisSize.min,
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
            TextFormField(
              controller: _username,
              enabled: !_saving,
              forceErrorText: _usernameIssue,
              decoration: InputDecoration(
                labelText: s.profileUsername,
                helperText: s.profileUsernameHint,
                helperMaxLines: 3,
              ),
              validator: (value) {
                final handle = value!.trim().toLowerCase();
                return handle.isEmpty || isValidProfileUsername(handle)
                    ? null
                    : s.profileUsernameHint;
              },
              onChanged: (_) {
                if (_usernameIssue != null) {
                  setState(() => _usernameIssue = null);
                }
              },
              onFieldSubmitted: (_) => _submit(),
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
