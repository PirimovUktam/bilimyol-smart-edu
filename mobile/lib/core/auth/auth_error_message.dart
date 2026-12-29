import 'package:flutter/foundation.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import '../l10n/app_strings.dart';

/// Raised when the authenticated user's profile has `account_status != 'active'`.
class AccountSuspendedException implements Exception {
  final String? reason;
  const AccountSuspendedException({this.reason});

  @override
  String toString() => reason?.trim().isNotEmpty == true
      ? 'AccountSuspendedException: $reason'
      : 'AccountSuspendedException';
}

/// Carries a localized suspended-account notice across sign-out to LoginScreen.
final ValueNotifier<String?> suspendedAccountNotice = ValueNotifier<String?>(
  null,
);

String suspendedAccountMessage({bool isRu = false, String? localeCode}) {
  final s = localeCode != null
      ? AppStrings.forCode(localeCode)
      : (isRu ? AppStrings.ru : AppStrings.uz);
  return s.pick(
    uz: 'Hisobingiz vaqtinça töxtatilgan. Ma’muriyat bilan boğlaning.',
    ru: 'Ваш аккаунт временно приостановлен. Обратитесь к администрации.',
    en: 'Your account is temporarily suspended. Please contact support.',
  );
}

String authErrorMessage(Object error, {AppStrings strings = AppStrings.uz}) {
  if (error is AccountSuspendedException) {
    return suspendedAccountMessage(localeCode: strings.languageCode);
  }
  final code = error is AuthException ? error.code : null;
  return switch (code) {
    'invalid_credentials' => strings.pick(
      uz: 'Email yoki parol xato.',
      ru: 'Неверный email или пароль.',
      en: 'Incorrect email or password.',
    ),
    'email_not_confirmed' => strings.pick(
      uz: 'Emailingiz hali tasdiqlanmagan. Poçtangiz va spam papkasini tekşiring.',
      ru: 'Ваш email ещё не подтверждён. Проверьте почту и папку «Спам».',
      en: 'Your email is not confirmed yet. Check your inbox and spam folder.',
    ),
    'over_email_send_rate_limit' => strings.pick(
      uz: 'Xat yuboriş limiti tugagan. Hozir xat yuborilmadi. Keyinroq urinib köring; muammo davom etsa, yordam xizmatiga murojaat qiling.',
      ru: 'Превышен лимит отправки писем. Письмо сейчас не отправлено. Попробуйте позже или обратитесь в поддержку.',
      en: 'Email rate limit reached. No email was sent right now. Please try again later or contact support.',
    ),
    'over_request_rate_limit' => strings.pick(
      uz: 'Sörovlar juda köp yuborildi. Biroz kutib, qayta urinib köring.',
      ru: 'Слишком много запросов. Подождите немного и попробуйте снова.',
      en: 'Too many requests. Wait a moment and try again.',
    ),
    'email_address_not_authorized' => strings.pick(
      uz: 'Poçta xizmati bu manzilga xat yubora olmayapti. Yordam xizmatiga murojaat qiling.',
      ru: 'Почтовый сервис не может отправить письмо на этот адрес. Обратитесь в поддержку.',
      en: 'The mail service cannot deliver to this address. Please contact support.',
    ),
    'email_address_invalid' => strings.pick(
      uz: 'Email manzilini tekşirib, qayta kiriting.',
      ru: 'Проверьте адрес электронной почты и введите снова.',
      en: 'Check your email address and try again.',
    ),
    'user_already_exists' => strings.pick(
      uz: 'Bu email bilan hisob mavjud. Kiriş yoki parolni tiklaşni tanlang.',
      ru: 'Аккаунт с таким email уже существует. Войдите или восстановите пароль.',
      en: 'An account with this email already exists. Sign in or reset your password.',
    ),
    'weak_password' => strings.pick(
      uz: 'Kuçliroq parol tanlang: harflar, raqamlar va belgilar qöşing.',
      ru: 'Выберите более надёжный пароль: добавьте буквы, цифры и символы.',
      en: 'Choose a stronger password with letters, numbers, and symbols.',
    ),
    _ => strings.authServiceUnavailable,
  };
}
