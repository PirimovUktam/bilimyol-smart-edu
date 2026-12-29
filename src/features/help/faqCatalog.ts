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
  qEn: string;
  aUz: string;
  aRu: string;
  aEn: string;
  keywords: string[];
}

export const FAQ_CATEGORIES: Array<{ id: FaqCategoryId; uz: string; ru: string; en: string }> = [
  { id: 'all', uz: 'Barçasi', ru: 'Все', en: 'All' },
  { id: 'getting_started', uz: 'Boşlaş va fanlar', ru: 'Старт и предметы', en: 'Getting started & subjects' },
  { id: 'learning', uz: 'Darslar va AI', ru: 'Уроки и ИИ', en: 'Lessons & AI' },
  { id: 'account', uz: 'Hisob va xavfsizlik', ru: 'Аккаунт и защита', en: 'Account & security' },
  { id: 'technical', uz: 'Texnik yordam', ru: 'Техподдержка', en: 'Technical support' },
  { id: 'billing', uz: 'Obuna va B2B', ru: 'Подписка и B2B', en: 'Plans & B2B' },
];

export const FAQ_ITEMS: readonly FaqEntry[] = [
  {
    id: 'subjects',
    category: 'getting_started',
    qUz: 'BilimYöl platformasida qaysi fanlar mavjud?',
    qRu: 'Какие предметы доступны на платформе BilimYöl?',
    qEn: 'Which subjects are available on BilimYöl?',
    aUz: 'Hozirda 6 ta töliq yöl xaritasi mavjud: Matematika (79 mavzu), Fizika (0 dan Milliy Sertifikat A+ gaça, virtual laboratoriyalar bilan), Ingliz tili (CEFR A1–C2), Turk tili (CEFR A1–C2 va 3 ta töliq TYS Mock), Kompyuter savodxonligi hamda Mantiq. Fanlar bölimidan istalgan payt boşqa kursga ötişingiz mumkin.',
    aRu: 'Сейчас доступны 6 полных курсов: Математика (79 тем), Физика (с нуля до Национального сертификата A+ с виртуальными лабораториями), Английский язык (CEFR A1–C2), Турецкий язык (CEFR A1–C2 и 3 полных TYS Mock), Компьютерная грамотность и Логика. Переключиться между курсами можно в любой момент.',
    aEn: 'Six complete learning tracks are available: Mathematics (79 topics), Physics (from basics to National Certificate A+ with virtual labs), English (CEFR A1–C2), Turkish (CEFR A1–C2 plus 3 full TYS Mock exams), Computer Literacy, and Logic. You can switch subjects anytime.',
    keywords: ['fanlar', 'kurslar', 'matematika', 'fizika', 'ingliz', 'turk', 'mantiq', 'kompyuter', 'tys', 'cefr', 'subjects', 'physics', 'math', 'english', 'turkish', 'logic'],
  },
  {
    id: 'study_plan',
    category: 'getting_started',
    qUz: 'Şaxsiy öquv rejam qanday tuziladi va uni özgartirsa böladimi?',
    qRu: 'Как составляется личный учебный план и можно ли его изменить?',
    qEn: 'How is my personal study plan built and can I change it?',
    aUz: 'Fan tanlanganda maqsadingiz (özlaştiriş, imtihon, könikma), kunlik vaqtingiz va diagnostika natijangiz asosida moslaşuvçan yöl xaritasi yaratiladi. Rejani Profil yoki Ta’lim yöli sahifasidagi «Öquv rejasini tahrirlaş» tugmasi orqali istalgan payt yangilaşingiz mumkin.',
    aRu: 'После выбора предмета платформа строит адаптивный маршрут по вашей цели, ежедневному времени и результатам диагностики. План можно изменить в любой момент в Профиле или на странице «Путь обучения».',
    aEn: 'After you choose a subject, BilimYöl builds an adaptive roadmap from your goal, daily study budget, and diagnostic results. You can update your plan anytime from Profile or the Learning Path screen.',
    keywords: ['reja', 'plan', 'yöl xaritasi', 'roadmap', 'onboarding', 'maqsad', 'study plan', 'goal'],
  },
  {
    id: 'placement',
    category: 'getting_started',
    qUz: 'Diagnostika testi majburiymi va natijasi qayerda saqlanadi?',
    qRu: 'Обязателен ли диагностический тест и кто видит его результаты?',
    qEn: 'Is the diagnostic test mandatory and who can see my results?',
    aUz: 'Diagnostika ixtiyoriy: agar fanni mutlaqo noldan boşlayotgan bölsangiz, töğridan-töğri tayanç darslardan boşlaşingiz mumkin. Diagnostika natijasi faqat sizning şaxsiy hisobingizda saqlanadi va qaysi darajadan boşlaşingizni aniqlaydi.',
    aRu: 'Диагностика добровольна: если вы начинаете с нуля, можно сразу перейти к базовым урокам. Результаты приватны, хранятся в вашем аккаунте и используются только для подбора уровня.',
    aEn: 'The diagnostic is optional: if you are starting from scratch, you can begin directly with starter lessons. Results are private, stored only in your account, and used to pick your starting level.',
    keywords: ['diagnostika', 'placement', 'test', 'daraja', 'cefr', 'diagnostic', 'level'],
  },
  {
    id: 'dynamic_variants',
    category: 'learning',
    qUz: 'Nega xato javob berganda yangi savol varianti beriladi?',
    qRu: 'Почему после ошибки платформа выдаёт новый вариант задания?',
    qEn: 'Why do I get a new question variant after a mistake?',
    aUz: 'BilimYöl javobni yodlaş emas, mavzuni çuqur tuşunişga qaratilgan. Xato qilganingizda Yölçi sababini tuşuntiradi, qayta urinişda esa öşa qoidani tekşiradigan yangi sonlar, kontekst va variantlar beriladi.',
    aRu: 'BilimYöl учит пониманию, а не запоминанию ответов. После ошибки Yölçi объясняет причину, а при повторной попытке система генерирует новое задание того же уровня с другими числами или контекстом.',
    aEn: 'BilimYöl focuses on true understanding instead of memorizing answers. After a mistake, Yölçi explains why and generates a fresh question testing the same rule with new numbers or context.',
    keywords: ['xato', 'variant', 'qayta uriniş', 'savol', 'dinamik', 'mistake', 'retry', 'question'],
  },
  {
    id: 'virtual_labs',
    category: 'learning',
    qUz: 'Fizika va Kompyuter savodxonligidagi virtual laboratoriyalar qanday işlaydi?',
    qRu: 'Как работают виртуальные лаборатории по физике и компьютерной грамотности?',
    qEn: 'How do virtual labs work in Physics and Computer Literacy?',
    aUz: 'Har bir amaliy qadamda slayder va parametrlarni özgartirib real fizik qonuniyat yoki tizim xatti-harakatini jonli kuzatasiz. Keyingi bosqiçga ötiş uçun tajribani bajarib xulosani tasdiqlaşingiz kifoya.',
    aRu: 'На практическом шаге вы управляете параметрами и в реальном времени наблюдаете законы физики или работу симулятора. Чтобы перейти дальше, завершите эксперимент и подтвердите вывод.',
    aEn: 'On interactive practice steps, adjust sliders and parameters to observe live physical laws or system behavior in real time. Complete the experiment and confirm the scientific conclusion to unlock the next step.',
    keywords: ['laboratoriya', 'lab', 'fizika', 'simulyator', 'slayder', 'virtual lab', 'physics', 'simulator'],
  },
  {
    id: 'yolchi_ai',
    category: 'learning',
    qUz: 'Yölçi AI ustozdan qanday samarali foydalaniş mumkin?',
    qRu: 'Как эффективно пользоваться Yölçi AI?',
    qEn: 'How can I get the most out of Yölçi AI?',
    aUz: 'Yölçi AI dars içidagi aniq savol va mavzuni bilgan holda bosqiçma-bosqiç yordam beradi, lekin tayyor javobni şunçaki oşkor qilmaydi. Formulalar, grammatika qoidalari yoki xatolaringizni tahlil qiliş uçun dars yuqorisidagi «Yölçidan söraş» tugmasidan foydalaning.',
    aRu: 'Yölçi AI знает контекст текущего урока и помогает разобраться шаг за шагом, не раскрывая готовый ключ ответа. Нажмите «Спросить Yölçi» в уроке для разбора формул, правил или ошибок.',
    aEn: 'Yölçi AI knows your active lesson and guides you step by step without simply giving away the answer key. Click “Ask Yölçi” inside any lesson to review formulas, grammar rules, or mistakes.',
    keywords: ['yolchi', 'ai', 'ustoz', 'chat', 'yordamçi', 'tutor', 'assistant'],
  },
  {
    id: 'srs_streak',
    category: 'learning',
    qUz: 'SRS flashcardlar va kunlik strik qanday hisoblanadi?',
    qRu: 'Как работают карточки SRS и дневная серия (стрик)?',
    qEn: 'How do SRS flashcards and the daily streak work?',
    aUz: 'Ingliz, Turk va Fizika kurslaridagi SRS kartalar öqilgan söz va formulalarni unutişdan oldin eslatib turadi. Har kuni kamida bitta maşq yoki dars bajarganingizda strik davom etadi; eslatmalarni Profildan yoqişingiz mumkin.',
    aRu: 'Карточки SRS в курсах английского, турецкого и физики напоминают слова и формулы до того, как они забудутся. Серия продолжается при ежедневной практике; напоминания настраиваются в Профиле.',
    aEn: 'Spaced-repetition (SRS) flashcards in English, Turkish, and Physics schedule words and formulas right before you forget them. Complete at least one exercise or lesson each day to maintain your streak; reminders can be configured in Profile.',
    keywords: ['srs', 'flashcard', 'strik', 'streak', 'eslatma', 'takrorlaş', 'cards', 'reminder'],
  },
  {
    id: 'password_reset',
    category: 'account',
    qUz: 'Parolimni unutdim yoki özgartirmoqçiman — nima qilay?',
    qRu: 'Забыл пароль или хочу его сменить — что делать?',
    qEn: 'I forgot my password or want to change it — what should I do?',
    aUz: 'Kiriş sahifasidagi «Parolni unutdingizmi?» havolasi orqali poçtangizga tiklaş xati yuboring. Tizimga kirgan bölsangiz, Profil -> Hisob sozlamalari bölimida ham parolni tiklaş tugmasi mavjud.',
    aRu: 'На странице входа нажмите «Забыли пароль?», чтобы получить ссылку для сброса на email. Если вы уже вошли, кнопка сброса пароля также есть в разделе «Профиль».',
    aEn: 'Click “Forgot password?” on the sign-in screen to receive a password recovery link by email. If you are already signed in, you can also trigger a password reset from Profile.',
    keywords: ['parol', 'password', 'tiklaş', 'kiriş', 'login', 'email', 'reset'],
  },
  {
    id: 'username_devices',
    category: 'account',
    qUz: 'Username özgartiriş va faol qurilmalarni nazorat qiliş qayerda?',
    qRu: 'Где изменить username и проверить активные устройства?',
    qEn: 'Where can I update my username and check active devices?',
    aUz: 'Profil sahifasida noyob @username’ingizni tekşirib yangilaşingiz mumkin. «Qurilmalar» tugmasi orqali hisobingizga kirgan barça brauzer va telefonlar röyxatini, oxirgi faollik vaqtini köriş hamda begona sessiyani bir bosişda yakunlaş mumkin.',
    aRu: 'В Профиле можно обновить уникальный @username. Раздел «Устройства» показывает все активные браузеры и телефоны, время последней активности и позволяет завершить любой сеанс в один клик.',
    aEn: 'You can check and update your unique @username on the Profile screen. Open “Devices” to inspect all active browsers and phones, see recent activity, and sign out any unfamiliar session in one tap.',
    keywords: ['username', 'qurilma', 'sessiya', 'xavfsizlik', 'device', 'chiqish', 'sessions', 'security'],
  },
  {
    id: 'audio_mic',
    category: 'technical',
    qUz: 'Ingliz va Turk tilida audio çiqmayapti yoki mikrofon işlamayapti',
    qRu: 'Не воспроизводится аудио или не работает микрофон в языковых курсах',
    qEn: 'Audio is not playing or the microphone is not working in language lessons',
    aUz: 'Brauzer manzil satridagi qulf/sozlama belgisidan ovoz va mikrofon ruxsatini yoqing. Ovozni taniş (Speaking) funksiyasi faqat sizning roziligingiz bilan işga tuşadi va yozuvlar sukut böyiça serverda saqlanmaydi. Muammo davom etsa, murojaat yuboring.',
    aRu: 'Разрешите звук и микрофон в настройках браузера рядом с адресной строкой. Распознавание речи включается только с вашего согласия, а аудио по умолчанию не сохраняется на сервере. Если проблема осталась, отправьте обращение.',
    aEn: 'Allow audio and microphone permissions from the lock/site-settings icon in your browser address bar. Speech recognition only runs with your explicit consent and audio is never stored on our servers. Submit a support ticket if the issue persists.',
    keywords: ['audio', 'mikrofon', 'ovoz', 'speaking', 'talaffuz', 'tovuş', 'microphone', 'sound'],
  },
  {
    id: 'mobile_offline',
    category: 'technical',
    qUz: 'BilimYöl qaysi qurilmalarda işlaydi va oflayn rejimi bormi?',
    qRu: 'На каких устройствах работает BilimYöl и есть ли офлайн-режим?',
    qEn: 'Which devices support BilimYöl and is there an offline mode?',
    aUz: 'Platforma veb-brauzerda (kompyuter va telefon) hamda Android va iOS mobil ilovalarida töliq sinxron işlaydi. Internet qisqa vaqt uzilganda ilova qobiği va öqilgan bosqiç saqlanadi, ammo javoblarni tekşiriş va progressni yozib qöyiş uçun internet talab qilinadi.',
    aRu: 'Платформа работает в браузере и в мобильных приложениях для Android и iOS с единой синхронизацией. При кратковременном обрыве сети интерфейс сохраняется, но для проверки ответов и сохранения прогресса нужен интернет.',
    aEn: 'BilimYöl works across web browsers (desktop and mobile) as well as native Android and iOS apps with full sync. The app shell stays cached during short disconnects, while an internet connection is required to grade answers and sync progress.',
    keywords: ['android', 'ios', 'iphone', 'mobil', 'oflayn', 'offline', 'brauzer', 'mobile', 'devices'],
  },
  {
    id: 'pricing_b2b',
    category: 'billing',
    qUz: 'Narxlar qanday va maktab/öquv markazlari (B2B) qanday ulanadi?',
    qRu: 'Сколько стоит обучение и как подключить школу или учебный центр (B2B)?',
    qEn: 'What does BilimYöl cost and how can schools or learning centers (B2B) join?',
    aUz: 'Demo rejimda ilk darslarni bepul sinab körişingiz mumkin. Ta’lim taşkilotlari, maktab sinflari va öquv markazlari uçun alohida ustoz paneli, guruhlar va analitika mavjud — ulaniş uçun «Obuna va B2B» kategoriyasi orqali murojaat qoldiring yoki Telegram’da yozing.',
    aRu: 'Первые уроки можно бесплатно попробовать в демо-режиме. Для школ, классов и учебных центров доступны панель учителя, группы и аналитика — оставьте заявку в категории «Подписка и B2B» или напишите в Telegram.',
    aEn: 'You can try starter lessons for free in demo mode. Schools, classrooms, and learning centers get a dedicated teacher dashboard, student groups, and analytics — submit a request under “Plans & B2B” or contact us on Telegram.',
    keywords: ['narx', 'obuna', 'bepul', 'demo', 'b2b', 'maktab', 'markaz', 'guruh', 'tölov', 'pricing', 'school', 'billing'],
  },
];

export function filterFaqItems(
  query: string,
  category: FaqCategoryId,
  lang: 'uz' | 'ru' | 'en',
): FaqEntry[] {
  const normalized = query.trim().toLowerCase();
  return FAQ_ITEMS.filter((item) => {
    if (category !== 'all' && item.category !== category) return false;
    if (!normalized) return true;
    const primaryQ = lang === 'ru' ? item.qRu : lang === 'en' ? item.qEn : item.qUz;
    const primaryA = lang === 'ru' ? item.aRu : lang === 'en' ? item.aEn : item.aUz;
    const haystack = [
      primaryQ,
      primaryA,
      item.qUz,
      item.qRu,
      item.qEn,
      ...item.keywords,
    ]
      .join(' ')
      .toLowerCase();
    return normalized.split(/\s+/).every((token) => haystack.includes(token));
  });
}
