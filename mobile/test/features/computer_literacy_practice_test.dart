import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:bilimyol_mobile/core/theme/app_semantic_colors.dart';
import 'package:bilimyol_mobile/core/widgets/app_button.dart';
import 'package:bilimyol_mobile/features/lesson/computer_literacy_practice_widget.dart';
import 'package:bilimyol_mobile/domain/entities/lesson.dart';

Future<void> selectDecision(
  WidgetTester tester,
  String id,
  String label,
) async {
  await tester.ensureVisible(find.byKey(ValueKey('computer_decision_$id')));
  await tester.pumpAndSettle();
  await tester.tap(find.byKey(ValueKey('computer_decision_$id')));
  await tester.pumpAndSettle();
  await tester.tap(find.text(label).last);
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('orientation simulation requires a correct workflow and resets', (
    tester,
  ) async {
    var completed = 0;
    var resets = 0;
    final activity = ComputerLessonActivity(
      kind: 'orientation',
      goal: 'Hujjat tayyorlash qadamlarini tartiblang.',
      instructions: const ['Tartibni tanlang.', 'Javobni tekshiring.'],
      task: 'Maktab uchun hujjat tayyorlang.',
    );

    await tester.pumpWidget(
      MaterialApp(
        theme: ThemeData(extensions: const [AppSemanticColors.light]),
        home: Scaffold(
          body: ComputerLiteracyPracticeWidget(
            activity: activity,
            uiLocale: 'uz',
            onCompleted: () => completed++,
            onReset: () => resets++,
          ),
        ),
      ),
    );

    expect(
      find.text('Dastur ochish → matn yozish → faylni saqlash'),
      findsOneWidget,
    );
    expect(completed, 0);
    await tester.tap(find.text('Dastur ochish → matn yozish → faylni saqlash'));
    await tester.pump();
    expect(completed, 0);
    await tester.tap(find.text('Tartibni tekshirish'));
    await tester.pump();
    expect(completed, 1);

    await tester.tap(find.text('Mashqni qayta boshlash'));
    await tester.pump();
    expect(resets, 1);
    expect(completed, 1);
  });

  testWidgets('virtual file exercise only completes after folder is created', (
    tester,
  ) async {
    var completed = 0;
    final activity = ComputerLessonActivity(
      kind: 'files',
      goal: 'Virtual papka yarating.',
      instructions: const [
        'Papka nomini kiriting.',
        'Yaratish amalini bajaring.',
      ],
      task: 'Yangi papka yaratib, unga Dars deb nom bering.',
    );

    await tester.pumpWidget(
      MaterialApp(
        theme: ThemeData(extensions: const [AppSemanticColors.light]),
        home: Scaffold(
          body: ComputerLiteracyPracticeWidget(
            activity: activity,
            uiLocale: 'uz',
            onCompleted: () => completed++,
            onReset: () {},
          ),
        ),
      ),
    );

    expect(completed, 0);
    await tester.enterText(find.byType(TextField), 'Dars');
    final createFolderButton = find.text('Papka yaratish');
    await tester.ensureVisible(createFolderButton);
    await tester.pumpAndSettle();
    await tester.tap(createFolderButton);
    await tester.pump();
    expect(completed, 1);
    expect(find.textContaining('Dars'), findsWidgets);
  });

  testWidgets(
    'mouse practice requires click, double-click, long-press and file drop',
    (tester) async {
      var completed = 0;
      final activity = ComputerLessonActivity(
        kind: 'mouse',
        goal: 'Sichqoncha bilan boshqaring.',
        instructions: const ['Belgini bosing.', 'Faylni papkaga sudrang.'],
        task: 'Dars.docx faylini Hujjatlar papkasiga joylang.',
      );

      await tester.pumpWidget(
        MaterialApp(
          theme: ThemeData(extensions: const [AppSemanticColors.light]),
          home: Scaffold(
            body: ComputerLiteracyPracticeWidget(
              activity: activity,
              uiLocale: 'uz',
              onCompleted: () => completed++,
              onReset: () {},
            ),
          ),
        ),
      );

      final progress = find.byKey(const ValueKey('computer_mouse_progress'));
      expect(find.text('Harakatlar: 0/4'), findsOneWidget);
      await tester.drag(
        find.byKey(const ValueKey('computer_mouse_file')),
        tester.getCenter(find.byKey(const ValueKey('computer_mouse_folder'))) -
            tester.getCenter(find.byKey(const ValueKey('computer_mouse_file'))),
      );
      await tester.pumpAndSettle();
      expect(
        find.text('Dars.docx Hujjatlar papkasiga joylandi.'),
        findsOneWidget,
      );
      expect(progress, findsOneWidget);
      expect(completed, 0);

      final gestures = find.byKey(const ValueKey('computer_mouse_gestures'));
      await tester.tap(gestures);
      await tester.pump(const Duration(milliseconds: 400));
      expect(find.text('Harakatlar: 2/4'), findsOneWidget);
      final gesturePosition = tester.getCenter(gestures);
      final firstTap = await tester.startGesture(gesturePosition);
      await firstTap.up();
      await tester.pump(const Duration(milliseconds: 80));
      final secondTap = await tester.startGesture(gesturePosition);
      await secondTap.up();
      await tester.pumpAndSettle();
      expect(find.text('Harakatlar: 3/4'), findsOneWidget);
      await tester.longPress(gestures);
      await tester.pumpAndSettle();
      expect(find.text('Harakatlar: 4/4'), findsOneWidget);
      expect(completed, 1);
    },
  );

  testWidgets('Ctrl+A selects text and Alt+Tab changes the active window', (
    tester,
  ) async {
    var completed = 0;
    final activity = ComputerLessonActivity(
      kind: 'keyboard',
      goal: 'Klaviatura yorliqlaridan foydalaning.',
      instructions: const ['Matn kiriting.', 'Ctrl va Alt tugmalarini sinang.'],
      task: 'Matnni tanlang va oynalar orasida almashing.',
    );

    await tester.pumpWidget(
      MaterialApp(
        theme: ThemeData(extensions: const [AppSemanticColors.light]),
        home: Scaffold(
          body: ComputerLiteracyPracticeWidget(
            activity: activity,
            uiLocale: 'uz',
            onCompleted: () => completed++,
            onReset: () {},
          ),
        ),
      ),
    );

    final input = find.byType(TextField).first;
    await tester.enterText(input, 'Sinov matni');
    await tester.tap(find.text('Ctrl+A tanlash'));
    await tester.pumpAndSettle();
    expect(
      tester.widget<TextField>(input).controller!.selection,
      const TextSelection(baseOffset: 0, extentOffset: 11),
    );
    expect(find.textContaining('Matn to‘liq belgilandi.'), findsOneWidget);
    expect(completed, 0);

    await tester.tap(find.text('Alt+Tab oynani almashtirish'));
    await tester.pumpAndSettle();
    expect(find.text('Faol oyna: Hisobot.docx'), findsOneWidget);
    expect(completed, 0);

    await tester.tap(find.text('Shift'));
    await tester.pumpAndSettle();
    expect(completed, 1);
  });

  testWidgets(
    'Backspace removes before the cursor and Delete removes after it',
    (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: ThemeData(extensions: const [AppSemanticColors.light]),
          home: Scaffold(
            body: ComputerLiteracyPracticeWidget(
              activity: const ComputerLessonActivity(
                kind: 'keyboard',
                goal: 'Backspace va Delete farqini ko‘ring.',
                instructions: ['Kursorni belgilar orasiga qo‘ying.'],
                task: 'Sinov uchun kursor bilan belgilarni o‘chiring.',
              ),
              uiLocale: 'uz',
              onCompleted: () {},
              onReset: () {},
            ),
          ),
        ),
      );

      final input = find.byType(TextField).first;
      final controller = tester.widget<TextField>(input).controller!;
      await tester.enterText(input, 'abc');
      await tester.pumpAndSettle();
      controller.selection = const TextSelection.collapsed(offset: 1);
      await tester.pumpAndSettle();
      await tester.tap(find.text('Backspace'));
      await tester.pumpAndSettle();
      expect(controller.text, 'bc');

      await tester.enterText(input, 'abc');
      await tester.pumpAndSettle();
      controller.selection = const TextSelection.collapsed(offset: 1);
      await tester.pumpAndSettle();
      await tester.tap(find.text('Delete'));
      await tester.pumpAndSettle();
      expect(controller.text, 'ac');
    },
  );

  testWidgets('keyboard basics requires Space, Shift, Tab and cursor movement', (
    tester,
  ) async {
    var completed = 0;
    const activity = ComputerLessonActivity(
      kind: 'keyboard',
      goal: 'Vazifaga mos tugmalarni ishlating.',
      instructions: ['Virtual klaviaturada harakat qiling.'],
      task:
          'Bo‘sh joy qo‘shish, katta harf yozish, keyingi maydonga o‘tish va kursorni siljitish amallarini bajaring.',
    );
    await tester.pumpWidget(
      MaterialApp(
        theme: ThemeData(extensions: const [AppSemanticColors.light]),
        home: Scaffold(
          body: ComputerLiteracyPracticeWidget(
            activity: activity,
            uiLocale: 'uz',
            onCompleted: () => completed++,
            onReset: () {},
          ),
        ),
      ),
    );

    final input = find.byKey(const ValueKey('computer_keyboard_first_field'));
    expect(tester.widget<TextField>(input).controller!.text, 'salomdunyo');
    await tester.tap(find.byKey(const ValueKey('computer_keyboard_space')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('computer_keyboard_shift')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('computer_keyboard_letter')));
    await tester.pumpAndSettle();
    expect(tester.widget<TextField>(input).controller!.text, 'salomdunyo A');
    expect(completed, 0);
    await tester.tap(
      find.byKey(const ValueKey('computer_keyboard_cursor_left')),
    );
    await tester.pumpAndSettle();
    expect(
      tester.widget<TextField>(input).controller!.selection,
      const TextSelection.collapsed(offset: 11),
    );
    await tester.tap(find.byKey(const ValueKey('computer_keyboard_tab')));
    await tester.pumpAndSettle();
    expect(completed, 1);
  });

  testWidgets('shortcuts lesson requires save, copy, window switch and lock', (
    tester,
  ) async {
    var completed = 0;
    const activity = ComputerLessonActivity(
      kind: 'keyboard',
      goal: 'Vazifaga mos yorliqlarni sinang.',
      instructions: ['Virtual yorliqlarni bosing.'],
      task:
          'Matnni saqlang, nusxalang, oynani almashtiring va qurilmani qulflang.',
    );
    await tester.pumpWidget(
      MaterialApp(
        theme: ThemeData(extensions: const [AppSemanticColors.light]),
        home: Scaffold(
          body: ComputerLiteracyPracticeWidget(
            activity: activity,
            uiLocale: 'uz',
            onCompleted: () => completed++,
            onReset: () {},
          ),
        ),
      ),
    );

    await tester.tap(find.byKey(const ValueKey('computer_keyboard_save')));
    await tester.pumpAndSettle();
    await tester.tap(
      find.byKey(const ValueKey('computer_keyboard_select_all')),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('computer_keyboard_copy')));
    await tester.pumpAndSettle();
    expect(completed, 0);
    await tester.tap(find.byKey(const ValueKey('computer_keyboard_alt_tab')));
    await tester.pumpAndSettle();
    expect(find.text('Faol oyna: Hisobot.docx'), findsOneWidget);
    await tester.tap(find.byKey(const ValueKey('computer_keyboard_lock')));
    await tester.pumpAndSettle();
    expect(find.text('Qurilma holati: Qulflangan'), findsOneWidget);
    expect(completed, 1);
  });

  testWidgets(
    'editing lesson deletes at the selected word, then copies and pastes',
    (tester) async {
      var completed = 0;
      const activity = ComputerLessonActivity(
        kind: 'keyboard',
        goal: 'Takroriy so‘zni tuzating va nusxalang.',
        instructions: ['Xatoni toping, o‘chiring va jumlani nusxalang.'],
        task:
            '“Bugun dars dars boshlandi” jumlasidagi takrorni tuzating va to‘g‘ri jumlani pastga nusxalang.',
      );
      await tester.pumpWidget(
        MaterialApp(
          theme: ThemeData(extensions: const [AppSemanticColors.light]),
          home: Scaffold(
            body: ComputerLiteracyPracticeWidget(
              activity: activity,
              uiLocale: 'uz',
              onCompleted: () => completed++,
              onReset: () {},
            ),
          ),
        ),
      );

      final first = find.byKey(const ValueKey('computer_keyboard_first_field'));
      await tester.enterText(first, 'Bugun dars boshlandi');
      await tester.pumpAndSettle();
      expect(completed, 0);
      await tester.enterText(first, 'Bugun dars dars boshlandi');
      await tester.pumpAndSettle();
      await tester.tap(
        find.byKey(const ValueKey('computer_keyboard_select_duplicate')),
      );
      await tester.pumpAndSettle();
      expect(
        tester.widget<TextField>(first).controller!.selection,
        const TextSelection(baseOffset: 11, extentOffset: 16),
      );
      await tester.tap(find.byKey(const ValueKey('computer_keyboard_delete')));
      await tester.pumpAndSettle();
      expect(
        tester.widget<TextField>(first).controller!.text,
        'Bugun dars boshlandi',
      );
      expect(completed, 0);
      await tester.tap(
        find.byKey(const ValueKey('computer_keyboard_select_all')),
      );
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const ValueKey('computer_keyboard_copy')));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const ValueKey('computer_keyboard_paste')));
      await tester.pumpAndSettle();
      expect(
        tester
            .widget<TextField>(
              find.byKey(const ValueKey('computer_keyboard_second_field')),
            )
            .controller!
            .text,
        'Bugun dars boshlandi',
      );
      expect(completed, 1);
    },
  );

  testWidgets('radio group only accepts the official app source', (
    tester,
  ) async {
    var completed = 0;
    await tester.pumpWidget(
      MaterialApp(
        theme: ThemeData(extensions: const [AppSemanticColors.light]),
        home: Scaffold(
          body: ComputerLiteracyPracticeWidget(
            activity: const ComputerLessonActivity(
              kind: 'apps',
              goal: 'Rasmiy manbani tanlang.',
              instructions: ['Manbalarni solishtiring.'],
              task: 'Dastur uchun ishonchli manbani tanlang.',
            ),
            uiLocale: 'uz',
            onCompleted: () => completed++,
            onReset: () {},
          ),
        ),
      ),
    );

    final submit = find.text('Manbani tekshirish');
    await tester.tap(find.text('free-office-download.example · noma’lum'));
    await tester.pump();
    await tester.tap(submit);
    await tester.pump();
    expect(completed, 0);

    await tester.tap(find.text('libreoffice.org · rasmiy sayt'));
    await tester.pump();
    await tester.tap(submit);
    await tester.pump();
    expect(completed, 1);
  });

  testWidgets('each app task uses its own correct decision path', (
    tester,
  ) async {
    var completed = 0;
    await tester.pumpWidget(
      MaterialApp(
        theme: ThemeData(extensions: const [AppSemanticColors.light]),
        home: Scaffold(
          body: ComputerLiteracyPracticeWidget(
            activity: const ComputerLessonActivity(
              kind: 'apps',
              goal: 'Vazifaga mos ilovani tanlang.',
              instructions: ['Uchta vaziyatni bajaring.'],
              task:
                  'Ariza tayyorlash, xarajatni hisoblash va sayt qidirish uchun mos ilovani tanlang.',
            ),
            uiLocale: 'uz',
            onCompleted: () => completed++,
            onReset: () {},
          ),
        ),
      ),
    );

    expect(find.text('Maktabga ariza yozish'), findsOneWidget);
    await selectDecision(tester, 'app_writer', 'Matn muharriri');
    await selectDecision(tester, 'app_budget', 'Elektron jadval');
    expect(completed, 0);
    await selectDecision(tester, 'app_search', 'Veb-brauzer');
    await tester.tap(find.text('Tanlovlarni tekshirish'));
    await tester.pumpAndSettle();
    expect(completed, 1);
  });

  testWidgets(
    'device grouping checks every input, output, and dual-purpose item',
    (tester) async {
      var completed = 0;
      await tester.pumpWidget(
        MaterialApp(
          theme: ThemeData(extensions: const [AppSemanticColors.light]),
          home: Scaffold(
            body: ComputerLiteracyPracticeWidget(
              activity: const ComputerLessonActivity(
                kind: 'orientation',
                goal: 'Qurilmalarni vazifasiga ko‘ra guruhlang.',
                instructions: ['Har bir qurilmani tasniflang.'],
                task:
                    'Klaviatura, mikrofon, monitor, printer, karnay va sensorli ekranni vazifasiga ko‘ra guruhlang.',
              ),
              uiLocale: 'uz',
              onCompleted: () => completed++,
              onReset: () {},
            ),
          ),
        ),
      );

      const decisions = [
        ('device_keyboard', 'Kiritish'),
        ('device_microphone', 'Kiritish'),
        ('device_monitor', 'Chiqarish'),
        ('device_printer', 'Chiqarish'),
        ('device_speaker', 'Chiqarish'),
        ('device_touchscreen', 'Ikkalasi'),
      ];
      for (final (id, answer) in decisions) {
        await selectDecision(tester, id, answer);
      }
      expect(completed, 0);
      await tester.tap(find.text('Guruhlarni tekshirish'));
      await tester.pumpAndSettle();
      expect(completed, 1);
    },
  );

  testWidgets('the parts lesson requires CPU, RAM, storage, and motherboard', (
    tester,
  ) async {
    var completed = 0;
    await tester.pumpWidget(
      MaterialApp(
        theme: ThemeData(extensions: const [AppSemanticColors.light]),
        home: Scaffold(
          body: ComputerLiteracyPracticeWidget(
            activity: const ComputerLessonActivity(
              kind: 'anatomy',
              goal: 'Kompyuter qismlarini farqlang.',
              instructions: ['Qismlarni tanlang.'],
              task: 'CPU, RAM, SSD/HDD va motherboardni toping.',
            ),
            uiLocale: 'uz',
            onCompleted: () => completed++,
            onReset: () {},
          ),
        ),
      ),
    );

    for (final part in ['CPU', 'RAM', 'SSD/HDD']) {
      await tester.tap(find.text(part));
      await tester.pumpAndSettle();
    }
    expect(completed, 0);
    await tester.tap(find.text('Motherboard'));
    await tester.pumpAndSettle();
    expect(find.textContaining('Asosiy qismlar'), findsOneWidget);
    expect(completed, 1);
  });

  testWidgets('download and upload are separate browser actions', (
    tester,
  ) async {
    var completed = 0;
    await tester.pumpWidget(
      MaterialApp(
        theme: ThemeData(extensions: const [AppSemanticColors.light]),
        home: Scaffold(
          body: ComputerLiteracyPracticeWidget(
            activity: const ComputerLessonActivity(
              kind: 'browser',
              goal: 'Faylni xavfsiz yuklab olib, portalga topshiring.',
              instructions: ['PDF ni oling.', 'Javobni kursga yuboring.'],
              task:
                  'Rasmiy dars portalidan PDF topshiriqni yuklab oling, keyin javobni portalga yuboring.',
            ),
            uiLocale: 'uz',
            onCompleted: () => completed++,
            onReset: () {},
          ),
        ),
      ),
    );

    await selectDecision(
      tester,
      'file_download',
      'Portal > Qurilma / Download',
    );
    expect(
      find.text('Javobni yuborishdan oldin nimani tasdiqlaysiz?'),
      findsOneWidget,
    );
    await selectDecision(tester, 'file_upload', 'To‘g‘ri kurs va fayl nomi');
    expect(completed, 0);
    await tester.tap(find.text('Fayl yo‘nalishini tekshirish'));
    await tester.pumpAndSettle();
    expect(completed, 1);
  });

  testWidgets('network outage exercise avoids unsafe cable and reset choices', (
    tester,
  ) async {
    var completed = 0;
    await tester.pumpWidget(
      MaterialApp(
        theme: ThemeData(extensions: const [AppSemanticColors.light]),
        home: Scaffold(
          body: ComputerLiteracyPracticeWidget(
            activity: const ComputerLessonActivity(
              kind: 'troubleshooting',
              goal: 'Internet uzilishini tekshiring.',
              instructions: ['Barcha qurilmalarni solishtiring.'],
              task:
                  'Wi-Fi ulangan, lekin hech qaysi qurilmada sayt ochilmaydi. Router simlarini uzmasdan qadam tanlang.',
            ),
            uiLocale: 'uz',
            onCompleted: () => completed++,
            onReset: () {},
          ),
        ),
      ),
    );

    expect(find.textContaining('Monitor yondi, tasvir yo‘q'), findsNothing);
    await selectDecision(
      tester,
      'network_scope',
      'Router Internet chirog‘i va provayderdagi holat',
    );
    await tester.tap(find.text('Xavfsiz qadamni tekshirish'));
    await tester.pumpAndSettle();
    expect(completed, 1);
  });

  testWidgets(
    'group sharing gives three editors, teacher comments, and keeps others out',
    (tester) async {
      var completed = 0;
      await tester.pumpWidget(
        MaterialApp(
          theme: ThemeData(extensions: const [AppSemanticColors.light]),
          home: Scaffold(
            body: ComputerLiteracyPracticeWidget(
              activity: const ComputerLessonActivity(
                kind: 'sharing',
                goal: 'Ruxsatlarni vazifaga mos belgilang.',
                instructions: ['Har bir oluvchini sozlang.'],
                task:
                    'Maktab loyihasini uch guruhdoshga tahrirlash, ustozga izoh qoldirish, qolgan internet foydalanuvchilariga esa yopiq holda ulashing.',
              ),
              uiLocale: 'uz',
              onCompleted: () => completed++,
              onReset: () {},
            ),
          ),
        ),
      );

      for (final id in ['guruhdosh1', 'guruhdosh2', 'guruhdosh3']) {
        final dropdown = find.byKey(ValueKey('computer_sharing_$id'));
        await tester.tap(dropdown);
        await tester.pumpAndSettle();
        await tester.tap(find.text('Tahrir · Editor').last);
        await tester.pumpAndSettle();
      }
      final teacher = find.byKey(const ValueKey('computer_sharing_ustoz'));
      await tester.tap(teacher);
      await tester.pumpAndSettle();
      await tester.tap(find.text('Izoh · Commenter').last);
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const ValueKey('computer_sharing_internet')));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Yopiq · Restricted').last);
      await tester.pumpAndSettle();
      expect(completed, 0);
      await tester.tap(find.text('Ruxsatlarni tekshirish'));
      await tester.pumpAndSettle();
      expect(completed, 1);
    },
  );

  testWidgets('five real slide headings are required before saving', (
    tester,
  ) async {
    var completed = 0;
    await tester.pumpWidget(
      MaterialApp(
        theme: ThemeData(extensions: const [AppSemanticColors.light]),
        home: Scaffold(
          body: ComputerLiteracyPracticeWidget(
            activity: const ComputerLessonActivity(
              kind: 'slides',
              goal: 'Besh slaydli reja tuzing.',
              instructions: ['Har slaydga bitta asosiy fikr yozing.'],
              task: 'Navro‘z uchun 5 slaydli reja tuzing.',
            ),
            uiLocale: 'uz',
            onCompleted: () => completed++,
            onReset: () {},
          ),
        ),
      ),
    );

    await tester.enterText(find.byType(TextField).first, 'Navro‘z');
    await tester.enterText(
      find.byType(TextField).last,
      'Kirish\nAn’ana\nTayyorgarlik\nReja',
    );
    await tester.tap(find.text('Besh slaydli rejani saqlash'));
    await tester.pumpAndSettle();
    expect(completed, 0);
    await tester.enterText(
      find.byType(TextField).last,
      'Kirish\nAn’ana\nTayyorgarlik\nReja\nXulosa',
    );
    await tester.pumpAndSettle();
    await tester.tap(find.text('Besh slaydli rejani saqlash'));
    await tester.pumpAndSettle();
    expect(completed, 1);
  });

  testWidgets('the document lesson previews before it exports a PDF', (
    tester,
  ) async {
    var completed = 0;
    await tester.pumpWidget(
      MaterialApp(
        theme: ThemeData(extensions: const [AppSemanticColors.light]),
        home: Scaffold(
          body: ComputerLiteracyPracticeWidget(
            activity: const ComputerLessonActivity(
              kind: 'document',
              goal: 'Arizani PDF qilib saqlang.',
              instructions: ['Matn yozing.', 'Preview va eksportni bajaring.'],
              task: 'Bir sahifalik arizani o‘qib, PDF ga eksport qiling.',
            ),
            uiLocale: 'uz',
            onCompleted: () => completed++,
            onReset: () {},
          ),
        ),
      ),
    );

    await tester.enterText(
      find.byType(TextField).at(0),
      'Kutubxonaga a’zo bo‘lish arizasi',
    );
    await tester.enterText(
      find.byType(TextField).at(1),
      'Men kutubxonaga a’zo bo‘lish uchun ariza topshiryapman.',
    );
    await tester.pumpAndSettle();
    await tester.tap(find.text('Chop etishdan oldin ko‘rib chiqish'));
    await tester.pumpAndSettle();
    expect(find.text('Ko‘rib chiqish: 1 sahifa'), findsOneWidget);
    expect(completed, 0);
    await tester.tap(find.text('PDF ga eksport qilish'));
    await tester.pumpAndSettle();
    expect(find.textContaining('virtual hujjati saqlandi'), findsOneWidget);
    expect(completed, 1);
  });

  testWidgets('five expenses and two valid formulas are needed to finish', (
    tester,
  ) async {
    var completed = 0;
    await tester.pumpWidget(
      MaterialApp(
        theme: ThemeData(extensions: const [AppSemanticColors.light]),
        home: Scaffold(
          body: ComputerLiteracyPracticeWidget(
            activity: const ComputerLessonActivity(
              kind: 'spreadsheet',
              goal: 'Jami va o‘rtacha qiymatni toping.',
              instructions: ['Besh summa kiriting.', 'Formulalarni yozing.'],
              task:
                  'So‘mda besh xayoliy xarajat kiriting, jami va o‘rtacha xarajatni ko‘rsating.',
            ),
            uiLocale: 'uz',
            onCompleted: () => completed++,
            onReset: () {},
          ),
        ),
      ),
    );

    for (var index = 0; index < 5; index++) {
      await tester.enterText(
        find.byType(TextField).at(index),
        '${index + 1}000',
      );
    }
    await tester.enterText(find.byType(TextField).at(5), '=SUM(B2:B5)');
    await tester.pumpAndSettle();
    final sumButton = find.text('SUM ni hisoblash');
    expect(
      tester
          .widget<AppButton>(
            find
                .ancestor(of: sumButton, matching: find.byType(AppButton))
                .first,
          )
          .onPressed,
      isNull,
    );
    await tester.enterText(find.byType(TextField).at(5), '=SUM(B2:B6)');
    await tester.enterText(find.byType(TextField).at(6), '=AVERAGE(B2:B6)');
    await tester.pumpAndSettle();
    await tester.tap(sumButton);
    await tester.pumpAndSettle();
    expect(find.text('Jami: 15000 so‘m'), findsOneWidget);
    expect(completed, 0);
    final averageButton = find.text('AVERAGE ni hisoblash');
    await tester.ensureVisible(averageButton);
    await tester.pumpAndSettle();
    await tester.tap(averageButton);
    await tester.pumpAndSettle();
    expect(find.text('O‘rtacha: 3000 so‘m'), findsOneWidget);
    expect(completed, 1);
  });

  testWidgets('chart activity needs a category, filter, and title', (
    tester,
  ) async {
    var completed = 0;
    await tester.pumpWidget(
      MaterialApp(
        theme: ThemeData(extensions: const [AppSemanticColors.light]),
        home: Scaffold(
          body: ComputerLiteracyPracticeWidget(
            activity: const ComputerLessonActivity(
              kind: 'spreadsheet',
              goal: 'Saralash, filtr va diagramma qiling.',
              instructions: [
                'Eng katta qiymatni toping.',
                'Bozorni filtrlang.',
              ],
              task:
                  'Oy xarajatlarida eng kattasini toping, bozor kategoriyasini filtrlang va jami diagrammasini sarlavhalang.',
            ),
            uiLocale: 'uz',
            onCompleted: () => completed++,
            onReset: () {},
          ),
        ),
      ),
    );

    expect(
      tester
          .widget<DropdownButtonFormField<String>>(
            find.byType(DropdownButtonFormField<String>),
          )
          .initialValue,
      isNull,
    );
    await tester.enterText(find.byType(TextField).last, 'Xarajatlar');
    await tester.tap(find.text('Bozor kategoriyasini filtrladim'));
    await tester.pumpAndSettle();
    expect(completed, 0);
    final category = find.byType(DropdownButtonFormField<String>);
    await tester.ensureVisible(category);
    await tester.tap(category);
    await tester.pumpAndSettle();
    await tester.tap(find.text('Eng katta: Kitob').last);
    await tester.pumpAndSettle();
    await tester.tap(find.text('Ustunli diagramma yaratish'));
    await tester.pumpAndSettle();
    expect(completed, 0);
    await tester.tap(find.byType(DropdownButtonFormField<String>));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Eng katta: Bozor').last);
    await tester.pumpAndSettle();
    await tester.tap(find.text('Ustunli diagramma yaratish'));
    await tester.pumpAndSettle();
    expect(completed, 1);
  });

  testWidgets('wrong sharing roles cannot be submitted', (tester) async {
    var completed = 0;
    await tester.pumpWidget(
      MaterialApp(
        theme: ThemeData(extensions: const [AppSemanticColors.light]),
        home: Scaffold(
          body: ComputerLiteracyPracticeWidget(
            activity: const ComputerLessonActivity(
              kind: 'sharing',
              goal: 'Ruxsatlarni vazifaga moslang.',
              instructions: ['Oluvchilarni sozlang.'],
              task:
                  'Uch guruhdoshga tahrir, ustozga izoh bering, qolgan foydalanuvchilarni cheklang.',
            ),
            uiLocale: 'uz',
            onCompleted: () => completed++,
            onReset: () {},
          ),
        ),
      ),
    );

    final firstStudent = find.byKey(
      const ValueKey('computer_sharing_guruhdosh1'),
    );
    await tester.tap(firstStudent);
    await tester.pumpAndSettle();
    await tester.tap(find.text('Izoh · Commenter').last);
    await tester.pumpAndSettle();
    expect(completed, 0);
    for (final id in ['guruhdosh1', 'guruhdosh2', 'guruhdosh3']) {
      await tester.tap(find.byKey(ValueKey('computer_sharing_$id')));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Tahrir · Editor').last);
      await tester.pumpAndSettle();
    }
    await tester.tap(find.byKey(const ValueKey('computer_sharing_ustoz')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Izoh · Commenter').last);
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('computer_sharing_internet')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Yopiq · Restricted').last);
    await tester.pumpAndSettle();
    await tester.tap(find.text('Ruxsatlarni tekshirish'));
    await tester.pumpAndSettle();
    expect(completed, 1);
  });

  testWidgets('store apps, Windows updates, and uninstall use separate paths', (
    tester,
  ) async {
    var completed = 0;
    await tester.pumpWidget(
      MaterialApp(
        theme: ThemeData(extensions: const [AppSemanticColors.light]),
        home: Scaffold(
          body: ComputerLiteracyPracticeWidget(
            activity: const ComputerLessonActivity(
              kind: 'apps',
              goal: 'Yangilash va o‘chirish yo‘llarini farqlang.',
              instructions: [
                'Har vazifa uchun to‘g‘ri Settings bo‘limini tanlang.',
              ],
              task:
                  'Store ilovasini yangilash, Windowsni yangilash va o‘yinni o‘chirish yo‘lini moslang.',
            ),
            uiLocale: 'uz',
            onCompleted: () => completed++,
            onReset: () {},
          ),
        ),
      ),
    );

    await selectDecision(
      tester,
      'update_store',
      'Microsoft Store > Library / Kutubxona',
    );
    await selectDecision(tester, 'update_windows', 'Settings > Windows Update');
    await selectDecision(
      tester,
      'remove_app',
      'Settings > Apps > Installed apps',
    );
    await tester.tap(find.text('Yo‘llarni tekshirish'));
    await tester.pumpAndSettle();
    expect(completed, 1);
  });

  testWidgets('screenshot and print preview task checks private content', (
    tester,
  ) async {
    var completed = 0;
    await tester.pumpWidget(
      MaterialApp(
        theme: ThemeData(extensions: const [AppSemanticColors.light]),
        home: Scaffold(
          body: ComputerLiteracyPracticeWidget(
            activity: const ComputerLessonActivity(
              kind: 'apps',
              goal: 'Screenshot va chop etishdan oldin natijani tekshiring.',
              instructions: [
                'Kerakli qismini oling.',
                'Print previewni ko‘ring.',
              ],
              task:
                  'Xatolik ko‘rsatilgan oynaning faqat kerakli qismini suratga oling, hujjatga joylang va ikki sahifali print previewni tekshiring.',
            ),
            uiLocale: 'uz',
            onCompleted: () => completed++,
            onReset: () {},
          ),
        ),
      ),
    );

    await selectDecision(tester, 'screenshot_area', 'Faqat kerakli xato qismi');
    await selectDecision(
      tester,
      'screenshot_share',
      'Yordam so‘raladigan hujjat',
    );
    await selectDecision(
      tester,
      'print_preview',
      'Print preview / Предварительный просмотр',
    );
    await tester.tap(find.text('Amallarni tekshirish'));
    await tester.pumpAndSettle();
    expect(completed, 1);
  });

  testWidgets('browser tabs can be opened, revisited, and safely closed', (
    tester,
  ) async {
    var completed = 0;
    await tester.pumpWidget(
      MaterialApp(
        theme: ThemeData(extensions: const [AppSemanticColors.light]),
        home: Scaffold(
          body: ComputerLiteracyPracticeWidget(
            activity: const ComputerLessonActivity(
              kind: 'browser',
              goal: 'Tablar orasida o‘ting.',
              instructions: [
                'Ikki tab oching.',
                'Umumiy qurilmadan xavfsiz chiqing.',
              ],
              task:
                  'Bir tabda maktab sayti, ikkinchisida lug‘atni oching; birinchi tabga qayting va umumiy kompyuterda xavfsiz chiqing.',
            ),
            uiLocale: 'uz',
            onCompleted: () => completed++,
            onReset: () {},
          ),
        ),
      ),
    );

    await selectDecision(tester, 'tab_school', 'Maktab sayti');
    await selectDecision(tester, 'tab_dictionary', 'Lug‘at');
    await selectDecision(tester, 'tab_return', 'Maktab sayti');
    await selectDecision(tester, 'browser_sign_out', 'Hisobdan chiqish');
    await tester.tap(find.text('Brauzer ishini tekshirish'));
    await tester.pumpAndSettle();
    expect(completed, 1);
  });

  testWidgets('an unverified bank-like domain cannot be treated as official', (
    tester,
  ) async {
    var completed = 0;
    await tester.pumpWidget(
      MaterialApp(
        theme: ThemeData(extensions: const [AppSemanticColors.light]),
        home: Scaffold(
          body: ComputerLiteracyPracticeWidget(
            activity: const ComputerLessonActivity(
              kind: 'browser',
              goal: 'O‘xshash manzillarni tekshiring.',
              instructions: [
                'Shubhali domenni toping.',
                'Rasmiy manzilni alohida tasdiqlang.',
              ],
              task:
                  'mybank.uz va mybank-login-help.example manzillarini solishtirib, tasdiqlanmagan domenni belgilang.',
            ),
            uiLocale: 'uz',
            onCompleted: () => completed++,
            onReset: () {},
          ),
        ),
      ),
    );

    await selectDecision(tester, 'url_unverified', 'mybank-login-help.example');
    await selectDecision(
      tester,
      'url_verify',
      'Rasmiy manzildan mustaqil tasdiqlash',
    );
    await tester.tap(find.text('Manzilni tekshirish'));
    await tester.pumpAndSettle();
    expect(completed, 1);
  });

  testWidgets('disk, update, and printer issues require the safe next step', (
    tester,
  ) async {
    var completed = 0;
    await tester.pumpWidget(
      MaterialApp(
        theme: ThemeData(extensions: const [AppSemanticColors.light]),
        home: Scaffold(
          body: ComputerLiteracyPracticeWidget(
            activity: const ComputerLessonActivity(
              kind: 'troubleshooting',
              goal: 'Uch muammoni xavfsiz hal qiling.',
              instructions: [
                'Yangilanishni uzmang.',
                'Disk va printerni tekshiring.',
              ],
              task:
                  'Diskda joy kam, update 60% da, printer Offline. Birinchi xavfsiz amallarni tanlang.',
            ),
            uiLocale: 'uz',
            onCompleted: () => completed++,
            onReset: () {},
          ),
        ),
      ),
    );

    await selectDecision(
      tester,
      'update_wait',
      'Quvvatni ulangan holda kutish',
    );
    await selectDecision(
      tester,
      'disk_storage',
      'Settings > System > Storage bo‘limini ko‘rish',
    );
    await selectDecision(
      tester,
      'printer_offline',
      'Quvvat, ulanish va chop etish navbati',
    );
    await tester.tap(find.text('Uchala qadamni tekshirish'));
    await tester.pumpAndSettle();
    expect(completed, 1);
  });

  testWidgets('word task checks two sections and three table rows', (
    tester,
  ) async {
    var completed = 0;
    await tester.pumpWidget(
      MaterialApp(
        theme: ThemeData(extensions: const [AppSemanticColors.light]),
        home: Scaffold(
          body: ComputerLiteracyPracticeWidget(
            activity: const ComputerLessonActivity(
              kind: 'document',
              goal: 'E’lon uchun sarlavha va jadval tayyorlang.',
              instructions: ['Ikki bo‘lim va uch qator kiriting.'],
              task:
                  'Mahalla kitobxonlik kuni uchun sarlavha, ikki bo‘lim va uch qatorli jadval tayyorlang.',
            ),
            uiLocale: 'uz',
            onCompleted: () => completed++,
            onReset: () {},
          ),
        ),
      ),
    );

    await tester.enterText(
      find.byType(TextField).at(0),
      'Mahalla kitobxonlik kuni',
    );
    await tester.enterText(
      find.byType(TextField).at(1),
      'Birinchi bo‘lim\nIkkinchi bo‘lim\nVaqt: 10:00\nJoy: Kutubxona\nMas’ul: Dilnoza',
    );
    await tester.pumpAndSettle();
    await tester.tap(
      find.text('Bo‘lim sarlavhalariga Heading uslubini qo‘llash'),
    );
    await tester.tap(find.text('Uch qatorni jadvalga joylash'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Hujjatni ko‘rib saqlash'));
    await tester.pumpAndSettle();
    expect(completed, 1);
  });
}
