#!/usr/bin/env node
/**
 * BilimYo‘l Smart Edu — Read-Only Supabase Schema Drift & Migration Contract Verifier (`FIX-P1-13` & `FIX-P2-24`)
 *
 * Modes:
 *   1. Offline Static Gate (default: `node scripts/verify-supabase-schema-contract.mjs`):
 *      - Verifies every post-baseline forward migration (`>= 20261124000100`, `#27..#N`)
 *        has a strictly monotonic 14-digit timestamp prefix and is wrapped in explicit
 *        `BEGIN; ... COMMIT;` transaction boundaries.
 *      - Verifies every client `.rpc('...')` call across Web (`src/`) and Flutter (`mobile/lib/`)
 *        resolves to a defined SQL function in `supabase/migrations/`.
 *      - Verifies `EXPECTED_SUPABASE_SCHEMA_VERSION` in `src/core/config/schemaContract.ts`
 *        matches the latest migration timestamp in `supabase/migrations/`.
 *
 *   2. Live Read-Only Pre-Cutover / CI Gate (`--live --url <SUPABASE_URL> --anon-key <ANON_KEY>`):
 *      - Fails closed immediately (0 network calls) if a `service_role` or `sb_secret_*` key is supplied.
 *      - Queries `GET /rest/v1/` (`Accept: application/openapi+json`) under `anon`
 *        (`openapi-mode = "follow-privileges"`): verifies `anon`-callable bootstrap RPCs
 *        (`/rpc/get_app_client_config`, `/rpc/get_schema_contract_status`) are exposed while
 *        privileged admin/internal surfaces (`/admin_lessons`, `/ai_practice_items`,
 *        `/rpc/handle_new_user`) remain unexposed to `anon`.
 *      - Queries `POST /rest/v1/rpc/get_schema_contract_status` (`{}`) strictly read-only
 *        to verify all `authenticated` + `anon` RPC signatures and `security_barrier` views exist
 *        in `pg_catalog` with `schema_version >= EXPECTED_SUPABASE_SCHEMA_VERSION`,
 *        `required_rpcs_present === true`, `required_views_present === true`, and `missing_contracts === []`.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FORWARD_BASELINE_PREFIX = '20261124000100';

const REQUIRED_PUBLIC_RPCS = [
  'admin_archive_course',
  'admin_archive_lesson',
  'admin_archive_question',
  'admin_archive_skill',
  'admin_save_lesson',
  'admin_save_question',
  'admin_update_user_role',
  'advance_placement',
  'can_open_math_lesson',
  'complete_lesson',
  'complete_reinforcement',
  'consume_tutor_quota',
  'get_app_client_config',
  'get_completed_roadmap_node_ids',
  'get_math_progression',
  'get_mistake_feedback',
  'get_schema_contract_status',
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
];

const REQUIRED_ANON_OPENAPI_RPCS = [
  'get_app_client_config',
  'get_schema_contract_status',
];

const FORBIDDEN_ANON_OPENAPI_PATHS = [
  '/admin_lessons',
  '/admin_questions',
  '/ai_practice_items',
  '/rpc/admin_save_lesson',
  '/rpc/handle_new_user',
  '/rpc/promote_user_to_admin',
];

function walkSourceFiles(dir, extensions) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name === '__tests__' || entry.name === 'node_modules' || entry.name === 'build') continue;
      out.push(...walkSourceFiles(full, extensions));
    } else if (entry.isFile() && extensions.some((ext) => entry.name.endsWith(ext))) {
      if (entry.name.endsWith('.test.ts') || entry.name.endsWith('.test.tsx') || entry.name.endsWith('.spec.ts') || entry.name.endsWith('_test.dart')) {
        continue;
      }
      out.push(full);
    }
  }
  return out;
}

function isPrivilegedSupabaseKey(rawKey) {
  const trimmed = String(rawKey ?? '').trim();
  if (!trimmed) return false;
  if (/^sb_secret_/i.test(trimmed)) return true;
  if (/service_role/i.test(trimmed)) return true;
  const parts = trimmed.split('.');
  if (parts.length !== 3) return false;
  try {
    const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const padded = b64.padEnd(b64.length + ((4 - (b64.length % 4)) % 4), '=');
    const payload = JSON.parse(Buffer.from(padded, 'base64').toString('utf8'));
    return typeof payload?.role === 'string' && payload.role.trim().toLowerCase() === 'service_role';
  } catch {
    return false;
  }
}

function stripSqlCommentsToText(sql) {
  return sql
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .split(/\r?\n/)
    .map((line) => line.replace(/--.*$/, ''))
    .join('\n');
}

function stripSqlComments(sql) {
  return stripSqlCommentsToText(sql)
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function normalizeSqlArgTypes(rawArgs) {
  const trimmed = String(rawArgs ?? '').trim();
  if (!trimmed) return '';
  const parts = [];
  let depth = 0;
  let current = '';
  for (let i = 0; i < trimmed.length; i += 1) {
    const ch = trimmed[i];
    if (ch === '(') depth += 1;
    else if (ch === ')') depth = Math.max(0, depth - 1);
    if (ch === ',' && depth === 0) {
      parts.push(current);
      current = '';
    } else {
      current += ch;
    }
  }
  if (current.trim()) parts.push(current);

  return parts
    .map((rawPart) => {
      let p = rawPart
        .replace(/\bDEFAULT\b[\s\S]*$/i, '')
        .replace(/=\s*[^,]+$/i, '')
        .trim()
        .replace(/^(?:IN|OUT|INOUT|VARIADIC)\s+/i, '')
        .trim();
      const tokens = p.split(/\s+/).filter(Boolean);
      const typeStr = (tokens.length >= 2 ? tokens.slice(1).join(' ') : tokens[0] || '')
        .toLowerCase()
        .replace(/^pg_catalog\./, '')
        .replace(/\bint4\b|\bint\b/g, 'integer')
        .replace(/\bbool\b/g, 'boolean')
        .replace(/\btimestamptz\b/g, 'timestamp with time zone')
        .replace(/\s+/g, ' ')
        .trim();
      return typeStr;
    })
    .filter(Boolean)
    .join(',');
}

export function computeActivePublicFunctionsFromSqlList(sqlList) {
  const overloadsByFn = new Map();
  const fnLifecycleRe =
    /\b(CREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION|DROP\s+FUNCTION(?:\s+IF\s+EXISTS)?)\s+([a-zA-Z0-9_]+\.)?([a-zA-Z0-9_]+)\s*(?:\(([\s\S]*?)\))?/gi;

  for (const rawSql of sqlList) {
    const cleanSql = stripSqlCommentsToText(rawSql);
    for (const m of cleanSql.matchAll(fnLifecycleRe)) {
      const verb = m[1].toUpperCase();
      const schemaPrefix = (m[2] || 'public.').replace(/\.$/, '').toLowerCase();
      if (schemaPrefix !== 'public') continue;

      const fnName = m[3].toLowerCase();
      const hasParenArgs = m[4] !== undefined;
      const sigKey = hasParenArgs ? normalizeSqlArgTypes(m[4]) : '*';

      if (verb.startsWith('CREATE')) {
        if (!overloadsByFn.has(fnName)) overloadsByFn.set(fnName, new Set());
        overloadsByFn.get(fnName).add(sigKey);
      } else if (verb.startsWith('DROP')) {
        if (!hasParenArgs || sigKey === '*') {
          overloadsByFn.delete(fnName);
        } else if (overloadsByFn.has(fnName)) {
          const set = overloadsByFn.get(fnName);
          set.delete(sigKey);
          if (set.size === 0) {
            overloadsByFn.delete(fnName);
          }
        }
      }
    }
  }

  return new Set(overloadsByFn.keys());
}

export function runStaticVerification() {
  const migrationsDir = path.join(ROOT_DIR, 'supabase', 'migrations');
  const migrationFiles = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();

  if (migrationFiles.length === 0) {
    throw new Error('No SQL migrations found in supabase/migrations.');
  }

  let prevTimestamp = '';
  const migrationSqlList = [];

  for (const file of migrationFiles) {
    const match = /^(\d{14})_[a-z0-9_]+\.sql$/.exec(file);
    if (!match) {
      throw new Error(`Invalid migration filename format: ${file} (expected 14-digit YYYYMMDDHHMMSS_slug.sql).`);
    }
    const ts = match[1];
    if (prevTimestamp && ts <= prevTimestamp) {
      throw new Error(`Non-monotonic migration timestamp: ${file} (${ts} <= ${prevTimestamp}).`);
    }
    prevTimestamp = ts;

    const rawSql = fs.readFileSync(path.join(migrationsDir, file), 'utf8');
    migrationSqlList.push(rawSql);

    if (ts >= FORWARD_BASELINE_PREFIX) {
      const statements = stripSqlComments(rawSql);
      if (statements.length < 2) {
        throw new Error(`Forward migration ${file} is empty.`);
      }
      const first = statements[0].toUpperCase();
      const last = statements[statements.length - 1].toUpperCase();
      if (!/^BEGIN\s*;?$/.test(first) || !/^COMMIT\s*;?$/.test(last)) {
        throw new Error(
          `Forward migration ${file} must be wrapped in explicit BEGIN; ... COMMIT; (got first="${statements[0]}", last="${statements[statements.length - 1]}").`,
        );
      }
    }
  }

  const definedPublicFunctions = computeActivePublicFunctionsFromSqlList(migrationSqlList);

  const latestMigrationVersion = prevTimestamp;
  const schemaContractPath = path.join(ROOT_DIR, 'src', 'core', 'config', 'schemaContract.ts');
  const schemaContractSrc = fs.readFileSync(schemaContractPath, 'utf8');
  const versionMatch = /EXPECTED_SUPABASE_SCHEMA_VERSION\s*=\s*['"](\d{14})['"]/.exec(schemaContractSrc);
  if (!versionMatch) {
    throw new Error('Could not parse EXPECTED_SUPABASE_SCHEMA_VERSION in src/core/config/schemaContract.ts.');
  }
  if (versionMatch[1] !== latestMigrationVersion) {
    throw new Error(
      `EXPECTED_SUPABASE_SCHEMA_VERSION (${versionMatch[1]}) does not match latest migration timestamp (${latestMigrationVersion}).`,
    );
  }

  for (const reqRpc of REQUIRED_PUBLIC_RPCS) {
    if (!definedPublicFunctions.has(reqRpc.toLowerCase())) {
      throw new Error(`Required RPC "${reqRpc}" is never defined across supabase/migrations/*.sql.`);
    }
  }

  // Scan Web, Flutter, and Edge Function production source for `.rpc('name')` calls
  const clientFiles = [
    ...walkSourceFiles(path.join(ROOT_DIR, 'src'), ['.ts', '.tsx']),
    ...walkSourceFiles(path.join(ROOT_DIR, 'mobile', 'lib'), ['.dart']),
    ...walkSourceFiles(path.join(ROOT_DIR, 'supabase', 'functions'), ['.ts']),
  ];
  const rpcCallRe = /\.rpc(?:<[^>]*>)?\(\s*['"]([a-zA-Z0-9_]+)['"]/g;
  const retiredIntentionalGuards = new Set(['save_placement_attempt', 'evaluate_placement_answer']);

  const clientRpcs = new Set();
  for (const file of clientFiles) {
    const content = fs.readFileSync(file, 'utf8');
    for (const m of content.matchAll(rpcCallRe)) {
      const rpcName = m[1].toLowerCase();
      if (retiredIntentionalGuards.has(rpcName)) continue;
      clientRpcs.add(rpcName);
      if (!definedPublicFunctions.has(rpcName)) {
        throw new Error(
          `Client RPC "${rpcName}" referenced in ${path.relative(ROOT_DIR, file)} is absent from supabase/migrations/*.sql.`,
        );
      }
    }
  }

  return {
    migrationCount: migrationFiles.length,
    latestMigrationVersion,
    verifiedClientRpcCount: clientRpcs.size,
  };
}

function parseArgs(argv) {
  const opts = { live: false, url: '', anonKey: '' };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--live') {
      opts.live = true;
    } else if (arg === '--url' && argv[i + 1]) {
      opts.url = argv[++i];
    } else if (arg.startsWith('--url=')) {
      opts.url = arg.slice('--url='.length);
    } else if (arg === '--anon-key' && argv[i + 1]) {
      opts.anonKey = argv[++i];
    } else if (arg.startsWith('--anon-key=')) {
      opts.anonKey = arg.slice('--anon-key='.length);
    }
  }
  if (!opts.url) opts.url = process.env.SUPABASE_URL || process.env.E2E_SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
  if (!opts.anonKey) {
    opts.anonKey =
      process.env.SUPABASE_ANON_KEY || process.env.E2E_SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '';
  }
  return opts;
}

async function runLiveVerification(rawUrl, rawAnonKey, expectedVersion) {
  const baseUrl = String(rawUrl ?? '').trim().replace(/\/+$/, '');
  const anonKey = String(rawAnonKey ?? '').trim();

  if (!baseUrl || !anonKey) {
    throw new Error('Missing --url / SUPABASE_URL or --anon-key / SUPABASE_ANON_KEY for --live schema verification.');
  }
  if (isPrivilegedSupabaseKey(anonKey)) {
    throw new Error(
      'Refusing privileged service_role / sb_secret_* key in read-only schema verifier. Supply the public anon/publishable key only.',
    );
  }
  const validHosted = /^https:\/\/[a-z0-9][a-z0-9-]*\.supabase\.co$/i.test(baseUrl);
  const validLoopback = /^http:\/\/(?:127\.0\.0\.1|localhost):\d{1,5}$/i.test(baseUrl);
  if (!validHosted && !validLoopback) {
    throw new Error(`Untrusted SUPABASE_URL "${baseUrl}" (expected https://<project>.supabase.co or loopback http://127.0.0.1:<port>).`);
  }

  const commonHeaders = {
    apikey: anonKey,
    Authorization: `Bearer ${anonKey}`,
  };

  // 1. Read-only PostgREST OpenAPI introspection
  const openApiRes = await fetch(`${baseUrl}/rest/v1/`, {
    method: 'GET',
    headers: {
      ...commonHeaders,
      Accept: 'application/openapi+json',
    },
    signal: AbortSignal.timeout(15_000),
  });
  if (!openApiRes.ok) {
    throw new Error(`OpenAPI schema GET /rest/v1/ failed with HTTP ${openApiRes.status}.`);
  }
  const openApi = await openApiRes.json();
  const paths = openApi && typeof openApi.paths === 'object' && openApi.paths ? Object.keys(openApi.paths) : [];
  const pathSet = new Set(paths);

  const missingOpenApi = [];
  for (const rpc of REQUIRED_ANON_OPENAPI_RPCS) {
    if (!pathSet.has(`/rpc/${rpc}`)) {
      missingOpenApi.push(`/rpc/${rpc}`);
    }
  }
  if (missingOpenApi.length > 0) {
    throw new Error(`Live PostgREST anon OpenAPI drift — missing public bootstrap RPCs: ${missingOpenApi.join(', ')}`);
  }

  const leakedAnonPaths = FORBIDDEN_ANON_OPENAPI_PATHS.filter((forbidden) => pathSet.has(forbidden));
  if (leakedAnonPaths.length > 0) {
    throw new Error(
      `Live PostgREST anon privilege leak — restricted paths exposed to anon OpenAPI: ${leakedAnonPaths.join(', ')}`,
    );
  }

  // 2. Read-only get_schema_contract_status RPC check
  const rpcRes = await fetch(`${baseUrl}/rest/v1/rpc/get_schema_contract_status`, {
    method: 'POST',
    headers: {
      ...commonHeaders,
      'Content-Type': 'application/json',
    },
    body: '{}',
    signal: AbortSignal.timeout(15_000),
  });
  if (!rpcRes.ok) {
    throw new Error(`POST /rest/v1/rpc/get_schema_contract_status failed with HTTP ${rpcRes.status}.`);
  }
  const statusPayload = await rpcRes.json();
  const remoteVersion = typeof statusPayload?.schema_version === 'string' ? statusPayload.schema_version : '';
  if (!/^\d{14}$/.test(remoteVersion) || remoteVersion < expectedVersion) {
    throw new Error(
      `Schema version drift: remote schema_version="${remoteVersion}" < required "${expectedVersion}".`,
    );
  }
  if (
    statusPayload.required_rpcs_present !== true ||
    statusPayload.required_views_present !== true ||
    ('required_tables_present' in statusPayload && statusPayload.required_tables_present !== true)
  ) {
    throw new Error(
      `Remote schema contract unhealthy: ${JSON.stringify(statusPayload)}`,
    );
  }
  if (Array.isArray(statusPayload.missing_contracts) && statusPayload.missing_contracts.length > 0) {
    throw new Error(
      `Remote database reported missing contracts: ${statusPayload.missing_contracts.join(', ')}`,
    );
  }

  return { remoteVersion, openApiPathCount: pathSet.size };
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.live && isPrivilegedSupabaseKey(args.anonKey)) {
    throw new Error(
      'Refusing privileged service_role / sb_secret_* key in read-only schema verifier. Supply the public anon/publishable key only.',
    );
  }

  const staticSummary = runStaticVerification();
  console.log(
    `[OK static-schema-contract] migrations=${staticSummary.migrationCount} latest=${staticSummary.latestMigrationVersion} client_rpcs=${staticSummary.verifiedClientRpcCount}`,
  );

  if (args.live) {
    const liveSummary = await runLiveVerification(args.url, args.anonKey, staticSummary.latestMigrationVersion);
    console.log(
      `[OK live-schema-contract] remote_version=${liveSummary.remoteVersion} openapi_paths=${liveSummary.openApiPathCount}`,
    );
  }
}

const isCliEntrypoint =
  typeof process.argv[1] === 'string' &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isCliEntrypoint) {
  main().catch((err) => {
    console.error(`[FAIL schema-contract] ${err instanceof Error ? err.message : String(err)}`);
    process.exitCode = 1;
  });
}
