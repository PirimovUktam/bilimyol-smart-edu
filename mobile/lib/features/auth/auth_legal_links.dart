import 'package:flutter/material.dart';

import '../../core/l10n/app_strings.dart';
import '../../core/services/external_links_service.dart';
import '../../core/theme/app_semantic_colors.dart';
import '../../core/theme/app_typography.dart';

/// Displays localized legal links (`/terms` and `/privacy`) with accessible
/// >=44dp tap targets for Login and Register screens.
class AuthLegalLinks extends StatelessWidget {
  const AuthLegalLinks({
    super.key,
    required this.strings,
    this.linksService = const ExternalLinksService(),
  });

  final AppStrings strings;
  final ExternalLinksService linksService;

  @override
  Widget build(BuildContext context) {
    final c = AppSemanticColors.of(context);
    final labelStyle = AppTypography.ui(
      fontSize: 12,
      fontWeight: FontWeight.w500,
      color: c.slatefine,
    );
    final linkStyle = AppTypography.ui(
      fontSize: 12,
      fontWeight: FontWeight.w700,
      color: c.brand,
      decoration: TextDecoration.underline,
    );

    return Wrap(
      alignment: WrapAlignment.center,
      crossAxisAlignment: WrapCrossAlignment.center,
      spacing: 2,
      runSpacing: 0,
      children: [
        Text(strings.legalNoticePrefix, style: labelStyle),
        TextButton(
          key: const ValueKey('auth-legal-terms-link'),
          onPressed: () => linksService.openTermsOfService(),
          style: TextButton.styleFrom(
            minimumSize: const Size(44, 44),
            padding: const EdgeInsets.symmetric(horizontal: 6),
            tapTargetSize: MaterialTapTargetSize.shrinkWrap,
          ),
          child: Text(strings.termsOfService, style: linkStyle),
        ),
        Text(strings.legalAnd, style: labelStyle),
        TextButton(
          key: const ValueKey('auth-legal-privacy-link'),
          onPressed: () => linksService.openPrivacyPolicy(),
          style: TextButton.styleFrom(
            minimumSize: const Size(44, 44),
            padding: const EdgeInsets.symmetric(horizontal: 6),
            tapTargetSize: MaterialTapTargetSize.shrinkWrap,
          ),
          child: Text(strings.privacyPolicyConsent, style: linkStyle),
        ),
        if (strings.legalNoticeSuffix != '.')
          Text(strings.legalNoticeSuffix, style: labelStyle),
      ],
    );
  }
}
