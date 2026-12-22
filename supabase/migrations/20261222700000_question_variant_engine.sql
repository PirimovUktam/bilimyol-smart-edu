-- ==============================================================================
-- BILIMYO'L SMART EDU — Universal Dynamic Question & Anti-Repetition Engine
-- Migration: 20261222700000_question_variant_engine.sql
--
-- Forward-only, additive & idempotent. Never modifies historical migrations.
-- Preserves all existing courses, learner profiles, attempts, and progress.
-- ==============================================================================

BEGIN;
SET LOCAL lock_timeout = '10s';

-- ============================================================================
-- 1. SCHEMA ADDITIONS ON public.questions & SAFE VIEWS
-- ============================================================================

ALTER TABLE public.questions
  ADD COLUMN IF NOT EXISTS is_variant BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS variant_source_question_id TEXT,
  ADD COLUMN IF NOT EXISTS variant_template_id TEXT,
  ADD COLUMN IF NOT EXISTS generation_seed BIGINT,
  ADD COLUMN IF NOT EXISTS content_hash TEXT,
  ADD COLUMN IF NOT EXISTS variant_provenance TEXT;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint
    WHERE conname = 'questions_variant_provenance_check'
      AND conrelid = 'public.questions'::regclass
  ) THEN
    ALTER TABLE public.questions
      ADD CONSTRAINT questions_variant_provenance_check
      CHECK (variant_provenance IS NULL OR variant_provenance IN ('parametric', 'ai_cross_checked'));
  END IF;
END;
$$;

CREATE UNIQUE INDEX IF NOT EXISTS idx_questions_variant_content_skill
  ON public.questions (content_hash, skill_id)
  WHERE is_variant;

-- Never grant SELECT on the new variant metadata columns to anon/authenticated.

-- Recreate public.learner_questions (identical 16 columns from 20261222200000 + WHERE NOT is_variant)
CREATE OR REPLACE VIEW public.learner_questions
  WITH (security_invoker = true)
AS
SELECT
  id, course_id, skill_id, text, context_snippet, options, difficulty,
  formula_latex, audio_sim_text, audio_sim_speaker, is_placement, created_at,
  media, cefr_level, text_ru, options_ru
FROM public.questions
WHERE NOT is_variant;

REVOKE ALL ON TABLE public.learner_questions FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.learner_questions TO authenticated;

-- Recreate public.admin_questions (identical 14 columns from 20261015000001 + WHERE NOT q.is_variant)
CREATE OR REPLACE VIEW public.admin_questions AS
SELECT
  q.id, q.course_id, q.skill_id, q.text, q.context_snippet, q.options,
  q.correct_index, q.difficulty, q.explanation, q.formula_latex,
  q.audio_sim_text, q.audio_sim_speaker, q.is_placement, q.created_at
FROM public.questions q
WHERE public.is_admin()
  AND NOT q.is_variant;

REVOKE ALL ON TABLE public.admin_questions FROM PUBLIC, anon, authenticated;
GRANT SELECT ON TABLE public.admin_questions TO authenticated;

-- ============================================================================
-- 2. PRIVATE TABLES IN bilimyol_private (RLS ON, ZERO POLICIES, REVOKED)
-- ============================================================================

CREATE TABLE IF NOT EXISTS bilimyol_private.question_generator_kinds (
  kind TEXT PRIMARY KEY,
  course_id TEXT NOT NULL,
  spec JSONB NOT NULL
);

CREATE TABLE IF NOT EXISTS bilimyol_private.question_variant_templates (
  question_id TEXT PRIMARY KEY,
  course_id TEXT NOT NULL,
  kind TEXT NOT NULL REFERENCES bilimyol_private.question_generator_kinds(kind),
  rationale TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS bilimyol_private.question_variant_issues (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  course_id TEXT NOT NULL,
  lesson_id TEXT NOT NULL,
  skill_id TEXT NOT NULL,
  source_question_id TEXT NOT NULL,
  variant_question_id TEXT NOT NULL,
  variant_kind TEXT NOT NULL CHECK (variant_kind IN ('parametric', 'pool', 'ai')),
  template_id TEXT,
  generation_seed BIGINT,
  content_hash TEXT NOT NULL,
  difficulty TEXT,
  correct_position INT,
  attempt_no INT NOT NULL,
  request_key TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'answered_correct', 'answered_wrong')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  answered_at TIMESTAMPTZ,
  CONSTRAINT uq_qvi_user_request_key UNIQUE (user_id, request_key),
  CONSTRAINT uq_qvi_user_lesson_source_variant UNIQUE (user_id, lesson_id, source_question_id, variant_question_id),
  CONSTRAINT uq_qvi_user_lesson_source_hash UNIQUE (user_id, lesson_id, source_question_id, content_hash)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_qvi_one_active
  ON bilimyol_private.question_variant_issues (user_id, lesson_id, source_question_id)
  WHERE status = 'active';

CREATE INDEX IF NOT EXISTS idx_qvi_user_lesson_variant
  ON bilimyol_private.question_variant_issues (user_id, lesson_id, variant_question_id);

ALTER TABLE bilimyol_private.question_generator_kinds ENABLE ROW LEVEL SECURITY;
ALTER TABLE bilimyol_private.question_variant_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE bilimyol_private.question_variant_issues ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON TABLE
  bilimyol_private.question_generator_kinds,
  bilimyol_private.question_variant_templates,
  bilimyol_private.question_variant_issues
FROM PUBLIC, anon, authenticated;

-- ============================================================================
-- 3. PRIVATE DETERMINISTIC HELPERS (PRNG, SHA-256 HASH, JACCARD, MODE FAMILY)
-- ============================================================================

CREATE OR REPLACE FUNCTION bilimyol_private.variant_prng_next(p_state BIGINT)
RETURNS BIGINT
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT (p_state * 48271::BIGINT) % 2147483647::BIGINT;
$$;

CREATE OR REPLACE FUNCTION bilimyol_private.question_content_hash(
  p_text TEXT,
  p_context TEXT,
  p_options JSONB
)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $$
DECLARE
  v_norm_text TEXT;
  v_norm_ctx TEXT;
  v_norm_opts TEXT;
BEGIN
  v_norm_text := regexp_replace(btrim(lower(COALESCE(p_text, ''))), '\s+', ' ', 'g');
  v_norm_ctx := regexp_replace(btrim(lower(COALESCE(p_context, ''))), '\s+', ' ', 'g');

  SELECT COALESCE(string_agg(s.norm_opt, '||' ORDER BY s.norm_opt COLLATE "C"), '')
  INTO v_norm_opts
  FROM (
    SELECT regexp_replace(btrim(lower(val)), '\s+', ' ', 'g') AS norm_opt
    FROM jsonb_array_elements_text(
      CASE WHEN jsonb_typeof(p_options) = 'array' THEN p_options ELSE '[]'::jsonb END
    ) AS t(val)
  ) s;

  RETURN encode(
    extensions.digest(
      convert_to(v_norm_text || '|' || v_norm_ctx || '|' || v_norm_opts, 'UTF8'),
      'sha256'
    ),
    'hex'
  );
END;
$$;

CREATE OR REPLACE FUNCTION bilimyol_private.text_jaccard(p_a TEXT, p_b TEXT)
RETURNS DOUBLE PRECISION
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  WITH ta AS (
    SELECT DISTINCT tok
    FROM regexp_split_to_table(lower(COALESCE(p_a, '')), '[^[:alnum:]]+') AS tok
    WHERE char_length(tok) >= 2
  ),
  tb AS (
    SELECT DISTINCT tok
    FROM regexp_split_to_table(lower(COALESCE(p_b, '')), '[^[:alnum:]]+') AS tok
    WHERE char_length(tok) >= 2
  ),
  counts AS (
    SELECT
      (SELECT count(*) FROM ta) AS na,
      (SELECT count(*) FROM tb) AS nb,
      (SELECT count(*) FROM ta JOIN tb ON ta.tok = tb.tok) AS inter
  )
  SELECT CASE
    WHEN na = 0 OR nb = 0 THEN 0.0::DOUBLE PRECISION
    ELSE inter::DOUBLE PRECISION / (na + nb - inter)::DOUBLE PRECISION
  END
  FROM counts;
$$;

CREATE OR REPLACE FUNCTION bilimyol_private.variant_mode_family(p_qtype TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
  SELECT CASE COALESCE(NULLIF(btrim(p_qtype), ''), 'multiple_choice')
    WHEN 'speaking_prompt' THEN 'self_assessed'
    WHEN 'writing_prompt' THEN 'self_assessed'
    WHEN 'text_input' THEN 'text'
    WHEN 'fill_blank' THEN 'text'
    WHEN 'word_match' THEN 'word_match'
    WHEN 'sentence_order' THEN 'sentence_order'
    ELSE 'choice'
  END;
$$;

-- ============================================================================
-- 4. PARAMETRIC GENERATOR (22 KINDS) & INDEPENDENT VALIDATOR
-- ============================================================================

CREATE OR REPLACE FUNCTION bilimyol_private.variant_interpolate(p_tpl TEXT, p_vars JSONB)
RETURNS TEXT
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $$
DECLARE
  v_out TEXT := COALESCE(p_tpl, '');
  v_rec RECORD;
BEGIN
  FOR v_rec IN SELECT key, value FROM jsonb_each_text(COALESCE(p_vars, '{}'::jsonb)) LOOP
    v_out := replace(v_out, '{' || v_rec.key || '}', v_rec.value);
  END LOOP;
  RETURN v_out;
END;
$$;

CREATE OR REPLACE FUNCTION bilimyol_private.generate_parametric_variant(
  p_kind TEXT,
  p_seed BIGINT,
  p_avoid_index INT DEFAULT -1
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SET search_path = ''
AS $$
DECLARE
  v_spec JSONB;
  v_course_id TEXT;
  v_allow_negative BOOLEAN;
  v_unit_uz TEXT;
  v_state BIGINT;
  v_r INT;
  v_params JSONB := '{}'::jsonb;
  v_vars JSONB := '{}'::jsonb;
  v_ans BIGINT := 0;
  v_mistakes BIGINT[];
  v_distractors BIGINT[] := ARRAY[]::BIGINT[];
  v_cand BIGINT;
  v_step BIGINT;
  v_kfill BIGINT;
  v_vals BIGINT[];
  v_ci INT := 0;
  v_i INT;
  v_j INT;
  v_swap INT;
  v_tmp BIGINT;
  v_options JSONB;
  v_text_uz TEXT;
  v_text_ru TEXT;
  v_exp_uz TEXT;
  v_exp_ru TEXT;
  v_wf_uz TEXT;
  v_wf_ru TEXT;
  v_hash TEXT;
  -- Working variables for the 22 kinds
  v_a BIGINT; v_b BIGINT; v_c BIGINT; v_q BIGINT; v_x BIGINT;
  v_k BIGINT; v_m BIGINT; v_mabs BIGINT; v_msign BIGINT; v_x0 BIGINT;
  v_p BIGINT; v_n BIGINT; v_bc BIGINT;
  v_v BIGINT; v_t BIGINT; v_r10 BIGINT; v_vol BIGINT; v_v0 BIGINT;
  v_h BIGINT; v_f1 BIGINT; v_f2 BIGINT; v_v1 BIGINT; v_v2 BIGINT;
  v_rad BIGINT; v_s1 BIGINT; v_s2 BIGINT; v_molar BIGINT; v_nu BIGINT;
  v_efield BIGINT; v_dcm BIGINT;
  v_mexpr TEXT;
  v_rho_disp TEXT;
  v_percent_arr BIGINT[] := ARRAY[10, 20, 25, 50, 75];
  v_rho_arr BIGINT[] := ARRAY[6, 8, 10, 12, 16];
  v_molar_arr BIGINT[] := ARRAY[2, 16, 28, 32, 44];
BEGIN
  SELECT k.course_id, k.spec
  INTO v_course_id, v_spec
  FROM bilimyol_private.question_generator_kinds k
  WHERE k.kind = p_kind;

  IF v_spec IS NULL THEN
    RAISE EXCEPTION 'Unknown parametric generator kind: %', p_kind USING ERRCODE = '22023';
  END IF;

  v_allow_negative := COALESCE((v_spec->>'allowNegative')::BOOLEAN, false);
  v_unit_uz := COALESCE(v_spec->>'unitUz', '');
  v_state := (((p_seed % 2147483646::BIGINT) + 2147483646::BIGINT) % 2147483646::BIGINT) + 1::BIGINT;

  CASE p_kind
    WHEN 'math_add_2digit' THEN
      v_state := bilimyol_private.variant_prng_next(v_state); v_a := 21 + (v_state % 69);
      v_state := bilimyol_private.variant_prng_next(v_state); v_b := 12 + (v_state % 68);
      v_ans := v_a + v_b;
      v_params := jsonb_build_object('a', v_a, 'b', v_b);
      v_mistakes := ARRAY[v_ans - 10, v_ans + 10, v_ans + 1, v_ans - 1];
      v_vars := jsonb_build_object('a', v_a, 'b', v_b, 'ans', v_ans);

    WHEN 'math_sub_2digit' THEN
      v_state := bilimyol_private.variant_prng_next(v_state); v_a := 41 + (v_state % 59);
      v_state := bilimyol_private.variant_prng_next(v_state); v_b := 12 + (v_state % 28);
      v_ans := v_a - v_b;
      v_params := jsonb_build_object('a', v_a, 'b', v_b);
      v_mistakes := ARRAY[v_ans + 10, v_ans - 10, v_ans + 2, v_a + v_b];
      v_vars := jsonb_build_object('a', v_a, 'b', v_b, 'ans', v_ans);

    WHEN 'math_mul_table' THEN
      v_state := bilimyol_private.variant_prng_next(v_state); v_a := 3 + (v_state % 7);
      v_state := bilimyol_private.variant_prng_next(v_state); v_b := 4 + (v_state % 6);
      v_ans := v_a * v_b;
      v_params := jsonb_build_object('a', v_a, 'b', v_b);
      v_mistakes := ARRAY[v_ans + v_a, v_ans - v_a, v_ans + 10, v_a + v_b];
      v_vars := jsonb_build_object('a', v_a, 'b', v_b, 'ans', v_ans);

    WHEN 'math_div_exact' THEN
      v_state := bilimyol_private.variant_prng_next(v_state); v_b := 3 + (v_state % 7);
      v_state := bilimyol_private.variant_prng_next(v_state); v_q := 3 + (v_state % 7);
      v_a := v_b * v_q;
      v_ans := v_q;
      v_params := jsonb_build_object('a', v_a, 'b', v_b, 'q', v_q);
      v_mistakes := ARRAY[v_q + 1, v_q - 1, v_q + 2, v_b];
      v_vars := jsonb_build_object('a', v_a, 'b', v_b, 'ans', v_ans);

    WHEN 'math_linear_eq' THEN
      v_state := bilimyol_private.variant_prng_next(v_state); v_a := 2 + (v_state % 8);
      v_state := bilimyol_private.variant_prng_next(v_state); v_x := 2 + (v_state % 11);
      v_state := bilimyol_private.variant_prng_next(v_state); v_b := 1 + (v_state % 20);
      v_c := v_a * v_x + v_b;
      v_ans := v_x;
      v_params := jsonb_build_object('a', v_a, 'b', v_b, 'c', v_c, 'x', v_x);
      v_mistakes := ARRAY[v_x + 1, v_x - 1, v_x + 2, v_c - v_b];
      v_vars := jsonb_build_object('a', v_a, 'b', v_b, 'c', v_c, 'ans', v_ans);

    WHEN 'math_linear_fn_value' THEN
      v_state := bilimyol_private.variant_prng_next(v_state); v_k := 2 + (v_state % 8);
      v_state := bilimyol_private.variant_prng_next(v_state); v_mabs := 1 + (v_state % 9);
      v_state := bilimyol_private.variant_prng_next(v_state); v_msign := CASE WHEN (v_state % 2) = 1 THEN 1 ELSE -1 END;
      v_m := v_mabs * v_msign;
      v_state := bilimyol_private.variant_prng_next(v_state); v_x0 := 2 + (v_state % 8);
      v_ans := v_k * v_x0 + v_m;
      v_params := jsonb_build_object('k', v_k, 'm', v_m, 'x0', v_x0);
      v_mistakes := ARRAY[v_ans + v_k, v_ans - v_k, v_k * v_x0, v_k + v_x0 + v_m];
      v_mexpr := CASE WHEN v_m >= 0 THEN '+ ' || v_m::TEXT ELSE '− ' || ABS(v_m)::TEXT END;
      v_vars := jsonb_build_object('k', v_k, 'm', v_m, 'x0', v_x0, 'mExpr', v_mexpr, 'ans', v_ans);

    WHEN 'math_percent_of' THEN
      v_state := bilimyol_private.variant_prng_next(v_state); v_p := v_percent_arr[1 + (v_state % 5)::INT];
      v_state := bilimyol_private.variant_prng_next(v_state); v_n := 20 * (2 + (v_state % 19));
      v_ans := (v_n * v_p) / 100;
      v_params := jsonb_build_object('p', v_p, 'n', v_n);
      v_mistakes := ARRAY[v_ans * 2, CASE WHEN v_ans % 2 = 0 THEN v_ans / 2 ELSE NULL END, v_n - v_ans, v_p];
      v_vars := jsonb_build_object('p', v_p, 'n', v_n, 'ans', v_ans);

    WHEN 'math_order_of_ops' THEN
      v_state := bilimyol_private.variant_prng_next(v_state); v_a := 2 + (v_state % 19);
      v_state := bilimyol_private.variant_prng_next(v_state); v_b := 2 + (v_state % 8);
      v_state := bilimyol_private.variant_prng_next(v_state); v_c := 2 + (v_state % 8);
      v_bc := v_b * v_c;
      v_ans := v_a + v_bc;
      v_params := jsonb_build_object('a', v_a, 'b', v_b, 'c', v_c);
      v_mistakes := ARRAY[(v_a + v_b) * v_c, v_ans + 1, v_ans - 1, v_a * v_b + v_c];
      v_vars := jsonb_build_object('a', v_a, 'b', v_b, 'c', v_c, 'bc', v_bc, 'ans', v_ans);

    WHEN 'phys_distance_si_kmh' THEN
      v_state := bilimyol_private.variant_prng_next(v_state); v_k := 1 + (v_state % 6);
      v_v := 18 * v_k;
      v_state := bilimyol_private.variant_prng_next(v_state); v_t := 1 + (v_state % 5);
      v_ans := 300 * v_k * v_t;
      v_params := jsonb_build_object('v', v_v, 't', v_t);
      v_mistakes := ARRAY[v_v * v_t, v_v * v_t * 60, 5 * v_k * v_t, v_ans * 2];
      v_vars := jsonb_build_object('v', v_v, 't', v_t, 'vMs', 5 * v_k, 'tSec', v_t * 60, 'ans', v_ans);

    WHEN 'phys_density_si_liter' THEN
      v_state := bilimyol_private.variant_prng_next(v_state); v_r10 := v_rho_arr[1 + (v_state % 5)::INT];
      v_state := bilimyol_private.variant_prng_next(v_state); v_vol := 5 * (2 + (v_state % 9));
      v_ans := (v_r10 * v_vol) / 10;
      v_params := jsonb_build_object('r', v_r10, 'V', v_vol);
      v_mistakes := ARRAY[
        v_ans * 10,
        CASE WHEN v_ans % 10 = 0 THEN v_ans / 10 ELSE NULL END,
        CASE WHEN (v_vol * 10) % v_r10 = 0 THEN (v_vol * 10) / v_r10 ELSE NULL END,
        v_ans + v_vol
      ];
      v_rho_disp := CASE v_r10 WHEN 6 THEN '0,6' WHEN 8 THEN '0,8' WHEN 10 THEN '1,0' WHEN 12 THEN '1,2' ELSE '1,6' END;
      v_vars := jsonb_build_object('r', v_r10, 'V', v_vol, 'rhoDisplay', v_rho_disp, 'ans', v_ans);

    WHEN 'phys_uniform_accel_distance' THEN
      v_state := bilimyol_private.variant_prng_next(v_state); v_a := 2 * (1 + (v_state % 4));
      v_state := bilimyol_private.variant_prng_next(v_state); v_t := 2 + (v_state % 9);
      v_ans := (v_a * v_t * v_t) / 2;
      v_params := jsonb_build_object('a', v_a, 't', v_t);
      v_mistakes := ARRAY[v_a * v_t, v_a * v_t * v_t, v_a * v_t * 2, v_ans + v_a];
      v_vars := jsonb_build_object('a', v_a, 't', v_t, 'ans', v_ans);

    WHEN 'phys_stopping_time' THEN
      v_state := bilimyol_private.variant_prng_next(v_state); v_a := 2 + (v_state % 7);
      v_state := bilimyol_private.variant_prng_next(v_state); v_t := 2 + (v_state % 9);
      v_v0 := v_a * v_t;
      v_ans := v_t;
      v_params := jsonb_build_object('a', v_a, 't', v_t, 'v0', v_v0);
      v_mistakes := ARRAY[v_v0 * v_a, v_a, v_v0 - v_a, v_t + 1];
      v_vars := jsonb_build_object('a', v_a, 'v0', v_v0, 'ans', v_ans);

    WHEN 'phys_free_fall_time' THEN
      v_state := bilimyol_private.variant_prng_next(v_state); v_t := 2 + (v_state % 8);
      v_h := 5 * v_t * v_t;
      v_ans := v_t;
      v_params := jsonb_build_object('t', v_t, 'h', v_h);
      v_mistakes := ARRAY[v_t * 2, v_t * v_t, v_t + 1, CASE WHEN v_h % 10 = 0 THEN v_h / 10 ELSE NULL END];
      v_vars := jsonb_build_object('h', v_h, 'ans', v_ans);

    WHEN 'phys_net_force_accel' THEN
      v_state := bilimyol_private.variant_prng_next(v_state); v_m := 2 + (v_state % 11);
      v_state := bilimyol_private.variant_prng_next(v_state); v_a := 2 + (v_state % 7);
      v_state := bilimyol_private.variant_prng_next(v_state); v_f2 := 6 + (v_state % 25);
      v_f1 := v_f2 + v_m * v_a;
      v_ans := v_a;
      v_params := jsonb_build_object('m', v_m, 'a', v_a, 'F2', v_f2, 'F1', v_f1);
      v_mistakes := ARRAY[
        CASE WHEN (v_f1 + v_f2) % v_m = 0 THEN (v_f1 + v_f2) / v_m ELSE NULL END,
        CASE WHEN v_f1 % v_m = 0 THEN v_f1 / v_m ELSE NULL END,
        v_a + 1,
        v_a * 2
      ];
      v_vars := jsonb_build_object('m', v_m, 'F1', v_f1, 'F2', v_f2, 'ans', v_ans);

    WHEN 'phys_elevator_weight' THEN
      v_state := bilimyol_private.variant_prng_next(v_state); v_m := 10 * (3 + (v_state % 7));
      v_state := bilimyol_private.variant_prng_next(v_state); v_a := 1 + (v_state % 5);
      v_ans := v_m * (10 - v_a);
      v_params := jsonb_build_object('m', v_m, 'a', v_a);
      v_mistakes := ARRAY[v_m * (10 + v_a), v_m * 10, v_m * v_a, v_ans + v_m];
      v_vars := jsonb_build_object('m', v_m, 'a', v_a, 'ans', v_ans);

    WHEN 'phys_work_delta_ke' THEN
      v_state := bilimyol_private.variant_prng_next(v_state); v_m := 2 * (1 + (v_state % 8));
      v_state := bilimyol_private.variant_prng_next(v_state); v_v1 := 2 + (v_state % 5);
      v_state := bilimyol_private.variant_prng_next(v_state); v_v2 := v_v1 + (2 + (v_state % 7));
      v_ans := (v_m * (v_v2 * v_v2 - v_v1 * v_v1)) / 2;
      v_params := jsonb_build_object('m', v_m, 'v1', v_v1, 'v2', v_v2);
      v_mistakes := ARRAY[
        (v_m * (v_v2 - v_v1) * (v_v2 - v_v1)) / 2,
        v_m * (v_v2 * v_v2 - v_v1 * v_v1),
        (v_m * v_v2 * v_v2) / 2,
        v_m * (v_v2 - v_v1)
      ];
      v_vars := jsonb_build_object('m', v_m, 'v1', v_v1, 'v2', v_v2, 'ans', v_ans);

    WHEN 'phys_centripetal_accel' THEN
      v_state := bilimyol_private.variant_prng_next(v_state); v_rad := 2 + (v_state % 7);
      v_state := bilimyol_private.variant_prng_next(v_state); v_k := 2 + (v_state % 5);
      v_v := v_rad * v_k;
      v_ans := v_rad * v_k * v_k;
      v_params := jsonb_build_object('R', v_rad, 'k', v_k, 'v', v_v);
      v_mistakes := ARRAY[v_v * v_rad, v_k, v_v * v_v, v_ans * 2];
      v_vars := jsonb_build_object('R', v_rad, 'v', v_v, 'ans', v_ans);

    WHEN 'phys_hydraulic_press' THEN
      v_state := bilimyol_private.variant_prng_next(v_state); v_s1 := 2 + (v_state % 9);
      v_state := bilimyol_private.variant_prng_next(v_state); v_k := 10 + (v_state % 41);
      v_s2 := v_s1 * v_k;
      v_state := bilimyol_private.variant_prng_next(v_state); v_f1 := 10 * (5 + (v_state % 26));
      v_ans := v_f1 * v_k;
      v_params := jsonb_build_object('S1', v_s1, 'k', v_k, 'S2', v_s2, 'F1', v_f1);
      v_mistakes := ARRAY[CASE WHEN v_ans % 2 = 0 THEN v_ans / 2 ELSE NULL END, v_f1 * v_s1, v_f1 + v_s2, v_ans * 2];
      v_vars := jsonb_build_object('S1', v_s1, 'S2', v_s2, 'F1', v_f1, 'ans', v_ans);

    WHEN 'phys_hydrostatic_pressure' THEN
      v_state := bilimyol_private.variant_prng_next(v_state); v_h := 4 + (v_state % 37);
      v_ans := 10 * v_h;
      v_params := jsonb_build_object('h', v_h);
      v_mistakes := ARRAY[v_h, v_h * 100, v_ans + 10, v_ans * 2];
      v_vars := jsonb_build_object('h', v_h, 'ans', v_ans);

    WHEN 'phys_celsius_kelvin' THEN
      v_state := bilimyol_private.variant_prng_next(v_state); v_t := 7 + (v_state % 121);
      v_ans := v_t + 273;
      v_params := jsonb_build_object('t', v_t);
      v_mistakes := ARRAY[273 - v_t, v_t, v_t + 300, v_ans + 100];
      v_vars := jsonb_build_object('t', v_t, 'ans', v_ans);

    WHEN 'phys_moles_mass' THEN
      v_state := bilimyol_private.variant_prng_next(v_state); v_molar := v_molar_arr[1 + (v_state % 5)::INT];
      v_state := bilimyol_private.variant_prng_next(v_state); v_nu := 2 + (v_state % 11);
      v_m := v_molar * v_nu;
      v_ans := v_nu;
      v_params := jsonb_build_object('M', v_molar, 'nu', v_nu, 'm', v_m);
      v_mistakes := ARRAY[v_molar, v_m, v_nu * 2, v_nu + 1];
      v_vars := jsonb_build_object('M', v_molar, 'm', v_m, 'ans', v_ans);

    WHEN 'phys_uniform_field_voltage' THEN
      v_state := bilimyol_private.variant_prng_next(v_state); v_efield := 500 * (2 + (v_state % 9));
      v_state := bilimyol_private.variant_prng_next(v_state); v_dcm := 2 * (1 + (v_state % 10));
      v_ans := (v_efield * v_dcm) / 100;
      v_params := jsonb_build_object('E', v_efield, 'd', v_dcm);
      v_mistakes := ARRAY[
        v_efield * v_dcm,
        CASE WHEN v_efield % v_dcm = 0 THEN v_efield / v_dcm ELSE NULL END,
        (v_efield * v_dcm) / 10,
        v_ans * 2
      ];
      v_vars := jsonb_build_object('E', v_efield, 'd', v_dcm, 'ans', v_ans);

    ELSE
      RAISE EXCEPTION 'Unsupported parametric generator kind: %', p_kind USING ERRCODE = '22023';
  END CASE;

  -- Build 3 unique distractors matching TS & Dart exactly
  FOREACH v_cand IN ARRAY v_mistakes LOOP
    IF v_cand IS NULL THEN CONTINUE; END IF;
    IF v_cand = v_ans THEN CONTINUE; END IF;
    IF NOT v_allow_negative AND v_cand <= 0 THEN CONTINUE; END IF;
    IF v_cand = ANY(v_distractors) THEN CONTINUE; END IF;
    v_distractors := array_append(v_distractors, v_cand);
    IF cardinality(v_distractors) = 3 THEN EXIT; END IF;
  END LOOP;

  v_step := GREATEST(1::BIGINT, (ABS(v_ans) + 5::BIGINT) / 10::BIGINT);
  v_kfill := 2;
  WHILE cardinality(v_distractors) < 3 LOOP
    v_cand := v_ans + v_kfill * v_step;
    IF v_cand <> v_ans AND (v_allow_negative OR v_cand > 0) AND NOT (v_cand = ANY(v_distractors)) THEN
      v_distractors := array_append(v_distractors, v_cand);
    END IF;
    v_kfill := v_kfill + 1;
  END LOOP;

  v_vals := ARRAY[v_ans, v_distractors[1], v_distractors[2], v_distractors[3]];
  v_ci := 0;
  FOR v_i IN REVERSE 3..1 LOOP
    v_state := bilimyol_private.variant_prng_next(v_state);
    v_j := (v_state % (v_i + 1))::INT;
    v_tmp := v_vals[v_i + 1];
    v_vals[v_i + 1] := v_vals[v_j + 1];
    v_vals[v_j + 1] := v_tmp;
    IF v_ci = v_i THEN
      v_ci := v_j;
    ELSIF v_ci = v_j THEN
      v_ci := v_i;
    END IF;
  END LOOP;

  IF p_avoid_index >= 0 AND p_avoid_index <= 3 AND v_ci = p_avoid_index THEN
    v_swap := (v_ci + 1) % 4;
    v_tmp := v_vals[v_ci + 1];
    v_vals[v_ci + 1] := v_vals[v_swap + 1];
    v_vals[v_swap + 1] := v_tmp;
    v_ci := v_swap;
  END IF;

  SELECT jsonb_agg(
    CASE WHEN v_unit_uz <> '' THEN val::TEXT || ' ' || v_unit_uz ELSE val::TEXT END
    ORDER BY ord
  )
  INTO v_options
  FROM unnest(v_vals) WITH ORDINALITY AS t(val, ord);

  v_text_uz := bilimyol_private.variant_interpolate(v_spec->>'textUz', v_vars);
  v_text_ru := bilimyol_private.variant_interpolate(v_spec->>'textRu', v_vars);
  v_exp_uz := bilimyol_private.variant_interpolate(v_spec->>'explanationUz', v_vars);
  v_exp_ru := bilimyol_private.variant_interpolate(v_spec->>'explanationRu', v_vars);
  v_wf_uz := bilimyol_private.variant_interpolate(v_spec->>'wrongFeedbackUz', v_vars);
  v_wf_ru := bilimyol_private.variant_interpolate(v_spec->>'wrongFeedbackRu', v_vars);
  v_hash := bilimyol_private.question_content_hash(v_text_uz, '', v_options);

  RETURN jsonb_build_object(
    'kind', p_kind,
    'courseId', v_course_id,
    'seed', p_seed,
    'avoidIndex', p_avoid_index,
    'params', v_params,
    'answerValue', v_ans,
    'textUz', v_text_uz,
    'textRu', v_text_ru,
    'options', v_options,
    'correctIndex', v_ci,
    'explanationUz', v_exp_uz,
    'explanationRu', v_exp_ru,
    'wrongFeedbackUz', v_wf_uz,
    'wrongFeedbackRu', v_wf_ru,
    'contentHash', v_hash
  );
END;
$$;

CREATE OR REPLACE FUNCTION bilimyol_private.validate_parametric_variant(
  p_kind TEXT,
  p_out JSONB
)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SET search_path = ''
AS $$
DECLARE
  v_spec JSONB;
  v_allow_negative BOOLEAN;
  v_unit_uz TEXT;
  v_p JSONB;
  v_solved BIGINT;
  v_ans BIGINT;
  v_ci INT;
  v_opts JSONB;
  v_formatted TEXT;
  v_match_cnt INT;
  v_unique_cnt INT;
  v_opt TEXT;
  v_raw_num TEXT;
  v_parsed BIGINT;
  v_ok BOOLEAN := false;
BEGIN
  SELECT k.spec INTO v_spec
  FROM bilimyol_private.question_generator_kinds k
  WHERE k.kind = p_kind;

  IF v_spec IS NULL OR p_out IS NULL THEN RETURN false; END IF;
  v_allow_negative := COALESCE((v_spec->>'allowNegative')::BOOLEAN, false);
  v_unit_uz := COALESCE(v_spec->>'unitUz', '');
  v_p := p_out->'params';
  IF jsonb_typeof(v_p) IS DISTINCT FROM 'object' THEN RETURN false; END IF;

  CASE p_kind
    WHEN 'math_add_2digit' THEN
      v_ok := (v_p->>'a')::BIGINT BETWEEN 21 AND 89 AND (v_p->>'b')::BIGINT BETWEEN 12 AND 79;
      v_solved := (v_p->>'a')::BIGINT + (v_p->>'b')::BIGINT;
    WHEN 'math_sub_2digit' THEN
      v_ok := (v_p->>'a')::BIGINT BETWEEN 41 AND 99 AND (v_p->>'b')::BIGINT BETWEEN 12 AND 39;
      v_solved := (v_p->>'a')::BIGINT - (v_p->>'b')::BIGINT;
    WHEN 'math_mul_table' THEN
      v_ok := (v_p->>'a')::BIGINT BETWEEN 3 AND 9 AND (v_p->>'b')::BIGINT BETWEEN 4 AND 9;
      v_solved := (v_p->>'a')::BIGINT * (v_p->>'b')::BIGINT;
    WHEN 'math_div_exact' THEN
      v_ok := (v_p->>'b')::BIGINT BETWEEN 3 AND 9 AND (v_p->>'q')::BIGINT BETWEEN 3 AND 9
              AND (v_p->>'a')::BIGINT = (v_p->>'b')::BIGINT * (v_p->>'q')::BIGINT;
      v_solved := (v_p->>'a')::BIGINT / NULLIF((v_p->>'b')::BIGINT, 0);
    WHEN 'math_linear_eq' THEN
      v_ok := (v_p->>'a')::BIGINT BETWEEN 2 AND 9 AND (v_p->>'x')::BIGINT BETWEEN 2 AND 12
              AND (v_p->>'b')::BIGINT BETWEEN 1 AND 20
              AND (v_p->>'c')::BIGINT = (v_p->>'a')::BIGINT * (v_p->>'x')::BIGINT + (v_p->>'b')::BIGINT;
      v_solved := ((v_p->>'c')::BIGINT - (v_p->>'b')::BIGINT) / NULLIF((v_p->>'a')::BIGINT, 0);
    WHEN 'math_linear_fn_value' THEN
      v_ok := (v_p->>'k')::BIGINT BETWEEN 2 AND 9 AND (v_p->>'x0')::BIGINT BETWEEN 2 AND 9
              AND ABS((v_p->>'m')::BIGINT) BETWEEN 1 AND 9;
      v_solved := (v_p->>'k')::BIGINT * (v_p->>'x0')::BIGINT + (v_p->>'m')::BIGINT;
    WHEN 'math_percent_of' THEN
      v_ok := (v_p->>'p')::BIGINT = ANY(ARRAY[10,20,25,50,75])
              AND (v_p->>'n')::BIGINT BETWEEN 40 AND 400 AND (v_p->>'n')::BIGINT % 20 = 0;
      v_solved := ((v_p->>'n')::BIGINT * (v_p->>'p')::BIGINT) / 100;
    WHEN 'math_order_of_ops' THEN
      v_ok := (v_p->>'a')::BIGINT BETWEEN 2 AND 20 AND (v_p->>'b')::BIGINT BETWEEN 2 AND 9
              AND (v_p->>'c')::BIGINT BETWEEN 2 AND 9;
      v_solved := (v_p->>'a')::BIGINT + (v_p->>'b')::BIGINT * (v_p->>'c')::BIGINT;
    WHEN 'phys_distance_si_kmh' THEN
      v_ok := (v_p->>'v')::BIGINT BETWEEN 18 AND 108 AND (v_p->>'v')::BIGINT % 18 = 0
              AND (v_p->>'t')::BIGINT BETWEEN 1 AND 5;
      v_solved := 300 * ((v_p->>'v')::BIGINT / 18) * (v_p->>'t')::BIGINT;
    WHEN 'phys_density_si_liter' THEN
      v_ok := (v_p->>'r')::BIGINT = ANY(ARRAY[6,8,10,12,16])
              AND (v_p->>'V')::BIGINT BETWEEN 10 AND 50 AND (v_p->>'V')::BIGINT % 5 = 0;
      v_solved := ((v_p->>'r')::BIGINT * (v_p->>'V')::BIGINT) / 10;
    WHEN 'phys_uniform_accel_distance' THEN
      v_ok := (v_p->>'a')::BIGINT BETWEEN 2 AND 8 AND (v_p->>'a')::BIGINT % 2 = 0
              AND (v_p->>'t')::BIGINT BETWEEN 2 AND 10;
      v_solved := ((v_p->>'a')::BIGINT * (v_p->>'t')::BIGINT * (v_p->>'t')::BIGINT) / 2;
    WHEN 'phys_stopping_time' THEN
      v_ok := (v_p->>'a')::BIGINT BETWEEN 2 AND 8 AND (v_p->>'t')::BIGINT BETWEEN 2 AND 10
              AND (v_p->>'v0')::BIGINT = (v_p->>'a')::BIGINT * (v_p->>'t')::BIGINT;
      v_solved := (v_p->>'v0')::BIGINT / NULLIF((v_p->>'a')::BIGINT, 0);
    WHEN 'phys_free_fall_time' THEN
      v_ok := (v_p->>'t')::BIGINT BETWEEN 2 AND 9
              AND (v_p->>'h')::BIGINT = 5 * (v_p->>'t')::BIGINT * (v_p->>'t')::BIGINT;
      v_solved := (v_p->>'t')::BIGINT;
    WHEN 'phys_net_force_accel' THEN
      v_ok := (v_p->>'m')::BIGINT BETWEEN 2 AND 12 AND (v_p->>'a')::BIGINT BETWEEN 2 AND 8
              AND (v_p->>'F2')::BIGINT BETWEEN 6 AND 30
              AND (v_p->>'F1')::BIGINT = (v_p->>'F2')::BIGINT + (v_p->>'m')::BIGINT * (v_p->>'a')::BIGINT;
      v_solved := ((v_p->>'F1')::BIGINT - (v_p->>'F2')::BIGINT) / NULLIF((v_p->>'m')::BIGINT, 0);
    WHEN 'phys_elevator_weight' THEN
      v_ok := (v_p->>'m')::BIGINT BETWEEN 30 AND 90 AND (v_p->>'m')::BIGINT % 10 = 0
              AND (v_p->>'a')::BIGINT BETWEEN 1 AND 5;
      v_solved := (v_p->>'m')::BIGINT * (10 - (v_p->>'a')::BIGINT);
    WHEN 'phys_work_delta_ke' THEN
      v_ok := (v_p->>'m')::BIGINT BETWEEN 2 AND 16 AND (v_p->>'m')::BIGINT % 2 = 0
              AND (v_p->>'v1')::BIGINT BETWEEN 2 AND 6
              AND (v_p->>'v2')::BIGINT BETWEEN (v_p->>'v1')::BIGINT + 2 AND (v_p->>'v1')::BIGINT + 8;
      v_solved := ((v_p->>'m')::BIGINT * ((v_p->>'v2')::BIGINT * (v_p->>'v2')::BIGINT - (v_p->>'v1')::BIGINT * (v_p->>'v1')::BIGINT)) / 2;
    WHEN 'phys_centripetal_accel' THEN
      v_ok := (v_p->>'R')::BIGINT BETWEEN 2 AND 8 AND (v_p->>'k')::BIGINT BETWEEN 2 AND 6
              AND (v_p->>'v')::BIGINT = (v_p->>'R')::BIGINT * (v_p->>'k')::BIGINT;
      v_solved := ((v_p->>'v')::BIGINT * (v_p->>'v')::BIGINT) / NULLIF((v_p->>'R')::BIGINT, 0);
    WHEN 'phys_hydraulic_press' THEN
      v_ok := (v_p->>'S1')::BIGINT BETWEEN 2 AND 10 AND (v_p->>'k')::BIGINT BETWEEN 10 AND 50
              AND (v_p->>'S2')::BIGINT = (v_p->>'S1')::BIGINT * (v_p->>'k')::BIGINT
              AND (v_p->>'F1')::BIGINT BETWEEN 50 AND 300 AND (v_p->>'F1')::BIGINT % 10 = 0;
      v_solved := (v_p->>'F1')::BIGINT * ((v_p->>'S2')::BIGINT / NULLIF((v_p->>'S1')::BIGINT, 0));
    WHEN 'phys_hydrostatic_pressure' THEN
      v_ok := (v_p->>'h')::BIGINT BETWEEN 4 AND 40;
      v_solved := 10 * (v_p->>'h')::BIGINT;
    WHEN 'phys_celsius_kelvin' THEN
      v_ok := (v_p->>'t')::BIGINT BETWEEN 7 AND 127;
      v_solved := (v_p->>'t')::BIGINT + 273;
    WHEN 'phys_moles_mass' THEN
      v_ok := (v_p->>'M')::BIGINT = ANY(ARRAY[2,16,28,32,44])
              AND (v_p->>'nu')::BIGINT BETWEEN 2 AND 12
              AND (v_p->>'m')::BIGINT = (v_p->>'M')::BIGINT * (v_p->>'nu')::BIGINT;
      v_solved := (v_p->>'m')::BIGINT / NULLIF((v_p->>'M')::BIGINT, 0);
    WHEN 'phys_uniform_field_voltage' THEN
      v_ok := (v_p->>'E')::BIGINT BETWEEN 1000 AND 5000 AND (v_p->>'E')::BIGINT % 500 = 0
              AND (v_p->>'d')::BIGINT BETWEEN 2 AND 20 AND (v_p->>'d')::BIGINT % 2 = 0;
      v_solved := ((v_p->>'E')::BIGINT * (v_p->>'d')::BIGINT) / 100;
    ELSE
      RETURN false;
  END CASE;

  IF NOT v_ok OR v_solved IS NULL THEN RETURN false; END IF;
  v_ans := (p_out->>'answerValue')::BIGINT;
  IF v_solved IS DISTINCT FROM v_ans THEN RETURN false; END IF;
  IF NOT v_allow_negative AND v_solved <= 0 THEN RETURN false; END IF;

  v_opts := p_out->'options';
  v_ci := (p_out->>'correctIndex')::INT;
  IF jsonb_typeof(v_opts) IS DISTINCT FROM 'array' OR jsonb_array_length(v_opts) <> 4 THEN
    RETURN false;
  END IF;
  IF v_ci IS NULL OR v_ci < 0 OR v_ci > 3 THEN RETURN false; END IF;

  SELECT count(DISTINCT val) INTO v_unique_cnt
  FROM jsonb_array_elements_text(v_opts) AS t(val);
  IF v_unique_cnt <> 4 THEN RETURN false; END IF;

  v_formatted := CASE WHEN v_unit_uz <> '' THEN v_solved::TEXT || ' ' || v_unit_uz ELSE v_solved::TEXT END;
  IF (v_opts->>v_ci) IS DISTINCT FROM v_formatted THEN RETURN false; END IF;

  SELECT count(*) INTO v_match_cnt
  FROM jsonb_array_elements_text(v_opts) AS t(val)
  WHERE val = v_formatted;
  IF v_match_cnt <> 1 THEN RETURN false; END IF;

  FOR v_opt IN SELECT val FROM jsonb_array_elements_text(v_opts) AS t(val) LOOP
    IF v_unit_uz <> '' AND right(v_opt, length(v_unit_uz) + 1) = ' ' || v_unit_uz THEN
      v_raw_num := left(v_opt, length(v_opt) - length(v_unit_uz) - 1);
    ELSE
      v_raw_num := v_opt;
    END IF;
    BEGIN
      v_parsed := v_raw_num::BIGINT;
    EXCEPTION WHEN others THEN
      RETURN false;
    END;
    IF NOT v_allow_negative AND v_parsed <= 0 THEN RETURN false; END IF;
  END LOOP;

  RETURN true;
EXCEPTION WHEN others THEN
  RETURN false;
END;
$$;

-- ============================================================================
-- 5. BASE RESOLUTION, LATEST EFFECTIVE RESULT & PAYLOAD FORMATTER
-- ============================================================================

CREATE OR REPLACE FUNCTION bilimyol_private.resolve_variant_base(
  p_user_id UUID,
  p_lesson_id TEXT,
  p_question_id TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SET search_path = ''
AS $$
DECLARE
  v_root_id TEXT := p_question_id;
  v_lesson RECORD;
  v_qjson JSONB := NULL;
  v_graded_skill TEXT := NULL;
  v_step_ids JSONB := '[]'::jsonb;
  v_q_row RECORD;
  v_qtype TEXT;
  v_family TEXT;
  v_difficulty TEXT;
  v_cefr TEXT;
  v_topic TEXT;
  v_correct_idx INT;
BEGIN
  -- Map issued variant ID back to its root source_question_id
  SELECT i.source_question_id
  INTO v_root_id
  FROM bilimyol_private.question_variant_issues i
  WHERE i.user_id = p_user_id
    AND i.lesson_id = p_lesson_id
    AND i.variant_question_id = p_question_id
  ORDER BY i.created_at DESC
  LIMIT 1;

  IF v_root_id IS NULL THEN
    SELECT COALESCE(q.variant_source_question_id, p_question_id)
    INTO v_root_id
    FROM public.questions q
    WHERE q.id = p_question_id AND q.is_variant;
  END IF;

  v_root_id := COALESCE(v_root_id, p_question_id);

  -- Lesson must be published and not archived
  SELECT l.id, l.course_id, l.skill_id, l.module_id, l.cefr_level,
         l.steps, l.reinforcement_exercise, l.alternate_exercise
  INTO v_lesson
  FROM public.lessons l
  WHERE l.id = p_lesson_id
    AND l.is_published
    AND NOT COALESCE(l.is_archived, false);

  IF v_lesson.id IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT COALESCE(jsonb_agg(qid), '[]'::jsonb)
  INTO v_step_ids
  FROM (
    SELECT COALESCE(step->'interactiveQuestion', step->'interactive_question')->>'id' AS qid
    FROM jsonb_array_elements(
      CASE WHEN jsonb_typeof(v_lesson.steps) = 'array' THEN v_lesson.steps ELSE '[]'::jsonb END
    ) AS s(step)
    WHERE NULLIF(COALESCE(step->'interactiveQuestion', step->'interactive_question')->>'id', '') IS NOT NULL
  ) x;

  -- 1. Check lesson steps
  SELECT COALESCE(step->'interactiveQuestion', step->'interactive_question')
  INTO v_qjson
  FROM jsonb_array_elements(
    CASE WHEN jsonb_typeof(v_lesson.steps) = 'array' THEN v_lesson.steps ELSE '[]'::jsonb END
  ) AS s(step)
  WHERE COALESCE(step->'interactiveQuestion', step->'interactive_question')->>'id' = v_root_id
  LIMIT 1;

  IF v_qjson IS NOT NULL THEN
    v_graded_skill := v_lesson.skill_id;
  END IF;

  -- 2. Check lesson reinforcement_exercise
  IF v_qjson IS NULL
     AND jsonb_typeof(v_lesson.reinforcement_exercise) = 'object'
     AND v_lesson.reinforcement_exercise->>'id' = v_root_id THEN
    v_qjson := v_lesson.reinforcement_exercise;
    v_graded_skill := v_lesson.skill_id;
  END IF;

  -- 3. Check lesson alternate_exercise
  IF v_qjson IS NULL
     AND jsonb_typeof(v_lesson.alternate_exercise) = 'object'
     AND v_lesson.alternate_exercise->>'id' = v_root_id THEN
    v_qjson := v_lesson.alternate_exercise;
    v_graded_skill := v_lesson.skill_id;
  END IF;

  -- 4. Check public.questions
  IF v_qjson IS NULL THEN
    SELECT q.*
    INTO v_q_row
    FROM public.questions q
    WHERE q.id = v_root_id AND NOT q.is_placement AND NOT q.is_variant;

    IF v_q_row.id IS NOT NULL AND v_q_row.course_id = v_lesson.course_id THEN
      v_graded_skill := v_q_row.skill_id;
      v_qjson := jsonb_build_object(
        'id', v_q_row.id,
        'courseId', v_q_row.course_id,
        'skillId', v_q_row.skill_id,
        'text', v_q_row.text,
        'textRu', v_q_row.text_ru,
        'contextSnippet', v_q_row.context_snippet,
        'options', v_q_row.options,
        'optionsRu', v_q_row.options_ru,
        'correctIndex', v_q_row.correct_index,
        'difficulty', v_q_row.difficulty,
        'explanation', v_q_row.explanation,
        'explanationRu', v_q_row.explanation_ru,
        'cefrLevel', v_q_row.cefr_level,
        'questionType', 'multiple_choice'
      );
    END IF;
  END IF;

  IF v_qjson IS NULL THEN
    RETURN NULL;
  END IF;

  v_qtype := COALESCE(v_qjson->>'questionType', v_qjson->>'question_type', 'multiple_choice');
  v_family := bilimyol_private.variant_mode_family(v_qtype);
  v_difficulty := COALESCE(NULLIF(btrim(v_qjson->>'difficulty'), ''), 'easy');
  v_cefr := COALESCE(NULLIF(btrim(COALESCE(v_qjson->>'cefrLevel', v_qjson->>'cefr_level')), ''), '');
  v_topic := COALESCE(NULLIF(btrim(v_qjson->>'topic'), ''), '');
  v_correct_idx := COALESCE((v_qjson->>'correctIndex')::INT, (v_qjson->>'correct_index')::INT, -1);

  RETURN jsonb_build_object(
    'rootId', v_root_id,
    'courseId', v_lesson.course_id,
    'lessonId', v_lesson.id,
    'gradedSkillId', v_graded_skill,
    'questionSkillId', COALESCE(NULLIF(btrim(COALESCE(v_qjson->>'skillId', v_qjson->>'skill_id')), ''), ''),
    'difficulty', v_difficulty,
    'questionType', v_qtype,
    'modeFamily', v_family,
    'cefrLevel', v_cefr,
    'moduleId', COALESCE(v_lesson.module_id, ''),
    'topic', v_topic,
    'baseCorrectIndex', v_correct_idx,
    'stepQuestionIds', v_step_ids,
    'questionJson', v_qjson
  );
END;
$$;

CREATE OR REPLACE FUNCTION bilimyol_private.variant_effective_latest(
  p_user_id UUID,
  p_lesson_id TEXT,
  p_base_question_id TEXT
)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  SELECT a.is_correct
  FROM public.answer_attempts a
  WHERE a.user_id = p_user_id
    AND a.lesson_id = p_lesson_id
    AND (
      a.question_id = p_base_question_id
      OR a.question_id IN (
        SELECT i.variant_question_id
        FROM bilimyol_private.question_variant_issues i
        WHERE i.user_id = p_user_id
          AND i.lesson_id = p_lesson_id
          AND i.source_question_id = p_base_question_id
      )
    )
  ORDER BY a.created_at DESC, a.id DESC
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION bilimyol_private.build_variant_issue_payload(
  p_issue_id UUID,
  p_replayed BOOLEAN DEFAULT false,
  p_reused BOOLEAN DEFAULT false
)
RETURNS JSONB
LANGUAGE plpgsql
STABLE
SET search_path = ''
AS $$
DECLARE
  v_issue RECORD;
  v_q_row RECORD;
  v_raw_q JSONB := NULL;
  v_sanitized JSONB;
BEGIN
  SELECT * INTO v_issue
  FROM bilimyol_private.question_variant_issues
  WHERE id = p_issue_id;

  IF v_issue.id IS NULL THEN
    RETURN NULL;
  END IF;

  -- Lookup question payload from public.questions first (covers parametric, AI, bank, mirrored alternates)
  SELECT q.* INTO v_q_row
  FROM public.questions q
  WHERE q.id = v_issue.variant_question_id;

  IF v_q_row.id IS NOT NULL THEN
    v_raw_q := jsonb_strip_nulls(jsonb_build_object(
      'id', v_q_row.id,
      'courseId', v_q_row.course_id,
      'skillId', v_issue.skill_id,
      'text', v_q_row.text,
      'textRu', v_q_row.text_ru,
      'contextSnippet', v_q_row.context_snippet,
      'options', v_q_row.options,
      'optionsRu', COALESCE(v_q_row.options_ru, v_q_row.options),
      'difficulty', v_q_row.difficulty,
      'questionType', 'multiple_choice',
      'cefrLevel', v_q_row.cefr_level,
      'formulaLatex', v_q_row.formula_latex,
      'audioSimText', v_q_row.audio_sim_text,
      'audioSimSpeaker', v_q_row.audio_sim_speaker,
      'media', v_q_row.media,
      'isVariant', true
    ));
  ELSE
    -- Lookup from lessons.reinforcement_exercise or alternate_exercise (pool variant)
    SELECT l.reinforcement_exercise
    INTO v_raw_q
    FROM public.lessons l
    WHERE jsonb_typeof(l.reinforcement_exercise) = 'object'
      AND l.reinforcement_exercise->>'id' = v_issue.variant_question_id
    LIMIT 1;

    IF v_raw_q IS NULL THEN
      SELECT l.alternate_exercise
      INTO v_raw_q
      FROM public.lessons l
      WHERE jsonb_typeof(l.alternate_exercise) = 'object'
        AND l.alternate_exercise->>'id' = v_issue.variant_question_id
      LIMIT 1;
    END IF;

    IF v_raw_q IS NOT NULL THEN
      v_raw_q := v_raw_q || jsonb_build_object(
        'courseId', v_issue.course_id,
        'skillId', v_issue.skill_id,
        'difficulty', COALESCE(v_raw_q->>'difficulty', v_issue.difficulty, 'easy'),
        'questionType', COALESCE(v_raw_q->>'questionType', v_raw_q->>'question_type', 'multiple_choice'),
        'isVariant', true
      );
    END IF;
  END IF;

  IF v_raw_q IS NULL THEN
    RETURN NULL;
  END IF;

  v_sanitized := public.sanitize_learner_content(v_raw_q) || jsonb_build_object(
    'id', v_issue.variant_question_id,
    'courseId', v_issue.course_id,
    'skillId', v_issue.skill_id,
    'isVariant', true
  );

  RETURN jsonb_build_object(
    'status', 'issued',
    'replayed', p_replayed,
    'reused', p_reused,
    'question', v_sanitized,
    'variant', jsonb_build_object(
      'issueId', v_issue.id,
      'baseQuestionId', v_issue.source_question_id,
      'variantQuestionId', v_issue.variant_question_id,
      'kind', v_issue.variant_kind,
      'templateId', v_issue.template_id,
      'attemptNo', v_issue.attempt_no
    )
  );
END;
$$;

-- ============================================================================
-- 6. PUBLIC RPC: issue_question_variant & get_lesson_variant_state
-- ============================================================================

CREATE OR REPLACE FUNCTION public.issue_question_variant(
  p_lesson_id TEXT,
  p_question_id TEXT,
  p_request_key TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_existing_issue_id UUID;
  v_base JSONB;
  v_root_id TEXT;
  v_course_id TEXT;
  v_graded_skill TEXT;
  v_q_skill TEXT;
  v_difficulty TEXT;
  v_family TEXT;
  v_cefr TEXT;
  v_module_id TEXT;
  v_topic TEXT;
  v_base_q JSONB;
  v_step_ids TEXT[];
  v_latest BOOLEAN;
  v_active_issue_id UUID;
  v_attempt_no INT;
  v_avoid_idx INT;
  v_seen_hashes TEXT[];
  v_seen_qids TEXT[];
  v_prior_texts TEXT[];
  v_tpl_kind TEXT;
  v_try INT;
  v_seed BIGINT;
  v_gen JSONB;
  v_gen_hash TEXT;
  v_var_qid TEXT;
  v_new_issue_id UUID;
  v_pool RECORD;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Autentifikatsiya talab qilinadi.' USING ERRCODE = '42501';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = v_uid AND account_status = 'active'
  ) THEN
    RAISE EXCEPTION 'Hisobingiz vaqtincha to‘xtatilgan.' USING ERRCODE = '42501';
  END IF;

  PERFORM bilimyol_private.consume_rpc_rate_limit('issue_question_variant', 30, interval '1 minute');

  IF p_request_key IS NULL OR p_request_key !~ '^[A-Za-z0-9_-]{1,80}$' THEN
    RAISE EXCEPTION 'So‘rov kaliti noto‘g‘ri.' USING ERRCODE = '22023';
  END IF;

  -- Replay check for exact idempotency key
  SELECT i.id INTO v_existing_issue_id
  FROM bilimyol_private.question_variant_issues i
  WHERE i.user_id = v_uid AND i.request_key = p_request_key;

  IF v_existing_issue_id IS NOT NULL THEN
    RETURN bilimyol_private.build_variant_issue_payload(v_existing_issue_id, true, false);
  END IF;

  -- Resolve root base question
  v_base := bilimyol_private.resolve_variant_base(v_uid, p_lesson_id, p_question_id);
  IF v_base IS NULL THEN
    RAISE EXCEPTION 'Dars yoki savol topilmadi.' USING ERRCODE = '22023';
  END IF;

  v_root_id := v_base->>'rootId';
  v_course_id := v_base->>'courseId';
  v_graded_skill := v_base->>'gradedSkillId';
  v_q_skill := v_base->>'questionSkillId';
  v_difficulty := v_base->>'difficulty';
  v_family := v_base->>'modeFamily';
  v_cefr := v_base->>'cefrLevel';
  v_module_id := v_base->>'moduleId';
  v_topic := v_base->>'topic';
  v_base_q := v_base->'questionJson';

  IF v_course_id = 'course_math_01' AND NOT public.can_open_math_lesson(p_lesson_id) THEN
    RAISE EXCEPTION 'Avval tayanch mavzularni o‘zlashtiring.' USING ERRCODE = '42501';
  END IF;

  IF v_family = 'self_assessed' THEN
    RETURN jsonb_build_object('status', 'not_needed');
  END IF;

  -- Serialize concurrent retry requests for (user, lesson, base)
  PERFORM pg_advisory_xact_lock(
    hashtextextended('variant:' || v_uid::TEXT || ':' || p_lesson_id || ':' || v_root_id, 0)
  );

  -- Re-check replay after lock acquisition
  SELECT i.id INTO v_existing_issue_id
  FROM bilimyol_private.question_variant_issues i
  WHERE i.user_id = v_uid AND i.request_key = p_request_key;

  IF v_existing_issue_id IS NOT NULL THEN
    RETURN bilimyol_private.build_variant_issue_payload(v_existing_issue_id, true, false);
  END IF;

  -- Reuse active unanswered variant if one already exists
  SELECT i.id INTO v_active_issue_id
  FROM bilimyol_private.question_variant_issues i
  WHERE i.user_id = v_uid
    AND i.lesson_id = p_lesson_id
    AND i.source_question_id = v_root_id
    AND i.status = 'active'
  LIMIT 1;

  IF v_active_issue_id IS NOT NULL THEN
    RETURN bilimyol_private.build_variant_issue_payload(v_active_issue_id, false, true);
  END IF;

  -- Must have a wrong latest attempt before issuing a retry variant
  v_latest := bilimyol_private.variant_effective_latest(v_uid, p_lesson_id, v_root_id);
  IF v_latest IS NULL OR v_latest = true THEN
    RETURN jsonb_build_object('status', 'not_needed');
  END IF;

  SELECT COALESCE(MAX(i.attempt_no), 0) + 1
  INTO v_attempt_no
  FROM bilimyol_private.question_variant_issues i
  WHERE i.user_id = v_uid
    AND i.lesson_id = p_lesson_id
    AND i.source_question_id = v_root_id;

  SELECT i.correct_position
  INTO v_avoid_idx
  FROM bilimyol_private.question_variant_issues i
  WHERE i.user_id = v_uid
    AND i.lesson_id = p_lesson_id
    AND i.source_question_id = v_root_id
  ORDER BY i.attempt_no DESC, i.created_at DESC
  LIMIT 1;

  v_avoid_idx := COALESCE(v_avoid_idx, (v_base->>'baseCorrectIndex')::INT, -1);

  SELECT ARRAY(SELECT jsonb_array_elements_text(v_base->'stepQuestionIds'))
  INTO v_step_ids;

  -- Build seen hashes, seen question IDs, and prior texts
  SELECT ARRAY(
    SELECT DISTINCT h FROM (
      SELECT bilimyol_private.question_content_hash(
        v_base_q->>'text',
        COALESCE(v_base_q->>'contextSnippet', v_base_q->>'context_snippet', ''),
        v_base_q->'options'
      ) AS h
      UNION
      SELECT i.content_hash AS h
      FROM bilimyol_private.question_variant_issues i
      WHERE i.user_id = v_uid
        AND i.lesson_id = p_lesson_id
        AND i.source_question_id = v_root_id
      UNION
      SELECT bilimyol_private.question_content_hash(q.text, q.context_snippet, q.options) AS h
      FROM public.answer_attempts a
      JOIN public.questions q ON q.id = a.question_id
      WHERE a.user_id = v_uid AND a.lesson_id = p_lesson_id
    ) s WHERE h IS NOT NULL
  ) INTO v_seen_hashes;

  SELECT ARRAY(
    SELECT DISTINCT qid FROM (
      SELECT v_root_id AS qid
      UNION
      SELECT unnest(COALESCE(v_step_ids, ARRAY[]::TEXT[])) AS qid
      UNION
      SELECT a.question_id AS qid
      FROM public.answer_attempts a
      WHERE a.user_id = v_uid
      UNION
      SELECT i.variant_question_id AS qid
      FROM bilimyol_private.question_variant_issues i
      WHERE i.user_id = v_uid
        AND i.lesson_id = p_lesson_id
        AND i.source_question_id = v_root_id
    ) s WHERE qid IS NOT NULL
  ) INTO v_seen_qids;

  SELECT ARRAY(
    SELECT DISTINCT txt FROM (
      SELECT v_base_q->>'text' AS txt
      UNION
      SELECT q.text AS txt
      FROM bilimyol_private.question_variant_issues i
      JOIN public.questions q ON q.id = i.variant_question_id
      WHERE i.user_id = v_uid
        AND i.lesson_id = p_lesson_id
        AND i.source_question_id = v_root_id
      UNION
      SELECT l.reinforcement_exercise->>'text' AS txt
      FROM bilimyol_private.question_variant_issues i
      JOIN public.lessons l ON l.reinforcement_exercise->>'id' = i.variant_question_id
      WHERE i.user_id = v_uid
        AND i.lesson_id = p_lesson_id
        AND i.source_question_id = v_root_id
    ) s WHERE NULLIF(btrim(txt), '') IS NOT NULL
  ) INTO v_prior_texts;

  -- =========================================================================
  -- TIER 1: PARAMETRIC DETERMINISTIC GENERATOR (multiple_choice mapped bases)
  -- =========================================================================
  SELECT t.kind INTO v_tpl_kind
  FROM bilimyol_private.question_variant_templates t
  WHERE t.question_id = v_root_id AND t.course_id = v_course_id;

  IF v_tpl_kind IS NOT NULL AND (v_base->>'questionType') = 'multiple_choice' THEN
    FOR v_try IN 1..25 LOOP
      v_seed := ABS(hashtextextended(
        v_uid::TEXT || ':' || v_root_id || ':' || v_attempt_no::TEXT || ':' || v_try::TEXT,
        0
      )) % 2147483646::BIGINT;

      v_gen := bilimyol_private.generate_parametric_variant(v_tpl_kind, v_seed, v_avoid_idx);
      IF NOT bilimyol_private.validate_parametric_variant(v_tpl_kind, v_gen) THEN
        CONTINUE;
      END IF;

      v_gen_hash := v_gen->>'contentHash';
      IF v_gen_hash = ANY(COALESCE(v_seen_hashes, ARRAY[]::TEXT[])) THEN
        CONTINUE;
      END IF;

      v_var_qid := 'qv_' || left(
        encode(
          extensions.digest(convert_to(v_graded_skill || '|' || v_gen_hash, 'UTF8'), 'sha256'),
          'hex'
        ),
        24
      );
      IF v_var_qid = ANY(COALESCE(v_seen_qids, ARRAY[]::TEXT[])) THEN
        CONTINUE;
      END IF;

      INSERT INTO public.questions (
        id, course_id, skill_id, text, text_ru, options, options_ru,
        correct_index, difficulty, explanation, explanation_ru,
        cefr_level, is_placement, is_variant,
        variant_source_question_id, variant_template_id,
        generation_seed, content_hash, variant_provenance
      ) VALUES (
        v_var_qid,
        v_course_id,
        v_graded_skill,
        v_gen->>'textUz',
        v_gen->>'textRu',
        v_gen->'options',
        v_gen->'options',
        (v_gen->>'correctIndex')::INT,
        v_difficulty,
        v_gen->>'explanationUz',
        v_gen->>'explanationRu',
        NULLIF(v_cefr, ''),
        false,
        true,
        v_root_id,
        v_tpl_kind,
        v_seed,
        v_gen_hash,
        'parametric'
      )
      ON CONFLICT DO NOTHING;

      INSERT INTO bilimyol_private.question_variant_issues (
        user_id, course_id, lesson_id, skill_id, source_question_id,
        variant_question_id, variant_kind, template_id, generation_seed,
        content_hash, difficulty, correct_position, attempt_no, request_key, status
      ) VALUES (
        v_uid, v_course_id, p_lesson_id, v_graded_skill, v_root_id,
        v_var_qid, 'parametric', v_tpl_kind, v_seed,
        v_gen_hash, v_difficulty, (v_gen->>'correctIndex')::INT, v_attempt_no, p_request_key, 'active'
      )
      RETURNING id INTO v_new_issue_id;

      RETURN bilimyol_private.build_variant_issue_payload(v_new_issue_id, false, false);
    END LOOP;
  END IF;

  -- =========================================================================
  -- TIER 2: CURATED EQUIVALENT POOL (reinforcement, gradeable alternates, bank)
  -- =========================================================================
  WITH raw_pool AS (
    -- Published lesson reinforcement_exercise
    SELECT
      l.reinforcement_exercise->>'id' AS qid,
      l.course_id,
      l.skill_id AS graded_skill,
      COALESCE(NULLIF(btrim(COALESCE(l.reinforcement_exercise->>'skillId', l.reinforcement_exercise->>'skill_id')), ''), '') AS q_skill,
      COALESCE(NULLIF(btrim(l.reinforcement_exercise->>'difficulty'), ''), 'easy') AS diff,
      bilimyol_private.variant_mode_family(COALESCE(l.reinforcement_exercise->>'questionType', l.reinforcement_exercise->>'question_type', 'multiple_choice')) AS fam,
      COALESCE(NULLIF(btrim(COALESCE(l.reinforcement_exercise->>'cefrLevel', l.reinforcement_exercise->>'cefr_level')), ''), '') AS cefr,
      COALESCE(l.module_id, '') AS mod_id,
      COALESCE(NULLIF(btrim(l.reinforcement_exercise->>'topic'), ''), '') AS q_topic,
      l.id AS src_lesson_id,
      'lesson_reinforcement'::TEXT AS src_kind,
      l.reinforcement_exercise->>'text' AS q_text,
      COALESCE(l.reinforcement_exercise->>'contextSnippet', l.reinforcement_exercise->>'context_snippet', '') AS q_ctx,
      l.reinforcement_exercise->'options' AS q_opts,
      COALESCE((l.reinforcement_exercise->>'correctIndex')::INT, (l.reinforcement_exercise->>'correct_index')::INT) AS q_ci,
      l.reinforcement_exercise AS q_json
    FROM public.lessons l
    WHERE l.course_id = v_course_id
      AND l.is_published
      AND NOT COALESCE(l.is_archived, false)
      AND jsonb_typeof(l.reinforcement_exercise) = 'object'
      AND NULLIF(l.reinforcement_exercise->>'id', '') IS NOT NULL

    UNION ALL

    -- Published lesson alternate_exercise (gradeable choice alternates)
    SELECT
      l.alternate_exercise->>'id' AS qid,
      l.course_id,
      l.skill_id AS graded_skill,
      COALESCE(NULLIF(btrim(COALESCE(l.alternate_exercise->>'skillId', l.alternate_exercise->>'skill_id')), ''), '') AS q_skill,
      COALESCE(NULLIF(btrim(l.alternate_exercise->>'difficulty'), ''), 'easy') AS diff,
      bilimyol_private.variant_mode_family(COALESCE(l.alternate_exercise->>'questionType', l.alternate_exercise->>'question_type', 'multiple_choice')) AS fam,
      COALESCE(NULLIF(btrim(COALESCE(l.alternate_exercise->>'cefrLevel', l.alternate_exercise->>'cefr_level')), ''), '') AS cefr,
      COALESCE(l.module_id, '') AS mod_id,
      COALESCE(NULLIF(btrim(l.alternate_exercise->>'topic'), ''), '') AS q_topic,
      l.id AS src_lesson_id,
      'lesson_alternate'::TEXT AS src_kind,
      l.alternate_exercise->>'text' AS q_text,
      COALESCE(l.alternate_exercise->>'contextSnippet', l.alternate_exercise->>'context_snippet', '') AS q_ctx,
      l.alternate_exercise->'options' AS q_opts,
      COALESCE((l.alternate_exercise->>'correctIndex')::INT, (l.alternate_exercise->>'correct_index')::INT) AS q_ci,
      l.alternate_exercise AS q_json
    FROM public.lessons l
    WHERE l.course_id = v_course_id
      AND l.is_published
      AND NOT COALESCE(l.is_archived, false)
      AND jsonb_typeof(l.alternate_exercise) = 'object'
      AND NULLIF(l.alternate_exercise->>'id', '') IS NOT NULL
      AND COALESCE((l.alternate_exercise->>'correctIndex')::INT, (l.alternate_exercise->>'correct_index')::INT) IS NOT NULL

    UNION ALL

    -- Non-placement, non-variant bank rows in public.questions
    SELECT
      q.id AS qid,
      q.course_id,
      q.skill_id AS graded_skill,
      q.skill_id AS q_skill,
      COALESCE(NULLIF(btrim(q.difficulty), ''), 'easy') AS diff,
      'choice'::TEXT AS fam,
      COALESCE(NULLIF(btrim(q.cefr_level), ''), '') AS cefr,
      ''::TEXT AS mod_id,
      ''::TEXT AS q_topic,
      NULL::TEXT AS src_lesson_id,
      'question_bank'::TEXT AS src_kind,
      q.text AS q_text,
      COALESCE(q.context_snippet, '') AS q_ctx,
      q.options AS q_opts,
      q.correct_index AS q_ci,
      NULL::JSONB AS q_json
    FROM public.questions q
    WHERE q.course_id = v_course_id
      AND NOT q.is_placement
      AND NOT q.is_variant
  ),
  scored AS (
    SELECT
      rp.*,
      bilimyol_private.question_content_hash(rp.q_text, rp.q_ctx, rp.q_opts) AS c_hash,
      CASE
        WHEN rp.src_lesson_id = p_lesson_id AND rp.src_kind IN ('lesson_reinforcement', 'lesson_alternate') THEN 1
        WHEN v_module_id <> '' AND rp.mod_id = v_module_id THEN 2
        WHEN v_topic <> '' AND rp.q_topic = v_topic THEN 3
        ELSE 4
      END AS rank_score,
      md5(v_uid::TEXT || v_root_id || rp.qid) AS tie_break
    FROM raw_pool rp
    WHERE rp.graded_skill = v_graded_skill
      AND (v_q_skill = '' OR rp.q_skill = '' OR rp.q_skill = v_q_skill)
      AND rp.diff = v_difficulty
      AND rp.fam = v_family
      AND (v_cefr = '' OR rp.cefr = v_cefr)
      AND NOT (rp.qid = ANY(COALESCE(v_seen_qids, ARRAY[]::TEXT[])))
  )
  SELECT *
  INTO v_pool
  FROM scored s
  WHERE NOT (s.c_hash = ANY(COALESCE(v_seen_hashes, ARRAY[]::TEXT[])))
    AND NOT EXISTS (
      SELECT 1
      FROM unnest(COALESCE(v_prior_texts, ARRAY[]::TEXT[])) AS pt(txt)
      WHERE bilimyol_private.text_jaccard(s.q_text, pt.txt) >= 0.85
    )
  ORDER BY s.rank_score ASC, s.tie_break ASC
  LIMIT 1;

  IF v_pool.qid IS NOT NULL THEN
    -- Ensure lesson_alternate choice items are gradeable via public.questions without touching submit_answer_attempt
    IF v_pool.src_kind = 'lesson_alternate' THEN
      INSERT INTO public.questions (
        id, course_id, skill_id, text, text_ru, context_snippet,
        options, options_ru, correct_index, difficulty,
        explanation, explanation_ru, cefr_level,
        is_placement, is_variant, variant_source_question_id, content_hash
      ) VALUES (
        v_pool.qid,
        v_course_id,
        v_graded_skill,
        v_pool.q_text,
        v_pool.q_json->>'textRu',
        NULLIF(v_pool.q_ctx, ''),
        v_pool.q_opts,
        COALESCE(v_pool.q_json->'optionsRu', v_pool.q_opts),
        v_pool.q_ci,
        v_difficulty,
        COALESCE(v_pool.q_json->>'explanation', 'Javob tekshirildi.'),
        v_pool.q_json->>'explanationRu',
        NULLIF(v_pool.cefr, ''),
        false,
        true,
        v_root_id,
        v_pool.c_hash
      )
      ON CONFLICT DO NOTHING;
    END IF;

    INSERT INTO bilimyol_private.question_variant_issues (
      user_id, course_id, lesson_id, skill_id, source_question_id,
      variant_question_id, variant_kind, template_id, generation_seed,
      content_hash, difficulty, correct_position, attempt_no, request_key, status
    ) VALUES (
      v_uid, v_course_id, p_lesson_id, v_graded_skill, v_root_id,
      v_pool.qid, 'pool', NULL, NULL,
      v_pool.c_hash, v_difficulty, v_pool.q_ci, v_attempt_no, p_request_key, 'active'
    )
    RETURNING id INTO v_new_issue_id;

    RETURN bilimyol_private.build_variant_issue_payload(v_new_issue_id, false, false);
  END IF;

  -- =========================================================================
  -- TIER 3 / TIER 4 HANDOFF
  -- =========================================================================
  IF v_family = 'choice' AND v_course_id <> 'course_math_01' THEN
    RETURN jsonb_build_object(
      'status', 'needs_generation',
      'baseQuestionId', v_root_id,
      'courseId', v_course_id,
      'skillId', v_graded_skill
    );
  END IF;

  RETURN jsonb_build_object(
    'status', 'exhausted',
    'baseQuestionId', v_root_id
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.get_lesson_variant_state(p_lesson_id TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_lesson RECORD;
  v_base_ids TEXT[];
  v_qid TEXT;
  v_active_id UUID;
  v_latest BOOLEAN;
  v_items JSONB := '[]'::jsonb;
  v_payload JSONB;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Autentifikatsiya talab qilinadi.' USING ERRCODE = '42501';
  END IF;

  SELECT l.id, l.course_id, l.steps, l.reinforcement_exercise
  INTO v_lesson
  FROM public.lessons l
  WHERE l.id = p_lesson_id
    AND l.is_published
    AND NOT COALESCE(l.is_archived, false);

  IF v_lesson.id IS NULL THEN
    RETURN '[]'::jsonb;
  END IF;

  SELECT ARRAY(
    SELECT DISTINCT qid FROM (
      SELECT COALESCE(step->'interactiveQuestion', step->'interactive_question')->>'id' AS qid
      FROM jsonb_array_elements(
        CASE WHEN jsonb_typeof(v_lesson.steps) = 'array' THEN v_lesson.steps ELSE '[]'::jsonb END
      ) AS s(step)
      UNION
      SELECT v_lesson.reinforcement_exercise->>'id' AS qid
      WHERE jsonb_typeof(v_lesson.reinforcement_exercise) = 'object'
    ) x
    WHERE NULLIF(btrim(qid), '') IS NOT NULL
  ) INTO v_base_ids;

  FOREACH v_qid IN ARRAY COALESCE(v_base_ids, ARRAY[]::TEXT[]) LOOP
    SELECT i.id INTO v_active_id
    FROM bilimyol_private.question_variant_issues i
    WHERE i.user_id = v_uid
      AND i.lesson_id = p_lesson_id
      AND i.source_question_id = v_qid
      AND i.status = 'active'
    LIMIT 1;

    IF v_active_id IS NOT NULL THEN
      v_payload := bilimyol_private.build_variant_issue_payload(v_active_id, false, true);
      v_items := v_items || jsonb_build_array(jsonb_build_object(
        'baseQuestionId', v_qid,
        'state', 'active_variant',
        'activeVariant', v_payload
      ));
      CONTINUE;
    END IF;

    v_latest := bilimyol_private.variant_effective_latest(v_uid, p_lesson_id, v_qid);
    IF v_latest IS NOT NULL THEN
      v_items := v_items || jsonb_build_array(jsonb_build_object(
        'baseQuestionId', v_qid,
        'state', CASE WHEN v_latest THEN 'mastered' ELSE 'needs_variant' END
      ));
    END IF;
  END LOOP;

  RETURN v_items;
END;
$$;

-- ============================================================================
-- 7. SERVICE-ROLE RPCs FOR AI TIER (yolchi-tutor)
-- ============================================================================

CREATE OR REPLACE FUNCTION public.question_variant_context(
  p_user_id UUID,
  p_lesson_id TEXT,
  p_question_id TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_base JSONB;
  v_root_id TEXT;
  v_course_id TEXT;
  v_family TEXT;
  v_active_id UUID;
  v_latest BOOLEAN;
  v_avoid_idx INT;
  v_attempt_no INT;
  v_prior_texts JSONB;
  v_base_q JSONB;
BEGIN
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'Foydalanuvchi aniqlanmadi.' USING ERRCODE = '22023';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = p_user_id AND account_status = 'active'
  ) THEN
    RAISE EXCEPTION 'Hisob faol emas.' USING ERRCODE = '42501';
  END IF;

  v_base := bilimyol_private.resolve_variant_base(p_user_id, p_lesson_id, p_question_id);
  IF v_base IS NULL THEN
    RETURN jsonb_build_object('status', 'not_found');
  END IF;

  v_root_id := v_base->>'rootId';
  v_course_id := v_base->>'courseId';
  v_family := v_base->>'modeFamily';
  v_base_q := v_base->'questionJson';

  IF v_course_id = 'course_math_01' OR v_family <> 'choice' THEN
    RETURN jsonb_build_object('status', 'ineligible');
  END IF;

  SELECT i.id INTO v_active_id
  FROM bilimyol_private.question_variant_issues i
  WHERE i.user_id = p_user_id
    AND i.lesson_id = p_lesson_id
    AND i.source_question_id = v_root_id
    AND i.status = 'active'
  LIMIT 1;

  IF v_active_id IS NOT NULL THEN
    RETURN jsonb_build_object(
      'status', 'already_active',
      'payload', bilimyol_private.build_variant_issue_payload(v_active_id, false, true)
    );
  END IF;

  v_latest := bilimyol_private.variant_effective_latest(p_user_id, p_lesson_id, v_root_id);
  IF v_latest IS NULL OR v_latest = true THEN
    RETURN jsonb_build_object('status', 'not_needed');
  END IF;

  SELECT COALESCE(MAX(i.attempt_no), 0) + 1
  INTO v_attempt_no
  FROM bilimyol_private.question_variant_issues i
  WHERE i.user_id = p_user_id AND i.lesson_id = p_lesson_id AND i.source_question_id = v_root_id;

  SELECT i.correct_position
  INTO v_avoid_idx
  FROM bilimyol_private.question_variant_issues i
  WHERE i.user_id = p_user_id AND i.lesson_id = p_lesson_id AND i.source_question_id = v_root_id
  ORDER BY i.attempt_no DESC, i.created_at DESC
  LIMIT 1;

  v_avoid_idx := COALESCE(v_avoid_idx, (v_base->>'baseCorrectIndex')::INT, -1);

  SELECT COALESCE(jsonb_agg(DISTINCT txt), '[]'::jsonb)
  INTO v_prior_texts
  FROM (
    SELECT v_base_q->>'text' AS txt
    UNION
    SELECT q.text AS txt
    FROM bilimyol_private.question_variant_issues i
    JOIN public.questions q ON q.id = i.variant_question_id
    WHERE i.user_id = p_user_id AND i.lesson_id = p_lesson_id AND i.source_question_id = v_root_id
  ) s
  WHERE NULLIF(btrim(txt), '') IS NOT NULL;

  RETURN jsonb_build_object(
    'status', 'ready',
    'baseQuestionId', v_root_id,
    'courseId', v_course_id,
    'gradedSkillId', v_base->>'gradedSkillId',
    'difficulty', v_base->>'difficulty',
    'questionType', v_base->>'questionType',
    'cefrLevel', NULLIF(v_base->>'cefrLevel', ''),
    'topic', NULLIF(v_base->>'topic', ''),
    'avoidIndex', v_avoid_idx,
    'attemptNo', v_attempt_no,
    'priorTexts', v_prior_texts,
    'base', jsonb_build_object(
      'text', v_base_q->>'text',
      'textRu', v_base_q->>'textRu',
      'contextSnippet', COALESCE(v_base_q->>'contextSnippet', v_base_q->>'context_snippet'),
      'options', v_base_q->'options',
      'explanation', v_base_q->>'explanation'
    )
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.record_ai_question_variant(
  p_user_id UUID,
  p_lesson_id TEXT,
  p_question_id TEXT,
  p_request_key TEXT,
  p_variant JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_existing_id UUID;
  v_active_id UUID;
  v_base JSONB;
  v_root_id TEXT;
  v_course_id TEXT;
  v_graded_skill TEXT;
  v_difficulty TEXT;
  v_family TEXT;
  v_cefr TEXT;
  v_base_q JSONB;
  v_latest BOOLEAN;
  v_attempt_no INT;
  v_text TEXT;
  v_text_ru TEXT;
  v_ctx TEXT;
  v_exp TEXT;
  v_exp_ru TEXT;
  v_opts JSONB;
  v_opts_ru JSONB;
  v_ci INT;
  v_unique_opts INT;
  v_hash TEXT;
  v_var_qid TEXT;
  v_seen_hashes TEXT[];
  v_prior_texts TEXT[];
  v_new_issue_id UUID;
BEGIN
  IF p_user_id IS NULL OR p_request_key IS NULL OR p_request_key !~ '^[A-Za-z0-9_-]{1,80}$' THEN
    RAISE EXCEPTION 'Parametrlar noto‘g‘ri.' USING ERRCODE = '22023';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.profiles WHERE id = p_user_id AND account_status = 'active'
  ) THEN
    RAISE EXCEPTION 'Hisob faol emas.' USING ERRCODE = '42501';
  END IF;

  v_base := bilimyol_private.resolve_variant_base(p_user_id, p_lesson_id, p_question_id);
  IF v_base IS NULL THEN
    RAISE EXCEPTION 'Dars yoki savol topilmadi.' USING ERRCODE = '22023';
  END IF;

  v_root_id := v_base->>'rootId';
  v_course_id := v_base->>'courseId';
  v_graded_skill := v_base->>'gradedSkillId';
  v_difficulty := v_base->>'difficulty';
  v_family := v_base->>'modeFamily';
  v_cefr := v_base->>'cefrLevel';
  v_base_q := v_base->'questionJson';

  IF v_course_id = 'course_math_01' OR v_family <> 'choice' THEN
    RETURN jsonb_build_object('status', 'exhausted');
  END IF;

  PERFORM pg_advisory_xact_lock(
    hashtextextended('variant:' || p_user_id::TEXT || ':' || p_lesson_id || ':' || v_root_id, 0)
  );

  SELECT i.id INTO v_existing_id
  FROM bilimyol_private.question_variant_issues i
  WHERE i.user_id = p_user_id AND i.request_key = p_request_key;

  IF v_existing_id IS NOT NULL THEN
    RETURN bilimyol_private.build_variant_issue_payload(v_existing_id, true, false);
  END IF;

  SELECT i.id INTO v_active_id
  FROM bilimyol_private.question_variant_issues i
  WHERE i.user_id = p_user_id
    AND i.lesson_id = p_lesson_id
    AND i.source_question_id = v_root_id
    AND i.status = 'active'
  LIMIT 1;

  IF v_active_id IS NOT NULL THEN
    RETURN bilimyol_private.build_variant_issue_payload(v_active_id, false, true);
  END IF;

  v_latest := bilimyol_private.variant_effective_latest(p_user_id, p_lesson_id, v_root_id);
  IF v_latest IS NULL OR v_latest = true THEN
    RETURN jsonb_build_object('status', 'not_needed');
  END IF;

  -- Strict server-side validation of AI draft
  v_text := NULLIF(btrim(COALESCE(p_variant->>'text', '')), '');
  v_text_ru := NULLIF(btrim(COALESCE(p_variant->>'textRu', '')), '');
  v_ctx := NULLIF(btrim(COALESCE(p_variant->>'contextSnippet', '')), '');
  v_exp := NULLIF(btrim(COALESCE(p_variant->>'explanation', '')), '');
  v_exp_ru := NULLIF(btrim(COALESCE(p_variant->>'explanationRu', '')), '');
  v_ci := (p_variant->>'correctIndex')::INT;

  IF v_text IS NULL OR v_exp IS NULL OR v_ci IS NULL OR v_ci < 0 OR v_ci > 3 THEN
    RAISE EXCEPTION 'AI variant formati noto‘g‘ri.' USING ERRCODE = '22023';
  END IF;

  IF jsonb_typeof(p_variant->'options') IS DISTINCT FROM 'array' OR jsonb_array_length(p_variant->'options') <> 4 THEN
    RAISE EXCEPTION 'AI variant 4 ta javob variantiga ega bo‘lishi shart.' USING ERRCODE = '22023';
  END IF;

  SELECT jsonb_agg(btrim(val) ORDER BY ord), count(DISTINCT lower(btrim(val)))
  INTO v_opts, v_unique_opts
  FROM jsonb_array_elements_text(p_variant->'options') WITH ORDINALITY AS t(val, ord)
  WHERE btrim(val) <> '';

  IF jsonb_typeof(v_opts) IS DISTINCT FROM 'array' OR jsonb_array_length(v_opts) <> 4 OR v_unique_opts <> 4 THEN
    RAISE EXCEPTION 'AI variant javoblari bo‘sh yoki takroriy bo‘lmasligi kerak.' USING ERRCODE = '22023';
  END IF;

  IF jsonb_typeof(p_variant->'optionsRu') = 'array' AND jsonb_array_length(p_variant->'optionsRu') = 4 THEN
    SELECT jsonb_agg(btrim(val) ORDER BY ord)
    INTO v_opts_ru
    FROM jsonb_array_elements_text(p_variant->'optionsRu') WITH ORDINALITY AS t(val, ord);
  ELSE
    v_opts_ru := v_opts;
  END IF;

  v_hash := bilimyol_private.question_content_hash(v_text, COALESCE(v_ctx, ''), v_opts);

  SELECT ARRAY(
    SELECT DISTINCT h FROM (
      SELECT bilimyol_private.question_content_hash(
        v_base_q->>'text',
        COALESCE(v_base_q->>'contextSnippet', v_base_q->>'context_snippet', ''),
        v_base_q->'options'
      ) AS h
      UNION
      SELECT i.content_hash AS h
      FROM bilimyol_private.question_variant_issues i
      WHERE i.user_id = p_user_id AND i.lesson_id = p_lesson_id AND i.source_question_id = v_root_id
    ) s WHERE h IS NOT NULL
  ) INTO v_seen_hashes;

  IF v_hash = ANY(COALESCE(v_seen_hashes, ARRAY[]::TEXT[])) THEN
    RAISE EXCEPTION 'AI variant avvalgi savol bilan bir xil.' USING ERRCODE = '22023';
  END IF;

  SELECT ARRAY(
    SELECT DISTINCT txt FROM (
      SELECT v_base_q->>'text' AS txt
      UNION
      SELECT q.text AS txt
      FROM bilimyol_private.question_variant_issues i
      JOIN public.questions q ON q.id = i.variant_question_id
      WHERE i.user_id = p_user_id AND i.lesson_id = p_lesson_id AND i.source_question_id = v_root_id
    ) s WHERE NULLIF(btrim(txt), '') IS NOT NULL
  ) INTO v_prior_texts;

  IF EXISTS (
    SELECT 1 FROM unnest(COALESCE(v_prior_texts, ARRAY[]::TEXT[])) AS pt(txt)
    WHERE bilimyol_private.text_jaccard(v_text, pt.txt) >= 0.85
  ) THEN
    RAISE EXCEPTION 'AI variant avvalgi savolga haddan tashqari o‘xshash.' USING ERRCODE = '22023';
  END IF;

  SELECT COALESCE(MAX(i.attempt_no), 0) + 1
  INTO v_attempt_no
  FROM bilimyol_private.question_variant_issues i
  WHERE i.user_id = p_user_id AND i.lesson_id = p_lesson_id AND i.source_question_id = v_root_id;

  v_var_qid := 'qv_ai_' || left(v_hash, 22);

  INSERT INTO public.questions (
    id, course_id, skill_id, text, text_ru, context_snippet,
    options, options_ru, correct_index, difficulty,
    explanation, explanation_ru, cefr_level,
    is_placement, is_variant, variant_source_question_id,
    content_hash, variant_provenance
  ) VALUES (
    v_var_qid,
    v_course_id,
    v_graded_skill,
    v_text,
    COALESCE(v_text_ru, v_text),
    v_ctx,
    v_opts,
    v_opts_ru,
    v_ci,
    v_difficulty,
    v_exp,
    v_exp_ru,
    NULLIF(v_cefr, ''),
    false,
    true,
    v_root_id,
    v_hash,
    'ai_cross_checked'
  )
  ON CONFLICT DO NOTHING;

  INSERT INTO bilimyol_private.question_variant_issues (
    user_id, course_id, lesson_id, skill_id, source_question_id,
    variant_question_id, variant_kind, template_id, generation_seed,
    content_hash, difficulty, correct_position, attempt_no, request_key, status
  ) VALUES (
    p_user_id, v_course_id, p_lesson_id, v_graded_skill, v_root_id,
    v_var_qid, 'ai', NULL, NULL,
    v_hash, v_difficulty, v_ci, v_attempt_no, p_request_key, 'active'
  )
  RETURNING id INTO v_new_issue_id;

  RETURN bilimyol_private.build_variant_issue_payload(v_new_issue_id, false, false);
END;
$$;

-- ============================================================================
-- 8. CREDIT-TRANSFER TRIGGER ON public.answer_attempts
-- ============================================================================

CREATE OR REPLACE FUNCTION bilimyol_private.credit_variant_attempt()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_issue RECORD;
  v_credit_key TEXT;
BEGIN
  IF COALESCE(NEW.idempotency_key, '') LIKE 'variant-credit:%' THEN
    RETURN NEW;
  END IF;

  SELECT i.id, i.source_question_id, i.course_id, i.skill_id, i.lesson_id
  INTO v_issue
  FROM bilimyol_private.question_variant_issues i
  WHERE i.user_id = NEW.user_id
    AND i.lesson_id = NEW.lesson_id
    AND i.variant_question_id = NEW.question_id
    AND i.status = 'active'
  LIMIT 1;

  IF v_issue.id IS NULL THEN
    RETURN NEW;
  END IF;

  UPDATE bilimyol_private.question_variant_issues
  SET status = CASE WHEN NEW.is_correct THEN 'answered_correct' ELSE 'answered_wrong' END,
      answered_at = now()
  WHERE id = v_issue.id;

  IF NEW.is_correct THEN
    v_credit_key := 'variant-credit:' || v_issue.id::TEXT;
    IF NOT EXISTS (
      SELECT 1 FROM public.answer_attempts a
      WHERE a.user_id = NEW.user_id AND a.idempotency_key = v_credit_key
    ) THEN
      BEGIN
        INSERT INTO public.answer_attempts (
          user_id, course_id, skill_id, lesson_id, question_id,
          selected_index, selected_answer, is_correct, idempotency_key
        ) VALUES (
          NEW.user_id,
          v_issue.course_id,
          v_issue.skill_id,
          v_issue.lesson_id,
          v_issue.source_question_id,
          NEW.selected_index,
          'variant:' || NEW.question_id,
          true,
          v_credit_key
        );
      EXCEPTION WHEN unique_violation THEN
        NULL;
      END;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_credit_variant_attempt ON public.answer_attempts;
CREATE TRIGGER trg_credit_variant_attempt
  AFTER INSERT ON public.answer_attempts
  FOR EACH ROW
  EXECUTE FUNCTION bilimyol_private.credit_variant_attempt();

-- ============================================================================
-- 9. FUNCTION EXECUTE PERMISSIONS (STRICT LEAST PRIVILEGE)
-- ============================================================================

REVOKE ALL ON FUNCTION
  bilimyol_private.variant_prng_next(BIGINT),
  bilimyol_private.question_content_hash(TEXT, TEXT, JSONB),
  bilimyol_private.text_jaccard(TEXT, TEXT),
  bilimyol_private.variant_mode_family(TEXT),
  bilimyol_private.variant_interpolate(TEXT, JSONB),
  bilimyol_private.generate_parametric_variant(TEXT, BIGINT, INT),
  bilimyol_private.validate_parametric_variant(TEXT, JSONB),
  bilimyol_private.resolve_variant_base(UUID, TEXT, TEXT),
  bilimyol_private.variant_effective_latest(UUID, TEXT, TEXT),
  bilimyol_private.build_variant_issue_payload(UUID, BOOLEAN, BOOLEAN),
  bilimyol_private.credit_variant_attempt()
FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION public.issue_question_variant(TEXT, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.issue_question_variant(TEXT, TEXT, TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.get_lesson_variant_state(TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_lesson_variant_state(TEXT) TO authenticated;

REVOKE ALL ON FUNCTION public.question_variant_context(UUID, TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.question_variant_context(UUID, TEXT, TEXT) TO service_role;

REVOKE ALL ON FUNCTION public.record_ai_question_variant(UUID, TEXT, TEXT, TEXT, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.record_ai_question_variant(UUID, TEXT, TEXT, TEXT, JSONB) TO service_role;

COMMIT;

NOTIFY pgrst, 'reload schema';
