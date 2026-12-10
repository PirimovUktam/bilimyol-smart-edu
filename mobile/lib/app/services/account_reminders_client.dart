import '../../core/config/supabase_config.dart';

/// Application-scoped helper for reading and updating account-level learning
/// reminder preferences without importing SupabaseConfig from feature widgets.
Future<bool?> loadAccountLearningReminders() async {
  final client = SupabaseConfig.client;
  final userId = client?.auth.currentUser?.id;
  if (client == null || userId == null) return null;
  final row = await client
      .from('user_preferences')
      .select('notifications_enabled')
      .eq('user_id', userId)
      .maybeSingle();
  if (client.auth.currentUser?.id != userId) return null;
  return row?['notifications_enabled'] as bool? ?? true;
}

Future<bool> saveAccountLearningReminders(bool enabled) async {
  final client = SupabaseConfig.client;
  if (client == null) throw StateError('No auth client.');
  return client.rpc<bool>(
    'set_learning_reminders',
    params: {'p_enabled': enabled},
  );
}
