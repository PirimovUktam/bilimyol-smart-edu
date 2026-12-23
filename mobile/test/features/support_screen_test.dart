import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:bilimyol_mobile/core/theme/app_theme.dart';
import 'package:bilimyol_mobile/core/widgets/app_button.dart';
import 'package:bilimyol_mobile/data/support_service.dart';
import 'package:bilimyol_mobile/features/help/support_screen.dart';
import 'package:bilimyol_mobile/features/notifications/notification_feed.dart';

class _FakeSupportService extends SupportService {
  _FakeSupportService({
    required this.tickets,
    required this.onGetThread,
  }) : super(null);

  final List<SupportTicketSummary> tickets;
  final Future<SupportTicketThread> Function(String ticketId) onGetThread;

  @override
  bool get isAvailable => true;

  @override
  Future<SupportTicketListResult> listMyTickets({int limit = 25}) async {
    return SupportTicketListResult(
      total: tickets.length,
      unread: tickets.where((t) => t.userHasUnread).length,
      rows: tickets,
    );
  }

  @override
  Future<SupportTicketThread> getThread(String ticketId) =>
      onGetThread(ticketId);

  @override
  Future<({String id, String ticketCode})> createTicket({
    required String category,
    required String priority,
    required String subject,
    required String body,
    String? courseId,
    Map<String, dynamic>? appContext,
  }) async {
    return (id: 't-new', ticketCode: 'SUP-NEW123');
  }

  @override
  Future<void> replyMyTicket(String ticketId, String body) async {}
}

SupportTicketSummary _sampleTicket({
  String id = 'ticket-1',
  String code = 'SUP-AB12CD',
  String status = 'answered',
  bool unread = true,
}) {
  final now = DateTime.utc(2026, 12, 23, 8, 0);
  return SupportTicketSummary(
    id: id,
    ticketCode: code,
    category: 'technical',
    priority: 'normal',
    status: status,
    subject: 'Fizika lab yuklanmayapti',
    platform: 'android',
    userHasUnread: unread,
    lastMessageAt: now,
    createdAt: now,
    messageCount: 2,
    lastMessagePreview: 'Yordam jamoasi javob berdi.',
  );
}

void main() {
  group('Support Center (Flutter)', () {
    test(
      'filterSupportFaq matches Uzbek and Russian queries across categories',
      () {
        expect(supportFaqItems.length, greaterThanOrEqualTo(12));
        final labMatches = filterSupportFaq(
          query: 'fizika laboratoriya',
          category: 'all',
          isRu: false,
        );
        expect(labMatches.any((item) => item.id == 'virtual_labs'), isTrue);

        final passRu = filterSupportFaq(
          query: 'пароль',
          category: 'account',
          isRu: true,
        );
        expect(passRu.any((item) => item.id == 'password_reset'), isTrue);

        final none = filterSupportFaq(
          query: 'no_matching_topic_xyz',
          category: 'all',
          isRu: false,
        );
        expect(none, isEmpty);
      },
    );

    test('BroadcastNotification parses support_reply kind and ticket id', () {
      final parsed = BroadcastNotification.tryFromJson({
        'id': 42,
        'title': 'Yordam javobi · SUP-AB12CD',
        'body': 'Muammo hal qilindi.',
        'kind': 'support_reply',
        'created_at': '2026-12-23T08:00:00Z',
        'read_at': null,
        'support_ticket_id': '11111111-1111-1111-1111-111111111111',
      });
      expect(parsed, isNotNull);
      expect(parsed!.kind, BroadcastKind.supportReply);
      expect(parsed.supportTicketId, '11111111-1111-1111-1111-111111111111');
      expect(parsed.isUnread, isTrue);
      final readCopy = parsed.copyWith(readAt: DateTime.utc(2026, 12, 23, 9));
      expect(readCopy.supportTicketId, parsed.supportTicketId);
      expect(readCopy.isUnread, isFalse);
    });

    testWidgets(
      'SupportScreen renders cleanly at 360x640 in Light & Dark modes and switches tabs without overflow',
      (tester) async {
        tester.view.physicalSize = const Size(360, 640);
        tester.view.devicePixelRatio = 1.0;
        addTearDown(tester.view.reset);

        for (final theme in [AppTheme.lightTheme, AppTheme.darkTheme]) {
          await tester.pumpWidget(
            ProviderScope(
              child: MaterialApp(
                theme: theme,
                home: SupportScreen(key: ValueKey(theme.brightness)),
              ),
            ),
          );
          await tester.pumpAndSettle();

          expect(find.text('Yordam va Support'), findsOneWidget);
          expect(find.text('Qanday yordam bera olamiz?'), findsOneWidget);
          expect(find.byKey(const Key('support_faq_search')), findsOneWidget);

          final listView = find.byType(ListView);

          // Search filters live
          await tester.enterText(
            find.byKey(const Key('support_faq_search')),
            'TYS',
          );
          await tester.pumpAndSettle();
          expect(find.text('Savollar (1)'), findsOneWidget);
          await tester.drag(listView, const Offset(0, -280));
          await tester.pumpAndSettle();
          expect(
            find.textContaining('BilimYöl platformasida qaysi fanlar'),
            findsOneWidget,
          );

          // Switch to New Ticket tab
          await tester.ensureVisible(find.byKey(const Key('support_tab_new')));
          await tester.pumpAndSettle();
          await tester.tap(find.byKey(const Key('support_tab_new')));
          await tester.pumpAndSettle();
          await tester.drag(listView, const Offset(0, -260));
          await tester.pumpAndSettle();
          expect(find.textContaining('hisobingizga kiring'), findsOneWidget);

          // Switch to My Tickets tab
          await tester.ensureVisible(
            find.byKey(const Key('support_tab_tickets')),
          );
          await tester.pumpAndSettle();
          await tester.tap(find.byKey(const Key('support_tab_tickets')));
          await tester.pumpAndSettle();
          await tester.drag(listView, const Offset(0, -240));
          await tester.pumpAndSettle();
          expect(find.textContaining('Murojaatlarni köriş'), findsOneWidget);
        }
      },
    );

    testWidgets(
      'Shows thread loading spinner immediately, renders network error + working Retry, and distinguishes empty thread',
      (tester) async {
        tester.view.physicalSize = const Size(360, 640);
        tester.view.devicePixelRatio = 1.0;
        addTearDown(tester.view.reset);

        final ticket = _sampleTicket();
        var attempt = 0;
        final firstCompleter = Completer<SupportTicketThread>();

        final fakeService = _FakeSupportService(
          tickets: [ticket],
          onGetThread: (id) {
            attempt += 1;
            if (attempt == 1) return firstCompleter.future;
            if (attempt == 2) {
              return Future<SupportTicketThread>.value(
                SupportTicketThread(ticket: ticket, messages: const []),
              );
            }
            return Future<SupportTicketThread>.value(
              SupportTicketThread(
                ticket: ticket,
                messages: [
                  SupportTicketMessage(
                    id: 1,
                    senderRole: 'user',
                    senderName: 'Talaba',
                    body: 'Laboratoriya oçilmayapti.',
                    createdAt: DateTime.utc(2026, 12, 23, 8, 0),
                  ),
                  SupportTicketMessage(
                    id: 2,
                    senderRole: 'staff',
                    senderName: 'BilimYöl Yordam',
                    body: 'Tekşirdik va tuzatdik!',
                    createdAt: DateTime.utc(2026, 12, 23, 8, 5),
                  ),
                ],
              ),
            );
          },
        );

        await tester.pumpWidget(
          ProviderScope(
            overrides: [supportServiceProvider.overrideWithValue(fakeService)],
            child: MaterialApp(
              theme: AppTheme.lightTheme,
              home: const SupportScreen(),
            ),
          ),
        );
        await tester.pumpAndSettle();

        // Open My Tickets tab & tap the ticket
        await tester.scrollUntilVisible(
          find.byKey(const Key('support_tab_tickets')),
          120,
          scrollable: find.byType(Scrollable).first,
        );
        await tester.pumpAndSettle();
        await tester.tap(find.byKey(const Key('support_tab_tickets')));
        await tester.pumpAndSettle();

        await tester.scrollUntilVisible(
          find.text('SUP-AB12CD'),
          150,
          scrollable: find.byType(Scrollable).first,
        );
        await tester.pumpAndSettle();
        expect(find.text('SUP-AB12CD'), findsOneWidget);

        await tester.tap(find.text('SUP-AB12CD'));
        await tester.pump();

        // P0: loading spinner appears IMMEDIATELY while request is in flight
        expect(find.byKey(const Key('support_thread_loading')), findsOneWidget);
        expect(find.byType(CircularProgressIndicator), findsOneWidget);

        // Fail the first request -> FriendlyErrorState + Retry button shown
        firstCompleter.completeError(Exception('network_down'));
        await tester.pumpAndSettle();

        expect(find.byKey(const Key('support_thread_error')), findsOneWidget);
        expect(find.textContaining('Yozişmani yuklab bölmadi'), findsOneWidget);

        // Tap Retry -> loads an EMPTY thread (distinct from error state)
        final retryFinder = find.descendant(
          of: find.byKey(const Key('support_thread_error')),
          matching: find.byType(AppButton),
        );
        await tester.scrollUntilVisible(
          retryFinder,
          120,
          scrollable: find.byType(Scrollable).first,
        );
        await tester.pumpAndSettle();
        await tester.tap(retryFinder);
        await tester.pumpAndSettle();

        expect(find.byKey(const Key('support_thread_error')), findsNothing);
        expect(find.byKey(const Key('support_thread_empty')), findsOneWidget);

        // Back -> re-open -> loads messages & chat scroll list cleanly
        await tester.scrollUntilVisible(
          find.byKey(const Key('support_thread_back_btn')),
          -120,
          scrollable: find.byType(Scrollable).first,
        );
        await tester.pumpAndSettle();
        await tester.tap(find.byKey(const Key('support_thread_back_btn')));
        await tester.pumpAndSettle();
        await tester.scrollUntilVisible(
          find.text('SUP-AB12CD'),
          120,
          scrollable: find.byType(Scrollable).first,
        );
        await tester.pumpAndSettle();
        await tester.tap(find.text('SUP-AB12CD'));
        await tester.pumpAndSettle();

        expect(find.byKey(const Key('support_chat_list')), findsOneWidget);
        expect(find.text('Tekşirdik va tuzatdik!'), findsOneWidget);
      },
    );

    testWidgets(
      'Shows per-field errorText on ticket form and remains overflow-free with open keyboard at 360x640',
      (tester) async {
        tester.view.physicalSize = const Size(360, 640);
        tester.view.devicePixelRatio = 1.0;
        tester.view.viewInsets = const FakeViewPadding(bottom: 280);
        addTearDown(tester.view.reset);

        final fakeService = _FakeSupportService(
          tickets: const [],
          onGetThread: (_) async => SupportTicketThread(
            ticket: _sampleTicket(),
            messages: const [],
          ),
        );

        await tester.pumpWidget(
          ProviderScope(
            overrides: [supportServiceProvider.overrideWithValue(fakeService)],
            child: MaterialApp(
              theme: AppTheme.darkTheme,
              home: const SupportScreen(),
            ),
          ),
        );
        await tester.pumpAndSettle();

        await tester.scrollUntilVisible(
          find.byKey(const Key('support_tab_new')),
          120,
          scrollable: find.byType(Scrollable).first,
        );
        await tester.pumpAndSettle();
        await tester.tap(find.byKey(const Key('support_tab_new')));
        await tester.pumpAndSettle();

        // Scroll down to submit button with keyboard open & submit empty form
        await tester.scrollUntilVisible(
          find.byKey(const Key('support_submit_btn')),
          180,
          scrollable: find.byType(Scrollable).first,
        );
        await tester.pumpAndSettle();

        await tester.tap(find.byKey(const Key('support_submit_btn')));
        await tester.pumpAndSettle();

        await tester.scrollUntilVisible(
          find.textContaining('Mavzu kamida 3 ta belgidan'),
          -150,
          scrollable: find.byType(Scrollable).first,
        );
        await tester.pumpAndSettle();

        expect(
          find.textContaining('Mavzu kamida 3 ta belgidan'),
          findsOneWidget,
        );
        expect(
          find.textContaining('Muammoni batafsilroq yozing'),
          findsOneWidget,
        );
      },
    );

    testWidgets('Opens initialTicketId thread directly (notification deep-link)', (
      tester,
    ) async {
      final ticket = _sampleTicket(id: 'deep-99', code: 'SUP-DEEP99');
      final fakeService = _FakeSupportService(
        tickets: [ticket],
        onGetThread: (id) async => SupportTicketThread(
          ticket: ticket,
          messages: [
            SupportTicketMessage(
              id: 7,
              senderRole: 'staff',
              senderName: 'BilimYöl Yordam',
              body: 'Bildirişnoma orqali oçildi!',
              createdAt: DateTime.utc(2026, 12, 23, 8, 10),
            ),
          ],
        ),
      );

      await tester.pumpWidget(
        ProviderScope(
          overrides: [supportServiceProvider.overrideWithValue(fakeService)],
          child: MaterialApp(
            theme: AppTheme.lightTheme,
            home: const SupportScreen(initialTicketId: 'deep-99'),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Bildirişnoma orqali oçildi!'), findsOneWidget);
      expect(find.textContaining('SUP-DEEP99'), findsOneWidget);
    });
  });
}
