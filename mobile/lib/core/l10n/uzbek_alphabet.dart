const _currentLetters = {
  'o': 'ö',
  'O': 'Ö',
  'g': 'ğ',
  'G': 'Ğ',
  's': 'ş',
  'S': 'Ş',
  'c': 'ç',
  'C': 'Ç',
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
    r'(?:Shift|Share|Sharing|Sheet|Sheets|Shortcut|Shortcuts|Chrome|Search|'
    r'Screenshot|Screenshots|Shut|Show|Refresh|Archive|Publisher|Phishing|'
    r'Flash|Flashcard|Flashcards|Spreadsheet|Spreadsheets|Worksheet|Slideshow|'
    r'Dashboard|Trash|Cache|Checkbox|Checklist|Touchpad|Touchscreen|'
    r'Troubleshooter|PowerShell|Bash|Bluetooth|Bandwidth|Photoshop|WhatsApp|'
    r'Slash|Switch|Match|Watch|Launch|Patch|Batch|Hash|Crash|Speech|Sketch|'
    r'Scratch|Check(?:-in|-out)?|Choose|Change|Changes|Channel|Attach|'
    r'Attachment|Schedule|School|Schema|Tech|Machine|Branch|Fetch|Finish|'
    r'Shadowing|Research|Workshop|Hashtag|Chart|Push|Chat|English|Turkish|'
    r'Spanish|French|Dutch|Czech|Windows|Microsoft|Macintosh|Ohm|Kirchhoff|'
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
  (match) => _currentLetters[match[1] ?? match[2]] ?? match[0]!,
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
