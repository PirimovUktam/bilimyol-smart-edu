import React from 'react';
import { renderToString } from 'react-dom/server';
import { readFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { evaluateWordMatch, type WordMatchPair } from '@/domain/entities/Question';
import { InMemoryLearnerRepository } from '@/data/repositories/InMemoryLearnerRepository';
import { SEED_LESSONS } from '@/data/datasources/lessons';
import { setDemoRuntimeActive } from '@/core/runtime/demoRuntime';

const backend = vi.hoisted(() => ({
  configured: true,
  selectedColumns: [] as string[],
  query: vi.fn(),
  from: vi.fn(),
  signIn: vi.fn(),
  signUp: vi.fn(),
  insert: vi.fn(),
  signOut: vi.fn(),
  getUser: vi.fn(),
  getSession: vi.fn(),
  onAuthStateChange: vi.fn(),
  resend: vi.fn(),
}));

vi.mock('@/core/config/supabase', () => ({
  get isSupabaseConfigured() {
    return backend.configured;
  },
  supabase: {
    from: backend.from,
    auth: {
      signInWithPassword: backend.signIn,
      signUp: backend.signUp,
      signOut: backend.signOut,
      getUser: backend.getUser,
      getSession: backend.getSession,
      onAuthStateChange: backend.onAuthStateChange,
      resend: backend.resend,
    },
  },
}));

import { AuthProvider } from '@/core/context/AuthContext';
import { useAuth } from '@/core/context/useAuth';

const ROOT = process.cwd();
const readRepoFile = (relPath: string): string => {
  const fullPath = resolve(ROOT, relPath);
  expect(existsSync(fullPath), `Expected file to exist: ${relPath}`).toBe(true);
  return readFileSync(fullPath, 'utf8');
};

const MIG_SECURITY = 'supabase/migrations/20261222100000_ws1_security_and_account_status.sql';
const MIG_GRADING = 'supabase/migrations/20261222100010_ws1_grading_and_completion_fixes.sql';
const MIG_RLS = 'supabase/migrations/20261222100020_ws1_rls_initplan_optimization.sql';
const EDGE_TUTOR = 'supabase/functions/yolchi-tutor/index.ts';

function captureAuthActions() {
  let ctx!: ReturnType<typeof useAuth>;
  function Capture() {
    ctx = useAuth();
    return null;
  }
  renderToString(React.createElement(AuthProvider, null, React.createElement(Capture)));
  return ctx;
}

describe('WS1 Security Remediation — Runtime Tests', () => {
  const user = { id: 'user-ws1-1', email: 'student@bilimyol.test' };
  const baseRow = {
    id: user.id,
    email: user.email,
    first_name: 'Aziz',
    last_name: 'Karimov',
    username: 'aziz_k',
    avatar_url: '',
    role: 'student',
    account_status: 'active',
  };

  beforeEach(() => {
    vi.resetAllMocks();
    setDemoRuntimeActive(false);
    backend.configured = true;
    backend.selectedColumns = [];

    const storage = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => storage.get(k) ?? null,
      setItem: (k: string, v: string) => storage.set(k, v),
      removeItem: (k: string) => storage.delete(k),
    });
    const tabStorage = new Map<string, string>();
    vi.stubGlobal('sessionStorage', {
      getItem: (k: string) => tabStorage.get(k) ?? null,
      setItem: (k: string, v: string) => tabStorage.set(k, v),
      removeItem: (k: string) => tabStorage.delete(k),
    });

    backend.from.mockReturnValue({
      select: (cols: string) => {
        backend.selectedColumns.push(cols);
        return { eq: () => ({ maybeSingle: backend.query }) };
      },
      insert: backend.insert,
    });
    backend.signIn.mockResolvedValue({ data: { user, session: { user, access_token: 'tok' } }, error: null });
    backend.signOut.mockResolvedValue({ error: null });
    backend.getUser.mockResolvedValue({ data: { user }, error: null });
    backend.getSession.mockResolvedValue({ data: { session: null }, error: null });
    backend.onAuthStateChange.mockReturnValue({ data: { subscription: { unsubscribe: vi.fn() } } });
    backend.query.mockResolvedValue({ data: baseRow, error: null });
    backend.insert.mockResolvedValue({ error: null });
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    setDemoRuntimeActive(false);
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  describe('#2 Suspended accounts in AuthContext', () => {
    it('selects account_status and immediately signs out suspended user on signIn with Uzbek new-alphabet message', async () => {
      backend.query.mockResolvedValueOnce({
        data: { ...baseRow, account_status: 'suspended' },
        error: null,
      });

      const auth = captureAuthActions();
      const result = await auth.signIn(user.email, 'valid-pass-123');

      expect(backend.selectedColumns.some((c) => c.includes('account_status'))).toBe(true);
      expect(backend.signOut).toHaveBeenCalledWith({ scope: 'local' });
      expect(result.profile).toBeUndefined();
      expect(result.error).toBeInstanceOf(Error);
      expect(result.error?.message).toBe('Hisobingiz vaqtinça töxtatilgan. Ma’muriyat bilan boğlaning.');
    });

    it('exposes suspendedMessage and clearSuspendedMessage on AuthContext', () => {
      const auth = captureAuthActions() as ReturnType<typeof useAuth> & {
        suspendedMessage?: string | null;
        clearSuspendedMessage?: () => void;
      };
      expect(auth.suspendedMessage).toBeNull();
      expect(typeof auth.clearSuspendedMessage).toBe('function');
    });

    it('signs out immediately when refreshProfile observes account_status changed to suspended', async () => {
      const auth = captureAuthActions();
      const login = await auth.signIn(user.email, 'valid-pass-123');
      expect(login.error).toBeNull();
      expect(backend.signOut).not.toHaveBeenCalled();

      backend.query.mockResolvedValueOnce({
        data: { ...baseRow, account_status: 'suspended' },
        error: null,
      });
      const refreshed = await auth.refreshProfile();
      expect(refreshed).toBeNull();
      expect(backend.signOut).toHaveBeenCalledWith({ scope: 'local' });
    });

    it('allows active accounts to sign in normally', async () => {
      const auth = captureAuthActions();
      const result = await auth.signIn(user.email, 'valid-pass-123');

      expect(backend.signOut).not.toHaveBeenCalled();
      expect(result.error).toBeNull();
      expect(result.profile?.id).toBe(user.id);
    });
  });

  describe('#15 word_match bypass prevention (Web grader)', () => {
    const samplePairs: WordMatchPair[] = [
      { id: 'pair_1', left: 'Merhaba', right: 'Salom' },
      { id: 'pair_2', left: 'Teşekkürler', right: 'Rahmat' },
      { id: 'pair_3', left: 'Hoşça kal', right: 'Xayr' },
    ];

    it('rejects {id: id} identity bypass in evaluateWordMatch', () => {
      const identityPayload = {
        pair_1: 'pair_1',
        pair_2: 'pair_2',
        pair_3: 'pair_3',
      };
      expect(evaluateWordMatch(identityPayload, samplePairs, 'tr')).toBe(false);
    });

    it('accepts canonical right values (normalized) in evaluateWordMatch', () => {
      const validPayload = {
        pair_1: 'salom',
        pair_2: 'Rahmat!',
        pair_3: '  Xayr  ',
      };
      expect(evaluateWordMatch(validPayload, samplePairs, 'tr')).toBe(true);
    });

    it('accepts submitted[pair.id] === pair.id ONLY when canonical pair.right actually equals pair.id', () => {
      const literalIdPairs: WordMatchPair[] = [
        { id: 'hello', left: 'Salom', right: 'hello' },
        { id: 'bye', left: 'Xayr', right: 'bye' },
      ];
      expect(evaluateWordMatch({ hello: 'hello', bye: 'bye' }, literalIdPairs)).toBe(true);
    });

    it('rejects identity payload and awards 0 XP in InMemoryLearnerRepository, but grades canonical right answers as correct', async () => {
      const repo = new InMemoryLearnerRepository();
      const greetLesson = SEED_LESSONS['lesson_eng_a1_m1_greetings'];
      const matchQ = greetLesson.steps.find((s) => s.interactiveQuestion?.questionType === 'word_match')!
        .interactiveQuestion!;

      const identityPairs = Object.fromEntries(matchQ.matchPairs!.map((p) => [p.id, p.id]));
      const cheatRes = await repo.submitAnswerAttempt({
        courseId: greetLesson.courseId,
        skillId: greetLesson.skillId,
        lessonId: greetLesson.id,
        questionId: matchQ.id,
        questionType: 'word_match',
        selectedIndex: 0,
        selectedAnswer: JSON.stringify(identityPairs),
        timeSpentSeconds: 3,
      });
      expect(cheatRes.isCorrect).toBe(false);
      expect(cheatRes.xpAwarded).toBe(0);

      const canonicalPairs = Object.fromEntries(matchQ.matchPairs!.map((p) => [p.id, p.right]));
      const legitRes = await repo.submitAnswerAttempt({
        courseId: greetLesson.courseId,
        skillId: greetLesson.skillId,
        lessonId: greetLesson.id,
        questionId: matchQ.id,
        questionType: 'word_match',
        selectedIndex: 0,
        selectedAnswer: JSON.stringify(canonicalPairs),
        timeSpentSeconds: 5,
      });
      expect(legitRes.isCorrect).toBe(true);
      expect(legitRes.xpAwarded).toBe(2);
    });
  });
});

describe('WS1 Security Remediation — Edge Function & SQL Contracts', () => {
  it('#9 yolchi-tutor keeps OpenCode -free models, checks active account before quota, validates before quota, and supports course_computer_literacy_01 fallbacks', () => {
    const src = readRepoFile(EDGE_TUTOR);

    // 1. Must NOT strip OpenCode -free models
    expect(src).not.toContain('!model.endsWith("-free")');

    // 2. Active-account check returns 403 and precedes consume_tutor_quota
    const accountCheckIdx = src.indexOf('account_status');
    const quotaIdx = src.indexOf('consume_tutor_quota');
    const historyCheckIdx = src.indexOf('Suhbat tarixi formati');
    const diagnoseQidIdx = src.indexOf('Savol identifikatori kerak');
    expect(accountCheckIdx).toBeGreaterThan(-1);
    expect(quotaIdx).toBeGreaterThan(accountCheckIdx);
    expect(src).toMatch(/403[\s\S]{0,120}(töxtatilgan|приостановлен)/);
    // All request validation must happen before consume_tutor_quota
    expect(historyCheckIdx).toBeGreaterThan(-1);
    expect(historyCheckIdx).toBeLessThan(quotaIdx);
    expect(diagnoseQidIdx).toBeGreaterThan(-1);
    expect(diagnoseQidIdx).toBeLessThan(quotaIdx);

    // 3. Computer Literacy fallback coverage (question + lesson, never Math fallback)
    expect(src).toMatch(/FALLBACK_QUESTION_CORRECT_INDEX[\s\S]{0,300}course_computer_literacy_01\s*:/);
    expect(src).toMatch(/case\s+"course_computer_literacy_01"\s*:/);
    expect(src).toMatch(/if\s*\(\s*courseId\s*===\s*"course_computer_literacy_01"\s*\)/);
    expect(src).toMatch(/FALLBACK_CORRECT_INDEX[\s\S]{0,500}q_fallback_cl_1\s*:/);
  });

  it('#1, #2, #14, #17 SQL security, suspended account triggers, rate limits, and B2B orphan cleanup migration', () => {
    const sql = readRepoFile(MIG_SECURITY);

    // #1 promote_user_to_admin hardened
    expect(sql).toMatch(/REVOKE ALL ON FUNCTION public\.promote_user_to_admin\(TEXT\) FROM PUBLIC,\s*anon,\s*authenticated/i);
    expect(sql).toMatch(/GRANT EXECUTE ON FUNCTION public\.promote_user_to_admin\(TEXT\) TO service_role/i);
    expect(sql).toContain("public.admin_has_permission('roles.assign_admin')");
    expect(sql).toContain("v_target_role = 'super_admin'");
    expect(sql).toMatch(/bilimyol_private\.log_admin\(\s*'user\.promote_admin'/);

    // #2 admin_set_user_status revokes sessions + assert_account_active triggers
    expect(sql).toContain('DELETE FROM auth.sessions WHERE user_id = p_user_id');
    expect(sql).toContain('DELETE FROM public.auth_session_activity WHERE user_id = p_user_id');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.assert_account_active()');
    expect(sql).toMatch(/BEFORE INSERT[\s\S]{0,60}ON public\.answer_attempts[\s\S]{0,80}EXECUTE FUNCTION public\.assert_account_active\(\)/i);
    expect(sql).toMatch(/BEFORE INSERT[\s\S]{0,60}ON public\.lesson_progress[\s\S]{0,80}EXECUTE FUNCTION public\.assert_account_active\(\)/i);

    // #17 rpc_rate_limits on check_username_available & teacher_find_student (VOLATILE, 20/min)
    expect(sql).toContain('CREATE TABLE IF NOT EXISTS bilimyol_private.rpc_rate_limits');
    expect(sql).toMatch(/CREATE OR REPLACE FUNCTION public\.check_username_available\(p_username text\)[\s\S]{0,200}VOLATILE/i);
    expect(sql).toMatch(/CREATE OR REPLACE FUNCTION public\.teacher_find_student\(p_username text\)[\s\S]{0,200}VOLATILE/i);
    expect(sql).toContain("consume_rpc_rate_limit('check_username_available', 20");
    expect(sql).toContain("consume_rpc_rate_limit('teacher_find_student', 20");

    // #14 B2B orphan organization_members cleanup + group_assignments student RLS
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.admin_remove_group_student');
    expect(sql).toContain('CREATE OR REPLACE FUNCTION public.admin_assign_teacher');
    expect(sql).toContain('DELETE FROM public.organization_members');
    expect(sql).toMatch(/CREATE POLICY "Group assignments read"[\s\S]{0,260}public\.is_group_student\(group_id\)/i);
  });

  it('#11, #15, #16, #19 SQL NFD normalization, word_match anti-bypass, CL required_score gate, and no-spoiler wrong explanation', () => {
    const sql = readRepoFile(MIG_GRADING);

    // #11 NFD normalization before Turkish lowercase mapping
    const nfcIdx = sql.indexOf('normalize(v, NFC)');
    const nfdDotIdx = sql.indexOf("E'I\\u0307'");
    const trLowerIdx = sql.indexOf("replace(replace(v, 'İ', 'i'), 'I', 'ı')");
    expect(nfcIdx).toBeGreaterThan(-1);
    expect(nfdDotIdx).toBeGreaterThan(-1);
    expect(trLowerIdx).toBeGreaterThan(nfdDotIdx);
    expect(trLowerIdx).toBeGreaterThan(nfcIdx);

    // #15 word_match bypass removed
    expect(sql).not.toContain("<> (pair.elem->>'id')");
    expect(sql).toContain("IS DISTINCT FROM bilimyol_private.normalize_answer_text(pair.elem->>'right', p_course_id)");

    // #19 wrong answers return NULL for explanation, keeping mistakeFeedback
    expect(sql).toContain("CASE WHEN v_is_correct THEN COALESCE(v_explanation, 'To‘g‘ri yechim.') ELSE NULL END");
    expect(sql).toContain("CASE WHEN v_existing_is_correct THEN COALESCE(v_explanation, 'Javob avval qayd etilgan.') ELSE NULL END");
    expect(sql).toContain("'mistakeFeedback'");

    // #16 complete_lesson uses roadmap_nodes.required_score with COALESCE(..., 80) and preserves Turkish tysExam + C2 bypass
    expect(sql).toContain('node.required_score');
    expect(sql).toContain('COALESCE(v_node_required_score, 80)');
    expect(sql).toContain("lesson.turkish_content ? 'tysExam'");
    expect(sql).toContain("'lesson_tr_c2_01'");
    expect(sql).toContain("nested.q->>'minWords'");
  });

  it('#17 rewrites all 18 auth_rls_initplan policies to use (select auth.uid())', () => {
    const sql = readRepoFile(MIG_RLS);
    const expectedPolicies = [
      'User can CRUD own learner profile',
      'User can CRUD own lesson attempts',
      'User can CRUD own AI recommendations',
      'User can CRUD own preferences',
      'Profiles self read',
      'Profiles self update',
      'Profiles self insert',
      'Sessions self management',
      'Learners can read own answer attempts',
      'Learners can read own skill scores',
      'Learners can read own placement attempts',
      'Learners can read own placement answers',
      'Learners can read own gamification profile',
      'Learners can read own daily activity',
      'Learners can read own daily learning stats',
      'Learners can read own reinforcement attempts',
      'Learners can read own gamification events',
      'Learners can read own lesson progress',
    ];

    for (const policyName of expectedPolicies) {
      expect(sql, `Missing policy rewrite: ${policyName}`).toContain(`"${policyName}"`);
    }
    expect(sql).toContain('(select auth.uid())');
    // Must not leave any bare auth.uid() outside (select auth.uid())
    const withoutWrapped = sql.replace(/\(\s*select\s+auth\.uid\(\)\s*\)/gi, '');
    expect(withoutWrapped).not.toMatch(/\bauth\.uid\(\)/i);
  });
});
