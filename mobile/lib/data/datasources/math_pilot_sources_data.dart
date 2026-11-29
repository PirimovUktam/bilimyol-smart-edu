class MathPilotSourceAttribution {
  final String id;
  final String title;
  final String author;
  final String originalUrl;
  final String publication;
  final String license;
  final String? licenseUz;
  final String licenseRu;
  final String? licenseUrl;
  final String attributionUz;
  final String attributionRu;
  final String modificationNoticeUz;
  final String modificationNoticeRu;
  final List<String> lessonIds;

  const MathPilotSourceAttribution({
    required this.id,
    required this.title,
    required this.author,
    required this.originalUrl,
    required this.publication,
    required this.license,
    this.licenseUz,
    required this.licenseRu,
    this.licenseUrl,
    required this.attributionUz,
    required this.attributionRu,
    required this.modificationNoticeUz,
    required this.modificationNoticeRu,
    required this.lessonIds,
  });

  String localizedLicense(String uiLocale) =>
      uiLocale == 'ru' ? licenseRu : (licenseUz ?? license);

  String localizedAttribution(String uiLocale) =>
      uiLocale == 'ru' ? attributionRu : attributionUz;

  String localizedModificationNotice(String uiLocale) =>
      uiLocale == 'ru' ? modificationNoticeRu : modificationNoticeUz;
}

const List<MathPilotSourceAttribution> mathPilotSourceAttributions = [
  MathPilotSourceAttribution(
    id: 'im-k5-equal-groups-2021',
    title: 'Grade 3 Unit 1, Lesson 9: Multiplication as Equal Groups',
    author: 'Illustrative Mathematics',
    originalUrl:
        'https://cms-assets.illustrativemathematics.org/9oq32odirwiswsobliuwi3qkgiwe',
    publication: 'IM K–5 Math, Grade 3 Unit 1, © 2021 Illustrative Mathematics',
    license: 'CC BY (as stated on source)',
    licenseUz: 'CC BY (manbada ko‘rsatilganidek)',
    licenseRu: 'CC BY (указано в первоисточнике)',
    attributionUz:
        'Muallif, nashr, litsenziya va manbani ko‘rsating. Moslashtirilsa, o‘zgarishlarni belgilang.',
    attributionRu:
        'Укажите автора, издание, лицензию и источник. При адаптации отметьте внесённые изменения.',
    modificationNoticeUz:
        'O‘zbek va rus tillariga moslashtirilgan, interaktiv mashqlar BilimYo‘l o‘quv platformasi uchun qayta tuzilgan.',
    modificationNoticeRu:
        'Адаптировано на узбекский и русский языки с интерактивными заданиями для платформы BilimYo‘l.',
    lessonIds: ['lesson_math_foundation_02'],
  ),
  MathPilotSourceAttribution(
    id: 'im-68-expressions-2019',
    title: '6.6 Expressions and Equations',
    author: 'Illustrative Mathematics, originally developed by Open Up Resources',
    originalUrl: 'https://im.kendallhunt.com/MS/teachers/1/6/index.html',
    publication:
        'IM 6–8 Math, v.3.1415, © 2017–2019 Open Up Resources, © 2019 Illustrative Mathematics updates',
    license: 'CC BY 4.0',
    licenseRu: 'CC BY 4.0',
    licenseUrl: 'https://creativecommons.org/licenses/by/4.0/',
    attributionUz:
        'Muallif, nashr, litsenziya va URLni ko‘rsating. O‘zgarishlarni belgilang. Alohida uchinchi tomon materiallari va logotiplar uchun o‘z shartlari amal qiladi.',
    attributionRu:
        'Укажите автора, издание, лицензию и URL. Отметьте изменения. На отдельные сторонние материалы и логотипы распространяются их собственные условия.',
    modificationNoticeUz:
        'O‘zbek va rus tillariga tarjima qilinib, qisqa tushuntirish va formativ mashqlar BilimYo‘l uchun moslashtirilgan.',
    modificationNoticeRu:
        'Переведено на узбекский и русский языки; объяснения и формативные задания адаптированы для BilimYo‘l.',
    lessonIds: ['lesson_math_expressions_intro', 'lesson_math_equations_01'],
  ),
];

List<MathPilotSourceAttribution> mathPilotAttributionsForLesson(String lessonId) {
  return mathPilotSourceAttributions
      .where((entry) => entry.lessonIds.contains(lessonId))
      .toList(growable: false);
}
