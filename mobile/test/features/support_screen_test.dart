import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:bilimyol_mobile/core/theme/app_theme.dart';
import 'package:bilimyol_mobile/data/support_service.dart';
import 'package:bilimyol_mobile/features/help/support_screen.dart';

void main() {
  group('Support Center (Flutter)', () {
    test('filterSupportFaq matches Uzbek and Russian queries across categories', () {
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
    });

    testWidgets('SupportScreen renders cleanly at 360x640 in Light & Dark modes and switches tabs without overflow', (tester) async {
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
        await tester.enterText(find.byKey(const Key('support_faq_search')), 'TYS');
        await tester.pumpAndSettle();
        expect(find.text('Savollar (1)'), findsOneWidget);
        await tester.drag(listView, const Offset(0, -280));
        await tester.pumpAndSettle();
        expect(find.textContaining('BilimYöl platformasida qaysi fanlar'), findsOneWidget);

        // Switch to New Ticket tab
        await tester.ensureVisible(find.byKey(const Key('support_tab_new')));
        await tester.pumpAndSettle();
        await tester.tap(find.byKey(const Key('support_tab_new')));
        await tester.pumpAndSettle();
        await tester.drag(listView, const Offset(0, -260));
        await tester.pumpAndSettle();
        expect(find.textContaining('hisobingizga kiring'), findsOneWidget);

        // Switch to My Tickets tab
        await tester.ensureVisible(find.byKey(const Key('support_tab_tickets')));
        await tester.pumpAndSettle();
        await tester.tap(find.byKey(const Key('support_tab_tickets')));
        await tester.pumpAndSettle();
        await tester.drag(listView, const Offset(0, -240));
        await tester.pumpAndSettle();
        expect(find.textContaining('Murojaatlarni köriş'), findsOneWidget);
      }
    });
  });
}
