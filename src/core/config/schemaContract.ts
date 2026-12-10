import { isPlainRecord } from '@/core/utils/typeGuards';

export const EXPECTED_SUPABASE_SCHEMA_VERSION = '20261210210100';
export const MIN_REQUIRED_SUPABASE_SCHEMA_VERSION = '20261210180100';

export const REQUIRED_PUBLIC_RPCS = [
  'admin_archive_course',
  'admin_archive_lesson',
  'admin_archive_question',
  'admin_archive_skill',
  'admin_save_lesson',
  'admin_save_question',
  'admin_update_user_role',
  'advance_placement',
  'can_open_math_lesson',
  'claim_learning_push_reminders',
  'complete_lesson',
  'complete_reinforcement',
  'consume_tutor_quota',
  'get_app_client_config',
  'get_completed_roadmap_node_ids',
  'get_math_progression',
  'get_mistake_feedback',
  'get_schema_contract_status',
  'learning_push_target',
  'log_ai_tutor_event',
  'recalculate_skill_scores',
  'record_learning_activity',
  'record_session_heartbeat',
  'release_tutor_quota_slot',
  'save_course_learning_plan',
  'set_learning_reminders',
  'submit_ai_practice_attempt',
  'submit_answer_attempt',
  'tutor_mistake_context',
] as const;

export const REQUIRED_PUBLIC_VIEWS = [
  'learner_lessons',
  'learner_questions',
  'learner_generated_lessons',
  'admin_lessons',
  'admin_questions',
] as const;

export interface SchemaContractCheckResult {
  ok: boolean;
  schemaVersion: string | null;
  reasons: string[];
}

export interface SchemaContractRpcClient {
  rpc: (
    fn: 'get_schema_contract_status',
    args?: Record<string, never>,
  ) => PromiseLike<{ data: unknown; error: { message?: string } | null }>;
}

export function evaluateSchemaContractStatus(
  payload: unknown,
  expectedMinVersion = EXPECTED_SUPABASE_SCHEMA_VERSION,
): SchemaContractCheckResult {
  if (!isPlainRecord(payload)) {
    return {
      ok: false,
      schemaVersion: null,
      reasons: ['Invalid or empty get_schema_contract_status payload.'],
    };
  }

  const rawVersion = typeof payload.schema_version === 'string' ? payload.schema_version.trim() : '';
  const schemaVersion = /^\d{14}$/.test(rawVersion) ? rawVersion : null;
  const reasons: string[] = [];

  if (!schemaVersion) {
    reasons.push(`Missing or malformed 14-digit schema_version (got ${JSON.stringify(payload.schema_version)}).`);
  } else if (schemaVersion < expectedMinVersion) {
    reasons.push(
      `Remote Supabase schema_version ${schemaVersion} is older than client requirement ${expectedMinVersion}.`,
    );
  }

  if (payload.required_rpcs_present !== true) {
    reasons.push('Remote database reported required_rpcs_present !== true.');
  }

  if (payload.required_views_present !== true) {
    reasons.push('Remote database reported required_views_present !== true.');
  }

  if (payload.required_tables_present !== true) {
    reasons.push('Remote database reported required_tables_present !== true.');
  }

  if (Array.isArray(payload.missing_contracts) && payload.missing_contracts.length > 0) {
    const missing = payload.missing_contracts
      .filter((entry): entry is string => typeof entry === 'string' && entry.trim().length > 0)
      .join(', ');
    if (missing) {
      reasons.push(`Missing database contracts: ${missing}`);
    }
  }

  return {
    ok: reasons.length === 0,
    schemaVersion,
    reasons,
  };
}

export async function verifyRemoteSchemaContract(
  client: SchemaContractRpcClient,
  expectedMinVersion = EXPECTED_SUPABASE_SCHEMA_VERSION,
): Promise<SchemaContractCheckResult> {
  try {
    const { data, error } = await client.rpc('get_schema_contract_status');
    if (error) {
      return {
        ok: false,
        schemaVersion: null,
        reasons: [
          `get_schema_contract_status RPC failed: ${error.message || 'unknown PostgREST error'}`,
        ],
      };
    }
    return evaluateSchemaContractStatus(data, expectedMinVersion);
  } catch (err) {
    return {
      ok: false,
      schemaVersion: null,
      reasons: [
        `get_schema_contract_status transport error: ${err instanceof Error ? err.message : 'network failure'}`,
      ],
    };
  }
}
