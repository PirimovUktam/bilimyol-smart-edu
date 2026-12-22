import 'package:flutter/foundation.dart' show TargetPlatform, defaultTargetPlatform, kIsWeb;
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../core/auth/demo_session.dart';
import '../core/config/supabase_config.dart';

class SupportFaqItem {
  final String id;
  final String category;
  final String qUz;
  final String qRu;
  final String aUz;
  final String aRu;
  final List<String> keywords;

  const SupportFaqItem({
    required this.id,
    required this.category,
    required this.qUz,
    required this.qRu,
    required this.aUz,
    required this.aRu,
    required this.keywords,
  });

  String question(bool isRu) => isRu ? qRu : qUz;
  String answer(bool isRu) => isRu ? aRu : aUz;
}

const List<SupportFaqItem> supportFaqItems = [
  SupportFaqItem(
    id: 'subjects',
    category: 'getting_started',
    qUz: 'BilimYöl platformasida qaysi fanlar mavjud?',
    qRu: 'Какие предметы доступны на платформе BilimYöl?',
    aUz: 'Hozirda 6 ta töliq yöl xaritasi mavjud: Matematika (79 mavzu), Fizika (0 dan Milliy Sertifikat A+ gaça, virtual laboratoriyalar bilan), Ingliz tili (CEFR A1–C2), Turk tili (CEFR A1–C2 va 3 ta töliq TYS Mock), Kompyuter savodxonligi hamda Mantiq.',
    aRu: 'Сейчас доступны 6 полных курсов: Математика (79 тем), Физика (с нуля до Национального сертификата A+ с виртуальными лабораториями), Английский язык (CEFR A1–C2), Турецкий язык (CEFR A1–C2 и 3 полных TYS Mock), Компьютерная грамотность и Логика.',
    keywords: ['fanlar', 'kurslar', 'matematika', 'fizika', 'ingliz', 'turk', 'mantiq', 'kompyuter', 'tys', 'cefr'],
  ),
  SupportFaqItem(
    id: 'study_plan',
    category: 'getting_started',
    qUz: 'Şaxsiy öquv rejam qanday tuziladi va uni özgartirsa böladimi?',
    qRu: 'Как составляется личный учебный план и можно ли его изменить?',
    aUz: 'Fan tanlanganda maqsadingiz, kunlik vaqtingiz va diagnostika natijangiz asosida moslaşuvçan yöl xaritasi yaratiladi. Rejani Profil sahifasidan istalgan payt yangilaşingiz mumkin.',
    aRu: 'После выбора предмета платформа строит адаптивный маршрут по вашей цели, ежедневному времени и результатам диагностики. План можно обновить в Профиле в любой момент.',
    keywords: ['reja', 'plan', 'roadmap', 'onboarding', 'maqsad'],
  ),
  SupportFaqItem(
    id: 'placement',
    category: 'getting_started',
    qUz: 'Diagnostika testi majburiymi va natijasi qayerda saqlanadi?',
    qRu: 'Обязателен ли диагностический тест и кто видит его результаты?',
    aUz: 'Diagnostika ixtiyoriy: noldan boşlayotgan bölsangiz, töğridan-töğri tayanç darslardan boşlaşingiz mumkin. Natija faqat şaxsiy hisobingizda saqlanadi.',
    aRu: 'Диагностика добровольна: при старте с нуля можно сразу перейти к базовым урокам. Результаты приватны и хранятся только в вашем аккаунте.',
    keywords: ['diagnostika', 'placement', 'test', 'daraja'],
  ),
  SupportFaqItem(
    id: 'dynamic_variants',
    category: 'learning',
    qUz: 'Nega xato javob berganda yangi savol varianti beriladi?',
    qRu: 'Почему после ошибки платформа выдаёт новый вариант задания?',
    aUz: 'BilimYöl javobni yodlaş emas, mavzuni tuşunişga qaratilgan. Xato qilganingizda Yölçi sababini tuşuntiradi, qayta urinişda esa öşa qoidani tekşiradigan yangi sonlar va variantlar beriladi.',
    aRu: 'BilimYöl учит пониманию, а не запоминанию ответов. После ошибки Yölçi объясняет причину, а при новой попытке выдаётся новое задание того же уровня.',
    keywords: ['xato', 'variant', 'qayta', 'savol', 'dinamik'],
  ),
  SupportFaqItem(
    id: 'virtual_labs',
    category: 'learning',
    qUz: 'Fizika va Kompyuter savodxonligidagi virtual laboratoriyalar qanday işlaydi?',
    qRu: 'Как работают виртуальные лаборатории по физике и компьютерной грамотности?',
    aUz: 'Amaliy qadamda parametrlarni özgartirib real qonuniyatni jonli kuzatasiz. Keyingi bosqiçga ötiş uçun tajribani bajarib xulosani tasdiqlaşingiz kifoya.',
    aRu: 'На практическом шаге вы управляете параметрами и наблюдаете законы физики или работу симулятора в реальном времени. Для перехода дальше подтвердите вывод.',
    keywords: ['laboratoriya', 'lab', 'fizika', 'simulyator'],
  ),
  SupportFaqItem(
    id: 'yolchi_ai',
    category: 'learning',
    qUz: 'Yölçi AI ustozdan qanday samarali foydalaniş mumkin?',
    qRu: 'Как эффективно пользоваться Yölçi AI?',
    aUz: 'Yölçi AI dars içidagi aniq savol va mavzuni bilgan holda bosqiçma-bosqiç yordam beradi. Formulalar, grammatika yoki xatolarni tahlil qiliş uçun «Yölçidan söraş» tugmasidan foydalaning.',
    aRu: 'Yölçi AI знает контекст текущего урока и помогает шаг за шагом, не раскрывая готовый ключ. Используйте кнопку «Спросить Yölçi» внутри урока.',
    keywords: ['yolchi', 'ai', 'ustoz', 'chat'],
  ),
  SupportFaqItem(
    id: 'srs_streak',
    category: 'learning',
    qUz: 'SRS flashcardlar va kunlik strik qanday hisoblanadi?',
    qRu: 'Как работают карточки SRS и дневная серия (стрик)?',
    aUz: 'SRS kartalar öqilgan söz va formulalarni unutişdan oldin eslatib turadi. Har kuni kamida bitta maşq bajarganingizda strik davom etadi.',
    aRu: 'Карточки SRS напоминают слова и формулы до того, как они забудутся. Серия продолжается при ежедневной практике.',
    keywords: ['srs', 'flashcard', 'strik', 'streak', 'eslatma'],
  ),
  SupportFaqItem(
    id: 'password_reset',
    category: 'account',
    qUz: 'Parolimni unutdim yoki özgartirmoqçiman — nima qilay?',
    qRu: 'Забыл пароль или хочу его сменить — что делать?',
    aUz: 'Kiriş sahifasidagi «Parolni unutdingizmi?» havolasi orqali poçtangizga tiklaş xati yuboring. Profil sahifasida ham parolni özgartiriş tugmasi mavjud.',
    aRu: 'На экране входа нажмите «Забыли пароль?», чтобы получить ссылку для сброса на email. Кнопка смены пароля есть и в Профиле.',
    keywords: ['parol', 'password', 'tiklaş', 'login'],
  ),
  SupportFaqItem(
    id: 'username_devices',
    category: 'account',
    qUz: 'Username özgartiriş va faol qurilmalarni nazorat qiliş qayerda?',
    qRu: 'Где изменить username и проверить активные устройства?',
    aUz: 'Profil sahifasida @username’ingizni yangilaşingiz hamda «Qurilmalar» bölimida barça faol sessiyalarni körib, istalganini bir bosishda çiqarişingiz mumkin.',
    aRu: 'В Профиле можно изменить @username, а в разделе «Устройства» — просмотреть все активные сеансы и завершить любой из них.',
    keywords: ['username', 'qurilma', 'sessiya', 'xavfsizlik', 'device'],
  ),
  SupportFaqItem(
    id: 'audio_mic',
    category: 'technical',
    qUz: 'Audio çiqmayapti yoki mikrofon işlamayapti',
    qRu: 'Не воспроизводится аудио или не работает микрофон',
    aUz: 'Qurilma sozlamalaridan ilovaga ovoz va mikrofon ruxsatini bering. Nutqni taniş faqat roziligingiz bilan işlaydi va yozuvlar sukut böyiça serverda saqlanmaydi.',
    aRu: 'Разрешите звук и микрофон для приложения в настройках устройства. Распознавание речи работает только с вашего согласия и не сохраняет записи на сервере по умолчанию.',
    keywords: ['audio', 'mikrofon', 'ovoz', 'speaking', 'talaffuz'],
  ),
  SupportFaqItem(
    id: 'mobile_offline',
    category: 'technical',
    qUz: 'BilimYöl qaysi qurilmalarda işlaydi va oflayn rejimi bormi?',
    qRu: 'На каких устройствах работает BilimYöl и есть ли офлайн-режим?',
    aUz: 'Platforma veb-brauzer, Android va iOS ilovalarida yagona sinxronizatsiya bilan işlaydi. Javoblarni baholaş va progressni saqlaş uçun internet kerak.',
    aRu: 'Платформа работает в браузере, на Android и iOS с единой синхронизацией. Для проверки ответов и сохранения прогресса нужен интернет.',
    keywords: ['android', 'ios', 'iphone', 'mobil', 'oflayn', 'offline'],
  ),
  SupportFaqItem(
    id: 'pricing_b2b',
    category: 'billing',
    qUz: 'Narxlar qanday va maktab/öquv markazlari (B2B) qanday ulanadi?',
    qRu: 'Сколько стоит обучение и как подключить школу или учебный центр (B2B)?',
    aUz: 'Demo rejimda ilk darslarni bepul sinab körişingiz mumkin. Maktab va öquv markazlari uçun «Obuna va B2B» kategoriyasi orqali murojaat qoldiring yoki Telegram’da yozing.',
    aRu: 'Первые уроки доступны бесплатно в демо-режиме. Для школ и учебных центров оставьте заявку в категории «Подписка и B2B» или напишите в Telegram.',
    keywords: ['narx', 'obuna', 'bepul', 'demo', 'b2b', 'maktab', 'markaz'],
  ),
];

List<SupportFaqItem> filterSupportFaq({
  required String query,
  required String category,
  required bool isRu,
}) {
  final normalized = query.trim().toLowerCase();
  return supportFaqItems.where((item) {
    if (category != 'all' && item.category != category) return false;
    if (normalized.isEmpty) return true;
    final haystack = [
      item.question(isRu),
      item.answer(isRu),
      item.qUz,
      item.qRu,
      ...item.keywords,
    ].join(' ').toLowerCase();
    return normalized
        .split(RegExp(r'\s+'))
        .where((token) => token.isNotEmpty)
        .every(haystack.contains);
  }).toList(growable: false);
}

class SupportTicketSummary {
  final String id;
  final String ticketCode;
  final String category;
  final String priority;
  final String status;
  final String subject;
  final String? courseId;
  final String platform;
  final bool userHasUnread;
  final DateTime lastMessageAt;
  final DateTime createdAt;
  final int messageCount;
  final String? lastMessagePreview;

  const SupportTicketSummary({
    required this.id,
    required this.ticketCode,
    required this.category,
    required this.priority,
    required this.status,
    required this.subject,
    this.courseId,
    required this.platform,
    required this.userHasUnread,
    required this.lastMessageAt,
    required this.createdAt,
    required this.messageCount,
    this.lastMessagePreview,
  });

  factory SupportTicketSummary.fromJson(Map<String, dynamic> json) {
    return SupportTicketSummary(
      id: (json['id'] as String?) ?? '',
      ticketCode: (json['ticket_code'] as String?) ?? '',
      category: (json['category'] as String?) ?? 'other',
      priority: (json['priority'] as String?) ?? 'normal',
      status: (json['status'] as String?) ?? 'open',
      subject: (json['subject'] as String?) ?? '',
      courseId: json['course_id'] as String?,
      platform: (json['platform'] as String?) ?? 'android',
      userHasUnread: json['user_has_unread'] == true,
      lastMessageAt:
          DateTime.tryParse((json['last_message_at'] as String?) ?? '') ??
          DateTime.now(),
      createdAt:
          DateTime.tryParse((json['created_at'] as String?) ?? '') ??
          DateTime.now(),
      messageCount: (json['message_count'] as num?)?.toInt() ?? 0,
      lastMessagePreview: json['last_message_preview'] as String?,
    );
  }
}

class SupportTicketMessage {
  final int id;
  final String senderRole;
  final String senderName;
  final String body;
  final DateTime createdAt;

  const SupportTicketMessage({
    required this.id,
    required this.senderRole,
    required this.senderName,
    required this.body,
    required this.createdAt,
  });

  factory SupportTicketMessage.fromJson(Map<String, dynamic> json) {
    return SupportTicketMessage(
      id: (json['id'] as num?)?.toInt() ?? 0,
      senderRole: (json['sender_role'] as String?) ?? 'user',
      senderName: (json['sender_name'] as String?) ?? 'Foydalanuvçi',
      body: (json['body'] as String?) ?? '',
      createdAt:
          DateTime.tryParse((json['created_at'] as String?) ?? '') ??
          DateTime.now(),
    );
  }
}

class SupportTicketThread {
  final SupportTicketSummary ticket;
  final List<SupportTicketMessage> messages;

  const SupportTicketThread({required this.ticket, required this.messages});
}

class SupportTicketListResult {
  final int total;
  final int unread;
  final List<SupportTicketSummary> rows;

  const SupportTicketListResult({
    required this.total,
    required this.unread,
    required this.rows,
  });
}

String detectSupportPlatform() {
  if (kIsWeb) return 'web';
  return switch (defaultTargetPlatform) {
    TargetPlatform.android => 'android',
    TargetPlatform.iOS => 'ios',
    TargetPlatform.windows ||
    TargetPlatform.macOS ||
    TargetPlatform.linux => 'desktop',
    TargetPlatform.fuchsia => 'other',
  };
}

class SupportService {
  final SupabaseClient? _client;

  const SupportService(this._client);

  bool get isAvailable =>
      _client != null &&
      SupabaseConfig.hasRemoteConfiguration &&
      !demoSessionActive.value &&
      _client.auth.currentUser != null;

  Future<({String id, String ticketCode})> createTicket({
    required String category,
    required String priority,
    required String subject,
    required String body,
    String? courseId,
    Map<String, dynamic>? appContext,
  }) async {
    final client = _client;
    if (!isAvailable || client == null) {
      throw StateError('unavailable');
    }
    final res = await client.rpc(
      'create_support_ticket',
      params: {
        'p_category': category,
        'p_subject': subject.trim(),
        'p_body': body.trim(),
        'p_priority': priority,
        'p_course_id': courseId,
        'p_lesson_id': null,
        'p_platform': detectSupportPlatform(),
        'p_app_context': appContext ?? const <String, dynamic>{},
      },
    );
    final map = Map<String, dynamic>.from(res as Map);
    return (
      id: (map['id'] as String?) ?? '',
      ticketCode: (map['ticket_code'] as String?) ?? '',
    );
  }

  Future<SupportTicketListResult> listMyTickets({int limit = 25}) async {
    final client = _client;
    if (!isAvailable || client == null) {
      throw StateError('unavailable');
    }
    final res = await client.rpc(
      'list_my_support_tickets',
      params: {'p_limit': limit, 'p_offset': 0},
    );
    final map = Map<String, dynamic>.from(res as Map);
    final rawRows = (map['rows'] as List<dynamic>? ?? const []);
    return SupportTicketListResult(
      total: (map['total'] as num?)?.toInt() ?? 0,
      unread: (map['unread'] as num?)?.toInt() ?? 0,
      rows: rawRows
          .whereType<Map>()
          .map((row) => SupportTicketSummary.fromJson(Map<String, dynamic>.from(row)))
          .toList(growable: false),
    );
  }

  Future<SupportTicketThread> getThread(String ticketId) async {
    final client = _client;
    if (!isAvailable || client == null) {
      throw StateError('unavailable');
    }
    final res = await client.rpc(
      'get_support_ticket_thread',
      params: {'p_ticket_id': ticketId},
    );
    final map = Map<String, dynamic>.from(res as Map);
    final ticketMap = Map<String, dynamic>.from(map['ticket'] as Map);
    final rawMsgs = (map['messages'] as List<dynamic>? ?? const []);
    return SupportTicketThread(
      ticket: SupportTicketSummary.fromJson(ticketMap),
      messages: rawMsgs
          .whereType<Map>()
          .map((row) => SupportTicketMessage.fromJson(Map<String, dynamic>.from(row)))
          .toList(growable: false),
    );
  }

  Future<void> replyMyTicket(String ticketId, String body) async {
    final client = _client;
    if (!isAvailable || client == null) {
      throw StateError('unavailable');
    }
    await client.rpc(
      'reply_my_support_ticket',
      params: {'p_ticket_id': ticketId, 'p_body': body.trim()},
    );
  }
}

final supportServiceProvider = Provider<SupportService>(
  (ref) => SupportService(SupabaseConfig.client),
);
