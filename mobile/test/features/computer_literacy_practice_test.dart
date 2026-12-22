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
      goal: 'Hujjat tayyorlaş qadamlarini tartiblang.',
      instructions: const ['Tartibni tanlang.', 'Javobni tekshiring.'],
      task: 'Maktab uçun hujjat tayyorlang.',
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
      find.text('Dastur oçiş → matn yoziş → faylni saqlaş'),
      findsOneWidget,
    );
    expect(completed, 0);
    await tester.tap(find.text('Dastur oçiş → matn yoziş → faylni saqlaş'));
    await tester.pump();
    expect(completed, 0);
    await tester.tap(find.text('Tartibni tekşiriş'));
    await tester.pump();
    expect(completed, 1);

    await tester.tap(find.text('Maşqni qayta boşlaş'));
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
        'Yaratiş amalini bajaring.',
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
    final createFolderButton = find.text('Papka yaratiş');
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
        goal: 'Siçqonça bilan boşqaring.',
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
    await tester.tap(find.text('Ctrl+A tanlaş'));
    await tester.pumpAndSettle();
    expect(
      tester.widget<TextField>(input).controller!.selection,
      const TextSelection(baseOffset: 0, extentOffset: 11),
    );
    expect(find.textContaining('Matn töliq belgilandi.'), findsOneWidget);
    expect(completed, 0);

    await tester.tap(find.text('Alt+Tab oynani almaştiriş'));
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
                goal: 'Backspace va Delete farqini köring.',
                instructions: ['Kursorni belgilar orasiga qöying.'],
                task: 'Sinov uçun kursor bilan belgilarni öçiring.',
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
          'Böş joy qöşiş, katta harf yoziş, keyingi maydonga ötiş va kursorni siljitiş amallarini bajaring.',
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
        goal: 'Takroriy sözni tuzating va nusxalang.',
        instructions: ['Xatoni toping, öçiring va jumlani nusxalang.'],
        task:
            '“Bugun dars dars boşlandi” jumlasidagi takrorni tuzating va töğri jumlani pastga nusxalang.',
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
      await tester.enterText(first, 'Bugun dars boşlandi');
      await tester.pumpAndSettle();
      expect(completed, 0);
      await tester.enterText(first, 'Bugun dars dars boşlandi');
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
        'Bugun dars boşlandi',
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
        'Bugun dars boşlandi',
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
              task: 'Dastur uçun işonçli manbani tanlang.',
            ),
            uiLocale: 'uz',
            onCompleted: () => completed++,
            onReset: () {},
          ),
        ),
      ),
    );

    final submit = find.text('Manbani tekşiriş');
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
                  'Ariza tayyorlaş, xarajatni hisoblaş va sayt qidiriş uçun mos ilovani tanlang.',
            ),
            uiLocale: 'uz',
            onCompleted: () => completed++,
            onReset: () {},
          ),
        ),
      ),
    );

    expect(find.text('Maktabga ariza yoziş'), findsOneWidget);
    await selectDecision(tester, 'app_writer', 'Matn muharriri');
    await selectDecision(tester, 'app_budget', 'Elektron jadval');
    expect(completed, 0);
    await selectDecision(tester, 'app_search', 'Veb-brauzer');
    await tester.tap(find.text('Tanlovlarni tekşiriş'));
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
                goal: 'Qurilmalarni vazifasiga köra guruhlang.',
                instructions: ['Har bir qurilmani tasniflang.'],
                task:
                    'Klaviatura, mikrofon, monitor, printer, karnay va sensorli ekranni vazifasiga köra guruhlang.',
              ),
              uiLocale: 'uz',
              onCompleted: () => completed++,
              onReset: () {},
            ),
          ),
        ),
      );

      const decisions = [
        ('device_keyboard', 'Kiritiş'),
        ('device_microphone', 'Kiritiş'),
        ('device_monitor', 'Çiqariş'),
        ('device_printer', 'Çiqariş'),
        ('device_speaker', 'Çiqariş'),
        ('device_touchscreen', 'Ikkalasi'),
      ];
      for (final (id, answer) in decisions) {
        await selectDecision(tester, id, answer);
      }
      expect(completed, 0);
      await tester.tap(find.text('Guruhlarni tekşiriş'));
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
      find.text('Javobni yuborişdan oldin nimani tasdiqlaysiz?'),
      findsOneWidget,
    );
    await selectDecision(tester, 'file_upload', 'Töğri kurs va fayl nomi');
    expect(completed, 0);
    await tester.tap(find.text('Fayl yönalişini tekşiriş'));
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
              instructions: ['Barça qurilmalarni soliştiring.'],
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

    expect(find.textContaining('Monitor yondi, tasvir yöq'), findsNothing);
    await selectDecision(
      tester,
      'network_scope',
      'Router Internet çiroği va provayderdagi holat',
    );
    await tester.tap(find.text('Xavfsiz qadamni tekşiriş'));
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
                    'Maktab loyihasini uç guruhdoşga tahrirlaş, ustozga izoh qoldiriş, qolgan internet foydalanuvçilariga esa yopiq holda ulaşing.',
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
      await tester.tap(find.text('Ruxsatlarni tekşiriş'));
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
              goal: 'Beş slaydli reja tuzing.',
              instructions: ['Har slaydga bitta asosiy fikr yozing.'],
              task: 'Navröz uçun 5 slaydli reja tuzing.',
            ),
            uiLocale: 'uz',
            onCompleted: () => completed++,
            onReset: () {},
          ),
        ),
      ),
    );

    await tester.enterText(find.byType(TextField).first, 'Navröz');
    await tester.enterText(
      find.byType(TextField).last,
      'Kiriş\nAn’ana\nTayyorgarlik\nReja',
    );
    await tester.tap(find.text('Beş slaydli rejani saqlaş'));
    await tester.pumpAndSettle();
    expect(completed, 0);
    await tester.enterText(
      find.byType(TextField).last,
      'Kiriş\nAn’ana\nTayyorgarlik\nReja\nXulosa',
    );
    await tester.pumpAndSettle();
    await tester.tap(find.text('Beş slaydli rejani saqlaş'));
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
              task: 'Bir sahifalik arizani öqib, PDF ga eksport qiling.',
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
      'Kutubxonaga a’zo böliş arizasi',
    );
    await tester.enterText(
      find.byType(TextField).at(1),
      'Men kutubxonaga a’zo böliş uçun ariza topşiryapman.',
    );
    await tester.pumpAndSettle();
    await tester.tap(find.text('Çop etişdan oldin körib çiqiş'));
    await tester.pumpAndSettle();
    expect(find.text('Körib çiqiş: 1 sahifa'), findsOneWidget);
    expect(completed, 0);
    await tester.tap(find.text('PDF ga eksport qiliş'));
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
              goal: 'Jami va örtaça qiymatni toping.',
              instructions: ['Beş summa kiriting.', 'Formulalarni yozing.'],
              task:
                  'Sömda beş xayoliy xarajat kiriting, jami va örtaça xarajatni körsating.',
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
    final sumButton = find.text('SUM ni hisoblaş');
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
    expect(find.text('Jami: 15000 söm'), findsOneWidget);
    expect(completed, 0);
    final averageButton = find.text('AVERAGE ni hisoblaş');
    await tester.ensureVisible(averageButton);
    await tester.pumpAndSettle();
    await tester.tap(averageButton);
    await tester.pumpAndSettle();
    expect(find.text('Örtaça: 3000 söm'), findsOneWidget);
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
    await tester.tap(find.text('Ustunli diagramma yaratiş'));
    await tester.pumpAndSettle();
    expect(completed, 0);
    await tester.tap(find.byType(DropdownButtonFormField<String>));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Eng katta: Bozor').last);
    await tester.pumpAndSettle();
    await tester.tap(find.text('Ustunli diagramma yaratiş'));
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
                  'Uç guruhdoşga tahrir, ustozga izoh bering, qolgan foydalanuvçilarni çeklang.',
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
    await tester.tap(find.text('Ruxsatlarni tekşiriş'));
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
              goal: 'Yangilaş va öçiriş yöllarini farqlang.',
              instructions: [
                'Har vazifa uçun töğri Settings bölimini tanlang.',
              ],
              task:
                  'Store ilovasini yangilaş, Windowsni yangilaş va öyinni öçiriş yölini moslang.',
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
    await tester.tap(find.text('Yöllarni tekşiriş'));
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
                'Print previewni köring.',
              ],
              task:
                  'Xatolik körsatilgan oynaning faqat kerakli qismini suratga oling, hujjatga joylang va ikki sahifali print previewni tekşiring.',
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
      'Yordam söraladigan hujjat',
    );
    await selectDecision(
      tester,
      'print_preview',
      'Print preview / Предварительный просмотр',
    );
    await tester.tap(find.text('Amallarni tekşiriş'));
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
              goal: 'Tablar orasida öting.',
              instructions: [
                'Ikki tab oçing.',
                'Umumiy qurilmadan xavfsiz chiqing.',
              ],
              task:
                  'Bir tabda maktab sayti, ikkinçisida luğatni oçing; birinçi tabga qayting va umumiy kompyuterda xavfsiz çiqing.',
            ),
            uiLocale: 'uz',
            onCompleted: () => completed++,
            onReset: () {},
          ),
        ),
      ),
    );

    await selectDecision(tester, 'tab_school', 'Maktab sayti');
    await selectDecision(tester, 'tab_dictionary', 'Luğat');
    await selectDecision(tester, 'tab_return', 'Maktab sayti');
    await selectDecision(tester, 'browser_sign_out', 'Hisobdan çiqiş');
    await tester.tap(find.text('Brauzer işini tekşiriş'));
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
              goal: 'Öxşaş manzillarni tekşiring.',
              instructions: [
                'Şubhali domenni toping.',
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
      'Rasmiy manzildan mustaqil tasdiqlaş',
    );
    await tester.tap(find.text('Manzilni tekşiriş'));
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
              goal: 'Uç muammoni xavfsiz hal qiling.',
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
      'Quvvatni ulangan holda kutiş',
    );
    await selectDecision(
      tester,
      'disk_storage',
      'Settings > System > Storage bölimini köriş',
    );
    await selectDecision(
      tester,
      'printer_offline',
      'Quvvat, ulaniş va çop etiş navbati',
    );
    await tester.tap(find.text('Uçala qadamni tekşiriş'));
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
              goal: 'E’lon uçun sarlavha va jadval tayyorlang.',
              instructions: ['Ikki bölim va uç qator kiriting.'],
              task:
                  'Mahalla kitobxonlik kuni uçun sarlavha, ikki bölim va uç qatorli jadval tayyorlang.',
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
      'Birinçi bölim\nIkkinçi bölim\nVaqt: 10:00\nJoy: Kutubxona\nMas’ul: Dilnoza',
    );
    await tester.pumpAndSettle();
    await tester.tap(
      find.text('Bölim sarlavhalariga Heading uslubini qöllaş'),
    );
    await tester.tap(find.text('Uç qatorni jadvalga joylaş'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Hujjatni körib saqlaş'));
    await tester.pumpAndSettle();
    expect(completed, 1);
  });
}
