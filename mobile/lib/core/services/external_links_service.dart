import 'package:url_launcher/url_launcher.dart';

/// Opens BilimYo‘l web portals (staff/teacher Admin panel and Ziyo parvozi game)
/// in an in-app browser with graceful fallback.
class ExternalLinksService {
  const ExternalLinksService();

  static final Uri adminPanelUri = Uri.parse('https://bilimyol.uz/?view=admin');
  static final Uri ziyoParvoziUri = Uri.parse('https://bilimyol.uz/?view=game');
  static final Uri privacyPolicyUri = Uri.parse('https://bilimyol.uz/privacy');
  static final Uri termsOfServiceUri = Uri.parse('https://bilimyol.uz/terms');

  Future<bool> launchUrlInApp(Uri uri) async {
    try {
      final launched = await launchUrl(
        uri,
        mode: LaunchMode.inAppBrowserView,
      );
      if (launched) return true;
    } catch (_) {
      // Fall back to external browser if in-app browser is unsupported.
    }
    try {
      return await launchUrl(uri, mode: LaunchMode.externalApplication);
    } catch (_) {
      return false;
    }
  }

  Future<bool> openAdminPanel() => launchUrlInApp(adminPanelUri);

  Future<bool> openZiyoParvozi() => launchUrlInApp(ziyoParvoziUri);

  Future<bool> openPrivacyPolicy() => launchUrlInApp(privacyPolicyUri);

  Future<bool> openTermsOfService() => launchUrlInApp(termsOfServiceUri);
}
