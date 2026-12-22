export type FaqCategoryId =
  | 'all'
  | 'getting_started'
  | 'learning'
  | 'account'
  | 'technical'
  | 'billing';

export interface FaqEntry {
  id: string;
  category: Exclude<FaqCategoryId, 'all'>;
  qUz: string;
  qRu: string;
  aUz: string;
  aRu: string;
  keywords: string[];
}

export const FAQ_CATEGORIES: Array<{ id: FaqCategoryId; uz: string; ru: string }> = [
  { id: 'all', uz: 'Barçasi', ru: 'Все' },
  { id: 'getting_started', uz: 'Boşlaş va fanlar', ru: 'Старт и предметы' },
  { id: 'learning', uz: 'Darslar va AI', ru: 'Уроки и ИИ' },
  { id: 'account', uz: 'Hisob va xavfsizlik', ru: 'Аккаунт и защита' },
  { id: 'technical', uz: 'Texnik yordam', ru: 'Техподдержка' },
  { id: 'billing', uz: 'Obuna va B2B', ru: 'Подписка и B2B' },
];

export const FAQ_ITEMS: readonly FaqEntry[] = [
  {
    id: 'subjects',
    category: 'getting_started',
    qUz: 'BilimYöl platformasida qaysi fanlar mavjud?',
    qRu: 'Какие предметы доступны на платформе BilimYöl?',
    aUz: 'Hozirda 6 ta töliq yöl xaritasi mavjud: Matematika (79 mavzu), Fizika (0 dan Milliy Sertifikat A+ gaça, virtual laboratoriyalar bilan), Ingliz tili (CEFR A1–C2), Turk tili (CEFR A1–C2 va 3 ta töliq TYS Mock), Kompyuter savodxonligi hamda Mantiq. Fanlar bölimidan istalgan payt boshqa kursga ötişingiz mumkin.',
    aRu: 'Сейчас доступны 6 полных курсов: Математика (79 тем), Физика (с нуля до Национального сертификата A+ с виртуальными лабораториями), Английский язык (CEFR A1–C2), Турецкий язык (CEFR A1–C2 и 3 полных TYS Mock), Компьютерная грамотность и Логика. Переключиться между курсами можно в любой момент.',
    keywords: ['fanlar', 'kurslar', 'matematika', 'fizika', 'ingliz', 'turk', 'mantiq', 'kompyuter', 'tys', 'cefr'],
  },
  {
    id: 'study_plan',
    category: 'getting_started',
    qUz: 'Şaxsiy öquv rejam qanday tuziladi va uni özgartirsa böladimi?',
    qRu: 'Как составляется личный учебный план и можно ли его изменить?',
    aUz: 'Fan tanlanganda maqsadingiz (özlaştiriş, imtihon, könikma), kunlik vaqtingiz va diagnostika natijangiz asosida moslaşuvçan yöl xaritasi yaratiladi. Rejani Profil yoki Ta’lim yöli sahifasidagi «Öquv rejasini tahrirlaş» tugmasi orqali istalgan payt yangilaşingiz mumkin.',
    aRu: 'После выбора предмета платформа строит адаптивный маршрут по вашей цели, ежедневному времени и результатам диагностики. План можно изменить в любой момент в Профиле или на странице «Путь обучения».',
    keywords: ['reja', 'plan', 'yöl xaritasi', 'roadmap', 'onboarding', 'maqsad'],
  },
  {
    id: 'placement',
    category: 'getting_started',
    qUz: 'Diagnostika testi majburiymi va natijasi qayerda saqlanadi?',
    qRu: 'Обязателен ли диагностический тест и кто видит его результаты?',
    aUz: 'Diagnostika ixtiyoriy: agar fanni mutlaqo noldan boşlayotgan bölsangiz, töğridan-töğri tayanç darslardan boşlaşingiz mumkin. Diagnostika natijasi faqat sizning şaxsiy hisobingizda saqlanadi va qaysi darajadan boşlaşingizni aniqlaydi.',
    aRu: 'Диагностика добровольна: если вы начинаете с нуля, можно сразу перейти к базовым урокам. Результаты приватны, хранятся в вашем аккаунте и используются только для подбора уровня.',
    keywords: ['diagnostika', 'placement', 'test', 'daraja', 'cefr'],
  },
  {
    id: 'dynamic_variants',
    category: 'learning',
    qUz: 'Nega xato javob berganda yangi savol varianti beriladi?',
    qRu: 'Почему после ошибки платформа выдаёт новый вариант задания?',
    aUz: 'BilimYöl javobni yodlaş emas, mavzuni çuqur tuşunişga qaratilgan. Xato qilganingizda Yölçi sababini tuşuntiradi, qayta urinişda esa öşa qoidani tekşiradigan yangi sonlar, kontekst va variantlar beriladi.',
    aRu: 'BilimYöl учит пониманию, а не запоминанию ответов. После ошибки Yölçi объясняет причину, а при повторной попытке система генерирует новое задание того же уровня с другими числами или контекстом.',
    keywords: ['xato', 'variant', 'qayta uriniş', 'savol', 'dinamik'],
  },
  {
    id: 'virtual_labs',
    category: 'learning',
    qUz: 'Fizika va Kompyuter savodxonligidagi virtual laboratoriyalar qanday işlaydi?',
    qRu: 'Как работают виртуальные лаборатории по физике и компьютерной грамотности?',
    aUz: 'Har bir amaliy qadamda slayder va parametrlarni özgartirib real fizik qonuniyat yoki tizim xatti-harakatini jonli kuzatasiz. Keyingi bosqiçga ötiş uçun tajribani bajarib xulosani tasdiqlaşingiz kifoya.',
    aRu: 'На практическом шаге вы управляете параметрами и в реальном времени наблюдаете законы физики или работу симулятора. Чтобы перейти дальше, завершите эксперимент и подтвердите вывод.',
    keywords: ['laboratoriya', 'lab', 'fizika', 'simulyator', 'slayder'],
  },
  {
    id: 'yolchi_ai',
    category: 'learning',
    qUz: 'Yölçi AI ustozdan qanday samarali foydalaniş mumkin?',
    qRu: 'Как эффективно пользоваться Yölçi AI?',
    aUz: 'Yölçi AI dars içidagi aniq savol va mavzuni bilgan holda bosqiçma-bosqiç yordam beradi, lekin tayyor javobni şunçaki oşkor qilmaydi. Formulalar, grammatika qoidalari yoki xatolaringizni tahlil qiliş uçun dars yuqorisidagi «Yölçidan söraş» tugmasidan foydalaning.',
    aRu: 'Yölçi AI знает контекст текущего урока и помогает разобраться шаг за шагом, не раскрывая готовый ключ ответа. Нажмите «Спросить Yölçi» в уроке для разбора формул, правил или ошибок.',
    keywords: ['yolchi', 'ai', 'ustoz', 'chat', 'yordamçi'],
  },
  {
    id: 'srs_streak',
    category: 'learning',
    qUz: 'SRS flashcardlar va kunlik strik qanday hisoblanadi?',
    qRu: 'Как работают карточки SRS и дневная серия (стрик)?',
    aUz: 'Ingliz, Turk va Fizika kurslaridagi SRS kartalar öqilgan söz va formulalarni unutişdan oldin eslatib turadi. Har kuni kamida bitta maşq yoki dars bajarganingizda strik davom etadi; eslatmalarni Profildan yoqişingiz mumkin.',
    aRu: 'Карточки SRS в курсах английского, турецкого и физики напоминают слова и формулы до того, как они забудутся. Серия продолжается при ежедневной практике; напоминания настраиваются в Профиле.',
    keywords: ['srs', 'flashcard', 'strik', 'streak', 'eslatma', 'takrorlaş'],
  },
  {
    id: 'password_reset',
    category: 'account',
    qUz: 'Parolimni unutdim yoki özgartirmoqçiman — nima qilay?',
    qRu: 'Забыл пароль или хочу его сменить — что делать?',
    aUz: 'Kiriş sahifasidagi «Parolni unutdingizmi?» havolasi orqali poçtangizga tiklaş xati yuboring. Tizimga kirgan bölsangiz, Profil -> Hisob sozlamalari bölimida ham parolni tiklaş tugmasi mavjud.',
    aRu: 'На странице входа нажмите «Забыли пароль?», чтобы получить ссылку для сброса на email. Если вы уже вошли, кнопка сброса пароля также есть в разделе «Профиль».',
    keywords: ['parol', 'password', 'tiklaş', 'kiriş', 'login', 'email'],
  },
  {
    id: 'username_devices',
    category: 'account',
    qUz: 'Username özgartiriş va faol qurilmalarni nazorat qiliş qayerda?',
    qRu: 'Где изменить username и проверить активные устройства?',
    aUz: 'Profil sahifasida noyob @username’ingizni tekşirib yangilaşingiz mumkin. «Qurilmalar» tugmasi orqali hisobingizga kirgan barça brauzer va telefonlar röyxatini, oxirgi faollik vaqtini köriş hamda begona sessiyani bir bosishda yakunlaş mumkin.',
    aRu: 'В Профиле можно обновить уникальный @username. Раздел «Устройства» показывает все активные браузеры и телефоны, время последней активности и позволяет завершить любой сеанс в один клик.',
    keywords: ['username', 'qurilma', 'sessiya', 'xavfsizlik', 'device', 'chiqish'],
  },
  {
    id: 'audio_mic',
    category: 'technical',
    qUz: 'Ingliz va Turk tilida audio çiqmayapti yoki mikrofon işlamayapti',
    qRu: 'Не воспроизводится аудио или не работает микрофон в языковых курсах',
    aUz: 'Brauzer manzil satridagi qulf/sozlama belgisidan ovoz va mikrofon ruxsatini yoqing. Ovozni taniş (Speaking) funksiyasi faqat sizning roziligingiz bilan işga tuşadi va yozuvlar sukut böyiça serverda saqlanmaydi. Muammo davom etsa, murojaat yuboring.',
    aRu: 'Разрешите звук и микрофон в настройках браузера рядом с адресной строкой. Распознавание речи включается только с вашего согласия, а аудио по умолчанию не сохраняется на сервере. Если проблема осталась, отправьте обращение.',
    keywords: ['audio', 'mikrofon', 'ovoz', 'speaking', 'talaffuz', 'tovuş'],
  },
  {
    id: 'mobile_offline',
    category: 'technical',
    qUz: 'BilimYöl qaysi qurilmalarda işlaydi va oflayn rejimi bormi?',
    qRu: 'На каких устройствах работает BilimYöl и есть ли офлайн-режим?',
    aUz: 'Platforma veb-brauzerda (kompyuter va telefon) hamda Android va iOS mobil ilovalarida töliq sinxron işlaydi. Internet qisqa vaqt uzilganda ilova qobiği va öqilgan bosqiç saqlanadi, ammo javoblarni tekşiriş va progressni yozib qöyiş uçun internet talab qilinadi.',
    aRu: 'Платформа работает в браузере и в мобильных приложениях для Android и iOS с единой синхронизацией. При кратковременном обрыве сети интерфейс сохраняется, но для проверки ответов и сохранения прогресса нужен интернет.',
    keywords: ['android', 'ios', 'iphone', 'mobil', 'oflayn', 'offline', 'brauzer'],
  },
  {
    id: 'pricing_b2b',
    category: 'billing',
    qUz: 'Narxlar qanday va maktab/öquv markazlari (B2B) qanday ulanadi?',
    qRu: 'Сколько стоит обучение и как подключить школу или учебный центр (B2B)?',
    aUz: 'Demo rejimda ilk darslarni bepul sinab körişingiz mumkin. Ta’lim taşkilotlari, maktab sinflari va öquv markazlari uçun alohida ustoz paneli, guruhlar va analitika mavjud — ulaniş uçun «Obuna va B2B» kategoriyasi orqali murojaat qoldiring yoki Telegram’da yozing.',
    aRu: 'Первые уроки можно бесплатно попробовать в демо-режиме. Для школ, классов и учебных центров доступны панель учителя, группы и аналитика — оставьте заявку в категории «Подписка и B2B» или напишите в Telegram.',
    keywords: ['narx', 'obuna', 'bepul', 'demo', 'b2b', 'maktab', 'markaz', 'guruh', 'tölov'],
  },
];

export function filterFaqItems(
  query: string,
  category: FaqCategoryId,
  lang: 'uz' | 'ru',
): FaqEntry[] {
  const normalized = query.trim().toLowerCase();
  return FAQ_ITEMS.filter((item) => {
    if (category !== 'all' && item.category !== category) return false;
    if (!normalized) return true;
    const haystack = [
      lang === 'ru' ? item.qRu : item.qUz,
      lang === 'ru' ? item.aRu : item.aUz,
      item.qUz,
      item.qRu,
      ...item.keywords,
    ]
      .join(' ')
      .toLowerCase();
    return normalized.split(/\s+/).every((token) => haystack.includes(token));
  });
}
