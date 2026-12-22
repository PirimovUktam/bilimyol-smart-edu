const currentLetters: Record<string, string> = {
  o: 'ö', O: 'Ö', g: 'ğ', G: 'Ğ', s: 'ş', S: 'Ş', c: 'ç', C: 'Ç',
  š: 'ş', Š: 'Ş', č: 'ç', Č: 'Ç',
};

const legacyLetters: Record<string, string> = {
  ö: "o'", Ö: "O'", ğ: "g'", Ğ: "G'", ş: 'sh', Ş: 'Sh', ç: 'ch', Ç: 'Ch',
};

// Protected English/Windows/Office UI labels, physics proper names/units, and
// genuine Turkish s+h compound words that must never have sh/ch rewritten.
const protectedWordPattern = [
  'Control\\s+Panel',
  '(?:Shift|Share|Sharing|SharePoint|Sheet|Sheets|Shortcut|Shortcuts|Chrome|Search|Screenshot|Screenshots|Shutdown|Shut|Show|Refresh|Archive|Publisher|Phishing|Flash|Flashcard|Flashcards|Flashlight|Spreadsheet|Spreadsheets|Worksheet|Slideshow|Dashboard|Dash|Trash|Cache|Checkbox|Checklist|Checkout|Touch|Touchpad|Touchscreen|Troubleshooter|PowerShell|Shell|Bash|SSH|Bluetooth|Bandwidth|Photoshop|WhatsApp|ChatGPT|Chatbot|Rasch|Tashkent|Slash|Switch|Match|Watch|Launch|Patch|Batch|Hash|Crash|Speech|Sketch|Scratch|Check(?:-in|-out)?|Choose|Change|Changes|Channel|Attach|Attachment|Schedule|School|Schema|Tech|Machine|Branch|Fetch|Finish|Shadowing|Research|Workshop|Hashtag|Chart|Push|Chat|Pitch|Benchmark|Anchor|Rich|Mesh|English|Turkish|Spanish|French|Dutch|Czech|Windows|Microsoft|Macintosh|Ohm|Kirchhoff|Archimedes|Wheatstone|Fahrenheit|Schr[öo]dinger|Mach|Bohr|Rutherford|kWh|mAh|tashih|nüsha(?:lar[ıi]?)?|fesh(?:i|etmek|etme|etti|edilebilir)|transhümanizm)(?=(?:[\'’]?(?:ni|ga|da|dan|lar(?:i|ni|ga|da|dan)?|ning|i|ini|iga|ida|idan))?\\b)',
].join('|');

// Turkish proper nouns (and letter names like g'yi) ending in o/g followed by
// an apostrophe case/possessive suffix, e.g. Oslo'da, Tokyo'ya, Chicago'dan, Blog'da.
const turkishProperSuffixPattern =
  "(?:[A-ZÇĞİÖŞÜ][a-zçğıöşü]+[og]|\\bg)['’](?:da|de|ta|te|dan|den|tan|ten|ya|ye|yı|yi|yu|yü|nın|nin|nun|nün|ın|in|un|ün|la|le|yla|yle|lı|li|lu|lü|sız|siz|suz|süz|ca|ce|ça|çe|lar|ler|sı|si|su|sü|m|n|a|e|ı|i|u|ü)\\b";

const spellingPattern = new RegExp(
  [
    // 1. Fenced code blocks and inline backticks
    '\\x60{3}[\\s\\S]*?\\x60{3}',
    '(?<!\\p{L})\\x60[^\\x60\\n]+\\x60',
    // 2. LaTeX display math ($$...$$), inline math ($...$), and standalone \cmd
    '\\$\\$[\\s\\S]*?\\$\\$',
    '(?<!\\\\)\\$(?!\\s)(?!\\d+\\s+\\p{L})(?:[^$\\n\\\\]|\\\\.)+?(?<!\\s)\\$',
    '\\\\[a-zA-Z]+',
    // 3. URLs and email addresses
    'https?:\\/\\/[^\\s<>]+',
    '[\\w.+-]+@[\\w.-]+\\.[a-z]{2,}',
    // 4. English o'clock, Turkish proper-noun suffixes (Oslo'da), and protected UI/scientific tokens
    "\\bo['’‘ʻʼ´]clock\\b",
    turkishProperSuffixPattern,
    `\\b(?:${protectedWordPattern})`,
    // 5. Stray Slavic caron letters (š/č) and legacy Uzbek vowels (o', g') & digraphs (sh, ch)
    '([šŠčČ])',
    "([og])(?:[‘ʻʼ´]|['’\\x60](?=\\p{L}))",
    '([sc])h',
  ].join('|'),
  'giu',
);

// Apply only to fields authored in Uzbek. Protect code, LaTeX, links, email,
// Windows/Office UI labels, and Turkish proper-noun apostrophe suffixes.
export function updatedUzbekSpelling(text: string): string {
  if (typeof text !== 'string') return text;
  return text.replace(spellingPattern, (token, caron?: string, vowel?: string, digraph?: string) => {
    const initial = caron ?? vowel ?? digraph;
    return (initial && currentLetters[initial]) || token;
  });
}

// Match against existing Uzbek rules without changing the original text.
export function legacyUzbekSpelling(text: string): string {
  return text.normalize('NFC').replace(/[öÖğĞşŞçÇ]/g, (letter) => legacyLetters[letter]);
}

// The older English lessons mix Uzbek instructions with English examples.
const mixedLessonUzbekWords = new Set([
  'ajratish ajratishga bajarilishi birinchi borish boshlaganda boshlanadi boshlanish boshqa',
  'chiqarish chiqindini chiroqlar chiroqlarni chorshanba chuchuk ergash farqlash',
  'ichida ikkinchi inglizcha ishga ishlangan ishlatiladi kamaytirish',
  'kech kechikdi kechikkanini kechroq kelish kelishni kirish kirishida kishidan kishining',
  'nechada notanish ochilgan ochiq olish payshanba qachonga qaytarish qilish qisqacha',
  'rejalashtirilgan salomlashish seshanba shakli shart shaxs shu shuning sirpanchiq',
  'ta’mirlash takrorlash tanishtirish tasdiqlovchi tekshiring tezlashdi topish turishni',
  'tushdan tushuncha tuzatilishi uchala uchinchi uchrashadi uchrashuv uchrashuvning uchun',
  'vaqtincha xayrlashayotganda yashirin yetishmagan',
].join(' ').split(' '));

// Protect quoted Turkish examples embedded inside Uzbek explanations in course_turkish_01.
const turkishQuotedSpan = /«[^»\n]+»/gu;
const turkishDiacriticOrSuffix = /[ıİüÜğĞşŞçÇöÖ]|[A-ZÇĞİÖŞÜ][a-zçğıöşü]+['’](?:da|de|ta|te|dan|den|tan|ten|ya|ye|nın|nin|nun|nün|ın|in|un|ün)/u;
const uzbekOnlyMarker = /[oOgG][‘ʻʼ]/u;

function updatedTurkishCourseText(text: string): string {
  // Split around «...» quoted spans so genuine Turkish examples stay verbatim
  // while Uzbek explanations convert cleanly to the unified new Uzbek alphabet.
  return text
    .split(turkishQuotedSpan)
    .reduce<string[]>((acc, chunk, index) => {
      acc.push(updatedUzbekSpelling(chunk));
      const quotes = text.match(turkishQuotedSpan);
      if (quotes && index < quotes.length) {
        const quoted = quotes[index];
        const isTurkishQuote =
          turkishDiacriticOrSuffix.test(quoted) && !uzbekOnlyMarker.test(quoted);
        acc.push(isTurkishQuote ? quoted : updatedUzbekSpelling(quoted));
      }
      return acc;
    }, [])
    .join('');
}

export function updatedCourseText(text: string, courseId: string): string {
  if (typeof text !== 'string') return text;
  if (courseId === 'course_turkish_01') {
    return updatedTurkishCourseText(text);
  }
  if (courseId !== 'course_eng_01') return updatedUzbekSpelling(text);
  return text.replace(
    /https?:\/\/[^\s<>]+|[\w.+-]+@[\w.-]+\.[a-z]{2,}|\p{L}+(?:[’‘ʻʼ']\p{L}+)*/giu,
    (word) => mixedLessonUzbekWords.has(word.toLowerCase()) || /[og][‘ʻʼ]/iu.test(word)
      ? updatedUzbekSpelling(word)
      : word,
  );
}

const SKIP_EXACT_KEYS = new Set([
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
]);

const SKIP_KEY_SUFFIX_RE =
  /(?:Ru|_ru|Tr|_tr|En|_en|Id|_id|Ids|_ids|Url|_url|Key|_key|Code|_code|Latex|_latex|Color|_color|Type|_type|Mode|_mode|Status|_status|At|_at|Kind|_kind)$/;

function shouldSkipUzbekKey(key: string, courseId?: string): boolean {
  if (SKIP_EXACT_KEYS.has(key) || SKIP_KEY_SUFFIX_RE.test(key)) return true;
  if (
    key === 'front' &&
    (courseId === 'course_eng_01' || courseId === 'course_turkish_01')
  ) {
    return true;
  }
  return false;
}

function normalizeStringForCourse(text: string, courseId?: string): string {
  return courseId ? updatedCourseText(text, courseId) : updatedUzbekSpelling(text);
}

/**
 * Recursively normalizes all authored Uzbek string fields inside a structured
 * course/lesson/question/variant payload into the unified new Uzbek alphabet
 * (ö, ğ, ş, ç) while strictly preserving non-Uzbek fields (RU/TR/EN, IDs, URLs,
 * LaTeX, answer keys, and technical enums).
 */
export function normalizeUzbekData<T>(value: T, courseId?: string): T {
  if (typeof value === 'string') {
    return normalizeStringForCourse(value, courseId) as unknown as T;
  }
  if (!value || typeof value !== 'object') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => normalizeUzbekData(item, courseId)) as unknown as T;
  }

  const obj = value as Record<string, unknown>;
  const inferredCourseId =
    courseId ??
    (typeof obj.courseId === 'string' && obj.courseId
      ? obj.courseId
      : typeof obj.course_id === 'string' && obj.course_id
        ? obj.course_id
        : undefined);

  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (k === 'mistakeFeedbackByOption' || k === 'mistake_feedback_by_option') {
      if (v && typeof v === 'object' && !Array.isArray(v)) {
        const fbMap: Record<string, unknown> = {};
        for (const [optKey, fbVal] of Object.entries(v as Record<string, unknown>)) {
          const normKey = normalizeStringForCourse(optKey, inferredCourseId);
          if (fbVal && typeof fbVal === 'object' && !Array.isArray(fbVal)) {
            const fbObj = fbVal as Record<string, unknown>;
            fbMap[normKey] = {
              ...fbObj,
              ...(typeof fbObj.uz === 'string'
                ? { uz: normalizeStringForCourse(fbObj.uz, inferredCourseId) }
                : {}),
            };
          } else if (typeof fbVal === 'string') {
            fbMap[normKey] = normalizeStringForCourse(fbVal, inferredCourseId);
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

    if (shouldSkipUzbekKey(k, inferredCourseId)) {
      out[k] = v;
      continue;
    }

    out[k] = normalizeUzbekData(v, inferredCourseId);
  }
  return out as T;
}
