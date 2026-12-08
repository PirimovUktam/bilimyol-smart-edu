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
      forbidden.add(trimmed);
      final withoutTrailingPunct = trimmed.replaceAll(RegExp(r'[.!?]+$'), '').trim();
      if (withoutTrailingPunct.isNotEmpty) forbidden.add(withoutTrailingPunct);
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
    final mathFunc01Matched = findMathFunc01OptionFeedback(
      request.questionId,
      request.selectedOption,
    );
    final matched =
        mathFunc01Matched ??
        ((request.questionId == 'q_math_func_01_step' ||
                request.questionId == 'q_math_func_01_lesson')
            ? null
            : demoAiResponsesData[request.questionId]);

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
          'Mavzuni to‘liq o‘zlashtirish uchun qoidani qadamma-qadam tekshirib chiqing.',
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

  static Map<String, dynamic> _buildPermutedQuestion(
    Map<String, dynamic> raw, {
    required int questionIndex,
    bool avoidIndexZero = false,
  }) {
    final id = (raw['id'] as String?) ?? 'q_demo_$questionIndex';
    final mode = (raw['mode'] as String?) ?? 'multiple_choice';
    final base = <String, dynamic>{
      ...raw,
      'practiceItemId': raw['practiceItemId'] ?? id,
      'isFormativeOnly': true,
      'isAiGenerated': false,
      'isDeterministicFallback': true,
      'provider': 'deterministic-fallback',
      'model': 'deterministic-fallback',
    };
    if (mode == 'text_input') {
      return base;
    }

    final rawOptions = List<String>.from(
      (raw['options'] as List? ?? const <dynamic>[]).map((e) => e.toString()),
    );
    if (rawOptions.length < 2) {
      return base;
    }

    final origCorrect = ((raw['correctIndex'] as num?)?.toInt() ?? 0).clamp(
      0,
      rawOptions.length - 1,
    );
    var hash = 2166136261;
    for (final unit in id.codeUnits) {
      hash ^= unit;
      hash = (hash * 16777619) & 0x7fffffff;
    }

    final indices = List<int>.generate(rawOptions.length, (i) => i);
    var seed = hash == 0 ? 1 : hash;
    for (var i = indices.length - 1; i > 0; i--) {
      seed = ((seed * 1103515245) + 12345) & 0x7fffffff;
      final j = seed % (i + 1);
      final tmp = indices[i];
      indices[i] = indices[j];
      indices[j] = tmp;
    }

    var newCorrect = indices.indexOf(origCorrect);
    if (avoidIndexZero && newCorrect == 0 && rawOptions.length > 1) {
      final swapTarget = 1 + (hash % (rawOptions.length - 1));
      final tmp = indices[0];
      indices[0] = indices[swapTarget];
      indices[swapTarget] = tmp;
      newCorrect = swapTarget;
    }

    return <String, dynamic>{
      ...base,
      'options': [for (final idx in indices) rawOptions[idx]],
      'correctIndex': newCorrect,
    };
  }

  static List<Map<String, dynamic>> _finalizeQuestions(
    List<Map<String, dynamic>> rawQuestions,
    int? requestedCount,
  ) {
    final permuted = <Map<String, dynamic>>[];
    var zeroCount = 0;
    var hasSeenMcq = false;
    for (var i = 0; i < rawQuestions.length; i++) {
      final isMcq = rawQuestions[i]['mode'] != 'text_input';
      final avoidZero = isMcq && (!hasSeenMcq || zeroCount >= 1);
      if (isMcq) {
        hasSeenMcq = true;
      }
      final mapped = _buildPermutedQuestion(
        rawQuestions[i],
        questionIndex: i,
        avoidIndexZero: avoidZero,
      );
      if (mapped['mode'] != 'text_input' && mapped['correctIndex'] == 0) {
        zeroCount++;
      }
      permuted.add(mapped);
    }
    if (requestedCount == null || requestedCount <= 0) {
      return permuted;
    }
    final limit = requestedCount.clamp(1, permuted.length);
    return permuted.take(limit).toList(growable: false);
  }

  @override
  Future<GeneratedLessonResponse> generateLesson(
    GenerateLessonRequest request,
  ) async {
    final isRu = request.language == 'ru';
    final topic = (request.topic != null && request.topic!.trim().isNotEmpty)
        ? request.topic!.trim()
        : request.skillId;
    final difficulty =
        (request.difficulty != null && request.difficulty!.trim().isNotEmpty)
        ? request.difficulty!.trim()
        : 'medium';

    if (request.courseId == 'course_eng_01') {
      final questions = _finalizeQuestions(
        [
          {
            'id': 'q_eng_gen_01',
            'courseId': 'course_eng_01',
            'skillId': request.skillId,
            'text': isRu
                ? 'Выберите естественное приветствие при встрече с одноклассником:'
                : 'Choose the natural greeting when meeting a classmate.',
            'options': const [
              'Hello! Nice to meet you.',
              'Goodbye forever.',
              'Sleep well.',
              'See you last year.',
            ],
            'correctIndex': 0,
            'explanation': isRu
                ? '«Hello! Nice to meet you.» — вежливое и естественное приветствие при встрече.'
                : '«Hello! Nice to meet you.» uchrashganda ishlatiladigan tabiiy salomlashuv iborasidir.',
            'difficulty': 'easy',
          },
          {
            'id': 'q_eng_gen_02',
            'courseId': 'course_eng_01',
            'skillId': request.skillId,
            'text': isRu
                ? 'Выберите верное слово: "She has a very ___ understanding of the topic."'
                : 'Choose the correct word: "She has a very ___ understanding of the topic."',
            'options': const ['deep', 'deeply', 'depth', 'deepness'],
            'correctIndex': 0,
            'explanation': isRu
                ? 'Перед существительным «understanding» требуется прилагательное «deep».'
                : 'Otdan oldin sifat keladi: "deep understanding".',
            'difficulty': difficulty,
          },
          {
            'id': 'q_eng_gen_03',
            'courseId': 'course_eng_01',
            'skillId': request.skillId,
            'text': isRu
                ? 'Какой синоним ближе всего к слову "crucial"?'
                : 'What is the synonym of "crucial"?',
            'options': const [
              'Extremely important',
              'Simple',
              'Unnecessary',
              'Small',
            ],
            'correctIndex': 0,
            'explanation': isRu
                ? '«Crucial» означает «крайне важный» (Extremely important).'
                : '«Crucial» — «nihoyatda muhim» (Extremely important) ma’nosini bildiradi.',
            'difficulty': difficulty,
          },
        ],
        request.questionCount,
      );

      return GeneratedLessonResponse(
        lessonId: 'lesson_fallback_${request.skillId}_eng',
        courseId: request.courseId,
        skillId: request.skillId,
        topic: topic,
        level: request.level ?? 'A1',
        difficulty: request.difficulty ?? 'easy',
        title: isRu
            ? 'Урок английского языка по теме «$topic»'
            : '$topic bo‘yicha ingliz tili darsi',
        summary: isRu
            ? 'Краткое объяснение по теме «$topic», аудиопример и практическое задание.'
            : 'Ingliz tili ($topic) bo‘yicha qisqa tushuntirish, audio namuna va amaliy mashq.',
        objective: isRu
            ? 'Применить ключевые выражения и грамматическое правило на практике.'
            : 'Mavzuga oid asosiy ibora va qoidani amalda qo‘llash.',
        estimatedMinutes: 12,
        steps: [
          {
            'id': 'eng_gen_step_1',
            'stepNumber': 1,
            'type': 'concept',
            'title': isRu ? '1. Основное правило и лексика' : '1. Asosiy qoida',
            'content': isRu
                ? 'Обращайте внимание на ключевые слова и контекст диалога, а не только на отдельные слова.'
                : 'Ingliz tilida mazmunni to‘liq tushunish uchun kalit so‘zlar va kontekstga e’tibor bering.',
            'highlightNotes': isRu
                ? const [
                    'Выделяйте ключевые фразы',
                    'Проверяйте время и согласование',
                  ]
                : const [
                    'Kalit iboralarni ajrating',
                    'Zamon va ega-kesim mosligini tekshiring',
                  ],
          },
          {
            'id': 'eng_gen_step_2',
            'stepNumber': 2,
            'type': 'visual_example',
            'title': isRu ? '2. Аудиопример' : '2. Audio namuna',
            'content': isRu
                ? 'Прослушайте и разберите произношение ключевой фразы:'
                : 'Quyidagi audio namuna va talaffuz matnini ko‘rib chiqing:',
            'visualModelData': const {
              'type': 'audio_wave',
              'speakerName': 'Sarah (Speaker)',
              'audioTranscript':
                  'Consistent daily practice is the key to mastering English vocabulary.',
            },
          },
          {
            'id': 'eng_gen_step_3',
            'stepNumber': 3,
            'type': 'concept',
            'title': isRu ? '3. Практическое применение' : '3. Amaliy qo‘llanish',
            'content': isRu
                ? 'Используйте вежливые приветствия и точные прилагательные в коротких диалогах.'
                : 'Kundalik muloqotda tabiiy salomlashuv va to‘g‘ri sifat shakllarini qo‘llang.',
          },
          {
            'id': 'eng_gen_step_4',
            'stepNumber': 4,
            'type': 'interactive_question',
            'title': isRu ? '4. Практическое задание' : '4. Amaliy mashq',
            'content': isRu
                ? 'Выберите правильный ответ для закрепления темы.'
                : 'Mavzuni mustahkamlash uchun quyidagi savolga javob bering.',
          },
        ],
        questions: questions,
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

    if (request.courseId == 'course_it') {
      if (request.skillId == 'skill_it_web') {
        final questions = _finalizeQuestions(
          [
            {
              'id': 'q_it_web_gen_02',
              'courseId': 'course_it',
              'skillId': 'skill_it_web',
              'mode': 'text_input',
              'evaluationMode': 'code_exact',
              'formulaLatex': 'h1 {\n  ___: #0F172A;\n}',
              'text': isRu
                  ? 'Впишите недостающее CSS-свойство для задания цвета текста (вместо ___):'
                  : 'Matn rangini belgilovchi yetishmayotgan CSS xossa nomini yozing (___ o‘rniga):',
              'options': const <String>[],
              'acceptedAnswers': const ['color'],
              'explanation': isRu
                  ? 'Цвет текста в CSS задаётся свойством `color`.'
                  : 'CSS’da matn rangi `color` xossasi bilan beriladi.',
              'difficulty': difficulty,
            },
            {
              'id': 'q_it_web_gen_01',
              'courseId': 'course_it',
              'skillId': 'skill_it_web',
              'text': isRu
                  ? 'Какой тег в HTML5 является одиночным (void) и пишется без закрывающего тега?'
                  : 'HTML5 standartida qaysi teg toq (void) element hisoblanadi va yopiluvchi tegsiz yoziladi?',
              'options': const ['<img>', '<h1>', '<main>', '<p>'],
              'correctIndex': 0,
              'explanation': isRu
                  ? 'В HTML5 теги `<img>`, `<br>` и `<input>` — одиночные (void) элементы.'
                  : 'HTML5’da `<img>`, `<br>` va `<input>` toq (void) elementlardir.',
              'difficulty': 'easy',
            },
            {
              'id': 'q_it_web_gen_03',
              'courseId': 'course_it',
              'skillId': 'skill_it_web',
              'text': isRu
                  ? 'Какой атрибут тега `<a>` задаёт адрес ссылки в HTML?'
                  : 'HTML’da `<a>` tegi manzilini qaysi atribut belgilaydi?',
              'options': const ['href', 'alt', 'id', 'class'],
              'correctIndex': 0,
              'explanation': isRu
                  ? 'Адрес гиперссылки указывается в атрибуте `href`.'
                  : 'Giperhavola manzili `href` atributida yoziladi.',
              'difficulty': difficulty,
            },
          ],
          request.questionCount,
        );

        return GeneratedLessonResponse(
          lessonId: 'lesson_fallback_${request.skillId}_it',
          courseId: request.courseId,
          skillId: request.skillId,
          topic: topic,
          level: request.level ?? 'intermediate',
          difficulty: difficulty,
          title: isRu
              ? 'Интерактивный урок по веб-разработке: $topic'
              : '$topic bo‘yicha veb dasturlash darsi',
          summary: isRu
              ? 'Семантические теги HTML, одиночные void-элементы, ссылки и стилизация CSS.'
              : 'HTML semantik teglari, toq (void) elementlar, havolalar va CSS uslublash asoslari.',
          objective: isRu
              ? 'Уметь читать HTML-разметку и применять базовые CSS-свойства.'
              : 'HTML sahifa tuzilmasi va CSS xossalarini amalda to‘g‘ri qo‘llash.',
          estimatedMinutes: 14,
          steps: [
            {
              'id': 'it_web_step_1',
              'stepNumber': 1,
              'type': 'concept',
              'title': isRu
                  ? '1. Семантические теги HTML и void-элементы'
                  : '1. Semantik HTML teglari va void elementlar',
              'content': isRu
                  ? 'Парные теги `<main>`, `<h1>`, `<p>` имеют закрывающий тег, а одиночные void-элементы `<img>`, `<br>`, `<input>` записываются без закрывающего тега.'
                  : 'Juft teglar (`<main>`, `<h1>`, `<p>`) yopiluvchi tegga ega, toq (void) elementlar (`<img>`, `<br>`, `<input>`) esa yopiluvchi tegsiz yoziladi.',
              'highlightNotes': isRu
                  ? const [
                      '`<a href="...">` задаёт адрес ссылки',
                      '`<img>` использует атрибуты `src` и `alt`',
                    ]
                  : const [
                      '`<a href="...">` giperhavola manzilini belgilaydi',
                      '`<img>` uchun `src` va `alt` atributlari ishlatiladi',
                    ],
            },
            {
              'id': 'it_web_step_2',
              'stepNumber': 2,
              'type': 'visual_example',
              'title': isRu ? '2. Пример HTML и CSS' : '2. HTML va CSS kod namunasi',
              'content': isRu
                  ? 'Изучите структуру HTML и правило CSS:\n```html\n<main>\n  <h1>Моя страница</h1>\n  <a href="/courses">Курсы</a>\n  <img src="photo.png" alt="Пример">\n</main>\n```\n```css\nh1 {\n  color: #0F172A;\n  padding: 12px;\n}\n```'
                  : 'Quyidagi HTML va CSS kodini ko‘zdan kechiring:\n```html\n<main>\n  <h1>Mening sahifam</h1>\n  <a href="/kurslar">Kurslar</a>\n  <img src="rasm.png" alt="Namuna">\n</main>\n```\n```css\nh1 {\n  color: #0F172A;\n  padding: 12px;\n}\n```',
            },
            {
              'id': 'it_web_step_3',
              'stepNumber': 3,
              'type': 'concept',
              'title': isRu ? '3. Свойства CSS' : '3. CSS uslublash qoidalari',
              'content': isRu
                  ? 'Свойство `color` задаёт цвет текста, `margin` — внешний отступ, а `padding` — внутренний отступ элемента.'
                  : 'CSS’da `color` matn rangini, `margin` tashqi masofani, `padding` esa ichki bo‘shliqni boshqaradi.',
            },
            {
              'id': 'it_web_step_4',
              'stepNumber': 4,
              'type': 'interactive_question',
              'title': isRu ? '4. Практическое задание' : '4. Amaliy kod mashqi',
              'content': isRu
                  ? 'Проверьте понимание HTML-тегов и CSS-свойств.'
                  : 'HTML teglari va CSS xossalarini amalda sinab ko‘ring.',
            },
          ],
          questions: questions,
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

      // skill_it_python (default IT)
      final questions = _finalizeQuestions(
        [
          {
            'id': 'q_it_py_gen_02',
            'courseId': 'course_it',
            'skillId': request.skillId,
            'mode': 'text_input',
            'evaluationMode': 'code_exact',
            'formulaLatex': 'name = "Salom"\nprint(name)',
            'text': isRu
                ? 'Напишите точный вывод команды `print(name)`:'
                : '`print(name)` buyrug‘i ekranga chiqaradigan aniq natijani yozing:',
            'options': const <String>[],
            'acceptedAnswers': const ['Salom', '"Salom"', "'Salom'"],
            'explanation': isRu
                ? 'Функция `print(...)` выводит значение строки `name` без кавычек: `Salom`.'
                : '`print(...)` funksiyasi qo‘shtirnoqsiz satr qiymatini chiqaradi: `Salom`.',
            'difficulty': difficulty,
          },
          {
            'id': 'q_it_py_gen_01',
            'courseId': 'course_it',
            'skillId': request.skillId,
            'formulaLatex': 'x = 4\ny = x * 2 + 1\nprint(y)',
            'text': isRu
                ? 'Что выведет этот код на Python?'
                : 'Ushbu Python kodi ekranga qanday natija chiqaradi?',
            'options': const ['9', '7', '8', '42'],
            'correctIndex': 0,
            'explanation': isRu
                ? 'Сначала `y = 4 * 2 + 1 = 9`, затем `print(y)` выводит `9`.'
                : 'Avval `y = 4 * 2 + 1 = 9` hisoblanadi, so‘ng `print(y)` ekranga `9` chiqaradi.',
            'difficulty': 'easy',
          },
          {
            'id': 'q_it_py_gen_03',
            'courseId': 'course_it',
            'skillId': request.skillId,
            'text': isRu
                ? 'Какая последовательность чисел получается в Python при `for i in range(4):`?'
                : 'Python’da `for i in range(4):` sikli qaysi sonlarni ketma-ket beradi?',
            'options': const [
              '0, 1, 2, 3',
              '1, 2, 3, 4',
              '0, 1, 2, 3, 4',
              '1, 2, 3',
            ],
            'correctIndex': 0,
            'explanation': isRu
                ? '`range(4)` генерирует целые числа от `0` до `3` включительно (4 элемента).'
                : '`range(4)` 0 dan 3 gacha bo‘lgan 4 ta butun sonni beradi.',
            'difficulty': difficulty,
          },
        ],
        request.questionCount,
      );

      return GeneratedLessonResponse(
        lessonId: 'lesson_fallback_${request.skillId}_it',
        courseId: request.courseId,
        skillId: request.skillId,
        topic: topic,
        level: request.level ?? 'intermediate',
        difficulty: difficulty,
        title: isRu
            ? 'Интерактивный урок Python: $topic'
            : '$topic bo‘yicha Python va dasturlash darsi',
        summary: isRu
            ? 'Переменные, типы данных, циклы Python и прогнозирование вывода программы.'
            : 'Python o‘zgaruvchilari, ma’lumot turlari, sikllar va kod natijasini tahlil qilish.',
        objective: isRu
            ? 'Понимать синтаксис Python и предсказывать результат выполнения кода.'
            : 'Python kodini o‘qish, tahlil qilish va natijasini to‘g‘ri aniqlash.',
        estimatedMinutes: 15,
        steps: [
          {
            'id': 'it_py_step_1',
            'stepNumber': 1,
            'type': 'concept',
            'title': isRu
                ? '1. Переменные и типы данных в Python'
                : '1. Python’da o‘zgaruvchilar va ma’lumot turlari',
            'content': isRu
                ? 'В Python перед переменной не пишут `int` или `var` — тип определяется автоматически по значению (`42` — `int`, `"Ali"` — `str`).'
                : 'Python dinamik tiplash tili bo‘lib, o‘zgaruvchiga qiymat `nom = qiymat` ko‘rinishida beriladi (`42` — `int`, `"Ali"` — `str`).',
            'highlightNotes': isRu
                ? const [
                    'Оператор `=` присваивает значение, `==` проверяет равенство',
                    '`range(n)` перебирает числа от `0` до `n - 1`',
                  ]
                : const [
                    '`=` qiymat yuklaydi, `==` tenglikni tekshiradi',
                    '`range(n)` 0 dan n−1 gacha sonlarni beradi',
                  ],
          },
          {
            'id': 'it_py_step_2',
            'stepNumber': 2,
            'type': 'visual_example',
            'title': isRu ? '2. Пример кода Python' : '2. Python kod namunasi',
            'content': isRu
                ? 'Проследите выполнение цикла:\n```python\nfor i in range(3):\n    print(i * 2)\n```\nНа экран последовательно выведутся числа `0`, `2`, `4`.'
                : 'Quyidagi Python siklining bajarilishini kuzating:\n```python\nfor i in range(3):\n    print(i * 2)\n```\nNatija ketma-ket `0`, `2`, `4` ko‘rinishida chiqadi.',
          },
          {
            'id': 'it_py_step_3',
            'stepNumber': 3,
            'type': 'concept',
            'title': isRu
                ? '3. Чтение вывода программы'
                : '3. Dastur chiqishini tekshirish',
            'content': isRu
                ? 'Функция `print(...)` выводит значение выражения, а строковые кавычки в итоговом выводе не печатаются.'
                : '`print(...)` funksiyasi ifoda natijasini ekranga chiqaradi, satr qo‘shtirnoqlari esa natijada ko‘rinmaydi.',
          },
          {
            'id': 'it_py_step_4',
            'stepNumber': 4,
            'type': 'interactive_question',
            'title': isRu ? '4. Практическое задание' : '4. Amaliy kod mashqi',
            'content': isRu
                ? 'Определите вывод программы на Python.'
                : 'Python kodi natijasini aniqlang.',
          },
        ],
        questions: questions,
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

    if (request.courseId == 'course_logic') {
      if (request.skillId == 'skill_logic_puzzles') {
        final questions = _finalizeQuestions(
          [
            {
              'id': 'q_logic_puz_gen_01',
              'courseId': 'course_logic',
              'skillId': 'skill_logic_puzzles',
              'text': isRu
                  ? 'Если верны утверждения A → B и B → C, какой вывод обязательно верен?'
                  : 'Agar A → B va B → C shartlari rost bo‘lsa, qaysi xulosa albatta to‘g‘ri?',
              'options': const ['A → C', 'C → A', 'B → A', 'C → B'],
              'correctIndex': 0,
              'explanation': isRu
                  ? 'По правилу транзитивности из A → B и B → C следует A → C.'
                  : 'Tranzitivlik qoidasiga ko‘ra A → B va B → C dan A → C kelib chiqadi.',
              'difficulty': 'easy',
            },
            {
              'id': 'q_logic_puz_gen_02',
              'courseId': 'course_logic',
              'skillId': 'skill_logic_puzzles',
              'text': isRu
                  ? '«Если идёт дождь, дорога мокрая». Дорога мокрая. Какой вывод о дожде достоверен?'
                  : '«Agar yomg‘ir yog‘sa, yo‘l nam bo‘ladi». Yo‘l nam. Yomg‘ir haqida qaysi xulosa aniq?',
              'options': isRu
                  ? const [
                      'Нельзя точно определить, шёл ли дождь',
                      'Дождь точно шёл',
                      'Дождь никогда не шёл',
                      'Дорога мокрая только из-за дождя',
                    ]
                  : const [
                      'Yomg‘ir yog‘gan-yog‘maganini aniq aytib bo‘lmaydi',
                      'Yomg‘ir albatta yog‘gan',
                      'Yomg‘ir umuman yog‘magan',
                      'Yo‘l faqat yomg‘irdan nam bo‘ladi',
                    ],
              'correctIndex': 0,
              'explanation': isRu
                  ? 'Дорога могла стать мокрой и по другой причине (например, полив).'
                  : 'Yo‘l boshqa sababdan (masalan, suv sepilganidan) ham nam bo‘lishi mumkin.',
              'difficulty': difficulty,
            },
            {
              'id': 'q_logic_puz_gen_03',
              'courseId': 'course_logic',
              'skillId': 'skill_logic_puzzles',
              'text': isRu
                  ? 'Все квадраты — многоугольники. Фигура K — квадрат. Какой вывод верен?'
                  : 'Barcha kvadratlar — ko‘pburchak. K shakli — kvadrat. Qaysi xulosa to‘g‘ri?',
              'options': isRu
                  ? const [
                      'Фигура K — многоугольник',
                      'Фигура K — круг',
                      'Недостаточно данных',
                      'Вывод невозможен',
                    ]
                  : const [
                      'K shakli — ko‘pburchak',
                      'K shakli — doira',
                      'Ma’lumot yetarli emas',
                      'Xulosa chiqarib bo‘lmaydi',
                    ],
              'correctIndex': 0,
              'explanation': isRu
                  ? 'Свойство всего множества (квадраты) переносится на каждый элемент (K).'
                  : 'Umumiy qoida har bir kvadratga tegishli bo‘lgani uchun K ham ko‘pburchakdir.',
              'difficulty': difficulty,
            },
          ],
          request.questionCount,
        );

        return GeneratedLessonResponse(
          lessonId: 'lesson_fallback_${request.skillId}_logic',
          courseId: request.courseId,
          skillId: request.skillId,
          topic: topic,
          level: request.level ?? 'intermediate',
          difficulty: difficulty,
          title: isRu
              ? 'Урок логической дедукции: $topic'
              : '$topic bo‘yicha mantiqiy deduksiya darsi',
          summary: isRu
              ? 'Условные суждения, силлогизмы и метод исключения в логических таблицах.'
              : 'Shartli mulohazalar, sillogizmlar va istisno jadvallari orqali asoslangan xulosa chiqarish.',
          objective: isRu
              ? 'Различать прямой и обратный вывод и исключать невозможные пары.'
              : 'Berilgan shartlardan yagona to‘g‘ri mantiqiy xulosani ajratish.',
          estimatedMinutes: 13,
          steps: [
            {
              'id': 'logic_puz_step_1',
              'stepNumber': 1,
              'type': 'concept',
              'title': isRu
                  ? '1. Правило условного вывода'
                  : '1. Shartli xulosa qoidasi',
              'content': isRu
                  ? 'Если «Если A, то B» и A истинно, то B обязательно истинно. Но одна лишь истинность B не доказывает A.'
                  : '«Agar A bo‘lsa, B» qoidasida A rost bo‘lsa B albatta rost bo‘ladi. Biroq faqat B rostligidan A rostligi kelib chiqmaydi.',
              'highlightNotes': isRu
                  ? const [
                      'Прямой вывод: A → B и A ⇒ B',
                      'Не путайте следствие с причиной',
                    ]
                  : const [
                      'To‘g‘ri xulosa: A → B va A ⇒ B',
                      'Teskari yo‘nalishni shartsiz to‘g‘ri deb olmang',
                    ],
            },
            {
              'id': 'logic_puz_step_2',
              'stepNumber': 2,
              'type': 'visual_example',
              'title': isRu ? '2. Таблица исключений' : '2. Istisno jadvali misoli',
              'content': isRu
                  ? 'Лола не выбрала ни яблоко, ни банан — значит Лоле остаётся виноград. Закрыв строку и столбец, легко найти остальные пары.'
                  : 'Lola na olma, na banan tanladi — demak Lola uzum tanlagan. Qolgan satr va ustunlarni chiqarib tashlash bilan boshqa juftliklar aniqlanadi.',
            },
            {
              'id': 'logic_puz_step_3',
              'stepNumber': 3,
              'type': 'interactive_question',
              'title': isRu ? '3. Логическая проверка' : '3. Mantiqiy sinov',
              'content': isRu
                  ? 'Выберите единственный достоверный логический вывод.'
                  : 'Berilgan shartlardan to‘g‘ri mantiqiy xulosani tanlang.',
            },
          ],
          questions: questions,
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

      // skill_logic_patterns
      final questions = _finalizeQuestions(
        [
          {
            'id': 'q_logic_pat_gen_01',
            'courseId': 'course_logic',
            'skillId': request.skillId,
            'text': isRu
                ? 'Продолжите последовательность: 2, 4, 8, 16, 32, ?'
                : 'Ketma-ketlikni davom ettiring: 2, 4, 8, 16, 32, ?',
            'options': const ['64', '48', '56', '72'],
            'correctIndex': 0,
            'explanation': isRu
                ? 'Каждый следующий член в 2 раза больше предыдущего: 32 × 2 = 64.'
                : 'Har bir had oldingisidan 2 barobar katta: 32 × 2 = 64.',
            'difficulty': 'easy',
          },
          {
            'id': 'q_logic_pat_gen_02',
            'courseId': 'course_logic',
            'skillId': request.skillId,
            'text': isRu
                ? 'Найдите следующее число: 10, 14, 13, 17, 16, 20, ?'
                : 'Ketma-ketlikdagi keyingi sonni toping: 10, 14, 13, 17, 16, 20, ?',
            'options': const ['19', '24', '21', '18'],
            'correctIndex': 0,
            'explanation': isRu
                ? 'Шаги чередуются +4 и −1; после 16 → 20 (+4) следует −1: 20 − 1 = 19.'
                : 'O‘tishlar +4 va −1 almashmoqda; +4 dan keyin −1 qadami: 20 − 1 = 19.',
            'difficulty': difficulty,
          },
          {
            'id': 'q_logic_pat_gen_03',
            'courseId': 'course_logic',
            'skillId': request.skillId,
            'text': isRu
                ? 'Найдите следующий член ряда: 4, 7, 11, 16, 22, ?'
                : 'Qatordagi keyingi hadni toping: 4, 7, 11, 16, 22, ?',
            'options': const ['29', '28', '27', '30'],
            'correctIndex': 0,
            'explanation': isRu
                ? 'Разности равны +3, +4, +5, +6; следующий шаг +7: 22 + 7 = 29.'
                : 'Qo‘shni farqlar +3, +4, +5, +6; keyingi farq +7: 22 + 7 = 29.',
            'difficulty': difficulty,
          },
        ],
        request.questionCount,
      );

      return GeneratedLessonResponse(
        lessonId: 'lesson_fallback_${request.skillId}_logic',
        courseId: request.courseId,
        skillId: request.skillId,
        topic: topic,
        level: request.level ?? 'intermediate',
        difficulty: difficulty,
        title: isRu
            ? 'Урок по закономерностям: $topic'
            : '$topic bo‘yicha mantiqiy qonuniyatlar darsi',
        summary: isRu
            ? 'Поиск постоянных и возрастающих разностей, чередующихся шагов и кратных рядов.'
            : 'Sonli va davriy ketma-ketliklarni ayirma hamda ko‘paytma qonuniyati orqali aniqlash.',
        objective: isRu
            ? 'Выявлять правило последовательности по соседним членам.'
            : 'Ketma-ketlik hadlari orasidagi barqaror qonuniyatni topish.',
        estimatedMinutes: 13,
        steps: [
          {
            'id': 'logic_pat_step_1',
            'stepNumber': 1,
            'type': 'concept',
            'title': isRu
                ? '1. Анализ соседних разностей'
                : '1. Qo‘shni hadlar farqini tekshirish',
            'content': isRu
                ? 'Сравните соседние числа: проверьте постоянную разность (+3), возрастающую разность (+2, +3, +4) или умножение (×3).'
                : 'Qo‘shni hadlar orasidagi ayirmani (+3), o‘suvchi farqni (+2, +3, +4) yoki ko‘paytmani (×3) tekshiring.',
            'highlightNotes': isRu
                ? const [
                    'Проверяйте правило минимум на 4 членах ряда',
                    'При чередовании шагов смотрите на чётные и нечётные переходы',
                  ]
                : const [
                    'Qoidani kamida 4–5 had ustida tekshiring',
                    'Almashinuvchi qadamlarda har ikki o‘tishni alohida kuzating',
                  ],
          },
          {
            'id': 'logic_pat_step_2',
            'stepNumber': 2,
            'type': 'visual_example',
            'title': isRu ? '2. Разобранный пример' : '2. Ishlangan misol',
            'content': isRu
                ? 'В ряду 2, 5, 9, 14, 20 разности равны +3, +4, +5, +6. Следующая разность равна +7, значит 20 + 7 = 27.'
                : '2, 5, 9, 14, 20 qatorida farqlar +3, +4, +5, +6 bo‘lib, navbatdagi farq +7: 20 + 7 = 27.',
          },
          {
            'id': 'logic_pat_step_3',
            'stepNumber': 3,
            'type': 'interactive_question',
            'title': isRu ? '3. Практическое задание' : '3. Mantiqiy boshqotirma',
            'content': isRu
                ? 'Найдите следующий элемент последовательности.'
                : 'Ketma-ketlikdagi keyingi sonni toping.',
            },
        ],
        questions: questions,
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

    // Mathematics (default)
    final questions = _finalizeQuestions(
      [
        {
          'id': 'q_math_gen_01',
          'courseId': request.courseId,
          'skillId': request.skillId,
          'text': isRu
              ? 'Дана функция f(x) = 2x + 3. Чему равно f(4)?'
              : 'f(x) = 2x + 3 funksiya berilgan. x = 4 bo‘lganda f(4) nechaga teng?',
          'formulaLatex': 'f(x) = 2x + 3',
          'options': const ['11', '8', '14', '9'],
          'correctIndex': 0,
          'explanation': isRu
              ? 'Подставляем x = 4: f(4) = 2×4 + 3 = 8 + 3 = 11.'
              : 'Argument o‘rniga qo‘yamiz: f(4) = 2×4 + 3 = 8 + 3 = 11.',
          'difficulty': 'medium',
        },
        {
          'id': 'q_math_gen_02',
          'courseId': request.courseId,
          'skillId': request.skillId,
          'text': isRu
              ? 'Дана функция f(x) = 3x − 1. Чему равно f(3)?'
              : 'f(x) = 3x − 1 funksiya berilgan. x = 3 bo‘lganda f(3) nechaga teng?',
          'formulaLatex': 'f(x) = 3x - 1',
          'options': const ['8', '10', '6', '9'],
          'correctIndex': 0,
          'explanation': isRu
              ? 'f(3) = 3×3 − 1 = 9 − 1 = 8.'
              : 'f(3) = 3×3 − 1 = 9 − 1 = 8.',
          'difficulty': difficulty,
        },
        {
          'id': 'q_math_gen_03',
          'courseId': request.courseId,
          'skillId': request.skillId,
          'text': isRu
              ? 'Какой буквой в линейной функции f(x) = kx + b обозначается угловой коэффициент?'
              : 'Chiziqli funksiya f(x) = kx + b da burchak koeffitsiyenti qaysi harf bilan belgilanadi?',
          'options': const ['k', 'b', 'x', 'f'],
          'correctIndex': 0,
          'explanation': isRu
              ? 'В записи f(x) = kx + b коэффициент k — угловой, b — свободный член.'
              : 'f(x) = kx + b yozuvida k — burchak koeffitsiyenti, b — ozod had.',
          'difficulty': 'easy',
        },
      ],
      request.questionCount,
    );

    return GeneratedLessonResponse(
      lessonId: 'lesson_fallback_${request.skillId}',
      courseId: request.courseId,
      skillId: request.skillId,
      topic: topic,
      level: request.level ?? 'intermediate',
      difficulty: difficulty,
      title: isRu
          ? 'Интерактивный урок по теме «$topic»'
          : '$topic bo‘yicha interaktiv dars',
      summary: isRu
          ? 'Основные теоретические правила и практические примеры для закрепления темы.'
          : 'Asosiy nazariy qoidalar va amaliy misollar jamlanmasi.',
      objective: isRu
          ? 'Освоить и закрепить основные правила темы.'
          : 'Mavzuni to‘liq o‘zlashtirish va mustahkamlash.',
      estimatedMinutes: 15,
      steps: [
        {
          'id': 'math_gen_step_1',
          'stepNumber': 1,
          'type': 'concept',
          'title': isRu ? '1. Основное понятие' : '1. Asosiy tushuncha',
          'content': isRu
              ? 'Линейная функция имеет вид f(x) = kx + b, где k — угловой коэффициент, b — свободный член.'
              : 'Chiziqli funksiya f(x) = kx + b ko‘rinishida ifodalanadi; k — burchak koeffitsiyenti, b — ozod had.',
          'highlightNotes': isRu
              ? const [
                  'Сначала выполняется умножение kx',
                  'Затем прибавляется свободный член b',
                ]
              : const [
                  'Avval kx ko‘paytma bajariladi',
                  'So‘ng b ozod had qo‘shiladi',
                ],
        },
        {
          'id': 'math_gen_step_2',
          'stepNumber': 2,
          'type': 'formula',
          'title': isRu ? '2. Формула вычисления' : '2. Hisoblash qoidasi',
          'content': isRu
              ? 'Подставьте заданное значение x в формулу функции.'
              : 'x ning berilgan qiymatini formulaga qo‘yib hisoblang.',
          'formulaData': {
            'latex': 'f(x) = 2x + 3',
            'description': isRu
                ? 'Формула линейной функции'
                : 'Chiziqli funksiya formulasi',
            'variables': [
              {'symbol': 'x', 'meaning': isRu ? 'Аргумент' : 'Argument'},
              {
                'symbol': 'f(x)',
                'meaning': isRu ? 'Значение функции' : 'Funksiya qiymati',
              },
            ],
          },
        },
        {
          'id': 'math_gen_step_3',
          'stepNumber': 3,
          'type': 'visual_example',
          'title': isRu ? '3. Графический пример' : '3. Grafik namunasi',
          'content': isRu
              ? 'Прямая y = 2x + 3 пересекает ось Oy в точке (0, 3).'
              : 'y = 2x + 3 to‘g‘ri chizig‘i Oy o‘qini (0, 3) nuqtada kesadi.',
          'visualModelData': const {
            'type': 'function_graph',
            'functionExpr': '2x + 3',
          },
        },
        {
          'id': 'math_gen_step_4',
          'stepNumber': 4,
          'type': 'interactive_question',
          'title': isRu ? '4. Практическое задание' : '4. Mustahkamlash savoli',
          'content': isRu
              ? 'Проверьте себя на примере вычисления функции.'
              : 'O‘rganganlaringizni amaliy savol bilan tekshiring.',
        },
      ],
      questions: questions,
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
        if (safeWrongFeedback != null) safeWrongFeedback,
        if (safeHighlights.isNotEmpty) safeHighlights.join(' • '),
        if (safeWrongFeedback == null &&
            safeHighlights.isEmpty &&
            safeCanDo != null)
          safeCanDo,
        if (masteryNote != null) masteryNote,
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

    final anyCtx = findAnyQuestionContextById(request.questionId);
    final activeQuestion = anyCtx.question;
    final forbidden = _collectForbiddenAnswers(activeQuestion);
    final effectiveSkillId =
        request.questionSkillId ?? request.skillId ?? activeQuestion?.skillId;
    final skillObj = findSkillById(effectiveSkillId);
    final rawTopic =
        request.topic ??
        skillObj?.localizedName(lang) ??
        (isRu ? 'эта тема' : 'bu mavzu');
    final topic = _containsForbiddenAnswer(rawTopic, forbidden)
        ? (isRu ? 'эта тема' : 'bu mavzu')
        : rawTopic;
    final stemCoaching = _skillCoachingNotes[effectiveSkillId];
    final rawCoachingHint = isRu ? stemCoaching?.ru : stemCoaching?.uz;
    final coachingHint = rawCoachingHint != null
        ? _sanitizeNoSpoilers(rawCoachingHint, forbidden)
        : null;
    final contextParts = <String>[];
    if (request.learnerScore != null && request.learnerScore! < 70) {
      contextParts.add(
        isRu
            ? 'Текущий балл по теме: ${request.learnerScore}% — разберём шаг за шагом.'
            : 'Joriy ko‘nikma ko‘rsatkichi (${request.learnerScore}%) — asosni mustahkamlash uchun qulay payt.',
      );
    }
    if (request.recentMistakes.isNotEmpty) {
      final mistakesText = request.recentMistakes.take(2).join(', ');
      if (!_containsForbiddenAnswer(mistakesText, forbidden)) {
        contextParts.add(
          isRu
              ? 'Учтите недавние ошибки: $mistakesText.'
              : 'So‘nggi xatolarga e’tibor bering: $mistakesText.',
        );
      }
    }
    final extraContext = contextParts.isEmpty ? '' : ' ${contextParts.join(' ')}';
    final rawAnswer = spoilerRequested
        ? (isRu
              ? 'Я не могу сразу назвать готовый ответ. Давайте разберём вопрос по шагам по теме «$topic»: ${coachingHint ?? 'сначала вспомните основное правило.'}$extraContext'
              : 'To‘g‘ri javobni to‘g‘ridan-to‘g‘ri ayta olmayman, lekin $topic bo‘yicha qadam-baqadam tekshirib chiqamiz: ${coachingHint ?? 'avval asosiy qoidani eslang.'}$extraContext')
        : (isRu
              ? 'Отличный вопрос по теме «$topic»! Давайте разберём вопрос шаг за шагом: ${coachingHint ?? 'сначала вспомним основное правило, а затем применим его на простом примере.'}$extraContext'
              : '$topic bo‘yicha savolingiz juda yaxshi! Keling, birgalikda qadam-baqadam ko‘rib chiqamiz: ${coachingHint ?? 'avval asosiy qoidani eslaysizmi? Uni birgalikda misolda qo‘llab ko‘ramiz.'}$extraContext');
    var answer = _sanitizeNoSpoilers(rawAnswer, forbidden);
    if (_containsForbiddenAnswer(answer, forbidden)) {
      answer = isRu
          ? 'Я не могу назвать готовый ответ. Давайте разберём тему «$topic» по шагам: проверьте условие и ключевое правило.'
          : 'To‘g‘ri javobni oshkor qila olmayman. «$topic» bo‘yicha qadam-baqadam tekshiring: shart va asosiy qoidani ko‘zdan kechiring.';
    }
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
