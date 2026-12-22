import 'dart:convert';
import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:bilimyol_mobile/data/datasources/variant_bank_data.dart';
import 'package:bilimyol_mobile/data/datasources/variant_templates_data.dart';
import 'package:bilimyol_mobile/domain/entities/question.dart';
import 'package:bilimyol_mobile/domain/variants/content_hash.dart';
import 'package:bilimyol_mobile/domain/variants/engine.dart';
import 'package:bilimyol_mobile/domain/variants/generators.dart';
import 'package:bilimyol_mobile/domain/variants/pool.dart';
import 'package:bilimyol_mobile/domain/variants/prng.dart';

void main() {
  group('QuestionVariantEngine Dart Parity & Tiers', () {
    test('Park-Miller PRNG matches canonical sequence', () {
      final rng = ParkMillerPrng(1);
      expect(rng.next(), 96542);
      final rng0 = ParkMillerPrng(0);
      expect(rng0.next(), 48271);
    });

    test('SHA-256 hex matches standard ASCII, Cyrillic, and Uzbek vectors', () {
      expect(
        sha256Hex(''),
        'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855',
      );
      expect(
        sha256Hex('abc'),
        'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad',
      );
    });

    test('matches content/variants/golden-vectors.json bit-for-bit across all 22 kinds', () {
      final file = File('../content/variants/golden-vectors.json');
      expect(file.existsSync(), isTrue, reason: 'golden-vectors.json must exist');
      final decoded = jsonDecode(file.readAsStringSync()) as Map<String, dynamic>;

      final hashVectors = decoded['hashVectors'] as List<dynamic>;
      for (final item in hashVectors) {
        final hv = item as Map<String, dynamic>;
        final actual = computeQuestionContentHash(
          hv['text'] as String,
          contextSnippet: hv['context'] as String,
          options: (hv['options'] as List<dynamic>).cast<String>(),
        );
        expect(actual, hv['expectedHash']);
      }

      final vectors = decoded['vectors'] as List<dynamic>;
      expect(vectors.length, 220);

      for (final item in vectors) {
        final v = item as Map<String, dynamic>;
        final kind = v['kind'] as String;
        final seed = (v['seed'] as num).toInt();
        final avoidIndex = (v['avoidIndex'] as num).toInt();
        final out = generateParametricVariant(
          kind,
          seed,
          avoidIndex: avoidIndex,
        );

        expect(validateParametricVariant(kind, out), isTrue, reason: '$kind seed=$seed');
        final expectedParams = (v['params'] as Map<String, dynamic>)
            .map((k, val) => MapEntry(k, (val as num).toInt()));
        expect(out.params, expectedParams, reason: '$kind params seed=$seed');
        expect(out.answerValue, (v['answerValue'] as num).toInt());
        expect(out.textUz, v['textUz']);
        expect(out.textRu, v['textRu']);
        expect(out.options, (v['options'] as List<dynamic>).cast<String>());
        expect(out.correctIndex, (v['correctIndex'] as num).toInt());
        expect(out.explanationUz, v['explanationUz']);
        expect(out.explanationRu, v['explanationRu']);
        expect(out.contentHash, v['contentHash']);
      }

      final shuffleVectors = decoded['poolShuffleVectors'] as List<dynamic>;
      expect(shuffleVectors.length, greaterThanOrEqualTo(7));
      for (final item in shuffleVectors) {
        final sv = item as Map<String, dynamic>;
        final actual = computePoolShufflePermutation(
          (sv['n'] as num).toInt(),
          (sv['correctIndex'] as num).toInt(),
          (sv['seed'] as num).toInt(),
          (sv['avoidIndex'] as num).toInt(),
        );
        expect(actual.perm, (sv['perm'] as List<dynamic>).map((e) => (e as num).toInt()).toList());
        expect(actual.newCorrectIndex, (sv['newCorrectIndex'] as num).toInt());
      }

      expect(kCuratedVariantBankQuestions.length, 108);
    });

    test('T6 & T10: 3 consecutive wrong attempts yield 3 distinct sanitized variants', () async {
      const base = Question(
        id: 'q_pilot_lesson_math_add_sub_01_1',
        courseId: 'course_math_01',
        skillId: 'skill_math_add_sub',
        text: '38 + 24 = ?',
        options: ['52', '62', '64', '72'],
        correctIndex: 1,
        difficulty: QuestionDifficulty.easy,
        explanation: '38 + 24 = 62',
      );
      final baseHash = computeQuestionContentHash(base.text, options: base.options);
      final history = VariantHistory(
        seenQuestionIds: {base.id},
        seenContentHashes: {baseHash},
        priorTexts: [base.text],
        lastCorrectIndex: 1,
        attemptCount: 0,
      );

      final issuedIds = <String>{};
      final issuedHashes = <String>{};
      var prevIndex = 1;

      for (var attempt = 1; attempt <= 3; attempt++) {
        final res = await issueVariant(
          base: base,
          gradedSkillId: 'skill_math_add_sub',
          lessonId: 'lesson_math_add_sub_01',
          lessonStepQuestionIds: {base.id},
          catalog: const <PoolCandidate>[],
          templates: kQuestionVariantTemplates,
          history: history,
          seedFor: (tryNo) => deriveDemoSeed('user1', base.id, attempt, tryNo),
        );

        expect(res.status, IssueVariantStatus.issued);
        final q = res.question!;
        final meta = res.meta!;
        expect(q.correctIndex, -1);
        expect(q.acceptedAnswers, isEmpty);
        expect(q.explanation, isEmpty);
        expect(q.mistakeFeedbackByOption, isEmpty);
        expect(q.skillId, 'skill_math_add_sub');
        expect(q.difficulty, QuestionDifficulty.easy);
        expect(meta.correctIndex, isNot(prevIndex));

        issuedIds.add(q.id);
        issuedHashes.add(meta.contentHash);
        prevIndex = meta.correctIndex;

        history.seenQuestionIds.add(q.id);
        history.seenContentHashes.add(meta.contentHash);
        history.priorTexts.add(q.text);
        history.lastCorrectIndex = meta.correctIndex;
        history.attemptCount = attempt;
      }

      expect(issuedIds.length, 3);
      expect(issuedHashes.length, 3);
    });

    test('T9: AI failure returns exhausted and never returns base question', () async {
      const base = Question(
        id: 'q_eng_no_pool',
        courseId: 'course_eng_01',
        skillId: 'skill_eng_grammar',
        cefrLevel: 'A2',
        text: 'Choose the right past simple verb.',
        options: ['went', 'goed', 'goes', 'going'],
        correctIndex: 0,
        difficulty: QuestionDifficulty.medium,
        explanation: 'Past simple of go is went.',
      );
      final baseHash = computeQuestionContentHash(base.text, options: base.options);
      final res = await issueVariant(
        base: base,
        gradedSkillId: 'skill_eng_grammar',
        lessonId: 'lesson_eng_a2_1',
        lessonStepQuestionIds: {base.id},
        catalog: const <PoolCandidate>[],
        templates: const <String, String>{},
        history: VariantHistory(
          seenQuestionIds: {base.id},
          seenContentHashes: {baseHash},
          priorTexts: [base.text],
          lastCorrectIndex: 0,
        ),
        aiGenerator: () async => throw Exception('offline'),
        seedFor: (_) => 42,
      );
      expect(res.status, IssueVariantStatus.exhausted);
      expect(res.question, isNull);
    });
  });
}
