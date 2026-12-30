import 'package:flutter/material.dart';
import '../../domain/entities/course.dart';
import '../constants/app_colors.dart';
import '../theme/app_semantic_colors.dart';

IconData subjectIcon(SubjectType subject) => switch (subject) {
  SubjectType.mathematics => Icons.calculate_outlined,
  SubjectType.english => Icons.translate_rounded,
  SubjectType.it => Icons.computer_rounded,
  SubjectType.logic => Icons.psychology_outlined,
  SubjectType.physics => Icons.science_rounded,
  SubjectType.turkish => Icons.record_voice_over_rounded,
};

class SubjectVisual {
  final Color accent;
  final Color softBg;
  final Color border;
  final Color bar;
  final IconData icon;

  const SubjectVisual({
    required this.accent,
    required this.softBg,
    required this.border,
    required this.bar,
    required this.icon,
  });
}

SubjectVisual subjectVisual(SubjectType subject, AppSemanticColors c) {
  final tone = AppColors.subject(subject.name, isDark: c.isDark);
  return SubjectVisual(
    accent: tone.accent,
    softBg: tone.softBg,
    border: tone.accent.withValues(alpha: 0.28),
    bar: tone.bar,
    icon: subjectIcon(subject),
  );
}

