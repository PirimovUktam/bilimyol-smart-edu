import 'package:bilimyol_mobile/core/theme/app_semantic_colors.dart';
import 'package:bilimyol_mobile/core/widgets/app_button.dart';
import 'package:bilimyol_mobile/domain/entities/lesson.dart';
import 'package:bilimyol_mobile/features/lesson/computer_literacy_practice_widget.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

Widget _wrapWithTheme(Widget child) {
  return MaterialApp(
    theme: ThemeData(extensions: const [AppSemanticColors.light]),
    home: Scaffold(body: child),
  );
}

Future<void> _pumpPractice(
  WidgetTester tester, {
  required String kind,
  required String task,
  VoidCallback? onCompleted,
  VoidCallback? onReset,
  String goal = 'Mashq maqsadi.',
  List<String> instructions = const <String>['Qadamlarni bajaring.'],
}) async {
  await tester.pumpWidget(
    _wrapWithTheme(
      ComputerLiteracyPracticeWidget(
        activity: ComputerLessonActivity(
          kind: kind,
          goal: goal,
          instructions: instructions,
          task: task,
        ),
        uiLocale: 'uz',
        onCompleted: onCompleted ?? () {},
        onReset: onReset ?? () {},
      ),
    ),
  );
}

Future<void> _tapVisible(WidgetTester tester, Finder finder) async {
  await tester.ensureVisible(finder);
  await tester.pumpAndSettle();
  await tester.tap(finder);
  await tester.pumpAndSettle();
}

Future<void> _selectDecision(
  WidgetTester tester,
  String id,
  String label,
) async {
  await _tapVisible(tester, find.byKey(ValueKey<String>('computer_decision_$id')));
  await tester.tap(find.text(label).last);
  await tester.pumpAndSettle();
}

Future<void> _selectDropdown(
  WidgetTester tester,
  Finder dropdown,
  String label,
) async {
  await _tapVisible(tester, dropdown);
  await tester.tap(find.text(label).last);
  await tester.pumpAndSettle();
}

AppButton _buttonByText(WidgetTester tester, String text) {
  return tester.widget<AppButton>(
    find.ancestor(of: find.text(text), matching: find.byType(AppButton)).first,
  );
}

void main() {
  group('ComputerLiteracyVisualWidget', () {
    testWidgets('renders hierarchy with semantics and motion slot', (
      tester,
    ) async {
      const visual = ComputerLessonVisual(
        kind: 'hierarchy',
        title: 'Papka ierarxiyasi',
        labels: <String>[
          'Disk C',
          'Hujjatlar',
          'Maktab',
          'Informatika',
          'Reja.docx',
        ],
        caption: 'Ichma-ich papkalar tuzilmasi.',
        altText: 'Disk va papkalar tuzilmasi tasviri',
      );

      await tester.pumpWidget(
        _wrapWithTheme(
          const ComputerLiteracyVisualWidget(
            visual: visual,
            lessonId: 'no_motion_sequence',
          ),
        ),
      );

      expect(
        find.byKey(const ValueKey<String>('computer_literacy_visual_semantics')),
        findsOneWidget,
      );
      expect(find.byIcon(Icons.folder_outlined), findsNWidgets(5));
      expect(find.text('Reja.docx'), findsOneWidget);
      expect(find.text('Ichma-ich papkalar tuzilmasi.'), findsOneWidget);
    });

    testWidgets('renders spreadsheet columns and row indices', (tester) async {
      const visual = ComputerLessonVisual(
        kind: 'spreadsheet',
        title: 'Jadval tuzilmasi',
        labels: <String>['Bozor', 'Yo‘l', 'Kitob'],
        caption: 'Ustun va qatorlar kesishishi.',
      );

      await tester.pumpWidget(
        _wrapWithTheme(const ComputerLiteracyVisualWidget(visual: visual)),
      );

      expect(find.text('A'), findsOneWidget);
      expect(find.text('B'), findsOneWidget);
      expect(find.text('C'), findsOneWidget);
      expect(find.text('1'), findsOneWidget);
      expect(find.text('2'), findsOneWidget);
      expect(find.text('3'), findsOneWidget);
      expect(find.text('Bozor'), findsOneWidget);
    });

    testWidgets('selects interactive choices and resets on title change', (
      tester,
    ) async {
      const keyboardVisual = ComputerLessonVisual(
        kind: 'keyboard',
        title: 'Tezkor tugmalar',
        labels: <String>['Ctrl+C', 'Ctrl+V', 'Alt+Tab'],
        caption: 'Kerakli yorliqni bosing.',
      );
      const diagramVisual = ComputerLessonVisual(
        kind: 'diagram',
        title: 'Asosiy qismlar',
        labels: <String>['CPU', 'RAM'],
        caption: 'Qismni tanlang.',
      );

      await tester.pumpWidget(
        _wrapWithTheme(
          const ComputerLiteracyVisualWidget(visual: keyboardVisual),
        ),
      );

      expect(find.byIcon(Icons.keyboard_alt_outlined), findsNWidgets(3));
      expect(find.text('Tanlandi: Ctrl+C'), findsOneWidget);

      await _tapVisible(
        tester,
        find.byKey(const ValueKey<String>('computer_visual_item_2')),
      );
      expect(find.text('Tanlandi: Alt+Tab'), findsOneWidget);

      await tester.pumpWidget(
        _wrapWithTheme(
          const ComputerLiteracyVisualWidget(visual: diagramVisual),
        ),
      );
      expect(find.byIcon(Icons.memory_rounded), findsNWidgets(2));
      expect(find.text('Tanlandi: CPU'), findsOneWidget);
    });
  });

  group('ComputerLiteracyPracticeWidget lifecycle and navigation', () {
    testWidgets('resets state when widget switches to a new activity', (
      tester,
    ) async {
      var resets = 0;
      await _pumpPractice(
        tester,
        kind: 'windows',
        task: 'Oyna holatini o‘zgartiring.',
        onReset: () => resets++,
      );

      expect(find.text('Joriy holat: Oddiy'), findsOneWidget);
      await _tapVisible(tester, find.text('Kattalashtirish'));
      expect(find.text('Joriy holat: Kattalashtirish'), findsOneWidget);

      await _pumpPractice(
        tester,
        kind: 'unknown_kind',
        task: 'Boshqa topshiriq.',
        onReset: () => resets++,
      );
      await tester.pump();

      expect(resets, 1);
      expect(
        find.text('Ushbu mashq turi uchun amal qo‘llanmagan.'),
        findsOneWidget,
      );
    });

    testWidgets('mouse accessible move button marks file as dropped', (
      tester,
    ) async {
      await _pumpPractice(
        tester,
        kind: 'mouse',
        task: 'Faylni papkaga ko‘chiring.',
      );

      await _tapVisible(
        tester,
        find.byKey(const ValueKey<String>('computer_mouse_move_file')),
      );

      expect(
        find.byKey(const ValueKey<String>('computer_mouse_drop_result')),
        findsOneWidget,
      );
      expect(find.text('Harakatlar: 1/4'), findsOneWidget);
    });

    testWidgets('windows practice completes after two distinct states', (
      tester,
    ) async {
      var completed = 0;
      await _pumpPractice(
        tester,
        kind: 'windows',
        task: 'Oyna hajmini boshqaring.',
        onCompleted: () => completed++,
      );

      await _tapVisible(tester, find.text('Kattalashtirish'));
      expect(find.text('Joriy holat: Kattalashtirish'), findsOneWidget);
      expect(completed, 0);

      await _tapVisible(tester, find.text('Chapga joylash'));
      expect(find.text('Joriy holat: Chapga joylash'), findsOneWidget);
      expect(completed, 1);
    });
  });

  group('Keyboard edge paths', () {
    testWidgets('basics cursor movement handles boundaries and selections', (
      tester,
    ) async {
      await _pumpPractice(
        tester,
        kind: 'keyboard',
        task:
            'Bo‘sh joy qo‘shish, katta harf yozish va kursorni siljitish amallarini bajaring.',
      );

      final fieldFinder = find.byKey(
        const ValueKey<String>('computer_keyboard_first_field'),
      );
      final controller = tester.widget<TextField>(fieldFinder).controller!;

      // Initial unfocused selection has negative extentOffset and lands at end.
      await _tapVisible(
        tester,
        find.byKey(const ValueKey<String>('computer_keyboard_cursor_right')),
      );
      expect(
        find.text('Kursor o‘ng chetda turibdi; avval matn kiriting.'),
        findsOneWidget,
      );

      controller.selection = const TextSelection.collapsed(offset: 0);
      await tester.pump();
      await _tapVisible(
        tester,
        find.byKey(const ValueKey<String>('computer_keyboard_cursor_left')),
      );
      expect(
        find.text('Kursor chap chetda turibdi; avval matn kiriting.'),
        findsOneWidget,
      );

      controller.selection = const TextSelection(baseOffset: 2, extentOffset: 5);
      await tester.pump();
      await _tapVisible(
        tester,
        find.byKey(const ValueKey<String>('computer_keyboard_cursor_left')),
      );
      expect(controller.selection, const TextSelection.collapsed(offset: 1));
      expect(find.text('Kursor chapga siljidi.'), findsOneWidget);

      controller.selection = const TextSelection(baseOffset: 2, extentOffset: 5);
      await tester.pump();
      await _tapVisible(
        tester,
        find.byKey(const ValueKey<String>('computer_keyboard_cursor_right')),
      );
      expect(controller.selection, const TextSelection.collapsed(offset: 6));
      expect(find.text('Kursor o‘ngga siljidi.'), findsOneWidget);
    });

    testWidgets('shortcuts prompts on empty selection and allows repeat copy', (
      tester,
    ) async {
      await _pumpPractice(
        tester,
        kind: 'keyboard',
        task: 'Matnni saqlang va nusxalang.',
      );

      await _tapVisible(
        tester,
        find.byKey(const ValueKey<String>('computer_keyboard_copy')),
      );
      expect(
        find.textContaining('Avval nusxalanadigan matnni belgilang.'),
        findsOneWidget,
      );

      await _tapVisible(
        tester,
        find.byKey(const ValueKey<String>('computer_keyboard_select_all')),
      );
      await _tapVisible(
        tester,
        find.byKey(const ValueKey<String>('computer_keyboard_copy')),
      );
      await _tapVisible(
        tester,
        find.byKey(const ValueKey<String>('computer_keyboard_copy')),
      );
      expect(find.textContaining('Tanlangan matn nusxalandi.'), findsOneWidget);
    });

    testWidgets('editing guards empty clipboard and cursor-edge deletions', (
      tester,
    ) async {
      await _pumpPractice(
        tester,
        kind: 'keyboard',
        task: 'Jumlada takrorni tuzating va pastga nusxalang.',
      );

      await _tapVisible(
        tester,
        find.byKey(const ValueKey<String>('computer_keyboard_paste')),
      );
      expect(
        find.text('Avval to‘g‘ri jumlani nusxalang.'),
        findsOneWidget,
      );

      final fieldFinder = find.byKey(
        const ValueKey<String>('computer_keyboard_first_field'),
      );
      final controller = tester.widget<TextField>(fieldFinder).controller!;

      controller.selection = const TextSelection.collapsed(offset: 0);
      await tester.pump();
      await _tapVisible(
        tester,
        find.byKey(const ValueKey<String>('computer_keyboard_backspace')),
      );
      expect(
        find.text('Backspace uchun kursorni belgidan keyin qo‘ying.'),
        findsOneWidget,
      );

      controller.selection = TextSelection.collapsed(
        offset: controller.text.length,
      );
      await tester.pump();
      await _tapVisible(
        tester,
        find.byKey(const ValueKey<String>('computer_keyboard_delete')),
      );
      expect(
        find.text('Delete uchun kursorni belgidan oldin qo‘ying.'),
        findsOneWidget,
      );
    });

    testWidgets('default keyboard supports enter, copy, and paste actions', (
      tester,
    ) async {
      var completed = 0;
      await _pumpPractice(
        tester,
        kind: 'keyboard',
        task: 'Virtual klaviaturada uch amal bajaring.',
        onCompleted: () => completed++,
      );

      final fieldFinder = find.byType(TextField).first;
      final controller = tester.widget<TextField>(fieldFinder).controller!;
      await tester.enterText(fieldFinder, 'Salom');
      await tester.pump();

      await _tapVisible(tester, find.text('Enter'));
      expect(controller.text, 'Salom\n');

      controller.selection = const TextSelection(baseOffset: 0, extentOffset: 5);
      await tester.pump();
      await _tapVisible(tester, find.text('Nusxa'));
      controller.selection = TextSelection.collapsed(
        offset: controller.text.length,
      );
      await tester.pump();
      await _tapVisible(tester, find.text('Qo‘yish'));

      expect(controller.text, 'Salom\nSalom');
      expect(completed, 1);
    });
  });

  group('Virtual File Explorer operations', () {
    testWidgets('runs multi-step rename, copy, find, delete, restore, zip', (
      tester,
    ) async {
      var completed = 0;
      await _pumpPractice(
        tester,
        kind: 'files',
        task:
            'Fayl nomini yangilang, nusxa oling, Jadval_may.xlsx ni topib o‘chirish va tiklash hamda zip arxiv tayyorlang.',
        onCompleted: () => completed++,
      );

      expect(find.text('Bajarildi: 0/6 bosqich'), findsOneWidget);
      await _tapVisible(tester, find.text('Yuklamalar'));
      expect(find.text('Maqsad papka: Yuklamalar'), findsOneWidget);

      await _tapVisible(tester, find.text('hisobot.docx'));
      await tester.enterText(find.byType(TextField), 'yangi_hisobot');
      await _tapVisible(tester, find.text('Nomini saqlash'));
      expect(find.text('yangi_hisobot.docx'), findsOneWidget);
      expect(find.text('Bajarildi: 1/6 bosqich'), findsOneWidget);

      await _tapVisible(tester, find.text('Nusxa olish'));
      expect(find.text('Nusxa — yangi_hisobot.docx'), findsOneWidget);
      expect(find.text('Bajarildi: 2/6 bosqich'), findsOneWidget);

      await _tapVisible(tester, find.text('Jadval_may.xlsx'));
      await _tapVisible(tester, find.text('Tanlangan faylni topish'));
      expect(find.text('Bajarildi: 3/6 bosqich'), findsOneWidget);

      await _tapVisible(tester, find.text('Savatga o‘chirish'));
      expect(find.text('Bajarildi: 4/6 bosqich'), findsOneWidget);

      await _tapVisible(tester, find.text('Savatdan tiklash'));
      expect(find.text('Bajarildi: 5/6 bosqich'), findsOneWidget);
      expect(completed, 0);

      await _tapVisible(tester, find.text('ZIP arxiv tayyorlash'));
      expect(find.text('Yuklamalar.zip'), findsOneWidget);
      expect(completed, 1);
    });

    testWidgets('supports standalone move, delete, and restore modes', (
      tester,
    ) async {
      var moved = 0;
      await _pumpPractice(
        tester,
        kind: 'files',
        task: 'Faylni boshqa joyga o‘tkazing.',
        onCompleted: () => moved++,
      );
      await _tapVisible(tester, find.text('Papka ichiga ko‘chirish'));
      expect(moved, 1);

      var deleted = 0;
      await _pumpPractice(
        tester,
        kind: 'files',
        task: 'Keraksiz faylni o‘chiring.',
        onCompleted: () => deleted++,
      );
      await _tapVisible(tester, find.text('Savatga o‘chirish'));
      expect(deleted, 1);

      var restored = 0;
      await _pumpPractice(
        tester,
        kind: 'files',
        task: 'Faylni qayta tiklang.',
        onCompleted: () => restored++,
      );
      expect(find.text('Savatdan tiklash'), findsOneWidget);
      await _tapVisible(tester, find.text('Savatdan tiklash'));
      expect(restored, 0);
    });
  });

  group('Spreadsheet and document variants', () {
    testWidgets('shows invalid average formula hint and toggles chart filter', (
      tester,
    ) async {
      await _pumpPractice(
        tester,
        kind: 'spreadsheet',
        task: 'Besh xarajat va o‘rtacha xarajatni hisoblang.',
      );

      await tester.enterText(find.byType(TextField).at(6), '=AVG(B2:B6)');
      await tester.pump();
      expect(
        find.text(
          'O‘rtacha formulasi =AVERAGE(B2:B6) yoki =СРЗНАЧ(B2:B6) ko‘rinishida bo‘lsin.',
        ),
        findsOneWidget,
      );

      await _pumpPractice(
        tester,
        kind: 'spreadsheet',
        task: 'Xarajatlardan diagramma tuzing.',
      );
      final filterTile = find.text('Bozor kategoriyasini filtrladim');
      await _tapVisible(tester, filterTile);
      await _tapVisible(tester, filterTile);
      expect(
        tester.widget<CheckboxListTile>(find.byType(CheckboxListTile)).value,
        isFalse,
      );
    });

    testWidgets('expense entry mode completes after adding three rows', (
      tester,
    ) async {
      var completed = 0;
      await _pumpPractice(
        tester,
        kind: 'spreadsheet',
        task: 'Oylik xarajatlar ro‘yxatini kiriting.',
        onCompleted: () => completed++,
      );

      const entries = <(String, String)>[
        ('Non', '4000'),
        ('Choy', '6000'),
        ('Sut', '9000'),
      ];
      for (var i = 0; i < entries.length; i++) {
        await tester.enterText(find.byType(TextField).at(0), entries[i].$1);
        await tester.enterText(find.byType(TextField).at(1), entries[i].$2);
        await tester.pump();
        await _tapVisible(tester, find.text('Qator qo‘shish ($i/3)'));
      }

      expect(find.text('Non: 4000 so‘m'), findsOneWidget);
      expect(find.text('Sut: 9000 so‘m'), findsOneWidget);
      expect(completed, 1);
    });

    testWidgets('default spreadsheet calculates sum and average via dropdown', (
      tester,
    ) async {
      var completed = 0;
      await _pumpPractice(
        tester,
        kind: 'spreadsheet',
        task: 'Jadvalda besh qatorli summani hisoblang.',
        onCompleted: () => completed++,
      );

      await _tapVisible(tester, find.text('Hisoblash'));
      expect(find.text('Natija: 50000 so‘m'), findsOneWidget);
      expect(completed, 1);

      await _selectDropdown(
        tester,
        find.byType(DropdownButtonFormField<String>),
        '=AVERAGE(B2:B4)',
      );
      expect(find.text('O‘rtacha: 10000 so‘m'), findsOneWidget);
    });

    testWidgets('document checkboxes can uncheck and default requires DOCX', (
      tester,
    ) async {
      await _pumpPractice(
        tester,
        kind: 'document',
        task: 'Sarlavha va uch qatorli jadval tayyorlang.',
      );
      final headingTile = find.text(
        'Bo‘lim sarlavhalariga Heading uslubini qo‘llash',
      );
      final tableTile = find.text('Uch qatorni jadvalga joylash');
      await _tapVisible(tester, headingTile);
      await _tapVisible(tester, headingTile);
      await _tapVisible(tester, tableTile);
      await _tapVisible(tester, tableTile);

      var completed = 0;
      await _pumpPractice(
        tester,
        kind: 'document',
        task: 'Hisobot matnini yozib saqlang.',
        onCompleted: () => completed++,
      );

      await tester.enterText(find.byType(TextField).at(0), 'Hisobot');
      await tester.enterText(
        find.byType(TextField).at(1),
        'Bu sinov uchun yozilgan yetarlicha uzun hujjat matnidir.',
      );
      await tester.pump();

      final formatDropdown = find.byType(DropdownButtonFormField<String>);
      await _selectDropdown(tester, formatDropdown, 'ODT');
      expect(_buttonByText(tester, 'Hujjatni saqlash').onPressed, isNull);

      await _selectDropdown(tester, formatDropdown, 'DOCX');
      await _tapVisible(tester, find.text('Hujjatni saqlash'));
      expect(find.text('Saqlandi'), findsOneWidget);
      expect(find.text('Hisobot.docx virtual hujjati saqlandi.'), findsOneWidget);
      expect(completed, 1);
    });
  });

  group('Email, sharing, phishing, and security', () {
    testWidgets('email inbox reports only the phishing message', (
      tester,
    ) async {
      var completed = 0;
      await _pumpPractice(
        tester,
        kind: 'email',
        task: 'Virtual inbox ichidan shubhali xatni toping.',
        onCompleted: () => completed++,
      );

      await _tapVisible(tester, find.text('Maktab e’loni · dars jadvali'));
      expect(
        _buttonByText(tester, 'Shubhali xatni Report qilish').onPressed,
        isNull,
      );

      await _tapVisible(
        tester,
        find.text('support@example-update.example · parolingizni yuboring'),
      );
      await _tapVisible(tester, find.text('Shubhali xatni Report qilish'));
      expect(completed, 1);
    });

    testWidgets('email compose handles attachment, archive, and report flags', (
      tester,
    ) async {
      var completed = 0;
      await _pumpPractice(
        tester,
        kind: 'email',
        task:
            '1 MB dan kichik PDF yuboring, eski e’lonni arxivlab shubhalisini belgilang.',
        onCompleted: () => completed++,
      );

      await tester.enterText(find.byType(TextField).at(0), 'Uy ishi');
      await tester.enterText(
        find.byType(TextField).at(1),
        'Assalomu alaykum, topshiriqni ilova qildim.',
      );
      await tester.pump();

      await _tapVisible(
        tester,
        find.text('Hajmi 1 MB dan kichik PDF ni biriktirish'),
      );
      final archiveTile = find.text('Eski e’lonni arxivlash');
      final reportTile = find.text('Shubhali xatni Report qilish');
      await _tapVisible(tester, archiveTile);
      await _tapVisible(tester, archiveTile);
      await _tapVisible(tester, archiveTile);
      await _tapVisible(tester, reportTile);
      await _tapVisible(tester, reportTile);
      expect(_buttonByText(tester, 'Sinov xatini yuborish').onPressed, isNull);
      await _tapVisible(tester, reportTile);

      await _tapVisible(tester, find.text('Sinov xatini yuborish'));
      expect(
        find.text(
          'Xat virtual muhitda yuborildi; haqiqiy manzilga jo‘natilmadi.',
        ),
        findsOneWidget,
      );
      expect(completed, 1);
    });

    testWidgets('default sharing allows only Viewer permission', (
      tester,
    ) async {
      var completed = 0;
      await _pumpPractice(
        tester,
        kind: 'sharing',
        task: 'Hisobotni ustozga faqat ko‘rish huquqi bilan ulashing.',
        onCompleted: () => completed++,
      );

      final dropdown = find.byType(DropdownButtonFormField<String>);
      await _selectDropdown(
        tester,
        dropdown,
        'Tahrirlovchi · Editor · Редактор',
      );
      expect(_buttonByText(tester, 'Ruxsat bilan ulashish').onPressed, isNull);

      await _selectDropdown(
        tester,
        dropdown,
        'Ko‘ruvchi · Viewer · Читатель',
      );
      await _tapVisible(tester, find.text('Ruxsat bilan ulashish'));
      expect(
        find.text('Ulashish faqat sinov muhitida bajarildi.'),
        findsOneWidget,
      );
      expect(completed, 1);
    });

    testWidgets('phishing verifies scholarship alert and default three clues', (
      tester,
    ) async {
      var scholarshipDone = 0;
      await _pumpPractice(
        tester,
        kind: 'phishing',
        task: 'Stipendiya haqidagi shubhali xabarni tekshiring.',
        onCompleted: () => scholarshipDone++,
      );

      await _tapVisible(
        tester,
        find.text(
          'Stipendiya tashkilotining rasmiy saytini mustaqil ochib tekshirish',
        ),
      );
      expect(find.text('Rasmiy manbada tekshirildi'), findsOneWidget);

      final reportTile = find.text('Simulyatsiyada Report amalini tanlash');
      await _tapVisible(tester, reportTile);
      await _tapVisible(tester, reportTile);
      await _tapVisible(tester, reportTile);
      await _tapVisible(tester, find.text('Shubhali xabarni xabar qilish'));
      expect(scholarshipDone, 1);

      var cluesDone = 0;
      await _pumpPractice(
        tester,
        kind: 'phishing',
        task: 'Shubhali xat belgilarini aniqlang.',
        onCompleted: () => cluesDone++,
      );

      const clues = <String>[
        'Yuboruvchi manzili shubhali',
        'Shoshilinch bosim bor',
        'Havola notanish domenga olib boradi',
      ];
      await _tapVisible(tester, find.text(clues.first));
      await _tapVisible(tester, find.text(clues.first));
      for (final clue in clues) {
        await _tapVisible(tester, find.text(clue));
      }
      await _tapVisible(tester, find.text('Belgilarni tekshirish (3/3)'));
      expect(cluesDone, 1);
    });

    testWidgets('security exercises cover permissions, backup, AI, and MFA', (
      tester,
    ) async {
      var permissionsDone = 0;
      await _pumpPractice(
        tester,
        kind: 'security',
        task: 'Ilova kontaktlar va joylashuv so‘rasa nima qilasiz?',
        onCompleted: () => permissionsDone++,
      );
      await _tapVisible(tester, find.text('Faqat kerakli rasmlarga ruxsat'));
      await _tapVisible(tester, find.text('Ruxsatni tekshirish'));
      expect(permissionsDone, 1);

      var backupDone = 0;
      await _pumpPractice(
        tester,
        kind: 'security',
        task: 'Fayllarni tashqi diskka zaxiralang.',
        onCompleted: () => backupDone++,
      );
      const backupItems = <String>[
        'Muhim dars faylini ruxsatli tashqi diskka nusxalash',
        'Windows Security holatini ko‘rish',
        'Windows Update holatini ko‘rish',
      ];
      await _tapVisible(tester, find.text(backupItems.first));
      await _tapVisible(tester, find.text(backupItems.first));
      for (final item in backupItems) {
        await _tapVisible(tester, find.text(item));
      }
      await _tapVisible(tester, find.text('Xavfsiz amallarni tekshirish'));
      expect(backupDone, 1);

      var aiDone = 0;
      await _pumpPractice(
        tester,
        kind: 'security',
        task: '31-dekabrgacha muddat haqidagi AI javobini tekshiring.',
        onCompleted: () => aiDone++,
      );
      await _tapVisible(
        tester,
        find.text('Muddatni rasmiy saytda mustaqil tekshirdim'),
      );
      final privacyTile = find.text('Pasport tasvirini chatga yubormayman');
      await _tapVisible(tester, privacyTile);
      await _tapVisible(tester, privacyTile);
      await _tapVisible(tester, privacyTile);
      await _tapVisible(tester, find.text('Qarorni tekshirish'));
      expect(aiDone, 1);

      var mfaDone = 0;
      await _pumpPractice(
        tester,
        kind: 'security',
        task: 'Kuchli parol misolini tanlang.',
        onCompleted: () => mfaDone++,
      );
      await _tapVisible(tester, find.text('Tong yomg‘iri · 4 daftar · 2 yo‘l'));
      await _tapVisible(
        tester,
        find.text('Uydirma misolda MFA yoqilgan deb hisoblang'),
      );
      final rejectTile = find.text(
        'Kutilmagan begona tasdiq so‘rovini rad etish',
      );
      await _tapVisible(tester, rejectTile);
      await _tapVisible(tester, rejectTile);
      await _tapVisible(tester, rejectTile);
      await _tapVisible(tester, find.text('Tekshirish'));
      expect(mfaDone, 1);
    });
  });

  group('Troubleshooting, browser, search, apps, capstone, and orientation', () {
    testWidgets('troubleshooting handles frozen apps, bluetooth, and monitor', (
      tester,
    ) async {
      var browserFreezeDone = 0;
      await _pumpPractice(
        tester,
        kind: 'troubleshooting',
        task: 'Brauzer javob bermayapti, nima qilasiz?',
        onCompleted: () => browserFreezeDone++,
      );
      await _selectDecision(
        tester,
        'browser_wait',
        'Task Manager orqali darhol majburan yopish',
      );
      await _selectDecision(
        tester,
        'browser_wait',
        'Kutib, tiklansa matnni saqlash',
      );
      await _selectDecision(
        tester,
        'browser_loss',
        'Matn yo‘qolishi mumkin; boshqa ishlayotgan hujjatni saqlang',
      );
      await _tapVisible(tester, find.text('Xavfsiz qarorni tekshirish'));
      expect(browserFreezeDone, 1);

      var editorFreezeDone = 0;
      await _pumpPractice(
        tester,
        kind: 'troubleshooting',
        task: 'Hujjat muharriri 30 soniyadan beri javob bermaydi.',
        onCompleted: () => editorFreezeDone++,
      );
      await _selectDecision(
        tester,
        'editor_wait',
        'Kutib, holatini kuzatish',
      );
      await _selectDecision(
        tester,
        'editor_save',
        'Faylni saqlab, tiklangan nusxani tekshirish',
      );
      await _tapVisible(tester, find.text('Xavfsiz amallarni tekshirish'));
      expect(editorFreezeDone, 1);

      var bluetoothDone = 0;
      await _pumpPractice(
        tester,
        kind: 'troubleshooting',
        task: 'Ovozni bluetooth quloqchinga yo‘naltiring.',
        onCompleted: () => bluetoothDone++,
      );
      await _selectDecision(
        tester,
        'sound_output',
        'Sound output device / Устройство вывода',
      );
      await _tapVisible(tester, find.text('Chiqish qurilmasini tekshirish'));
      expect(bluetoothDone, 1);

      var monitorDone = 0;
      await _pumpPractice(
        tester,
        kind: 'troubleshooting',
        task: 'Monitor tasvir ko‘rsatmayapti.',
        onCompleted: () => monitorDone++,
      );
      const checks = <String>[
        'Monitor quvvatini tekshirish',
        'Kabel ulanishini ko‘rish',
        'Tizim bloki yoniqligini tekshirish',
      ];
      await _tapVisible(tester, find.text(checks.first));
      await _tapVisible(tester, find.text(checks.first));
      for (final item in checks) {
        await _tapVisible(tester, find.text(item));
      }
      await _tapVisible(tester, find.text('Tekshiruvni yakunlash'));
      expect(monitorDone, 1);
    });

    testWidgets('browser URL verifier accepts only trusted support hosts', (
      tester,
    ) async {
      var completed = 0;
      await _pumpPractice(
        tester,
        kind: 'browser',
        task: 'Ishonchli yordam manzilini kiriting.',
        onCompleted: () => completed++,
      );

      await tester.enterText(find.byType(TextField), 'https://unknown.example');
      await _tapVisible(tester, find.text('Manzilni tekshirish'));
      expect(completed, 0);

      await tester.enterText(
        find.byType(TextField),
        'https://support.microsoft.com/windows',
      );
      await _tapVisible(tester, find.text('Manzilni tekshirish'));
      expect(completed, 1);
    });

    testWidgets('search requires non-empty query and official result', (
      tester,
    ) async {
      var completed = 0;
      await _pumpPractice(
        tester,
        kind: 'search',
        task: 'Rasmiy Windows yordam sahifasini toping.',
        onCompleted: () => completed++,
      );

      await tester.enterText(find.byType(TextField), '');
      await tester.pump();
      await _tapVisible(tester, find.text('Windows hujjatlari'));
      expect(_buttonByText(tester, 'Manbani baholash').onPressed, isNull);

      await tester.enterText(find.byType(TextField), 'Windows yangilash');
      await tester.pump();
      await _tapVisible(tester, find.text('Manbani baholash'));
      expect(completed, 1);
    });

    testWidgets('apps install source matrix evaluates free-download sites', (
      tester,
    ) async {
      var completed = 0;
      await _pumpPractice(
        tester,
        kind: 'apps',
        task: 'Store, rasmiy sayt va free-download manbalarini baholang.',
        onCompleted: () => completed++,
      );

      await _selectDecision(tester, 'install_store', 'Ishonchli manba');
      await _selectDecision(
        tester,
        'install_vendor',
        'Domenni tekshirib keyin foydalanish',
      );
      await _selectDecision(tester, 'install_mirror', 'Yuklab olmaslik');
      await _tapVisible(tester, find.text('Manbalarni tekshirish'));
      expect(completed, 1);
    });

    testWidgets('capstone unlocks and finishes all ten sequential steps', (
      tester,
    ) async {
      var completed = 0;
      await _pumpPractice(
        tester,
        kind: 'capstone',
        task: 'Yakuniy virtual loyihani bajaring.',
        onCompleted: () => completed++,
      );

      expect(find.byIcon(Icons.lock_outline_rounded), findsNWidgets(9));
      for (var step = 0; step < 10; step++) {
        expect(completed, 0);
        await _tapVisible(tester, find.byTooltip('Bajarish'));
      }
      expect(find.text('✓'), findsNWidgets(10));
      expect(completed, 1);
    });

    testWidgets('orientation covers hardware grouping, laptop, and liquid', (
      tester,
    ) async {
      var groupingDone = 0;
      await _pumpPractice(
        tester,
        kind: 'orientation',
        task: 'Qurilma va dasturlarni guruhlang.',
        onCompleted: () => groupingDone++,
      );
      const answers = <(String, String)>[
        ('part_keyboard', 'Hardware · qurilma'),
        ('part_windows', 'Software · dastur'),
        ('part_editor', 'Software · dastur'),
        ('part_monitor', 'Hardware · qurilma'),
        ('part_calculator', 'Software · dastur'),
      ];
      for (final (id, label) in answers) {
        await _selectDecision(tester, id, label);
      }
      await _tapVisible(tester, find.text('Javoblarni tekshirish'));
      expect(groupingDone, 1);

      var laptopDone = 0;
      await _pumpPractice(
        tester,
        kind: 'orientation',
        task: 'O‘quvchi haftada uch joyda o‘qiydi, qaysi qurilma mos?',
        onCompleted: () => laptopDone++,
      );
      await _tapVisible(
        tester,
        find.text('Noutbuk · ko‘chirish qulay · batareyali'),
      );
      await _tapVisible(tester, find.text('Mos qurilmani tekshirish'));
      expect(laptopDone, 1);

      var liquidDone = 0;
      await _pumpPractice(
        tester,
        kind: 'orientation',
        task: 'Kompyuter yaqinida suyuqlik bor.',
        onCompleted: () => liquidDone++,
      );
      await _tapVisible(
        tester,
        find.text('Suyuqlikni uzoqlashtirish → saqlash → Shut down'),
      );
      await _tapVisible(tester, find.text('Tartibni tekshirish'));
      expect(liquidDone, 1);
    });
  });
}
