const currentLetters: Record<string, string> = {
  o: 'ö', O: 'Ö', g: 'ğ', G: 'Ğ', s: 'ş', S: 'Ş', c: 'ç', C: 'Ç',
};

const legacyLetters: Record<string, string> = {
  ö: "o'", Ö: "O'", ğ: "g'", Ğ: "G'", ş: 'sh', Ş: 'Sh', ç: 'ch', Ç: 'Ch',
};

// Protected English/Windows/Office UI labels, physics proper names/units, and
// genuine Turkish s+h compound words that must never have sh/ch rewritten.
const protectedWordPattern = [
  'Control\\s+Panel',
  '(?:Shift|Share|Sharing|Sheet|Sheets|Shortcut|Shortcuts|Chrome|Search|Screenshot|Screenshots|Shut|Show|Refresh|Archive|Publisher|Phishing|Flash|Flashcard|Flashcards|Spreadsheet|Spreadsheets|Worksheet|Slideshow|Dashboard|Trash|Cache|Checkbox|Checklist|Touchpad|Touchscreen|Troubleshooter|PowerShell|Bash|Bluetooth|Bandwidth|Photoshop|WhatsApp|Slash|Switch|Match|Watch|Launch|Patch|Batch|Hash|Crash|Speech|Sketch|Scratch|Check(?:-in|-out)?|Choose|Change|Changes|Channel|Attach|Attachment|Schedule|School|Schema|Tech|Machine|Branch|Fetch|Finish|Shadowing|Research|Workshop|Hashtag|Chart|Push|Chat|English|Turkish|Spanish|French|Dutch|Czech|Windows|Microsoft|Macintosh|Ohm|Kirchhoff|Archimedes|Wheatstone|Fahrenheit|Schr[öo]dinger|Mach|Bohr|Rutherford|kWh|mAh|tashih|nüsha(?:lar[ıi]?)?|fesh(?:i|etmek|etme|etti|edilebilir)|transhümanizm)(?=(?:[\'’]?(?:ni|ga|da|dan|lar(?:i|ni|ga|da|dan)?|ning|i|ini|iga|ida|idan))?\\b)',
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
    // 5. Legacy Uzbek vowels (o', g') and digraphs (sh, ch) to convert
    "([og])(?:[‘ʻʼ´]|['’\\x60](?=\\p{L}))",
    '([sc])h',
  ].join('|'),
  'giu',
);

// Apply only to fields authored in Uzbek. Protect code, LaTeX, links, email,
// Windows/Office UI labels, and Turkish proper-noun apostrophe suffixes.
export function updatedUzbekSpelling(text: string): string {
  if (typeof text !== 'string') return text;
  return text.replace(spellingPattern, (token, vowel?: string, digraph?: string) => {
    const initial = vowel ?? digraph;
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
