import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  isReservedUsername,
  isUsernameFormatValid,
  normalizeUsername,
  RESERVED_PREFIXES,
  RESERVED_USERNAMES,
  USERNAME_MAX,
  USERNAME_MIN,
  validateUsername,
} from '@/core/utils/usernameRules';

const sqlPath = resolve(process.cwd(), 'supabase/migrations/20261215000100_admin_platform.sql');
const migrationSql = readFileSync(sqlPath, 'utf8');

describe('usernameRules', () => {
  it('normalizes whitespace, one leading @, and casing', () => {
    expect(normalizeUsername('  @Ali_01  ')).toBe('ali_01');
    expect(normalizeUsername('@   AzizBek ')).toBe('azizbek');
    expect(normalizeUsername('User_99')).toBe('user_99');
    expect(normalizeUsername('@@double')).toBe('@double');
    expect(normalizeUsername('')).toBe('');
    expect(normalizeUsername(null)).toBe('');
    expect(normalizeUsername(undefined)).toBe('');
  });

  it('validates format bounds (3–24 chars, a-z0-9_)', () => {
    expect(USERNAME_MIN).toBe(3);
    expect(USERNAME_MAX).toBe(24);
    expect(isUsernameFormatValid('abc')).toBe(true);
    expect(isUsernameFormatValid('a_1_2_3_4_5_6_7_8_9_0_12')).toBe(true);
    expect(isUsernameFormatValid('ab')).toBe(false);
    expect(isUsernameFormatValid('a'.repeat(25))).toBe(false);
    expect(isUsernameFormatValid('Ali_01')).toBe(false);
    expect(isUsernameFormatValid('ali-01')).toBe(false);
    expect(isUsernameFormatValid('ali.01')).toBe(false);
    expect(isUsernameFormatValid('ali 01')).toBe(false);
    expect(isUsernameFormatValid('@ali_01')).toBe(false);
    expect(isUsernameFormatValid('öquvçi')).toBe(false);
  });

  it('detects reserved words and prefixes case-insensitively', () => {
    for (const word of RESERVED_USERNAMES) {
      expect(isReservedUsername(word)).toBe(true);
      expect(isReservedUsername(word.toUpperCase())).toBe(true);
    }
    expect(isReservedUsername('bilimyol')).toBe(true);
    expect(isReservedUsername('bilimyol_official')).toBe(true);
    expect(isReservedUsername('admin123')).toBe(true);
    expect(isReservedUsername('admin_uz')).toBe(true);

    expect(isReservedUsername('my_admin')).toBe(false);
    expect(isReservedUsername('student_01')).toBe(false);
    expect(isReservedUsername('azizbek_99')).toBe(false);
  });

  it('returns empty / invalid / reserved / null from validateUsername and supports admin allowReserved', () => {
    expect(validateUsername('')).toBe('empty');
    expect(validateUsername('ab')).toBe('invalid');
    expect(validateUsername('has-dash')).toBe('invalid');
    expect(validateUsername('support')).toBe('reserved');
    expect(validateUsername('bilimyol_team')).toBe('reserved');
    expect(validateUsername('admin_root')).toBe('reserved');
    expect(validateUsername('aziz_2026')).toBeNull();

    expect(validateUsername('support', { allowReserved: true })).toBeNull();
    expect(validateUsername('bilimyol_team', { allowReserved: true })).toBeNull();
    expect(validateUsername('ab', { allowReserved: true })).toBe('invalid');
    expect(validateUsername('', { allowReserved: true })).toBe('empty');
  });

  it('stays in exact parity with SQL bilimyol_private.is_reserved_username', () => {
    const fnMatch = migrationSql.match(
      /CREATE OR REPLACE FUNCTION bilimyol_private\.is_reserved_username[\s\S]*?AS \$\$([\s\S]*?)\$\$;/,
    );
    expect(fnMatch).not.toBeNull();
    const body = fnMatch![1];

    const inListMatch = body.match(/IN\s*\(([\s\S]*?)\)/);
    expect(inListMatch).not.toBeNull();
    const sqlWords = [...inListMatch![1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
    expect([...RESERVED_USERNAMES].sort()).toEqual([...sqlWords].sort());

    const sqlPrefixes = [...body.matchAll(/LIKE\s+'([^']+)%'/g)].map((m) => m[1]);
    expect([...RESERVED_PREFIXES].sort()).toEqual([...sqlPrefixes].sort());
  });
});
