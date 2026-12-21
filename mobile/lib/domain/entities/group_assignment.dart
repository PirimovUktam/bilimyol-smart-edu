class GroupAssignment {
  final String id;
  final String groupId;
  final String? groupName;
  final String title;
  final String? description;
  final String? courseId;
  final String? lessonId;
  final DateTime? dueAt;
  final String status;
  final DateTime? createdAt;

  const GroupAssignment({
    required this.id,
    required this.groupId,
    this.groupName,
    required this.title,
    this.description,
    this.courseId,
    this.lessonId,
    this.dueAt,
    this.status = 'active',
    this.createdAt,
  });

  bool get isOverdue =>
      dueAt != null && dueAt!.isBefore(DateTime.now()) && status == 'active';

  static DateTime? _parseDate(Object? raw) {
    if (raw is! String || raw.trim().isEmpty) return null;
    return DateTime.tryParse(raw.trim());
  }

  factory GroupAssignment.fromRow(Map<String, dynamic> row) {
    String? groupName = row['group_name'] as String?;
    final nestedGroup = row['learning_groups'];
    if ((groupName == null || groupName.trim().isEmpty) && nestedGroup is Map) {
      groupName = nestedGroup['name'] as String?;
    }
    return GroupAssignment(
      id: (row['id'] ?? '').toString(),
      groupId: (row['group_id'] ?? '').toString(),
      groupName: groupName?.trim().isNotEmpty == true ? groupName!.trim() : null,
      title: (row['title'] as String?)?.trim() ?? '',
      description: (row['description'] as String?)?.trim(),
      courseId: (row['course_id'] as String?)?.trim(),
      lessonId: (row['lesson_id'] as String?)?.trim(),
      dueAt: _parseDate(row['due_at']),
      status: (row['status'] as String?)?.trim() ?? 'active',
      createdAt: _parseDate(row['created_at']),
    );
  }
}
