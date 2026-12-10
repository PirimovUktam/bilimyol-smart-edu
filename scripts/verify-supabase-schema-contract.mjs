#!/usr/bin/env node
/**
 * BilimYo‘l Smart Edu — Read-Only Supabase Schema Drift & Migration Contract Verifier (`FIX-P1-13` & `FIX-P2-24`)
 *
 * Modes:
 *   1. Offline Static Gate (default: `node scripts/verify-supabase-schema-contract.mjs`):
 *      - Verifies every post-baseline forward migration (`>= 20261210010100`, `#34..#N`)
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
const FORWARD_BASELINE_PREFIX = '20261210010100';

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

export function isPrivilegedSupabaseKey(rawKey) {
  const trimmed = String(rawKey ?? '').trim();
  if (!trimmed) return false;
  if (/\bsb_secret_/i.test(trimmed)) return true;
  if (/service_role/i.test(trimmed)) return true;
  const tokenCandidate = trimmed.replace(/^Bearer\s+/i, '').trim();
  const parts = tokenCandidate.split('.');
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

function stripSqlCommentsToText(rawSql) {
  let out = '';
  let i = 0;
  const n = rawSql.length;

  while (i < n) {
    const ch = rawSql[i];

    if (ch === '-' && rawSql[i + 1] === '-') {
      i += 2;
      while (i < n && rawSql[i] !== '\n') i += 1;
      out += '\n';
      continue;
    }

    if (ch === '/' && rawSql[i + 1] === '*') {
      let depth = 1;
      i += 2;
      while (i < n && depth > 0) {
        if (rawSql[i] === '/' && rawSql[i + 1] === '*') {
          depth += 1;
          i += 2;
        } else if (rawSql[i] === '*' && rawSql[i + 1] === '/') {
          depth -= 1;
          i += 2;
        } else {
          i += 1;
        }
      }
      out += ' ';
      continue;
    }

    if (
      (ch === 'E' || ch === 'e') &&
      rawSql[i + 1] === "'" &&
      (i === 0 || !/[a-zA-Z0-9_$]/.test(rawSql[i - 1]))
    ) {
      out += rawSql.slice(i, i + 2);
      i += 2;
      while (i < n) {
        const qch = rawSql[i];
        if (qch === '\\' && i + 1 < n) {
          out += rawSql.slice(i, i + 2);
          i += 2;
          continue;
        }
        out += qch;
        i += 1;
        if (qch === "'") {
          if (rawSql[i] === "'") {
            out += rawSql[i];
            i += 1;
          } else {
            break;
          }
        }
      }
      continue;
    }

    if (ch === "'") {
      out += ch;
      i += 1;
      while (i < n) {
        const qch = rawSql[i];
        out += qch;
        i += 1;
        if (qch === "'") {
          if (rawSql[i] === "'") {
            out += rawSql[i];
            i += 1;
          } else {
            break;
          }
        }
      }
      continue;
    }

    if (ch === '"') {
      out += ch;
      i += 1;
      while (i < n) {
        const dch = rawSql[i];
        out += dch;
        i += 1;
        if (dch === '"') {
          if (rawSql[i] === '"') {
            out += rawSql[i];
            i += 1;
          } else {
            break;
          }
        }
      }
      continue;
    }

    if (ch === '$') {
      const tagMatch = /^\$(?:[a-zA-Z_][a-zA-Z0-9_]*)?\$/.exec(rawSql.slice(i));
      if (tagMatch) {
        const tag = tagMatch[0];
        out += tag;
        i += tag.length;
        const closeIdx = rawSql.indexOf(tag, i);
        if (closeIdx === -1) {
          out += rawSql.slice(i);
          i = n;
        } else {
          out += rawSql.slice(i, closeIdx + tag.length);
          i = closeIdx + tag.length;
        }
        continue;
      }
    }

    out += ch;
    i += 1;
  }

  return out;
}

export function splitTopLevelSqlStatements(rawSql) {
  const statements = [];
  let current = '';
  let i = 0;
  const n = rawSql.length;

  while (i < n) {
    const ch = rawSql[i];

    // Single-line comment: -- ... \n
    if (ch === '-' && rawSql[i + 1] === '-') {
      i += 2;
      while (i < n && rawSql[i] !== '\n') i += 1;
      current += '\n';
      continue;
    }

    // Block comment: /* ... */ (PostgreSQL supports nested block comments)
    if (ch === '/' && rawSql[i + 1] === '*') {
      let depth = 1;
      i += 2;
      while (i < n && depth > 0) {
        if (rawSql[i] === '/' && rawSql[i + 1] === '*') {
          depth += 1;
          i += 2;
        } else if (rawSql[i] === '*' && rawSql[i + 1] === '/') {
          depth -= 1;
          i += 2;
        } else {
          i += 1;
        }
      }
      current += ' ';
      continue;
    }

    // PostgreSQL escape string literal: E'...' / e'...'
    if (
      (ch === 'E' || ch === 'e') &&
      rawSql[i + 1] === "'" &&
      (i === 0 || !/[a-zA-Z0-9_$]/.test(rawSql[i - 1]))
    ) {
      current += rawSql.slice(i, i + 2);
      i += 2;
      while (i < n) {
        const qch = rawSql[i];
        if (qch === '\\' && i + 1 < n) {
          current += rawSql.slice(i, i + 2);
          i += 2;
          continue;
        }
        current += qch;
        i += 1;
        if (qch === "'") {
          if (rawSql[i] === "'") {
            current += rawSql[i];
            i += 1;
          } else {
            break;
          }
        }
      }
      continue;
    }

    // Single-quoted string literal: '...'
    if (ch === "'") {
      current += ch;
      i += 1;
      while (i < n) {
        const qch = rawSql[i];
        current += qch;
        i += 1;
        if (qch === "'") {
          if (rawSql[i] === "'") {
            current += rawSql[i];
            i += 1;
          } else {
            break;
          }
        }
      }
      continue;
    }

    // Double-quoted identifier: "..."
    if (ch === '"') {
      current += ch;
      i += 1;
      while (i < n) {
        const dch = rawSql[i];
        current += dch;
        i += 1;
        if (dch === '"') {
          if (rawSql[i] === '"') {
            current += rawSql[i];
            i += 1;
          } else {
            break;
          }
        }
      }
      continue;
    }

    // Dollar-quoted body: $$...$$ or $tag$...$tag$
    if (ch === '$') {
      const tagMatch = /^\$(?:[a-zA-Z_][a-zA-Z0-9_]*)?\$/.exec(rawSql.slice(i));
      if (tagMatch) {
        const tag = tagMatch[0];
        current += tag;
        i += tag.length;
        const closeIdx = rawSql.indexOf(tag, i);
        if (closeIdx === -1) {
          current += rawSql.slice(i);
          i = n;
        } else {
          current += rawSql.slice(i, closeIdx + tag.length);
          i = closeIdx + tag.length;
        }
        continue;
      }
    }

    if (ch === ';') {
      const trimmed = current.trim();
      if (trimmed) statements.push(trimmed);
      current = '';
      i += 1;
      continue;
    }

    current += ch;
    i += 1;
  }

  const trailing = current.trim();
  if (trailing) statements.push(trailing);
  return statements;
}

export function validateSingleTransactionMigration(rawSql, file) {
  const statements = splitTopLevelSqlStatements(rawSql);
  if (statements.length < 2) {
    throw new Error(`Forward migration ${file} is empty.`);
  }
  const normalizeStmt = (s) => s.replace(/\s+/g, ' ').trim().toUpperCase();
  const first = normalizeStmt(statements[0]);
  const last = normalizeStmt(statements[statements.length - 1]);
  if (!/^BEGIN(?:\s+(?:WORK|TRANSACTION))?$/.test(first) || !/^COMMIT(?:\s+(?:WORK|TRANSACTION))?$/.test(last)) {
    throw new Error(
      `Forward migration ${file} must be wrapped in explicit BEGIN; ... COMMIT; (got first="${statements[0]}", last="${statements[statements.length - 1]}").`,
    );
  }
  for (let idx = 1; idx < statements.length - 1; idx += 1) {
    const mid = normalizeStmt(statements[idx]);
    if (
      /^(?:BEGIN\b|START\s+TRANSACTION\b|COMMIT\b|END\b|ROLLBACK\b(?!\s+TO\b)|ABORT\b)/.test(
        mid,
      )
    ) {
      throw new Error(
        `Forward migration ${file} must execute in a single transaction without mid-file COMMIT/ROLLBACK/BEGIN (found "${statements[idx]}" at statement #${idx + 1}).`,
      );
    }
  }
}

const UNNAMED_SQL_TYPE_RE =
  /^(?:pg_catalog\.)?(?:timestamp\s+with(?:out)?\s+time\s+zone|time\s+with(?:out)?\s+time\s+zone|double\s+precision|character\s+varying|char\s+varying|bit\s+varying|national\s+character(?:\s+varying)?|national\s+char(?:\s+varying)?|integer|int|int2|int4|int8|bigint|smallint|serial|bigserial|numeric|decimal|real|float|float4|float8|boolean|bool|text|varchar|character|char|bpchar|uuid|json|jsonb|date|time|timetz|timestamp|timestamptz|interval|bytea|inet|cidr|macaddr|regclass|regprocedure|regtype|oid|bit|varbit|xml|tsvector|tsquery|void|record|trigger|anyelement|anyarray)(?:\[\])*$/i;

export function normalizeSqlArgTypes(rawArgs) {
  const trimmed = String(rawArgs ?? '').trim();
  if (!trimmed) return '';
  const parts = [];
  let depth = 0;
  let inSingleQuote = false;
  let current = '';
  for (let i = 0; i < trimmed.length; i += 1) {
    const ch = trimmed[i];
    if (ch === "'") {
      current += ch;
      if (inSingleQuote && trimmed[i + 1] === "'") {
        current += trimmed[i + 1];
        i += 1;
      } else {
        inSingleQuote = !inSingleQuote;
      }
      continue;
    }
    if (!inSingleQuote) {
      if (ch === '(') depth += 1;
      else if (ch === ')') depth = Math.max(0, depth - 1);
      if (ch === ',' && depth === 0) {
        parts.push(current);
        current = '';
        continue;
      }
    }
    current += ch;
  }
  if (current.trim()) parts.push(current);

  return parts
    .map((rawPart) => {
      let p = rawPart
        .replace(/\bDEFAULT\b[\s\S]*$/i, '')
        .replace(/:?=\s*[\s\S]*$/i, '')
        .trim();
      if (!p || /^OUT\s+/i.test(p)) return '';
      p = p
        .replace(/^(?:IN|INOUT|VARIADIC)\s+/i, '')
        .replace(/\(\s*\d+(?:\s*,\s*\d+)?\s*\)/g, '')
        .replace(/\[\s*\]/g, '[]')
        .replace(/\s+/g, ' ')
        .trim();
      if (!p) return '';

      let rawType;
      if (UNNAMED_SQL_TYPE_RE.test(p)) {
        rawType = p;
      } else {
        const tokens = p.split(/\s+/).filter(Boolean);
        rawType = tokens.length >= 2 ? tokens.slice(1).join(' ') : tokens[0] || '';
      }

      return rawType
        .toLowerCase()
        .replace(/^pg_catalog\./, '')
        .replace(/\bint4\b|\bint\b/g, 'integer')
        .replace(/\bint8\b/g, 'bigint')
        .replace(/\bint2\b/g, 'smallint')
        .replace(/\bfloat8\b/g, 'double precision')
        .replace(/\bfloat4\b/g, 'real')
        .replace(/\bbool\b/g, 'boolean')
        .replace(/\bvarchar\b|\bchar\s+varying\b/g, 'character varying')
        .replace(/\bvarbit\b/g, 'bit varying')
        .replace(/\btimestamptz\b/g, 'timestamp with time zone')
        .replace(/\btimetz\b/g, 'time with time zone')
        .replace(/\s+/g, ' ')
        .trim();
    })
    .filter(Boolean)
    .join(',');
}

export function computeActivePublicFunctionsFromSqlList(sqlList) {
  const overloadsByFn = new Map();
  const fnHeadRe =
    /\b(CREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION|DROP\s+FUNCTION(?:\s+IF\s+EXISTS)?)\b/gi;
  const targetNameRe = /^\s*([a-zA-Z0-9_]+\.)?([a-zA-Z0-9_]+)\s*/;

  const parseBalancedParenArgs = (src, startIdx) => {
    if (src[startIdx] !== '(') {
      return { hasParenArgs: false, rawArgContent: '', nextIdx: startIdx };
    }
    let depth = 1;
    let cursor = startIdx + 1;
    let rawArgContent = '';
    let inSingleQuote = false;
    while (cursor < src.length && depth > 0) {
      const ch = src[cursor];
      if (ch === "'") {
        rawArgContent += ch;
        if (inSingleQuote && src[cursor + 1] === "'") {
          rawArgContent += src[cursor + 1];
          cursor += 2;
          continue;
        }
        inSingleQuote = !inSingleQuote;
        cursor += 1;
        continue;
      }
      if (!inSingleQuote) {
        if (ch === '(') depth += 1;
        else if (ch === ')') depth -= 1;
      }
      if (depth > 0) rawArgContent += ch;
      cursor += 1;
    }
    return { hasParenArgs: true, rawArgContent, nextIdx: cursor };
  };

  for (const rawSql of sqlList) {
    const cleanSql = stripSqlCommentsToText(rawSql);
    for (const m of cleanSql.matchAll(fnHeadRe)) {
      const verb = m[1].toUpperCase();
      let cursor = (m.index ?? 0) + m[0].length;

      while (cursor < cleanSql.length) {
        const nameMatch = targetNameRe.exec(cleanSql.slice(cursor));
        if (!nameMatch) break;
        cursor += nameMatch[0].length;

        const schemaPrefix = (nameMatch[1] || 'public.').replace(/\.$/, '').toLowerCase();
        const fnName = nameMatch[2].toLowerCase();
        const { hasParenArgs, rawArgContent, nextIdx } = parseBalancedParenArgs(cleanSql, cursor);
        cursor = nextIdx;

        if (schemaPrefix === 'public') {
          const sigKey = hasParenArgs ? normalizeSqlArgTypes(rawArgContent) : '*';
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

        if (!verb.startsWith('DROP')) break;
        while (cursor < cleanSql.length && /\s/.test(cleanSql[cursor])) cursor += 1;
        if (cleanSql[cursor] === ',') {
          cursor += 1;
        } else {
          break;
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
      validateSingleTransactionMigration(rawSql, file);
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

  const requiredRpcSet = new Set(REQUIRED_PUBLIC_RPCS.map((r) => r.toLowerCase()));
  if (requiredRpcSet.size !== REQUIRED_PUBLIC_RPCS.length) {
    throw new Error('REQUIRED_PUBLIC_RPCS in verify-supabase-schema-contract.mjs contains duplicate entries.');
  }

  // Enforce exact REQUIRED_PUBLIC_RPCS set parity with src/core/config/schemaContract.ts
  const tsRequiredArrayMatch = /REQUIRED_PUBLIC_RPCS\s*=\s*\[([\s\S]*?)\]\s*as\s*const/.exec(schemaContractSrc);
  if (!tsRequiredArrayMatch) {
    throw new Error('Could not parse REQUIRED_PUBLIC_RPCS in src/core/config/schemaContract.ts.');
  }
  const tsRpcSet = new Set(
    [...tsRequiredArrayMatch[1].matchAll(/['"]([a-zA-Z0-9_]+)['"]/g)].map((m) => m[1].toLowerCase()),
  );
  for (const rpc of requiredRpcSet) {
    if (!tsRpcSet.has(rpc)) {
      throw new Error(`RPC "${rpc}" is in verify-supabase-schema-contract.mjs but missing from schemaContract.ts.`);
    }
  }
  for (const rpc of tsRpcSet) {
    if (!requiredRpcSet.has(rpc)) {
      throw new Error(`RPC "${rpc}" is in schemaContract.ts but missing from verify-supabase-schema-contract.mjs.`);
    }
  }

  // Enforce exact set parity with v_required_rpcs inside the latest SQL get_schema_contract_status() definition
  let latestContractStatusSql = '';
  for (const rawSql of migrationSqlList) {
    if (/FUNCTION\s+public\.get_schema_contract_status\s*\(/i.test(rawSql)) {
      latestContractStatusSql = rawSql;
    }
  }
  const sqlRpcsBlockMatch = /v_required_rpcs\s+CONSTANT\s+TEXT\[\]\s*:=\s*ARRAY\[([\s\S]*?)\]\s*;/i.exec(
    latestContractStatusSql,
  );
  if (!sqlRpcsBlockMatch) {
    throw new Error('Could not parse v_required_rpcs array in public.get_schema_contract_status() migration.');
  }
  const sqlRpcSet = new Set();
  for (const m of sqlRpcsBlockMatch[1].matchAll(/['"]public\.([a-zA-Z0-9_]+)\s*\(/g)) {
    sqlRpcSet.add(m[1].toLowerCase());
  }
  for (const rpc of requiredRpcSet) {
    if (!sqlRpcSet.has(rpc)) {
      throw new Error(`RPC "${rpc}" is in REQUIRED_PUBLIC_RPCS but omitted from SQL get_schema_contract_status().`);
    }
  }
  for (const rpc of sqlRpcSet) {
    if (!requiredRpcSet.has(rpc)) {
      throw new Error(`RPC "${rpc}" is in SQL get_schema_contract_status() but omitted from REQUIRED_PUBLIC_RPCS.`);
    }
  }

  for (const reqRpc of requiredRpcSet) {
    if (!definedPublicFunctions.has(reqRpc)) {
      throw new Error(`Required RPC "${reqRpc}" is not an active public function across supabase/migrations/*.sql.`);
    }
  }

  // Scan Web, Flutter, and Edge Function production source for `.rpc('name')` calls (including nested generics)
  const clientFiles = [
    ...walkSourceFiles(path.join(ROOT_DIR, 'src'), ['.ts', '.tsx']),
    ...walkSourceFiles(path.join(ROOT_DIR, 'mobile', 'lib'), ['.dart']),
    ...walkSourceFiles(path.join(ROOT_DIR, 'supabase', 'functions'), ['.ts']),
  ];
  const rpcCallRe =
    /\.rpc\s*(?:<(?:[^<>]|<(?:[^<>]|<(?:[^<>]|<[^<>]*>)*>)*>)*>)?\s*\(\s*['"]([a-zA-Z0-9_]+)['"]/g;
  const retiredIntentionalGuards = new Set([
    'award_xp',
    'save_placement_attempt',
    'evaluate_placement_answer',
  ]);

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
      if (!requiredRpcSet.has(rpcName)) {
        throw new Error(
          `Client RPC "${rpcName}" referenced in ${path.relative(ROOT_DIR, file)} is missing from REQUIRED_PUBLIC_RPCS schema contract.`,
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
    statusPayload?.required_rpcs_present !== true ||
    statusPayload?.required_views_present !== true ||
    statusPayload?.required_tables_present !== true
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
