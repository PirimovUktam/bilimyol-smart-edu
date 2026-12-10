import 'package:flutter/material.dart';

import '../../core/l10n/app_strings.dart';
import '../../domain/entities/learner_profile.dart';

List<({String title, String desc, IconData icon, bool earned})> progressBadges(
  LearnerProfile profile,
  AppStrings s,
) => [
  (
    title: s.badgeFirstStepTitle,
    desc: s.badgeFirstStepDesc,
    icon: Icons.flag_rounded,
    earned: profile.completedLessonIds.isNotEmpty,
  ),
  (
    title: s.badge3DayStreakTitle,
    desc: s.badge3DayStreakDesc,
    icon: Icons.local_fire_department_rounded,
    earned: profile.streakDays >= 7,
  ),
  (
    title: s.badgeExpertTitle,
    desc: s.badgeExpertDesc,
    icon: Icons.auto_awesome_rounded,
    earned: profile.xp >= 100,
  ),
  (
    title: s.badgeMasterTitle,
    desc: s.badgeMasterDesc,
    icon: Icons.workspace_premium_rounded,
    earned: profile.completedLessonIds.length >= 5,
  ),
];
