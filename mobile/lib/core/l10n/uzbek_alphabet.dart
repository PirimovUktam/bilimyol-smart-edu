const _currentLetters = {
  'o': 'ö',
  'O': 'Ö',
  'g': 'ğ',
  'G': 'Ğ',
  's': 'ş',
  'S': 'Ş',
  'c': 'ç',
  'C': 'Ç',
  'š': 'ş',
  'Š': 'Ş',
  'č': 'ç',
  'Č': 'Ç',
};

const _legacyLetters = {
  'ö': "o'",
  'Ö': "O'",
  'ğ': "g'",
  'Ğ': "G'",
  'ş': 'sh',
  'Ş': 'Sh',
  'ç': 'ch',
  'Ç': 'Ch',
};

const _protectedWords =
    r'Control\s+Panel|'
    r'(?:Shift|Share|Sharing|SharePoint|Sheet|Sheets|Shortcut|Shortcuts|Chrome|Search|'
    r'Screenshot|Screenshots|Shutdown|Shut|Show|Refresh|Archive|Publisher|Phishing|'
    r'Flash|Flashcard|Flashcards|Flashlight|Spreadsheet|Spreadsheets|Worksheet|Slideshow|'
    r'Dashboard|Dash|Trash|Cache|Checkbox|Checklist|Checkout|Touch|Touchpad|Touchscreen|'
    r'Troubleshooter|PowerShell|Shell|Bash|SSH|Bluetooth|Bandwidth|Photoshop|WhatsApp|ChatGPT|Chatbot|Rasch|Tashkent|'
    r'Slash|Switch|Match|Watch|Launch|Patch|Batch|Hash|Crash|Speech|Sketch|'
    r'Scratch|Check(?:-in|-out)?|Choose|Change|Changes|Channel|Attach|'
    r'Attachment|Schedule|School|Schema|Tech|Machine|Branch|Fetch|Finish|'
    r'Shadowing|Research|Workshop|Hashtag|Chart|Push|Chat|Pitch|Benchmark|Anchor|Rich|Mesh|'
    r'English|Turkish|Spanish|French|Dutch|Czech|Windows|Microsoft|Macintosh|Ohm|Kirchhoff|'
    r'Archimedes|Wheatstone|Fahrenheit|Schr[öo]dinger|Mach|Bohr|Rutherford|'
    r'kWh|mAh|tashih|nüsha(?:lar[ıi]?)?|'
    r'fesh(?:i|etmek|etme|etti|edilebilir)|transhümanizm)'
    r"(?=(?:['’]?(?:ni|ga|da|dan|lar(?:i|ni|ga|da|dan)?|ning|i|ini|iga|ida|idan))?\b)";

const _turkishProperSuffix =
    r"(?:[A-ZÇĞİÖŞÜ][a-zçğıöşü]+[og]|\bg)['’]"
    r'(?:da|de|ta|te|dan|den|tan|ten|ya|ye|yı|yi|yu|yü|nın|nin|nun|nün|'
    r'ın|in|un|ün|la|le|yla|yle|lı|li|lu|lü|sız|siz|suz|süz|ca|ce|ça|çe|'
    r'lar|ler|sı|si|su|sü|m|n|a|e|ı|i|u|ü)\b';

final _legacyPattern = RegExp(
  r'\x60{3}[\s\S]*?\x60{3}|'
  r'(?<!\p{L})\x60[^\x60\n]+\x60|'
  r'\$\$[\s\S]*?\$\$|'
  r'(?<!\\)\$(?!\s)(?!\d+\s+\p{L})(?:[^$\n\\]|\\.)+?(?<!\s)\$|'
  r'\\[a-zA-Z]+|'
  r'https?://[^\s<>]+|'
  r'[\w.+-]+@[\w.-]+\.[a-z]{2,}|'
  r"\bo['’‘ʻʼ´]clock\b|"
  '$_turkishProperSuffix|'
  r'\b(?:'
  '$_protectedWords'
  r')|'
  r'([šŠčČ])|'
  r"([og])(?:[‘ʻʼ´]|['’\x60](?=\p{L}))|"
  r'([sc])h',
  caseSensitive: false,
  unicode: true,
);

final _currentPattern = RegExp(
  r'[öÖğĞşŞçÇ]|[oO]\u0308|[gG]\u0306|[sScC]\u0327',
);

/// Converts only fields authored in Uzbek while protecting code, LaTeX, links,
/// email, Windows/Office UI labels, and Turkish proper-noun suffixes.
String updatedUzbekSpelling(String text) => text.replaceAllMapped(
  _legacyPattern,
  (match) => _currentLetters[match[1] ?? match[2] ?? match[3]] ?? match[0]!,
);

String legacyUzbekSpelling(String text) => text.replaceAllMapped(
  _currentPattern,
  (match) {
    final letter = match[0]!;
    final composed = letter.length == 1 ? letter : _currentLetters[letter[0]]!;
    return _legacyLetters[composed]!;
  },
);

// The older English lessons mix Uzbek instructions with English examples.
final _mixedLessonUzbekWords =
    ('ajratish ajratishga bajarilishi birinchi borish boshlaganda boshlanadi boshlanish boshqa '
            'chiqarish chiqindini chiroqlar chiroqlarni chorshanba chuchuk ergash farqlash '
            'ichida ikkinchi inglizcha ishga ishlangan ishlatiladi kamaytirish '
            'kech kechikdi kechikkanini kechroq kelish kelishni kirish kirishida kishidan kishining '
            'nechada notanish ochilgan ochiq olish payshanba qachonga qaytarish qilish qisqacha '
            'rejalashtirilgan salomlashish seshanba shakli shart shaxs shu shuning sirpanchiq '
            'ta’mirlash takrorlash tanishtirish tasdiqlovchi tekshiring tezlashdi topish turishni '
            'tushdan tushuncha tuzatilishi uchala uchinchi uchrashadi uchrashuv uchrashuvning uchun '
            'vaqtincha xayrlashayotganda yashirin yetishmagan')
        .split(' ')
        .toSet();

final _mixedLessonToken = RegExp(
  r"https?://[^\s<>]+|[\w.+-]+@[\w.-]+\.[a-z]{2,}|\p{L}+(?:[’‘ʻʼ']\p{L}+)*",
  caseSensitive: false,
  unicode: true,
);
final _oldUzbekVowel = RegExp('[og][‘ʻʼ]', caseSensitive: false);

final _turkishQuotedSpan = RegExp(r'«[^»\n]+»', unicode: true);
final _turkishDiacriticOrSuffix = RegExp(
  r"[ıİüÜğĞşŞçÇöÖ]|[A-ZÇĞİÖŞÜ][a-zçğıöşü]+['’](?:da|de|ta|te|dan|den|tan|ten|ya|ye|nın|nin|nun|nün|ın|in|un|ün)",
  unicode: true,
);

String _updatedTurkishCourseText(String text) {
  final buffer = StringBuffer();
  var lastEnd = 0;
  for (final match in _turkishQuotedSpan.allMatches(text)) {
    if (match.start > lastEnd) {
      buffer.write(updatedUzbekSpelling(text.substring(lastEnd, match.start)));
    }
    final quoted = match[0]!;
    final isTurkishQuote =
        _turkishDiacriticOrSuffix.hasMatch(quoted) &&
        !_oldUzbekVowel.hasMatch(quoted);
    buffer.write(isTurkishQuote ? quoted : updatedUzbekSpelling(quoted));
    lastEnd = match.end;
  }
  if (lastEnd < text.length) {
    buffer.write(updatedUzbekSpelling(text.substring(lastEnd)));
  }
  return buffer.toString();
}

String updatedCourseText(String text, String courseId) {
  if (courseId == 'course_turkish_01') {
    return _updatedTurkishCourseText(text);
  }
  if (courseId != 'course_eng_01') return updatedUzbekSpelling(text);
  return text.replaceAllMapped(_mixedLessonToken, (match) {
    final word = match[0]!;
    return _mixedLessonUzbekWords.contains(word.toLowerCase()) ||
            _oldUzbekVowel.hasMatch(word)
        ? updatedUzbekSpelling(word)
        : word;
  });
}

const Set<String> _skipExactKeys = {
  'id', 'courseId', 'course_id', 'skillId', 'skill_id', 'lessonId', 'lesson_id',
  'moduleId', 'module_id', 'unitId', 'unit_id', 'nodeId', 'targetLessonId', 'target_lesson_id',
  'questionId', 'question_id', 'variantQuestionId', 'baseQuestionId', 'issueId', 'templateId',
  'skillDomain', 'skill_domain', 'cefrLevel', 'cefr_level', 'physicsTier', 'physics_tier',
  'difficulty', 'questionType', 'question_type', 'mode', 'evaluationMode', 'evaluation_mode',
  'type', 'status', 'kind', 'simKind', 'sceneKind', 'iconName', 'icon_name', 'subject',
  'primaryColor', 'secondaryColor', 'starterLessonId', 'nextLessonId', 'prerequisites',
  'foundationLessonIds', 'lessons', 'skills', 'formulaLatex', 'formula_latex', 'latex',
  'functionExpr', 'audioUrl', 'audio_url', 'imageUrl', 'image_url', 'videoUrl', 'video_url',
  'url', 'src', 'href', 'avatarUrl', 'avatar_url', 'path', 'slug', 'code', 'symbol',
  'unit', 'units', 'email', 'username', 'role', 'locale', 'language', 'accent', 'speaker',
  'translationSource', 'translation_source', 'generationModel', 'generation_model',
  'masteryCheckpoint', 'simulatorId', 'labId', 'sceneId', 'visualType', 'modelId', 'presetId',
  'audioSimText', 'audio_sim_text', 'audioSimSpeaker', 'audio_sim_speaker',
  'acceptedAnswers', 'accepted_answers', 'orderedTokens', 'ordered_tokens',
  'dialogueContext', 'dialogue_context', 'sentenceWithError', 'sentence_with_error',
  'blankTemplate', 'blank_template', 'sampleResponse', 'sample_response',
  'turkish', 'turkishText', 'frontTr', 'exampleTr', 'phonetic', 'ipa', 'pronunciation',
  'english', 'en', 'tr', 'ru', 'word', 'wordTr', 'sentence', 'sentenceTr', 'promptTr',
  'stem', 'suffix', 'root', 'canonicalAnswer', 'matchKey', 'key', 'sources', 'provenance',
  'humanReviewStatus', 'aiReviewStatus', 'editorial', 'term', 'trTerm', 'enTerm',
  'transcript', 'subtitles', 'targetPhrase', 'sampleAudioText', 'pattern', 'example',
  'left', 'right', 'matchPairs', 'match_pairs',
};

final RegExp _skipKeySuffixRe = RegExp(
  r'(?:Ru|_ru|Tr|_tr|En|_en|Id|_id|Ids|_ids|Url|_url|Key|_key|Code|_code|Latex|_latex|Color|_color|Type|_type|Mode|_mode|Status|_status|At|_at|Kind|_kind)$',
);

bool _shouldSkipUzbekKey(String key, String? courseId) {
  if (_skipExactKeys.contains(key) || _skipKeySuffixRe.hasMatch(key)) {
    return true;
  }
  if (key == 'front' &&
      (courseId == 'course_eng_01' || courseId == 'course_turkish_01')) {
    return true;
  }
  return false;
}

String _normalizeForCourse(String text, String? courseId) =>
    courseId != null && courseId.isNotEmpty
        ? updatedCourseText(text, courseId)
        : updatedUzbekSpelling(text);

/// Recursively normalizes authored Uzbek strings inside decoded JSON maps/lists
/// into the unified new Uzbek alphabet (ö, ğ, ş, ç) while preserving RU/TR/EN,
/// IDs, URLs, LaTeX, answer keys, and technical enum values.
dynamic normalizeUzbekJson(dynamic value, {String? courseId}) {
  if (value is String) {
    return _normalizeForCourse(value, courseId);
  }
  if (value is List) {
    return [for (final item in value) normalizeUzbekJson(item, courseId: courseId)];
  }
  if (value is Map) {
    final inferredCourseId =
        courseId ??
        (value['courseId'] is String && (value['courseId'] as String).isNotEmpty
            ? value['courseId'] as String
            : value['course_id'] is String &&
                  (value['course_id'] as String).isNotEmpty
            ? value['course_id'] as String
            : null);

    final out = <String, dynamic>{};
    for (final entry in value.entries) {
      final k = entry.key.toString();
      final v = entry.value;
      if (k == 'mistakeFeedbackByOption' || k == 'mistake_feedback_by_option') {
        if (v is Map) {
          final fbMap = <String, dynamic>{};
          for (final fbEntry in v.entries) {
            final normKey = _normalizeForCourse(
              fbEntry.key.toString(),
              inferredCourseId,
            );
            final fbVal = fbEntry.value;
            if (fbVal is Map) {
              final nextFb = Map<String, dynamic>.from(fbVal);
              if (nextFb['uz'] is String) {
                nextFb['uz'] = _normalizeForCourse(
                  nextFb['uz'] as String,
                  inferredCourseId,
                );
              }
              fbMap[normKey] = nextFb;
            } else if (fbVal is String) {
              fbMap[normKey] = _normalizeForCourse(fbVal, inferredCourseId);
            } else {
              fbMap[normKey] = fbVal;
            }
          }
          out[k] = fbMap;
        } else {
          out[k] = v;
        }
        continue;
      }
      if (_shouldSkipUzbekKey(k, inferredCourseId)) {
        out[k] = v;
        continue;
      }
      out[k] = normalizeUzbekJson(v, courseId: inferredCourseId);
    }
    return out;
  }
  return value;
}
