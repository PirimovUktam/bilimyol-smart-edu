import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:google_fonts/google_fonts.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:bilimyol_mobile/app/app.dart';
import 'package:bilimyol_mobile/app/providers.dart';
import 'package:bilimyol_mobile/app/router.dart';
import 'package:bilimyol_mobile/core/audio/lesson_audio_controller.dart';
import 'package:bilimyol_mobile/core/auth/demo_session.dart';
import 'package:bilimyol_mobile/core/config/supabase_config.dart';
import 'package:bilimyol_mobile/data/services/i_ai_tutor_service.dart';

/// Standard test viewports and contract keys (from PROJECT.md Interface Contracts).
class E2EConfig {
  static const Size compactPhone = Size(360, 760);
  static const Size standardPhone = Size(390, 844);

  static const String keyProductTourCompleted = 'bilimyol.product_tour_completed';
  static const String keyLocale = 'bilimyol.locale';
  static const String keyThemeMode = 'bilimyol.theme_mode';
  static const String keyDemoSessionActive = 'bilimyol.demo_session_active';

  static const List<String> allSubjectsUz = [
    'Matematika',
    'Ingliz tili',
    'IT & Kodlash',
    'Mantiq',
  ];

  static const List<String> bottomNavLabelsUz = [
    'Bosh sahifa',
    'Ta’lim yo‘li',
    'Yo‘lchi AI',
    'Natijalar',
    'Profil',
  ];
}

/// Locale-resilient text lookup helpers (supports Uzbek & Russian).
class L10nExpect {
  static const List<String> tourPage1Titles = [
    'Nimadan boshlashni biling',
    'Знайте, с чего начать',
  ];
  static const List<String> tourPage2Titles = [
    'Sizga mos darsni sinab ko‘ring',
    'Попробуйте подходящий урок',
    'Попробуйте урок',
  ];
  static const List<String> tourPage3Titles = [
    'O‘sishingizni ko‘rib boring',
    'Отслеживайте свой рост',
    'Следите за прогрессом',
  ];

  static const List<String> tourNext = ['Keyingi', 'Далее'];
  static const List<String> tourSkip = ['O‘tkazib yuborish', 'Пропустить'];
  static const List<String> tourFinish = ['Boshlash', 'Начать'];

  static const List<String> demoEntry = [
    'Namuna hisobi bilan kirish',
    'Демо',
    'демо',
  ];
  static const List<String> loginButton = ['Kirish', 'Войти'];
  static const List<String> registerLink = [
    'Ro‘yxatdan o‘tish',
    'Регистрация',
    'Создать аккаунт',
  ];

  static const List<String> navHome = ['Bosh sahifa', 'Главная'];
  static const List<String> navRoadmap = [
    'Ta’lim yo‘li',
    'Путь обучения',
    'Маршрут',
  ];
  static const List<String> navAi = ['Yo‘lchi AI', 'Йолчи AI'];
  static const List<String> navProgress = [
    'Natijalar',
    'Результаты',
    'Прогресс',
  ];
  static const List<String> navProfile = ['Profil', 'Профиль'];

  // Theme, Demo & Profile Action Candidates (uz + ru + fallbacks)
  static const List<String> themeDarkCandidates = [
    'Qorong‘i',
    'Тёмная',
    'Qorong‘u',
    'Tungi',
    'Dark',
  ];
  static const List<String> themeLightCandidates = [
    'Yorug‘',
    'Светлая',
    'Light',
  ];
  static const List<String> demoResetCandidates = [
    'Qayta boshlash',
    'Сбросить',
    'Namuna natijalarini tiklash',
  ];
  static const List<String> tourReplayCandidates = [
    'Tanishtiruv',
    'Yo‘riqnoma',
    'Qayta ko‘rish',
    'Повторить обзор',
    'Обзор',
    'Тур',
    'Tour',
  ];
  static const List<String> editNameCandidates = [
    'Ismni tahrirlash',
    'Tahrirlash',
    'Редактировать',
    'Изменить имя',
  ];
  static const List<String> saveCandidates = [
    'Saqlash',
    'Сохранить',
    'Tasdiqlash',
  ];

  // Concrete Russian copy lists (must NOT rely solely on hasCyrillicOnScreen)
  static const List<String> tourPage1TitlesRu = ['Знайте, с чего начать'];
  static const List<String> tourPage2TitlesRu = [
    'Попробуйте урок под ваш уровень',
    'Попробуйте подходящий урок',
    'Попробуйте урок',
  ];
  static const List<String> tourPage3TitlesRu = [
    'Отслеживайте свой рост',
    'Следите за прогрессом',
  ];
  static const List<String> tourNextRu = ['Далее'];
  static const List<String> tourSkipRu = ['Пропустить'];
  static const List<String> tourFinishRu = ['Начать'];

  static const List<String> loginTitleRu = ['Добро пожаловать'];
  static const List<String> loginButtonRu = ['Войти'];
  static const List<String> demoEntryRu = ['Войти с демо-аккаунтом', 'Демо'];
  static const List<String> registerHeadingRu = [
    'Регистрация',
    'Создать аккаунт',
    'Новый аккаунт',
  ];
  static const List<String> dashboardCopyRu = [
    'Что продолжить сегодня?',
    'Выберите план обучения',
    'Выбрать предмет',
    'Цель на сегодня',
    'Мои курсы',
    'Продолжить',
    'Активные',
    'Рекомендуем',
  ];
  static const List<String> coursesCopyRu = [
    'Выбрать предмет',
    'Каталог предметов',
    'Какой предмет',
  ];
  static const List<String> roadmapCopyRu = [
    'Мой путь обучения',
    'Этапы обучения',
    'Персональные этапы обучения',
    'Учебный маршрут',
    'Карта знаний',
    'Начать',
    'Практиковаться',
    'Заблокировано',
  ];
  static const List<String> aiTutorCopyRu = [
    'Ваш персональный AI-наставник',
    'Привет, я Yo‘lchi AI',
    'Объясни проще',
  ];
  static const List<String> progressCopyRu = [
    'Мои результаты',
    'Показатели обучения',
    'Выполненные уроки',
    'Время обучения',
  ];
  static const List<String> profileCopyRu = [
    'Мой профиль',
    'Настройки обучения',
    'Язык приложения',
    'Выйти',
  ];

  static Finder findAnyText(
    List<String> candidates, {
    bool skipOffstage = false,
  }) {
    for (final text in candidates) {
      final f = find.textContaining(
        text,
        findRichText: true,
        skipOffstage: skipOffstage,
      );
      if (f.evaluate().isNotEmpty) {
        return f;
      }
    }
    return find.textContaining(
      candidates.first,
      findRichText: true,
      skipOffstage: skipOffstage,
    );
  }

  static bool hasAnyText(List<String> candidates) {
    for (final text in candidates) {
      if (find
          .textContaining(text, findRichText: true)
          .evaluate()
          .isNotEmpty) {
        return true;
      }
    }
    return false;
  }

  static void expectAnyVisible(List<String> candidates, {String? reason}) {
    expect(
      hasAnyText(candidates),
      isTrue,
      reason: reason ?? 'Expected one of $candidates to be visible in tree',
    );
  }

  static void expectNoneVisible(List<String> forbiddenTexts, {String? reason}) {
    for (final text in forbiddenTexts) {
      expect(
        find.textContaining(text, findRichText: true),
        findsNothing,
        reason: reason ?? 'Unexpected untranslated/forbidden text "$text"',
      );
    }
  }

  static bool hasCyrillicOnScreen() {
    final cyrillic = RegExp(r'[\u0400-\u04FF]{3,}');
    for (final element in find.byType(Text).evaluate()) {
      final widget = element.widget as Text;
      final value = widget.data ?? widget.textSpan?.toPlainText() ?? '';
      if (cyrillic.hasMatch(value)) return true;
    }
    for (final element in find.byType(RichText).evaluate()) {
      final widget = element.widget as RichText;
      if (cyrillic.hasMatch(widget.text.toPlainText())) return true;
    }
    return false;
  }

  static void expectNoEnglishLeftovers() {
    const bannedExact = ['Roadmap', 'Reset', 'Speaker'];
    for (final word in bannedExact) {
      expect(
        find.text(word, findRichText: true),
        findsNothing,
        reason: 'Untranslated English leftover "$word" must not appear in UI',
      );
    }
  }
}

/// Captures error message snapshots (e.g., RenderFlex overflows, runtime exceptions)
/// without holding live Widget/Element refs (preventing Widget Inspector noise)
/// while always restoring the original FlutterError.onError handler on teardown.
class E2EErrorRecorder {
  final List<String> errors = [];
  void Function(FlutterErrorDetails)? _previousHandler;

  void install() {
    _previousHandler = FlutterError.onError;
    FlutterError.onError = (FlutterErrorDetails details) {
      if (details.library != 'Flutter test framework') {
        errors.add(details.exceptionAsString());
      }
      _previousHandler?.call(details);
    };
    addTearDown(() {
      FlutterError.onError = _previousHandler;
    });
  }

  List<String> get overflowErrors => errors
      .where(
        (e) => e.contains('RenderFlex overflowed') || e.contains('overflowed by'),
      )
      .toList(growable: false);

  void expectNoOverflow({String? reason}) {
    final summary = overflowErrors.join('\n---\n');
    expect(
      overflowErrors,
      isEmpty,
      reason: reason ?? 'Unexpected RenderFlex overflow(s):\n$summary',
    );
  }

  void expectClean({String? reason}) {
    final summary = errors.join('\n---\n');
    expect(
      errors,
      isEmpty,
      reason: reason ?? 'Unexpected FlutterError(s):\n$summary',
    );
  }
}

/// Controllable fake IAITutorService for deterministic offline/loading/error/retry testing.
class FakeControllableAITutorService implements IAITutorService {
  Completer<AskTutorResponse>? pendingAsk;
  Completer<AIExplanationResponse>? pendingExplain;
  bool failAsk = false;
  bool failExplain = false;
  int askCalls = 0;
  int explainCalls = 0;
  String askAnswer =
      'Bu mavzu bo‘yicha qadam-baqadam yechim: avval shartni yozing, so‘ng formulani qo‘llang.';

  @override
  Future<AskTutorResponse> askTutor(AskTutorRequest request) async {
    askCalls++;
    if (pendingAsk != null) {
      return pendingAsk!.future;
    }
    if (failAsk) {
      throw StateError('AI tutor service unavailable');
    }
    return AskTutorResponse(
      tutorName: 'Yo‘lchi AI',
      answer: askAnswer,
      isAiGenerated: false,
      isDeterministicFallback: true,
    );
  }

  @override
  Future<AIExplanationResponse> explainMistake(
    AIExplanationRequest request,
  ) async {
    explainCalls++;
    if (pendingExplain != null) {
      return pendingExplain!.future;
    }
    if (failExplain) {
      throw StateError('Mistake explanation unavailable');
    }
    return AIExplanationResponse(
      tutorName: 'Yo‘lchi AI',
      title: 'Xatoni tahlil qilish',
      explanation:
          'Siz tanlagan "${request.selectedOption}" o‘rniga "${request.correctOption}" to‘g‘ri.',
      remediationStep: 'Asosiy formulani yana bir bor tekshirib chiqing.',
      suggestedAction: 'Mustahkamlash mashqini bajarib ko‘ring.',
      isDeterministicFallback: true,
    );
  }

  @override
  Future<GeneratedLessonResponse> generateLesson(
    GenerateLessonRequest request,
  ) async {
    final topic = request.topic ?? request.skillId;
    return GeneratedLessonResponse(
      lessonId: 'lesson_fake_${request.skillId}',
      courseId: request.courseId,
      skillId: request.skillId,
      topic: topic,
      level: request.level ?? 'intermediate',
      difficulty: request.difficulty ?? 'medium',
      title: '$topic bo‘yicha dars',
      summary: 'Qisqacha nazariya va amaliyot.',
      objective: 'Mavzuni mustahkamlash.',
      estimatedMinutes: 10,
      steps: const [],
      questions: const [],
      isAiGenerated: false,
      model: 'test-fake',
    );
  }
}

/// Answer oracle entry with guaranteed correct and wrong option texts.
class QuestionAnswerPair {
  final String correct;
  final String wrong;
  const QuestionAnswerPair({required this.correct, required this.wrong});
}

/// Opaque-box oracle mapping question text snippets to known correct & wrong options
/// (permits deterministic placement & lesson answers despite option permutation).
const Map<String, QuestionAnswerPair> placementAnswerOracle = {
  // Math (synced canonical Web/Mobile/SQL bank + legacy entries)
  '(a + 3)²': QuestionAnswerPair(correct: 'a² + 6a + 9', wrong: 'a² + 9'),
  'x² - 25': QuestionAnswerPair(correct: '(x - 5)(x + 5)', wrong: '(x - 5)²'),
  '(2x - 3)(x + 4)': QuestionAnswerPair(
    correct: '2x² + 5x - 12',
    wrong: '2x² - 12',
  ),
  '(3a - 2b)²': QuestionAnswerPair(
    correct: '9a² - 12ab + 4b²',
    wrong: '9a² - 4b²',
  ),
  '2a² - 3ab + b²': QuestionAnswerPair(correct: '40', wrong: '28'),
  '(2x - 3y)²': QuestionAnswerPair(correct: '-24xy', wrong: '0'),
  '(x² - 9) / (x - 3)': QuestionAnswerPair(correct: 'x + 3', wrong: 'x - 3'),
  'a + b = 7 va ab = 10': QuestionAnswerPair(correct: '29', wrong: '49'),
  '3x - 5 = 16': QuestionAnswerPair(correct: 'x = 7', wrong: 'x = 5'),
  '4(x - 2) = 2x + 6': QuestionAnswerPair(correct: 'x = 7', wrong: 'x = 5'),
  'x² - 7x + 12 = 0': QuestionAnswerPair(
    correct: 'x₁ = 3, x₂ = 4',
    wrong: 'x₁ = -3, x₂ = -4',
  ),
  '2x² - 8 = 0': QuestionAnswerPair(correct: 'x = ±2', wrong: 'x = 2'),
  '2x² - 5x + 3 = 0': QuestionAnswerPair(correct: 'D = 1', wrong: 'D = 49'),
  '3x - 7 = 14': QuestionAnswerPair(correct: 'x = 7', wrong: 'x = 21'),
  '5(x - 2) = 3x + 4': QuestionAnswerPair(correct: 'x = 7', wrong: 'x = 3'),
  'x² - 5x + 6 = 0': QuestionAnswerPair(
    correct: 'x₁ = 2, x₂ = 3',
    wrong: 'x₁ = -2, x₂ = -3',
  ),
  'x + y = 10 va x - y = 4': QuestionAnswerPair(
    correct: 'x = 7, y = 3',
    wrong: 'x = 6, y = 4',
  ),
  '2x² - 4x + 5 = 0': QuestionAnswerPair(
    correct: 'Haqiqiy ildizi yo‘q (D < 0)',
    wrong: '2 ta turli ildiz',
  ),
  'f(x) = 2x + 3 bo‘lsa': QuestionAnswerPair(correct: '11', wrong: '8'),
  'f(x) = 2x + 3 berilgan': QuestionAnswerPair(correct: '11', wrong: '8'),
  'f(x) = 6 / (x - 4)': QuestionAnswerPair(correct: 'x ≠ 4', wrong: 'x > 4'),
  'qaysi x da f(x) = 13': QuestionAnswerPair(correct: 'x = 6', wrong: 'x = 5'),
  'f(x) = 3x - 5 bo‘lsa': QuestionAnswerPair(correct: 'x = 7', wrong: 'x = 5'),
  'f(x) = x² - 4x + 1 bo‘lsa': QuestionAnswerPair(correct: '-2', wrong: '4'),
  'f(x) = 5 - 2x bo‘lsa': QuestionAnswerPair(correct: '11', wrong: '-1'),
  'f(g(2))': QuestionAnswerPair(correct: '9', wrong: '16'),
  'f(g(3))': QuestionAnswerPair(correct: '19', wrong: '49'),
  'f(0) = 4 va f(2) = 10': QuestionAnswerPair(correct: 'k = 3', wrong: 'k = 2'),
  'f(x) = 4x - 7': QuestionAnswerPair(
    correct: '(x + 7) / 4',
    wrong: '(x - 7) / 4',
  ),
  'y = 2x - 4': QuestionAnswerPair(correct: '(0, -4)', wrong: '(2, 0)'),
  'y = 3x - 6 funksiyaning noli': QuestionAnswerPair(
    correct: '(2, 0)',
    wrong: '(0, -6)',
  ),
  'koordinatalar boshidan (0, 0) o‘tadi': QuestionAnswerPair(
    correct: 'y = 5x',
    wrong: 'y = 5x + 2',
  ),
  'y = -2x + 5 funksiya grafigi': QuestionAnswerPair(
    correct: 'k < 0 bo‘lgani uchun funksiya kamayuvchi',
    wrong: 'k > 0 bo‘lgani uchun funksiya o‘suvchi',
  ),
  'y = x² - 4 parabolaning uchi': QuestionAnswerPair(
    correct: '(0, -4)',
    wrong: '(2, 0)',
  ),
  'y = -3x + 6': QuestionAnswerPair(correct: '(2, 0)', wrong: '(0, 6)'),
  'k > 0 va b < 0': QuestionAnswerPair(
    correct: 'I, III, IV choraklar',
    wrong: 'I, II, III choraklar',
  ),
  'x² - 6x + 8': QuestionAnswerPair(correct: '(3, -1)', wrong: '(3, 1)'),
  'y = 2x + 1 va y = -x + 4': QuestionAnswerPair(
    correct: '(1, 3)',
    wrong: '(2, 5)',
  ),

  // English (CEFR A1-B1 placement + legacy fallback)
  'It is raining outside': QuestionAnswerPair(
    correct: 'umbrella',
    wrong: 'pillow',
  ),
  'Timur forgot his wallet': QuestionAnswerPair(
    correct: 'lend',
    wrong: 'borrow',
  ),
  'traffic jams during the morning rush': QuestionAnswerPair(
    correct: 'avoid',
    wrong: 'create',
  ),
  'three books on the teacher': QuestionAnswerPair(
    correct: 'are',
    wrong: 'is',
  ),
  'Yesterday evening, Madina': QuestionAnswerPair(
    correct: 'bought',
    wrong: 'buys',
  ),
  'Dilshod has lived in Samarkand': QuestionAnswerPair(
    correct: 'since',
    wrong: 'for',
  ),
  'music club start': QuestionAnswerPair(
    correct: '09:00 in the morning',
    wrong: '09:00 in the evening',
  ),
  'beginner swimming class this week': QuestionAnswerPair(
    correct: 'Thursday at 16:00',
    wrong: 'Wednesday at 16:00',
  ),
  'do for the morning session': QuestionAnswerPair(
    correct:
        'Send the PDF link in the group chat first and give out booklets after lunch',
    wrong: 'Ask participants to print the booklets at home',
  ),
  'Green Park Bookshop': QuestionAnswerPair(
    correct: 'On Wednesday at 11:00 AM',
    wrong: 'On Sunday at 11:00 AM',
  ),
  'Why did Anvar change the plan': QuestionAnswerPair(
    correct: 'Bad weather is expected tomorrow',
    wrong: 'The park is closed at 3:00 PM',
  ),
  'City Bike Pass members': QuestionAnswerPair(
    correct: 'Return the bike within 45 minutes',
    wrong: 'Use the bike only once a week',
  ),
  '"Essential"': QuestionAnswerPair(correct: 'Crucial', wrong: 'Optional'),
  'researcher conducted': QuestionAnswerPair(
    correct: 'thorough',
    wrong: 'careless',
  ),
  '"Ambiguous"': QuestionAnswerPair(
    correct: 'Clear and definite',
    wrong: 'Vague and uncertain',
  ),
  'Neither the manager': QuestionAnswerPair(correct: 'were', wrong: 'was'),
  'If she ____ harder': QuestionAnswerPair(
    correct: 'studied',
    wrong: 'studies',
  ),
  'inverted structure': QuestionAnswerPair(
    correct: 'Rarely have I seen such dedication in a team.',
    wrong: 'Rarely I have seen such dedication in a team.',
  ),
  'Gate 14': QuestionAnswerPair(correct: 'Gate 14', wrong: 'Gate 40'),
  'before midnight': QuestionAnswerPair(
    correct: 'Tonight before 12:00 AM',
    wrong: 'Tomorrow morning',
  ),
  'postponed from Tuesday to Friday': QuestionAnswerPair(
    correct: 'Friday',
    wrong: 'Tuesday',
  ),
  'reception desk': QuestionAnswerPair(
    correct: 'Register at the reception desk',
    wrong: 'Enter the laboratory directly',
  ),
  'cost-effective': QuestionAnswerPair(
    correct: 'Clean energy is getting cheaper to produce',
    wrong: 'Fossil fuels are disappearing',
  ),
  'initial findings seemed contradictory': QuestionAnswerPair(
    correct: 'Later rigorous tests verified the initial theory',
    wrong: 'The hypothesis was decisively proven wrong',
  ),

  // IT & Coding
  'o‘zgaruvchi e’lon qilishning': QuestionAnswerPair(
    correct: 'x = 10',
    wrong: 'int x = 10',
  ),
  'print(3 * "ab")': QuestionAnswerPair(correct: 'ababab', wrong: 'ab3'),
  'range(5)': QuestionAnswerPair(correct: '0,1,2,3,4', wrong: '1,2,3,4,5'),
  'range(3)': QuestionAnswerPair(correct: '3 marta', wrong: '2 marta'),
  'eng katta sarlavha': QuestionAnswerPair(correct: '<h1>', wrong: '<h6>'),
  'matn rangini o‘zgartiruvchi': QuestionAnswerPair(
    correct: 'color',
    wrong: 'font-color',
  ),
  'Giperhavola (link)': QuestionAnswerPair(correct: '<a>', wrong: '<link>'),
  '20px tashqi masofa': QuestionAnswerPair(
    correct: 'margin-right: 20px',
    wrong: 'padding-right: 20px',
  ),
  'sum(n for n in [2, 3, 4]': QuestionAnswerPair(correct: '6', wrong: '9'),
  '<label for="email">': QuestionAnswerPair(
    correct: '<input id="email">',
    wrong: '<input name="email">',
  ),

  // Logic
  'Barcha qushlarning pati bor': QuestionAnswerPair(
    correct: 'Chumchuqning pati bor',
    wrong: 'Chumchuqning pati yo‘q',
  ),
  'Ali Vali’dan katta': QuestionAnswerPair(correct: 'Olim', wrong: 'Vali'),
  'yomg‘ir yog‘sa': QuestionAnswerPair(
    correct: 'Yomg‘ir yog‘madi',
    wrong: 'Yomg‘ir yog‘di',
  ),
  'Ali eng oldinda emas': QuestionAnswerPair(
    correct: 'Vali – Ali – Olim',
    wrong: 'Ali – Vali – Olim',
  ),
  '3, 6, 12, 24': QuestionAnswerPair(correct: '48', wrong: '36'),
  '5, 9, 17, 33': QuestionAnswerPair(correct: '65', wrong: '49'),
  '1, 4, 9, 16, 25': QuestionAnswerPair(correct: '36', wrong: '30'),
  '1, 2, 6, 24, 120': QuestionAnswerPair(correct: '720', wrong: '240'),
};

/// Opaque-box oracle for interactive lessons & reinforcement exercises.
const Map<String, QuestionAnswerPair> lessonAnswerOracle = {
  // Starter lessons
  '4 ta qalamga yana 2 ta qalam': QuestionAnswerPair(correct: '6', wrong: '2'),
  '6 ta daftardan 2 tasi olinsa': QuestionAnswerPair(correct: '4', wrong: '2'),
  'salomlashish uchun qaysi so‘zni': QuestionAnswerPair(
    correct: 'Hello',
    wrong: 'Goodbye',
  ),
  '«Thank you» o‘zbekchada': QuestionAnswerPair(
    correct: 'Rahmat',
    wrong: 'Salom',
  ),
  'Yangi tanishgan do‘stingiz': QuestionAnswerPair(
    correct: 'Nice to meet you.',
    wrong: 'Goodbye.',
  ),
  'Kechki soat 19:30': QuestionAnswerPair(
    correct: 'Good evening, Mrs. Azizova.',
    wrong: 'Good night, Mrs. Azizova.',
  ),
  'print("Kitob")': QuestionAnswerPair(correct: 'Kitob', wrong: 'print'),
  'Matnni ekranga chiqaradigan buyruq': QuestionAnswerPair(
    correct: 'print',
    wrong: 'Salom',
  ),
  '2 savatda jami nechta olma': QuestionAnswerPair(correct: '6', wrong: '5'),
  'I ___ a student': QuestionAnswerPair(correct: 'am', wrong: 'is'),
  'print(3 + 4)': QuestionAnswerPair(correct: '7', wrong: '34'),
  'Qaysi gap rost mulohaza': QuestionAnswerPair(
    correct: '4 + 1 = 5',
    wrong: '4 + 1 = 7',
  ),
  'Qaysi gap savol': QuestionAnswerPair(
    correct: 'Bugun qaysi kun?',
    wrong: 'Bir kunda 24 soat bor.',
  ),
  '«2 + 2 = 4» rost': QuestionAnswerPair(correct: 'Yolg‘on', wrong: 'Rost'),

  // Curated roadmap lessons & reinforcements (synced across Canonical/Web/Mobile/SQL)
  '(x + 2)² yoyilmasida': QuestionAnswerPair(correct: '4', wrong: '2'),
  '(x − 3)(x + 3) ko‘paytmani oching': QuestionAnswerPair(
    correct: 'x² − 9',
    wrong: 'x² − 6x + 9',
  ),
  '(x − 5)² ni oching': QuestionAnswerPair(
    correct: 'x² − 10x + 25',
    wrong: 'x² − 25',
  ),
  '5x − 4 = 16': QuestionAnswerPair(correct: '4', wrong: '3'),
  '3x + 8 = −4': QuestionAnswerPair(correct: '−4', wrong: '4'),
  'f(4) ni toping': QuestionAnswerPair(correct: '11', wrong: '8'),
  'f(4) qiymati qancha': QuestionAnswerPair(correct: '11', wrong: '8'),
  'Agar x = 2 bo‘lsa, f(x) nechaga teng': QuestionAnswerPair(
    correct: '8',
    wrong: '6',
  ),
  '5 - 2x = 1 tenglamani yeching': QuestionAnswerPair(
    correct: 'x = 2',
    wrong: 'x = -2',
  ),
  'f(x) = 4x + 1 berilgan': QuestionAnswerPair(
    correct: 'x = 3',
    wrong: 'x = 4',
  ),
  'y = 3x - 6 funksiyaning Ox o‘qi': QuestionAnswerPair(
    correct: '(2, 0)',
    wrong: '(0, -6)',
  ),
  'y = 4x - 7 funksiyasi Oy o‘qini': QuestionAnswerPair(
    correct: '(0, -7)',
    wrong: '(7, 0)',
  ),
  'y = 2x - 4 funksiyasi Oy o‘qini': QuestionAnswerPair(
    correct: '(0, -4)',
    wrong: '(2, 0)',
  ),
  'ma’ruza soat nechada boshlanadi': QuestionAnswerPair(
    correct: '15:15 (quarter past three)',
    wrong: '15:30 (half past three)',
  ),
  'Half past four': QuestionAnswerPair(correct: '16:30', wrong: '16:15'),
  'If she studies hard': QuestionAnswerPair(
    correct: 'will pass',
    wrong: 'passed',
  ),
  'print(int("12") + 3)': QuestionAnswerPair(correct: '15', wrong: '123'),
  '"6" + "2" ifodasi': QuestionAnswerPair(correct: '"62"', wrong: '8'),
  'asosiy mazmuni uchun qaysi HTML': QuestionAnswerPair(
    correct: '<main>',
    wrong: '<nav>',
  ),
  'Asosiy sarlavha uchun qaysi HTML': QuestionAnswerPair(
    correct: '<h1>',
    wrong: '<p>',
  ),
  'chiroq yoqilgan bo‘lsa, xona yorug‘': QuestionAnswerPair(
    correct: 'Xulosa uchun ma’lumot yetarli emas',
    wrong: 'U albatta yoqilgan',
  ),
  '«Agar A bo‘lsa, B» rost va A rost': QuestionAnswerPair(
    correct: 'B rost',
    wrong: 'B yolg‘on',
  ),
  '4, 7, 11, 16, 22, ...': QuestionAnswerPair(correct: '29', wrong: '27'),
  '3, 6, 12, 24, 48, ...': QuestionAnswerPair(correct: '96', wrong: '72'),
};

/// Configures viewport, text scale, platform brightness, reduced motion,
/// keyboard viewInsets, offline flags, and SharedPreferences, then pumps BilimYolApp.
Future<E2EErrorRecorder> pumpBilimYolApp(
  WidgetTester tester, {
  Size viewport = E2EConfig.standardPhone,
  double textScale = 1.0,
  Brightness brightness = Brightness.light,
  bool disableAnimations = true,
  double keyboardBottomInset = 0.0,
  bool initialDemoSession = false,
  String initialRoute = '/welcome',
  Map<String, Object> mockPrefs = const {},
  List<Override> overrides = const [],
  bool recordErrors = true,
  bool settle = true,
}) async {
  final previousAllowFetching = GoogleFonts.config.allowRuntimeFetching;
  GoogleFonts.config.allowRuntimeFetching = false;
  SupabaseConfig.isConfigured = false;
  SupabaseConfig.hasRemoteConfiguration = false;
  final seededPrefs = Map<String, Object>.from(mockPrefs);
  if (initialDemoSession) {
    seededPrefs.putIfAbsent(E2EConfig.keyDemoSessionActive, () => true);
    seededPrefs.putIfAbsent(E2EConfig.keyProductTourCompleted, () => true);
  }
  demoSessionActive.value =
      initialDemoSession ||
      (seededPrefs[E2EConfig.keyDemoSessionActive] == true);
  productTourCompleted.value =
      seededPrefs[E2EConfig.keyProductTourCompleted] == true;

  SharedPreferences.setMockInitialValues(seededPrefs);
  final prefs = await SharedPreferences.getInstance();

  void onDemoSessionChanged() {
    unawaited(
      prefs.setBool(E2EConfig.keyDemoSessionActive, demoSessionActive.value),
    );
  }

  void onProductTourChanged() {
    unawaited(
      prefs.setBool(
        E2EConfig.keyProductTourCompleted,
        productTourCompleted.value,
      ),
    );
  }

  demoSessionActive.addListener(onDemoSessionChanged);
  productTourCompleted.addListener(onProductTourChanged);

  tester.view.physicalSize = viewport;
  tester.view.devicePixelRatio = 1.0;
  if (keyboardBottomInset > 0) {
    tester.view.viewInsets = FakeViewPadding(bottom: keyboardBottomInset);
  }
  tester.platformDispatcher.textScaleFactorTestValue = textScale;
  tester.platformDispatcher.platformBrightnessTestValue = brightness;
  if (disableAnimations) {
    tester.platformDispatcher.accessibilityFeaturesTestValue =
        const FakeAccessibilityFeatures(disableAnimations: true);
  }

  addTearDown(() {
    demoSessionActive.removeListener(onDemoSessionChanged);
    productTourCompleted.removeListener(onProductTourChanged);
    GoogleFonts.config.allowRuntimeFetching = previousAllowFetching;
    demoSessionActive.value = false;
    productTourCompleted.value = false;
    SupabaseConfig.isConfigured = false;
    SupabaseConfig.hasRemoteConfiguration = false;
    appRouter.go('/welcome');
    tester.platformDispatcher.clearAllTestValues();
    tester.view.reset();
    SharedPreferences.setMockInitialValues({});
  });

  final recorder = E2EErrorRecorder();
  if (recordErrors) {
    recorder.install();
  }

  appRouter.go(initialRoute);

  await tester.pumpWidget(
    ProviderScope(
      overrides: [
        lessonAudioControllerFactoryProvider.overrideWithValue(
          () => FakeLessonAudioController(),
        ),
        ...overrides,
      ],
      child: const BilimYolApp(),
    ),
  );
  if (settle) {
    await tester.pumpAndSettle();
  } else {
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 50));
  }
  return recorder;
}

/// Simulates a cold app restart by disposing the current ProviderScope (wiping
/// all RAM/Riverpod state) WITHOUT resetting the in-memory SharedPreferences store.
Future<void> restartBilimYolApp(
  WidgetTester tester, {
  List<Override> overrides = const [],
  String initialRoute = '/welcome',
  bool settle = true,
}) async {
  await tester.pumpWidget(const SizedBox.shrink());
  await tester.pump();

  final prefs = await SharedPreferences.getInstance();
  productTourCompleted.value =
      prefs.getBool(E2EConfig.keyProductTourCompleted) ?? false;
  demoSessionActive.value =
      !SupabaseConfig.hasRemoteConfiguration &&
      (prefs.getBool(E2EConfig.keyDemoSessionActive) ?? false);
  appRouter.go(initialRoute);

  await tester.pumpWidget(
    ProviderScope(
      overrides: [
        lessonAudioControllerFactoryProvider.overrideWithValue(
          () => FakeLessonAudioController(),
        ),
        ...overrides,
      ],
      child: const BilimYolApp(),
    ),
  );
  if (settle) {
    await tester.pumpAndSettle();
  } else {
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 50));
  }
}

/// Finds a vertical scrollable if one exists, scrolls target into view, taps it, and settles.
Future<void> scrollAndTap(
  WidgetTester tester,
  Finder finder, {
  bool settle = true,
}) async {
  if (finder.evaluate().isEmpty) {
    final verticalScrollable = find.byWidgetPredicate(
      (w) => w is Scrollable && w.axisDirection == AxisDirection.down,
    );
    if (verticalScrollable.evaluate().isNotEmpty) {
      await tester.scrollUntilVisible(
        finder,
        180,
        scrollable: verticalScrollable.last,
      );
    }
  }
  expect(finder, findsWidgets);
  final target = finder.first;
  await tester.ensureVisible(target);
  if (settle) {
    await tester.pumpAndSettle();
  } else {
    await tester.pump();
  }
  await tester.tap(target);
  if (settle) {
    await tester.pumpAndSettle();
  } else {
    await tester.pump();
  }
}

/// Taps a localized candidate text if present and settles.
Future<void> tapAnyVisible(
  WidgetTester tester,
  List<String> candidates, {
  bool settle = true,
}) async {
  final finder = L10nExpect.findAnyText(candidates);
  await scrollAndTap(tester, finder, settle: settle);
}

/// Walks through the 3-page Product Tour via "Keyingi" -> "Boshlash".
Future<void> completeProductTour(WidgetTester tester) async {
  L10nExpect.expectAnyVisible(L10nExpect.tourPage1Titles);
  await tapAnyVisible(tester, L10nExpect.tourNext);
  L10nExpect.expectAnyVisible(L10nExpect.tourPage2Titles);
  await tapAnyVisible(tester, L10nExpect.tourNext);
  L10nExpect.expectAnyVisible(L10nExpect.tourPage3Titles);
  await tapAnyVisible(tester, L10nExpect.tourFinish);
}

/// Skips the Product Tour via "O‘tkazib yuborish".
Future<void> skipProductTour(WidgetTester tester) async {
  await tapAnyVisible(tester, L10nExpect.tourSkip);
}

/// Enters Demo mode from `/welcome` (skipping tour if shown) or `/login`.
Future<void> enterDemoMode(WidgetTester tester) async {
  if (L10nExpect.hasAnyText(L10nExpect.tourSkip)) {
    await skipProductTour(tester);
  }
  if (L10nExpect.hasAnyText(L10nExpect.demoEntry)) {
    await tapAnyVisible(tester, L10nExpect.demoEntry);
    return;
  }
  // If Welcome still shows direct auth choices without tour:
  if (L10nExpect.hasAnyText(L10nExpect.loginButton)) {
    await tapAnyVisible(tester, L10nExpect.loginButton);
  }
  await tapAnyVisible(tester, L10nExpect.demoEntry);
}

/// Selects a course by exact Uzbek title (e.g. 'Matematika', 'Ingliz tili', 'IT & Kodlash', 'Mantiq').
Future<void> selectCourse(WidgetTester tester, String courseTitle) async {
  final courseFinder = find.text(courseTitle, findRichText: true);
  await scrollAndTap(tester, courseFinder);
}

/// On /onboarding, selects a non-beginner level ('Asoslarini bilaman' or
/// 'Chuqurroq mashq qilmoqchiman') and settles before tapping 'Diagnostika testini boshlash'.
Future<void> openOptionalDiagnostic(WidgetTester tester) async {
  final intermediate = find.textContaining(
    'Asoslarini bilaman',
    findRichText: true,
  );
  final advanced = find.textContaining(
    'Chuqurroq mashq qilmoqchiman',
    findRichText: true,
  );
  final levelFinder = intermediate.evaluate().isNotEmpty
      ? intermediate
      : advanced;
  await scrollAndTap(tester, levelFinder);
  await scrollAndTap(
    tester,
    find.textContaining('Diagnostika testini boshlash', findRichText: true),
  );
}

/// Verifies both ThemeData brightness AND the actual rendered Scaffold background
/// luminance (< 0.2 for dark, > 0.7 for light) so hardcoded colors cannot pass.
void expectScaffoldThemeBrightness(WidgetTester tester, Brightness expected) {
  final scaffoldFinder = find.byType(Scaffold);
  expect(scaffoldFinder, findsWidgets);
  final scaffold = tester.widget<Scaffold>(scaffoldFinder.first);
  final ctx = tester.element(scaffoldFinder.first);
  expect(Theme.of(ctx).brightness, expected);
  final bg = scaffold.backgroundColor ?? Theme.of(ctx).scaffoldBackgroundColor;
  final luminance = bg.computeLuminance();
  if (expected == Brightness.dark) {
    expect(
      luminance,
      lessThan(0.2),
      reason: 'Expected dark Scaffold background (luminance < 0.2), got $bg ($luminance)',
    );
  } else {
    expect(
      luminance,
      greaterThan(0.7),
      reason: 'Expected light Scaffold background (luminance > 0.7), got $bg ($luminance)',
    );
  }
}

/// Matches the currently rendered question against an answer oracle map and taps
/// either the correct or wrong option widget.
Future<bool> _selectOracleOption(
  WidgetTester tester,
  Map<String, QuestionAnswerPair> oracle, {
  required bool correct,
  Finder? scope,
}) async {
  Finder scoped(Finder inner) =>
      scope == null ? inner : find.descendant(of: scope, matching: inner);

  QuestionAnswerPair? matched;
  for (final entry in oracle.entries) {
    if (scoped(find.textContaining(entry.key, findRichText: true))
        .evaluate()
        .isNotEmpty) {
      matched = entry.value;
      break;
    }
  }
  if (matched == null) return false;
  final targetText = correct ? matched.correct : matched.wrong;

  // Prefer matching inside an option InkWell to avoid colliding with prompt text.
  Finder optionFinder = find.ancestor(
    of: scoped(find.text(targetText)),
    matching: scoped(find.byType(InkWell)),
  );
  if (optionFinder.evaluate().isEmpty) {
    optionFinder = scoped(find.text(targetText));
  }
  if (optionFinder.evaluate().isEmpty) {
    optionFinder = scoped(
      find.textContaining(targetText, findRichText: true),
    );
  }
  if (optionFinder.evaluate().isEmpty) return false;

  await scrollAndTap(tester, optionFinder.last);
  return true;
}

/// Completes the active placement test dynamically using [placementAnswerOracle].
/// Paces submissions >= 850ms wall-clock time to clear PlacementStateNotifier's
/// 800ms rate limit cleanly.
Future<void> completePlacement(
  WidgetTester tester, {
  required bool highAccuracy,
}) async {
  for (var step = 0; step < 12; step++) {
    if (find
        .textContaining('Diagnostika yakunlandi', findRichText: true)
        .evaluate()
        .isNotEmpty) {
      break;
    }

    final selected = await _selectOracleOption(
      tester,
      placementAnswerOracle,
      correct: highAccuracy,
    );
    expect(
      selected,
      isTrue,
      reason: 'Could not match current placement question in oracle',
    );

    // Wait >800ms real wall-clock time for PlacementStateNotifier rate-limit check.
    await tester.runAsync(
      () => Future<void>.delayed(const Duration(milliseconds: 850)),
    );

    final finishBtn = find.textContaining(
      'Natijalarni Ko‘rish',
      findRichText: true,
    );
    if (finishBtn.evaluate().isNotEmpty) {
      await scrollAndTap(tester, finishBtn);
      final confirmBtn = find.text('Topshirish');
      if (confirmBtn.evaluate().isNotEmpty) {
        await tester.tap(confirmBtn.last);
        await tester.pumpAndSettle();
      }
      break;
    }

    final nextBtn = find.textContaining('Keyingi Savol', findRichText: true);
    expect(nextBtn, findsWidgets);
    await scrollAndTap(tester, nextBtn);
  }

  expect(
    find.textContaining('Diagnostika yakunlandi', findRichText: true),
    findsOneWidget,
  );
}

/// Advances through non-quiz steps of the open lesson, selects the correct or wrong
/// quiz option via [lessonAnswerOracle], and taps 'TEKSHIRISH'.
/// When [correct] is true and [dismissCompletionModal] is true, confirms the
/// completion modal CTA ('Yo‘l xaritasiga qaytish' / 'Вернуться к карте пути')
/// if displayed so the app navigates to `/roadmap`.
Future<void> submitLessonQuiz(
  WidgetTester tester, {
  required bool correct,
  bool dismissCompletionModal = true,
}) async {
  Future<void> maybeDismissCompletionDialog() async {
    if (!correct || !dismissCompletionModal) return;
    final dialog = find.byType(AlertDialog);
    if (dialog.evaluate().isEmpty) return;
    final uzCta = find.descendant(
      of: dialog,
      matching: find.textContaining('Yo‘l xaritasiga qaytish', findRichText: true),
    );
    final ruCta = find.descendant(
      of: dialog,
      matching: find.textContaining('Вернуться к карте пути', findRichText: true),
    );
    final cta = uzCta.evaluate().isNotEmpty ? uzCta : ruCta;
    if (cta.evaluate().isNotEmpty) {
      await scrollAndTap(tester, cta.first);
    }
  }

  for (var i = 0; i < 6; i++) {
    final checkBtn = find.textContaining('TEKSHIRISH', findRichText: true);
    if (checkBtn.evaluate().isNotEmpty) {
      final freeTextFinder = find.byKey(const Key('free_text_answer_input'));
      if (freeTextFinder.evaluate().isNotEmpty) {
        String textValue;
        if (find.textContaining('Sam', findRichText: true).evaluate().isNotEmpty) {
          textValue = correct ? 'My name is Sam' : 'Sam';
        } else if (find.textContaining('5x − 4 = 16', findRichText: true).evaluate().isNotEmpty) {
          textValue = correct ? '4' : '99';
        } else if (find.textContaining('int("12") + 6', findRichText: true).evaluate().isNotEmpty) {
          textValue = correct ? '18' : '126';
        } else if (find.textContaining('4, 7, 11, 16, 22', findRichText: true).evaluate().isNotEmpty) {
          textValue = correct ? '29' : '27';
        } else {
          textValue = correct ? 'am' : 'wrong';
        }
        await tester.ensureVisible(freeTextFinder);
        await tester.enterText(freeTextFinder, textValue);
        await tester.pumpAndSettle();
        await scrollAndTap(tester, checkBtn);
        await maybeDismissCompletionDialog();
        return;
      }

      if (find
          .textContaining('Chapdan so‘zni tanlang', findRichText: true)
          .evaluate()
          .isNotEmpty) {
        const pairs = [
          ('Good morning', 'Xayrli tong'),
          ('Good evening', 'Xayrli kech'),
          ('How are you?', 'Ahvolingiz qanday?'),
          ("I'm fine, thanks.", 'Yaxshiman, rahmat.'),
        ];
        final rightValues = correct
            ? pairs.map((e) => e.$2).toList()
            : [pairs[1].$2, pairs[0].$2, pairs[2].$2, pairs[3].$2];
        for (var idx = 0; idx < pairs.length; idx++) {
          await scrollAndTap(tester, find.text(pairs[idx].$1).first);
          await scrollAndTap(tester, find.text(rightValues[idx]).first);
        }
        await scrollAndTap(tester, checkBtn);
        await maybeDismissCompletionDialog();
        return;
      }

      final selected = await _selectOracleOption(
        tester,
        lessonAnswerOracle,
        correct: correct,
      );
      expect(
        selected,
        isTrue,
        reason: 'Could not match current lesson quiz question in oracle',
      );
      await scrollAndTap(tester, checkBtn);
      await maybeDismissCompletionDialog();
      return;
    }
    final nextStep = find.textContaining('Keyingi qadam', findRichText: true);
    if (nextStep.evaluate().isNotEmpty) {
      await scrollAndTap(tester, nextStep);
    } else {
      break;
    }
  }
  fail('Reached end of lesson loop without finding TEKSHIRISH button');
}

/// Solves the open ReinforcementSheet using [lessonAnswerOracle].
Future<void> solveReinforcementSheet(WidgetTester tester) async {
  final sheetScope = find.byType(BottomSheet).last;
  expect(
    find.descendant(
      of: sheetScope,
      matching: find.textContaining('Mustahkamlash Mashqi', findRichText: true),
    ),
    findsWidgets,
  );
  final selected = await _selectOracleOption(
    tester,
    lessonAnswerOracle,
    correct: true,
    scope: sheetScope,
  );
  expect(
    selected,
    isTrue,
    reason: 'Could not match reinforcement question in oracle',
  );
  await scrollAndTap(
    tester,
    find.descendant(
      of: sheetScope,
      matching: find.textContaining('Javobni Tekshirish', findRichText: true),
    ),
  );
  expect(
    find.descendant(
      of: sheetScope,
      matching: find.textContaining('Ajoyib Natija!', findRichText: true),
    ),
    findsOneWidget,
  );
}

/// Taps a BilimYolBottomNav destination by Uzbek/Russian candidate labels.
Future<void> tapBottomNav(WidgetTester tester, List<String> candidates) async {
  final finder = L10nExpect.findAnyText(candidates);
  expect(finder, findsWidgets);
  await tester.tap(finder.last);
  await tester.pumpAndSettle();
}

/// On Math /roadmap, locates the 'Funksiyalar' node card and taps its
/// actionable CTA ('Mashq qilish', 'Boshlash', or 'Takrorlash') so tests
/// reliably open `lesson_math_functions_01` instead of falling back to another node.
Future<void> openMathFunctionsLessonFromRoadmap(WidgetTester tester) async {
  final funcTitle = find.text('Funksiyalar', findRichText: true);
  if (funcTitle.evaluate().isEmpty) {
    final verticalScrollable = find.byWidgetPredicate(
      (w) => w is Scrollable && w.axisDirection == AxisDirection.down,
    );
    if (verticalScrollable.evaluate().isNotEmpty) {
      await tester.scrollUntilVisible(
        funcTitle,
        180,
        scrollable: verticalScrollable.last,
      );
    }
  }
  expect(funcTitle, findsWidgets);

  Finder? nodeCta;
  final ancestors = find.ancestor(
    of: funcTitle.first,
    matching: find.byWidgetPredicate((_) => true),
  );
  for (final element in ancestors.evaluate()) {
    final scoped = find.byWidget(element.widget);
    final hasOtherNodes =
        find
            .descendant(
              of: scoped,
              matching: find.text('Algebra asoslari', findRichText: true),
            )
            .evaluate()
            .isNotEmpty ||
        find
            .descendant(
              of: scoped,
              matching: find.text('Tenglamalar', findRichText: true),
            )
            .evaluate()
            .isNotEmpty ||
        find
            .descendant(
              of: scoped,
              matching: find.text('Grafiklar', findRichText: true),
            )
            .evaluate()
            .isNotEmpty;
    if (hasOtherNodes) continue;

    for (final label in ['Mashq qilish', 'Boshlash', 'Takrorlash']) {
      final cta = find.descendant(
        of: scoped,
        matching: find.textContaining(label, findRichText: true),
      );
      if (cta.evaluate().isNotEmpty) {
        nodeCta = cta.first;
        break;
      }
    }
    if (nodeCta != null) break;
  }

  expect(
    nodeCta,
    isNotNull,
    reason:
        'Funksiyalar node on /roadmap must expose an actionable CTA (Mashq qilish / Boshlash / Takrorlash)',
  );
  await scrollAndTap(tester, nodeCta!);
}
