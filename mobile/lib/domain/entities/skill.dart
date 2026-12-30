import '../../core/l10n/course_localization.dart';

class Skill {
  final String id;
  final String courseId;
  final String name;
  final String? nameRu;
  final String code;
  final String description;
  final String? descriptionRu;
  final int order;
  final String iconName;

  const Skill({
    required this.id,
    required this.courseId,
    required this.name,
    this.nameRu,
    required this.code,
    required this.description,
    this.descriptionRu,
    required this.order,
    required this.iconName,
  });

  String localizedName(String uiLocale) =>
      localizedSkillName(id, name, uiLocale, nameRu: nameRu);

  String localizedDescription(String uiLocale) => localizedSkillDescription(
    id,
    description,
    uiLocale,
    descriptionRu: descriptionRu,
  );
}
