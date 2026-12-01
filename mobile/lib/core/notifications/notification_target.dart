class NotificationTarget {
  const NotificationTarget({
    required this.id,
    required this.recipient,
    this.courseId,
    this.lessonId,
  });

  final String id;
  final String recipient;
  final String? courseId;
  final String? lessonId;

  bool belongsTo(String? accountId) => recipient == accountId;

  static final _identifier = RegExp(r'^[A-Za-z0-9][A-Za-z0-9_-]{0,159}$');

  static NotificationTarget? parse(Map<String, dynamic> data) {
    final id = _readId(data['notificationId']);
    final recipient = _readId(data['recipient']);
    final courseId = _readId(data['courseId']);
    final lessonId = _readId(data['lessonId']);
    if (id == null || recipient == null) return null;

    switch (data['kind']) {
      case 'lesson' when courseId != null && lessonId != null:
        return NotificationTarget(
          id: id,
          recipient: recipient,
          courseId: courseId,
          lessonId: lessonId,
        );
      case 'roadmap' when data['courseId'] == null || courseId != null:
        return NotificationTarget(
          id: id,
          recipient: recipient,
          courseId: courseId,
        );
      default:
        return null;
    }
  }

  static String? _readId(Object? value) =>
      value is String && _identifier.hasMatch(value) ? value : null;
}
