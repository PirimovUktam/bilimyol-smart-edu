import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../app/providers.dart';
import '../../core/l10n/app_strings.dart';
import '../../core/theme/app_semantic_colors.dart';
import '../../core/theme/app_typography.dart';
import '../../core/widgets/app_badge.dart';
import '../../core/widgets/app_button.dart';
import '../../core/widgets/app_card.dart';
import '../../core/widgets/bilimyol_bottom_nav.dart';
import '../../core/widgets/edtech_reveal.dart';
import '../../core/widgets/edtech_section_header.dart';
import '../../core/widgets/friendly_error_state.dart';
import '../../data/datasources/course_catalog_meta.dart';
import '../../data/datasources/english/cefr_skeleton_data.dart';
import '../../data/datasources/flashcards_catalog.dart';
import '../../domain/entities/learner_profile.dart';
import '../../domain/entities/learning_path_node.dart';
import '../../domain/entities/lesson.dart';
import '../../domain/personalization/skill_scoring_engine.dart';
import '../lesson/flashcard_deck_widget.dart';

class RoadmapScreen extends ConsumerStatefulWidget {
  const RoadmapScreen({super.key});

  @override
  ConsumerState<RoadmapScreen> createState() => _RoadmapScreenState();
}

class _RoadmapScreenState extends ConsumerState<RoadmapScreen> {
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      final activeCourse = ref.read(courseStateNotifierProvider).activeCourse;
      if (activeCourse != null) {
        ref
            .read(roadmapStateNotifierProvider.notifier)
            .loadRoadmap(activeCourse.id);
      }
    });
  }

  List<LessonFlashcard> _unlockedEnglishFlashcards(
    CourseFlashcardCatalog catalog,
    List<LearningPathNode> nodes,
    LearnerProfile? profile,
  ) {
    if (catalog.cards.isEmpty) return const [];
    final unlockedLessonIds = <String>{
      'lesson_eng_starter',
      'lesson_eng_foundation_02',
      ...profile?.completedLessonIds ?? const [],
      for (final node in nodes)
        if (node.status != NodeStatus.locked &&
            node.targetLessonId != null &&
            node.targetLessonId!.trim().isNotEmpty)
          node.targetLessonId!,
    };
    final filtered = catalog.cards.where((card) {
      final lessonId = catalog.cardLessonIdMap[card.id];
      return lessonId == null || unlockedLessonIds.contains(lessonId);
    }).toList();
    return filtered.isNotEmpty
        ? filtered
        : catalog.cards.take(2).toList();
  }

  List<LessonFlashcard> _unlockedPhysicsFlashcards(
    CourseFlashcardCatalog catalog,
    List<LearningPathNode> nodes,
    LearnerProfile? profile,
  ) {
    if (catalog.cards.isEmpty) return const [];
    final unlockedLessonIds = <String>{
      ...catalogPhysicsFoundationLessonIds,
      ...profile?.completedLessonIds ?? const [],
      for (final node in nodes)
        if (node.status != NodeStatus.locked &&
            node.targetLessonId != null &&
            node.targetLessonId!.trim().isNotEmpty)
          node.targetLessonId!,
    };
    final filtered = catalog.cards.where((card) {
      final lessonId = catalog.cardLessonIdMap[card.id];
      return lessonId == null || unlockedLessonIds.contains(lessonId);
    }).toList();
    return filtered.isNotEmpty
        ? filtered
        : catalog.cards.take(3).toList();
  }

  List<LessonFlashcard> _unlockedTurkishFlashcards(
    CourseFlashcardCatalog catalog,
    List<LearningPathNode> nodes,
    LearnerProfile? profile,
  ) {
    if (catalog.cards.isEmpty) return const [];
    final unlockedLessonIds = <String>{
      ...catalogTurkishFoundationLessonIds,
      ...profile?.completedLessonIds ?? const [],
      for (final node in nodes)
        if (node.status != NodeStatus.locked &&
            node.targetLessonId != null &&
            node.targetLessonId!.trim().isNotEmpty)
          node.targetLessonId!,
    };
    final filtered = catalog.cards.where((card) {
      final lessonId = catalog.cardLessonIdMap[card.id];
      return lessonId == null || unlockedLessonIds.contains(lessonId);
    }).toList();
    return filtered.isNotEmpty
        ? filtered
        : catalog.cards.take(4).toList();
  }

  void _openSrsFlashcardsModal(
    BuildContext context,
    AppSemanticColors c,
    String lang,
    List<LessonFlashcard> unlockedFlashcards, {
    String courseId = 'course_eng_01',
  }) {
    final s = AppStrings.forCode(lang);
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: c.paper,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (sheetCtx) => SafeArea(
        child: DraggableScrollableSheet(
          expand: false,
          initialChildSize: 0.86,
          minChildSize: 0.5,
          maxChildSize: 0.95,
          builder: (_, controller) => SingleChildScrollView(
            controller: controller,
            padding: const EdgeInsets.fromLTRB(20, 14, 20, 24),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        s.pick(
                          uz: 'SRS Takrorlaş',
                          ru: 'Повторение SRS',
                          en: 'SRS Review',
                        ),
                        style: AppTypography.ui(
                          fontSize: 18,
                          fontWeight: FontWeight.w800,
                          color: c.ink,
                        ),
                      ),
                    ),
                    IconButton(
                      onPressed: () => Navigator.of(sheetCtx).pop(),
                      icon: const Icon(Icons.close_rounded),
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                FlashcardDeckWidget(
                  flashcards: unlockedFlashcards,
                  allCourseFlashcards: unlockedFlashcards,
                  courseId: courseId,
                  standaloneSrsMode: true,
                  uiLocale: lang,
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  void _showLockedNodeSnackBar(
    BuildContext context,
    LearningPathNode node,
    Map<String, LearningPathNode> nodeById,
    String lang,
  ) {
    final s = AppStrings.forCode(lang);
    final prereqLabels = node.prerequisites
        .map((id) => nodeById[id]?.localizedTitle(lang) ?? id)
        .toList();
    final msg = prereqLabels.isEmpty
        ? s.pick(
            uz: 'Bu bosqiç hozirça bloklangan.',
            ru: 'Этот этап пока заблокирован.',
            en: 'This stage is currently locked.',
          )
        : s.pick(
            uz: 'Avval oldingi bosqiçni yakunlang: ${prereqLabels.join(', ')}',
            ru: 'Сначала завершите: ${prereqLabels.join(', ')}',
            en: 'Complete first: ${prereqLabels.join(', ')}',
          );
    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(SnackBar(content: Text(msg)));
  }

  void _showLockedCefrSnackBar(
    BuildContext context,
    CefrLevelSkeleton level,
    String lang, {
    bool isUpcoming = false,
    Map<String, LearningPathNode> nodeById = const {},
  }) {
    final s = AppStrings.forCode(lang);
    final String msg;
    if (isUpcoming) {
      msg = s.pick(
        uz: '${level.cefrLevel} bosqiçi keyingi yangilanişda qöşiladi.',
        ru: 'Уровень ${level.cefrLevel} появится в следующем обновлении.',
        en: 'Level ${level.cefrLevel} will arrive in a future update.',
      );
    } else {
      final prereqTitles = level.prerequisites
          .map((id) => nodeById[id]?.localizedTitle(lang))
          .whereType<String>()
          .where((t) => t.trim().isNotEmpty)
          .toList();
      final prereqText = prereqTitles.isEmpty
          ? s.pick(
              uz: 'oldingi bosqiçni',
              ru: 'предыдущий уровень',
              en: 'the previous level',
            )
          : prereqTitles.join(', ');
      msg = s.pick(
        uz: '${level.cefrLevel} darajasi bloklangan. Avval oldingi bosqiçni yakunlang: $prereqText',
        ru: 'Уровень ${level.cefrLevel} заблокирован. Сначала завершите: $prereqText',
        en: 'Level ${level.cefrLevel} is locked. Complete first: $prereqText',
      );
    }
    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(SnackBar(content: Text(msg)));
  }

  @override
  Widget build(BuildContext context) {
    final c = AppSemanticColors.of(context);
    final s = AppStrings.resolve(context);
    final lang = s.languageCode;
    final courseState = ref.watch(courseStateNotifierProvider);
    final activeCourse = courseState.activeCourse;
    final roadmapAsync = ref.watch(roadmapStateNotifierProvider);
    final hasFullLessonUnlock =
        ref.watch(learnerStateNotifierProvider).valueOrNull
            ?.hasFullLessonUnlock ??
        false;
    final isLargeText = MediaQuery.textScalerOf(context).scale(1.0) > 1.35;

    return Scaffold(
      appBar: AppBar(
        toolbarHeight: isLargeText ? 144 : null,
        title: Text(
          s.myRoadmapTitle,
          softWrap: true,
          maxLines: isLargeText ? null : 1,
          overflow: isLargeText ? TextOverflow.visible : TextOverflow.ellipsis,
        ),
        actions: [
          IconButton(
            key: const Key('open_group_assignments_action'),
            icon: const Icon(Icons.assignment_outlined),
            tooltip: s.groupAssignmentsTitle,
            constraints: const BoxConstraints(minWidth: 44, minHeight: 44),
            onPressed: () => context.push('/assignments'),
          ),
          IconButton(
            icon: const Icon(Icons.hub_rounded),
            tooltip: s.knowledgeMapTitle,
            constraints: const BoxConstraints(minWidth: 44, minHeight: 44),
            onPressed: () => context.go('/knowledge-map'),
          ),
        ],
      ),
      bottomNavigationBar: const BilimYolBottomNav(currentIndex: 1),
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 680),
            child: Column(
              children: [
                // Top Toggle Switch: [Bilim xaritasi | Ta’lim yöli]
                if (hasFullLessonUnlock)
                  Padding(
                    padding: const EdgeInsets.fromLTRB(20, 8, 20, 0),
                    child: Align(
                      alignment: Alignment.centerLeft,
                      child: AppBadge(
                        key: const Key('admin_unlock_roadmap_badge'),
                        text: s.pick(
                          uz: 'Admin rejim · Barça mavzular oçiq',
                          ru: 'Режим администратора · Все темы открыты',
                          en: 'Admin mode · All topics unlocked',
                        ),
                        variant: AppBadgeVariant.blue,
                      ),
                    ),
                  ),
                Padding(
                  padding: const EdgeInsets.symmetric(
                    horizontal: 20,
                    vertical: 8,
                  ),
                  child: Container(
                    padding: const EdgeInsets.all(4),
                    decoration: BoxDecoration(
                      color: c.paper,
                      borderRadius: BorderRadius.circular(16),
                      border: Border.all(color: c.hairline),
                    ),
                    child: Row(
                      children: [
                        Expanded(
                          child: Semantics(
                            button: true,
                            selected: false,
                            child: InkWell(
                              onTap: () => context.go('/knowledge-map'),
                              borderRadius: BorderRadius.circular(12),
                              child: Container(
                                constraints: const BoxConstraints(
                                  minHeight: 44,
                                ),
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 8,
                                  vertical: 8,
                                ),
                                alignment: Alignment.center,
                                child: Text(
                                  s.knowledgeMapTitle,
                                  textAlign: TextAlign.center,
                                  style: AppTypography.ui(
                                    fontSize: 12.5,
                                    fontWeight: FontWeight.w700,
                                    color: c.graphite,
                                  ),
                                ),
                              ),
                            ),
                          ),
                        ),
                        Expanded(
                          child: Semantics(
                            button: true,
                            selected: true,
                            child: Container(
                              constraints: const BoxConstraints(minHeight: 44),
                              padding: const EdgeInsets.symmetric(
                                horizontal: 8,
                                vertical: 8,
                              ),
                              alignment: Alignment.center,
                              decoration: BoxDecoration(
                                color: c.ctaPrimary,
                                borderRadius: BorderRadius.circular(12),
                              ),
                              child: Text(
                                s.navRoadmap,
                                textAlign: TextAlign.center,
                                style: AppTypography.ui(
                                  fontSize: 12.5,
                                  fontWeight: FontWeight.w800,
                                  color: Colors.white,
                                ),
                              ),
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
                Expanded(
                  child:
                      activeCourse == null &&
                          !courseState.isLoading &&
                          roadmapAsync.valueOrNull == null
                      ? Center(
                          child: Padding(
                            padding: const EdgeInsets.all(24),
                            child: AppCard(
                              child: Column(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  Icon(
                                    Icons.alt_route_rounded,
                                    size: 38,
                                    color: c.brand,
                                  ),
                                  const SizedBox(height: 12),
                                  Text(
                                    s.chooseCoursePrompt,
                                    textAlign: TextAlign.center,
                                    style: AppTypography.ui(
                                      fontSize: 15,
                                      fontWeight: FontWeight.w700,
                                      color: c.ink,
                                    ),
                                  ),
                                  const SizedBox(height: 14),
                                  AppButton(
                                    text: s.chooseSubject,
                                    onPressed: () => context.go('/courses'),
                                  ),
                                ],
                              ),
                            ),
                          ),
                        )
                      : roadmapAsync.when(
                          loading: () =>
                              const Center(child: CircularProgressIndicator()),
                          error: (_, _) => FriendlyErrorState(
                            message: s.roadmapLoadError,
                            onRetry: () {
                              final course = ref
                                  .read(courseStateNotifierProvider)
                                  .activeCourse;
                              if (course != null) {
                                ref
                                    .read(roadmapStateNotifierProvider.notifier)
                                    .loadRoadmap(course.id);
                              }
                            },
                          ),
                          data: (roadmap) {
                            final nodes = roadmap.nodes;
                            if (nodes.isEmpty) {
                              return Center(
                                child: Padding(
                                  padding: const EdgeInsets.all(24),
                                  child: AppCard(
                                    child: Column(
                                      mainAxisSize: MainAxisSize.min,
                                      children: [
                                        Icon(
                                          Icons.route_outlined,
                                          size: 36,
                                          color: c.slatefine,
                                        ),
                                        const SizedBox(height: 10),
                                        Text(
                                          s.roadmapEmptyTitle,
                                          textAlign: TextAlign.center,
                                          style: AppTypography.ui(
                                            fontSize: 14.5,
                                            fontWeight: FontWeight.w600,
                                            color: c.graphite,
                                          ),
                                        ),
                                        const SizedBox(height: 14),
                                        AppButton(
                                          text: s.chooseSubject,
                                          variant: AppButtonVariant.outline,
                                          onPressed: () =>
                                              context.go('/courses'),
                                        ),
                                      ],
                                    ),
                                  ),
                                ),
                              );
                            }

                            if (roadmap.courseId == 'course_eng_01') {
                              return _buildEnglishCefrRoadmap(
                                context,
                                c,
                                s,
                                nodes,
                                lang,
                              );
                            }

                            if (roadmap.courseId ==
                                    catalogComputerLiteracyCourseId ||
                                roadmap.courseId == catalogPhysicsCourseId ||
                                roadmap.courseId == catalogTurkishCourseId) {
                              return _buildComputerLiteracyRoadmap(
                                context,
                                c,
                                s,
                                nodes,
                                lang,
                                isPhysics:
                                    roadmap.courseId == catalogPhysicsCourseId,
                                isTurkish:
                                    roadmap.courseId == catalogTurkishCourseId,
                              );
                            }

                            final nodeById = <String, LearningPathNode>{
                              for (final n in nodes) n.id: n,
                            };
                            final completedCount = nodes
                                .where((n) => n.status == NodeStatus.completed)
                                .length;
                            final totalCount = nodes.length;
                            final ratio = totalCount > 0
                                ? completedCount / totalCount
                                : 0.0;

                            return SingleChildScrollView(
                              padding: const EdgeInsets.symmetric(
                                horizontal: 20,
                                vertical: 12,
                              ),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  EdTechReveal(
                                    index: 0,
                                    child: EdTechSectionHeader(
                                      pillText: s.roadmapPill,
                                      title:
                                          '${s.roadmapHeading} ${s.roadmapHighlight}',
                                      subtitle: s.roadmapSubtitle,
                                    ),
                                  ),
                                  const SizedBox(height: 14),
                                  AppCard(
                                    padding: const EdgeInsets.all(14),
                                    child: Column(
                                      crossAxisAlignment:
                                          CrossAxisAlignment.start,
                                      children: [
                                        SizedBox(
                                          width: double.infinity,
                                          child: Wrap(
                                            spacing: 8,
                                            runSpacing: 4,
                                            alignment:
                                                WrapAlignment.spaceBetween,
                                            crossAxisAlignment:
                                                WrapCrossAlignment.center,
                                            children: [
                                              Text(
                                                s.roadmapSummaryTitle,
                                                style: AppTypography.ui(
                                                  fontSize: 13.5,
                                                  fontWeight: FontWeight.w700,
                                                  color: c.ink,
                                                ),
                                              ),
                                              Text(
                                                s.roadmapStepsProgress(
                                                  completedCount,
                                                  totalCount,
                                                ),
                                                style: AppTypography.mono(
                                                  fontSize: 12.5,
                                                  fontWeight: FontWeight.w800,
                                                  color: c.brand,
                                                ),
                                              ),
                                            ],
                                          ),
                                        ),
                                        const SizedBox(height: 8),
                                        ClipRRect(
                                          borderRadius: BorderRadius.circular(
                                            999,
                                          ),
                                          child: LinearProgressIndicator(
                                            value: ratio,
                                            minHeight: 7,
                                            backgroundColor: c.subtle,
                                            valueColor:
                                                AlwaysStoppedAnimation<Color>(
                                                  ratio >= 1.0
                                                      ? c.success
                                                      : c.brand,
                                                ),
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
                                  const SizedBox(height: 16),
                                  ...List.generate(nodes.length, (index) {
                                    final node = nodes[index];
                                    final isLast = index == nodes.length - 1;
                                    return EdTechReveal(
                                      index: index + 1,
                                      child: _buildTimelineItem(
                                        context,
                                        c,
                                        s,
                                        node,
                                        isLast,
                                        index + 1,
                                        nodeById: nodeById,
                                        lang: lang,
                                      ),
                                    );
                                  }),
                                  const SizedBox(height: 20),
                                ],
                              ),
                            );
                          },
                        ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Widget _buildComputerLiteracyRoadmap(
    BuildContext context,
    AppSemanticColors c,
    AppStrings s,
    List<LearningPathNode> nodes,
    String lang, {
    bool isPhysics = false,
    bool isTurkish = false,
  }) {
    final nodeById = <String, LearningPathNode>{for (final n in nodes) n.id: n};
    final modules = <String, List<LearningPathNode>>{};
    for (final node in nodes) {
      modules
          .putIfAbsent(
            node.moduleId ??
                (isPhysics
                    ? 'phys_m01'
                    : isTurkish
                    ? 'tr_a1'
                    : 'computer_m00'),
            () => [],
          )
          .add(node);
    }
    final completed = nodes
        .where((n) => n.status == NodeStatus.completed)
        .length;
    final progress = nodes.isEmpty ? 0.0 : completed / nodes.length;
    final profile = ref.watch(learnerStateNotifierProvider).valueOrNull;
    final physicsCatalog = isPhysics
        ? (ref.watch(flashcardsCatalogProvider(catalogPhysicsCourseId)).valueOrNull ??
              FlashcardsCatalog.cachedForCourse(catalogPhysicsCourseId) ??
              CourseFlashcardCatalog.empty)
        : CourseFlashcardCatalog.empty;
    final turkishCatalog = isTurkish
        ? (ref.watch(flashcardsCatalogProvider(catalogTurkishCourseId)).valueOrNull ??
              FlashcardsCatalog.cachedForCourse(catalogTurkishCourseId) ??
              CourseFlashcardCatalog.empty)
        : CourseFlashcardCatalog.empty;
    final unlockedPhysicsFlashcards = isPhysics
        ? _unlockedPhysicsFlashcards(physicsCatalog, nodes, profile)
        : const <LessonFlashcard>[];
    final unlockedTurkishFlashcards = isTurkish
        ? _unlockedTurkishFlashcards(turkishCatalog, nodes, profile)
        : const <LessonFlashcard>[];

    return SingleChildScrollView(
      padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          EdTechReveal(
            index: 0,
            child: EdTechSectionHeader(
              pillText: isPhysics
                  ? s.pick(
                      uz: '8 modul · ${nodes.where((n) => !n.isCheckpoint).length} dars · Virtual Lab',
                      ru: '8 модулей · ${nodes.where((n) => !n.isCheckpoint).length} уроков · Виртуальная лаборатория',
                      en: '8 modules · ${nodes.where((n) => !n.isCheckpoint).length} lessons · Virtual Lab',
                    )
                  : isTurkish
                  ? s.pick(
                      uz: 'A1–B2 asosiy + C1–C2 kiriş va TYS B2–C1 · 7 modul',
                      ru: 'A1–B2 базовый + C1–C2 вводный и TYS B2–C1 · 7 модулей',
                      en: 'A1–B2 core + C1–C2 intro & TYS B2–C1 · 7 modules',
                    )
                  : s.pick(
                      uz: '11 modul · 50 dars',
                      ru: '11 модулей · 50 уроков',
                      en: '11 modules · 50 lessons',
                    ),
              title: isPhysics
                  ? s.pick(
                      uz: 'Fizika: 0 dan Milliy Sertifikat A+ gacha',
                      ru: 'Физика: с нуля до A+',
                      en: 'Physics: from zero to A+',
                    )
                  : isTurkish
                  ? s.pick(
                      uz: 'Turk tili: A1–B2 asosiy, C1–C2 kiriş va TYS',
                      ru: 'Турецкий язык: A1–B2, вводный C1–C2 и TYS',
                      en: 'Turkish: A1–B2 core, C1–C2 intro & TYS',
                    )
                  : s.pick(
                      uz: 'Kompyuter savodxonligi',
                      ru: 'Компьютерная грамотность',
                      en: 'Computer Literacy',
                    ),
              subtitle: isPhysics
                  ? s.pick(
                      uz: 'Fizik hodisalar, virtual tajribalar, jonli grafiklar, SI formulalari va Milliy sertifikat masalalari.',
                      ru: 'Явления, виртуальные эксперименты, графики, формулы СИ и задачи Национального сертификата.',
                      en: 'Physical phenomena, virtual labs, live graphs, SI formulas, and National Certificate problems.',
                    )
                  : isTurkish
                  ? s.pick(
                      uz: 'Jonli dialoglar, neyral audio, qöşimçalar vizualizatori, karusellar va töliq 180 daqiqalik TYS mock (43 dars; C1–C2 kiriş bosqiçlari).',
                      ru: 'Живые диалоги, нейронное аудио, визуализатор аффиксов, карусели и полный 180-мин пробный TYS (43 урока; C1–C2 — вводные модули).',
                      en: 'Dialogues, neural audio, suffix visualizer, carousels, and a full 180-min TYS mock (43 lessons; C1–C2 intro modules).',
                    )
                  : s.pick(
                      uz: 'Noldan boşlab kompyuter, Windows, fayllar, internet va raqamli xavfsizlikni örganing.',
                      ru: 'Освойте компьютер с нуля: Windows, файлы, интернет и цифровая безопасность.',
                      en: 'Learn computers from scratch: Windows, files, the internet, and digital safety.',
                    ),
            ),
          ),
          const SizedBox(height: 14),
          AppCard(
            padding: const EdgeInsets.all(14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Wrap(
                  alignment: WrapAlignment.spaceBetween,
                  children: [
                    Text(
                      s.pick(
                        uz: 'Kurs böyiça progress',
                        ru: 'Прогресс курса',
                        en: 'Course progress',
                      ),
                      style: AppTypography.ui(
                        fontSize: 13.5,
                        fontWeight: FontWeight.w700,
                        color: c.ink,
                      ),
                    ),
                    Text(
                      '$completed / ${nodes.length}',
                      style: AppTypography.mono(
                        fontSize: 12.5,
                        fontWeight: FontWeight.w800,
                        color: c.brand,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                ClipRRect(
                  borderRadius: BorderRadius.circular(999),
                  child: LinearProgressIndicator(
                    value: progress,
                    minHeight: 7,
                    backgroundColor: c.subtle,
                    valueColor: AlwaysStoppedAnimation<Color>(
                      progress >= 1 ? c.success : c.brand,
                    ),
                  ),
                ),
              ],
            ),
          ),
          if (isTurkish && turkishCatalog.cards.isNotEmpty) ...[
            const SizedBox(height: 12),
            AppCard(
              key: const ValueKey('turkish_srs_flashcard_hub'),
              padding: const EdgeInsets.all(14),
              child: Builder(
                builder: (context) {
                  final isLargeText =
                      MediaQuery.textScalerOf(context).scale(1.0) > 1.35;
                  final srsDetails = Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        s.pick(
                          uz: 'Turkça vizual luğat va audio kartalar (SRS)',
                          ru: 'Визуальный словарь и аудио-карточки (SRS)',
                          en: 'Visual vocabulary & audio flashcards (SRS)',
                        ),
                        style: AppTypography.ui(
                          fontSize: 13.5,
                          fontWeight: FontWeight.w800,
                          color: c.ink,
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        s.pick(
                          uz: 'A1–C2 böyiça ${turkishCatalog.cards.length} ta flashcard • ${unlockedTurkishFlashcards.length} ta oçiq',
                          ru: '${turkishCatalog.cards.length} карточек A1–C2 • ${unlockedTurkishFlashcards.length} открыто',
                          en: '${turkishCatalog.cards.length} cards A1–C2 • ${unlockedTurkishFlashcards.length} unlocked',
                        ),
                        style: AppTypography.ui(
                          fontSize: 11.5,
                          color: c.graphite,
                        ),
                      ),
                    ],
                  );
                  final srsButton = AppButton(
                    key: const ValueKey('turkish_open_srs_button'),
                    text: s.pick(
                      uz: 'SRS Takrorlaş',
                      ru: 'Повторение SRS',
                      en: 'SRS Review',
                    ),
                    size: AppButtonSize.small,
                    variant: AppButtonVariant.secondary,
                    onPressed: () => _openSrsFlashcardsModal(
                      context,
                      c,
                      lang,
                      unlockedTurkishFlashcards,
                      courseId: catalogTurkishCourseId,
                    ),
                  );
                  if (isLargeText) {
                    return Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        srsDetails,
                        const SizedBox(height: 12),
                        srsButton,
                      ],
                    );
                  }
                  return Row(
                    children: [
                      Expanded(child: srsDetails),
                      const SizedBox(width: 10),
                      srsButton,
                    ],
                  );
                },
              ),
            ),
          ],
          if (isPhysics && physicsCatalog.cards.isNotEmpty) ...[
            const SizedBox(height: 12),
            AppCard(
              key: const ValueKey('physics_srs_flashcard_hub'),
              padding: const EdgeInsets.all(14),
              child: Builder(
                builder: (context) {
                  final isLargeText =
                      MediaQuery.textScalerOf(context).scale(1.0) > 1.35;
                  final srsDetails = Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        s.pick(
                          uz: 'Fizika formula va SI birliklari — SRS takrorlaş',
                          ru: 'Формулы и законы СИ — интервальное повторение (SRS)',
                          en: 'Physics formulas & SI units — SRS review',
                        ),
                        style: AppTypography.ui(
                          fontSize: 13.5,
                          fontWeight: FontWeight.w800,
                          color: c.ink,
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        s.pick(
                          uz: '8 modul böyiça ${physicsCatalog.cards.length} ta flashcard • ${unlockedPhysicsFlashcards.length} ta oçiq',
                          ru: '${physicsCatalog.cards.length} карточек по 8 модулям • ${unlockedPhysicsFlashcards.length} открыто',
                          en: '${physicsCatalog.cards.length} cards across 8 modules • ${unlockedPhysicsFlashcards.length} unlocked',
                        ),
                        style: AppTypography.ui(
                          fontSize: 11.5,
                          color: c.graphite,
                        ),
                      ),
                    ],
                  );
                  final srsButton = AppButton(
                    key: const ValueKey('physics_open_srs_button'),
                    text: s.pick(
                      uz: 'SRS Takrorlaş',
                      ru: 'Повторение SRS',
                      en: 'SRS Review',
                    ),
                    size: AppButtonSize.small,
                    variant: AppButtonVariant.secondary,
                    onPressed: () => _openSrsFlashcardsModal(
                      context,
                      c,
                      lang,
                      unlockedPhysicsFlashcards,
                      courseId: catalogPhysicsCourseId,
                    ),
                  );
                  if (isLargeText) {
                    return Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        srsDetails,
                        const SizedBox(height: 12),
                        srsButton,
                      ],
                    );
                  }
                  return Row(
                    children: [
                      Expanded(child: srsDetails),
                      const SizedBox(width: 10),
                      srsButton,
                    ],
                  );
                },
              ),
            ),
          ],
          const SizedBox(height: 14),
          for (final (moduleIndex, entry) in modules.entries.indexed) ...[
            AppCard(
              padding: const EdgeInsets.all(14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Wrap(
                    alignment: WrapAlignment.spaceBetween,
                    crossAxisAlignment: WrapCrossAlignment.center,
                    children: [
                      AppBadge(
                        text: s.pick(
                          uz: '${moduleIndex + 1}-modul',
                          ru: 'Модуль ${moduleIndex + 1}',
                          en: 'Module ${moduleIndex + 1}',
                        ),
                        variant: AppBadgeVariant.blue,
                      ),
                      Text(
                        '${entry.value.where((node) => node.status == NodeStatus.completed).length}/${entry.value.length}',
                        style: AppTypography.mono(
                          fontSize: 12,
                          fontWeight: FontWeight.w800,
                          color: c.slatefine,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  Text(
                    entry.value.first.localizedModuleTitle(lang) ??
                        entry.value.first.localizedTitle(lang),
                    style: AppTypography.ui(
                      fontSize: 15,
                      fontWeight: FontWeight.w800,
                      color: c.ink,
                    ),
                  ),
                  const SizedBox(height: 6),
                  ...List.generate(
                    entry.value.length,
                    (index) => _buildTimelineItem(
                      context,
                      c,
                      s,
                      entry.value[index],
                      index == entry.value.length - 1,
                      index + 1,
                      nodeById: nodeById,
                      lang: lang,
                    ),
                  ),
                ],
              ),
            ),
            const SizedBox(height: 10),
          ],
        ],
      ),
    );
  }

  Widget _buildEnglishCefrRoadmap(
    BuildContext context,
    AppSemanticColors c,
    AppStrings s,
    List<LearningPathNode> nodes,
    String lang,
  ) {
    final profile = ref.watch(learnerStateNotifierProvider).valueOrNull;
    final placementCefr = profile?.placementCefrByCourse['course_eng_01'];
    final placementScore = profile?.placementScoreByCourse['course_eng_01'];
    final placementTarget = placementCefr != null
        ? SkillScoringEngine.englishEntryTargetForCefr(placementCefr)
        : null;
    final englishCatalog =
        ref.watch(flashcardsCatalogProvider(catalogEnglishCourseId)).valueOrNull ??
        FlashcardsCatalog.cachedForCourse(catalogEnglishCourseId) ??
        CourseFlashcardCatalog.empty;
    final unlockedFlashcards = _unlockedEnglishFlashcards(
      englishCatalog,
      nodes,
      profile,
    );
    final nodeById = <String, LearningPathNode>{for (final n in nodes) n.id: n};
    final wiredLevels = cefrSkeletonLevels
        .where((lvl) => nodes.any((n) => n.cefrLevel == lvl.cefrLevel))
        .toList();
    final plannedLevels = cefrSkeletonLevels
        .where((lvl) => !nodes.any((n) => n.cefrLevel == lvl.cefrLevel))
        .toList();
    final wiredCodes = wiredLevels.map((l) => l.cefrLevel).toSet();
    final unassignedNodes = nodes
        .where((n) => n.cefrLevel == null || !wiredCodes.contains(n.cefrLevel))
        .toList();
    final wiredRangeLabel = wiredLevels.length <= 1
        ? (wiredLevels.isEmpty ? 'A1' : wiredLevels.first.cefrLevel)
        : '${wiredLevels.first.cefrLevel}–${wiredLevels.last.cefrLevel}';

    String entryLessonTitle(String cefr) {
      if (cefr == 'A2') {
        return s.pick(
          uz: 'Transport va yöl söraş',
          ru: 'Транспорт и ориентирование',
          en: 'Transport and asking for directions',
        );
      }
      if (cefr == 'B1') {
        return s.pick(
          uz: 'Sayohat logistikasi: Present Perfect vs Past Simple',
          ru: 'Поездки и опыт: Present Perfect и Past Simple',
          en: 'Travel logistics: Present Perfect vs Past Simple',
        );
      }
      if (cefr == 'B2') {
        return s.pick(
          uz: 'Intervyu dalillari: Third Conditional va Passive',
          ru: 'Собеседование и доказательства опыта',
          en: 'Interview evidence: Third Conditional & Passive',
        );
      }
      if (cefr == 'C1') {
        return s.pick(
          uz: 'Akademik seminar: Yaşirin munosabat va inversiya',
          ru: 'Академический семинар: подтекст и инверсия',
          en: 'Academic seminar: Subtext & inversion',
        );
      }
      if (cefr == 'C2') {
        return s.pick(
          uz: 'Diplomatik muzokara: Were/Should inversiyasi',
          ru: 'Дипломатические переговоры и нюансы смысла',
          en: 'Diplomatic negotiation: Were/Should inversion',
        );
      }
      return s.pick(
        uz: 'Birinçi inglizça sözlar',
        ru: 'Первые английские слова',
        en: 'First English words',
      );
    }

    return SingleChildScrollView(
      padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 12),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          EdTechReveal(
            index: 0,
            child: EdTechSectionHeader(
              pillText: s.pick(
                uz: 'CEFR $wiredRangeLabel marşruti',
                ru: 'Маршрут CEFR $wiredRangeLabel',
                en: 'CEFR $wiredRangeLabel path',
              ),
              title: s.pick(
                uz: 'Ingliz tili CEFR yöli',
                ru: 'Пошаговый курс английского',
                en: 'English CEFR path',
              ),
              subtitle: s.pick(
                uz: cefrOfficialDisclaimerUz,
                ru: cefrOfficialDisclaimerRu,
                en: cefrOfficialDisclaimerEn,
              ),
            ),
          ),
          if (placementCefr != null && placementTarget != null) ...[
            const SizedBox(height: 12),
            AppCard(
              padding: const EdgeInsets.all(14),
              borderColor: c.brand.withValues(alpha: 0.45),
              borderWidth: 1.5,
              backgroundColor: Color.alphaBlend(c.brandSoft, c.paper),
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
                          uz: 'Tavsiya etilgan boşlaniş • ${placementTarget.cefrLevel}',
                          ru: 'Рекомендуемый старт • ${placementTarget.cefrLevel}',
                          en: 'Recommended start • ${placementTarget.cefrLevel}',
                        ),
                        variant: AppBadgeVariant.blue,
                      ),
                      if (placementScore != null)
                        AppBadge(
                          text: '$placementScore%',
                          variant: AppBadgeVariant.slate,
                        ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  Text(
                    entryLessonTitle(placementTarget.cefrLevel),
                    style: AppTypography.ui(
                      fontSize: 15,
                      fontWeight: FontWeight.w800,
                      color: c.ink,
                    ),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    s.pick(
                      uz: 'Diagnostika natijasi boşlanğiç darsni tavsiya qildi. A1–C2 CEFR yöli töliq faol.',
                      ru: 'Результат диагностики рекомендовал стартовый урок. Маршрут CEFR A1–C2 полностью активен.',
                      en: 'Your diagnostic recommended this starter lesson. The full CEFR A1–C2 path is active.',
                    ),
                    style: AppTypography.ui(fontSize: 11.5, color: c.graphite),
                  ),
                  const SizedBox(height: 10),
                  AppButton(
                    text: s.pick(
                      uz: 'Darsni boşlaş',
                      ru: 'Начать урок',
                      en: 'Start lesson',
                    ),
                    size: AppButtonSize.small,
                    variant: AppButtonVariant.primary,
                    onPressed: () async {
                      ScaffoldMessenger.of(context).clearSnackBars();
                      await ref
                          .read(lessonSessionNotifierProvider.notifier)
                          .startLesson(
                            placementTarget.lessonId,
                            uiLocale: lang,
                          );
                      if (context.mounted) context.push('/lesson');
                    },
                  ),
                ],
              ),
            ),
          ],
          const SizedBox(height: 12),
          AppCard(
            padding: const EdgeInsets.all(14),
            child: Builder(
              builder: (context) {
                final isLargeText =
                    MediaQuery.textScalerOf(context).scale(1.0) > 1.35;
                final srsDetails = Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      s.pick(
                        uz: 'Intervalli takrorlaş (SRS)',
                        ru: 'Карточки интервального повторения',
                        en: 'Spaced repetition flashcards (SRS)',
                      ),
                      style: AppTypography.ui(
                        fontSize: 13.5,
                        fontWeight: FontWeight.w800,
                        color: c.ink,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      s.pick(
                        uz: '$wiredRangeLabel bosqiçlaridagi ${englishCatalog.cards.length} ta söz va iborani SRS asosida takrorlang • ${unlockedFlashcards.length} ta oçiq',
                        ru: 'Закрепляйте ${englishCatalog.cards.length} карточек $wiredRangeLabel по режиму SRS • ${unlockedFlashcards.length} открыто',
                        en: 'Review ${englishCatalog.cards.length} $wiredRangeLabel flashcards with SRS • ${unlockedFlashcards.length} unlocked',
                      ),
                      style: AppTypography.ui(
                        fontSize: 11.5,
                        color: c.graphite,
                      ),
                    ),
                  ],
                );
                final srsButton = AppButton(
                  text: s.pick(
                    uz: 'SRS Takrorlaş',
                    ru: 'Повторение SRS',
                    en: 'SRS Review',
                  ),
                  size: AppButtonSize.small,
                  variant: AppButtonVariant.secondary,
                  onPressed: () async {
                    final loaded = englishCatalog.cards.isNotEmpty
                        ? englishCatalog
                        : await FlashcardsCatalog.loadForCourse(
                            catalogEnglishCourseId,
                          );
                    if (!context.mounted) return;
                    _openSrsFlashcardsModal(
                      context,
                      c,
                      lang,
                      _unlockedEnglishFlashcards(loaded, nodes, profile),
                    );
                  },
                );
                if (isLargeText) {
                  return Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      srsDetails,
                      const SizedBox(height: 12),
                      srsButton,
                    ],
                  );
                }
                return Row(
                  children: [
                    Expanded(child: srsDetails),
                    const SizedBox(width: 10),
                    srsButton,
                  ],
                );
              },
            ),
          ),
          const SizedBox(height: 16),

          // Active / Wired CEFR Levels (e.g., A1, A2, B1)
          for (final lvl in wiredLevels) ...[
            Builder(
              builder: (context) {
                final lvlNodes = nodes
                    .where((n) => n.cefrLevel == lvl.cefrLevel)
                    .toList();
                final lvlBaseNodes = lvlNodes
                    .where((n) => !n.isReinforcement)
                    .toList();
                final lvlCompleted = lvlBaseNodes
                    .where((n) => n.status == NodeStatus.completed)
                    .length;
                final hasUnlockedNode = lvlBaseNodes.any(
                  (n) => n.status != NodeStatus.locked,
                );
                final isLevelLocked =
                    !hasUnlockedNode &&
                    lvl.prerequisites.isNotEmpty &&
                    !lvl.prerequisites.every(
                      (pid) => nodeById[pid]?.status == NodeStatus.completed,
                    );
                final isPlacedLevel =
                    placementTarget?.cefrLevel == lvl.cefrLevel;
                final lvlModuleIds = lvl.modules.map((m) => m.id).toSet();
                final moduleGroups =
                    <(CefrModuleSkeleton, List<LearningPathNode>)>[];
                for (final mod in lvl.modules) {
                  final modNodes = lvlNodes
                      .where(
                        (n) =>
                            n.moduleId == mod.id &&
                            n.nodeKind != LearningNodeKind.levelAssessment,
                      )
                      .toList();
                  moduleGroups.add((mod, modNodes));
                }
                final exitAndOtherNodes = lvlNodes
                    .where(
                      (n) =>
                          n.nodeKind == LearningNodeKind.levelAssessment ||
                          !lvlModuleIds.contains(n.moduleId),
                    )
                    .toList();

                return Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    AppCard(
                      padding: const EdgeInsets.all(16),
                      borderColor: isLevelLocked
                          ? c.hairline
                          : isPlacedLevel
                          ? c.brandStrong
                          : c.brand.withValues(alpha: 0.35),
                      borderWidth: isPlacedLevel ? 1.6 : 1.0,
                      onTap: isLevelLocked
                          ? () => _showLockedCefrSnackBar(
                              context,
                              lvl,
                              lang,
                              nodeById: nodeById,
                            )
                          : null,
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          SizedBox(
                            width: double.infinity,
                            child: Wrap(
                              spacing: 8,
                              runSpacing: 6,
                              crossAxisAlignment: WrapCrossAlignment.center,
                              children: [
                                AppBadge(
                                  text: lvl.cefrLevel,
                                  variant: isLevelLocked
                                      ? AppBadgeVariant.slate
                                      : AppBadgeVariant.blue,
                                ),
                                Text(
                                  lvl.localizedTitle(lang),
                                  style: AppTypography.ui(
                                    fontSize: 16,
                                    fontWeight: FontWeight.w800,
                                    color: c.ink,
                                  ),
                                ),
                                AppBadge(
                                  text: '$lvlCompleted / ${lvlBaseNodes.length}',
                                  variant: isLevelLocked
                                      ? AppBadgeVariant.slate
                                      : AppBadgeVariant.emerald,
                                ),
                              ],
                            ),
                          ),
                          if (isLevelLocked) ...[
                            const SizedBox(height: 8),
                            Wrap(
                              spacing: 6,
                              runSpacing: 4,
                              crossAxisAlignment: WrapCrossAlignment.center,
                              children: [
                                Icon(
                                  Icons.lock_outline_rounded,
                                  size: 14,
                                  color: c.slatefine,
                                ),
                                AppBadge(
                                  text: s.lockedNode,
                                  variant: AppBadgeVariant.slate,
                                ),
                              ],
                            ),
                          ],
                          const SizedBox(height: 6),
                          Text(
                            lvl.localizedCanDos(lang).first,
                            style: AppTypography.ui(
                              fontSize: 12,
                              color: c.graphite,
                            ),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 14),
                    for (var mIdx = 0; mIdx < moduleGroups.length; mIdx++) ...[
                      Builder(
                        builder: (context) {
                          final mod = moduleGroups[mIdx].$1;
                          final modNodes = moduleGroups[mIdx].$2;
                          final modBaseNodes = modNodes
                              .where((n) => !n.isReinforcement)
                              .toList();
                          final doneCount = modBaseNodes
                              .where((n) => n.status == NodeStatus.completed)
                              .length;
                          final modProgress = modBaseNodes.isEmpty
                              ? 0.0
                              : doneCount / modBaseNodes.length;

                          return Padding(
                            padding: const EdgeInsets.only(bottom: 16),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                AppCard(
                                  padding: const EdgeInsets.all(14),
                                  backgroundColor: c.subtle,
                                  child: Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      Row(
                                        children: [
                                          Expanded(
                                            child: Text(
                                              mod.localizedTitle(lang),
                                              style: AppTypography.ui(
                                                fontSize: 14.5,
                                                fontWeight: FontWeight.w800,
                                                color: c.ink,
                                              ),
                                            ),
                                          ),
                                          const SizedBox(width: 8),
                                          AppBadge(
                                            text:
                                                '$doneCount/${modBaseNodes.length}',
                                            variant:
                                                doneCount ==
                                                        modBaseNodes.length &&
                                                    modBaseNodes.isNotEmpty
                                                ? AppBadgeVariant.emerald
                                                : AppBadgeVariant.slate,
                                          ),
                                        ],
                                      ),
                                      const SizedBox(height: 4),
                                      Text(
                                        mod.localizedCanDo(lang),
                                        style: AppTypography.ui(
                                          fontSize: 12,
                                          color: c.graphite,
                                        ),
                                      ),
                                      const SizedBox(height: 8),
                                      ClipRRect(
                                        borderRadius: BorderRadius.circular(
                                          999,
                                        ),
                                        child: LinearProgressIndicator(
                                          value: modProgress,
                                          minHeight: 5,
                                          backgroundColor: c.hairline,
                                          valueColor:
                                              AlwaysStoppedAnimation<Color>(
                                                c.isDark
                                                    ? c.brandStrong
                                                    : c.brand,
                                              ),
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                                const SizedBox(height: 10),
                                for (var i = 0; i < modNodes.length; i++)
                                  _buildTimelineItem(
                                    context,
                                    c,
                                    s,
                                    modNodes[i],
                                    i == modNodes.length - 1,
                                    modNodes[i].order.round(),
                                    nodeById: nodeById,
                                    lang: lang,
                                  ),
                              ],
                            ),
                          );
                        },
                      ),
                    ],
                    if (exitAndOtherNodes.isNotEmpty) ...[
                      for (var i = 0; i < exitAndOtherNodes.length; i++)
                        _buildTimelineItem(
                          context,
                          c,
                          s,
                          exitAndOtherNodes[i],
                          i == exitAndOtherNodes.length - 1,
                          exitAndOtherNodes[i].order.round(),
                          nodeById: nodeById,
                          lang: lang,
                        ),
                    ],
                    const SizedBox(height: 8),
                  ],
                );
              },
            ),
          ],
          if (unassignedNodes.isNotEmpty) ...[
            for (var i = 0; i < unassignedNodes.length; i++)
              _buildTimelineItem(
                context,
                c,
                s,
                unassignedNodes[i],
                i == unassignedNodes.length - 1,
                unassignedNodes[i].order.round(),
                nodeById: nodeById,
                lang: lang,
              ),
          ],
          if (plannedLevels.isNotEmpty) ...[
            const SizedBox(height: 8),
            Text(
              s.pick(
                uz: 'Keyingi darajalar (${plannedLevels.first.cefrLevel}–${plannedLevels.last.cefrLevel})',
                ru: 'Следующие уровни (${plannedLevels.first.cefrLevel}–${plannedLevels.last.cefrLevel})',
                en: 'Upcoming levels (${plannedLevels.first.cefrLevel}–${plannedLevels.last.cefrLevel})',
              ),
              style: AppTypography.ui(
                fontSize: 15,
                fontWeight: FontWeight.w800,
                color: c.ink,
              ),
            ),
            const SizedBox(height: 10),

            // Upcoming CEFR Levels (B2..C2 — DEFERRED)
            for (final lvl in plannedLevels)
              Padding(
                padding: const EdgeInsets.only(bottom: 12),
                child: AppCard(
                  padding: EdgeInsets.zero,
                  onTap: () => _showLockedCefrSnackBar(
                    context,
                    lvl,
                    lang,
                    isUpcoming: true,
                  ),
                  child: Material(
                    type: MaterialType.transparency,
                    child: ExpansionTile(
                      initiallyExpanded: false,
                      onExpansionChanged: (expanded) {
                        if (expanded) {
                          _showLockedCefrSnackBar(
                            context,
                            lvl,
                            lang,
                            isUpcoming: true,
                          );
                        }
                      },
                      tilePadding: const EdgeInsets.symmetric(
                        horizontal: 16,
                        vertical: 6,
                      ),
                      childrenPadding: const EdgeInsets.fromLTRB(16, 0, 16, 14),
                      leading: Icon(Icons.schedule_rounded, color: c.slatefine),
                      title: Wrap(
                        spacing: 8,
                        runSpacing: 6,
                        crossAxisAlignment: WrapCrossAlignment.center,
                        children: [
                          AppBadge(
                            text: lvl.cefrLevel,
                            variant: AppBadgeVariant.slate,
                          ),
                          Text(
                            lvl.localizedTitle(lang),
                            style: AppTypography.ui(
                              fontSize: 14,
                              fontWeight: FontWeight.w800,
                              color: c.ink,
                            ),
                          ),
                          AppBadge(
                            text: s.pick(
                              uz: 'Tayyorlanmoqda',
                              ru: 'В разработке',
                              en: 'Coming soon',
                            ),
                            variant: AppBadgeVariant.slate,
                          ),
                        ],
                      ),
                      subtitle: Text(
                        s.pick(
                          uz: '${lvl.modules.length} modul • Keyingi bosqiçda oçiladi',
                          ru: '${lvl.modules.length} модуля • Скоро в следующих этапах',
                          en: '${lvl.modules.length} modules • Opening in a future stage',
                        ),
                        style: AppTypography.ui(
                          fontSize: 11.5,
                          color: c.slatefine,
                        ),
                      ),
                      children: [
                        for (final mod in lvl.modules)
                          ListTile(
                            dense: true,
                            contentPadding: EdgeInsets.zero,
                            leading: const Icon(
                              Icons.schedule_rounded,
                              size: 16,
                            ),
                            title: Text(
                              mod.localizedTitle(lang),
                              style: AppTypography.ui(
                                fontSize: 13,
                                fontWeight: FontWeight.w700,
                                color: c.graphite,
                              ),
                            ),
                            subtitle: Text(
                              mod.localizedCanDo(lang),
                              style: AppTypography.ui(
                                fontSize: 11.5,
                                color: c.slatefine,
                              ),
                            ),
                            onTap: () => _showLockedCefrSnackBar(
                              context,
                              lvl,
                              lang,
                              isUpcoming: true,
                            ),
                          ),
                      ],
                    ),
                  ),
                ),
              ),
          ],
          const SizedBox(height: 24),
        ],
      ),
    );
  }

  Widget _buildTimelineItem(
    BuildContext context,
    AppSemanticColors c,
    AppStrings s,
    LearningPathNode node,
    bool isLast,
    int stepNum, {
    Map<String, LearningPathNode> nodeById = const {},
    String lang = 'uz',
  }) {
    final isCompleted = node.status == NodeStatus.completed;
    final isReinforcement =
        node.status == NodeStatus.reinforcement || node.isReinforcement;
    final isLocked = node.status == NodeStatus.locked;
    final isAvailable =
        node.status == NodeStatus.available ||
        node.status == NodeStatus.inProgress ||
        node.status == NodeStatus.reinforcement;
    final target = node.targetLessonId;
    final isCheckpointNode =
        node.isCheckpoint ||
        node.nodeKind == LearningNodeKind.unitCheckpoint ||
        node.nodeKind == LearningNodeKind.levelAssessment;

    final Color iconBg;
    final IconData iconData;
    final Color iconColor;
    if (isCompleted) {
      iconBg = c.isDark ? c.success : c.successText;
      iconData = Icons.check_rounded;
      iconColor = c.isDark ? c.canvas : Colors.white;
    } else if (isReinforcement) {
      iconBg = c.isDark ? c.warning : c.warningText;
      iconData = Icons.warning_amber_rounded;
      iconColor = c.isDark ? c.canvas : Colors.white;
    } else if (isLocked) {
      iconBg = c.subtle;
      iconData = Icons.lock_outline_rounded;
      iconColor = c.slatefine;
    } else {
      iconBg = c.ctaPrimary;
      iconData = Icons.play_arrow_rounded;
      iconColor = Colors.white;
    }

    final connectorColor = isCompleted
        ? c.success
        : isAvailable
        ? c.brand
        : c.hairline;

    final statusBadge = node.reviewDue
        ? AppBadge(
            text: s.statusReviewDue,
            variant: AppBadgeVariant.amber,
            icon: Icon(Icons.schedule_rounded, size: 12, color: c.warningText),
          )
        : isReinforcement
        ? AppBadge(
            text: s.statusReinforcement,
            variant: AppBadgeVariant.amber,
            icon: Icon(Icons.refresh_rounded, size: 12, color: c.warningText),
          )
        : isCompleted
        ? AppBadge(
            text: node.serverMastery ? s.statusMastered : s.statusCompleted100,
            variant: AppBadgeVariant.emerald,
            icon: Icon(
              Icons.check_circle_rounded,
              size: 12,
              color: c.successText,
            ),
          )
        : isAvailable
        ? AppBadge(
            text: s.statusActiveLesson,
            variant: AppBadgeVariant.blue,
            icon: Icon(
              Icons.play_arrow_rounded,
              size: 12,
              color: c.brandStrong,
            ),
          )
        : AppBadge(
            text: s.lockedNode,
            variant: AppBadgeVariant.slate,
            icon: Icon(Icons.lock_outline_rounded, size: 12, color: c.graphite),
          );

    final description = node.localizedDescription(lang);
    final canDo = node.localizedCanDo(lang);

    return Stack(
      children: [
        if (!isLast)
          Positioned(
            left: 18.75,
            top: 40,
            bottom: 0,
            width: 2.5,
            child: ColoredBox(color: connectorColor),
          ),
        Padding(
          padding: const EdgeInsets.only(left: 54, bottom: 16),
          child: AppCard(
            padding: const EdgeInsets.all(16),
            onTap: isLocked
                ? () => _showLockedNodeSnackBar(context, node, nodeById, lang)
                : null,
            borderColor: isReinforcement
                ? c.warning.withValues(alpha: 0.48)
                : isAvailable
                ? c.brand.withValues(alpha: 0.45)
                : isCompleted
                ? c.success.withValues(alpha: 0.42)
                : c.hairline,
            borderWidth: isAvailable ? 1.5 : 1.0,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                SizedBox(
                  width: double.infinity,
                  child: Wrap(
                    spacing: 8,
                    runSpacing: 6,
                    alignment: WrapAlignment.spaceBetween,
                    crossAxisAlignment: WrapCrossAlignment.center,
                    children: [
                      Text(
                        node.isOptional
                            ? s.optionalTag
                            : s.stageNumLabel(stepNum),
                        style: AppTypography.mono(
                          fontSize: 11.5,
                          fontWeight: FontWeight.w800,
                          color: c.slatefine,
                          letterSpacing: 0.3,
                        ),
                      ),
                      Wrap(
                        spacing: 6,
                        runSpacing: 4,
                        children: [
                          if (isCheckpointNode)
                            AppBadge(
                              text: s.pick(
                                uz: 'Modul sinovi',
                                ru: 'Тест модуля',
                                en: 'Module test',
                              ),
                              variant: AppBadgeVariant.amber,
                            ),
                          statusBadge,
                          if (isAvailable &&
                              !isReinforcement &&
                              !node.reviewDue &&
                              node.needsTargetedPractice)
                            AppBadge(
                              text: s.pick(
                                uz: 'Maqsadli maşq',
                                ru: 'Целевая практика',
                                en: 'Targeted practice',
                              ),
                              variant: AppBadgeVariant.amber,
                            ),
                        ],
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 8),
                Text(
                  node.localizedTitle(lang),
                  style: AppTypography.ui(
                    fontSize: 15,
                    fontWeight: FontWeight.w800,
                    color: isLocked ? c.slatefine : c.ink,
                  ),
                ),
                if (description.isNotEmpty) ...[
                  const SizedBox(height: 4),
                  Text(
                    description,
                    style: AppTypography.ui(
                      fontSize: 12.5,
                      color: c.graphite,
                      height: 1.38,
                    ),
                  ),
                ],
                if (canDo != null) ...[
                  const SizedBox(height: 4),
                  Text(
                    canDo,
                    style: AppTypography.ui(
                      fontSize: 11.5,
                      fontWeight: FontWeight.w600,
                      color: c.brandStrong,
                    ),
                  ),
                ],
                if (isLocked && node.prerequisites.isNotEmpty) ...[
                  const SizedBox(height: 6),
                  Row(
                    children: [
                      Icon(
                        Icons.info_outline_rounded,
                        size: 13,
                        color: c.slatefine,
                      ),
                      const SizedBox(width: 5),
                      Expanded(
                        child: Text(
                          s.statusPrerequisiteNeeded,
                          style: AppTypography.ui(
                            fontSize: 11.5,
                            fontWeight: FontWeight.w600,
                            color: c.slatefine,
                          ),
                        ),
                      ),
                    ],
                  ),
                ],
                const SizedBox(height: 12),
                SizedBox(
                  width: double.infinity,
                  child: Wrap(
                    spacing: 8,
                    runSpacing: 10,
                    alignment: WrapAlignment.spaceBetween,
                    crossAxisAlignment: WrapCrossAlignment.center,
                    children: [
                      Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Icon(
                            Icons.timer_outlined,
                            size: 14,
                            color: c.slatefine,
                          ),
                          const SizedBox(width: 4),
                          Text(
                            s.minutesDuration(node.estimatedMinutes),
                            style: AppTypography.mono(
                              fontSize: 11.5,
                              color: c.slatefine,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                        ],
                      ),
                      if (isAvailable && target != null)
                        AppButton(
                          text: isReinforcement ? s.practiceNode : s.startNode,
                          size: AppButtonSize.small,
                          variant: AppButtonVariant.primary,
                          rightIcon: const Icon(
                            Icons.arrow_forward_rounded,
                            size: 14,
                            color: Colors.white,
                          ),
                          onPressed: () async {
                            ScaffoldMessenger.of(context).clearSnackBars();
                            await ref
                                .read(lessonSessionNotifierProvider.notifier)
                                .startLesson(target, uiLocale: lang);
                            if (context.mounted) context.push('/lesson');
                          },
                        )
                      else if (isCompleted && target != null)
                        AppButton(
                          text: s.repeatNode,
                          size: AppButtonSize.small,
                          variant: AppButtonVariant.outline,
                          onPressed: () async {
                            ScaffoldMessenger.of(context).clearSnackBars();
                            await ref
                                .read(lessonSessionNotifierProvider.notifier)
                                .startLesson(target, uiLocale: lang);
                            if (context.mounted) context.push('/lesson');
                          },
                        ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
        Positioned(
          left: 0,
          top: 0,
          child: Container(
            width: 40,
            height: 40,
            decoration: BoxDecoration(
              color: iconBg,
              shape: BoxShape.circle,
              border: isLocked ? Border.all(color: c.hairline) : null,
            ),
            child: Center(child: Icon(iconData, color: iconColor, size: 20)),
          ),
        ),
      ],
    );
  }
}
