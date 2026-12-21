import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:bilimyol_mobile/core/media/turkish_media_source.dart';
import 'package:bilimyol_mobile/core/theme/app_theme.dart';
import 'package:bilimyol_mobile/data/datasources/turkish_curriculum.dart';
import 'package:bilimyol_mobile/data/repositories/in_memory_course_repository.dart';
import 'package:bilimyol_mobile/data/repositories/in_memory_learner_repository.dart';
import 'package:bilimyol_mobile/data/repositories/in_memory_lesson_repository.dart';
import 'package:bilimyol_mobile/data/services/demo_ai_tutor_service.dart';
import 'package:bilimyol_mobile/data/services/i_ai_tutor_service.dart';
import 'package:bilimyol_mobile/domain/assessment/tys_scoring.dart';
import 'package:bilimyol_mobile/domain/entities/course.dart';
import 'package:bilimyol_mobile/domain/entities/learning_path_node.dart';
import 'package:bilimyol_mobile/domain/entities/lesson.dart';
import 'package:bilimyol_mobile/domain/entities/question.dart';
import 'package:bilimyol_mobile/domain/personalization/route_engine.dart';
import 'package:bilimyol_mobile/domain/personalization/skill_scoring_engine.dart';
import 'package:bilimyol_mobile/domain/usecases/submit_placement_test_use_case.dart';
import 'package:bilimyol_mobile/features/lesson/turkish_experience_widgets.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  setUp(() => SharedPreferences.setMockInitialValues({}));

  test('turkish curriculum exposes 27 modules, 6 skills, 189 lessons, 36 placement items, and 144+ flashcards', () async {
    expect(turkishCourse.id, turkishCourseId);
    expect(turkishCourse.subject, SubjectType.turkish);
    expect(turkishSkills, hasLength(6));
    expect(turkishLessons, hasLength(189));
    expect(turkishTeachingLessonIds.length, greaterThanOrEqualTo(36));
    expect(turkishRoadmapNodes, hasLength(turkishLessons.length));
    expect(
      turkishRoadmapNodes.map((n) => n.moduleId).whereType<String>().toSet(),
      hasLength(27),
    );
    expect(turkishPlacementQuestions, hasLength(36));
    for (final level in ['A1', 'A2', 'B1', 'B2', 'C1', 'C2']) {
      expect(
        turkishPlacementQuestions.where((q) => q.cefrLevel == level),
        hasLength(6),
        reason: 'CEFR $level placement items',
      );
    }
    for (final skill in turkishSkills) {
      expect(
        turkishPlacementQuestions.where((q) => q.skillId == skill.id),
        hasLength(6),
        reason: 'Skill ${skill.id} placement items',
      );
    }
    expect(turkishAllFlashcards.length, greaterThanOrEqualTo(144));

    final courseRepo = InMemoryCourseRepository();
    final lessonRepo = InMemoryLessonRepository();
    final allCourses = await courseRepo.getAllCourses();
    expect(allCourses.any((c) => c.id == turkishCourseId), isTrue);
    expect(allCourses.any((c) => c.id == 'course_math_01'), isTrue);
    expect(allCourses.any((c) => c.id == 'course_eng_01'), isTrue);
    expect(allCourses.any((c) => c.id == 'course_physics_01'), isTrue);

    for (final lessonId in turkishTeachingLessonIds) {
      final lesson = await lessonRepo.getLessonById(lessonId);
      expect(lesson, isNotNull, reason: lessonId);
      expect(lesson!.steps.length, greaterThanOrEqualTo(11), reason: lessonId);
      expect(
        lesson.steps.any((s) => (s.turkishCarousel?.length ?? 0) >= 4),
        isTrue,
        reason: '$lessonId missing carousel',
      );
      expect(
        lesson.steps.any((s) => (s.turkishGrammarLab?.chain.isNotEmpty ?? false)),
        isTrue,
        reason: '$lessonId missing grammar lab',
      );
      expect(
        lesson.steps.any((s) => (s.turkishSpeaking?.roleplayPromptTr.isNotEmpty ?? false)),
        isTrue,
        reason: '$lessonId missing speaking studio',
      );
      expect(
        lesson.steps.any((s) => (s.flashcards?.length ?? 0) >= 4),
        isTrue,
        reason: '$lessonId missing flashcards',
      );
    }

    // Full 180-min TYS Mock structure & editorial metadata (all 3 mocks)
    for (final mockId in [
      'lesson_tr_tys_99',
      'lesson_tr_tys_mock_02',
      'lesson_tr_tys_mock_03',
    ]) {
      final tysMock = turkishLessons[mockId];
      expect(tysMock, isNotNull, reason: mockId);
      expect(tysMock!.estimatedMinutes, 180, reason: mockId);
      expect(tysMock.isTysMockExam, isTrue, reason: mockId);
      expect(isTurkishTysMock(tysMock), isTrue, reason: mockId);

      final mockQs = tysMock.steps
          .map((s) => s.interactiveQuestion)
          .whereType<Question>()
          .toList();
      expect(
        mockQs.where((q) => q.skillDomain == 'reading'),
        hasLength(40),
        reason: mockId,
      );
      expect(
        mockQs.where((q) => q.skillDomain == 'listening'),
        hasLength(30),
        reason: mockId,
      );
      final writingQs = mockQs
          .where((q) => q.skillDomain == 'writing')
          .toList();
      expect(writingQs, hasLength(2), reason: mockId);
      expect(writingQs[0].minWords, 125, reason: mockId);
      expect(writingQs[1].minWords, 200, reason: mockId);
      expect(
        mockQs.where((q) => q.skillDomain == 'speaking'),
        hasLength(8),
        reason: mockId,
      );
    }
    expect(isTurkishTysMock(turkishLessons['lesson_tr_a1_01']), isFalse);
    expect(isTurkishTysMock(turkishLessons['lesson_tr_a1_99']), isFalse);

    // Bundled vs remote streaming media source routing
    final bundledMedia = resolveTurkishMediaSource(
      '/lesson-media/turkish/audio_tr_a1_01.mp3',
    );
    expect(bundledMedia, isNotNull);
    expect(bundledMedia!.isRemote, isFalse);
    expect(
      bundledMedia.assetPath,
      'assets/lesson_media/turkish/audio_tr_a1_01.mp3',
    );
    final remoteMedia = resolveTurkishMediaSource(
      '/lesson-media/turkish/audio_tr_a1_07_vocab.mp3',
    );
    expect(remoteMedia, isNotNull);
    expect(remoteMedia!.isRemote, isTrue);
    expect(
      remoteMedia.remoteUrl,
      'https://bilimyol.uz/lesson-media/turkish/audio_tr_a1_07_vocab.mp3',
    );

    for (final lesson in turkishLessons.values) {
      expect(lesson.turkishEditorial, isNotNull, reason: lesson.id);
      expect(lesson.turkishEditorial!.aiQaStatus, 'passed', reason: lesson.id);
      expect(
        lesson.turkishEditorial!.humanReviewStatus,
        'pending',
        reason: lesson.id,
      );
    }

    // A1.2 pilot parity (tr_a1_b: lessons 07–14, 17 steps, 180 vocab, 64 flashcards, remote routing)
    const pilotIds = [
      'lesson_tr_a1_07',
      'lesson_tr_a1_08',
      'lesson_tr_a1_09',
      'lesson_tr_a1_10',
      'lesson_tr_a1_11',
      'lesson_tr_a1_12',
      'lesson_tr_a1_13',
      'lesson_tr_a1_14',
    ];
    const expectedVocab = [23, 23, 23, 23, 22, 22, 22, 22];
    var pilotVocabTotal = 0;
    var pilotFcTotal = 0;
    for (var i = 0; i < pilotIds.length; i++) {
      final id = pilotIds[i];
      final lesson = turkishLessons[id];
      expect(lesson, isNotNull, reason: id);
      expect(lesson!.steps, hasLength(17), reason: id);
      final vocabStep = lesson.steps.firstWhere(
        (s) => s.id == '${id}_s09b_vocab_bank',
      );
      expect(vocabStep.turkishVocabBank, isNotNull, reason: id);
      expect(
        vocabStep.turkishVocabBank!.items,
        hasLength(expectedVocab[i]),
        reason: id,
      );
      final fcStep = lesson.steps.firstWhere(
        (s) => s.id == '${id}_s09_remember',
      );
      expect(fcStep.flashcards, hasLength(8), reason: id);
      pilotVocabTotal += vocabStep.turkishVocabBank!.items.length;
      pilotFcTotal += fcStep.flashcards!.length;
    }
    expect(pilotVocabTotal, 180);
    expect(pilotFcTotal, 64);

    final a1TeachingNodes = turkishRoadmapNodes
        .where((n) => n.id.startsWith('node_tr_a1_') && n.id != 'node_tr_a1_99')
        .toList();
    final a1ExitNode = turkishRoadmapNodes.firstWhere(
      (n) => n.id == 'node_tr_a1_99',
    );
    expect(a1ExitNode.prerequisites, [a1TeachingNodes.last.id]);

    for (final remotePath in [
      '/lesson-media/turkish/audio_tr_a1_07.mp3',
      '/lesson-media/turkish/fc_tr_a1_07_1.mp3',
      '/lesson-media/turkish/audio_tr_a1_07_vocab.mp3',
    ]) {
      final resolved = resolveTurkishMediaSource(remotePath);
      expect(resolved, isNotNull, reason: remotePath);
      expect(resolved!.isRemote, isTrue, reason: remotePath);
      expect(
        resolved.remoteUrl,
        'https://bilimyol.uz$remotePath',
        reason: remotePath,
      );
    }
    final bundledScene = resolveTurkishMediaSource(
      '/lesson-media/turkish/scene_hospital_clinic.png',
    );
    expect(bundledScene, isNotNull);
    expect(bundledScene!.isRemote, isFalse);
  });

  test('Turkish İ/i and I/ı normalization, CEFR placement isolation, and Demo AI Speaking Partner work cleanly', () async {
    expect(
      normalizeTurkishTextAnswer("İstanbul'da çalışıyorum!"),
      "istanbul'da çalışıyorum",
    );
    expect(normalizeTurkishTextAnswer('Iğdır'), 'ığdır');

    final courseRepo = InMemoryCourseRepository();
    final learnerRepo = InMemoryLearnerRepository();
    final useCase = SubmitPlacementTestUseCase(courseRepo, learnerRepo);
    expect(turkishPlacementQuestions, hasLength(36));
    final subs = turkishPlacementQuestions
        .map(
          (q) => QuestionAnswerSubmission(
            questionId: q.id,
            selectedIndex: q.correctIndex,
            isCorrect: true,
            timeSpentSeconds: 8,
          ),
        )
        .toList();

    final result = await useCase.execute(turkishCourseId, subs);
    expect(result.cefrLevel, 'C2');
    expect(
      SkillScoringEngine.computeTurkishPlacementCefr(
        turkishPlacementQuestions,
        subs,
      ),
      'C2',
    );

    final profile = await learnerRepo.getProfile();
    expect(profile.scoresByCourse[turkishCourseId], isNull);
    expect(profile.placementCefrByCourse[turkishCourseId], 'C2');

    // Failing the real C2 placement items (all A1–C1 right, C2 wrong) yields C1 (not C2)
    final c2FailSubs = turkishPlacementQuestions
        .map(
          (q) => QuestionAnswerSubmission(
            questionId: q.id,
            selectedIndex: q.cefrLevel == 'C2'
                ? (q.correctIndex + 1) % q.options.length
                : q.correctIndex,
            isCorrect: q.cefrLevel != 'C2',
            timeSpentSeconds: 8,
          ),
        )
        .toList();
    final c2FailCefr = SkillScoringEngine.computeTurkishPlacementCefr(
      turkishPlacementQuestions,
      c2FailSubs,
    );
    expect(c2FailCefr, 'C1');
    expect(c2FailCefr, isNot('C2'));

    final adapted = RouteEngine.adaptRoadmap(
      courseId: turkishCourseId,
      baseNodes: turkishRoadmapNodes,
      skillScores: const {},
      completedNodeIds: const [],
      completedReinforcementIds: const [],
      placementCefrTier: 'B2',
    );
    final b2Entry = adapted.nodes.firstWhere((n) => n.id == 'node_tr_b2_01');
    expect(b2Entry.status, NodeStatus.available);
    expect(adapted.activeNodeId, 'node_tr_b2_01');

    final adaptedC2 = RouteEngine.adaptRoadmap(
      courseId: turkishCourseId,
      baseNodes: turkishRoadmapNodes,
      skillScores: const {},
      completedNodeIds: const [],
      completedReinforcementIds: const [],
      placementCefrTier: 'C2',
    );
    expect(adaptedC2.activeNodeId, 'node_tr_c2_01');
    expect(
      adaptedC2.nodes.firstWhere((n) => n.id == 'node_tr_c2_01').status,
      NodeStatus.available,
    );

    final tutor = DemoAITutorService();
    final reply = await tutor.askTutor(
      const AskTutorRequest(
        message: 'Merhaba, İstanbulde yaşıyorum',
        courseId: turkishCourseId,
        language: 'uz',
      ),
    );
    expect(reply.answer, contains('1)'));
    expect(reply.answer, contains('5)'));
  });

  for (final brightness in [Brightness.light, Brightness.dark]) {
    testWidgets(
      'Turkish interactive widgets render cleanly at 360x800 in ${brightness.name} mode with zero overflow',
      (tester) async {
        tester.view.physicalSize = const Size(360, 800);
        tester.view.devicePixelRatio = 1.0;
        addTearDown(tester.view.resetPhysicalSize);
        addTearDown(tester.view.resetDevicePixelRatio);

        final lesson = turkishLessons['lesson_tr_a1_01']!;
        final carousel = lesson.steps
            .firstWhere((s) => s.turkishCarousel != null)
            .turkishCarousel!;
        final lab = lesson.steps
            .firstWhere((s) => s.turkishGrammarLab != null)
            .turkishGrammarLab!;
        final speaking = lesson.steps
            .firstWhere((s) => s.turkishSpeaking != null)
            .turkishSpeaking!;

        final failedMinTys = computeTysResult(
          const TysSectionScores(
            reading: 7,
            listening: 25,
            writing: 25,
            speaking: 25,
          ),
        );

        await tester.pumpWidget(
          MaterialApp(
            theme: brightness == Brightness.dark
                ? AppTheme.darkTheme
                : AppTheme.lightTheme,
            home: Scaffold(
              body: SingleChildScrollView(
                padding: const EdgeInsets.all(16),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const TurkishDomainPill(domain: 'speaking', isRu: false),
                    const SizedBox(height: 8),
                    TurkishEditorialBadgeWidget(
                      editorial: lesson.turkishEditorial,
                      isRu: false,
                    ),
                    const SizedBox(height: 12),
                    TurkishCarouselDeckWidget(slides: carousel, isRu: false),
                    const SizedBox(height: 12),
                    TurkishGrammarVisualizerWidget(lab: lab, isRu: false),
                    const SizedBox(height: 12),
                    TurkishSpeakingStudioWidget(
                      activity: speaking,
                      isRu: false,
                    ),
                    const SizedBox(height: 12),
                    const TurkishLevelExitSummaryCardWidget(
                      cefrLevel: 'A2',
                      correctCount: 7,
                      totalCount: 8,
                      domainStats: [(domain: 'reading', passed: 3, total: 4)],
                      isRu: false,
                    ),
                    const SizedBox(height: 12),
                    TurkishTysResultCardWidget(
                      result: failedMinTys,
                      isRu: false,
                    ),
                    const SizedBox(height: 12),
                    const TurkishVocabBankWidget(
                      bank: TurkishVocabBank(
                        audioSrc: '/lesson-media/turkish/audio_tr_a1_07_vocab.mp3',
                        items: [
                          TurkishVocabBankItem(
                            id: 'vb_test_1',
                            lemma: 'randevu',
                            pos: 'isim',
                            uz: 'qabul vaqti',
                            ru: 'запись',
                            exampleTr: 'Yarın için randevu aldım.',
                            exampleUz: 'Ertaga qabul vaqti oldim.',
                            exampleRu: 'Я записался на завтра.',
                            topic: 'Sog‘liq',
                            cefrLevel: 'A1',
                          ),
                        ],
                      ),
                      isRu: false,
                    ),
                  ],
                ),
              ),
            ),
          ),
        );
        await tester.pumpAndSettle();

        expect(find.byKey(const Key('turkish_vocab_bank_widget')), findsOneWidget);
        expect(find.text('randevu'), findsOneWidget);

        expect(find.textContaining('Konuşma'), findsWidgets);
        expect(find.byKey(const Key('turkish_editorial_badge')), findsOneWidget);
        expect(find.textContaining('kutilmoqda'), findsOneWidget);
        expect(
          find.byKey(const Key('flutter_speaking_no_stt_notice')),
          findsOneWidget,
        );
        expect(find.byKey(const Key('turkish_level_exit_summary')), findsOneWidget);
        expect(find.byKey(const Key('turkish_tys_result_card')), findsOneWidget);
        expect(find.textContaining('Minimal baraj bajarilmadi'), findsOneWidget);
        expect(find.text(carousel.first.title), findsOneWidget);
        expect(find.textContaining(lab.root), findsWidgets);
        expect(find.textContaining(speaking.targetPhrase), findsWidgets);
        expect(tester.takeException(), isNull);
      },
    );
  }
}
