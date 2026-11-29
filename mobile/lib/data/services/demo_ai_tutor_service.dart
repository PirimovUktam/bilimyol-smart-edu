import '../../domain/entities/lesson.dart';
import '../../domain/entities/question.dart';
import '../../domain/personalization/starter_question_feedback.dart';
import '../datasources/demo_ai_data.dart';
import 'i_ai_tutor_service.dart';

class DemoAITutorService implements IAITutorService {
  static const Map<String, ({String uz, String ru})> _skillCoachingNotes = {
    'skill_math_algebra': (
      uz: 'Qisqa ko‘paytirish formulalarini qo‘llashda o‘rtadagi 2ab hadini va qavs oldidagi ishorani tekshiring.',
      ru: 'При применении формул сокращённого умножения проверяйте удвоенное произведение 2ab и знаки перед скобками.',
    ),
    'skill_math_equations': (
      uz: 'Tenglamaning bir tomonidan ikkinchisiga had o‘tkazilganda ishorasi qarama-qarshisiga o‘zgarishini tekshiring.',
      ru: 'При переносе слагаемых через знак равенства меняйте знак на противоположный и проверяйте корень подстановкой.',
    ),
    'skill_math_functions': (
      uz: 'f(x) = kx + b ko‘rinishida avval argumentni k ga ko‘paytiring, so‘ng b ozod hadini qo‘shing.',
      ru: 'В линейной функции f(x) = kx + b сначала подставьте аргумент x и умножьте на k, затем прибавьте b.',
    ),
    'skill_math_graphs': (
      uz: 'Oy o‘qi bilan kesishishda x = 0, Ox o‘qi bilan kesishishda esa y = 0 qiymatini qo‘yib tekshiring.',
      ru: 'Для пересечения с осью Oy подставляйте x = 0, а для пересечения с осью Ox — приравнивайте y = 0.',
    ),
    'skill_eng_vocab': (
      uz: 'Yangi so‘zlarni kontekstli gap va talaffuz (IPA) bilan bog‘lab eslab qoling.',
      ru: 'Запоминайте новые слова в контексте предложения и вместе с произношением (IPA).',
    ),
    'skill_eng_grammar': (
      uz: 'Gapdagi ega-kesim mosligi, zamon ko‘rsatkichi (time marker) va so‘z tartibini tekshiring.',
      ru: 'Проверяйте согласование подлежащего и сказуемого, маркеры времени и порядок слов.',
    ),
    'skill_eng_listening': (
      uz: 'Audioni tinglayotganda raqam, vaqt iborasi (in the morning/afternoon) va inkor so‘zlarga e’tibor bering.',
      ru: 'При аудировании обращайте внимание на числа, уточнения времени (in the morning/afternoon) и отрицания.',
    ),
    'skill_eng_reading': (
      uz: 'Matndagi kalit dalilni topib, javob variantini aynan o‘sha jumla bilan solishtiring.',
      ru: 'Найдите ключевое подтверждение в тексте и сверьте вариант ответа именно с ним.',
    ),
    'skill_it_python': (
      uz: 'Python’da satrlar qo‘shtirnoq ichida yoziladi, `range(n)` esa 0 dan n−1 gacha sonlarni beradi.',
      ru: 'В Python строки заключаются в кавычки, отступы задают блоки, а `range(n)` перебирает числа от 0 до n−1.',
    ),
    'skill_it_web': (
      uz: 'HTML semantik tuzilma va void (`<img>`, `<input>`) teglarni, CSS esa `color`, `margin` va `padding` xossalarini boshqaradi.',
      ru: 'HTML задаёт структуру (включая одиночные void-теги `<img>`, `<input>`), а CSS отвечает за `color`, `margin` и `padding`.',
    ),
    'skill_logic_puzzles': (
      uz: 'Shart va natijani alohida ajrating; istisno jadvali yordamida mos kelmaydigan juftliklarni chiqarib tashlang.',
      ru: 'Разделите условие и следствие; используйте таблицу исключений, чтобы отсеять несовместимые пары.',
    ),
    'skill_logic_patterns': (
      uz: 'Ketma-ketlikda qo‘shni hadlar orasidagi ayirma, nisbat yoki ikkinchi tartibli farqni tekshiring.',
      ru: 'Сравните соседние элементы ряда: проверьте постоянную разность, умножение или разности второго порядка.',
    ),
  };

  static const String _apostrophePattern = "['’‘`´\\u02BB\\u02BC]";

  static String _normalizeForMatch(String input) {
    return input
        .replaceAll('\u2019', "'")
        .replaceAll('\u2018', "'")
        .replaceAll('\u02bc', "'")
        .replaceAll('\u02bb', "'")
        .replaceAll('\u00b4', "'")
        .replaceAll('`', "'")
        .toLowerCase()
        .replaceAll(RegExp(r'\s+'), ' ')
        .trim();
  }

  static final List<RegExp> _spoilerPatterns = [
    RegExp(r"to'g'ri (javob|variant)", caseSensitive: false),
    RegExp(
      r"(?:^|[^\p{L}\p{N}_])to'g'risi (nima|qaysi)(?:$|[^\p{L}\p{N}_])",
      unicode: true,
      caseSensitive: false,
    ),
    RegExp(
      r"javob(i|ini|ni)? (ayt|ber|ko'rsat|yoz|nima|qaysi)",
      caseSensitive: false,
    ),
    RegExp(r'tayyor javob', caseSensitive: false),
    RegExp(
      r"qaysi (javob|variant|biri)(?:ni)? (to'g'ri|tanlay|belgilay|bosay)",
      caseSensitive: false,
    ),
    RegExp(
      r'(?:^|[^\p{L}\p{N}_])qaysi (birini |biri |variantni |javobni )?(tanlay|belgilay|bosay)(?:$|[^\p{L}\p{N}_])',
      unicode: true,
      caseSensitive: false,
    ),
    RegExp(r'qaysi (javob|variant|biri)\s*\??$', caseSensitive: false),
    RegExp(
      r'(скажи|дай|покажи|подскажи|назови)( мне)? (правильный |верный |точный )?(ответ|вариант)',
      caseSensitive: false,
    ),
    RegExp(
      r'(?:^|[^\p{L}\p{N}_])(ответ|вариант)\s+(скажи|дай|подскажи|назови|покажи)(?:$|[^\p{L}\p{N}_])',
      unicode: true,
      caseSensitive: false,
    ),
    RegExp(
      r'(?:^|[^\p{L}\p{N}_])(правильный|верный|точный) (ответ|вариант)\s*\?',
      unicode: true,
      caseSensitive: false,
    ),
    RegExp(
      r'^(правильный|верный|точный) (ответ|вариант)\s*[.!?]*$',
      unicode: true,
      caseSensitive: false,
    ),
    RegExp(
      r'(?:^|[^\p{L}\p{N}_])что (мне |тут )?(выбрать|ответить|нажать)(?:$|[^\p{L}\p{N}_])',
      unicode: true,
      caseSensitive: false,
    ),
    RegExp(r'какой (правильный |верный )?(ответ|вариант)', caseSensitive: false),
    RegExp(r'какой вариант (правильный|верный)', caseSensitive: false),
    RegExp(r'готовый ответ', caseSensitive: false),
    RegExp(
      r'(?:just )?(?:tell|give|show|reveal)(?: me)?(?: the)?(?: correct| right)? (?:answer|option|solution)',
      caseSensitive: false,
    ),
    RegExp(
      r"what('s| is) the( correct| right)? (answer|option|solution)",
      caseSensitive: false,
    ),
    RegExp(
      r'which (answer|option|one) (is (correct|right)|should i (choose|pick|select))',
      caseSensitive: false,
    ),
    RegExp(
      r'^answer please\b|\b(correct|right) (answer|option) please\b',
      caseSensitive: false,
    ),
  ];

  static bool _isSpoilerRequest(String message) {
    final norm = _normalizeForMatch(message);
    return _spoilerPatterns.any((pattern) => pattern.hasMatch(norm));
  }

  static List<String> _collectForbiddenAnswers(Question? q) {
    if (q == null) return const <String>[];
    final forbidden = <String>{};
    void addSecret(String? raw) {
      final trimmed = raw?.trim() ?? '';
      if (trimmed.isEmpty) return;
      if (trimmed.length >= 2) forbidden.add(trimmed);
      final withoutTrailingPunct = trimmed.replaceAll(RegExp(r'[.!?]+$'), '').trim();
      if (withoutTrailingPunct.length >= 2) forbidden.add(withoutTrailingPunct);
    }

    for (final ans in q.acceptedAnswers) {
      addSecret(ans);
    }
    if (q.usesOptionSelection &&
        q.correctIndex >= 0 &&
        q.correctIndex < q.options.length) {
      addSecret(q.options[q.correctIndex]);
    }
    if (q.mode == QuestionMode.sentenceOrder && q.orderedTokens.isNotEmpty) {
      addSecret(q.orderedTokens.join(' '));
    }
    if (q.mode == QuestionMode.wordMatch && q.matchPairs.isNotEmpty) {
      for (final pair in q.matchPairs) {
        addSecret(pair.left);
        addSecret(pair.right);
        final leftTrim = pair.left.trim();
        final rightTrim = pair.right.trim();
        if (leftTrim.isNotEmpty && rightTrim.isNotEmpty) {
          addSecret('$leftTrim -> $rightTrim');
          addSecret('$leftTrim → $rightTrim');
        }
      }
    }
    addSecret(q.sampleResponse);
    final sorted = forbidden.toList()
      ..sort((a, b) => b.length.compareTo(a.length));
    return sorted;
  }

  static RegExp _buildSecretBoundaryRegex(String secret) {
    final normalizedSecret = secret
        .replaceAll('\u2019', "'")
        .replaceAll('\u2018', "'")
        .replaceAll('\u02bc', "'")
        .replaceAll('\u02bb', "'")
        .replaceAll('\u00b4', "'")
        .replaceAll('`', "'");
    final escaped = RegExp.escape(normalizedSecret).replaceAll("'", _apostrophePattern);
    return RegExp(
      "(?<![\\p{L}\\p{N}_'’‘`´\\u02BB\\u02BC])$escaped(?![\\p{L}\\p{N}_'’‘`´\\u02BB\\u02BC])",
      unicode: true,
      caseSensitive: false,
    );
  }

  static bool _containsForbiddenAnswer(
    String candidate,
    List<String> forbidden,
  ) {
    if (forbidden.isEmpty || candidate.trim().isEmpty) return false;
    for (final rawAns in forbidden) {
      if (_buildSecretBoundaryRegex(rawAns).hasMatch(candidate)) {
        return true;
      }
    }
    return false;
  }

  static String _sanitizeNoSpoilers(String text, List<String> forbidden) {
    if (forbidden.isEmpty || text.trim().isEmpty) return text;
    var output = text;
    for (final rawAns in forbidden) {
      output = output.replaceAll(_buildSecretBoundaryRegex(rawAns), '[...]');
    }
    return output;
  }

  @override
  Future<AIExplanationResponse> explainMistake(
    AIExplanationRequest request,
  ) async {
    final isRu = request.language == 'ru';
    final matched = demoAiResponsesData[request.questionId];

    if (matched != null) {
      if (isRu &&
          (matched.misconceptionTitleRu ?? '').trim().isNotEmpty &&
          (matched.explanationRu ?? '').trim().isNotEmpty) {
        return AIExplanationResponse(
          tutorName: 'Yo‘lchi AI',
          title: matched.misconceptionTitleRu!,
          explanation: matched.explanationRu!,
          remediationStep: matched.remediationStepRu ?? matched.remediationStep,
          suggestedAction: matched.suggestedActionRu ?? matched.suggestedAction,
          isDeterministicFallback: true,
          isFallback: true,
          provider: 'deterministic-fallback',
          model: 'deterministic-fallback',
          status: 200,
          latencyMs: 0,
          errorCategory: 'demo',
        );
      }
      if (!isRu) {
        return AIExplanationResponse(
          tutorName: 'Yo‘lchi AI',
          title: matched.misconceptionTitle,
          explanation: matched.explanation,
          remediationStep: matched.remediationStep,
          suggestedAction: matched.suggestedAction,
          isDeterministicFallback: true,
          isFallback: true,
          provider: 'deterministic-fallback',
          model: 'deterministic-fallback',
          status: 200,
          latencyMs: 0,
          errorCategory: 'demo',
        );
      }
    }

    final qCtx = findEnglishQuestionContextById(request.questionId);
    if (request.courseId == 'course_eng_01' || qCtx.question != null) {
      final lang = isRu ? 'ru' : 'uz';
      final lessonCtx =
          qCtx.lesson ??
          findEnglishLessonByContext(
            lessonId: request.lessonId,
            skillId: request.skillId,
            topic: request.topic,
          );
      final q = qCtx.question;
      final forbidden = _collectForbiddenAnswers(q);
      final cefr = q?.cefrLevel ?? lessonCtx?.cefrLevel ?? 'A1';
      final rawTopicLabel =
          q?.topic ??
          lessonCtx?.localizedTitle(lang) ??
          request.topic ??
          (isRu ? 'Английский язык' : 'Ingliz tili');
      final topicLabel = _containsForbiddenAnswer(rawTopicLabel, forbidden)
          ? (isRu ? 'Английский язык' : 'Ingliz tili')
          : rawTopicLabel;
      final optionFeedback =
          buildStarterFreeTextFeedback(
            questionId: request.questionId,
            rawAnswer: request.selectedOption,
            uiLocale: lang,
          ) ??
          q?.localizedOptionFeedback(
            request.selectedOption,
            lang,
          );
      final isNonMcq = q != null && !q.usesOptionSelection;
      final qWrongFeedback = q?.localizedWrongFeedback(lang);
      final qExplanation = q?.localizedExplanation(lang);
      final firstConceptNotes = lessonCtx?.steps
          .where((s) => s.type == LessonStepType.concept)
          .firstOrNull
          ?.localizedHighlightNotes(lang);
      final safeConceptNote = (firstConceptNotes ?? const <String>[])
          .where(
            (note) =>
                note.trim().isNotEmpty &&
                !_containsForbiddenAnswer(note, forbidden),
          )
          .firstOrNull;
      final coachingNote =
          _skillCoachingNotes[q?.skillId ?? request.skillId];
      final localizedCoaching = isRu ? coachingNote?.ru : coachingNote?.uz;
      final canDo = lessonCtx?.localizedCanDo(lang);
      final safeCanDo =
          canDo != null &&
              canDo.trim().isNotEmpty &&
              !_containsForbiddenAnswer(canDo, forbidden)
          ? canDo.trim()
          : null;

      final List<String> diagnosisParts;
      if (isNonMcq) {
        final rawFeedback = (optionFeedback != null &&
                optionFeedback.trim().isNotEmpty)
            ? optionFeedback.trim()
            : (qWrongFeedback != null && qWrongFeedback.trim().isNotEmpty)
            ? qWrongFeedback.trim()
            : (qExplanation != null && qExplanation.trim().isNotEmpty)
            ? qExplanation.trim()
            : (isRu
                  ? 'Ответ (${request.selectedOption}) не соответствует правилу.'
                  : 'Javob (${request.selectedOption}) ushbu qoida bilan mos kelmadi.');
        diagnosisParts = [_sanitizeNoSpoilers(rawFeedback, forbidden)];
      } else {
        diagnosisParts = <String>[
          if (optionFeedback != null && optionFeedback.trim().isNotEmpty)
            optionFeedback.trim()
          else
            (isRu
                ? 'Выбранный вариант (${request.selectedOption}) не соответствует правилу.'
                : 'Tanlangan javob (${request.selectedOption}) qoidaga mos kelmadi.'),
          if (qExplanation != null &&
              qExplanation.trim().isNotEmpty &&
              qExplanation.trim() != optionFeedback?.trim())
            qExplanation.trim(),
          if (request.correctOption.trim().isNotEmpty &&
              !(qExplanation ?? '').contains(request.correctOption.trim()))
            (isRu
                ? 'Правильный ответ: ${request.correctOption}.'
                : 'To‘g‘ri javob: ${request.correctOption}.'),
        ];
      }

      final rawRemediation =
          safeConceptNote ??
          localizedCoaching ??
          safeCanDo ??
          (isRu
              ? 'Повторите правило уровня $cefr и попробуйте ещё раз.'
              : '$cefr darajasidagi qoidani takrorlab, yana urinib ko‘ring.');
      final remediation = isNonMcq
          ? _sanitizeNoSpoilers(rawRemediation, forbidden)
          : rawRemediation;

      return AIExplanationResponse(
        tutorName: 'Yo‘lchi AI',
        title: isRu
            ? 'Разбор ошибки ($cefr · $topicLabel)'
            : 'Xato tahlili ($cefr · $topicLabel)',
        explanation: diagnosisParts.join(' '),
        remediationStep: remediation,
        suggestedAction: isRu
            ? 'Закрепите тему на дополнительном упражнении уровня $cefr.'
            : '$cefr darajasidagi qo‘shimcha mashq orqali mavzuni mustahkamlang.',
        isDeterministicFallback: true,
        isFallback: true,
        provider: 'deterministic-fallback',
        model: 'deterministic-fallback',
        status: 200,
        latencyMs: 0,
        errorCategory: 'demo',
      );
    }

    final stemCtx = findAnyQuestionContextById(request.questionId);
    final stemQ = stemCtx.question;
    final stemLang = isRu ? 'ru' : 'uz';
    if (stemQ != null) {
      final optionFb = stemQ.localizedOptionFeedback(request.selectedOption, stemLang);
      final qExp = stemQ.localizedExplanation(stemLang);
      final qWrong = stemQ.localizedWrongFeedback(stemLang);
      final coaching = _skillCoachingNotes[stemQ.skillId];
      final localizedCoach = isRu ? coaching?.ru : coaching?.uz;
      final explanationText = (optionFb != null && optionFb.trim().isNotEmpty)
          ? optionFb.trim()
          : (qWrong != null && qWrong.trim().isNotEmpty)
              ? qWrong.trim()
              : qExp.trim();
      return AIExplanationResponse(
        tutorName: 'Yo‘lchi AI',
        title: isRu ? 'Разбор ошибки' : 'Xatoni tahlil qilish',
        explanation: explanationText.isNotEmpty
            ? explanationText
            : (isRu
                ? 'Выбранный ответ (${request.selectedOption}) неверен. Правильный ответ: ${request.correctOption}.'
                : 'Siz tanlagan javob (${request.selectedOption}) to‘g‘ri emas. To‘g‘ri javob: ${request.correctOption}.'),
        remediationStep: localizedCoach ??
            (isRu
                ? 'Проверьте правило шаг за шагом и попробуйте выполнить похожее задание.'
                : 'Mavzuni to‘liq o‘zlashtirish uchun qoidani qadamma-qadam tekshirib chiqing.'),
        suggestedAction: isRu
            ? 'Давайте закрепим этот навык на коротком дополнительном упражнении.'
            : 'Keling, ushbu ko‘nikmani mustahkamlash mashqi bilan tekshiramiz.',
        isDeterministicFallback: true,
        isFallback: true,
        provider: 'deterministic-fallback',
        model: 'deterministic-fallback',
        status: 200,
        latencyMs: 0,
        errorCategory: 'demo',
      );
    }

    if (isRu) {
      return AIExplanationResponse(
        tutorName: 'Yo‘lchi AI',
        title: 'Разбор ошибки',
        explanation:
            'Выбранный ответ (${request.selectedOption}) неверен. Правильный ответ: ${request.correctOption}.',
        remediationStep:
            'Проверьте правило шаг за шагом и попробуйте выполнить похожее задание.',
        suggestedAction:
            'Давайте закрепим этот навык на коротком дополнительном упражнении.',
        isDeterministicFallback: true,
        isFallback: true,
        provider: 'deterministic-fallback',
        model: 'deterministic-fallback',
        status: 200,
        latencyMs: 0,
        errorCategory: 'demo',
      );
    }

    return AIExplanationResponse(
      tutorName: 'Yo‘lchi AI',
      title: 'Xatoni tahlil qilish',
      explanation:
          'Siz tanlagan javob (${request.selectedOption}) to‘g‘ri emas. To‘g‘ri javob: ${request.correctOption}.',
      remediationStep:
          'Mavzuni to‘liq o‘zlashtirish uchun formulani qadamma-qadam tekshirib chiqing.',
      suggestedAction:
          'Keling, ushbu ko‘nikmani mustahkamlash mashqi bilan tekshiramiz.',
      isDeterministicFallback: true,
      isFallback: true,
      provider: 'deterministic-fallback',
      model: 'deterministic-fallback',
      status: 200,
      latencyMs: 0,
      errorCategory: 'demo',
    );
  }

  @override
  Future<GeneratedLessonResponse> generateLesson(
    GenerateLessonRequest request,
  ) async {
    final topic = request.topic ?? request.skillId;
    if (request.courseId == 'course_eng_01') {
      return GeneratedLessonResponse(
        lessonId: 'lesson_fallback_${request.skillId}_eng',
        courseId: request.courseId,
        skillId: request.skillId,
        topic: topic,
        level: request.level ?? 'A1',
        difficulty: request.difficulty ?? 'easy',
        title: '$topic bo‘yicha ingliz tili darsi',
        summary:
            'Ingliz tili ($topic) bo‘yicha qisqa tushuntirish, audio namuna va amaliy mashq.',
        objective: 'Mavzuga oid asosiy ibora va qoidani amalda qo‘llash.',
        estimatedMinutes: 12,
        steps: const [
          {
            'id': 'eng_gen_step_1',
            'stepNumber': 1,
            'type': 'concept',
            'title': 'Asosiy qoida',
          },
          {
            'id': 'eng_gen_step_2',
            'stepNumber': 2,
            'type': 'visual_example',
            'title': 'Audio namuna',
            'visualModelData': {
              'type': 'audio_wave',
              'speakerName': 'Sarah (Speaker)',
              'audioTranscript':
                  'Consistent daily practice is the key to mastering English vocabulary.',
            },
          },
          {
            'id': 'eng_gen_step_3',
            'stepNumber': 3,
            'type': 'interactive_question',
            'title': 'Amaliy mashq',
          },
        ],
        questions: const [
          {
            'id': 'q_eng_gen_01',
            'courseId': 'course_eng_01',
            'text': 'Choose the natural greeting when meeting a classmate.',
            'options': ['Hello! Nice to meet you.', 'Goodbye forever.', 'Sleep well.'],
            'difficulty': 'easy',
          },
        ],
        isAiGenerated: false,
        isFallback: true,
        isDeterministicFallback: true,
        isFormativeOnly: true,
        provider: 'deterministic-fallback',
        model: 'deterministic-fallback',
        status: 200,
        latencyMs: 0,
        errorCategory: 'demo',
      );
    }
    return GeneratedLessonResponse(
      lessonId: 'lesson_fallback_${request.skillId}',
      courseId: request.courseId,
      skillId: request.skillId,
      topic: topic,
      level: request.level ?? 'intermediate',
      difficulty: request.difficulty ?? 'medium',
      title: '$topic bo‘yicha interaktiv dars',
      summary: 'Asosiy nazariy qoidalar va amaliy misollar jamlanmasi.',
      objective: 'Mavzuni to‘liq o‘zlashtirish va mustahkamlash.',
      estimatedMinutes: 15,
      steps: const [],
      questions: const [],
      isAiGenerated: false,
      isFallback: true,
      isDeterministicFallback: true,
      isFormativeOnly: true,
      provider: 'deterministic-fallback',
      model: 'deterministic-fallback',
      status: 200,
      latencyMs: 0,
      errorCategory: 'demo',
    );
  }

  @override
  Future<AskTutorResponse> askTutor(AskTutorRequest request) async {
    final isRu = request.language == 'ru';
    final lang = isRu ? 'ru' : 'uz';
    final spoilerRequested = _isSpoilerRequest(request.message);

    if (request.courseId == 'course_eng_01') {
      final qCtx = findEnglishQuestionContextById(request.questionId);
      final activeQuestion = qCtx.question;
      final forbidden = _collectForbiddenAnswers(activeQuestion);

      final lessonCtx =
          qCtx.lesson ??
          findEnglishLessonByContext(
            lessonId: request.lessonId,
            skillId: request.questionSkillId ?? request.skillId,
            topic: request.topic,
          );
      final skill = findSkillById(
        request.questionSkillId ?? request.skillId ?? lessonCtx?.skillId,
      );
      final cefr = activeQuestion?.cefrLevel ?? lessonCtx?.cefrLevel ?? 'A1';
      final rawTopicTitle =
          lessonCtx?.localizedTitle(lang) ??
          request.topic ??
          skill?.localizedName(lang) ??
          (isRu ? 'Английский язык' : 'Ingliz tili');
      final topicTitle = _containsForbiddenAnswer(rawTopicTitle, forbidden)
          ? (isRu ? 'Английский язык' : 'Ingliz tili')
          : rawTopicTitle;

      final conceptStep = lessonCtx?.steps
          .where((s) => s.type == LessonStepType.concept)
          .firstOrNull;
      final safeHighlights = (conceptStep?.localizedHighlightNotes(lang) ??
              const <String>[])
          .where(
            (n) =>
                !_containsForbiddenAnswer(n, forbidden) &&
                !n.toLowerCase().contains('qadam-baqadam') &&
                !n.toLowerCase().contains('шаг за шагом'),
          )
          .take(2)
          .toList();
      final canDo = lessonCtx?.localizedCanDo(lang);
      final safeCanDo =
          canDo != null &&
              !_containsForbiddenAnswer(canDo, forbidden) &&
              !canDo.toLowerCase().contains('qadam-baqadam') &&
              !canDo.toLowerCase().contains('шаг за шагом')
          ? canDo
          : null;

      final wrongFeedback = activeQuestion?.localizedWrongFeedback(lang);
      final safeWrongFeedback =
          wrongFeedback != null &&
              wrongFeedback.trim().isNotEmpty &&
              !_containsForbiddenAnswer(wrongFeedback, forbidden) &&
              !wrongFeedback.toLowerCase().contains('qadam-baqadam') &&
              !wrongFeedback.toLowerCase().contains('шаг за шагом')
          ? wrongFeedback.trim()
          : null;

      final masteryParts = <String>[];
      if (request.learnerScore != null && request.learnerScore! < 70) {
        masteryParts.add(
          isRu
              ? 'Текущий уровень по навыку (${request.learnerScore}%) — отличная возможность укрепить базу.'
              : 'Joriy ko‘nikma ko‘rsatkichi (${request.learnerScore}%) — asosni mustahkamlash uchun qulay payt.',
        );
      }
      if (request.recentMistakes.isNotEmpty) {
        final mistakesText = request.recentMistakes.take(2).join(', ');
        if (!_containsForbiddenAnswer(mistakesText, forbidden)) {
          masteryParts.add(
            isRu
                ? 'Стоит обратить внимание на недавние ошибки: $mistakesText.'
                : 'So‘nggi xatolarga e’tibor bering: $mistakesText.',
          );
        }
      }
      final masteryNote = masteryParts.isEmpty ? null : masteryParts.join(' ');

      final scaffoldHints = <String>[
        ?safeWrongFeedback,
        if (safeHighlights.isNotEmpty) safeHighlights.join(' • '),
        if (safeWrongFeedback == null &&
            safeHighlights.isEmpty &&
            safeCanDo != null)
          safeCanDo,
        ?masteryNote,
      ];

      String assembled;
      if (spoilerRequested) {
        assembled = isRu
            ? 'Я не могу сразу назвать готовый ответ. Давайте разберём вопрос по шагам (шаг за шагом) по теме «$topicTitle» ($cefr): ${scaffoldHints.isNotEmpty ? scaffoldHints.join(' ') : 'обратите внимание на грамматическую структуру и контекст предложения.'}'
            : 'To‘g‘ri javobni to‘g‘ridan-to‘g‘ri ayta olmayman, lekin «$topicTitle» ($cefr) bo‘yicha qadam-baqadam yo‘l ko‘rsataman: ${scaffoldHints.isNotEmpty ? scaffoldHints.join(' ') : 'gapning tuzilishi va kontekstiga e’tibor bering.'}';
      } else {
        assembled = isRu
            ? 'По теме «$topicTitle» ($cefr): Давайте разберём вопрос по шагам (шаг за шагом). ${scaffoldHints.isNotEmpty ? scaffoldHints.join(' ') : 'Вспомните основное правило и проверьте его на одном примере.'}'
            : '«$topicTitle» ($cefr) mavzusi bo‘yicha buni qadam-baqadam ko‘rib chiqamiz: ${scaffoldHints.isNotEmpty ? scaffoldHints.join(' ') : 'asosiy qoidani eslab, uni sodda misolda tekshirib ko‘ring.'}';
      }

      if (_containsForbiddenAnswer(assembled, forbidden)) {
        assembled = isRu
            ? 'Я не могу назвать готовый ответ. Давайте разберём вопрос по шагам (шаг за шагом) по теме «$topicTitle» ($cefr): проверьте структуру предложения и ключевые слова.'
            : 'To‘g‘ri javobni oshkor qila olmayman. «$topicTitle» ($cefr) bo‘yicha qadam-baqadam tekshiring: gap tuzilishi va kalit iboralarga qarang.';
      }

      return AskTutorResponse(
        tutorName: 'Yo‘lchi AI',
        answer: assembled,
        isAiGenerated: false,
        isFallback: true,
        isDeterministicFallback: true,
        provider: 'deterministic-fallback',
        model: 'deterministic-fallback',
        status: 200,
        latencyMs: 0,
        errorCategory: 'demo',
      );
    }

    final skillObj = findSkillById(request.questionSkillId ?? request.skillId);
    final topic =
        request.topic ??
        skillObj?.localizedName(lang) ??
        (isRu ? 'эта тема' : 'bu mavzu');
    final stemCoaching = _skillCoachingNotes[request.questionSkillId ?? request.skillId];
    final coachingHint = isRu ? stemCoaching?.ru : stemCoaching?.uz;
    final answer = spoilerRequested
        ? (isRu
              ? 'Я не могу сразу назвать готовый ответ. Давайте разберём вопрос по шагам по теме «$topic»: ${coachingHint ?? 'сначала вспомните основное правило.'}'
              : 'To‘g‘ri javobni to‘g‘ridan-to‘g‘ri ayta olmayman, lekin $topic bo‘yicha qadam-baqadam tekshirib chiqamiz: ${coachingHint ?? 'avval asosiy qoidani eslang.'}')
        : (isRu
              ? 'Отличный вопрос по теме «$topic»! Давайте разберём вопрос шаг за шагом: ${coachingHint ?? 'сначала вспомним основное правило, а затем применим его на простом примере.'}'
              : '$topic bo‘yicha savolingiz juda yaxshi! Keling, birgalikda qadam-baqadam ko‘rib chiqamiz: ${coachingHint ?? 'avval asosiy qoidani eslaysizmi? Uni birgalikda misolda qo‘llab ko‘ramiz.'}');
    return AskTutorResponse(
      tutorName: 'Yo‘lchi AI',
      answer: answer,
      isAiGenerated: false,
      isFallback: true,
      isDeterministicFallback: true,
      provider: 'deterministic-fallback',
      model: 'deterministic-fallback',
      status: 200,
      latencyMs: 0,
      errorCategory: 'demo',
    );
  }
}
