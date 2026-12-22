-- BilimYo‘l English B2–C2 Placement Ladder (Additive Server-Side Parity)
-- 1. Updates bilimyol_private.next_placement_question with an English-only CEFR ladder
--    (rank A1=1..C2=6, cap 3 per skill = 12 total, initial rank 2, +2 on correct / -1 on wrong,
--    clamp 1..6, tie-break lower rank then q.id). Non-English courses remain byte-for-byte identical.
-- 2. Updates public.advance_placement (verbatim from 20261222200000_advance_placement_media_cefr.sql)
--    so course_eng_01 asks 3 questions per skill while every other course keeps 2.
-- Does not touch complete_lesson (English is not prerequisite-gated in complete_lesson).

BEGIN;

CREATE OR REPLACE FUNCTION bilimyol_private.next_placement_question(p_course_id TEXT, p_answers JSONB)
RETURNS TEXT LANGUAGE sql STABLE SET search_path = ''
AS $$
  WITH history AS (
    SELECT item, position, q.skill_id, q.difficulty, q.cefr_level
    FROM jsonb_array_elements(p_answers) WITH ORDINALITY AS answers(item, position)
    JOIN public.questions q ON q.id = item->>'question_id'
  ),
  eng_coverage AS (
    SELECT DISTINCT ON (skill_id)
      skill_id,
      count(*) OVER (PARTITION BY skill_id) AS answered,
      LEAST(
        6,
        GREATEST(
          1,
          (CASE UPPER(COALESCE(cefr_level, ''))
            WHEN 'C2' THEN 6
            WHEN 'C1' THEN 5
            WHEN 'B2' THEN 4
            WHEN 'B1' THEN 3
            WHEN 'A2' THEN 2
            WHEN 'A1' THEN 1
            WHEN 'PRE-A1' THEN 1
            ELSE CASE difficulty WHEN 'hard' THEN 3 WHEN 'medium' THEN 2 ELSE 1 END
          END) + CASE WHEN (item->>'is_correct')::BOOLEAN THEN 2 ELSE -1 END
        )
      ) AS desired_rank
    FROM history
    ORDER BY skill_id, position DESC
  ),
  std_coverage AS (
    SELECT DISTINCT ON (skill_id)
      skill_id,
      count(*) OVER (PARTITION BY skill_id) AS answered,
      CASE difficulty WHEN 'easy' THEN 1 WHEN 'hard' THEN 3 ELSE 2 END
      + CASE WHEN (item->>'is_correct')::BOOLEAN THEN 1 ELSE -1 END AS desired
    FROM history
    ORDER BY skill_id, position DESC
  )
  SELECT CASE
    WHEN p_course_id = 'course_eng_01' THEN (
      SELECT q.id
      FROM bilimyol_private.placement_question_bank q
      JOIN public.skills s ON s.id = q.skill_id AND s.course_id = p_course_id
      LEFT JOIN eng_coverage c ON c.skill_id = s.id
      WHERE q.course_id = p_course_id
        AND COALESCE(c.answered, 0) < 3
        AND NOT EXISTS (SELECT 1 FROM history h WHERE h.item->>'question_id' = q.id)
      ORDER BY
        COALESCE(c.answered, 0),
        s.order_index,
        s.id,
        abs(
          (CASE UPPER(COALESCE(q.cefr_level, ''))
            WHEN 'C2' THEN 6
            WHEN 'C1' THEN 5
            WHEN 'B2' THEN 4
            WHEN 'B1' THEN 3
            WHEN 'A2' THEN 2
            WHEN 'A1' THEN 1
            WHEN 'PRE-A1' THEN 1
            ELSE CASE q.difficulty WHEN 'hard' THEN 3 WHEN 'medium' THEN 2 ELSE 1 END
          END) - COALESCE(c.desired_rank, 2)
        ),
        (CASE UPPER(COALESCE(q.cefr_level, ''))
          WHEN 'C2' THEN 6
          WHEN 'C1' THEN 5
          WHEN 'B2' THEN 4
          WHEN 'B1' THEN 3
          WHEN 'A2' THEN 2
          WHEN 'A1' THEN 1
          WHEN 'PRE-A1' THEN 1
          ELSE CASE q.difficulty WHEN 'hard' THEN 3 WHEN 'medium' THEN 2 ELSE 1 END
        END),
        q.id
      LIMIT 1
    )
    ELSE (
      SELECT q.id
      FROM bilimyol_private.placement_question_bank q
      JOIN public.skills s ON s.id = q.skill_id AND s.course_id = p_course_id
      LEFT JOIN std_coverage c ON c.skill_id = s.id
      WHERE q.course_id = p_course_id AND COALESCE(c.answered, 0) < 2
        AND NOT EXISTS (SELECT 1 FROM history h WHERE h.item->>'question_id' = q.id)
      ORDER BY COALESCE(c.answered, 0), s.order_index, s.id,
        abs((CASE q.difficulty WHEN 'easy' THEN 1 WHEN 'hard' THEN 3 ELSE 2 END)
          - LEAST(3, GREATEST(1, COALESCE(c.desired, 2)))),
        q.id
      LIMIT 1
    )
  END;
$$;
REVOKE ALL ON FUNCTION bilimyol_private.next_placement_question(TEXT, JSONB) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.advance_placement(
  p_course_id TEXT, p_session_id UUID DEFAULT NULL, p_question_id TEXT DEFAULT NULL,
  p_selected_index INT DEFAULT NULL, p_restart BOOLEAN DEFAULT false
)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_now TIMESTAMPTZ;
  v_today DATE;
  v_session bilimyol_private.placement_sessions;
  v_question public.questions;
  v_revision TEXT;
  v_total INT;
  v_attempt JSONB;
  v_last JSONB;
  v_answers JSONB;
  v_next TEXT;
  v_reset BOOLEAN := false;
  v_new_session BOOLEAN;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Autentifikatsiya talab qilinadi.' USING ERRCODE = '42501';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.courses WHERE id = p_course_id AND is_active)
    OR (p_session_id IS NULL AND (p_question_id IS NOT NULL OR p_selected_index IS NOT NULL))
    OR (p_session_id IS NOT NULL AND (p_question_id IS NULL OR p_selected_index IS NULL OR p_restart)) THEN
    RAISE EXCEPTION 'Diagnostika so‘rovi noto‘g‘ri.' USING ERRCODE = '22023';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('learning:' || v_uid::TEXT, 0));
  v_now := clock_timestamp();
  v_today := (v_now AT TIME ZONE 'Asia/Tashkent')::date;
  SELECT * INTO v_session FROM bilimyol_private.placement_sessions
  WHERE user_id = v_uid AND course_id = p_course_id;

  IF p_session_id IS NOT NULL AND p_session_id IS DISTINCT FROM v_session.id THEN
    RAISE EXCEPTION 'Diagnostika sessiyasini qayta yuklang.' USING ERRCODE = '42501';
  END IF;
  v_new_session := p_restart AND v_session.completed_at IS NOT NULL
    AND (v_session.completed_at AT TIME ZONE 'Asia/Tashkent')::date < v_today;

  IF v_session.completed_at IS NULL OR v_new_session THEN
    PERFORM 1 FROM bilimyol_private.placement_question_bank WHERE course_id = p_course_id FOR SHARE;
    SELECT COALESCE(sum(LEAST(question_count, CASE WHEN p_course_id = 'course_eng_01' THEN 3 ELSE 2 END)), 0),
           md5(string_agg(revision, '|' ORDER BY skill_id))
    INTO v_total, v_revision
    FROM (
      SELECT q.skill_id, count(*) AS question_count, md5(string_agg(md5(to_jsonb(q)::TEXT), '|' ORDER BY q.id)) AS revision
      FROM bilimyol_private.placement_question_bank q
      JOIN public.skills s ON s.id = q.skill_id AND s.course_id = p_course_id
      WHERE q.course_id = p_course_id
      GROUP BY q.skill_id
    ) bank;
    IF v_total NOT BETWEEN 1 AND 100 THEN
      RAISE EXCEPTION 'Bu fan uchun diagnostika savollari tayyor emas.' USING ERRCODE = '22023';
    END IF;

    v_reset := v_session.id IS NOT NULL AND v_session.completed_at IS NULL
      AND (v_session.bank_revision IS DISTINCT FROM v_revision
        OR v_session.question_started_at < v_now - interval '48 hours');
    IF v_session.id IS NULL OR v_new_session OR v_reset THEN
      INSERT INTO bilimyol_private.placement_sessions AS session (
        user_id, course_id, bank_revision, total_questions, question_id, question_started_at
      ) VALUES (
        v_uid, p_course_id, v_revision, v_total,
        bilimyol_private.next_placement_question(p_course_id, '[]'::jsonb), v_now
      )
      ON CONFLICT (user_id, course_id) DO UPDATE SET
        id = EXCLUDED.id, bank_revision = EXCLUDED.bank_revision, total_questions = EXCLUDED.total_questions,
        question_id = EXCLUDED.question_id, question_started_at = EXCLUDED.question_started_at,
        answers = '[]'::jsonb, result = NULL, completed_at = NULL
      RETURNING session.* INTO v_session;
    ELSIF p_session_id IS NOT NULL THEN
      v_last := v_session.answers->-1;
      IF p_question_id = v_session.question_id THEN
        SELECT * INTO STRICT v_question FROM public.questions WHERE id = p_question_id;
        IF p_selected_index < 0 OR p_selected_index >= jsonb_array_length(v_question.options) THEN
          RAISE EXCEPTION 'Tanlangan javob indeksi noto‘g‘ri.' USING ERRCODE = '22023';
        END IF;
        v_answers := v_session.answers || jsonb_build_array(jsonb_build_object(
          'question_id', v_question.id, 'selected_index', p_selected_index,
          'is_correct', p_selected_index = v_question.correct_index,
          'time_spent_seconds', LEAST(600, GREATEST(1, floor(EXTRACT(EPOCH FROM v_now - v_session.question_started_at))))
        ));

        IF jsonb_array_length(v_answers) = v_session.total_questions THEN
          v_attempt := public.save_placement_attempt(p_course_id, v_answers, 'placement-session:' || v_session.id::TEXT);
          SELECT v_attempt || jsonb_build_object('completed_at', v_now, 'answers', jsonb_agg(
            a.item || jsonb_build_object(
              'skill_id', q.skill_id,
              'cefr_level', q.cefr_level,
              'difficulty', q.difficulty,
              'question_text', q.text,
              'question_text_ru', q.text_ru,
              'selected_option', q.options->>((a.item->>'selected_index')::INT),
              'correct_option', q.options->>q.correct_index,
              'explanation', q.explanation,
              'explanation_ru', q.explanation_ru
            ) ORDER BY a.position
          )) INTO v_attempt
          FROM jsonb_array_elements(v_answers) WITH ORDINALITY AS a(item, position)
          JOIN public.questions q ON q.id = a.item->>'question_id';
        ELSE
          v_next := bilimyol_private.next_placement_question(p_course_id, v_answers);
          IF v_next IS NULL THEN
            RAISE EXCEPTION 'Diagnostika savollarini qayta yuklang.' USING ERRCODE = '22023';
          END IF;
        END IF;

        UPDATE bilimyol_private.placement_sessions SET
          answers = v_answers, question_id = v_next, question_started_at = v_now,
          result = v_attempt, completed_at = CASE WHEN v_attempt IS NOT NULL THEN v_now END
        WHERE user_id = v_uid AND course_id = p_course_id
        RETURNING * INTO v_session;
      ELSIF p_question_id IS DISTINCT FROM v_last->>'question_id'
        OR p_selected_index IS DISTINCT FROM (v_last->>'selected_index')::INT THEN
        RAISE EXCEPTION 'Savol o‘zgardi. Diagnostikani qayta yuklang.' USING ERRCODE = '42501';
      END IF;
    END IF;
  END IF;

  SELECT * INTO v_question FROM public.questions WHERE id = v_session.question_id;
  RETURN jsonb_build_object(
    'session_id', v_session.id, 'total_questions', v_session.total_questions,
    'question_number', LEAST(jsonb_array_length(v_session.answers) + 1, v_session.total_questions),
    'question', CASE WHEN v_question.id IS NOT NULL THEN jsonb_build_object(
      'id', v_question.id,
      'course_id', v_question.course_id,
      'skill_id', v_question.skill_id,
      'text', v_question.text,
      'text_ru', v_question.text_ru,
      'options', v_question.options,
      'options_ru', v_question.options_ru,
      'context_snippet', v_question.context_snippet,
      'formula_latex', v_question.formula_latex,
      'audio_sim_text', v_question.audio_sim_text,
      'audio_sim_speaker', v_question.audio_sim_speaker,
      'difficulty', v_question.difficulty,
      'cefr_level', v_question.cefr_level,
      'media', CASE
        WHEN v_question.media IS NOT NULL THEN public.sanitize_learner_content(v_question.media)
        ELSE NULL
      END
    ) END,
    'result', v_session.result, 'reset', v_reset,
    'can_retake', COALESCE((v_session.completed_at AT TIME ZONE 'Asia/Tashkent')::date < v_today, false)
  );
END;
$$;
REVOKE ALL ON FUNCTION public.advance_placement(TEXT, UUID, TEXT, INT, BOOLEAN) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.advance_placement(TEXT, UUID, TEXT, INT, BOOLEAN) TO authenticated;

NOTIFY pgrst, 'reload schema';
COMMIT;
