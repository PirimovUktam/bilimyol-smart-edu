// Unified new Uzbek Latin alphabet (ö, ğ, ş, ç) normalizer for yolchi-tutor Edge Function.
// Mirrors src/core/locales/uzbekAlphabet.ts and mobile/lib/core/l10n/uzbek_alphabet.dart.

const currentLetters: Record<string, string> = {
  o: "ö", O: "Ö", g: "ğ", G: "Ğ", s: "ş", S: "Ş", c: "ç", C: "Ç",
  š: "ş", Š: "Ş", č: "ç", Č: "Ç",
};

const protectedWordPattern = [
  "Control\\s+Panel",
  "(?:Shift|Share|Sharing|SharePoint|Sheet|Sheets|Shortcut|Shortcuts|Chrome|Search|Screenshot|Screenshots|Shutdown|Shut|Show|Refresh|Archive|Publisher|Phishing|Flash|Flashcard|Flashcards|Flashlight|Spreadsheet|Spreadsheets|Worksheet|Slideshow|Dashboard|Dash|Trash|Cache|Checkbox|Checklist|Checkout|Touch|Touchpad|Touchscreen|Troubleshooter|PowerShell|Shell|Bash|SSH|Bluetooth|Bandwidth|Photoshop|WhatsApp|ChatGPT|Chatbot|Rasch|Tashkent|Slash|Switch|Match|Watch|Launch|Patch|Batch|Hash|Crash|Speech|Sketch|Scratch|Check(?:-in|-out)?|Choose|Change|Changes|Channel|Attach|Attachment|Schedule|School|Schema|Tech|Machine|Branch|Fetch|Finish|Shadowing|Research|Workshop|Hashtag|Chart|Push|Chat|Pitch|Benchmark|Anchor|Rich|Mesh|English|Turkish|Spanish|French|Dutch|Czech|Windows|Microsoft|Macintosh|Ohm|Kirchhoff|Archimedes|Wheatstone|Fahrenheit|Schr[öo]dinger|Mach|Bohr|Rutherford|kWh|mAh|tashih|nüsha(?:lar[ıi]?)?|fesh(?:i|etmek|etme|etti|edilebilir)|transhümanizm)(?=(?:['’]?(?:ni|ga|da|dan|lar(?:i|ni|ga|da|dan)?|ning|i|ini|iga|ida|idan))?\\b)",
].join("|");

const turkishProperSuffixPattern =
  "(?:[A-ZÇĞİÖŞÜ][a-zçğıöşü]+[og]|\\bg)['’](?:da|de|ta|te|dan|den|tan|ten|ya|ye|yı|yi|yu|yü|nın|nin|nun|nün|ın|in|un|ün|la|le|yla|yle|lı|li|lu|lü|sız|siz|suz|süz|ca|ce|ça|çe|lar|ler|sı|si|su|sü|m|n|a|e|ı|i|u|ü)\\b";

const spellingPattern = new RegExp(
  [
    "\\x60{3}[\\s\\S]*?\\x60{3}",
    "(?<!\\p{L})\\x60[^\\x60\\n]+\\x60",
    "\\$\\$[\\s\\S]*?\\$\\$",
    "(?<!\\\\)\\$(?!\\s)(?!\\d+\\s+\\p{L})(?:[^$\\n\\\\]|\\\\.)+?(?<!\\s)\\$",
    "\\\\[a-zA-Z]+",
    "https?:\\/\\/[^\\s<>]+",
    "[\\w.+-]+@[\\w.-]+\\.[a-z]{2,}",
    "\\bo['’‘ʻʼ´]clock\\b",
    turkishProperSuffixPattern,
    `\\b(?:${protectedWordPattern})`,
    "([šŠčČ])",
    "([og])(?:[‘ʻʼ´]|['’\\x60](?=\\p{L}))",
    "([sc])h",
  ].join("|"),
  "giu",
);

const mixedLessonUzbekWords = new Set(
  ("ajratish ajratishga bajarilishi birinchi borish boshlaganda boshlanadi boshlanish boshqa " +
    "chiqarish chiqindini chiroqlar chiroqlarni chorshanba chuchuk ergash farqlash " +
    "ichida ikkinchi inglizcha ishga ishlangan ishlatiladi kamaytirish " +
    "kech kechikdi kechikkanini kechroq kelish kelishni kirish kirishida kishidan kishining " +
    "nechada notanish ochilgan ochiq olish payshanba qachonga qaytarish qilish qisqacha " +
    "rejalashtirilgan salomlashish seshanba shakli shart shaxs shu shuning sirpanchiq " +
    "ta’mirlash takrorlash tanishtirish tasdiqlovchi tekshiring tezlashdi topish turishni " +
    "tushdan tushuncha tuzatilishi uchala uchinchi uchrashadi uchrashuv uchrashuvning uchun " +
    "vaqtincha xayrlashayotganda yashirin yetishmagan").split(" "),
);
const mixedLessonToken = /https?:\/\/[^\s<>]+|[\w.+-]+@[\w.-]+\.[a-z]{2,}|\p{L}+(?:[’‘ʻʼ']\p{L}+)*/giu;
const oldUzbekVowel = /[og][‘ʻʼ]/i;
const turkishQuotedSpan = /«[^»\n]+»/gu;
const turkishDiacriticOrSuffix =
  /[ıİüÜğĞşŞçÇöÖ]|[A-ZÇĞİÖŞÜ][a-zçğıöşü]+['’](?:da|de|ta|te|dan|den|tan|ten|ya|ye|nın|nin|nun|nün|ın|in|un|ün)/u;
const cyrillicRe = /[А-Яа-яЁё]/;

export function updatedUzbekSpelling(text: string): string {
  if (typeof text !== "string") return text;
  return text.replace(spellingPattern, (token, caron?: string, vowel?: string, digraph?: string) => {
    const initial = caron ?? vowel ?? digraph;
    return (initial && currentLetters[initial]) || token;
  });
}

function updatedTurkishCourseText(text: string): string {
  return text.replace(turkishQuotedSpan, (quoted) => {
    if (turkishDiacriticOrSuffix.test(quoted) && !oldUzbekVowel.test(quoted)) {
      return quoted;
    }
    return updatedUzbekSpelling(quoted);
  }).replace(
    /([^«»]+)/gu,
    (segment, _g, offset: number, full: string) => {
      const before = full.slice(0, offset);
      const opens = (before.match(/«/g) ?? []).length;
      const closes = (before.match(/»/g) ?? []).length;
      if (opens > closes) return segment;
      return updatedUzbekSpelling(segment);
    },
  );
}

export function updatedCourseText(text: string, courseId?: string): string {
  if (typeof text !== "string") return text;
  if (cyrillicRe.test(text) && !/[oOgG][‘ʻ]|BilimYo[‘ʻ']l/.test(text)) {
    return text;
  }
  if (courseId === "course_turkish_01") return updatedTurkishCourseText(text);
  if (courseId !== "course_eng_01") return updatedUzbekSpelling(text);
  return text.replace(mixedLessonToken, (word) => (
    mixedLessonUzbekWords.has(word.toLowerCase()) || oldUzbekVowel.test(word)
      ? updatedUzbekSpelling(word)
      : word
  ));
}

const SKIP_EXACT_KEYS = new Set([
  "id", "lessonId", "courseId", "skillId", "questionId", "variantQuestionId", "baseQuestionId",
  "issueId", "templateId", "requestKey", "contentHash", "status", "kind", "type", "difficulty",
  "level", "model", "formulaLatex", "latex", "symbol", "speakerName", "audioTranscript",
  "audioUrl", "imageUrl", "url", "src", "cefrLevel", "skillDomain", "evaluationMode",
]);
const SKIP_KEY_SUFFIX = /(?:Ru|_ru|Tr|_tr|En|_en|Id|_id|Url|_url|Key|_key|Latex|_latex|Hash|_hash|At|_at)$/;

export function normalizeUzbekResponse<T>(value: T, courseId?: string): T {
  if (typeof value === "string") {
    return updatedCourseText(value, courseId) as unknown as T;
  }
  if (Array.isArray(value)) {
    return value.map((item) => normalizeUzbekResponse(item, courseId)) as unknown as T;
  }
  if (value && typeof value === "object") {
    const obj = value as Record<string, unknown>;
    const inferredCourse = courseId || (typeof obj.courseId === "string" ? obj.courseId : undefined);
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(obj)) {
      if (SKIP_EXACT_KEYS.has(key) || SKIP_KEY_SUFFIX.test(key)) {
        out[key] = val;
        continue;
      }
      out[key] = normalizeUzbekResponse(val, inferredCourse);
    }
    return out as T;
  }
  return value;
}
