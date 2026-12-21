import '../../core/auth/demo_session.dart';
import '../../core/config/supabase_config.dart';
import '../../domain/entities/group_assignment.dart';

abstract interface class IGroupAssignmentsService {
  Future<List<GroupAssignment>> listStudentAssignments();
}

class SupabaseGroupAssignmentsService implements IGroupAssignmentsService {
  const SupabaseGroupAssignmentsService();

  @override
  Future<List<GroupAssignment>> listStudentAssignments() async {
    if (!SupabaseConfig.hasRemoteConfiguration || demoSessionActive.value) {
      return const [];
    }
    final client = SupabaseConfig.client;
    if (client == null || client.auth.currentUser == null) {
      return const [];
    }

    List<dynamic> rows;
    try {
      rows = await client
          .from('group_assignments')
          .select(
            'id, group_id, title, description, course_id, lesson_id, due_at, status, created_at, learning_groups(name)',
          )
          .eq('status', 'active')
          .order('due_at', ascending: true, nullsFirst: false)
          .order('created_at', ascending: false);
    } catch (_) {
      // Fallback without nested group join if join permissions are restricted.
      rows = await client
          .from('group_assignments')
          .select(
            'id, group_id, title, description, course_id, lesson_id, due_at, status, created_at',
          )
          .eq('status', 'active')
          .order('due_at', ascending: true, nullsFirst: false)
          .order('created_at', ascending: false);
    }

    return rows
        .whereType<Map>()
        .map((row) => GroupAssignment.fromRow(Map<String, dynamic>.from(row)))
        .where((item) => item.id.isNotEmpty && item.title.isNotEmpty)
        .toList(growable: false);
  }
}
