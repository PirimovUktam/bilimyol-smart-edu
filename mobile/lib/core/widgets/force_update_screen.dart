import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:url_launcher/url_launcher.dart';

import '../config/app_version_config.dart';
import '../l10n/app_strings.dart';
import '../theme/app_semantic_colors.dart';
import '../theme/app_typography.dart';
import 'app_button.dart';
import 'bilim_yol_logo.dart';

typedef StoreUrlLauncher = Future<bool> Function(Uri uri);

/// Non-dismissible full-screen gate displayed when the installed mobile build
/// is older than `public.app_client_config.min_supported_build` (`FIX-P1-54`).
class ForceUpdateScreen extends StatefulWidget {
  final AppVersionGateDecision decision;
  final Future<void> Function() onRetry;
  final StoreUrlLauncher? onOpenStore;

  const ForceUpdateScreen({
    super.key,
    required this.decision,
    required this.onRetry,
    this.onOpenStore,
  });

  @override
  State<ForceUpdateScreen> createState() => _ForceUpdateScreenState();
}

class _ForceUpdateScreenState extends State<ForceUpdateScreen> {
  bool _isChecking = false;
  bool _isOpeningStore = false;
  String? _statusNotice;

  Future<bool> _defaultLaunch(Uri uri) {
    return launchUrl(uri, mode: LaunchMode.externalApplication);
  }

  Future<void> _handleOpenStore(Uri storeUri, AppStrings s) async {
    if (_isOpeningStore) return;
    setState(() {
      _isOpeningStore = true;
      _statusNotice = null;
    });
    var opened = false;
    try {
      final launcher = widget.onOpenStore ?? _defaultLaunch;
      opened = await launcher(storeUri);
    } catch (_) {
      opened = false;
    }
    if (!opened) {
      try {
        await Clipboard.setData(ClipboardData(text: storeUri.toString()));
      } catch (_) {
        // Ignore clipboard denial on restricted runtimes.
      }
      if (mounted) {
        setState(() {
          _statusNotice = s.forceUpdateLinkCopied;
        });
      }
    }
    if (mounted) {
      setState(() {
        _isOpeningStore = false;
      });
    }
  }

  Future<void> _handleRetry() async {
    if (_isChecking) return;
    setState(() {
      _isChecking = true;
      _statusNotice = null;
    });
    try {
      await widget.onRetry();
    } finally {
      if (mounted) {
        setState(() {
          _isChecking = false;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final s = AppStrings.of(context);
    final c = AppSemanticColors.of(context);
    final policy = widget.decision.policy;
    final storeUri = policy?.allowedStoreUri;
    final isIos = policy?.platform == 'ios';
    final storeName = isIos ? 'App Store' : 'Google Play';
    final customMessage = policy?.localizedMessage(isRu: s.isRu) ?? '';
    final bodyCopy = customMessage.isNotEmpty
        ? customMessage
        : s.forceUpdateBody(storeName);

    final currentLabel =
        '${widget.decision.currentVersionName}+${widget.decision.currentBuild}';
    final requiredLabel = policy != null
        ? '${policy.minSupportedVersion}+${policy.minSupportedBuild}'
        : currentLabel;

    return PopScope(
      canPop: false,
      child: Scaffold(
        backgroundColor: c.canvas,
        body: SafeArea(
          child: Center(
            child: SingleChildScrollView(
              padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 16),
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 440),
                child: Container(
                  padding: const EdgeInsets.all(20),
                  decoration: BoxDecoration(
                    color: c.paper,
                    borderRadius: BorderRadius.circular(24),
                    border: Border.all(color: c.hairline),
                    boxShadow: c.cardShadow,
                  ),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      const BilimYolLogo(size: 34, showSubtitle: false),
                      const SizedBox(height: 12),
                      Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 14,
                          vertical: 5,
                        ),
                        decoration: BoxDecoration(
                          color: c.brandSoft,
                          borderRadius: BorderRadius.circular(999),
                        ),
                        child: Text(
                          s.forceUpdateBadge,
                          style: AppTypography.ui(
                            fontSize: 12,
                            fontWeight: FontWeight.w700,
                            color: c.brand,
                          ),
                        ),
                      ),
                      const SizedBox(height: 12),
                      Container(
                        width: 52,
                        height: 52,
                        decoration: BoxDecoration(
                          color: c.brandSoft,
                          borderRadius: BorderRadius.circular(16),
                        ),
                        child: Icon(
                          Icons.system_update_rounded,
                          size: 28,
                          color: c.brand,
                        ),
                      ),
                      const SizedBox(height: 12),
                      Semantics(
                        header: true,
                        child: Text.rich(
                          TextSpan(
                            text: '${s.forceUpdateTitleLead} ',
                            style: AppTypography.ui(
                              fontSize: 22,
                              fontWeight: FontWeight.w800,
                              color: c.ink,
                              height: 1.25,
                            ),
                            children: [
                              TextSpan(
                                text: s.forceUpdateTitleAccent,
                                style: AppTypography.ui(
                                  fontSize: 22,
                                  fontWeight: FontWeight.w800,
                                  color: c.brand,
                                  height: 1.25,
                                ),
                              ),
                            ],
                          ),
                          textAlign: TextAlign.center,
                        ),
                      ),
                      const SizedBox(height: 12),
                      Text(
                        bodyCopy,
                        textAlign: TextAlign.center,
                        style: AppTypography.ui(
                          fontSize: 14.5,
                          color: c.graphite,
                          height: 1.5,
                        ),
                      ),
                      const SizedBox(height: 12),
                      Container(
                        width: double.infinity,
                        padding: const EdgeInsets.symmetric(
                          horizontal: 14,
                          vertical: 10,
                        ),
                        decoration: BoxDecoration(
                          color: c.subtle,
                          borderRadius: BorderRadius.circular(14),
                          border: Border.all(color: c.hairline),
                        ),
                        child: Column(
                          children: [
                            _VersionMetaRow(
                              label: s.forceUpdateCurrentLabel,
                              value: currentLabel,
                              valueColor: c.graphite,
                            ),
                            const SizedBox(height: 6),
                            _VersionMetaRow(
                              label: s.forceUpdateRequiredLabel,
                              value: requiredLabel,
                              valueColor: c.brand,
                            ),
                          ],
                        ),
                      ),
                      if (storeUri == null) ...[
                        const SizedBox(height: 12),
                        Text(
                          s.forceUpdateManualStoreHint(storeName),
                          textAlign: TextAlign.center,
                          style: AppTypography.ui(
                            fontSize: 13,
                            color: c.graphite,
                            height: 1.4,
                          ),
                        ),
                      ],
                      if (_statusNotice != null) ...[
                        const SizedBox(height: 12),
                        Semantics(
                          liveRegion: true,
                          child: Container(
                            width: double.infinity,
                            padding: const EdgeInsets.symmetric(
                              horizontal: 12,
                              vertical: 10,
                            ),
                            decoration: BoxDecoration(
                              color: c.successSoft,
                              borderRadius: BorderRadius.circular(12),
                            ),
                            child: Text(
                              _statusNotice!,
                              textAlign: TextAlign.center,
                              style: AppTypography.ui(
                                fontSize: 13,
                                fontWeight: FontWeight.w600,
                                color: c.successText,
                              ),
                            ),
                          ),
                        ),
                      ],
                      const SizedBox(height: 16),
                      if (storeUri != null) ...[
                        AppButton(
                          text: s.forceUpdateAction,
                          isFullWidth: true,
                          size: AppButtonSize.large,
                          isLoading: _isOpeningStore,
                          leftIcon: const Icon(
                            Icons.open_in_new_rounded,
                            size: 18,
                          ),
                          onPressed: () => _handleOpenStore(storeUri, s),
                        ),
                        const SizedBox(height: 10),
                      ],
                      AppButton(
                        text: s.forceUpdateRetryAction,
                        variant: storeUri != null
                            ? AppButtonVariant.outline
                            : AppButtonVariant.primary,
                        isFullWidth: true,
                        size: AppButtonSize.medium,
                        isLoading: _isChecking,
                        leftIcon: const Icon(Icons.refresh_rounded, size: 18),
                        onPressed: _handleRetry,
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _VersionMetaRow extends StatelessWidget {
  final String label;
  final String value;
  final Color valueColor;

  const _VersionMetaRow({
    required this.label,
    required this.value,
    required this.valueColor,
  });

  @override
  Widget build(BuildContext context) {
    final c = AppSemanticColors.of(context);
    return Row(
      mainAxisAlignment: MainAxisAlignment.spaceBetween,
      children: [
        Flexible(
          child: Text(
            label,
            style: AppTypography.ui(
              fontSize: 13,
              fontWeight: FontWeight.w500,
              color: c.graphite,
            ),
          ),
        ),
        const SizedBox(width: 12),
        Text(
          value,
          style: AppTypography.ui(
            fontSize: 13,
            fontWeight: FontWeight.w700,
            color: valueColor,
          ),
        ),
      ],
    );
  }
}
