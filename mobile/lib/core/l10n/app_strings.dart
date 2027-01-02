import 'package:flutter/foundation.dart';
import 'package:flutter/material.dart';
import 'package:flutter_localizations/flutter_localizations.dart';

import 'uzbek_alphabet.dart';
import '../../domain/entities/course.dart';
import '../../domain/entities/skill_score.dart';
import '../../domain/personalization/skill_scoring_engine.dart';

/// Trilingual (`uz` default, `ru` and `en` supported) localization catalog for BilimYöl.
class AppStrings {
  final Locale locale;

  const AppStrings(this.locale);

  bool get isRu => locale.languageCode == 'ru';
  bool get isEn => locale.languageCode == 'en';
  bool get isUz => !isRu && !isEn;

  String get languageCode => isRu ? 'ru' : (isEn ? 'en' : 'uz');

  /// Language code used for lesson/curriculum body content (`'ru'` or `'uz'`;
  /// English UI falls back to Uzbek lesson body content).
  String get contentLanguageCode => isRu ? 'ru' : 'uz';

  static const AppStrings uz = AppStrings(Locale('uz'));
  static const AppStrings ru = AppStrings(Locale('ru'));
  static const AppStrings en = AppStrings(Locale('en'));

  static const List<Locale> supportedLocales = [
    Locale('uz'),
    Locale('ru'),
    Locale('en'),
  ];

  static const LocalizationsDelegate<AppStrings> delegate =
      _AppStringsDelegate();

  static const List<LocalizationsDelegate<dynamic>> localizationsDelegates = [
    delegate,
    GlobalMaterialLocalizations.delegate,
    GlobalWidgetsLocalizations.delegate,
    GlobalCupertinoLocalizations.delegate,
  ];

  static String normalizeLocaleCode(String? code) => switch (code) {
    'ru' => 'ru',
    'en' => 'en',
    _ => 'uz',
  };

  static AppStrings of(BuildContext context) {
    return Localizations.of<AppStrings>(context, AppStrings) ?? uz;
  }

  /// Resolves [AppStrings] from [BuildContext].
  ///
  /// When [AppStrings.delegate] is mounted (as in `BilimYolApp` and localized
  /// tests), returns the active `'uz'`, `'ru'`, or `'en'` catalog directly.
  /// When absent (bare `MaterialApp` in legacy tests whose default locale is
  /// `en_US`), falls back to `ru` if explicitly requested or on a Russian
  /// platform dispatcher, and otherwise `uz`.
  static AppStrings resolve(BuildContext context) {
    final localized = Localizations.of<AppStrings>(context, AppStrings);
    if (localized != null) return localized;
    final appLang = Localizations.maybeLocaleOf(context)?.languageCode;
    if (appLang == 'ru') return ru;
    if (appLang == 'uz') return uz;
    final platformLang =
        WidgetsBinding.instance.platformDispatcher.locale.languageCode;
    return platformLang == 'ru' ? ru : uz;
  }

  static AppStrings forCode(String code) => switch (code) {
    'ru' => ru,
    'en' => en,
    _ => uz,
  };

  String _t(String uzText, String ruText, String enText) {
    if (isRu) return ruText;
    if (isEn) return enText;
    return updatedUzbekSpelling(uzText);
  }

  /// Compile-time enforced trilingual selector for UI chrome strings.
  String pick({required String uz, required String ru, required String en}) =>
      _t(uz, ru, en);

  // --- Brand & Core Nav ---
  String get brandTag => 'Smart Edu';
  String get brandSubtitle => _t(
    'Moslaşuvçan ta’lim platformasi',
    'Адаптивная образовательная платформа',
    'Adaptive learning platform',
  );
  String get navHome => _t('Boş sahifa', 'Главная', 'Home');
  String get navRoadmap => _t('Ta’lim yöli', 'Путь обучения', 'Learning Path');
  String get navAiTutor => 'Yölçi AI';
  String get navProgress => _t('Natijalar', 'Результаты', 'Progress');
  String get navProfile => _t('Profil', 'Профиль', 'Profile');

  // --- Common Actions & States ---
  String get back => _t('Orqaga', 'Назад', 'Back');
  String get retry => _t('Qayta uriniş', 'Повторить', 'Try again');
  String get cancel => _t('Bekor qiliş', 'Отмена', 'Cancel');
  String get save => _t('Saqlaş', 'Сохранить', 'Save');
  String get close => _t('Yopiş', 'Закрыть', 'Close');
  String get loading => _t('Yuklanmoqda...', 'Загрузка...', 'Loading...');
  String get errorTitle => _t(
    'Ma’lumotlarni yuklab bölmadi.',
    'Не удалось загрузить данные.',
    'Could not load data.',
  );
  String get errorSubtitle => _t(
    'Internet aloqasini tekşirib, qayta urinib köring.',
    'Проверьте подключение к интернету и попробуйте снова.',
    'Check your internet connection and try again.',
  );
  String get demoBanner => _t(
    'Namuna rejimi. Maşğulotni qayta boşlaşingiz mumkin.',
    'Демо-режим. Вы можете перезапустить обучение.',
    'Demo mode. You can restart your session anytime.',
  );
  String get demoReset => _t('Qayta boşlaş', 'Сбросить', 'Reset');
  String get demoResetSuccess => _t(
    'Demo muvaffaqiyatli tiklandi.',
    'Демо-режим успешно сброшен.',
    'Demo reset successfully.',
  );
  String get demoResetFailed => _t(
    'Namuna holatini tiklab bölmadi. Qayta urinib köring.',
    'Не удалось сбросить демо-режим. Попробуйте ещё раз.',
    'Could not reset demo state. Please try again.',
  );

  // --- Product Tour (Mening bilim yölim) ---
  String get tourConceptPill =>
      _t('Mening bilim yölim', 'Мой путь к знаниям', 'My learning journey');
  String tourStepCounter(int current, int total) => '$current / $total';
  String get tourReplayAction =>
      _t('Taniştiruvni qayta köriş', 'Повторить обзор', 'Replay tour');
  String get tourThemeToggleTooltip =>
      _t('Mavzuni almaştiriş', 'Сменить тему', 'Switch theme');
  String get tourLanguageToggleTooltip =>
      _t('Tilni almaştiriş', 'Сменить язык', 'Switch language');
  String get tourNext => _t('Keyingi', 'Далее', 'Next');
  String get tourSkip => _t('Ötkazib yuboriş', 'Пропустить', 'Skip');
  String get tourFinish => _t('Boşlaş', 'Начать', 'Get started');
  String get tourSlide1Title => _t(
    'Nimadan boşlaşni biling.',
    'Знайте, с чего начать.',
    'Know where to start.',
  );
  String get tourSlide1Body => _t(
    'Qisqa diagnostika sizning kuçli tomonlaringiz va böşliqlaringizni aniq körsatadi.',
    'Короткая диагностика точно определит ваши сильные стороны и пробелы.',
    'A short diagnostic pinpoints your strengths and knowledge gaps.',
  );
  String get tourSlide1VisualTitle => _t(
    'Diagnostika nuqtani topadi',
    'Диагностика находит точку старта',
    'Diagnostic finds your starting point',
  );
  String get tourSlide1Chip1 =>
      _t('Algebra • 82%', 'Алгебра • 82%', 'Algebra • 82%');
  String get tourSlide1Chip2 =>
      _t('Boşlanğiç nuqta', 'Точка старта', 'Starting point');
  String get tourSlide1Chip3 => _t('Funksiyalar', 'Функции', 'Functions');
  String get tourSlide2Title => _t(
    'Sizga mos darsni sinab köring.',
    'Попробуйте урок под ваш уровень.',
    'Try a lesson tailored to your level.',
  );
  String get tourSlide2Body => _t(
    'Har bir mavzu tuşunarli misol, amaliy savol va tezkor izoh bilan beriladi.',
    'Каждая тема включает понятный пример, практику и быстрый разбор.',
    'Every topic combines a clear example, hands-on practice, and instant feedback.',
  );
  String get tourSlide2InteractiveHint => _t(
    'Haqiqiy darsdan kiçik maşq:',
    'Мини-задание из реального урока:',
    'Mini exercise from a real lesson:',
  );
  String tourSlide2MiniLessonTitle(String uzTitle) => isRu
      ? 'Начинаем со сложения и вычитания'
      : isEn
      ? 'Starting with addition and subtraction'
      : uzTitle;
  String tourSlide2MiniQuestionText(String uzText) => isRu
      ? 'Если к 4 карандашам добавить ещё 2 карандаша, сколько станет всего?'
      : isEn
      ? 'If you add 2 more pencils to 4 pencils, how many pencils are there in total?'
      : uzText;
  String get tourSlide2CorrectFeedback => _t(
    'Töğri! 4 ta va 2 ta qalam = 6.',
    'Верно! 4 + 2 = 6.',
    'Correct! 4 + 2 = 6.',
  );
  String get tourSlide2WrongFeedback => _t(
    'Yana bir bor urinib köring — javobni bosing.',
    'Попробуйте ещё раз — нажмите ответ.',
    'Try again — tap an answer.',
  );
  String get tourSlide3Title => _t(
    'Ösişingizni körib boring.',
    'Отслеживайте свой рост.',
    'Track your progress.',
  );
  String get tourSlide3Body => _t(
    'Bilim xaritasi va ta’lim yölingiz har bir darsdan söng avtomatik yangilanadi.',
    'Карта знаний и путь обучения обновляются автоматически после каждого урока.',
    'Your knowledge map and learning path update automatically after every lesson.',
  );
  String get tourSlide3MasteredBadge => _t('Bajarildi', 'Пройдено', 'Mastered');
  String get tourSlide3NextBadge =>
      _t('Navbatdagi dars', 'Следующий урок', 'Next lesson');
  String get tourSlide3NextLessonTitle => _t(
    'Çiziqli funksiya: f(x) = 2x + 3',
    'Линейная функция: f(x) = 2x + 3',
    'Linear function: f(x) = 2x + 3',
  );
  String get tourSlide3XpChip => '+25 XP';

  // --- Auth ---
  String get authTagline => _t(
    'AI yordamida şaxsiylaştirilgan ta’lim',
    'Персонализированное обучение с AI',
    'AI-personalized learning',
  );
  String get authHeroHeadline1 =>
      _t('Kelajagingni', 'Создавай будущее', 'Shape your future');
  String get authHeroHeadline2 =>
      _t('bilim bilan yarat!', 'вместе со знаниями!', 'with knowledge!');
  String get authHeroSubtitle => _t(
    'Şaxsiy ta’lim yölingizni bugun boşlang',
    'Начните персональный путь обучения уже сегодня',
    'Start your personalized learning path today',
  );
  String get loginTitle =>
      _t('Xuş kelibsiz!', 'Добро пожаловать!', 'Welcome back!');
  String get loginSubtitle => _t(
    'Şaxsiy ta’lim yölingizni davom ettiriş uçun tizimga kiring',
    'Войдите, чтобы продолжить персональный путь обучения',
    'Sign in to continue your personalized learning path',
  );
  String get emailLabel => _t('Email manzilingiz', 'Ваш email', 'Your email');
  String get emailHint =>
      _t('nomingiz@misol.uz', 'nomingiz@misol.uz', 'you@example.com');
  String get passwordLabel => _t('Parol', 'Пароль', 'Password');
  String get passwordPlaceholder => '••••••••';
  String get passwordShowTooltip =>
      _t('Parolni körsatiş', 'Показать пароль', 'Show password');
  String get passwordHideTooltip =>
      _t('Parolni yaşiriş', 'Скрыть пароль', 'Hide password');
  String get orDivider => _t('yoki', 'или', 'or');
  String get continueWithGoogle => _t(
    'Google orqali davom etiş',
    'Продолжить через Google',
    'Continue with Google',
  );
  String get googleSignInFailed => _t(
    'Google orqali kirib bölmadi. Qayta urinib köring.',
    'Не удалось войти через Google. Попробуйте снова.',
    'Could not sign in with Google. Please try again.',
  );
  String get completingSignIn =>
      _t('Hisob tekşirilmoqda…', 'Завершаем вход…', 'Completing sign-in…');
  String get legalNoticePrefix => _t(
    'Davom etiş orqali siz',
    'Продолжая, вы принимаете',
    'By continuing, you agree to the',
  );
  String get termsOfService =>
      _t('Foydalaniş şartlari', 'Условия использования', 'Terms of Service');
  String get legalAnd => _t('va', 'и', 'and');
  String get privacyPolicyConsent =>
      _t('Maxfiylik siyosati', 'Политику конфиденциальности', 'Privacy Policy');
  String get legalNoticeSuffix =>
      _t('bilan tanişganingizni tasdiqlaysiz.', '.', '.');
  String get noAccountQuestion =>
      _t('Hisobingiz yöqmi?', 'Нет аккаунта?', "Don't have an account?");
  String get haveAccountQuestion =>
      _t('Hisobingiz bormi?', 'Уже есть аккаунт?', 'Already have an account?');
  String get loginAction => _t('Kiriş', 'Войти', 'Sign in');
  String get demoEnterAction => _t(
    'Namuna hisobi bilan kiriş',
    'Войти с демо-аккаунтом',
    'Continue with demo account',
  );
  String get demoLessonGateTitle => _t(
    'Namuna rejimida birinçi dars oçiq',
    'Первый урок открыт в деморежиме',
    'The first lesson is open in demo mode',
  );
  String get demoLessonGateDescription => _t(
    'Ikkinçi darsdan boşlab davom etiş uçun röyxatdan öting yoki hisobingizga kiring.',
    'Чтобы продолжить со второго урока, зарегистрируйтесь или войдите в аккаунт.',
    'Sign up or sign in to continue from the second lesson onward.',
  );
  String get demoLessonGateRegisterAction =>
      _t('Röyxatdan ötiş', 'Зарегистрироваться', 'Sign up');
  String get demoLessonGateLoginAction => _t('Kiriş', 'Войти', 'Sign in');
  String get registerAction => _t('Röyxatdan ötiş', 'Регистрация', 'Sign up');
  String get registerHeading =>
      _t('Yangi hisob yaratiş', 'Создать новый аккаунт', 'Create a new account');
  String get firstNameLabel => _t('Ism *', 'Имя *', 'First name *');
  String get firstNameHint => _t('Ismingiz', 'Ваше имя', 'Your first name');
  String get registerEmailLabel => _t('Email *', 'Email *', 'Email *');
  String get registerPasswordLabel => _t('Parol *', 'Пароль *', 'Password *');
  String get passwordMin8Hint =>
      _t('Kamida 8 ta belgi', 'Минимум 8 символов', 'At least 8 characters');
  String get passwordMin6Hint => passwordMin8Hint;
  String get confirmPasswordLabel =>
      _t('Parolni tasdiqlang *', 'Подтвердите пароль *', 'Confirm password *');
  String get confirmPasswordHint => _t(
    'Parolni qayta kiriting',
    'Повторите пароль',
    'Re-enter your password',
  );
  String get createAccountAction =>
      _t('Hisob Yaratiş', 'Создать аккаунт', 'Create account');
  String get forgotPassword =>
      _t('Parolni unutdingizmi?', 'Забыли пароль?', 'Forgot password?');
  String get resetPasswordTitle =>
      _t('Parolni tiklaş', 'Восстановление пароля', 'Reset password');
  String get forgotPasswordHeading =>
      _t('Parolni qayta tiklaş', 'Сброс пароля', 'Reset your password');
  String get forgotPasswordSubtitle => _t(
    'Email manzilingizni kiriting — tiklaş havolasini yuboramiz.',
    'Введите ваш email — мы отправим ссылку для восстановления.',
    'Enter your email address and we will send you a reset link.',
  );
  String get sendResetLinkAction =>
      _t('Tiklaş havolasini yuboriş', 'Отправить ссылку', 'Send reset link');
  String get resetLinkSentTitle =>
      _t('Havola yuborildi!', 'Ссылка отправлена!', 'Reset link sent!');
  String resetLinkSentBody(String email) => _t(
    '$email manziliga tiklaş havolasi yuborildi.',
    'Ссылка для восстановления отправлена на $email.',
    'A password reset link was sent to $email.',
  );
  String get backToLoginAction =>
      _t('Kiriş sahifasiga qaytiş', 'Вернуться ко входу', 'Back to sign in');
  String get newPasswordHeading =>
      _t('Yangi parol belgilang', 'Задайте новый пароль', 'Set a new password');
  String get passwordUpdatedHeading =>
      _t('Parol yangilandi', 'Пароль обновлён', 'Password updated');
  String get newPasswordLabel => _t('Yangi parol', 'Новый пароль', 'New password');
  String get repeatPasswordLabel =>
      _t('Parolni takrorlang', 'Повторите пароль', 'Repeat password');
  String get savePasswordAction =>
      _t('Parolni saqlaş', 'Сохранить пароль', 'Save password');
  String get emptyLoginFieldsError => _t(
    'Iltimos, email va parolni töliq kiriting.',
    'Пожалуйста, введите email и пароль полностью.',
    'Please enter both your email and password.',
  );
  String get emptyRegisterFieldsError => _t(
    'Iltimos, barça majburiy maydonlarni töldiring.',
    'Пожалуйста, заполните все обязательные поля.',
    'Please fill in all required fields.',
  );
  String get invalidEmailError => _t(
    'Email manzilini töğri kiriting.',
    'Введите корректный адрес электронной почты.',
    'Enter a valid email address.',
  );
  String get shortPassword8Error => _t(
    'Parol kamida 8 ta belgidan iborat bölişi kerak.',
    'Пароль должен содержать минимум 8 символов.',
    'Password must be at least 8 characters long.',
  );
  String get shortPassword6Error => shortPassword8Error;
  String get passwordMismatchError => _t(
    'Kiritilgan parollar bir-biriga mos kelmadi.',
    'Введённые пароли не совпадают.',
    'The passwords do not match.',
  );
  String get authServiceUnavailable => _t(
    'Hisob xizmatiga ulanib bölmadi. Qayta urinib köring.',
    'Не удалось подключиться к сервису авторизации. Попробуйте снова.',
    'Could not reach the authentication service. Please try again.',
  );
  String get authServiceOfflineShort => _t(
    'Hisob xizmatiga ulanib bölmadi.',
    'Не удалось подключиться к сервису авторизации.',
    'Authentication service is unavailable.',
  );
  String get demoNoRegisterError => _t(
    'Namuna rejimida yangi hisob yaratilmaydi.',
    'В демо-режиме новый аккаунт не создаётся.',
    'Creating a new account is disabled in demo mode.',
  );
  String get demoNoResetError => _t(
    'Namuna rejimida tiklaş xati yuborilmaydi.',
    'В демо-режиме письмо восстановления не отправляется.',
    'Password reset emails are not sent in demo mode.',
  );
  String get registerEmailConfirmNotice => _t(
    'Hisob yaratildi. Emaildagi tasdiqlaş havolasini oçing va tizimga kiring.',
    'Аккаунт создан. Откройте ссылку подтверждения в письме и войдите.',
    'Account created. Open the confirmation link in your email and sign in.',
  );
  String get resetSaveFailedError => _t(
    'Parol saqlanmadi. Havolani yoki aloqani tekşirib, qayta urinib köring.',
    'Не удалось сохранить пароль. Проверьте ссылку или сеть и попробуйте снова.',
    'Could not save password. Check your link or connection and try again.',
  );
  String get signOutFailedError => _t(
    'Sessiyani yakunlab bölmadi. Qayta urinib köring.',
    'Не удалось завершить сессию. Попробуйте ещё раз.',
    'Could not sign out. Please try again.',
  );

  // --- Dashboard & Courses ---
  String get switchSubjectTooltip =>
      _t('Fanni almaştiriş', 'Сменить предмет', 'Switch subject');
  String get profileLoadFailed => _t(
    'Profil ma’lumotlarini yuklab bölmadi.',
    'Не удалось загрузить данные профиля.',
    'Could not load profile data.',
  );
  String get chooseCoursePrompt => _t(
    'Davom etiş uçun mavjud fanlardan birini tanlang.',
    'Выберите один из доступных предметов, чтобы продолжить.',
    'Choose one of the available subjects to continue.',
  );
  String get searchCoursesHint => _t(
    'Dars, kurs yoki mavzu qidiring...',
    'Поиск курса, урока или темы...',
    'Search courses, lessons, or topics...',
  );
  String streakDays(int days) =>
      _t('$days kun', '$days дн.', days == 1 ? '$days day' : '$days days');
  String get defaultLearnerName => _t('Öquvçi', 'Ученик', 'Learner');
  String heroGreeting(String name) => _t(
    'Assalomu alaykum, $name!',
    'Здравствуйте, $name!',
    'Hello, $name!',
  );
  String get heroContinuePrompt => _t(
    'Bugun nimani davom ettiraman?',
    'Что продолжить сегодня?',
    'What will you learn today?',
  );
  String get heroFocusNeedsPlan => _t(
    'Öquv rejangizni tanlang',
    'Выберите план обучения',
    'Choose your study plan',
  );
  String get heroSubtitleNeedsPlan => _t(
    'Fan va darajani tanlang. Keyingi darsni BilimYöl körsatadi.',
    'Выберите предмет и уровень — BilimYöl подскажет следующий урок.',
    'Pick a subject and level — BilimYöl will guide your next lesson.',
  );
  String get heroSubtitleStarter => _t(
    'Boşlanğiç darslar: tuşuntiriş va işlangan misoldan boşlang.',
    'Стартовые уроки: начните с объяснения и разобранного примера.',
    'Starter lessons: begin with clear explanations and worked examples.',
  );
  String get heroSubtitleDefault => _t(
    'Bugungi maqsadni bajaring va bilimingizni yangi bosqiçga olib çiqing.',
    'Выполните цель дня и выведите знания на новый уровень.',
    'Complete today’s goal and take your skills to the next level.',
  );
  String get openFirstLesson =>
      _t('Birinçi darsni oçiş', 'Открыть первый урок', 'Open first lesson');
  String get openRoadmap =>
      _t('Ta’lim yölini oçiş', 'Открыть путь обучения', 'Open learning path');
  String lessonsRatio(int done, int total) =>
      _t('$done/$total dars', '$done/$total ур.', '$done/$total lessons');
  String dailyMinutesLabel(int minutes) =>
      _t('Kunlik $minutes daq', '$minutes мин/день', '$minutes min/day');
  String get streakSubtitle => _t('ketma-ket', 'подряд', 'streak');
  String completedCountLabel(int count) => _t(
    '$count dars',
    '$count ур.',
    count == 1 ? '$count lesson' : '$count lessons',
  );
  String get completedSubtitle => _t('tugallandi', 'завершено', 'completed');
  String get progressLabel => _t('rivojlaniş', 'прогресс', 'progress');
  String get yolchiTutorHeader =>
      _t('Yölçi AI yordamçisi', 'Помощник Yölçi AI', 'Yölçi AI Tutor');
  String get yolchiTutorDesc => _t(
    'Har qanday mavzuda savol bering, tuşuntiriş oling va maşq qiling.',
    'Задавайте вопросы по любой теме, получайте объяснения и практику.',
    'Ask questions on any topic, get clear explanations, and practice.',
  );
  String get openChat => _t('Suhbatni oçiş', 'Открыть чат', 'Open chat');
  String get startLevelBtn =>
      _t('Boşlaş darajasi', 'Уровень старта', 'Starting level');
  String get optionalDiagnosticBtn =>
      _t('Ixtiyoriy diagnostika', 'Диагностика', 'Optional diagnostic');
  String get lessonLoadFailed => _t(
    'Dars yuklanmadi. Qayta urinib köring.',
    'Урок не загрузился. Попробуйте снова.',
    'Could not load the lesson. Please try again.',
  );
  String get continueLearning => _t('Davom etiş', 'Продолжить', 'Continue');
  String get todayGoal => _t('Bugungi maqsad', 'Цель на сегодня', "Today's goal");
  String get myCourses => _t('Mening kurslarim', 'Мои курсы', 'My courses');
  String get tabActive => _t('Aktiv', 'Активные', 'Active');
  String get tabRecommended => _t('Tavsiya', 'Рекомендуем', 'Recommended');
  String get tabAll => _t('Barçasi', 'Все', 'All');
  String get chooseSubject =>
      _t('Fan tanlaş', 'Выбрать предмет', 'Choose subject');
  String get noMatchingCourses => _t(
    'Bu bölimda mos kurs topilmadi',
    'В этом разделе подходящих курсов не найдено',
    'No matching courses found in this section',
  );

  // --- Onboarding & Placement ---
  String get onboardingQuestion => _t(
    'Qayerdan boşlamoqçisiz?',
    'С чего хотите начать?',
    'Where would you like to start?',
  );
  String get startFromZero =>
      _t('Noldan boşlayman', 'Начну с нуля', 'Start from scratch');
  String get startFirstLesson =>
      _t('Birinçi darsni boşlaş', 'Начать первый урок', 'Start first lesson');
  String get diagnosticTitle => _t('Diagnostika', 'Диагностика', 'Diagnostic');
  String get diagnosticResultTitle =>
      _t('Diagnostika natijasi', 'Результат диагностики', 'Diagnostic results');
  String get placementFastTapNotice => _t(
    'Iltimos, keyingi javobni yuborişdan oldin bir lahza kuting.',
    'Пожалуйста, подождите секунду перед отправкой следующего ответа.',
    'Please wait a moment before submitting the next answer.',
  );
  String get nextQuestion =>
      _t('Keyingi Savol', 'Следующий вопрос', 'Next question');
  String get viewResults =>
      _t('Natijalarni Köriş', 'Посмотреть результаты', 'View results');

  // --- Knowledge Map & Roadmap ---
  String get knowledgeMapTitle =>
      _t('Bilim xaritasi', 'Карта знаний', 'Knowledge Map');
  String get startNode => _t('Boşlaş', 'Начать', 'Start');
  String get practiceNode => _t('Maşq qiliş', 'Практиковаться', 'Practice');
  String get repeatNode => _t('Takrorlaş', 'Повторить', 'Review');
  String get lockedNode => _t('Bloklangan', 'Заблокировано', 'Locked');

  // --- Lesson & Sheets ---
  String get lessonLabel => _t('Dars', 'Урок', 'Lesson');
  String get lessonBodyLanguageNotice => _t(
    'Uşbu dars matni özbek tilida taqdim etilgan.',
    'Интерфейс переведён на русский; содержание этого урока пока доступно на узбекском языке.',
    'Interface is in English; this lesson’s content is currently in Uzbek.',
  );
  String get aiTranslationBadge =>
      _t('AI tarjima', 'AI-перевод', 'AI translation');
  String get nextStep => _t('Keyingi qadam', 'Следующий шаг', 'Next step');
  String get checkAnswer => _t('TEKŞIRIŞ', 'Проверить', 'Check');
  String get askYolchiTooltip =>
      _t('Yölçidan söraş', 'Спросить Yölçi', 'Ask Yölçi');
  String get dictionaryTooltip =>
      _t('Söz luğati', 'Словарь', 'Dictionary');
  String get speakerDefault => _t('Ma’ruzachi', 'Диктор', 'Speaker');
  String get audioPlayerLabel =>
      _t('Audio simulyatsiya', 'Аудиосимулятор', 'Audio simulation');
  String get backToRoadmapTooltip => _t(
    'Ta’lim yöliga qaytiş',
    'Вернуться к пути обучения',
    'Back to learning path',
  );
  String get lessonDataMissing => _t(
    'Dars ma’lumotlari yuklanmadi',
    'Данные урока не загрузились',
    'Lesson data could not be loaded',
  );
  String get returnToRoadmap => _t(
    'Yöl xaritasiga qaytiş',
    'Вернуться к карте пути',
    'Return to learning path',
  );
  String get crossCourseLessonError => _t(
    'Uşbu dars boşqa fanga tegişli va körsatilmaydi.\nIltimos, yönalişingizni tanlab qayta urinib köring.',
    'Этот урок относится к другому предмету и не может быть показан.\nПожалуйста, выберите ваш предмет и попробуйте снова.',
    'This lesson belongs to a different subject and cannot be displayed.\nPlease select your subject and try again.',
  );
  String stepOf(int current, int total) =>
      _t('Qadam $current / $total', 'Шаг $current / $total', 'Step $current / $total');
  String get lessonFinish => _t('Yakunlaş', 'Завершить', 'Finish');
  String get interactiveQuestionBadge =>
      _t('Interaktiv Savol', 'Интерактивный вопрос', 'Interactive question');
  String get correctOptionBadge =>
      _t('töğri javob', 'верный ответ', 'correct answer');
  String get yourChoiceBadge =>
      _t('siz tanladingiz', 'ваш выбор', 'your choice');
  String get selectedBadge => _t('tanlangan ✓', 'выбрано ✓', 'selected ✓');
  String youSelected(String option) =>
      _t('Siz tanladingiz: $option', 'Вы выбрали: $option', 'You selected: $option');
  String correctAnswerIs(String option) => _t(
    'Töğri javob: $option',
    'Правильный ответ: $option',
    'Correct answer: $option',
  );
  String get correctAnswerToast =>
      _t('Töğri javob!', 'Правильный ответ!', 'Correct answer!');
  String get lessonCompletedToast => _t(
    'Töğri javob! Dars muvaffaqiyatli yakunlandi.',
    'Правильный ответ! Урок успешно завершён.',
    'Correct answer! Lesson completed successfully.',
  );
  String get nextStepHint =>
      _t('Endi nima qiliş kerak?', 'Что делать дальше?', 'What to do next?');
  String get nextStepWrongGuidance => _t(
    'Xatoni Yölçi AI bilan tahlil qiling yoki mavzuni mustahkamlang.',
    'Разберите ошибку с Yölçi AI или закрепите тему.',
    'Review the mistake with Yölçi AI or reinforce the topic.',
  );
  String get yolchiAnalysisBtn =>
      _t('Yölçi AI tahlili', 'Разбор Yölçi AI', 'Yölçi AI review');
  String get reinforceTopicBtn =>
      _t('Mavzuni mustahkamlaş', 'Закрепить тему', 'Reinforce topic');
  String get retryWithNewVariant => _t(
    'Yangi misol bilan qayta uriniş',
    'Попробовать с новым заданием',
    'Try a new example',
  );
  String get preparingVariant => _t(
    'Yangi topşiriq tayyorlanmoqda…',
    'Подготавливаем новое задание…',
    'Preparing a new question…',
  );
  String get yolchiNextExampleHint => _t(
    'Endi şu qoidani boşqa misolda sinab köramiz.',
    'Теперь проверим это правило на другом примере.',
    'Now let’s test this rule on another example.',
  );
  String get variantExhaustedNotice => _t(
    'Bu mavzu böyiça yangi topşiriq tayyorlanmoqda. Yölçi tuşuntirişini körib çiqing va birozdan söng qayta urinib köring.',
    'По этой теме готовится новое задание. Изучите объяснение Yölçi и повторите попытку чуть позже.',
    'A new practice item is being prepared for this topic. Review Yölçi’s explanation and try again shortly.',
  );
  String get recheckVariant =>
      _t('Qayta tekşiriş', 'Проверить снова', 'Check again');
  String get getNewVariant =>
      _t('Yangi variant oliş', 'Получить новый вариант', 'Get new variant');
  String get needsVariantDescription => _t(
    'Oldingi savolda xato qayd etilgan. Davom etiş uçun yangi topşiriq variantini oling.',
    'В предыдущем задании была ошибка. Получите новый вариант задания, чтобы продолжить.',
    'Your previous attempt was incorrect. Get a new question variant to continue.',
  );
  String get variantError => _t(
    'Yangi topşiriqni yuklab bölmadi. Qayta urinib köring.',
    'Не удалось загрузить новое задание. Повторите попытку.',
    'Could not load a new question. Please try again.',
  );
  String get interactiveGraphTitle => _t(
    'Interaktiv grafik',
    'Интерактивный график',
    'Interactive graph',
  );
  String get yolchiMistakeAnalysisTitle => _t(
    'Yölçi bilan xato tahlili',
    'Разбор ошибки с Yölçi',
    'Mistake review with Yölçi',
  );
  String get yolchiAnalyzingLabel => _t(
    'Yölçi javobni tahlil qilmoqda',
    'Yölçi анализирует ответ',
    'Yölçi is analyzing your answer',
  );
  String get yolchiReadyExplanation =>
      _t('Tayyor izoh', 'Готовое объяснение', 'Prepared explanation');
  String get yolchiAiExplanation =>
      _t('Yölçi AI izohi', 'Объяснение Yölçi AI', 'Yölçi AI explanation');
  String get yolchiExplanationLoadFailed => _t(
    'Yölçi izohini yuklab bölmadi.',
    'Не удалось загрузить объяснение Yölçi.',
    'Could not load Yölçi’s explanation.',
  );
  String get backToLesson =>
      _t('Darsga qaytiş', 'Вернуться к уроку', 'Back to lesson');
  String get dictionaryTitle =>
      _t('Inglizça söz luğati', 'Словарь английских слов', 'English dictionary');
  String get dictionaryCloseTooltip =>
      _t('Luğatni yopiş', 'Закрыть словарь', 'Close dictionary');
  String get dictionarySubtitle => _t(
    'Inglizça ta’rif, talaffuz va misolni toping.',
    'Найдите определение, произношение и пример на английском.',
    'Look up English definitions, pronunciation, and examples.',
  );
  String get dictionaryWordLabel =>
      _t('Inglizça söz', 'Английское слово', 'English word');
  String get dictionaryWordHint => 'hello';
  String get dictionarySearchAction =>
      _t('Sözni izlaş', 'Найти слово', 'Look up word');
  String get dictionarySearching =>
      _t('Izlanmoqda…', 'Поиск…', 'Searching…');
  String get dictionaryInvalidWord => _t(
    'Bitta inglizça söz kiriting. Masalan: hello.',
    'Введите одно английское слово. Например: hello.',
    'Enter a single English word, for example: hello.',
  );
  String get dictionaryNotFound => _t(
    'Bu söz uçun ta’rif topilmadi.',
    'Определение для этого слова не найдено.',
    'No definition found for this word.',
  );
  String get dictionaryServerError => _t(
    'Luğat hozir javob bermayapti. Qayta urinib köring.',
    'Словарь временно не отвечает. Попробуйте ещё раз.',
    'The dictionary service is temporarily unavailable. Please try again.',
  );
  String get dictionaryNetworkError => _t(
    'Luğatga ulanib bölmadi. Internetni tekşirib, qayta urinib köring.',
    'Не удалось подключиться к словарю. Проверьте сеть и попробуйте снова.',
    'Could not connect to the dictionary. Check your connection and try again.',
  );
  String get dictionarySourceFooter => _t(
    'Manba: Free Dictionary API',
    'Источник: Free Dictionary API',
    'Source: Free Dictionary API',
  );
  String get reinforcementBadge => _t(
    'Mustahkamlaş Maşqi',
    'Задание на закрепление',
    'Reinforcement practice',
  );
  String get xpRewardBadge => _t('XP mukofoti', 'Награда XP', 'XP reward');
  String get reinforcementSubtitle => _t(
    'Bilimingizni amalda sinab köring',
    'Проверьте знания на практике',
    'Put your knowledge into practice',
  );
  String get checkAnswerBtn =>
      _t('Javobni Tekşiriş', 'Проверить ответ', 'Check answer');
  String get reinforcementSaveFailed => _t(
    'Natijani saqlab bölmadi. Internetni tekşirib, qayta urinib köring.',
    'Не удалось сохранить результат. Проверьте сеть и попробуйте снова.',
    'Could not save your result. Check your connection and try again.',
  );
  String get reinforcementLoadFailed => _t(
    'Natijani olişning imkoni bölmadi. Qayta urinib köring.',
    'Не удалось получить результат. Попробуйте ещё раз.',
    'Could not retrieve the result. Please try again.',
  );
  String get greatResultTitle =>
      _t('Ajoyib Natija!', 'Отличный результат!', 'Great result!');
  String get reinforcementSuccessBody => _t(
    'Tuşunça muvaffaqiyatli özlaştirildi va bilim bali oşdi.',
    'Тема успешно усвоена, а уровень знания повысился.',
    'Concept mastered successfully and your skill score increased.',
  );
  String get oldScoreLabel => _t('Eski Bal', 'Было', 'Previous score');
  String get newScoreLabel => _t('Yangi Bal', 'Стало', 'New score');
  String xpAddedBadge(int xp) => _t(
    '+$xp XP mukofoti qöşildi!',
    '+$xp XP начислено!',
    '+$xp XP awarded!',
  );
  String get nextTopicUnlockedMsg => _t(
    'Navbatdagi mavzu yöl xaritasida blokdan oçildi!',
    'Следующая тема открыта на вашем пути обучения!',
    'The next topic is now unlocked on your learning path!',
  );
  String get goToDashboardBtn =>
      _t('Daşboardga Ötiş', 'На главную', 'Go to dashboard');
  String pageNotFound(String uri) =>
      _t('Sahifa topilmadi: $uri', 'Страница не найдена: $uri', 'Page not found: $uri');
  String get goHomeBtn =>
      _t('Boş sahifaga qaytiş', 'На главную', 'Go home');

  // --- AI Tutor & Progress ---
  String get aiTutorSubtitle => _t(
    'Şaxsiy öquv yordamçingiz',
    'Ваш персональный AI-наставник',
    'Your personal AI tutor',
  );
  String get progressOverview =>
      _t('Öquv körsatkiçlari', 'Показатели обучения', 'Learning overview');

  // --- Profile & Settings ---
  String get myProfile => _t('Profilim', 'Мой профиль', 'My Profile');
  String get profilePersonal =>
      _t('Şaxsiy ma’lumotlar', 'Личные данные', 'Personal details');
  String get profileAccount =>
      _t('Hisob sozlamalari', 'Настройки аккаунта', 'Account settings');
  String get profileLearning => _t('Örganiş', 'Обучение', 'Learning');
  String get profileLevel =>
      _t('Joriy daraja', 'Текущий уровень', 'Current level');
  String get profileNotSet => _t('Belgilanmagan', 'Не указано', 'Not set');
  String get profileFirstName => _t('Ism', 'Имя', 'First name');
  String get profileLastName => _t('Familiya', 'Фамилия', 'Last name');
  String get profileUsername =>
      _t('Foydalanuvçi nomi', 'Имя пользователя', 'Username');
  String get profileUsernameHint => _t(
    'Röyxatdan ötganda avtomatik yaratiladi. 3–24 ta kiçik lotin harfi, raqam yoki _ bilan özgartiriş mumkin.',
    'Создаётся автоматически при регистрации. Можно изменить: 3–24 строчные латинские буквы, цифры или _.',
    'Generated automatically at sign-up. You can change it using 3–24 lowercase letters, digits, or _.',
  );
  String get profileUsernameInvalid => _t(
    'Foydalanuvçi nomi 3–24 ta kiçik lotin harfi, raqam yoki _ dan iborat bölişi kerak.',
    'Имя пользователя должно содержать 3–24 строчные латинские буквы, цифры или _.',
    'Username must be 3–24 lowercase letters, digits, or _.',
  );
  String get profileUsernameRequired => _t(
    'Foydalanuvçi nomi majburiy: uni böş qoldirib bölmaydi.',
    'Имя пользователя обязательно и не может быть пустым.',
    'Username is required and cannot be empty.',
  );
  String get profileUsernameReserved => _t(
    'Bu foydalanuvçi nomi tizim uçun band qilingan. Boşqasini tanlang.',
    'Это имя пользователя зарезервировано системой. Выберите другое.',
    'This username is reserved. Please choose another one.',
  );
  String get profileUsernameTaken => _t(
    'Bu foydalanuvçi nomi band.',
    'Это имя пользователя уже занято.',
    'This username is already taken.',
  );
  String get profileUsernameChecking =>
      _t('Tekşirilmoqda…', 'Проверяем…', 'Checking…');
  String get profileUsernameAvailable => _t(
    'Bu foydalanuvçi nomi böş.',
    'Имя пользователя свободно.',
    'This username is available.',
  );
  String get profileEdit =>
      _t('Ma’lumotlarni tahrirlaş', 'Изменить данные', 'Edit details');
  String get profileSaved =>
      _t('Ma’lumotlar saqlandi.', 'Данные сохранены.', 'Details saved.');
  String get profileSaveFailed => _t(
    'Ma’lumotlarni saqlab bölmadi. Qayta urinib köring.',
    'Не удалось сохранить данные. Попробуйте ещё раз.',
    'Could not save details. Please try again.',
  );
  String get profileSecurity => _t('Xavfsizlik', 'Безопасность', 'Security');
  String get profileResetPassword =>
      _t('Parolni özgartiriş', 'Изменить пароль', 'Change password');
  String get profileDevices => _t('Qurilmalar', 'Устройства', 'Devices');
  String get profileSupportCenter =>
      _t('Yordam va Support', 'Центр поддержки', 'Help & Support');
  String get profileDevicesSubtitle => _t(
    'Hisobingizga kirilgan barça qurilmalar va faol sessiyalar röyxati.',
    'Все устройства и активные сеансы, с которых выполнен вход в ваш аккаунт.',
    'All devices and active sessions signed in to your account.',
  );
  String get profileDevicesLoadFailed => _t(
    'Qurilmalar röyxatini yuklab bölmadi.',
    'Не удалось загрузить список устройств.',
    'Could not load the devices list.',
  );
  String get profileDevicesEmpty => _t(
    'Faol sessiya topilmadi',
    'Активные сеансы не найдены',
    'No active sessions found',
  );
  String get profileDevicesCurrent =>
      _t('Şu qurilma', 'Это устройство', 'This device');
  String get profileDevicesSignedInAt =>
      _t('Kirgan vaqti', 'Время входа', 'Signed in');
  String get profileDevicesLastActive =>
      _t('Oxirgi faollik', 'Последняя активность', 'Last active');
  String get profileDevicesSignOut => _t('Çiqariş', 'Завершить', 'Sign out');
  String get profileDevicesSignOutTitle =>
      _t('Qurilmani çiqariş', 'Завершить сеанс', 'Sign out device');
  String get profileDevicesSignOutConfirm => _t(
    'Uşbu qurilmani hisobdan çiqarasizmi?',
    'Завершить сеанс на этом устройстве?',
    'Sign out this device from your account?',
  );
  String get profileDevicesSignOutFailed => _t(
    'Qurilmani çiqarib bölmadi. Qayta urinib köring.',
    'Не удалось завершить сеанс. Повторите попытку.',
    'Could not sign out the device. Please try again.',
  );
  String get profileDevicesDisconnectNote => _t(
    'Çiqarilgan qurilma 1 soat içida butunlay uziladi.',
    'Отключённое устройство полностью потеряет доступ в течение 1 часа.',
    'A signed-out device loses access completely within 1 hour.',
  );
  String get profileDevicesJustNow =>
      _t('hozirgina', 'только что', 'just now');
  String profileDevicesMinutesAgo(int count) =>
      _t('$count daqiqa oldin', '$count мин назад', '$count min ago');
  String profileDevicesHoursAgo(int count) =>
      _t('$count soat oldin', '$count ч назад', '$count hr ago');
  String profileDevicesDaysAgo(int count) =>
      _t('$count kun oldin', '$count дн назад', count == 1 ? '$count day ago' : '$count days ago');
  String profileResetLinkPrompt(String email) => _t(
    'Parolni özgartiriş havolasini $email manziliga yuboramiz.',
    'Отправим ссылку для смены пароля на $email.',
    'We will send a password change link to $email.',
  );
  String get profileViewProgress =>
      _t('Batafsil natijalar', 'Подробнее о прогрессе', 'Detailed progress');
  String get learningSettings =>
      _t('Öquv sozlamalari', 'Настройки обучения', 'Learning settings');
  String get languageLabel =>
      _t('Ilova tili', 'Язык приложения', 'App language');
  String get languageUz => 'Özbekça';
  String get languageRu => 'Русский';
  String get languageEn => 'English';
  String get themeLabel => _t('Mavzu', 'Тема', 'Theme');
  String get themeSystem => _t('Tizim', 'Системная', 'System');
  String get themeLight => _t('Yoruğ', 'Светлая', 'Light');
  String get themeDark => _t('Qoronği', 'Тёмная', 'Dark');
  String get logout => _t('Hisobdan çiqiş', 'Выйти', 'Sign out');
  String get deleteAccountAction =>
      _t('Hisobni öçiriş', 'Удалить аккаунт', 'Delete account');
  String get deleteAccountTitle => _t(
    'Hisobni butunlay öçiriş',
    'Удалить аккаунт навсегда',
    'Permanently delete account',
  );
  String get deleteAccountWarning => _t(
    'Bu amal qaytarib bölmaydi. Hisobingiz, profil ma’lumotlaringiz, dars natijalaringiz, flashcard SRS tarixingiz va faol sessiyalaringiz butunlay öçiriladi.',
    'Это действие необратимо. Ваш аккаунт, профиль, учебный прогресс, история карточек SRS и активные сеансы будут удалены навсегда.',
    'This action cannot be undone. Your account, profile details, lesson progress, flashcard SRS history, and active sessions will be permanently deleted.',
  );
  String get deleteAccountCheckbox => _t(
    'Hisobim va barça öquv ma’lumotlarim qaytarib bölmas darajada öçirilişini tuşunaman.',
    'Я понимаю, что аккаунт и все учебные данные будут удалены без возможности восстановления.',
    'I understand that my account and all learning data will be permanently deleted.',
  );
  String get deleteAccountConfirmAction => _t(
    'Hisobni butunlay öçiriş',
    'Удалить аккаунт навсегда',
    'Delete account permanently',
  );
  String get deleteAccountFailed => _t(
    'Hisobni öçirib bölmadi. Qayta urinib köring yoki Yordam markaziga murojaat qiling.',
    'Не удалось удалить аккаунт. Повторите попытку или обратитесь в Центр поддержки.',
    'Could not delete account. Please try again or contact Help & Support.',
  );
  String get deleteAccountLastSuperAdmin => _t(
    'Yagona Super Admin hisobini öçirib bölmaydi. Avval boşqa Super Admin tayinlang.',
    'Нельзя удалить единственного Super Admin. Сначала назначьте другого Super Admin.',
    'Cannot delete the only Super Admin account. Assign another Super Admin first.',
  );
  String get notificationsLabel =>
      _t('Bildirişnomalar', 'Уведомления', 'Notifications');
  String get accountReminder =>
      _t('Kunlik öquv eslatmasi', 'Ежедневное напоминание', 'Daily study reminder');
  String get accountReminderTime => _t(
    'Maqsad bajarilmasa, Toshkent vaqti bilan 19:00 da eslatamiz.',
    'Если цель не выполнена, напомним в 19:00 по Ташкенту.',
    'If your goal is not met, we will remind you at 19:00 Tashkent time.',
  );
  String get deviceNotifications => _t(
    'Şu qurilmada körsatiş',
    'Показывать на этом устройстве',
    'Show on this device',
  );
  String get notificationTest => _t(
    'Sinov bildirişnomasini yuboriş',
    'Отправить тестовое уведомление',
    'Send test notification',
  );
  String get notificationTestSent => _t(
    'Sinov bildirişnomasi yuborildi.',
    'Тестовое уведомление отправлено.',
    'Test notification sent.',
  );
  String get notificationUnavailable => _t(
    'Bu ilova nusxasida qurilma bildirişnomalari sozlanmagan.',
    'В этой сборке уведомления на устройстве не настроены.',
    'Device notifications are not configured in this build.',
  );
  String get notificationPermissionDenied => _t(
    'Bildirişnomalarga telefon sozlamalarida ruxsat bering.',
    'Разрешите уведомления в настройках телефона.',
    'Allow notifications in your phone settings.',
  );
  String get notificationRequestFailed => _t(
    'Bildirişnoma amali bajarilmadi. Qayta urinib köring.',
    'Не удалось выполнить действие. Попробуйте ещё раз.',
    'Notification request failed. Please try again.',
  );
  String notificationsUnreadTooltip(int count) => count > 0
      ? _t(
          'Bildirişnomalar ($count ta öqilmagan)',
          'Уведомления (непрочитанных: $count)',
          'Notifications ($count unread)',
        )
      : notificationsLabel;
  String notificationsNewCount(int count) =>
      _t('$count yangi', 'Новых: $count', '$count new');
  String get notificationsMarkAllRead => _t(
    'Barçasini öqilgan deb belgilaş',
    'Отметить все как прочитанные',
    'Mark all as read',
  );
  String get notificationsEmptyTitle => _t(
    'Hozirça bildirişnomalar yöq',
    'Пока уведомлений нет',
    'No notifications yet',
  );
  String get notificationsEmptySubtitle => _t(
    'Yangi e’lon va kurs yangiliklari şu yerda körinadi.',
    'Здесь появятся новые объявления и обновления курсов.',
    'New announcements and course updates will appear here.',
  );
  String get notificationsLoadError => _t(
    'Bildirişnomalarni yuklab bölmadi. Qayta urinib köring.',
    'Не удалось загрузить уведомления. Попробуйте ещё раз.',
    'Could not load notifications. Please try again.',
  );
  String get notificationsUnreadLabel =>
      _t('Öqilmagan', 'Непрочитано', 'Unread');
  String get notificationKindNews => _t('Yangilik', 'Новость', 'News');
  String get notificationKindAnnouncement =>
      _t('Muhim e’lon', 'Важное объявление', 'Announcement');
  String get notificationKindCourseUpdate =>
      _t('Dars va kurs yangilanişi', 'Обновление курсов', 'Course update');
  String get notificationKindSystem =>
      _t('Tizim xabari', 'Системное сообщение', 'System message');
  String get notificationKindWarning =>
      _t('Ogohlantiriş', 'Предупреждение', 'Warning');
  String get notificationKindSupportReply =>
      _t('Yordam javobi', 'Ответ поддержки', 'Support reply');
  String get notificationOpenTicket =>
      _t('Murojaatni oçiş →', 'Открыть обращение →', 'Open ticket →');
  String get timeJustNow => _t('hozirgina', 'только что', 'just now');
  String timeMinutesAgo(int minutes) =>
      _t('$minutes daqiqa oldin', '$minutes мин назад', '$minutes min ago');
  String timeHoursAgo(int hours) =>
      _t('$hours soat oldin', '$hours ч назад', '$hours hr ago');
  String timeDaysAgo(int days) =>
      _t('$days kun oldin', '$days дн. назад', days == 1 ? '$days day ago' : '$days days ago');
  String shortDateWithYear(int day, int month, int year) {
    const uzMonths = [
      'yan',
      'fev',
      'mar',
      'apr',
      'may',
      'iyn',
      'iyl',
      'avg',
      'sen',
      'okt',
      'noy',
      'dek',
    ];
    const ruMonths = [
      'янв',
      'фев',
      'мар',
      'апр',
      'мая',
      'июн',
      'июл',
      'авг',
      'сен',
      'окт',
      'ноя',
      'дек',
    ];
    const enMonths = [
      'Jan',
      'Feb',
      'Mar',
      'Apr',
      'May',
      'Jun',
      'Jul',
      'Aug',
      'Sep',
      'Oct',
      'Nov',
      'Dec',
    ];
    final idx = (month - 1).clamp(0, 11);
    if (isRu) return '$day ${ruMonths[idx]} $year';
    if (isEn) return '${enMonths[idx]} $day, $year';
    return '$day-${uzMonths[idx]}, $year';
  }

  String get profileBadgeDemo => _t('Namuna', 'Демо', 'Demo');
  String get profileBadgeStudent => _t('Öquvçi', 'Ученик', 'Learner');
  String get profileDemoAccount =>
      _t('Namuna hisobi', 'Демо-аккаунт', 'Demo account');
  String get profileNoEmail =>
      _t('Elektron poçta körsatilmagan', 'Email не указан', 'No email provided');
  String get statXpLabel => _t('Tajriba', 'Опыт', 'XP');
  String get statStreakLabel => _t('Ketma-ket', 'Подряд', 'Streak');
  String get statSubjectLabel =>
      _t('Joriy fan', 'Текущий предмет', 'Current subject');
  String get editNameAction =>
      _t('Ismni tahrirlaş', 'Изменить имя', 'Edit name');
  String get editNameDialogTitle =>
      _t('Ismni tahrirlaş', 'Изменить имя', 'Edit name');
  String get editNameFieldLabel => _t('Ismingiz', 'Ваше имя', 'Your name');
  String get editNameEmptyError => _t(
    'Iltimos, ismingizni kiriting.',
    'Пожалуйста, введите имя.',
    'Please enter your name.',
  );
  String get editNameSaved =>
      _t('Ism yangilandi.', 'Имя обновлено.', 'Name updated.');
  String get editNameFailed => _t(
    'Ismni saqlab bölmadi. Qayta urinib köring.',
    'Не удалось сохранить имя. Попробуйте ещё раз.',
    'Could not save name. Please try again.',
  );
  String get switchSubjectAction =>
      _t('Fanni özgartiriş', 'Сменить предмет', 'Switch subject');
  String get adjustStartLevelAction => _t(
    'Boşlaş darajasini sozlaş',
    'Настроить уровень старта',
    'Adjust starting level',
  );
  String get demoResetAction => _t(
    'Namuna natijalarini tiklaş',
    'Сбросить демо-результаты',
    'Reset demo progress',
  );

  // --- Catalog (/courses) ---
  String get coursesCatalogPill =>
      _t('Fanlar katalogi', 'Каталог предметов', 'Subject catalog');
  String get coursesHeading =>
      _t('Örganmoqçi bölgan', 'Выберите направление', 'Choose a subject');
  String get coursesHighlight =>
      _t('faningizni tanlang', 'для обучения', 'to learn');
  String get coursesSubtitle => _t(
    'Yönalişni tanlang — BilimYöl sizga mos boşlanğiç dars yoki diagnostikani oçadi.',
    'Выберите предмет — BilimYöl откроет стартовый урок или диагностику под ваш уровень.',
    'Pick a subject — BilimYöl will open a starter lesson or diagnostic tailored to your level.',
  );
  String subjectBadgeLabel(SubjectType subject) => switch (subject) {
    SubjectType.mathematics => _t('Aniq fanlar', 'Точные науки', 'Exact sciences'),
    SubjectType.english => _t('Xorijiy til', 'Иностранный язык', 'Foreign language'),
    SubjectType.it => _t(
      'Kompyuter savodxonligi',
      'Компьютерная грамотность',
      'Computer Literacy',
    ),
    SubjectType.logic => _t('Tafakkur', 'Логика и мышление', 'Reasoning & Logic'),
    SubjectType.physics => _t(
      'Tabiiy va aniq fanlar',
      'Физика и естествознание',
      'Natural & exact sciences',
    ),
    SubjectType.turkish => _t('Xorijiy til', 'Иностранный язык', 'Foreign language'),
  };
  String get entryPhysics => _t(
    'Fizik hodisalarni virtual laboratoriyalar, grafiklar va Milliy sertifikat A+ masalalari orqali bosqiçma-bosqiç özlaştiriş.',
    'Освоение физики от базовых явлений и виртуальных лабораторий до задач уровня A+ Национального сертификата.',
    'Master physics step by step through virtual labs, live graphs, and National Certificate A+ problems.',
  );
  String get entryTurkish => _t(
    'Turk tilini A1 dan C2 gacha jonli dialoglar, audio shadowing, qöşimça vizualizatori va TYS B2–C1 maşqlari bilan örganiş.',
    'Изучение турецкого от A1 до C2 через живые диалоги, аудио-шадоуинг, визуализатор аффиксов и подготовку к TYS B2–C1.',
    'Learn Turkish from A1 to C2 with dialogues, audio shadowing, suffix visualizer, and TYS B2–C1 exam prep.',
  );
  String localizedCourseTitle(Course course) {
    if (isRu) {
      return switch (course.id) {
        'course_math_01' => 'Математика',
        'course_eng_01' => 'Английский язык',
        'course_computer_literacy_01' => 'Компьютерная грамотность',
        'course_logic' => 'Логика',
        'course_physics_01' => 'Физика',
        'course_turkish_01' => 'Турецкий язык',
        _ => (course.titleRu != null && course.titleRu!.trim().isNotEmpty)
            ? course.titleRu!
            : course.title,
      };
    }
    if (isEn) {
      return switch (course.id) {
        'course_math_01' => 'Mathematics',
        'course_eng_01' => 'English',
        'course_computer_literacy_01' => 'Computer Literacy',
        'course_logic' => 'Logic',
        'course_physics_01' => 'Physics',
        'course_turkish_01' => 'Turkish',
        _ => course.title,
      };
    }
    return course.title;
  }

  String localizedCourseDescription(Course course) {
    if (isRu) {
      return switch (course.id) {
        'course_math_01' =>
          'Алгебра, уравнения, функции и логическое мышление на понятных примерах.',
        'course_eng_01' =>
          'Грамматика, словарный запас и разговорная практика для повседневного общения.',
        'course_computer_literacy_01' =>
          'Изучите с нуля Windows, файлы, интернет, офисные программы и цифровую безопасность на практике.',
        'course_logic' =>
          'Закономерности, рассуждения, дедукция и тренировка аналитического мышления.',
        'course_physics_01' =>
          'Полный интерактивный курс физики с нуля до уровня A+ Национального сертификата с виртуальными лабораториями и графиками.',
        'course_turkish_01' =>
          'Турецкий с нуля до C2 и TYS B2–C1: живая речь, аудио, визуальный словарь и аффиксы.',
        _ =>
          (course.descriptionRu != null &&
              course.descriptionRu!.trim().isNotEmpty)
          ? course.descriptionRu!
          : course.description,
      };
    }
    if (isEn) {
      return switch (course.id) {
        'course_math_01' =>
          'Algebra, equations, functions, and mathematical reasoning through clear examples.',
        'course_eng_01' =>
          'Grammar, vocabulary, listening, and reading practice from CEFR A1 to C2.',
        'course_computer_literacy_01' =>
          'Learn Windows, files, the internet, office apps, and digital safety through hands-on practice.',
        'course_logic' =>
          'Patterns, arguments, deduction, and analytical reasoning across six practical stages.',
        'course_physics_01' =>
          'Interactive physics from zero to National Certificate A+ with virtual labs, graphs, and exam problems.',
        'course_turkish_01' =>
          'Turkish from A1 to C2 and TYS B2–C1: dialogues, audio shadowing, visual vocabulary, and suffixes.',
        _ => course.description,
      };
    }
    return course.description;
  }

  String get selectedBadgeLabel => _t('Tanlangan', 'Выбран', 'Selected');
  String lessonsXpMeta(int done, int total, int xp) => _t(
    '$done / $total dars · +$xp XP',
    '$done / $total ур. · +$xp XP',
    '$done / $total lessons · +$xp XP',
  );
  String get coursesEmptyTitle => _t(
    'Hozirça fanlar topilmadi.',
    'Предметы пока не найдены.',
    'No subjects found yet.',
  );
  String get courseLoadError => _t(
    'Kurslarni yuklab bölmadi. Qayta urinib köring.',
    'Не удалось загрузить предметы. Попробуйте ещё раз.',
    'Could not load subjects. Please try again.',
  );
  String get courseSelectError => _t(
    'Kursni tanlab bölmadi. Qayta urinib köring.',
    'Не удалось выбрать предмет. Попробуйте ещё раз.',
    'Could not select subject. Please try again.',
  );

  // --- Onboarding (/onboarding) ---
  String get studyPlanTitle =>
      _t('Örganiş rejasi', 'План обучения', 'Study plan');
  String get onboardingSubtitle => _t(
    'Darajangiz va kunlik vaqtingizni belgilang — BilimYöl darslarni moslaştiradi.',
    'Укажите уровень и ежедневное время — BilimYöl подберёт темп обучения.',
    'Set your level and daily study time — BilimYöl will adapt your pace.',
  );
  String get levelBeginnerDesc => _t(
    'Asosiy tuşunçalar va misollar bilan bosqiçma-bosqiç kiriş.',
    'Пошаговое введение в базовые понятия с наглядными примерами.',
    'Step-by-step introduction to core concepts with clear examples.',
  );
  String get levelIntermediateTitle =>
      _t('Asoslarini bilaman', 'Знаю основы', 'I know the basics');
  String get levelIntermediateDesc => _t(
    'Qisqa diagnostika orqali bilimingizdagi böşliqlarni aniqlaymiz.',
    'Короткая диагностика выявит пробелы и подскажет нужные темы.',
    'A short diagnostic identifies gaps and highlights the right topics.',
  );
  String get levelAdvancedTitle => _t(
    'Çuqurroq maşq qilmoqçiman',
    'Хочу углублённую практику',
    'I want deeper practice',
  );
  String get levelAdvancedDesc => _t(
    'Yuqori darajali masalalar va tezlaştirilgan takrorlaş rejimi.',
    'Задачи повышенной сложности и ускоренное повторение.',
    'Challenging problems and accelerated review.',
  );
  String get levelPillBeginner =>
      _t('Boşlanğiç', 'Начальный', 'Beginner');
  String get levelPillIntermediate =>
      _t('Örta', 'Средний', 'Intermediate');
  String get levelPillAdvanced =>
      _t('Yuqori', 'Продвинутый', 'Advanced');
  String get entryStart => _t(
    'Birinçi qadamingizni tanlang',
    'С чего начнём?',
    'Choose your first step',
  );
  String get entryIntro => _t(
    'Avval qanday boşlaşni, söng darslarda nimaga köproq vaqt ajratişni tanlang.',
    'Выберите первый шаг и решите, чему уделять больше времени на занятиях.',
    'Pick how to start, then choose what to focus on during your sessions.',
  );
  String get entryGuided =>
      _t('Dars bilan boşlaş', 'Начать с урока', 'Start with a lesson');
  String get entryGuidedHint => _t(
    'Misol va maşqlar bilan ketma-ket örganing.',
    'Разбирайте примеры и выполняйте задания по порядку.',
    'Learn step by step with examples and guided exercises.',
  );
  String get entryMap =>
      _t('Mavzuni özim tanlayman', 'Выбрать тему', 'Choose a topic myself');
  String get entryMapHint => _t(
    'Kurs xaritasidan oçiq mavzuni tanlang.',
    'Откройте карту курса и выберите доступную тему.',
    'Open the course map and pick an available topic.',
  );
  String get entryDiagnostic =>
      _t('Bilimimni tekşiraman', 'Проверить знания', 'Check my level');
  String get entryDiagnosticHint => _t(
    'Qisqa savollarga javob berib, mos mavzuni toping.',
    'Ответьте на вопросы, чтобы подобрать подходящую тему.',
    'Answer a few questions to find your best starting topic.',
  );
  String get entryTestFirst => _t(
    'Avval bilimni tekşiramiz',
    'Сначала проверим знания',
    'Let’s check your knowledge first',
  );
  String get entryTestExplain => _t(
    'Javoblaringizdan söng qaysi mavzudan davom etiş körinadi. Darslar rejasi natijaga qarab yangilanadi.',
    'После ответов вы увидите, с какой темы продолжить. План уроков обновится по результатам.',
    'After answering, you’ll see which topic to continue from, and your lesson plan will update automatically.',
  );
  String get entryTestAction =>
      _t('Tekşiruvni boşlaş', 'Начать проверку', 'Start diagnostic');
  String get sharedPlanTiming => _t(
    'Maqsad va kunlik vaqt barça fanlar uçun saqlanadi.',
    'Цель и время в день сохраняются для всех предметов.',
    'Your goal and daily study time are shared across all subjects.',
  );
  String get entryGoal => _t(
    'Rejada nimaga urğu beraylik?',
    'На чём сделать акцент?',
    'What should your plan prioritize?',
  );
  String get entryMastery =>
      _t('Mavzuni tuşuniş', 'Разобраться в теме', 'Understand concepts');
  String get entryExamPrep =>
      _t('Nazoratga tayyorlaniş', 'Подготовиться к проверке', 'Prepare for exams');
  String get entrySkillsBoost => _t(
    'Qiyin joylarni maşq qiliş',
    'Отработать трудное',
    'Practice tough spots',
  );
  String get entryLogic => _t(
    'Mulohaza, dalil va xulosani kursdagi tartibda örganasiz.',
    'Разберёте высказывания, аргументы и выводы по порядку.',
    'Learn statements, arguments, and conclusions in structured order.',
  );
  String get entryMathematics => _t(
    'Misollar orqali amallarni örganişdan masala yeçişga ötasiz.',
    'От примеров на вычисления перейдёте к решению задач.',
    'Move from worked calculations to full problem solving.',
  );
  String get entryEnglish => _t(
    'Söz va iboralarni örganib, ularni gaplarda qöllaysiz.',
    'Изучите слова и выражения и примените их в предложениях.',
    'Learn words and expressions and use them in real sentences.',
  );
  String get entryIt => _t(
    'Kompyuterda kundalik vazifalarni mustaqil bajarasiz.',
    'Научитесь самостоятельно выполнять повседневные задачи на компьютере.',
    'Complete everyday computer tasks independently.',
  );
  String get entryExamHint => _t(
    'Oçiq nazorat darsi bölsa, reja uni oldinroq körsatadi.',
    'Если доступна проверочная работа, она появится в плане раньше.',
    'When a checkpoint lesson is available, your plan surfaces it sooner.',
  );
  String get entryPracticeHint => _t(
    'Natijalaringiz qiyin mavzuni körsatsa, unga oid maşqlar oldinga ötadi.',
    'Когда результаты покажут трудную тему, задания по ней появятся раньше.',
    'When results reveal a weaker topic, targeted practice moves up in your plan.',
  );
  String get goalLabel => _t('Maqsad', 'Цель', 'Goal');
  String get goalMastery =>
      _t('Mavzularni mustahkamlaş', 'Закрепить темы', 'Master topics');
  String get goalExamPrep =>
      _t('Imtihonga tayyorgarlik', 'Подготовка к экзамену', 'Exam preparation');
  String get goalSkillsBoost =>
      _t('Könikmalarni oşiriş', 'Развить навыки', 'Boost skills');
  String get dailyTimeLabel =>
      _t('Kunlik vaqt', 'Время в день', 'Daily study time');
  String minutesOption(int minutes) =>
      _t('$minutes daqiqa', '$minutes минут', '$minutes minutes');
  String get beginnerTrackNote => _t(
    'Noldan boşlaganingiz uçun avval qisqa tayanç dars oçiladi.',
    'Для старта с нуля сначала откроется короткий базовый урок.',
    'Since you are starting from scratch, a short foundation lesson opens first.',
  );
  String get adaptiveTrackNote => _t(
    'Bilimingizga mos yöl xaritasi tayyor. Xohlasangiz diagnostikadan boşlang.',
    'Персональный путь готов. При желании начните с короткой диагностики.',
    'Your personalized path is ready. You can also start with a quick diagnostic.',
  );
  String get starterLessonLoadFailed => _t(
    'Boşlanğiç darsni oçib bölmadi. Qayta urinib köring.',
    'Не удалось открыть стартовый урок. Попробуйте ещё раз.',
    'Could not open the starter lesson. Please try again.',
  );
  String get planSaveFailed => _t(
    'Öquv rejasini saqlab bölmadi. Qayta urinib köring.',
    'Не удалось сохранить план обучения. Попробуйте ещё раз.',
    'Could not save your study plan. Please try again.',
  );

  // --- Placement (/placement) ---
  String get chooseSubjectFirstPrompt => _t(
    'Diagnostika uçun avval fan tanlang.',
    'Сначала выберите предмет для диагностики.',
    'Choose a subject first to take the diagnostic.',
  );
  String get quickDemoBtn => _t('Tezkor demo', 'Быстрое демо', 'Quick demo');
  String questionCounter(int current, int total) =>
      _t('Savol $current / $total', 'Вопрос $current / $total', 'Question $current / $total');
  String get diffEasy => _t('Oson', 'Лёгкий', 'Easy');
  String get diffMedium => _t('Örtaça', 'Средний', 'Medium');
  String get diffHard => _t('Qiyin', 'Сложный', 'Hard');
  String get placementConfirmTitle =>
      _t('Javobni tasdiqlang', 'Подтвердите ответ', 'Confirm answer');
  String get placementConfirmBody => _t(
    'Barça diagnostika savollariga javob berdingiz. Natijalar hisoblansinmi?',
    'Вы ответили на все вопросы диагностики. Рассчитать результаты?',
    'You have answered all diagnostic questions. Calculate your results?',
  );
  String get placementConfirmSubmit =>
      _t('Topşiriş', 'Да, завершить', 'Submit');
  String get placementSubmitError => _t(
    'Natijalarni saqlab bölmadi. Qayta urinib köring.',
    'Не удалось сохранить результаты. Попробуйте ещё раз.',
    'Could not save results. Please try again.',
  );
  String get reloadSession =>
      _t('Sessiyani qayta yuklaş', 'Перезагрузить сессию', 'Reload session');
  String get diagnosticReadyBadge =>
      _t('Natija tayyor', 'Результат готов', 'Results ready');
  String get placementDoneTitle =>
      _t('Diagnostika yakunlandi', 'Диагностика завершена', 'Diagnostic complete');
  String placementCorrectSummary(int correct, int total) => _t(
    '$correct / $total javob töğri.',
    'Правильных ответов: $correct из $total.',
    '$correct of $total answers correct.',
  );
  String get diagnosticHandoffNote => _t(
    'Bilim xaritangiz va şaxsiy ta’lim yölingiz natijalaringiz asosida yangilandi.',
    'Карта знаний и ваш путь обучения обновлены на основе результатов.',
    'Your knowledge map and personal learning path have been updated from your results.',
  );
  String get skillBreakdownTitle =>
      _t('Könikmalar kesimi', 'Разбивка по навыкам', 'Skill breakdown');
  String get viewPersonalPath => _t(
    'Şaxsiy yölni köriş',
    'Персональный путь обучения',
    'View personal path',
  );
  String get retakePlacement => _t(
    'Diagnostikani qayta topşiriş',
    'Пройти диагностику снова',
    'Retake diagnostic',
  );
  String get answersReviewTitle =>
      _t('Javoblar tahlili', 'Разбор ответов', 'Answer review');
  String get answerCorrectTag => _t('Töğri', 'Верно', 'Correct');
  String get answerWrongTag => _t('Xato', 'Ошибка', 'Incorrect');
  String yourAnswerLine(String answer) => _t(
    'Sizning javobingiz: $answer',
    'Ваш ответ: $answer',
    'Your answer: $answer',
  );
  String correctAnswerLine(String answer) => _t(
    'Töğri javob: $answer',
    'Правильный ответ: $answer',
    'Correct answer: $answer',
  );
  String get calculatingResults => _t(
    'Natijalar hisoblanmoqda...',
    'Вычисление результатов...',
    'Calculating results...',
  );
  String get buildingKnowledgeMap => _t(
    'Şaxsiy bilim xaritasi va ta’lim yölingiz tuzilmoqda.',
    'Формируем карту знаний и ваш персональный путь.',
    'Building your knowledge map and personalized learning path.',
  );
  String get preparingQuestions => _t(
    'Savollar tayyorlanmoqda...',
    'Подготовка вопросов...',
    'Preparing questions...',
  );
  String get questionsLoadFailed => _t(
    'Savollarni yuklab bölmadi.',
    'Не удалось загрузить вопросы.',
    'Could not load questions.',
  );
  String get questionsLoadingDesc => _t(
    'Moslaşuvçan diagnostika yuklanmoqda.',
    'Загружается адаптивная диагностика.',
    'Loading adaptive diagnostic.',
  );

  // --- Roadmap & Knowledge Map (/roadmap, /knowledge-map) ---
  String get myRoadmapTitle =>
      _t('Mening ta’lim yölim', 'Мой путь обучения', 'My Learning Path');
  String get roadmapPill => _t('Ta’lim yöli', 'Путь обучения', 'Learning Path');
  String get roadmapHeading =>
      _t('Şaxsiy öquv', 'Ваш персональный', 'Your personal');
  String get roadmapHighlight =>
      _t('xaritangiz', 'путь обучения', 'learning path');
  String get roadmapSubtitle => _t(
    'Har bir bosqiç diagnostika va oxirgi maşqlaringiz asosida moslaşadi.',
    'Каждый этап адаптируется под вашу диагностику и недавние результаты.',
    'Every stage adapts to your diagnostic and recent practice results.',
  );
  String get roadmapSummaryTitle =>
      _t('Bosqiçlar bajarilişi', 'Прогресс по этапам', 'Stage progress');
  String roadmapStepsProgress(int done, int total) =>
      _t('$done / $total bosqiç', '$done / $total эт.', '$done / $total stages');
  String get roadmapLoadError => _t(
    'Ta’lim yölini yuklab bölmadi.',
    'Не удалось загрузить путь обучения.',
    'Could not load learning path.',
  );
  String get roadmapEmptyTitle => _t(
    'Bu fan uçun hozirça bosqiçlar topilmadi.',
    'Для этого предмета этапы пока не найдены.',
    'No stages found for this subject yet.',
  );
  String get optionalTag => _t('Ixtiyoriy', 'Доп.', 'Optional');
  String stageNumLabel(int n) => _t('$n-Bosqiç', 'Этап $n', 'Stage $n');
  String get statusReviewDue =>
      _t('Takrorlaş vaqti', 'Пора повторить', 'Due for review');
  String get statusReinforcement =>
      _t('Qayta maşq kerak', 'Нужна практика', 'Needs practice');
  String get statusMastered => _t('Özlaştirilgan', 'Освоено', 'Mastered');
  String get statusCompleted100 =>
      _t('Bajarildi (100%)', 'Выполнено (100%)', 'Completed (100%)');
  String get statusActiveLesson =>
      _t('Faol dars', 'Активный урок', 'Active lesson');
  String get statusAvailable => _t('Oçiq', 'Открыто', 'Available');
  String get statusInProgress =>
      _t('Maşq qilinyapti', 'В процессе', 'In progress');
  String get statusPrerequisiteNeeded => _t(
    'Oldingi mavzuni yakunlang',
    'Сначала пройдите предыдущую тему',
    'Complete the previous topic first',
  );
  String minutesDuration(int m) => _t('$m daqiqa', '$m мин', '$m min');
  String get overallMastery =>
      _t('Umumiy Özlaştiriş', 'Общее освоение', 'Overall mastery');
  String get knowledgeMapBannerDesc => _t(
    'Diagnostika va darslaringiz asosidagi könikmalar xaritasi.',
    'Карта навыков на основе вашей диагностики и уроков.',
    'Skill map based on your diagnostic and completed lessons.',
  );
  String get weakLinkBadge =>
      _t('DIQQAT: Zaif Böğin', 'ВНИМАНИЕ: Слабое место', 'FOCUS: Weak spot');
  String weakSkillPrompt(String name) => _t(
    '$name könikmasini mustahkamlaş tavsiya etiladi.',
    'Рекомендуется укрепить навык «$name».',
    'We recommend strengthening “$name”.',
  );
  String get weakSkillRoadmapNote => _t(
    'Ta’lim yölingizda uşbu mavzu ustuvor qilib belgilandi.',
    'Эта тема отмечена как приоритетная на вашем пути обучения.',
    'This topic is prioritized on your learning path.',
  );
  String get skillsAnalysisPill =>
      _t('Könikmalar tahlili', 'Анализ навыков', 'Skills analysis');
  String get skillsAnalysisTitle =>
      _t('Mavzular böyiça', 'Уровень освоения', 'Mastery by');
  String get skillsAnalysisHighlight =>
      _t('özlaştiriş', 'по темам', 'topic');
  String get adaptiveRoadmapCta => _t(
    'Moslaşuvçan Yöl Xaritasi',
    'Персональный путь обучения',
    'Adaptive Learning Path',
  );
  String get knowledgeMapEmptyPrompt => _t(
    'Könikmalar xaritasini köriş uçun diagnostika yoki darsni boşlang.',
    'Пройдите диагностику или начните урок, чтобы увидеть карту навыков.',
    'Take a diagnostic or start a lesson to build your skill map.',
  );
  String masteryLabel(int score) {
    final level = SkillScoringEngine.getMasteryLevel(score);
    return switch (level) {
      MasteryLevel.needsRemediation => _t('Boşlanğiç', 'Начальный', 'Beginner'),
      MasteryLevel.developing =>
        _t('Rivojlanmoqda', 'Развивается', 'Developing'),
      MasteryLevel.proficient => _t('Örta', 'Средний', 'Proficient'),
      MasteryLevel.mastered => _t('Yuqori', 'Высокий', 'Mastered'),
    };
  }

  // --- Progress (/progress) ---
  String get progressScreenTitle =>
      _t('Mening natijalarim', 'Мои результаты', 'My Progress');
  String get progressPill =>
      _t('Natijalar tahlili', 'Аналитика результатов', 'Progress analytics');
  String get progressSectionTitle => _t('Ta’lim', 'Показатели', 'Learning');
  String get progressSectionHighlight =>
      _t('körsatkiçlari', 'обучения', 'metrics');
  String get progressSectionFull =>
      _t('Ta’lim körsatkiçlari', 'Показатели обучения', 'Learning metrics');
  String get timeframeWeek => _t('Bu hafta', 'Эта неделя', 'This week');
  String get timeframeMonth => _t('Bu oy', 'Этот месяц', 'This month');
  String get statCompletedLessons =>
      _t('Bajarilgan dars', 'Выполненные уроки', 'Completed lessons');
  String get statMastery => _t('Özlaştiriş', 'Освоение', 'Mastery');
  String get statStreak => _t('Kun ketma-ket', 'Дней подряд', 'Day streak');
  String get statXpTotal => _t('Umumiy ballar', 'Всего баллов', 'Total XP');
  String get studyTimeTitle => _t('Öqiş vaqti', 'Время обучения', 'Study time');
  String get studyTimeUnit => _t('Soat / kun', 'Час / день', 'Hours / day');
  String studyTimeSummary(int days, int totalMinutes) => _t(
    '$days kun · jami $totalMinutes daqiqa',
    '$days дн. · всего $totalMinutes мин',
    '${days == 1 ? '$days day' : '$days days'} · $totalMinutes min total',
  );
  String get progressEmptyActivity => _t(
    'Hali öquv faoliyati qayd etilmagan.',
    'Учебная активность пока не зафиксирована.',
    'No study activity recorded yet.',
  );
  String get progressActivityLoadFailed => _t(
    'Öqiş faoliyatini yuklab bölmadi. Qayta urinib köring.',
    'Не удалось загрузить учебную активность. Попробуйте ещё раз.',
    'Could not load study activity. Please try again.',
  );
  List<String> get shortWeekdays => isRu
      ? const ['Вс', 'Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб']
      : isEn
      ? const ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
      : const ['Yak', 'Dş', 'Sş', 'Çor', 'Pay', 'Jum', 'Şan'];
  String get subjectBreakdownTitle => _t(
    'Mavzular böyiça natija',
    'Результаты по предметам',
    'Results by subject',
  );
  String get achievementsTitle =>
      _t('Yutuqlar va nişonlar', 'Достижения и значки', 'Achievements & badges');
  String achievementsEarned(int earned, int total) => _t(
    '$earned/$total Olingan',
    'Получено $earned/$total',
    '$earned/$total earned',
  );
  String get badgeFirstStepTitle =>
      _t('Birinçi qadam', 'Первый шаг', 'First step');
  String get badgeFirstStepDesc =>
      _t('Ilk darsni yakunlaş', 'Завершить первый урок', 'Complete your first lesson');
  String get badge3DayStreakTitle =>
      _t('3 kunlik seriya', 'Серия 3 дня', '3-day streak');
  String get badge3DayStreakDesc =>
      _t('3 kun ketma-ket öqiş', 'Заниматься 3 дня подряд', 'Study 3 days in a row');
  String get badgeExpertTitle => _t('Bilimdon', 'Знаток', 'Scholar');
  String get badgeExpertDesc =>
      _t('100+ XP töplaş', 'Набрать 100+ XP', 'Earn 100+ XP');
  String get badgeMasterTitle => _t('Ustoz', 'Мастер', 'Master');
  String get badgeMasterDesc =>
      _t('5 ta darsni tugatiş', 'Пройти 5 уроков', 'Complete 5 lessons');
  String get progressBannerTitleActive =>
      _t('Ajoyib natija!', 'Отличный результат!', 'Great progress!');
  String get progressBannerTitleIdle =>
      _t('Boşlaşga tayyormisiz?', 'Готовы начать?', 'Ready to begin?');
  String progressBannerBodyActive(int lessons, int xp) => _t(
    'Siz allaqaçon $lessons ta dars yakunladingiz va $xp XP töpladingiz.',
    'Вы уже завершили $lessons ур. и набрали $xp XP.',
    'You have already completed $lessons ${lessons == 1 ? 'lesson' : 'lessons'} and earned $xp XP.',
  );
  String get progressBannerBodyIdle => _t(
    'Birinçi darsni boşlang va kunlik seriyangizni yölga qöying.',
    'Начните первый урок и запустите свою ежедневную серию.',
    'Start your first lesson and kick off your daily streak.',
  );

  // --- Yölçi AI (/ai-tutor) ---
  String get aiTutorWelcomeMessage => _t(
    'Salom, men Yölçi AI! Tuşunmagan joyingizni yozing yoki yana bir misol sörang.',
    'Привет, я Yölçi AI! Напишите, что непонятно, или попросите ещё один пример.',
    'Hi, I’m Yölçi AI! Tell me what’s unclear or ask for another example.',
  );
  String get aiTutorStatusDemo => _t('Namuna rejimi', 'Демо-режим', 'Demo mode');
  String get aiTutorStatusOnline =>
      _t('Pedagogik yordamçi', 'AI-наставник', 'AI tutor');
  String get aiTutorStatusOffline => _t(
    'Offline • Qayta urinib köring',
    'Офлайн • Попробуйте снова',
    'Offline • Try again',
  );
  String get aiTutorStatusPrompt =>
      _t('Savolingizni yozing', 'Задайте вопрос', 'Ask a question');
  List<String> get aiTutorQuickPrompts => isRu
      ? const [
          'Объясни проще',
          'Дай ещё один пример',
          'Дай тренировочный вопрос',
        ]
      : isEn
      ? const [
          'Explain more simply',
          'Give me another example',
          'Give me a practice question',
        ]
      : const [
          'Qoidani sodda tuşuntir',
          'Yana bitta misol ber',
          'Maşq savoli ber',
        ];
  String get aiTutorInputHint =>
      _t('Savol yozing...', 'Напишите вопрос...', 'Write a question...');
  String get aiTutorSendTooltip => _t('Yuboriş', 'Отправить', 'Send');
  String get aiTutorGenericError => _t(
    'Yölçi AI bilan boğlanişda xatolik yuz berdi. Qayta urinib köring.',
    'Не удалось связаться с Yölçi AI. Попробуйте ещё раз.',
    'Could not reach Yölçi AI. Please try again.',
  );

  // --- Wave 11 EdTech Benchmark Elevation ---
  String get hintButton => _t('Yordam', 'Подсказка', 'Hint');
  String get hintTitle => _t('Qadamli yordam', 'Пошаговая подсказка', 'Step hint');
  String get hintFallback => _t(
    'Savol şartidagi asosiy kattalikni ajratib oling va aniq xato variantni çetga çiqaring.',
    'Выделите главное условие и исключите явно неверный вариант.',
    'Focus on the key condition and eliminate one clearly wrong choice first.',
  );
  String comboLabel(int count) =>
      _t('${count}x ketma-ket', 'Серия ${count}x', '${count}x streak');
  String get socraticToggle =>
      _t('Sokratik rejim', 'Сократический режим', 'Socratic mode');
  String get socraticActiveHint => _t(
    'Yölçi tayyor javobni darhol aytmaydi, qadamli yordam bilan örgatadi.',
    'Yölçi ведёт к ответу пошаговыми подсказками.',
    'Yölçi guides you step by step with hints instead of spoiling the answer.',
  );
  String get socraticPromptPrefix => _t(
    '[Sokratik rejim: tayyor yakuniy javobni darhol berma; qisqa yöllanma va tekşiruv savoli bilan örgat.]',
    '[Сократический режим: не давай готовый ответ сразу; веди пошаговой подсказкой и проверочным вопросом.]',
    '[Socratic mode: do not reveal the final answer immediately; guide with one concise hint and a check question.]',
  );
  String todayMinutesProgress(int done, int target) => _t(
    'Bugun $done / $target daq',
    'Сегодня $done / $target мин',
    '$done / $target min today',
  );
  String get todayGoalMet => _t(
    'Kunlik maqsad bajarildi',
    'Дневная цель выполнена',
    'Daily goal complete',
  );

  List<String> aiTutorSubjectStarterChips(String? courseId) => switch (courseId) {
    'course_math_01' => isRu
        ? const [
            'Разбери это уравнение шаг за шагом',
            'Дай похожую задачу для тренировки',
            'Где ученики чаще всего ошибаются в этой теме?',
          ]
        : isEn
        ? const [
            'Walk me through this equation step by step',
            'Give me a similar practice problem',
            'Where do students usually make mistakes here?',
          ]
        : const [
            'Bu tenglamani qadamma-qadam tuşuntir',
            'Şunga öxşaş bitta maşq ber',
            'Öquvçilar bu mavzuda köpinça qayerda xato qiladi?',
          ],
    'course_physics_01' => isRu
        ? const [
            'Объясни формулу с единицами измерения и примером',
            'Дай задачу в формате экзамена A+',
            'Как проверить размерность величин?',
          ]
        : isEn
        ? const [
            'Explain this formula with SI units and an example',
            'Give me a National Certificate A+ style problem',
            'Show how to verify dimensional consistency',
          ]
        : const [
            'Bu formulani ölçov birliklari va misol bilan tuşuntir',
            'Milliy Sertifikat uslubida bitta masala ber',
            'Ölçov birliklari mosligini qanday tekşiraman?',
          ],
    'course_eng_01' => isRu
        ? const [
            'Объясни это правило грамматики на 3 живых примерах',
            'Проверь моё короткое предложение на английском',
            'Сделай мини-тест CEFR по этой теме',
          ]
        : isEn
        ? const [
            'Explain this grammar rule with 3 everyday sentences',
            'Check my short English sentence and fix mistakes',
            'Give me a quick CEFR mini-quiz on this topic',
          ]
        : const [
            'Bu grammatika qoidasini 3 ta kundalik gap bilan tuşuntir',
            'Qisqa inglizça gapimni tekşirib xatosini tuzat',
            'Şu mavzu böyiça CEFR mini-test ber',
          ],
    'course_computer_literacy_01' => isRu
        ? const [
            'Объясни этот цифровой навык на реальном примере',
            'Какой ошибки безопасности здесь важно избегать?',
            'Дай короткий чек-лист из 3 шагов для практики',
          ]
        : isEn
        ? const [
            'Explain this digital skill with a real-life task',
            'What security mistake should I avoid here?',
            'Give me a 3-step checklist to practice',
          ]
        : const [
            'Bu raqamli könikmani hayotiy vazifa bilan tuşuntir',
            'Bu yerda qaysi xavfsizlik xatosidan saqlanişim kerak?',
            'Maşq qiliş uçun 3 qadamli tezkor reja ber',
          ],
    'course_logic' => isRu
        ? const [
            'Разложи эту логическую задачу на понятные шаги',
            'Дай короткую разминку на поиск закономерностей',
            'Как быстрее проверять правильность вывода?',
          ]
        : isEn
        ? const [
            'Break this puzzle into clear logical steps',
            'Give me a pattern-recognition warm-up',
            'How can I verify my conclusion faster?',
          ]
        : const [
            'Bu mantiqiy vazifani aniq qadamlarga ajrat',
            'Qonuniyat topiş böyiça qisqa qizdiriş maşqi ber',
            'Xulosam töğriligini tezroq qanday tekşiraman?',
          ],
    'course_turkish_01' => isRu
        ? const [
            '☕ В кафе: ролевая игра по-турецки',
            '🛍️ В магазине: диалог о цене',
            '✈️ Аэропорт и отель: регистрация',
            '🎓 TYS Konuşma (B2–C1): 5-шаговый разбор',
          ]
        : isEn
        ? const [
            '☕ At a café: Turkish roleplay',
            '🛍️ At a shop: asking the price',
            '✈️ Airport & hotel check-in dialogue',
            '🎓 TYS Konuşma (B2–C1): 5-step review',
          ]
        : const [
            '☕ Kafeda: «Bir Türk kahvesi lütfen» rol öyini',
            '🛍️ Dökonda: narx söraş dialogi',
            '✈️ Aeroport va mehmonxona suhbati',
            '🎓 TYS Konuşma (B2–C1): 5 bosqiçli tahlil',
          ],
    _ => const [],
  };

  // --- Staff/Teacher Panel, Ziyo Parvozi & Group Assignments ---
  String get adminPanelAction =>
      _t('Boşqaruv paneli', 'Панель управления', 'Admin panel');
  String get adminPanelDesc => _t(
    'Öqituvçi va ma’muriyat veb-kabinetini brauzerda oçiş.',
    'Открыть веб-кабинет преподавателя и администратора.',
    'Open the teacher and admin web console in your browser.',
  );
  String get ziyoParvoziTitle =>
      _t('Ziyo parvozi', 'Полёт знаний', 'Light Flight');
  String get ziyoParvoziDesc => _t(
    'Tezkor bilimlar öyini bilan mavzularni mustahkamlang.',
    'Закрепляйте знания в динамичной образовательной игре.',
    'Reinforce topics with a fast-paced learning game.',
  );
  String get ziyoParvoziPlayAction => _t('Öynash', 'Играть', 'Play');
  String get externalLinkFailed => _t(
    'Havolani oçib bölmadi. Qayta urinib köring.',
    'Не удалось открыть ссылку. Попробуйте снова.',
    'Could not open the link. Please try again.',
  );
  String get groupAssignmentsPill =>
      _t('Guruh va sinf', 'Группа и класс', 'Group & class');
  String get groupAssignmentsTitle =>
      _t('Guruh topşiriqlari', 'Задания группы', 'Group assignments');
  String get groupAssignmentsSubtitle => _t(
    'Öqituvçingiz tomonidan biriktirilgan faol vazifalar va muddatlar.',
    'Активные задания и сроки, назначенные вашим преподавателем.',
    'Active assignments and due dates assigned by your teacher.',
  );
  String get groupAssignmentsLoadError => _t(
    'Guruh topşiriqlarini yuklab bölmadi. Qayta urinib köring.',
    'Не удалось загрузить задания группы. Попробуйте снова.',
    'Could not load group assignments. Please try again.',
  );
  String get groupAssignmentsDemoEmptyTitle => _t(
    'Namuna rejimida guruh topşiriqlari yöq',
    'В демо-режиме заданий группы нет',
    'No group assignments in demo mode',
  );
  String get groupAssignmentsDemoEmptyBody => _t(
    'Maktab yoki öquv markazi guruhiga qöşiliş uçun hisobingiz bilan tizimga kiring.',
    'Войдите в свой аккаунт, чтобы видеть задания от школы или учебного центра.',
    'Sign in to your account to view assignments from your school or learning center.',
  );
  String get groupAssignmentsEmptyTitle => _t(
    'Hozirça faol topşiriqlar yöq',
    'Пока нет активных заданий',
    'No active assignments yet',
  );
  String get groupAssignmentsEmptyBody => _t(
    'Öqituvçingiz yangi topşiriq biriktirganda u şu yerda körinadi.',
    'Когда преподаватель назначит новое задание, оно появится здесь.',
    'When your teacher assigns a task, it will appear here.',
  );
  String groupAssignmentDueLabel(String formattedDate) =>
      _t('Muddat: $formattedDate', 'Срок: $formattedDate', 'Due: $formattedDate');
  String get groupAssignmentOpenAction =>
      _t('Topşiriqni boşlaş', 'Открыть задание', 'Open assignment');
}

class _AppStringsDelegate extends LocalizationsDelegate<AppStrings> {
  const _AppStringsDelegate();

  @override
  bool isSupported(Locale locale) =>
      locale.languageCode == 'uz' ||
      locale.languageCode == 'ru' ||
      locale.languageCode == 'en';

  @override
  Future<AppStrings> load(Locale locale) {
    return SynchronousFuture<AppStrings>(AppStrings.forCode(locale.languageCode));
  }

  @override
  bool shouldReload(covariant LocalizationsDelegate<AppStrings> old) => false;
}
