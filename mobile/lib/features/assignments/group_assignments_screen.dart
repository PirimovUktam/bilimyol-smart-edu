import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../app/providers.dart';
import '../../core/auth/demo_session.dart';
import '../../core/l10n/app_strings.dart';
import '../../core/theme/app_semantic_colors.dart';
import '../../core/theme/app_typography.dart';
import '../../core/widgets/app_badge.dart';
import '../../core/widgets/app_button.dart';
import '../../core/widgets/app_card.dart';
import '../../core/widgets/edtech_reveal.dart';
import '../../core/widgets/edtech_section_header.dart';
import '../../core/widgets/friendly_error_state.dart';
import '../../domain/entities/group_assignment.dart';

class GroupAssignmentsScreen extends ConsumerWidget {
  const GroupAssignmentsScreen({super.key});

  static AppStrings _resolveStrings(BuildContext context) {
    final localized = Localizations.of<AppStrings>(context, AppStrings);
    if (localized != null) return localized;
    final appLang = Localizations.maybeLocaleOf(context)?.languageCode;
    if (appLang == 'ru') return AppStrings.ru;
    if (appLang == 'uz') return AppStrings.uz;
    return WidgetsBinding.instance.platformDispatcher.locale.languageCode == 'ru'
        ? AppStrings.ru
        : AppStrings.uz;
  }

  Future<void> _openAssignment(
    BuildContext context,
    WidgetRef ref,
    GroupAssignment item,
    String lang,
  ) async {
    final courseId = item.courseId;
    if (courseId != null && courseId.isNotEmpty) {
      await ref
          .read(courseStateNotifierProvider.notifier)
          .selectCourse(courseId);
      if (!context.mounted) return;
    }
    final lessonId = item.lessonId;
    if (lessonId != null && lessonId.isNotEmpty) {
      await ref
          .read(lessonSessionNotifierProvider.notifier)
          .startLesson(lessonId, uiLocale: lang);
      if (!context.mounted) return;
      context.push('/lesson');
      return;
    }
    if (courseId != null && courseId.isNotEmpty) {
      context.go('/roadmap');
    }
  }

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final c = AppSemanticColors.of(context);
    final s = _resolveStrings(context);
    final lang = s.isRu ? 'ru' : 'uz';
    final isDemo = demoSessionActive.value;
    final assignmentsAsync = ref.watch(studentGroupAssignmentsProvider);

    return Scaffold(
      backgroundColor: c.canvas,
      appBar: AppBar(
        title: Text(s.groupAssignmentsTitle),
      ),
      body: SafeArea(
        child: Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 720),
            child: RefreshIndicator(
              onRefresh: () =>
                  ref.refresh(studentGroupAssignmentsProvider.future),
              child: assignmentsAsync.when(
                loading: () => const Center(child: CircularProgressIndicator()),
                error: (_, _) => FriendlyErrorState(
                  message: s.groupAssignmentsLoadError,
                  onRetry: () => ref.invalidate(studentGroupAssignmentsProvider),
                ),
                data: (items) {
                  return ListView(
                    physics: const AlwaysScrollableScrollPhysics(),
                    padding: const EdgeInsets.all(20),
                    children: [
                      EdTechReveal(
                        index: 0,
                        child: EdTechSectionHeader(
                          pillText: s.groupAssignmentsPill,
                          title: s.groupAssignmentsTitle,
                          subtitle: s.groupAssignmentsSubtitle,
                        ),
                      ),
                      const SizedBox(height: 16),
                      if (items.isEmpty)
                        EdTechReveal(
                          index: 1,
                          child: AppCard(
                            key: const Key('group_assignments_empty_state'),
                            padding: const EdgeInsets.all(24),
                            child: Column(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                Container(
                                  width: 56,
                                  height: 56,
                                  decoration: BoxDecoration(
                                    color: c.brandSoft,
                                    borderRadius: BorderRadius.circular(16),
                                  ),
                                  child: Icon(
                                    Icons.assignment_outlined,
                                    size: 28,
                                    color: c.brand,
                                  ),
                                ),
                                const SizedBox(height: 14),
                                Text(
                                  isDemo
                                      ? s.groupAssignmentsDemoEmptyTitle
                                      : s.groupAssignmentsEmptyTitle,
                                  textAlign: TextAlign.center,
                                  style: AppTypography.ui(
                                    fontSize: 16,
                                    fontWeight: FontWeight.w800,
                                    color: c.ink,
                                  ),
                                ),
                                const SizedBox(height: 6),
                                Text(
                                  isDemo
                                      ? s.groupAssignmentsDemoEmptyBody
                                      : s.groupAssignmentsEmptyBody,
                                  textAlign: TextAlign.center,
                                  style: AppTypography.ui(
                                    fontSize: 13.5,
                                    color: c.slatefine,
                                    height: 1.45,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        )
                      else
                        for (final (idx, item) in items.indexed)
                          Padding(
                            padding: const EdgeInsets.only(bottom: 12),
                            child: EdTechReveal(
                              index: idx + 1,
                              child: AppCard(
                                padding: const EdgeInsets.all(16),
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Wrap(
                                      spacing: 8,
                                      runSpacing: 6,
                                      crossAxisAlignment:
                                          WrapCrossAlignment.center,
                                      children: [
                                        if (item.groupName != null)
                                          AppBadge(
                                            text: item.groupName!,
                                            variant: AppBadgeVariant.blue,
                                          ),
                                        if (item.dueAt != null)
                                          AppBadge(
                                            text: s.groupAssignmentDueLabel(
                                              s.shortDateWithYear(
                                                item.dueAt!.day,
                                                item.dueAt!.month,
                                                item.dueAt!.year,
                                              ),
                                            ),
                                            variant: item.isOverdue
                                                ? AppBadgeVariant.amber
                                                : AppBadgeVariant.teal,
                                          ),
                                      ],
                                    ),
                                    const SizedBox(height: 10),
                                    Text(
                                      item.title,
                                      style: AppTypography.ui(
                                        fontSize: 16,
                                        fontWeight: FontWeight.w800,
                                        color: c.ink,
                                      ),
                                    ),
                                    if (item.description != null &&
                                        item.description!.isNotEmpty) ...[
                                      const SizedBox(height: 6),
                                      Text(
                                        item.description!,
                                        style: AppTypography.ui(
                                          fontSize: 13.5,
                                          color: c.graphite,
                                          height: 1.45,
                                        ),
                                      ),
                                    ],
                                    if ((item.lessonId != null &&
                                            item.lessonId!.isNotEmpty) ||
                                        (item.courseId != null &&
                                            item.courseId!.isNotEmpty)) ...[
                                      const SizedBox(height: 14),
                                      AppButton(
                                        text: s.groupAssignmentOpenAction,
                                        size: AppButtonSize.small,
                                        rightIcon: const Icon(
                                          Icons.arrow_forward_rounded,
                                          size: 16,
                                          color: Colors.white,
                                        ),
                                        onPressed: () => _openAssignment(
                                          context,
                                          ref,
                                          item,
                                          lang,
                                        ),
                                      ),
                                    ],
                                  ],
                                ),
                              ),
                            ),
                          ),
                    ],
                  );
                },
              ),
            ),
          ),
        ),
      ),
    );
  }
}
