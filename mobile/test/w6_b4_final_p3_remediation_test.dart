import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import 'package:bilimyol_mobile/app/providers.dart';
import 'package:bilimyol_mobile/core/l10n/app_strings.dart';
import 'package:bilimyol_mobile/core/storage/local_storage_service.dart';
import 'package:bilimyol_mobile/core/theme/app_theme.dart';
import 'package:bilimyol_mobile/core/widgets/app_button.dart';
import 'package:bilimyol_mobile/core/widgets/bilim_yol_logo.dart';
import 'package:bilimyol_mobile/data/repositories/supabase_auth_repository.dart';
import 'package:bilimyol_mobile/features/auth/register_screen.dart';
import 'package:bilimyol_mobile/features/auth/reset_password_screen.dart';
import 'package:bilimyol_mobile/features/dashboard/dashboard_screen.dart';

class _WeakPasswordAuthRepository extends SupabaseAuthRepository {
  _WeakPasswordAuthRepository() : super(storage: LocalStorageService());

  @override
  bool get isClientAvailable => true;

  @override
  bool get hasRemoteConfiguration => true;

  @override
  Future<void> completePasswordRecoveryAndSignOut(String newPassword) async {
    throw const AuthException('Password is too weak', code: 'weak_password');
  }
}

Widget _wrap(Widget child, {List<Override> overrides = const []}) {
  return ProviderScope(
    overrides: overrides,
    child: MaterialApp(
      theme: AppTheme.light,
      locale: const Locale('uz'),
      home: child,
    ),
  );
}

void main() {
  group('FIX-P3-04: Mobile password policy parity, logo book emblem & subject chip', () {
    testWidgets('RegisterScreen rejects 7-char passwords to match 8-char policy', (tester) async {
      await tester.binding.setSurfaceSize(const Size(390, 844));
      addTearDown(() => tester.binding.setSurfaceSize(null));

      await tester.pumpWidget(_wrap(const RegisterScreen()));
      await tester.pumpAndSettle();

      final fields = find.byType(TextField);
      await tester.enterText(fields.at(0), 'Ali');
      await tester.enterText(fields.at(2), 'ali@example.test');
      await tester.enterText(fields.at(3), 'abc1234');
      await tester.enterText(fields.at(4), 'abc1234');

      final submit = find.byType(AppButton).first;
      await tester.ensureVisible(submit);
      await tester.tap(submit);
      await tester.pumpAndSettle();

      expect(find.text(AppStrings.uz.shortPassword8Error), findsOneWidget);
    });

    testWidgets('ResetPasswordScreen also enforces the aligned 8-char password minimum', (tester) async {
      await tester.pumpWidget(_wrap(const ResetPasswordScreen()));
      await tester.pumpAndSettle();

      final fields = find.byType(TextFormField);
      await tester.enterText(fields.at(0), 'abc1234');
      await tester.enterText(fields.at(1), 'abc1234');
      await tester.tap(find.text(AppStrings.uz.savePasswordAction));
      await tester.pumpAndSettle();

      expect(find.text(AppStrings.uz.shortPassword8Error), findsOneWidget);
    });

    testWidgets('BilimYolLogo renders custom open-book emblem instead of generic explore icon', (tester) async {
      await tester.pumpWidget(_wrap(const Scaffold(body: Center(child: BilimYolLogo(size: 36)))));
      await tester.pumpAndSettle();

      expect(find.byIcon(Icons.explore_rounded), findsNothing);
      expect(find.byKey(const ValueKey('bilimyol_book_emblem')), findsOneWidget);
    });

    testWidgets('DashboardScreen displays a visible subject switcher chip next to swap_horiz_rounded', (tester) async {
      await tester.binding.setSurfaceSize(const Size(390, 844));
      addTearDown(() => tester.binding.setSurfaceSize(null));

      await tester.pumpWidget(_wrap(const DashboardScreen()));
      await tester.pump(const Duration(milliseconds: 500));

      final chip = find.byKey(const ValueKey('dashboard_subject_switch_chip'));
      expect(chip, findsOneWidget);
      expect(
        find.descendant(of: chip, matching: find.byIcon(Icons.swap_horiz_rounded)),
        findsOneWidget,
      );
      expect(
        find.descendant(of: chip, matching: find.byType(Text)),
        findsOneWidget,
      );
    });
  });

  group('FIX-P3-05: ResetPasswordScreen AuthException mapping', () {
    testWidgets('surfaces localized authErrorMessage for weak_password AuthException instead of swallowing it', (tester) async {
      final repo = _WeakPasswordAuthRepository();
      await tester.pumpWidget(
        _wrap(
          const ResetPasswordScreen(),
          overrides: [authRepositoryProvider.overrideWithValue(repo)],
        ),
      );
      await tester.pumpAndSettle();

      final fields = find.byType(TextFormField);
      await tester.enterText(fields.at(0), 'weakpass1');
      await tester.enterText(fields.at(1), 'weakpass1');
      await tester.tap(find.text(AppStrings.uz.savePasswordAction));
      await tester.pumpAndSettle();

      expect(
        find.text('Kuchliroq parol tanlang: harflar, raqamlar va belgilar qo‘shing.'),
        findsOneWidget,
      );
      expect(find.text(AppStrings.uz.resetSaveFailedError), findsNothing);
    });
  });
}
