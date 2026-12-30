import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:url_launcher/url_launcher.dart';

import '../../app/providers.dart';
import '../../core/l10n/app_strings.dart';
import '../../core/theme/app_semantic_colors.dart';
import '../../core/theme/app_typography.dart';
import '../../core/widgets/app_badge.dart';
import '../../core/widgets/app_button.dart';
import '../../core/widgets/app_card.dart';
import '../../core/widgets/friendly_error_state.dart';
import '../../data/support_service.dart';

const String _telegramSupportUrl = 'https://t.me/pirimovuktam';

const List<(String, String, String, String)> _faqCategoryMeta = [
  ('all', 'Barçasi', 'Все', 'All'),
  ('getting_started', 'Boşlaş', 'Старт', 'Getting started'),
  ('learning', 'Darslar va AI', 'Уроки и ИИ', 'Lessons & AI'),
  ('account', 'Hisob', 'Аккаунт', 'Account'),
  ('technical', 'Texnik', 'Техподдержка', 'Technical'),
  ('billing', 'Obuna va B2B', 'Подписка и B2B', 'Billing & B2B'),
];

const List<(String, String, String, String)> _ticketCategories = [
  ('technical', 'Texnik muammo', 'Техническая проблема', 'Technical issue'),
  ('lesson_content', 'Dars va testlar', 'Уроки и тесты', 'Lessons & quizzes'),
  ('account_access', 'Hisob va kiriş', 'Аккаунт и вход', 'Account & sign-in'),
  ('billing', 'Obuna va B2B', 'Подписка и B2B', 'Billing & B2B'),
  ('suggestion', 'Taklif va ğoya', 'Идея и предложение', 'Suggestion & idea'),
  ('other', 'Boşqa savol', 'Другой вопрос', 'Other question'),
];

const List<(String, String, String, String)> _ticketPriorities = [
  ('low', 'Past', 'Низкий', 'Low'),
  ('normal', 'Oddiy', 'Обычный', 'Normal'),
  ('high', 'Yuqori', 'Высокий', 'High'),
  ('urgent', 'Şoşilinç', 'Срочный', 'Urgent'),
];

String _metaLabel((String, String, String, String) item, AppStrings s) =>
    s.pick(uz: item.$2, ru: item.$3, en: item.$4);

(String, AppBadgeVariant) _statusMeta(String status, AppStrings s) =>
    switch (status) {
      'open' => (
        s.pick(uz: 'Yangi', ru: 'Новый', en: 'Open'),
        AppBadgeVariant.blue,
      ),
      'in_progress' => (
        s.pick(uz: 'Körib çiqilmoqda', ru: 'В работе', en: 'In progress'),
        AppBadgeVariant.amber,
      ),
      'answered' => (
        s.pick(uz: 'Javob berildi', ru: 'Есть ответ', en: 'Answered'),
        AppBadgeVariant.blue,
      ),
      'resolved' => (
        s.pick(uz: 'Hal qilindi', ru: 'Решено', en: 'Resolved'),
        AppBadgeVariant.emerald,
      ),
      'closed' => (
        s.pick(uz: 'Yopildi', ru: 'Закрыто', en: 'Closed'),
        AppBadgeVariant.slate,
      ),
      _ => (status, AppBadgeVariant.slate),
    };

String _categoryLabel(String category, AppStrings s) {
  for (final item in _ticketCategories) {
    if (item.$1 == category) return _metaLabel(item, s);
  }
  return category;
}

String _formatShortDt(DateTime dt) {
  final local = dt.toLocal();
  String p(int v) => v.toString().padLeft(2, '0');
  return '${p(local.day)}.${p(local.month)} ${p(local.hour)}:${p(local.minute)}';
}

class SupportScreen extends ConsumerStatefulWidget {
  final String? initialTicketId;

  const SupportScreen({super.key, this.initialTicketId});

  @override
  ConsumerState<SupportScreen> createState() => _SupportScreenState();
}

class _SupportScreenState extends ConsumerState<SupportScreen> {
  int _tabIndex = 0; // 0: FAQ, 1: New Ticket, 2: My Tickets
  String _searchQuery = '';
  String _faqCategory = 'all';
  String? _expandedFaqId = 'subjects';

  // Form state
  String _category = 'technical';
  String _priority = 'normal';
  String? _selectedCourseId;
  final _searchController = TextEditingController();
  final _subjectController = TextEditingController();
  final _bodyController = TextEditingController();
  final _replyController = TextEditingController();
  final _chatScrollController = ScrollController();
  bool _submitting = false;
  String? _subjectError;
  String? _bodyError;
  String? _formError;
  ({String id, String ticketCode})? _createdReceipt;

  // Tickets & thread state
  List<SupportTicketSummary> _tickets = const [];
  int _unreadCount = 0;
  bool _loadingTickets = false;
  String? _ticketsError;
  String? _selectedTicketId;
  SupportTicketThread? _activeThread;
  bool _loadingThread = false;
  String? _threadError;
  int _threadRequestSeq = 0;
  bool _sendingReply = false;
  String? _replyError;

  @override
  void initState() {
    super.initState();
    _selectedCourseId = ref.read(courseStateNotifierProvider).activeCourse?.id;
    final initialId = widget.initialTicketId?.trim();
    if (initialId != null && initialId.isNotEmpty) {
      _tabIndex = 2;
    }
    if (ref.read(supportServiceProvider).isAvailable) {
      unawaited(_loadMyTickets());
      if (initialId != null && initialId.isNotEmpty) {
        WidgetsBinding.instance.addPostFrameCallback((_) {
          if (mounted) unawaited(_openThread(initialId));
        });
      }
    }
  }

  @override
  void dispose() {
    _searchController.dispose();
    _subjectController.dispose();
    _bodyController.dispose();
    _replyController.dispose();
    _chatScrollController.dispose();
    super.dispose();
  }

  void _scrollChatToBottom() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted || !_chatScrollController.hasClients) return;
      final maxExtent = _chatScrollController.position.maxScrollExtent;
      if (maxExtent > 0) {
        _chatScrollController.jumpTo(maxExtent);
      }
    });
  }

  AppStrings _resolveStrings(BuildContext context) {
    final localized = Localizations.of<AppStrings>(context, AppStrings);
    if (localized != null) return localized;
    final code = ref.watch(appSettingsProvider).localeCode;
    return AppStrings.forCode(code);
  }

  Future<void> _loadMyTickets() async {
    final service = ref.read(supportServiceProvider);
    if (!service.isAvailable) return;
    if (mounted) {
      setState(() {
        _loadingTickets = true;
        _ticketsError = null;
      });
    }
    try {
      final res = await service.listMyTickets();
      if (!mounted) return;
      setState(() {
        _tickets = res.rows;
        _unreadCount = res.unread;
        _loadingTickets = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _loadingTickets = false;
        _ticketsError = e.toString();
      });
    }
  }

  Future<void> _openThread(String ticketId) async {
    final seq = ++_threadRequestSeq;
    if (!mounted) return;
    setState(() {
      _selectedTicketId = ticketId;
      _loadingThread = true;
      _threadError = null;
      _replyError = null;
      if (_activeThread?.ticket.id != ticketId) {
        _activeThread = null;
      }
    });
    try {
      final thread = await ref.read(supportServiceProvider).getThread(ticketId);
      if (!mounted || seq != _threadRequestSeq) return;
      setState(() {
        _activeThread = thread;
        _loadingThread = false;
        _threadError = null;
        _tickets = _tickets
            .map(
              (item) => item.id == ticketId
                  ? SupportTicketSummary(
                      id: item.id,
                      ticketCode: item.ticketCode,
                      category: item.category,
                      priority: item.priority,
                      status: thread.ticket.status,
                      subject: item.subject,
                      courseId: item.courseId,
                      platform: item.platform,
                      userHasUnread: false,
                      lastMessageAt: thread.ticket.lastMessageAt,
                      createdAt: item.createdAt,
                      messageCount: thread.messages.length,
                      lastMessagePreview: item.lastMessagePreview,
                    )
                  : item,
            )
            .toList(growable: false);
        _unreadCount = _tickets.where((t) => t.userHasUnread).length;
      });
      _scrollChatToBottom();
      unawaited(
        ref
            .read(notificationFeedNotifierProvider.notifier)
            .refresh(silent: true),
      );
    } catch (e) {
      if (!mounted || seq != _threadRequestSeq) return;
      setState(() {
        _loadingThread = false;
        _threadError = e.toString();
      });
    }
  }

  void _closeThread() {
    _threadRequestSeq += 1;
    setState(() {
      _selectedTicketId = null;
      _activeThread = null;
      _loadingThread = false;
      _threadError = null;
      _replyError = null;
    });
  }

  Future<void> _submitTicket(AppStrings s) async {
    final subject = _subjectController.text.trim();
    final body = _bodyController.text.trim();
    final subjectErr = subject.length < 3
        ? s.pick(
            uz: 'Mavzu kamida 3 ta belgidan iborat bölişi kerak.',
            ru: 'Тема должна содержать минимум 3 символа.',
            en: 'Subject must be at least 3 characters.',
          )
        : null;
    final bodyErr = body.length < 5
        ? s.pick(
            uz: 'Muammoni batafsilroq yozing (kamida 5 ta belgi).',
            ru: 'Опишите проблему подробнее (минимум 5 символов).',
            en: 'Please describe the issue in more detail (at least 5 characters).',
          )
        : null;
    if (subjectErr != null || bodyErr != null) {
      setState(() {
        _subjectError = subjectErr;
        _bodyError = bodyErr;
        _formError = null;
      });
      return;
    }
    setState(() {
      _submitting = true;
      _subjectError = null;
      _bodyError = null;
      _formError = null;
    });
    try {
      final result = await ref.read(supportServiceProvider).createTicket(
        category: _category,
        priority: _priority,
        subject: subject,
        body: body,
        courseId: _selectedCourseId,
        appContext: {'locale': s.languageCode, 'client': 'flutter'},
      );
      if (!mounted) return;
      _subjectController.clear();
      _bodyController.clear();
      setState(() {
        _submitting = false;
        _createdReceipt = result;
      });
      unawaited(_loadMyTickets());
    } catch (e) {
      if (!mounted) return;
      final raw = e.toString();
      final msg = raw.contains('rate_limited')
          ? s.pick(
              uz: 'Qisqa vaqt içida juda köp murojaat yuborildi. Birozdan söng urinib köring.',
              ru: 'Слишком много обращений. Попробуйте позже.',
              en: 'Too many requests in a short time. Please try again later.',
            )
          : raw.contains('app_context_too_large')
          ? s.pick(
              uz: 'Texnik kontekst hajmi juda katta.',
              ru: 'Технический контекст слишком велик.',
              en: 'Technical context payload is too large.',
            )
          : s.pick(
              uz: 'Murojaat yuborilmadi. Internet aloqasini tekşiring.',
              ru: 'Не удалось отправить обращение. Проверьте соединение.',
              en: 'Could not submit request. Check your connection.',
            );
      setState(() {
        _submitting = false;
        _formError = msg;
      });
    }
  }

  Future<void> _sendReply(AppStrings s) async {
    final thread = _activeThread;
    if (thread == null) return;
    final body = _replyController.text.trim();
    if (body.length < 2) {
      setState(() {
        _replyError = s.pick(
          uz: 'Javob matnini kiriting (kamida 2 ta belgi).',
          ru: 'Введите текст ответа (минимум 2 символа).',
          en: 'Enter your reply (at least 2 characters).',
        );
      });
      return;
    }
    setState(() {
      _sendingReply = true;
      _replyError = null;
    });
    try {
      await ref
          .read(supportServiceProvider)
          .replyMyTicket(thread.ticket.id, body);
      if (!mounted) return;
      _replyController.clear();
      setState(() => _sendingReply = false);
      await _openThread(thread.ticket.id);
      unawaited(_loadMyTickets());
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _sendingReply = false;
        _replyError = s.pick(
          uz: 'Xabarni yuborib bölmadi.',
          ru: 'Не удалось отправить сообщение.',
          en: 'Could not send message.',
        );
      });
    }
  }

  Future<void> _openTelegram() async {
    final s = _resolveStrings(context);
    final uri = Uri.parse(_telegramSupportUrl);
    try {
      final launched = await launchUrl(
        uri,
        mode: LaunchMode.externalApplication,
      );
      if (!launched && mounted) {
        ScaffoldMessenger.of(context)
          ..hideCurrentSnackBar()
          ..showSnackBar(SnackBar(content: Text(s.externalLinkFailed)));
      }
    } catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context)
        ..hideCurrentSnackBar()
        ..showSnackBar(SnackBar(content: Text(s.externalLinkFailed)));
    }
  }

  @override
  Widget build(BuildContext context) {
    final c = AppSemanticColors.of(context);
    final s = _resolveStrings(context);
    final service = ref.watch(supportServiceProvider);
    final courses = ref.watch(courseStateNotifierProvider).courses;
    final isLargeText = MediaQuery.textScalerOf(context).scale(1.0) > 1.35;
    final filteredFaq = filterSupportFaq(
      query: _searchQuery,
      category: _faqCategory,
      isRu: s.isRu,
      localeCode: s.languageCode,
    );

    return Scaffold(
      resizeToAvoidBottomInset: true,
      appBar: AppBar(
        toolbarHeight: isLargeText ? 96 : null,
        title: Text(
          s.pick(
            uz: 'Yordam va Support',
            ru: 'Центр помощи',
            en: 'Help & Support',
          ),
          softWrap: true,
          maxLines: isLargeText ? null : 1,
          overflow: isLargeText ? TextOverflow.visible : TextOverflow.ellipsis,
        ),
      ),
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 680),
            child: RefreshIndicator(
              onRefresh: () async {
                if (!service.isAvailable) return;
                if (_tabIndex == 2 && _selectedTicketId != null) {
                  await _openThread(_selectedTicketId!);
                } else {
                  await _loadMyTickets();
                }
              },
              child: ListView(
                physics: const AlwaysScrollableScrollPhysics(),
                keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
                padding: const EdgeInsets.fromLTRB(20, 12, 20, 28),
                children: [
                // Hero Card + Live Search
                AppCard(
                  padding: const EdgeInsets.all(18),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Wrap(
                        spacing: 8,
                        runSpacing: 6,
                        crossAxisAlignment: WrapCrossAlignment.center,
                        children: [
                          AppBadge(
                            text: s.pick(
                              uz: 'Yordam va qöllab-quvvatlaş',
                              ru: 'Помощь и поддержка',
                              en: 'Help & support',
                            ),
                            variant: AppBadgeVariant.blue,
                          ),
                          if (_unreadCount > 0)
                            GestureDetector(
                              onTap: () => setState(() => _tabIndex = 2),
                              child: AppBadge(
                                text: s.pick(
                                  uz: 'Yangi javob: $_unreadCount',
                                  ru: 'Новых ответов: $_unreadCount',
                                  en: 'New replies: $_unreadCount',
                                ),
                                variant: AppBadgeVariant.emerald,
                              ),
                            ),
                        ],
                      ),
                      const SizedBox(height: 10),
                      Text(
                        s.pick(
                          uz: 'Qanday yordam bera olamiz?',
                          ru: 'Как мы можем вам помочь?',
                          en: 'How can we help you?',
                        ),
                        style: AppTypography.ui(
                          fontSize: 22,
                          fontWeight: FontWeight.w800,
                          color: c.ink,
                        ),
                      ),
                      const SizedBox(height: 6),
                      Text(
                        s.pick(
                          uz: 'Barça 6 ta fan, virtual laboratoriyalar, hisob va texnik savollar böyiça tezkor yordam.',
                          ru: 'Ответы по всем 6 курсам, лабораториям, аккаунту и прямая связь с командой.',
                          en: 'Answers across all 6 subjects, virtual labs, account settings, and direct support.',
                        ),
                        style: AppTypography.ui(
                          fontSize: 13,
                          color: c.graphite,
                        ),
                      ),
                      const SizedBox(height: 14),
                      TextField(
                        key: const Key('support_faq_search'),
                        controller: _searchController,
                        textInputAction: TextInputAction.search,
                        onChanged: (val) {
                          setState(() {
                            _searchQuery = val;
                            if (_tabIndex != 0) _tabIndex = 0;
                          });
                        },
                        decoration: InputDecoration(
                          hintText: s.pick(
                            uz: 'Qidiriş: laboratoriya, parol, TYS…',
                            ru: 'Поиск: лаборатория, пароль, TYS…',
                            en: 'Search: virtual lab, password, TYS…',
                          ),
                          prefixIcon: const Icon(Icons.search_rounded),
                          suffixIcon: _searchQuery.isNotEmpty
                              ? IconButton(
                                  onPressed: () {
                                    _searchController.clear();
                                    setState(() => _searchQuery = '');
                                  },
                                  icon: const Icon(Icons.close_rounded),
                                )
                              : null,
                          filled: true,
                          fillColor: c.canvas,
                          border: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(14),
                            borderSide: BorderSide(color: c.hairline),
                          ),
                          enabledBorder: OutlineInputBorder(
                            borderRadius: BorderRadius.circular(14),
                            borderSide: BorderSide(color: c.hairline),
                          ),
                        ),
                      ),
                      const SizedBox(height: 12),
                      Wrap(
                        spacing: 8,
                        runSpacing: 8,
                        children: [
                          OutlinedButton.icon(
                            onPressed: _openTelegram,
                            icon: const Icon(Icons.send_rounded, size: 16),
                            label: const Text('Telegram @pirimovuktam'),
                          ),
                          OutlinedButton.icon(
                            onPressed: () => context.push('/ai-tutor'),
                            icon: const Icon(Icons.smart_toy_outlined, size: 16),
                            label: Text(s.navAiTutor),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),

                const SizedBox(height: 14),

                // Segmented Tabs
                Wrap(
                  spacing: 8,
                  runSpacing: 8,
                  children: [
                    ChoiceChip(
                      key: const Key('support_tab_faq'),
                      selected: _tabIndex == 0,
                      label: Text(
                        s.pick(
                          uz: 'Savollar (${filteredFaq.length})',
                          ru: 'FAQ (${filteredFaq.length})',
                          en: 'FAQ (${filteredFaq.length})',
                        ),
                      ),
                      onSelected: (_) => setState(() => _tabIndex = 0),
                    ),
                    ChoiceChip(
                      key: const Key('support_tab_new'),
                      selected: _tabIndex == 1,
                      label: Text(
                        s.pick(
                          uz: 'Murojaat yuboriş',
                          ru: 'Новое обращение',
                          en: 'New ticket',
                        ),
                      ),
                      onSelected: (_) => setState(() {
                        _tabIndex = 1;
                        _createdReceipt = null;
                      }),
                    ),
                    ChoiceChip(
                      key: const Key('support_tab_tickets'),
                      selected: _tabIndex == 2,
                      label: Text(
                        s.pick(
                          uz: 'Murojaatlarim${_unreadCount > 0 ? ' ($_unreadCount)' : ''}',
                          ru: 'Мои обращения${_unreadCount > 0 ? ' ($_unreadCount)' : ''}',
                          en: 'My tickets${_unreadCount > 0 ? ' ($_unreadCount)' : ''}',
                        ),
                      ),
                      onSelected: (_) {
                        setState(() => _tabIndex = 2);
                        if (service.isAvailable) unawaited(_loadMyTickets());
                      },
                    ),
                  ],
                ),

                const SizedBox(height: 14),

                // TAB 0: FAQ
                if (_tabIndex == 0) ...[
                  SingleChildScrollView(
                    scrollDirection: Axis.horizontal,
                    child: Row(
                      children: [
                        for (final cat in _faqCategoryMeta)
                          Padding(
                            padding: const EdgeInsets.only(right: 8),
                            child: FilterChip(
                              selected: _faqCategory == cat.$1,
                              label: Text(_metaLabel(cat, s)),
                              onSelected: (_) =>
                                  setState(() => _faqCategory = cat.$1),
                            ),
                          ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 10),
                  if (filteredFaq.isEmpty)
                    AppCard(
                      padding: const EdgeInsets.all(20),
                      child: Column(
                        children: [
                          Text(
                            s.pick(
                              uz: 'Sörovingiz böyiça savol topilmadi',
                              ru: 'По запросу ничего не найдено',
                              en: 'No matching questions found',
                            ),
                            style: AppTypography.ui(
                              fontSize: 15,
                              fontWeight: FontWeight.w800,
                              color: c.ink,
                            ),
                          ),
                          const SizedBox(height: 10),
                          AppButton(
                            text: s.pick(
                              uz: 'Murojaat yuboriş',
                              ru: 'Отправить обращение',
                              en: 'Submit a ticket',
                            ),
                            size: AppButtonSize.small,
                            onPressed: () {
                              _subjectController.text = _searchQuery.trim();
                              setState(() => _tabIndex = 1);
                            },
                          ),
                        ],
                      ),
                    )
                  else
                    for (final item in filteredFaq)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 10),
                        child: AppCard(
                          padding: EdgeInsets.zero,
                          child: InkWell(
                            borderRadius: BorderRadius.circular(18),
                            onTap: () => setState(
                              () => _expandedFaqId =
                                  _expandedFaqId == item.id ? null : item.id,
                            ),
                            child: Padding(
                              padding: const EdgeInsets.all(14),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Row(
                                    children: [
                                      Expanded(
                                        child: Text(
                                          item.questionFor(s.languageCode),
                                          style: AppTypography.ui(
                                            fontSize: 14,
                                            fontWeight: FontWeight.w700,
                                            color: c.ink,
                                          ),
                                        ),
                                      ),
                                      const SizedBox(width: 8),
                                      Icon(
                                        _expandedFaqId == item.id
                                            ? Icons.keyboard_arrow_up_rounded
                                            : Icons.keyboard_arrow_down_rounded,
                                        color: c.slatefine,
                                      ),
                                    ],
                                  ),
                                  if (_expandedFaqId == item.id) ...[
                                    const SizedBox(height: 10),
                                    Text(
                                      item.answerFor(s.languageCode),
                                      style: AppTypography.ui(
                                        fontSize: 13,
                                        height: 1.5,
                                        color: c.graphite,
                                      ),
                                    ),
                                    const SizedBox(height: 10),
                                    Align(
                                      alignment: Alignment.centerRight,
                                      child: TextButton(
                                        onPressed: () {
                                          _subjectController.text =
                                              item.questionFor(s.languageCode);
                                          setState(() => _tabIndex = 1);
                                        },
                                        child: Text(
                                          s.pick(
                                            uz: 'Murojaat yoziş →',
                                            ru: 'Нужна помощь →',
                                            en: 'Need more help →',
                                          ),
                                        ),
                                      ),
                                    ),
                                  ],
                                ],
                              ),
                            ),
                          ),
                        ),
                      ),
                ],

                // TAB 1: NEW TICKET FORM
                if (_tabIndex == 1) ...[
                  if (!service.isAvailable)
                    AppCard(
                      padding: const EdgeInsets.all(20),
                      child: Column(
                        children: [
                          Icon(
                            Icons.lock_outline_rounded,
                            size: 36,
                            color: c.brand,
                          ),
                          const SizedBox(height: 10),
                          Text(
                            s.pick(
                              uz: 'Murojaat yuboriş uçun hisobingizga kiring',
                              ru: 'Войдите, чтобы отправить обращение',
                              en: 'Sign in to submit a support ticket',
                            ),
                            textAlign: TextAlign.center,
                            style: AppTypography.ui(
                              fontSize: 16,
                              fontWeight: FontWeight.w800,
                              color: c.ink,
                            ),
                          ),
                          const SizedBox(height: 8),
                          Text(
                            s.pick(
                              uz: 'Demo rejimda töğridan-töğri Telegram orqali yozişingiz mumkin.',
                              ru: 'В демо-режиме вы можете написать нам напрямую в Telegram.',
                              en: 'In demo mode, you can message us directly on Telegram.',
                            ),
                            textAlign: TextAlign.center,
                            style: AppTypography.ui(
                              fontSize: 13,
                              color: c.graphite,
                            ),
                          ),
                          const SizedBox(height: 14),
                          AppButton(
                            text: 'Telegram @pirimovuktam',
                            onPressed: _openTelegram,
                          ),
                        ],
                      ),
                    )
                  else if (_createdReceipt != null)
                    AppCard(
                      padding: const EdgeInsets.all(20),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          AppBadge(
                            text: _createdReceipt!.ticketCode,
                            variant: AppBadgeVariant.emerald,
                          ),
                          const SizedBox(height: 10),
                          Text(
                            s.pick(
                              uz: 'Murojaatingiz qabul qilindi!',
                              ru: 'Обращение принято!',
                              en: 'Ticket received!',
                            ),
                            style: AppTypography.ui(
                              fontSize: 18,
                              fontWeight: FontWeight.w800,
                              color: c.ink,
                            ),
                          ),
                          const SizedBox(height: 6),
                          Text(
                            s.pick(
                              uz: 'Yordam jamoasi javobi «Murojaatlarim» bölimida körinadi.',
                              ru: 'Ответ команды появится в разделе «Мои обращения».',
                              en: 'Our team’s reply will appear under “My tickets”.',
                            ),
                            style: AppTypography.ui(
                              fontSize: 13,
                              color: c.graphite,
                            ),
                          ),
                          const SizedBox(height: 14),
                          Wrap(
                            spacing: 8,
                            runSpacing: 8,
                            children: [
                              AppButton(
                                text: s.pick(
                                  uz: 'Murojaatni köriş',
                                  ru: 'Открыть обращение',
                                  en: 'Open ticket',
                                ),
                                size: AppButtonSize.small,
                                onPressed: () {
                                  final id = _createdReceipt!.id;
                                  setState(() => _tabIndex = 2);
                                  unawaited(_openThread(id));
                                },
                              ),
                              AppButton(
                                text: s.pick(
                                  uz: 'Yana yuboriş',
                                  ru: 'Новое',
                                  en: 'New ticket',
                                ),
                                size: AppButtonSize.small,
                                variant: AppButtonVariant.outline,
                                onPressed: () =>
                                    setState(() => _createdReceipt = null),
                              ),
                            ],
                          ),
                        ],
                      ),
                    )
                  else
                    AppCard(
                      padding: const EdgeInsets.all(18),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            s.pick(
                              uz: 'Kategoriya',
                              ru: 'Категория',
                              en: 'Category',
                            ),
                            style: AppTypography.ui(
                              fontSize: 12.5,
                              fontWeight: FontWeight.w700,
                              color: c.slatefine,
                            ),
                          ),
                          const SizedBox(height: 8),
                          Wrap(
                            spacing: 6,
                            runSpacing: 6,
                            children: [
                              for (final cat in _ticketCategories)
                                ChoiceChip(
                                  selected: _category == cat.$1,
                                  label: Text(_metaLabel(cat, s)),
                                  onSelected: (_) =>
                                      setState(() => _category = cat.$1),
                                ),
                            ],
                          ),
                          const SizedBox(height: 14),
                          Text(
                            s.pick(
                              uz: 'Muhimlik darajasi',
                              ru: 'Приоритет',
                              en: 'Priority',
                            ),
                            style: AppTypography.ui(
                              fontSize: 12.5,
                              fontWeight: FontWeight.w700,
                              color: c.slatefine,
                            ),
                          ),
                          const SizedBox(height: 8),
                          Wrap(
                            spacing: 6,
                            runSpacing: 6,
                            children: [
                              for (final pr in _ticketPriorities)
                                ChoiceChip(
                                  selected: _priority == pr.$1,
                                  label: Text(_metaLabel(pr, s)),
                                  onSelected: (_) =>
                                      setState(() => _priority = pr.$1),
                                ),
                            ],
                          ),
                          if (courses.isNotEmpty) ...[
                            const SizedBox(height: 14),
                            DropdownButtonFormField<String?>(
                              isExpanded: true,
                              initialValue: courses.any(
                                      (x) => x.id == _selectedCourseId)
                                  ? _selectedCourseId
                                  : null,
                              decoration: InputDecoration(
                                labelText: s.pick(
                                  uz: 'Fan (ixtiyoriy)',
                                  ru: 'Предмет (необязательно)',
                                  en: 'Subject (optional)',
                                ),
                                border: OutlineInputBorder(
                                  borderRadius: BorderRadius.circular(12),
                                ),
                              ),
                              items: [
                                DropdownMenuItem<String?>(
                                  value: null,
                                  child: Text(
                                    s.pick(
                                      uz: 'Muayyan fanga boğliq emas',
                                      ru: 'Не связано с предметом',
                                      en: 'Not tied to a subject',
                                    ),
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                  ),
                                ),
                                for (final course in courses)
                                  DropdownMenuItem<String?>(
                                    value: course.id,
                                    child: Text(
                                      s.localizedCourseTitle(course),
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                    ),
                                  ),
                              ],
                              onChanged: (v) =>
                                  setState(() => _selectedCourseId = v),
                            ),
                          ],
                          const SizedBox(height: 14),
                          TextField(
                            key: const Key('support_subject_input'),
                            controller: _subjectController,
                            maxLength: 160,
                            textInputAction: TextInputAction.next,
                            onChanged: (_) {
                              if (_subjectError != null) {
                                setState(() => _subjectError = null);
                              }
                            },
                            decoration: InputDecoration(
                              labelText: s.pick(
                                uz: 'Mavzu',
                                ru: 'Тема обращения',
                                en: 'Subject',
                              ),
                              errorText: _subjectError,
                              border: OutlineInputBorder(
                                borderRadius: BorderRadius.circular(12),
                              ),
                            ),
                          ),
                          const SizedBox(height: 10),
                          TextField(
                            key: const Key('support_body_input'),
                            controller: _bodyController,
                            maxLines: 5,
                            maxLength: 4000,
                            textInputAction: TextInputAction.newline,
                            onChanged: (_) {
                              if (_bodyError != null) {
                                setState(() => _bodyError = null);
                              }
                            },
                            decoration: InputDecoration(
                              labelText: s.pick(
                                uz: 'Batafsil izoh',
                                ru: 'Подробное описание',
                                en: 'Detailed description',
                              ),
                              errorText: _bodyError,
                              alignLabelWithHint: true,
                              border: OutlineInputBorder(
                                borderRadius: BorderRadius.circular(12),
                              ),
                            ),
                          ),
                          if (_formError != null) ...[
                            const SizedBox(height: 6),
                            Text(
                              _formError!,
                              style: AppTypography.ui(
                                fontSize: 12.5,
                                fontWeight: FontWeight.w700,
                                color: c.errorText,
                              ),
                            ),
                          ],
                          const SizedBox(height: 12),
                          AppButton(
                            key: const Key('support_submit_btn'),
                            text: s.pick(
                              uz: 'Murojaatni yuboriş',
                              ru: 'Отправить обращение',
                              en: 'Submit ticket',
                            ),
                            isFullWidth: true,
                            isLoading: _submitting,
                            onPressed: () => _submitTicket(s),
                          ),
                        ],
                      ),
                    ),
                ],

                // TAB 2: MY TICKETS & THREAD
                if (_tabIndex == 2) ...[
                  if (!service.isAvailable)
                    AppCard(
                      padding: const EdgeInsets.all(20),
                      child: Text(
                        s.pick(
                          uz: 'Murojaatlarni köriş uçun hisobingizga kiring.',
                          ru: 'Войдите в аккаунт для просмотра обращений.',
                          en: 'Sign in to view your support tickets.',
                        ),
                        textAlign: TextAlign.center,
                        style: AppTypography.ui(fontSize: 13.5, color: c.graphite),
                      ),
                    )
                  else if (_selectedTicketId != null &&
                      _loadingThread &&
                      _activeThread == null)
                    AppCard(
                      key: const Key('support_thread_loading'),
                      padding: const EdgeInsets.all(20),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          TextButton.icon(
                            key: const Key('support_thread_back_btn'),
                            onPressed: _closeThread,
                            icon: const Icon(Icons.arrow_back_rounded, size: 18),
                            label: Text(s.back),
                          ),
                          const SizedBox(height: 24),
                          const Center(child: CircularProgressIndicator()),
                          const SizedBox(height: 14),
                          Center(
                            child: Text(
                              s.pick(
                                uz: 'Yozişma yuklanmoqda…',
                                ru: 'Загружаем переписку…',
                                en: 'Loading conversation…',
                              ),
                              style: AppTypography.ui(
                                fontSize: 13.5,
                                color: c.slatefine,
                              ),
                            ),
                          ),
                          const SizedBox(height: 16),
                        ],
                      ),
                    )
                  else if (_selectedTicketId != null &&
                      _threadError != null &&
                      _activeThread == null)
                    AppCard(
                      key: const Key('support_thread_error'),
                      padding: const EdgeInsets.all(16),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          TextButton.icon(
                            key: const Key('support_thread_back_btn'),
                            onPressed: _closeThread,
                            icon: const Icon(Icons.arrow_back_rounded, size: 18),
                            label: Text(s.back),
                          ),
                          FriendlyErrorState(
                            message: s.pick(
                              uz: 'Yozişmani yuklab bölmadi. Internet aloqasini tekşirib qayta urinib köring.',
                              ru: 'Не удалось загрузить переписку. Проверьте соединение и повторите попытку.',
                              en: 'Could not load conversation. Check your connection and try again.',
                            ),
                            onRetry: () => _openThread(_selectedTicketId!),
                          ),
                        ],
                      ),
                    )
                  else if (_activeThread != null)
                    _buildThreadView(c, s, _activeThread!)
                  else if (_loadingTickets && _tickets.isEmpty)
                    const Padding(
                      padding: EdgeInsets.all(32),
                      child: Center(child: CircularProgressIndicator()),
                    )
                  else if (_ticketsError != null)
                    FriendlyErrorState(
                      message: s.pick(
                        uz: 'Murojaatlarni yuklab bölmadi. Qayta urinib köring.',
                        ru: 'Не удалось загрузить обращения. Повторите попытку.',
                        en: 'Could not load tickets. Please try again.',
                      ),
                      onRetry: _loadMyTickets,
                    )
                  else if (_tickets.isEmpty)
                    AppCard(
                      padding: const EdgeInsets.all(20),
                      child: Column(
                        children: [
                          Text(
                            s.pick(
                              uz: 'Hozirça murojaatlaringiz yöq',
                              ru: 'У вас пока нет обращений',
                              en: 'You have no tickets yet',
                            ),
                            style: AppTypography.ui(
                              fontSize: 15,
                              fontWeight: FontWeight.w800,
                              color: c.ink,
                            ),
                          ),
                          const SizedBox(height: 10),
                          AppButton(
                            text: s.pick(
                              uz: 'Murojaat yuboriş',
                              ru: 'Создать обращение',
                              en: 'Create ticket',
                            ),
                            size: AppButtonSize.small,
                            onPressed: () => setState(() => _tabIndex = 1),
                          ),
                        ],
                      ),
                    )
                  else ...[
                    for (final item in _tickets)
                      Padding(
                        padding: const EdgeInsets.only(bottom: 10),
                        child: AppCard(
                          padding: const EdgeInsets.all(14),
                          onTap: () => unawaited(_openThread(item.id)),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(
                                children: [
                                  if (item.userHasUnread) ...[
                                    Container(
                                      width: 8,
                                      height: 8,
                                      decoration: BoxDecoration(
                                        color: c.brand,
                                        shape: BoxShape.circle,
                                      ),
                                    ),
                                    const SizedBox(width: 6),
                                  ],
                                  Expanded(
                                    child: Text(
                                      item.ticketCode,
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: AppTypography.mono(
                                        fontSize: 12,
                                        fontWeight: FontWeight.w700,
                                        color: c.slatefine,
                                      ),
                                    ),
                                  ),
                                  const SizedBox(width: 8),
                                  Flexible(
                                    child: AppBadge(
                                      text: _statusMeta(item.status, s).$1,
                                      variant: _statusMeta(item.status, s).$2,
                                    ),
                                  ),
                                ],
                              ),
                              const SizedBox(height: 6),
                              Text(
                                item.subject,
                                style: AppTypography.ui(
                                  fontSize: 14.5,
                                  fontWeight: FontWeight.w800,
                                  color: c.ink,
                                ),
                              ),
                              if (item.lastMessagePreview != null) ...[
                                const SizedBox(height: 4),
                                Text(
                                  item.lastMessagePreview!,
                                  maxLines: 2,
                                  overflow: TextOverflow.ellipsis,
                                  style: AppTypography.ui(
                                    fontSize: 12.5,
                                    color: c.graphite,
                                  ),
                                ),
                              ],
                              const SizedBox(height: 8),
                              Row(
                                children: [
                                  Expanded(
                                    child: Text(
                                      _categoryLabel(item.category, s),
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: AppTypography.ui(
                                        fontSize: 11.5,
                                        color: c.slatefine,
                                      ),
                                    ),
                                  ),
                                  const SizedBox(width: 8),
                                  Text(
                                    _formatShortDt(item.lastMessageAt),
                                    style: AppTypography.mono(
                                      fontSize: 11,
                                      color: c.slatefine,
                                    ),
                                  ),
                                ],
                              ),
                            ],
                          ),
                        ),
                      ),
                  ],
                ],
              ],
            ),
            ),
          ),
        ),
      ),
    );
  }

  Widget _buildThreadView(
    AppSemanticColors c,
    AppStrings s,
    SupportTicketThread thread,
  ) {
    final statusInfo = _statusMeta(thread.ticket.status, s);
    return AppCard(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Wrap(
            spacing: 8,
            runSpacing: 6,
            alignment: WrapAlignment.spaceBetween,
            crossAxisAlignment: WrapCrossAlignment.center,
            children: [
              TextButton.icon(
                key: const Key('support_thread_back_btn'),
                onPressed: _closeThread,
                icon: const Icon(Icons.arrow_back_rounded, size: 18),
                label: Text(s.back),
              ),
              AppBadge(text: statusInfo.$1, variant: statusInfo.$2),
            ],
          ),
          if (_loadingThread) ...[
            const SizedBox(height: 6),
            const LinearProgressIndicator(minHeight: 2.5),
          ],
          const SizedBox(height: 6),
          Text(
            '${thread.ticket.ticketCode} · ${thread.ticket.subject}',
            style: AppTypography.ui(
              fontSize: 16,
              fontWeight: FontWeight.w800,
              color: c.ink,
            ),
          ),
          const Divider(height: 22),
          if (thread.messages.isEmpty)
            Padding(
              key: const Key('support_thread_empty'),
              padding: const EdgeInsets.symmetric(vertical: 16),
              child: Center(
                child: Text(
                  s.pick(
                    uz: 'Bu murojaatda hozirça xabarlar yöq.',
                    ru: 'В этом обращении пока нет сообщений.',
                    en: 'No messages in this ticket yet.',
                  ),
                  style: AppTypography.ui(fontSize: 13, color: c.slatefine),
                ),
              ),
            )
          else
            ConstrainedBox(
              constraints: const BoxConstraints(maxHeight: 340),
              child: ListView.builder(
                key: const Key('support_chat_list'),
                controller: _chatScrollController,
                shrinkWrap: true,
                itemCount: thread.messages.length,
                itemBuilder: (context, index) {
                  final msg = thread.messages[index];
                  return Padding(
                    padding: const EdgeInsets.only(bottom: 10),
                    child: Align(
                      alignment: msg.senderRole == 'staff'
                          ? Alignment.centerLeft
                          : Alignment.centerRight,
                      child: Container(
                        constraints: const BoxConstraints(maxWidth: 420),
                        padding: const EdgeInsets.all(12),
                        decoration: BoxDecoration(
                          color: msg.senderRole == 'staff'
                              ? c.brand.withValues(alpha: 0.1)
                              : c.canvas,
                          borderRadius: BorderRadius.circular(14),
                          border: Border.all(
                            color: msg.senderRole == 'staff'
                                ? c.brand.withValues(alpha: 0.3)
                                : c.hairline,
                          ),
                        ),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              '${msg.senderRole == 'staff' ? msg.senderName : s.pick(uz: 'Siz', ru: 'Вы', en: 'You')} · ${_formatShortDt(msg.createdAt)}',
                              style: AppTypography.ui(
                                fontSize: 11,
                                fontWeight: FontWeight.w700,
                                color: msg.senderRole == 'staff'
                                    ? c.brandStrong
                                    : c.slatefine,
                              ),
                            ),
                            const SizedBox(height: 4),
                            Text(
                              msg.body,
                              style: AppTypography.ui(
                                fontSize: 13.5,
                                height: 1.45,
                                color: c.ink,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  );
                },
              ),
            ),
          const SizedBox(height: 8),
          if (thread.ticket.status == 'closed')
            Text(
              s.pick(
                uz: 'Bu murojaat yopilgan.',
                ru: 'Это обращение закрыто.',
                en: 'This ticket is closed.',
              ),
              style: AppTypography.ui(fontSize: 12.5, color: c.slatefine),
            )
          else ...[
            TextField(
              key: const Key('support_reply_input'),
              controller: _replyController,
              minLines: 1,
              maxLines: 3,
              textInputAction: TextInputAction.send,
              onChanged: (_) {
                if (_replyError != null) {
                  setState(() => _replyError = null);
                }
              },
              onSubmitted: (_) => unawaited(_sendReply(s)),
              decoration: InputDecoration(
                hintText: s.pick(
                  uz: 'Javob yozing…',
                  ru: 'Напишите ответ…',
                  en: 'Write a reply…',
                ),
                errorText: _replyError,
                border: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(12),
                ),
              ),
            ),
            const SizedBox(height: 10),
            AppButton(
              key: const Key('support_reply_send_btn'),
              text: s.aiTutorSendTooltip,
              isFullWidth: true,
              isLoading: _sendingReply,
              onPressed: () => _sendReply(s),
            ),
          ],
        ],
      ),
    );
  }
}
