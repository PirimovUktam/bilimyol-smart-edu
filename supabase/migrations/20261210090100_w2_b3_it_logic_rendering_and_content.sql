-- ============================================================================
-- BILIMYO'L SMART EDU - WAVE 2 · BATCH W2-B3
-- Migration: 20261202000100_w2_b3_it_logic_rendering_and_content.sql
-- Scope:
--   * FIX-P0-06 & FIX-P0-07: Sync IT lessons with multi-line fenced code blocks
--                            (```python, ```html, ```css) and zero formulaData.
--   * FIX-P0-09: Fix q_logic_puz_04 Clue 2 ("Ali eng oxirida ham emas") so
--                "Vali – Ali – Olim" is the unique valid permutation.
--   * FIX-P1-11: Expand IT (8 lessons, 6 nodes), Logic (7 lessons, 5 nodes),
--                and publish 3 Math pre-algebra bridge lessons (negatives,
--                division, order of operations, inverse ops, 4-quadrant axes)
--                while keeping all 7 Math Mastery Pilot nodes untouched.
--   * FIX-P1-21: Rewrite q_live_logic_converse ("Yo‘l nam" premise echo),
--                fix q_logic_puz_03 synonym distractor, and eliminate
--                lesson_logic_foundation_02 / lesson_it_foundation_02 clones.
--   * FIX-P1-22: Unquote q_it_py_02 stdout (ababab), complete q_it_py_04
--                for-loop body, fix HTML5 void-tag rules, and eliminate
--                "teg’i" / "Teqlar" typos.
-- ============================================================================

BEGIN;

-- ----------------------------------------------------------------------------
-- 1. Allow published non-pilot Math bridge lessons (requires_mastery = false
--    and not in math_pilot_objectives) to open, grade, and complete cleanly
--    while keeping all 7 Math Mastery Pilot lessons strictly mastery-gated.
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.unlocked_math_lesson_ids()
RETURNS TABLE(target_lesson_id TEXT)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT p.target_lesson_id
  FROM bilimyol_private.math_progression(auth.uid()) p
  WHERE p.status <> 'locked'
  UNION
  SELECT l.id AS target_lesson_id
  FROM public.lessons l
  WHERE l.course_id = 'course_math_01'
    AND l.is_published
    AND NOT l.is_archived
    AND NOT l.requires_mastery
    AND NOT EXISTS (
      SELECT 1
      FROM bilimyol_private.math_pilot_objectives o
      WHERE o.target_lesson_id = l.id
    );
$$;

REVOKE ALL ON FUNCTION public.unlocked_math_lesson_ids() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.unlocked_math_lesson_ids() TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.can_open_math_lesson(p_lesson_id TEXT)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM bilimyol_private.math_progression(auth.uid())
    WHERE target_lesson_id = p_lesson_id
      AND status <> 'locked'
  ) OR EXISTS (
    SELECT 1
    FROM public.lessons l
    WHERE l.id = p_lesson_id
      AND l.course_id = 'course_math_01'
      AND l.is_published
      AND NOT l.is_archived
      AND NOT l.requires_mastery
      AND NOT EXISTS (
        SELECT 1
        FROM bilimyol_private.math_pilot_objectives o
        WHERE o.target_lesson_id = l.id
      )
  );
$$;

REVOKE ALL ON FUNCTION public.can_open_math_lesson(TEXT) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_open_math_lesson(TEXT) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.complete_lesson(p_lesson_id TEXT, p_course_id TEXT)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_course TEXT;
  v_required_items JSONB := '[]'::pg_catalog.jsonb;
  v_alt_qid TEXT;
  v_alt_skill TEXT;
  v_required_count INT := 0;
  v_passed_count INT := 0;
  v_alt_passed BOOLEAN := false;
  v_award JSONB;
  v_is_math_pilot_lesson BOOLEAN := false;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Autentifikatsiya talab qilinadi.' USING ERRCODE = '42501';
  END IF;
  PERFORM pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('learning:' || v_uid::TEXT, 0)
  );

  IF p_course_id = 'course_math_01' THEN
    v_is_math_pilot_lesson := EXISTS (
      SELECT 1
      FROM bilimyol_private.math_pilot_objectives o
      WHERE o.target_lesson_id = p_lesson_id
    ) OR EXISTS (
      SELECT 1
      FROM public.lessons l
      WHERE l.id = p_lesson_id
        AND l.course_id = 'course_math_01'
        AND l.requires_mastery
    );
  END IF;

  IF v_is_math_pilot_lesson THEN
    SELECT n.course_id
    INTO v_course
    FROM bilimyol_private.math_progression(v_uid) n
    WHERE n.target_lesson_id = p_lesson_id AND n.status = 'completed';

    IF v_course IS NULL THEN
      IF public.can_open_math_lesson(p_lesson_id) THEN
        RAISE EXCEPTION 'Darsni yakunlash uchun ikkala tekshiruvdagi mashqlarni bajaring va ishlangan misolni qayta ko‘ring.' USING ERRCODE = '42501';
      END IF;
      RAISE EXCEPTION 'Avval tayanch mavzularni o‘zlashtiring.' USING ERRCODE = '42501';
    END IF;
  ELSE
    SELECT l.course_id,
           COALESCE((
             SELECT pg_catalog.jsonb_agg(
               pg_catalog.jsonb_build_object(
                 'qid', COALESCE(step->'interactiveQuestion', step->'interactive_question')->>'id',
                 'skill_id', COALESCE(
                   NULLIF(COALESCE(
                     COALESCE(step->'interactiveQuestion', step->'interactive_question')->>'skillId',
                     COALESCE(step->'interactiveQuestion', step->'interactive_question')->>'skill_id'
                   ), ''),
                   l.skill_id
                 )
               )
               ORDER BY ord
             )
             FROM pg_catalog.jsonb_array_elements(
               CASE WHEN pg_catalog.jsonb_typeof(l.steps) = 'array' THEN l.steps ELSE '[]'::pg_catalog.jsonb END
             ) WITH ORDINALITY AS s(step, ord)
             WHERE NULLIF(COALESCE(step->'interactiveQuestion', step->'interactive_question')->>'id', '') IS NOT NULL
           ), '[]'::pg_catalog.jsonb),
           NULLIF(l.alternate_exercise->>'id', ''),
           COALESCE(NULLIF(COALESCE(l.alternate_exercise->>'skillId', l.alternate_exercise->>'skill_id'), ''), l.skill_id)
    INTO v_course, v_required_items, v_alt_qid, v_alt_skill
    FROM public.lessons l
    WHERE l.id = p_lesson_id AND l.is_published AND NOT l.is_archived;

    IF v_course IS NOT NULL AND pg_catalog.jsonb_array_length(v_required_items) = 0 THEN
      SELECT COALESCE(
        CASE
          WHEN NULLIF(l.reinforcement_exercise->>'id', '') IS NOT NULL THEN
            pg_catalog.jsonb_build_array(
              pg_catalog.jsonb_build_object(
                'qid', l.reinforcement_exercise->>'id',
                'skill_id', COALESCE(
                  NULLIF(COALESCE(l.reinforcement_exercise->>'skillId', l.reinforcement_exercise->>'skill_id'), ''),
                  l.skill_id
                )
              )
            )
        END,
        '[]'::pg_catalog.jsonb
      )
      INTO v_required_items
      FROM public.lessons l
      WHERE l.id = p_lesson_id;
    END IF;

    IF v_course IS NULL AND p_course_id <> 'course_math_01' THEN
      SELECT gl.course_id,
             CASE
               WHEN NULLIF(gl.questions->0->>'id', '') IS NOT NULL THEN
                 pg_catalog.jsonb_build_array(
                   pg_catalog.jsonb_build_object(
                     'qid', gl.questions->0->>'id',
                     'skill_id', COALESCE(
                       NULLIF(COALESCE(gl.questions->0->>'skillId', gl.questions->0->>'skill_id'), ''),
                       gl.skill_id
                     )
                   )
                 )
               ELSE '[]'::pg_catalog.jsonb
             END
      INTO v_course, v_required_items
      FROM public.generated_lessons gl
      WHERE gl.id = p_lesson_id
        AND gl.course_id <> 'course_math_01';
    END IF;

    IF v_course IS NULL OR v_course IS DISTINCT FROM p_course_id THEN
      RAISE EXCEPTION 'Dars kursda topilmadi.' USING ERRCODE = '22023';
    END IF;

    v_required_count := pg_catalog.jsonb_array_length(v_required_items);
    IF v_required_count = 0 THEN
      RAISE EXCEPTION 'Darsning baholanadigan savollari topilmadi.' USING ERRCODE = '22023';
    END IF;

    SELECT pg_catalog.count(*)::INT
    INTO v_passed_count
    FROM pg_catalog.jsonb_array_elements(v_required_items) AS req
    WHERE COALESCE((
      SELECT aa.is_correct
      FROM public.answer_attempts aa
      WHERE aa.user_id = v_uid
        AND aa.course_id = v_course
        AND aa.skill_id = req->>'skill_id'
        AND aa.lesson_id = p_lesson_id
        AND aa.question_id = req->>'qid'
      ORDER BY aa.created_at DESC, aa.id DESC
      LIMIT 1
    ), false) = true;

    IF v_passed_count < v_required_count THEN
      IF v_passed_count = v_required_count - 1 AND v_alt_qid IS NOT NULL THEN
        SELECT COALESCE((
          SELECT aa.is_correct
          FROM public.answer_attempts aa
          WHERE aa.user_id = v_uid
            AND aa.course_id = v_course
            AND aa.skill_id = v_alt_skill
            AND aa.lesson_id = p_lesson_id
            AND aa.question_id = v_alt_qid
          ORDER BY aa.created_at DESC, aa.id DESC
          LIMIT 1
        ), false)
        INTO v_alt_passed;
      END IF;

      IF NOT v_alt_passed THEN
        RAISE EXCEPTION 'Dars javoblari serverda tasdiqlanmagan.' USING ERRCODE = '42501';
      END IF;
    END IF;
  END IF;

  INSERT INTO public.lesson_progress (
    user_id, lesson_id, course_id, status, progress_percent, completed_at, updated_at
  )
  VALUES (v_uid, p_lesson_id, v_course, 'completed', 100, pg_catalog.now(), pg_catalog.now())
  ON CONFLICT (user_id, lesson_id) DO UPDATE SET
    status = 'completed',
    progress_percent = 100,
    completed_at = COALESCE(public.lesson_progress.completed_at, pg_catalog.now()),
    updated_at = pg_catalog.now();

  v_award := bilimyol_private.award_xp(v_uid, 20, 'lesson_completed_' || p_lesson_id);
  PERFORM public.record_learning_activity();

  RETURN pg_catalog.jsonb_build_object(
    'completed', true,
    'xp_awarded', CASE WHEN (v_award->>'awarded')::BOOLEAN THEN 20 ELSE 0 END
  );
END;
$$;

REVOKE ALL ON FUNCTION public.complete_lesson(TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.complete_lesson(TEXT, TEXT) TO authenticated, service_role;

-- ----------------------------------------------------------------------------
-- 2. Upsert canonical FNV-1a-permuted IT (8), Logic (7), and Math Bridge (3)
--    lessons into public.lessons (18 lessons total; preserves Math Pilot 7).
-- ----------------------------------------------------------------------------
INSERT INTO public.lessons (
  id, course_id, skill_id, skill_domain, communicative_focus, cefr_level,
  module_id, unit_id, can_do_objective, can_do_objective_ru, prerequisites,
  title, title_ru, estimated_minutes, summary, summary_ru,
  official_cefr_disclaimer_uz, official_cefr_disclaimer_ru, pedagogy17,
  steps, reinforcement_exercise, alternate_exercise, requires_mastery,
  is_published, is_archived
)
VALUES
  ('lesson_it_python_01', 'course_it', 'skill_it_python', NULL, NULL, NULL, NULL, NULL, NULL, NULL, '[]'::jsonb, 'Python’da tur va qiymat', NULL, 9, 'O‘zgaruvchi — qiymatga berilgan nom. Matn qo‘shtirnoq bilan, butun son qo‘shtirnoqsiz yoziladi; int() sonli matnni butun songa aylantiradi.', NULL, NULL, NULL, NULL, '[{"id":"lesson_it_python_01_concept","stepNumber":1,"type":"concept","title":"1. O‘zgaruvchi, son va matn","subtitle":"Ma’lumot turlari, operatorlar va int() funksiyasi","content":"Python’da o‘zgaruvchi qiymatni saqlaydigan nomdir. Qo‘shtirnoqsiz yozilgan raqamlar butun son (`int`), qo‘shtirnoq ichidagilar esa matn (`str`) hisoblanadi. Arifmetik amallar `+`, `*`, `/` va butun bo‘lish `//` sonlar ustida ishlaydi, `int()` esa sonli matnni butun songa aylantiradi.","highlightNotes":["`x = 10` — butun son (`int`), `*` ko‘paytirish va `//` butun bo‘lish amali","`matn = \"4\"` — satr (`str`); `\"4\" + \"5\"` satrlarni ulab `\"45\"` qaytaradi","`int(\"7\")` matnni `7` butun soniga aylantiradi"]},{"id":"lesson_it_python_01_example","stepNumber":2,"type":"visual_example","title":"2. Ishlangan misol","subtitle":"Sonlarni hisoblash va satrlarni birlashtirish","content":"Quyidagi Python kodida tur almashtirish, arifmetika va satrlarni ulash natijalarini taqqoslang:\n```python\na = 5 + 3\nb = 5 * 3\nc = 10 // 3\nquantity = \"7\"\nprint(int(quantity) + 2)\nprint(\"4\" + \"5\")\n```\n`a = 8`, `b = 15`, `c = 3` bo‘ladi. `print(int(quantity) + 2)` ekranga `9`, `print(\"4\" + \"5\")` esa satrlarni ketma-ket ulab `45` chiqaradi."},{"id":"lesson_it_python_01_test","stepNumber":3,"type":"interactive_question","title":"3. Bilimingizni tekshiring","subtitle":"Tur almashtirish va hisoblash","content":"Kod natijasini hisoblab, javob maydoniga yozing.","interactiveQuestion":{"id":"q_live_it_python_01_quiz","courseId":"course_it","skillId":"skill_it_python","questionType":"text_input","evaluationMode":"code_exact","text":"Python’da `print(int(\"12\") + 6)` buyrug‘i ekranga qanday natija chiqaradi?","options":[],"acceptedAnswers":["18"],"difficulty":"medium","explanation":"`int(\"12\")` matnni `12` butun soniga aylantiradi va `12 + 6 = 18` ekranga chiqadi.","wrongFeedback":"`int(\"12\")` satrni `12` butun soniga aylantiradi; unga `6` sonini qo‘shib natijani yozing."}}]'::jsonb, '{"id":"q_live_it_python_01_practice","courseId":"course_it","skillId":"skill_it_python","text":"Python’da `\"6\" + \"2\"` ifodasi qanday qiymat qaytaradi?","options":["8","12","\"62\"","\"8\""],"correctIndex":2,"difficulty":"medium","explanation":"Ikkala operand matn bo‘lgani uchun `+` amali ularni ketma-ket birlashtirib `\"62\"` qaytaradi."}'::jsonb, NULL, false, true, false),
  ('lesson_it_python_02', 'course_it', 'skill_it_python', NULL, NULL, NULL, NULL, NULL, NULL, NULL, '[]'::jsonb, 'Shart operatorlari (if / elif / else)', NULL, 10, 'Shart operatorlari dasturga qaror qabul qilish imkonini beradi. Python’da shart ichidagi buyruqlar 4 bo‘shliq chekinish bilan yoziladi.', NULL, NULL, NULL, NULL, '[{"id":"lesson_it_python_02_concept","stepNumber":1,"type":"concept","title":"1. Tarmoqlanish mantiqi","subtitle":"if, elif va else bloklari","content":"`if` operatori berilgan shart rost (`True`) bo‘lganda blok ichidagi buyruqlarni bajaradi. Qo‘shimcha shartlar uchun `elif`, hech biri bajarilmasa `else` bloki ishlaydi. Taqqoslash uchun `>`, `<`, `>=`, `==` ishlatiladi.","highlightNotes":["Shart qatori oxirida ikki nuqta `:` yoziladi","Blok ichidagi qatorlar 4 bo‘shliq chekinish (indentation) bilan boshlanadi","Tenglikni tekshirish `==`, qiymat berish esa `=` belgisidir"]},{"id":"lesson_it_python_02_example","stepNumber":2,"type":"visual_example","title":"2. Ishlangan misol","subtitle":"Ball bo‘yicha baholash kodi","content":"Quyidagi Python kodida chekinish va tarmoqlanish qanday ishlashiga e’tibor bering:\n```python\nscore = 75\nif score >= 80:\n    print(\"A''lo\")\nelif score >= 60:\n    print(\"Yaxshi\")\nelse:\n    print(\"Qayta urining\")\n```\n`score = 75` bo‘lgani uchun birinchi shart (`75 >= 80`) yolg‘on, ikkinchi shart (`75 >= 60`) rost bo‘ladi va ekranga `Yaxshi` chiqadi."},{"id":"lesson_it_python_02_test","stepNumber":3,"type":"interactive_question","title":"3. Bilimingizni tekshiring","subtitle":"if / else natijasini aniqlash","content":"Kod ekranga chiqaradigan sonni yozing.","interactiveQuestion":{"id":"q_live_it_python_02_quiz","courseId":"course_it","skillId":"skill_it_python","questionType":"text_input","evaluationMode":"code_exact","text":"Quyidagi Python kodi ekranga qaysi sonni chiqaradi?\n```python\ntemp = 12\nif temp > 20:\n    print(temp + 5)\nelse:\n    print(temp * 2)\n```","options":[],"acceptedAnswers":["24"],"difficulty":"medium","explanation":"`12 > 20` sharti yolg‘on bo‘lgani uchun `else` bloki bajariladi: `12 * 2 = 24`, ekranga `24` chiqadi.","wrongFeedback":"`12 > 20` shartini tekshiring: u yolg‘on bo‘lsa `else` ichidagi ko‘paytirish amali bajariladi."}}]'::jsonb, '{"id":"q_live_it_python_02_practice","courseId":"course_it","skillId":"skill_it_python","text":"Python’da ikki qiymat tengligini shart ichida tekshirish uchun qaysi operator ishlatiladi?","options":["=","==",":=","!=="],"correctIndex":1,"difficulty":"easy","explanation":"`==` ikki qiymat tengligini tekshiradi (`True` yoki `False` qaytaradi), `=` esa o‘zgaruvchiga qiymat yuklaydi."}'::jsonb, NULL, false, true, false),
  ('lesson_it_python_03', 'course_it', 'skill_it_python', NULL, NULL, NULL, NULL, NULL, NULL, NULL, '[]'::jsonb, 'for sikli va range() funksiyasi', NULL, 11, 'for sikli ketma-ketlik elementlari bo‘ylab aylanadi. range(n) esa 0 dan n - 1 gacha bo‘lgan butun sonlarni hosil qiladi.', NULL, NULL, NULL, NULL, '[{"id":"lesson_it_python_03_concept","stepNumber":1,"type":"concept","title":"1. Takrorlanuvchi jarayonlar","subtitle":"for sikli va range(n) oralig‘i","content":"Bir xil amalni bir necha marta bajarish uchun `for` sikli ishlatiladi. `range(n)` funksiyasi `0` dan boshlab `n` ta son (`0, 1, ..., n - 1`) beradi. Sikl tanasidagi har bir qator 4 bo‘shliq bilan ichkariga surib yoziladi.","highlightNotes":["`range(4)` → `0, 1, 2, 3` (jami 4 ta qadam)","`n % 2 == 0` juft sonni tekshiradi (`%` — bo‘lish qoldig‘i)","Sikl barcha elementlar tugaganda avtomatik yakunlanadi"]},{"id":"lesson_it_python_03_example","stepNumber":2,"type":"visual_example","title":"2. Ishlangan misol","subtitle":"Sikl yordamida yig‘indi hisoblash","content":"Quyidagi kod `0` dan `3` gacha bo‘lgan sonlarni yig‘indiga qo‘shadi:\n```python\ntotal = 0\nfor i in range(4):\n    total = total + i\nprint(total)\n```\n`i` ketma-ket `0, 1, 2, 3` qiymatlarini oladi. Yig‘indi `0 + 1 + 2 + 3 = 6` bo‘lib, ekranga `6` chiqadi."},{"id":"lesson_it_python_03_test","stepNumber":3,"type":"interactive_question","title":"3. Bilimingizni tekshiring","subtitle":"Sikl natijasini hisoblang","content":"Sikl bajarilgach ekranga chiqadigan sonni yozing.","interactiveQuestion":{"id":"q_live_it_python_03_quiz","courseId":"course_it","skillId":"skill_it_python","questionType":"text_input","evaluationMode":"code_exact","text":"Quyidagi Python kodi ekranga qaysi sonni chiqaradi?\n```python\ntotal = 0\nfor n in [3, 4, 6, 8]:\n    if n % 2 == 0:\n        total = total + n\nprint(total)\n```","options":[],"acceptedAnswers":["18"],"difficulty":"medium","explanation":"Ro‘yxatdagi juft sonlar `4`, `6` va `8` (`n % 2 == 0`), ularning yig‘indisi `4 + 6 + 8 = 18`.","wrongFeedback":"Ro‘yxatdagi faqat juft sonlarni ajratib, ularning yig‘indisini hisoblang."}}]'::jsonb, '{"id":"q_live_it_python_03_practice","courseId":"course_it","skillId":"skill_it_python","text":"Quyidagi `for` sikli nechta sonni ekranga chiqaradi?\n```python\nfor k in range(6):\n    print(k)\n```","options":["6 ta","5 ta","7 ta","1 ta"],"correctIndex":0,"difficulty":"easy","explanation":"`range(6)` ketma-ketligi `0, 1, 2, 3, 4, 5` qiymatlaridan iborat, demak sikl 6 marta ishlaydi."}'::jsonb, NULL, false, true, false),
  ('lesson_it_web_01', 'course_it', 'skill_it_web', NULL, NULL, NULL, NULL, NULL, NULL, NULL, '[]'::jsonb, 'HTML sahifasining mazmuni va tuzilishi', NULL, 8, 'HTML teglar mazmunning vazifasini ko‘rsatadi. Ko‘pchilik teglar juft (<main>...</main>, <h1>...</h1>), ayrim toq (void) teglar (<img>, <br>, <input>) esa yopiluvchi tegsiz yoziladi.', NULL, NULL, NULL, NULL, '[{"id":"lesson_it_web_01_concept","stepNumber":1,"type":"concept","title":"1. Semantik va toq HTML teglar","subtitle":"Teglar va ularning vazifasi","content":"HTML teglar sahifa qismlarining ma’nosini bildiradi. Ko‘pchilik HTML teglari juft (`<main>...</main>`, `<h1>...</h1>`, `<p>...</p>`) bo‘ladi, ammo `<img>`, `<br>`, `<input>` kabi toq (void) teglar yopiluvchi tegsiz yoziladi. Sahifaning asosiy mazmuni `<main>`, navigatsiya `<nav>`, eng katta sarlavha esa `<h1>` tegi bilan belgilanadi.","highlightNotes":["`<main>...</main>` — sahifaning asosiy mazmuni (juft teg)","`<nav>...</nav>` — bo‘limlar bo‘ylab navigatsiya","`<h1>...</h1>` — birinchi darajali asosiy sarlavha","`<img>`, `<br>`, `<input>` — toq (void) teglar, ular yopiluvchi tegsiz yoziladi"]},{"id":"lesson_it_web_01_example","stepNumber":2,"type":"visual_example","title":"2. Ishlangan misol","subtitle":"Asosiy blok, sarlavha va rasm joylashuvi","content":"Quyidagi HTML tuzilmasida juft teglar va yopilmaydigan toq `<img>` tegi qanday yozilishiga qarang:\n```html\n<main>\n  <h1>Salom, dunyo!</h1>\n  <p>Bu mening birinchi sahifam.</p>\n  <img src=\"loyiha.png\" alt=\"Loyiha rasmi\">\n</main>\n```\nBrauzer hamda yordamchi texnologiyalar semantik teglar orqali sahifa qismlarini aniq ajratadi."},{"id":"lesson_it_web_01_test","stepNumber":3,"type":"interactive_question","title":"3. Bilimingizni tekshiring","subtitle":"Semantik tegni tanlash","content":"Variantlardan birini tanlang va javobingizni tekshiring.","interactiveQuestion":{"id":"q_live_it_web_01_quiz","courseId":"course_it","skillId":"skill_it_web","text":"Sahifaning asosiy mazmuni uchun qaysi HTML tegi mos?","options":["<nav>","<aside>","<main>","<footer>"],"correctIndex":2,"difficulty":"medium","explanation":"`<main>` tegi sahifaning asosiy, mavzuga tegishli mazmunini bildiradi."}}]'::jsonb, '{"id":"q_live_it_web_01_practice","courseId":"course_it","skillId":"skill_it_web","text":"Asosiy sarlavha uchun qaysi HTML tegi mos?","options":["<p>","<span>","<h1>","<li>"],"correctIndex":2,"difficulty":"easy","explanation":"`<h1>` birinchi darajali (eng katta) sarlavha tegidir."}'::jsonb, NULL, false, true, false),
  ('lesson_it_web_02', 'course_it', 'skill_it_web', NULL, NULL, NULL, NULL, NULL, NULL, NULL, '[]'::jsonb, 'HTML havolalar, rasmlar va formalar', NULL, 9, 'Giperhavola <a> tegi va href atributi bilan, rasm tavsifi <img> va alt bilan, forma yorlig‘i esa <label for> va <input id> orqali bog‘lanadi.', NULL, NULL, NULL, NULL, '[{"id":"lesson_it_web_02_concept","stepNumber":1,"type":"concept","title":"1. Atributlar va bog‘lanish","subtitle":"href, alt va label–input aloqasi","content":"HTML teglariga qo‘shimcha ma’lumot atributlar orqali beriladi. `<a>` tegidagi `href` manzilni, `<img>` tegidagi `alt` rasm ochilmaganda ko‘rinadigan matnni bildiradi. Forma maydonini yorliq bilan bog‘lash uchun `<label for=\"...\">` qiymati `<input id=\"...\">` qiymatiga teng bo‘lishi kerak.","highlightNotes":["`<a href=\"https://bilimyol.uz\">` — giperhavola manzili","`<img src=\"...\" alt=\"...\">` — rasm va uning muqobil matni","`<label for=\"email\">` ↔ `<input id=\"email\">` — qulay forma bog‘lanishi"]},{"id":"lesson_it_web_02_example","stepNumber":2,"type":"visual_example","title":"2. Ishlangan misol","subtitle":"Havola va foydalanuvchi formasi","content":"Quyidagi HTML kodida havola va yorliqlangan kiritish maydoni ko‘rsatilgan:\n```html\n<section>\n  <a href=\"/kurslar\">Kurslarni ko''rish</a>\n  <label for=\"username\">Foydalanuvchi nomi</label>\n  <input id=\"username\" type=\"text\">\n</section>\n```\n`for=\"username\"` va `id=\"username\"` bir xil bo‘lgani uchun yorliq bosilganda kursor avtomatik maydonga tushadi."},{"id":"lesson_it_web_02_test","stepNumber":3,"type":"interactive_question","title":"3. Bilimingizni tekshiring","subtitle":"HTML atributlarini tanlash","content":"To‘g‘ri HTML atributini tanlang.","interactiveQuestion":{"id":"q_live_it_web_02_quiz","courseId":"course_it","skillId":"skill_it_web","text":"`<img src=\"rasm.png\">` tegida rasm yuklanmasa uning matnli tavsifini qaysi atribut beradi?","options":["href","alt","id","lang"],"correctIndex":1,"difficulty":"easy","explanation":"`alt` atributi rasm ochilmaganda yoki ekran o‘quvchilar uchun rasmning muqobil tavsifini ko‘rsatadi."}}]'::jsonb, '{"id":"q_live_it_web_02_practice","courseId":"course_it","skillId":"skill_it_web","text":"`<label for=\"phone\">` tegi qaysi kiritish maydoni bilan to‘g‘ri bog‘lanadi?","options":["<input name=\"phone\">","<input id=\"phone\">","<input class=\"phone\">","<input value=\"phone\">"],"correctIndex":1,"difficulty":"medium","explanation":"`<label>` ning `for` atributi bog‘lanayotgan `<input>` elementining `id` qiymati bilan bir xil bo‘lishi shart."}'::jsonb, NULL, false, true, false),
  ('lesson_it_web_03', 'course_it', 'skill_it_web', NULL, NULL, NULL, NULL, NULL, NULL, NULL, '[]'::jsonb, 'CSS uslublar va Box Model', NULL, 10, 'CSS sahifa ko‘rinishini boshqaradi: color matn rangini, padding element ichki masofasini, margin esa tashqi masofani belgilaydi.', NULL, NULL, NULL, NULL, '[{"id":"lesson_it_web_03_concept","stepNumber":1,"type":"concept","title":"1. Rang va masofa qoidalari","subtitle":"color, padding va margin farqi","content":"CSS qoidalari selektor va juftlangan `xossa: qiymat;` qatorlaridan iborat. Matn rangi `color`, fon rangi `background-color` bilan beriladi. Box Model qoidasiga ko‘ra, chegaradan ichkaridagi bo‘sh joy `padding`, chegaradan tashqaridagi qo‘shni elementgacha masofa esa `margin` hisoblanadi.","highlightNotes":["`color` — matn rangi (masalan, `color: #0F172A;`)","`padding` — element ichki masofasi","`margin` (`margin-right`, `margin-top`) — element tashqi masofasi"]},{"id":"lesson_it_web_03_example","stepNumber":2,"type":"visual_example","title":"2. Ishlangan misol","subtitle":"Kartochka uchun CSS qoidalari","content":"Quyidagi CSS kodi kartochka matn rangini hamda ichki va tashqi masofalarini sozlaydi:\n```css\n.card {\n  color: #0F172A;\n  background-color: #FFFFFF;\n  padding: 16px;\n  margin-right: 20px;\n}\n```\nBu yerda `padding: 16px;` matnni ramkadan ichkariga suradi, `margin-right: 20px;` esa o‘ng tomondagi qo‘shni blok bilan tashqi oraliq qoldiradi."},{"id":"lesson_it_web_03_test","stepNumber":3,"type":"interactive_question","title":"3. Bilimingizni tekshiring","subtitle":"CSS xossasini yozish","content":"Mos CSS xossasi nomini yozing.","interactiveQuestion":{"id":"q_live_it_web_03_quiz","courseId":"course_it","skillId":"skill_it_web","questionType":"text_input","evaluationMode":"code_exact","text":"CSS Box Model bo‘yicha elementning ramkasidan ichkaridagi bo‘sh joyni belgilaydigan xossa nomi nima?","options":[],"acceptedAnswers":["padding"],"difficulty":"medium","explanation":"`padding` element mazmuni va uning chegarasi (`border`) orasidagi ichki masofani belgilaydi.","wrongFeedback":"Tashqi masofa `margin`, ichki masofa esa qaysi CSS xossasi bilan beriladi?"}}]'::jsonb, '{"id":"q_live_it_web_03_practice","courseId":"course_it","skillId":"skill_it_web","text":"CSS’da elementning chap tomondan tashqi masofasini 12px qilish uchun qaysi yozuv to‘g‘ri?","options":["margin-left: 12px;","padding-left: 12px;","color-left: 12px;","space-left: 12px;"],"correctIndex":0,"difficulty":"medium","explanation":"Tashqi masofa `margin` xossalari bilan beriladi: chap tomondan `margin-left: 12px;`."}'::jsonb, NULL, false, true, false),
  ('lesson_it_starter', 'course_it', 'skill_it_python', NULL, NULL, NULL, NULL, NULL, NULL, NULL, '[]'::jsonb, 'Kompyuterga birinchi buyruq', NULL, 5, 'Dastur kompyuter bajaradigan buyruqlardan iborat. Python tilida print buyrug‘i matnni ekranga chiqaradi.', NULL, NULL, NULL, NULL, '[{"id":"lesson_it_starter_read","stepNumber":1,"type":"concept","title":"Asosiy tushuncha","content":"Dastur kompyuter bajaradigan buyruqlardan iborat. Python tilida `print` buyrug‘i matnni ekranga chiqaradi."},{"id":"lesson_it_starter_example","stepNumber":2,"type":"visual_example","title":"Birga misol ko‘ramiz","content":"Quyidagi buyruq ekranda `Salom!` yozuvini qo‘shtirnoqsiz ko‘rsatadi:\n```python\nprint(\"Salom!\")\n```\nQo‘shtirnoq qayerda matn boshlanib, qayerda tugashini bildiradi, ammo ekranga chiqmaydi."},{"id":"lesson_it_starter_try","stepNumber":3,"type":"interactive_question","title":"O‘rganganingizni sinab ko‘ring","content":"Misoldan foydalanib bitta javobni tanlang.","interactiveQuestion":{"id":"q_lesson_it_starter_quiz","courseId":"course_it","skillId":"skill_it_python","text":"`print(\"Kitob\")` buyrug‘idan keyin ekranda nima ko‘rinadi?","options":["print","Kitob","Matn chiqmaydi"],"correctIndex":1,"difficulty":"easy","explanation":"`print` qo‘shtirnoq ichidagi `Kitob` so‘zini ekranga chiqaradi."}}]'::jsonb, '{"id":"q_lesson_it_starter_practice","courseId":"course_it","skillId":"skill_it_python","text":"Matnni ekranga chiqaradigan buyruq qaysi?","options":["Salom","print","Python"],"correctIndex":1,"difficulty":"easy","explanation":"`print` — ekranga chiqarish buyrug‘i."}'::jsonb, NULL, false, true, false),
  ('lesson_it_foundation_02', 'course_it', 'skill_it_python', NULL, NULL, NULL, NULL, NULL, NULL, NULL, '[]'::jsonb, 'Son va matnni farqlash', NULL, 5, 'Python’da qo‘shtirnoq ichidagi yozuv matn hisoblanadi. Qo‘shtirnoqsiz sonlar bilan hisoblash mumkin.', NULL, NULL, NULL, NULL, '[{"id":"lesson_it_foundation_02_read","stepNumber":1,"type":"concept","title":"Asosiy tushuncha","content":"Python’da qo‘shtirnoq ichidagi yozuv matn hisoblanadi. Qo‘shtirnoqsiz sonlar bilan hisoblash mumkin."},{"id":"lesson_it_foundation_02_example","stepNumber":2,"type":"visual_example","title":"Birga misol ko‘ramiz","content":"Ikki buyruq natijasini solishtiring:\n```python\nprint(2 + 3)\nprint(\"2 + 3\")\n```\nBirinchi buyruq ekranga `5`, ikkinchisi esa `2 + 3` yozuvini chiqaradi. Qo‘shtirnoq yozuvni o‘z holicha saqlaydi."},{"id":"lesson_it_foundation_02_try","stepNumber":3,"type":"interactive_question","title":"O‘rganganingizni sinab ko‘ring","content":"Misolga tayangan holda javobni tanlang.","interactiveQuestion":{"id":"q_lesson_it_foundation_02","courseId":"course_it","skillId":"skill_it_python","text":"`print(3 + 4)` qanday natija chiqaradi?","options":["3 + 4","34","7"],"correctIndex":2,"difficulty":"easy","explanation":"Qo‘shtirnoqsiz sonlar qo‘shiladi: `3 + 4 = 7`."}}]'::jsonb, '{"id":"q_lesson_it_foundation_02_practice","courseId":"course_it","skillId":"skill_it_python","text":"`print(\"5 + 2\")` ekranga qanday yozuv chiqaradi?","options":["7","5 + 2","52"],"correctIndex":1,"difficulty":"easy","explanation":"Qo‘shtirnoq ichidagi ifoda hisoblanmaydi — aynan `5 + 2` matni ekranga chiqadi."}'::jsonb, NULL, false, true, false),
  ('lesson_logic_puzzles_01', 'course_logic', 'skill_logic_puzzles', NULL, NULL, NULL, NULL, NULL, NULL, NULL, '[]'::jsonb, 'Shartdan to‘g‘ri xulosa chiqarish', NULL, 8, '«A bo‘lsa, B» mulohazasi A rost bo‘lganda B ga o‘tishga imkon beradi; lekin B rostligidan A rostligi o‘z-o‘zidan kelib chiqmaydi.', NULL, NULL, NULL, NULL, '[{"id":"lesson_logic_puzzles_01_concept","stepNumber":1,"type":"concept","title":"1. Shartli mulohaza qoidasi","subtitle":"To‘g‘ri va teskari xulosalar farqi","content":"«Agar A bo‘lsa, B bo‘ladi» mulohazasida A rost ekani aniq bo‘lsa, B ham rost bo‘ladi. Biroq faqat B rostligi ma’lum bo‘lsa, A albatta rost deb xulosa chiqarib bo‘lmaydi — B ning boshqa sababi bo‘lishi mumkin.","highlightNotes":["A → B va A rost bo‘lsa ⇒ B rost","A → B va faqat B rost bo‘lsa ⇒ A haqida ma’lumot yetarli emas","A → B va B yolg‘on bo‘lsa ⇒ A ham yolg‘on"]},{"id":"lesson_logic_puzzles_01_example","stepNumber":2,"type":"visual_example","title":"2. Ishlangan misol","subtitle":"Sabab va oqibatni tekshirish","content":"«Kartasi bor odam zalga kirishi mumkin.» Samiraning kartasi bor, demak u zalga kirishi mumkin. Ammo zalda bo‘lgan kishining kartasi bor-yo‘qligini faqat shu qoidaning o‘zidan aniq bilib bo‘lmaydi."},{"id":"lesson_logic_puzzles_01_test","stepNumber":3,"type":"interactive_question","title":"3. Bilimingizni tekshiring","subtitle":"Mantiqiy xulosa","content":"Variantlardan birini tanlang va javobingizni tekshiring.","interactiveQuestion":{"id":"q_live_logic_puzzles_01_quiz","courseId":"course_logic","skillId":"skill_logic_puzzles","text":"«Agar chiroq yoqilgan bo‘lsa, xona yorug‘». Xona yorug‘. Chiroq haqida qaysi xulosa aniq?","options":["U albatta yoqilgan","U albatta o‘chirilgan","Xulosa uchun ma’lumot yetarli emas","U buzilgan"],"correctIndex":2,"difficulty":"medium","explanation":"Xona quyosh nuri yoki boshqa manba tufayli ham yorug‘ bo‘lishi mumkin, shuning uchun chiroq yoqilganini aniq aytib bo‘lmaydi."}}]'::jsonb, '{"id":"q_live_logic_puzzles_01_practice","courseId":"course_logic","skillId":"skill_logic_puzzles","text":"«Agar A bo‘lsa, B» rost va A rost. Qaysi xulosa aniq?","options":["B yolg‘on","A yolg‘on","B rost","Xulosa chiqarib bo‘lmaydi"],"correctIndex":2,"difficulty":"easy","explanation":"Shart va uning old qismi (A) rost bo‘lsa, natija (B) ham albatta rost bo‘ladi."}'::jsonb, NULL, false, true, false),
  ('lesson_logic_puzzles_02', 'course_logic', 'skill_logic_puzzles', NULL, NULL, NULL, NULL, NULL, NULL, NULL, '[]'::jsonb, 'Mantiqiy jadvallar va istisno usuli', NULL, 9, 'Mantiqiy jadvalda mumkin bo‘lmagan katakchalarga «yo‘q» (×) qo‘yish orqali har bir obyekt uchun yagona to‘g‘ri juftlik aniqlanadi.', NULL, NULL, NULL, NULL, '[{"id":"lesson_logic_puzzles_02_concept","stepNumber":1,"type":"concept","title":"1. Mantiqiy jadval nima?","subtitle":"Istisno (chiqarib tashlash) strategiyasi","content":"Bir nechta shaxs yoki buyum har xil belgilarga ega bo‘lsa, mantiqiy jadval tuziladi. Shart bo‘yicha imkonsiz juftliklarni jadvaldan chiqarib tashlash (`×`) orqali har bir satr va ustunda yagona moslik (`✓`) qoladi.","highlightNotes":["Har bir satrda va ustunda faqat bitta «✓» bo‘ladi","Eng kuchli cheklovdan (masalan, «na u, na bu») boshlang","Bitta katakcha aniq bo‘lsa, uning satri va ustunidagi qolgan katakchalar yopiladi"]},{"id":"lesson_logic_puzzles_02_example","stepNumber":2,"type":"visual_example","title":"2. Ishlangan misol","subtitle":"3×3 mantiqiy jadval bilan yechish","content":"Aziz, Lola va Timur uch xil meva (olma, banan, uzum) tanladi. Lola na olma, na banan tanladi — demak Lola uzum tanlagan. Aziz olma tanlamagan bo‘lsa, unga faqat banan qoladi, Timur esa olmani tanlagan."},{"id":"lesson_logic_puzzles_02_test","stepNumber":3,"type":"interactive_question","title":"3. Bilimingizni tekshiring","subtitle":"Jadval orqali yagona juftlikni toping","content":"Shartlarni jadvalda tekshirib, yagona to‘g‘ri javobni tanlang.","interactiveQuestion":{"id":"q_live_logic_puzzles_02_quiz","courseId":"course_logic","skillId":"skill_logic_puzzles","text":"Sardor, Madina va Jasur uch xil to‘garakka (shaxmat, rasm, musiqa) boradi. Sardor shaxmatga bormaydi. Madina na shaxmatga, na rasmga boradi. Sardor qaysi to‘garakka boradi?","options":["Shaxmat","Rasm","Musiqa","Aniqlab bo‘lmaydi"],"correctIndex":1,"difficulty":"medium","explanation":"Madina faqat musiqaga bora oladi. Qolgan shaxmat va rasmdan Sardor shaxmatga bormagani uchun u albatta rasm to‘garagiga boradi (Jasur — shaxmat)."}}]'::jsonb, '{"id":"q_live_logic_puzzles_02_practice","courseId":"course_logic","skillId":"skill_logic_puzzles","text":"A, B va C qutilarda qizil, ko‘k va yashil sharlardan bittadan bor. A qutida qizil shar yo‘q. C qutida ko‘k shar bor. A qutida qaysi shar bor?","options":["Qizil","Yashil","Ko‘k","Aniqlab bo‘lmaydi"],"correctIndex":1,"difficulty":"easy","explanation":"C qutida ko‘k shar borligi uchun A va B qutilarga qizil hamda yashil sharlar qoladi. A qutida qizil shar bo‘lmagani sababli A qutida albatta yashil shar bor."}'::jsonb, NULL, false, true, false),
  ('lesson_logic_patterns_01', 'course_logic', 'skill_logic_patterns', NULL, NULL, NULL, NULL, NULL, NULL, NULL, '[]'::jsonb, 'Ketma-ketlikda o‘zgarishni kuzatish', NULL, 8, 'Qo‘shni hadlar orasidagi farq va nisbatni tahlil qilib, ketma-ketlikning keyingi hadini mustaqil topish.', NULL, NULL, NULL, NULL, '[{"id":"lesson_logic_patterns_01_concept","stepNumber":1,"type":"concept","title":"1. Qonuniyatni qanday topamiz?","subtitle":"Ayirma va ko‘paytma qadamlari","content":"Sonli ketma-ketlikda avval qo‘shni hadlar orasidagi ayirmani yozib chiqing. Agar ayirmalar bir xil bo‘lmasa, ayirmalarning o‘zi qanday o‘sayotganini yoki hadlar necha marta ko‘payayotganini tekshiring.","highlightNotes":["O‘zgarmas qadam: 2, 5, 8, 11 → har gal +3","O‘suvchi qadam: 1, 3, 6, 10 → farqlar +2, +3, +4","Ko‘paytma qadam: 2, 6, 18, 54 → har gal ×3"]},{"id":"lesson_logic_patterns_01_example","stepNumber":2,"type":"visual_example","title":"2. Ishlangan misol","subtitle":"Ortib boruvchi farqlar tahlili","content":"2, 5, 9, 14, 20 ketma-ketligida qo‘shni hadlar ayirmasi 3, 4, 5, 6 ga teng. Ayirma har qadamda 1 ga ortayotgani uchun keyingi qadam +7 bo‘ladi: 20 + 7 = 27."},{"id":"lesson_logic_patterns_01_test","stepNumber":3,"type":"interactive_question","title":"3. Bilimingizni tekshiring","subtitle":"Keyingi hadni toping","content":"Qonuniyatni mustaqil aniqlang va keyingi sonni yozing.","interactiveQuestion":{"id":"q_live_logic_patterns_01_quiz","courseId":"course_logic","skillId":"skill_logic_patterns","questionType":"text_input","evaluationMode":"numeric","text":"Ketma-ketlikdagi keyingi hadni yozing: 4, 7, 11, 16, 22, ...","options":[],"acceptedAnswers":["29"],"difficulty":"medium","explanation":"Qo‘shni hadlar ayirmasi: +3, +4, +5, +6. Navbatdagi ayirma +7 bo‘lgani uchun 22 + 7 = 29.","wrongFeedback":"Qo‘shni hadlar orasidagi ayirmalarni (+3, +4, +5, +6) yozib chiqing va navbatdagi qadamni 22 ga qo‘shing."}}]'::jsonb, '{"id":"q_live_logic_patterns_01_practice","courseId":"course_logic","skillId":"skill_logic_patterns","text":"Ketma-ketlikdagi keyingi hadni toping: 3, 6, 12, 24, 48, ...","options":["72","84","96","60"],"correctIndex":2,"difficulty":"medium","explanation":"Har bir keyingi had oldingisidan 2 marta katta: 48 × 2 = 96."}'::jsonb, NULL, false, true, false),
  ('lesson_logic_patterns_02', 'course_logic', 'skill_logic_patterns', NULL, NULL, NULL, NULL, NULL, NULL, NULL, '[]'::jsonb, 'Shakl qonuniyatlari va davriy sikllar', NULL, 9, 'Shakl qonuniyatlarida elementlarning takrorlanish davrini (sikl uzunligini) yoki ko‘pburchak tomonlari sonining o‘zgarishini aniqlash.', NULL, NULL, NULL, NULL, '[{"id":"lesson_logic_patterns_02_concept","stepNumber":1,"type":"concept","title":"1. Shakllarda qonuniyatni o‘qish","subtitle":"Davriy takrorlanish va geometrik o‘sish","content":"Shakl ketma-ketliklari ikki asosiy turda uchraydi: davriy sikl (masalan, 3 ta shaklning qayta-qayta takrorlanishi) va miqdoriy o‘sish (shakllarning tomonlar yoki nuqtalar soni ortib borishi).","highlightNotes":["Davriy sikl uzunligi k bo‘lsa, o‘rin raqamini k ga bo‘lish qoldig‘i shaklni ko‘rsatadi","Ko‘pburchaklar ketma-ketligida tomonlar sonini sonli qatorga o‘tkazing","Kamida ikki to‘liq davrni tekshirib xulosa chiqaring"]},{"id":"lesson_logic_patterns_02_example","stepNumber":2,"type":"visual_example","title":"2. Ishlangan misol","subtitle":"Davr va tomonlar sonini hisoblash","content":"1-misol: ◆, ○, ◆, ○, ◆, ... ketma-ketligida davr uzunligi 2. Toq o‘rinlarda ◆, juft o‘rinlarda ○ turadi, shuning uchun 6-shakl ○ bo‘ladi.\n2-misol: 1 nuqta, 3 nuqta, 5 nuqta, 7 nuqta — har gal +2 nuqta qo‘shilmoqda."},{"id":"lesson_logic_patterns_02_test","stepNumber":3,"type":"interactive_question","title":"3. Bilimingizni tekshiring","subtitle":"Shakl o‘sishi qonuniyati","content":"Keyingi ko‘pburchakning tomonlari sonini kiriting.","interactiveQuestion":{"id":"q_live_logic_patterns_02_quiz","courseId":"course_logic","skillId":"skill_logic_patterns","questionType":"text_input","evaluationMode":"numeric","text":"Geometrik shakl qatorida tomonlar soni quyidagicha berilgan: uchburchak (3), to‘rtburchak (4), beshburchak (5), oltiburchak (6). Keyingi shaklning nechta tomoni bo‘ladi?","options":[],"acceptedAnswers":["7"],"difficulty":"easy","explanation":"Har bir keyingi ko‘pburchakning tomonlari soni 1 taga ortmoqda: 3, 4, 5, 6 → 7.","wrongFeedback":"Tomonlar sonini kuzating: 3, 4, 5, 6 dan keyin qaysi butun son keladi?"}}]'::jsonb, '{"id":"q_live_logic_patterns_02_practice","courseId":"course_logic","skillId":"skill_logic_patterns","text":"▲, ■, ●, ▲, ■, ●, ▲, ... shakl qonuniyatida 8-o‘rindagi shakl qaysi?","options":["▲","■","●","◆"],"correctIndex":1,"difficulty":"medium","explanation":"Sikl 3 ta shakldan iborat: 1→▲, 2→■, 3→●. 8 ni 3 ga bo‘lganda qoldiq 2 bo‘lgani uchun 8-o‘rinda ■ turadi."}'::jsonb, NULL, false, true, false),
  ('lesson_logic_patterns_03', 'course_logic', 'skill_logic_patterns', NULL, NULL, NULL, NULL, NULL, NULL, NULL, '[]'::jsonb, 'Aralash va ikkinchi tartibli ketma-ketliklar', NULL, 10, 'Almashinuvchi amallar (+a, −b) va ikkinchi tartibli ayirmalari o‘zgarmas bo‘lgan ketma-ketliklarni tahlil qilish.', NULL, NULL, NULL, NULL, '[{"id":"lesson_logic_patterns_03_concept","stepNumber":1,"type":"concept","title":"1. Murakkab qonuniyatlarni ajratish","subtitle":"Almashinuvchi va juft qadamli farqlar","content":"Ba’zi ketma-ketliklarda qo‘shish va ayirish navbatma-navbat almashib keladi. Boshqalarida esa birinchi farqlar o‘zgarmas bo‘lmasa-da, farqlarning o‘zaro farqi (ikkinchi ayirma) doimiy son bo‘ladi.","highlightNotes":["Almashinuvchi qadamda juft va toq o‘tishlarni alohida tekshiring","Ikkinchi tartibli ayirma (Δ²) doimiy bo‘lsa, qonuniyat bir qiymatli aniqlanadi","Xulosa chiqarishdan oldin barcha berilgan hadlarni tekshiring"]},{"id":"lesson_logic_patterns_03_example","stepNumber":2,"type":"visual_example","title":"2. Ishlangan misol","subtitle":"Almashinuvchi va kvadratik farq","content":"1-misol: 5, 9, 7, 11, 9, 13 → o‘tishlar +4, −2, +4, −2, +4; navbatdagi qadam −2 → 11.\n2-misol: 0, 2, 6, 12, 20, 30 → ayirmalar +2, +4, +6, +8, +10 (Δ² = +2); navbatdagi qadam +12 → 42."},{"id":"lesson_logic_patterns_03_test","stepNumber":3,"type":"interactive_question","title":"3. Bilimingizni tekshiring","subtitle":"Almashinuvchi ketma-ketlik","content":"Berilgan ketma-ketlikning keyingi hadini toping.","interactiveQuestion":{"id":"q_live_logic_patterns_03_quiz","courseId":"course_logic","skillId":"skill_logic_patterns","text":"Ketma-ketlikdagi keyingi sonni toping: 10, 14, 13, 17, 16, 20, ...","options":["19","24","21","18"],"correctIndex":0,"difficulty":"medium","explanation":"O‘tishlar ketma-ket +4 va −1 shaklida almashmoqda: 10→14 (+4), 14→13 (−1), ..., 16→20 (+4). Navbatdagi qadam −1: 20 − 1 = 19."}}]'::jsonb, '{"id":"q_live_logic_patterns_03_practice","courseId":"course_logic","skillId":"skill_logic_patterns","text":"Ketma-ketlikdagi keyingi sonni toping: 1, 3, 7, 13, 21, 31, ...","options":["43","41","45","39"],"correctIndex":0,"difficulty":"hard","explanation":"Qo‘shni hadlar ayirmasi: +2, +4, +6, +8, +10 (har gal 2 ga ortadi). Navbatdagi ayirma +12 bo‘lgani uchun 31 + 12 = 43."}'::jsonb, NULL, false, true, false),
  ('lesson_logic_starter', 'course_logic', 'skill_logic_puzzles', NULL, NULL, NULL, NULL, NULL, NULL, NULL, '[]'::jsonb, 'Rost va yolg‘on gaplar', NULL, 5, 'Rost yoki yolg‘onligini tekshirish mumkin bo‘lgan gap mulohaza deyiladi. Savol esa javob so‘raydi.', NULL, NULL, NULL, NULL, '[{"id":"lesson_logic_starter_read","stepNumber":1,"type":"concept","title":"Asosiy tushuncha","content":"Rost yoki yolg‘onligini tekshirish mumkin bo‘lgan gap mulohaza deyiladi. Savol esa javob so‘raydi."},{"id":"lesson_logic_starter_example","stepNumber":2,"type":"visual_example","title":"Birga misol ko‘ramiz","content":"«2 + 3 = 5» rost mulohaza. «2 + 3 = 6» yolg‘on mulohaza. «Soat necha?» esa savol, uni rost yoki yolg‘on deb baholay olmaymiz."},{"id":"lesson_logic_starter_try","stepNumber":3,"type":"interactive_question","title":"O‘rganganingizni sinab ko‘ring","content":"Misoldan foydalanib bitta javobni tanlang.","interactiveQuestion":{"id":"q_lesson_logic_starter_quiz","courseId":"course_logic","skillId":"skill_logic_puzzles","text":"Qaysi gap rost mulohaza?","options":["4 + 1 = 7","4 + 1 = 5","Soat necha?"],"correctIndex":1,"difficulty":"easy","explanation":"4 ga 1 qo‘shilganda 5 bo‘ladi."}}]'::jsonb, '{"id":"q_lesson_logic_starter_practice","courseId":"course_logic","skillId":"skill_logic_puzzles","text":"Qaysi gap savol?","options":["Bugun qaysi kun?","Bir kunda 24 soat bor.","7 soni 5 dan katta."],"correctIndex":0,"difficulty":"easy","explanation":"«Bugun qaysi kun?» javob so‘raydi."}'::jsonb, NULL, false, true, false),
  ('lesson_logic_foundation_02', 'course_logic', 'skill_logic_puzzles', NULL, NULL, NULL, NULL, NULL, NULL, NULL, '[]'::jsonb, 'Mulohazani inkor qilish', NULL, 5, 'Inkor bir mulohazaning rostlik qiymatini teskarisiga o‘zgartiradi: rost mulohazaning inkori yolg‘on, yolg‘on mulohazaning inkori esa rost bo‘ladi.', NULL, NULL, NULL, NULL, '[{"id":"lesson_logic_foundation_02_read","stepNumber":1,"type":"concept","title":"Asosiy tushuncha","content":"Inkor bir mulohazaning rostlik qiymatini teskarisiga o‘zgartiradi. Rost mulohazaning inkori yolg‘on, yolg‘on mulohazaning inkori esa rost bo‘ladi."},{"id":"lesson_logic_foundation_02_example","stepNumber":2,"type":"visual_example","title":"Birga misol ko‘ramiz","content":"«5 soni 3 dan katta» rost; uning inkori «5 soni 3 dan katta emas» yolg‘on. «10 soni 2 dan kichik» yolg‘on; uning inkori «10 soni 2 dan kichik emas» rost bo‘ladi."},{"id":"lesson_logic_foundation_02_try","stepNumber":3,"type":"interactive_question","title":"O‘rganganingizni sinab ko‘ring","content":"Misolga tayangan holda javobni tanlang.","interactiveQuestion":{"id":"q_lesson_logic_foundation_02","courseId":"course_logic","skillId":"skill_logic_puzzles","text":"«2 + 2 = 4» rost. Uning inkori qanday baholanadi?","options":["Rost","Yolg‘on","Savol"],"correctIndex":1,"difficulty":"easy","explanation":"Rost mulohazaning inkori yolg‘on bo‘ladi."}}]'::jsonb, '{"id":"q_lesson_logic_foundation_02_practice","courseId":"course_logic","skillId":"skill_logic_puzzles","text":"«3 + 3 = 10» yolg‘on mulohaza. Uning inkori qanday baholanadi?","options":["Yolg‘on","Savol","Rost"],"correctIndex":2,"difficulty":"easy","explanation":"Yolg‘on mulohazaning inkori rost bo‘ladi."}'::jsonb, NULL, false, true, false),
  ('lesson_math_prealgebra_bridge', 'course_math_01', 'skill_math_algebra', NULL, NULL, NULL, NULL, NULL, NULL, NULL, '[]'::jsonb, 'Manfiy sonlar, bo‘lish va amallar tartibi', NULL, 9, 'Son o‘qida manfiy sonlar bilan qo‘shish-ayirish, teng bo‘lish hamda qavs, ko‘paytirish/bo‘lish va qo‘shish/ayirish tartibi.', NULL, NULL, NULL, NULL, '[{"id":"lesson_math_prealgebra_bridge_concept","stepNumber":1,"type":"concept","title":"1. Manfiy sonlar va amallar tartibi","subtitle":"Algebraga tayyorlov ko‘prigi","content":"0 dan chapda joylashgan sonlar manfiy sonlar deyiladi (−1, −2, −5). Bo‘lish ko‘paytirishning teskari amalidir. Murakkab ifodada avval qavs ichidagi amallar, so‘ng ko‘paytirish va bo‘lish, oxirida qo‘shish va ayirish bajariladi.","highlightNotes":["Manfiy songa musbat son qo‘shilsa, son o‘qida o‘ngga siljiymiz: −5 + 8 = 3","Bo‘lish teng guruhlarga ajratadi: 24 ÷ 6 = 4","Amallar tartibi: qavs → ko‘paytirish/bo‘lish → qo‘shish/ayirish"]},{"id":"lesson_math_prealgebra_bridge_example","stepNumber":2,"type":"visual_example","title":"2. Ishlangan misol","subtitle":"Amallar tartibi va manfiy son","content":"1-misol: 20 − 15 ÷ 5 ifodada avval bo‘lish bajariladi: 15 ÷ 5 = 3, keyin 20 − 3 = 17.\n2-misol: −4 + 9 = 5 (son o‘qida −4 dan 9 birlik o‘ngga yuriladi)."},{"id":"lesson_math_prealgebra_bridge_test","stepNumber":3,"type":"interactive_question","title":"3. Bilimingizni tekshiring","subtitle":"Amallar tartibini qo‘llash","content":"Amallar tartibiga rioya qilib, natijani yozing.","interactiveQuestion":{"id":"q_live_math_prealgebra_bridge_quiz","courseId":"course_math_01","skillId":"skill_math_algebra","questionType":"text_input","evaluationMode":"numeric","text":"Hisoblang: 18 − 12 ÷ 3","formulaLatex":"18 - 12 \\div 3","options":[],"acceptedAnswers":["14"],"difficulty":"easy","explanation":"Avval bo‘lish bajariladi: 12 ÷ 3 = 4. So‘ngra 18 − 4 = 14.","wrongFeedback":"Avval 12 ni 3 ga bo‘ling, keyin hosil bo‘lgan sonni 18 dan ayiring."}}]'::jsonb, '{"id":"q_live_math_prealgebra_bridge_practice","courseId":"course_math_01","skillId":"skill_math_algebra","text":"Manfiy son bilan qo‘shishni hisoblang: −6 + 11","formulaLatex":"-6 + 11","options":["5","−5","17","−17"],"correctIndex":0,"difficulty":"easy","explanation":"Son o‘qida −6 dan o‘ngga 11 birlik yursak, 5 nuqtasiga yetamiz: −6 + 11 = 5."}'::jsonb, NULL, false, true, false),
  ('lesson_math_equations_bridge', 'course_math_01', 'skill_math_equations', NULL, NULL, NULL, NULL, NULL, NULL, NULL, '[]'::jsonb, 'Harfli ifodalar va teskari amallar', NULL, 9, 'Noma’lum x bilan oddiy ifodalar tuzish, qavsni taqsimot qonuni bilan ochish va bir qadamli tenglamalarni teskari amal bilan yechish.', NULL, NULL, NULL, NULL, '[{"id":"lesson_math_equations_bridge_concept","stepNumber":1,"type":"concept","title":"1. Harf va teskari amal","subtitle":"Tenglamalarga tayyorlov","content":"Harf (masalan, x) noma’lum sonni ifodalaydi. Qo‘shishning teskarisi ayirish, ko‘paytirishning teskarisi bo‘lishdir. Taqsimot qonuniga ko‘ra a(x + b) = ax + ab.","highlightNotes":["x + a = b tenglamasida ikkala tomondan a ayiriladi","a(x − b) = ax − ab — qavs oldidagi son har bir hadga ko‘payadi","Topilgan qiymatni boshlang‘ich tenglamaga qo‘yib tekshiring"]},{"id":"lesson_math_equations_bridge_example","stepNumber":2,"type":"visual_example","title":"2. Ishlangan misol","subtitle":"Bir qadamli tenglama va qavs ochish","content":"1-misol: x + 7 = 15 bo‘lsa, ikkala tomondan 7 ayiramiz: x = 15 − 7 = 8.\n2-misol: 3(x − 5) = 3x − 15."},{"id":"lesson_math_equations_bridge_test","stepNumber":3,"type":"interactive_question","title":"3. Bilimingizni tekshiring","subtitle":"Bir qadamli tenglama","content":"Teskari amalni qo‘llab, x ning qiymatini kiriting.","interactiveQuestion":{"id":"q_live_math_equations_bridge_quiz","courseId":"course_math_01","skillId":"skill_math_equations","questionType":"text_input","evaluationMode":"numeric","text":"x + 9 = 17 tenglamasida x ning qiymatini toping.","formulaLatex":"x + 9 = 17","options":[],"acceptedAnswers":["8"],"difficulty":"easy","explanation":"Ikkala tomondan 9 ni ayirsak, x = 17 − 9 = 8.","wrongFeedback":"Qo‘shishning teskari amali ayirish: 17 dan 9 ni ayirib x ni toping."}}]'::jsonb, '{"id":"q_live_math_equations_bridge_practice","courseId":"course_math_01","skillId":"skill_math_equations","text":"4(x − 2) ifodani qavssiz yozing.","formulaLatex":"4(x - 2)","options":["4x − 2","x − 8","4x − 8","4x + 8"],"correctIndex":2,"difficulty":"easy","explanation":"4 soni qavs ichidagi har bir hadga ko‘payadi: 4 · x − 4 · 2 = 4x − 8."}'::jsonb, NULL, false, true, false),
  ('lesson_math_axes_bridge', 'course_math_01', 'skill_math_graphs', NULL, NULL, NULL, NULL, NULL, NULL, NULL, '[]'::jsonb, 'Koordinatalar tekisligi va 4 chorak', NULL, 10, 'Gorizontal Ox va vertikal Oy o‘qlari, (0, 0) koordinata boshi hamda to‘rt chorakda musbat va manfiy koordinatalarni o‘qish.', NULL, NULL, NULL, NULL, '[{"id":"lesson_math_axes_bridge_concept","stepNumber":1,"type":"concept","title":"1. Koordinata o‘qlari va choraklar","subtitle":"Grafiklarga tayyorlov ko‘prigi","content":"Koordinatalar tekisligi ikki perpendikulyar o‘q — gorizontal Ox (abssissa) va vertikal Oy (ordinata) o‘qlaridan iborat. Har bir nuqta (x, y) juftligi bilan yoziladi: avval x (chap/o‘ng), keyin y (yuqori/past).","highlightNotes":["I chorak: (x > 0, y > 0); II chorak: (x < 0, y > 0)","III chorak: (x < 0, y < 0); IV chorak: (x > 0, y < 0)","Ox o‘qida y = 0, Oy o‘qida esa x = 0 bo‘ladi"]},{"id":"lesson_math_axes_bridge_example","stepNumber":2,"type":"visual_example","title":"2. To‘rt chorakli grafik","subtitle":"y = x - 1 to‘g‘ri chizig‘idagi nuqtalar","content":"y = x − 1 chizig‘i I, III va IV choraklardan o‘tadi: x = −2 da (−2, −3) III chorakda, x = 0 da (0, −1) Oy o‘qida, x = 1 da (1, 0) Ox o‘qida joylashadi.","visualModelData":{"type":"function_graph","functionExpr":"y = x - 1","points":[{"x":-2,"y":-3,"label":"(-2, -3)"},{"x":0,"y":-1,"label":"(0, -1)"},{"x":1,"y":0,"label":"(1, 0)"}]}},{"id":"lesson_math_axes_bridge_test","stepNumber":3,"type":"interactive_question","title":"3. Bilimingizni tekshiring","subtitle":"Chorakni aniqlash","content":"Koordinata ishoralariga qarab nuqta joylashgan chorakni toping.","interactiveQuestion":{"id":"q_live_math_axes_bridge_quiz","courseId":"course_math_01","skillId":"skill_math_graphs","text":"(−3, 2) nuqta koordinatalar tekisligining qaysi choragida joylashgan?","options":["I chorak","III chorak","II chorak","IV chorak"],"correctIndex":2,"difficulty":"easy","explanation":"x = −3 < 0 (chapda) va y = 2 > 0 (yuqorida) bo‘lgani uchun nuqta II chorakda joylashgan."}}]'::jsonb, '{"id":"q_live_math_axes_bridge_practice","courseId":"course_math_01","skillId":"skill_math_graphs","text":"Oy o‘qida joylashgan istalgan nuqtaning x koordinatasi nechaga teng?","options":["1","−1","0","Istalgan son"],"correctIndex":2,"difficulty":"easy","explanation":"Oy o‘qi x = 0 chizig‘idan iborat, shuning uchun undagi har bir nuqta (0, y) ko‘rinishida yoziladi."}'::jsonb, NULL, false, true, false),
  ('lesson_math_functions_02', 'course_math_01', 'skill_math_functions', NULL, NULL, NULL, NULL, NULL, NULL, NULL, '[]'::jsonb, 'Funksiya qiymatini topish va tenglama tuzish', NULL, 12, 'Berilgan funksiya qiymatidan argumentni topish va teskari amallarni bajarish usullari.', NULL, NULL, NULL, NULL, '[{"id":"math2_step_1","stepNumber":1,"type":"concept","title":"1. Teskari masalalar","subtitle":"f(x) ma’lum bo‘lganda x ni topish","content":"Ba’zida funksiyaning natijasi beriladi va argumentni topish so‘raladi. Bu chiziqli tenglamaga aylanadi.","highlightNotes":["Agar f(x) = y berilsa, ax + b = y tenglama yechiladi.","Noma’lum x ni yolg‘izlatish uchun ozod son narigi tomonga qarama-qarshi ishora bilan o‘tadi."]},{"id":"math2_step_2","stepNumber":2,"type":"formula","title":"2. Misol tahlili","subtitle":"f(x) = 3x - 5 va f(x) = 13 holati","content":"Misol: f(x) = 3x - 5 funksiyasi berilgan. Qaysi x da f(x) = 13 bo‘ladi?","formulaData":{"latex":"3x - 5 = 13 \\Rightarrow 3x = 18 \\Rightarrow x = 6","description":"Demak, x = 6 bo‘lganda funksiya qiymati 13 ga teng.","variables":[{"symbol":"3x","meaning":"Noma’lumli had"},{"symbol":"18","meaning":"13 + 5 yig‘indisi"},{"symbol":"x = 6","meaning":"Javob: 18 / 3"}]}},{"id":"math2_step_3","stepNumber":3,"type":"interactive_question","title":"3. Amaliy Sinov","subtitle":"Teskari qiymatni toping","content":"f(x) = 5 - 2x funksiyasi berilgan. Agar f(x) = 1 bo‘lsa, x nechaga teng?","interactiveQuestion":{"id":"q_math_func_04_lesson","courseId":"course_math_01","skillId":"skill_math_functions","text":"Agar f(x) = 5 - 2x va f(x) = 1 bo‘lsa, x ning qiymatini toping:","formulaLatex":"f(x) = 5 - 2x","options":["x = 2","x = -2","x = 3","x = 1"],"correctIndex":0,"difficulty":"medium","explanation":"5 - 2x = 1 => -2x = -4 => x = 2."}}]'::jsonb, '{"id":"q_math_func_03_lesson","courseId":"course_math_01","skillId":"skill_math_functions","text":"Mustahkamlash: f(x) = 4x + 1 berilgan. f(x) = 13 bo‘lsa, x ni toping.","formulaLatex":"f(x) = 4x + 1","options":["x = 4","x = 2","x = 5","x = 3"],"correctIndex":3,"difficulty":"easy","explanation":"4x = 12 => x = 3."}'::jsonb, NULL, false, true, false)
ON CONFLICT (id) DO UPDATE SET
  course_id = EXCLUDED.course_id,
  skill_id = EXCLUDED.skill_id,
  title = EXCLUDED.title,
  estimated_minutes = EXCLUDED.estimated_minutes,
  summary = EXCLUDED.summary,
  steps = EXCLUDED.steps,
  reinforcement_exercise = EXCLUDED.reinforcement_exercise,
  requires_mastery = EXCLUDED.requires_mastery,
  is_published = EXCLUDED.is_published,
  is_archived = EXCLUDED.is_archived,
  updated_at = pg_catalog.now();

-- ----------------------------------------------------------------------------
-- 3. Expand IT (6 nodes) & Logic (5 nodes) roadmap paths (FIX-P1-11) while
--    preserving parallel track entry (node_it_web & node_logic_patterns = []).
-- ----------------------------------------------------------------------------
INSERT INTO public.roadmap_nodes (
  id, course_id, skill_id, title, description, prerequisites, required_score,
  is_reinforcement, target_lesson_id, estimated_minutes, order_index, is_active
)
VALUES
  ('node_it_python', 'course_it', 'skill_it_python', 'Python asoslari', 'O‘zgaruvchilar, ma’lumot turlari va oddiy algoritmlar.', '[]'::jsonb, 50, false, 'lesson_it_python_01', 15, 1.0, true),
  ('node_it_python_cond', 'course_it', 'skill_it_python', 'Shart operatorlari (if / else)', 'Shartli tarmoqlanish, taqqoslash operatorlari va 4 bo‘shliq chekinish.', '["node_it_python"]'::jsonb, 50, false, 'lesson_it_python_02', 10, 2.0, true),
  ('node_it_python_loops', 'course_it', 'skill_it_python', 'for sikli va range()', 'Takrorlanuvchi sikllar, range() ketma-ketligi va shartli saralash.', '["node_it_python_cond"]'::jsonb, 50, false, 'lesson_it_python_03', 11, 3.0, true),
  ('node_it_web', 'course_it', 'skill_it_web', 'Veb sahifa tuzilishi', 'Semantik HTML teglar va toq (void) elementlar bilan ishlash.', '[]'::jsonb, 50, false, 'lesson_it_web_01', 15, 4.0, true),
  ('node_it_web_forms', 'course_it', 'skill_it_web', 'HTML havolalar va formalar', '<a>, <img> alt atributlari hamda <label for>–<input id> bog‘lanishi.', '["node_it_web"]'::jsonb, 50, false, 'lesson_it_web_02', 9, 5.0, true),
  ('node_it_web_css', 'course_it', 'skill_it_web', 'CSS uslublar va Box Model', 'CSS ranglar (color), ichki (padding) va tashqi (margin) masofalar.', '["node_it_web_forms"]'::jsonb, 50, false, 'lesson_it_web_03', 10, 6.0, true),
  ('node_logic_puzzles', 'course_logic', 'skill_logic_puzzles', 'Mantiqiy boshqotirmalar', 'Deduktiv xulosalar va shartli mulohazalarni yechish.', '[]'::jsonb, 50, false, 'lesson_logic_puzzles_01', 15, 1.0, true),
  ('node_logic_tables', 'course_logic', 'skill_logic_puzzles', 'Mantiqiy jadvallar', 'Istisno jadvali yordamida yagona mos juftliklarni aniqlash.', '["node_logic_puzzles"]'::jsonb, 50, false, 'lesson_logic_puzzles_02', 9, 2.0, true),
  ('node_logic_patterns', 'course_logic', 'skill_logic_patterns', 'Qonuniyatlar', 'Sonli ketma-ketliklarda ayirma va ko‘paytma qonuniyatlarini topish.', '[]'::jsonb, 50, false, 'lesson_logic_patterns_01', 18, 3.0, true),
  ('node_logic_shapes', 'course_logic', 'skill_logic_patterns', 'Shakl qonuniyatlari', 'Geometrik shakllar o‘sishi va davriy sikllarni davom ettirish.', '["node_logic_patterns"]'::jsonb, 50, false, 'lesson_logic_patterns_02', 9, 4.0, true),
  ('node_logic_mixed_patterns', 'course_logic', 'skill_logic_patterns', 'Aralash ketma-ketliklar', 'Almashinuvchi amallar va ikkinchi tartibli ayirmalarni tahlil qilish.', '["node_logic_shapes"]'::jsonb, 50, false, 'lesson_logic_patterns_03', 10, 5.0, true)
ON CONFLICT (id) DO UPDATE SET
  title = EXCLUDED.title,
  description = EXCLUDED.description,
  prerequisites = EXCLUDED.prerequisites,
  target_lesson_id = EXCLUDED.target_lesson_id,
  estimated_minutes = EXCLUDED.estimated_minutes,
  order_index = EXCLUDED.order_index,
  is_active = EXCLUDED.is_active;

-- ----------------------------------------------------------------------------
-- 4. Repair Logic & IT placement/diagnostic questions in public.questions
--    (FIX-P0-09, FIX-P1-21, FIX-P1-22)
-- ----------------------------------------------------------------------------
UPDATE public.questions
SET
  text = '«Yomg‘ir yog‘sa, yo‘l nam bo‘ladi.» Yo‘l nam. Yomg‘ir haqida qaysi xulosa mantiqan to‘g‘ri?',
  options = '["Yomg‘ir albatta yog‘di", "Yomg‘ir hech qachon yog‘madi", "Yomg‘ir yog‘gan-yog‘maganini aniqlab bo‘lmaydi", "Yo‘l faqat yomg‘irdan nam bo‘ladi"]'::pg_catalog.jsonb,
  correct_index = 2,
  explanation = '«A → B» va B rost bo‘lsa, A ning rostligi avtomatik kelib chiqmaydi — yo‘l boshqa sababdan (masalan, sug‘orilgani uchun) ham nam bo‘lishi mumkin. Shu sababli yomg‘ir yog‘gan-yog‘maganini aniqlab bo‘lmaydi.'
WHERE id = 'q_live_logic_converse';

UPDATE public.questions
SET
  text = 'Uch do‘st — Ali, Vali va Olim — navbatda turishdi. Ali eng oldinda emas. Ali eng oxirida ham emas. Olim Validan keyin turadi. Oldindan oxiriga qarab tartib qanday?',
  options = '["Ali – Vali – Olim","Olim – Vali – Ali","Vali – Ali – Olim","Vali – Olim – Ali"]'::pg_catalog.jsonb,
  correct_index = 2,
  explanation = 'Ali eng oldinda ham, eng oxirida ham emas, demak u aynan 2-o‘rinda turadi. Olim Validan keyin turgani uchun Vali 1-o‘rinda, Olim esa 3-o‘rinda bo‘ladi. Yagona to‘g‘ri tartib: Vali – Ali – Olim.'
WHERE id = 'q_logic_puz_04';

UPDATE public.questions
SET
  text = 'Agar yomg‘ir yog‘sa, ko‘cha ho‘l bo‘ladi. Ko‘cha ho‘l emas. Yomg‘ir haqida qanday xulosa chiqadi?',
  options = '["Yomg‘ir yog‘di","Yomg‘ir ertaga yog‘adi","Xulosa chiqarib bo‘lmaydi","Yomg‘ir yog‘madi"]'::pg_catalog.jsonb,
  correct_index = 3,
  explanation = 'Modus tollens: P→Q, ¬Q ⇒ ¬P. Ko‘cha ho‘l bo‘lmagani uchun yomg‘ir yog‘magan.'
WHERE id = 'q_logic_puz_03';

UPDATE public.questions
SET
  text = E'Quyidagi kodning natijasi nima?\n`print(3 * "ab")`',
  options = '["ab3","ababab","3ab","33ab"]'::pg_catalog.jsonb,
  correct_index = 1,
  explanation = 'Python’da satrni songa ko‘paytirish uni takrorlaydi (`3 * "ab"` → `"ababab"`), `print()` esa natijani qo‘shtirnoqsiz `ababab` ko‘rinishida ekranga chiqaradi.'
WHERE id = 'q_it_py_02';

UPDATE public.questions
SET
  text = E'Quyidagi `for` sikli necha marta ishlaydi?\n```python\nfor i in range(3):\n    print(i)\n```',
  options = '["2 marta","4 marta","Cheksiz","3 marta"]'::pg_catalog.jsonb,
  correct_index = 3,
  explanation = '`range(3)` → 0, 1, 2 — ya’ni sikl 3 marta takrorlanadi.'
WHERE id = 'q_it_py_04';

UPDATE public.questions
SET
  text = 'HTML’da eng katta sarlavha tegi qaysi?',
  options = '["<h6>","<h1>","<head>","<title>"]'::pg_catalog.jsonb,
  correct_index = 1,
  explanation = '`<h1>` — eng yuqori darajadagi (eng katta) sarlavha tegi.'
WHERE id = 'q_it_web_01';

UPDATE public.questions
SET
  text = 'Giperhavola (link) yaratish uchun qaysi HTML tegi ishlatiladi?',
  options = '["<link>","<href>","<url>","<a>"]'::pg_catalog.jsonb,
  correct_index = 3,
  explanation = '`<a href="...">` tegi giperhavola yaratadi.'
WHERE id = 'q_it_web_03';

UPDATE public.questions
SET
  text = 'Elementga o‘ng tomondan 20px tashqi masofa beruvchi CSS xossasi qaysi?',
  options = '["margin-right: 20px","padding-right: 20px","right: 20px","spacing-right: 20px"]'::pg_catalog.jsonb,
  correct_index = 0,
  explanation = 'Tashqi masofa `margin` bilan beriladi: `margin-right`.'
WHERE id = 'q_it_web_04';

-- Sync course_math_01 foundation_lesson_ids 1:1 with Web/Mobile/Canonical JSON
UPDATE public.courses
SET foundation_lesson_ids = ARRAY[
  'lesson_math_starter',
  'lesson_math_foundation_02',
  'lesson_math_prealgebra_bridge',
  'lesson_math_equations_bridge',
  'lesson_math_axes_bridge'
]::TEXT[]
WHERE id = 'course_math_01';

-- Also update lesson_math_foundation_02 reinforcement in SQL Math Pilot so
-- quiz !== reinforcement on Math foundation_02 too (keeping skill_math_multiplication).
UPDATE public.lessons
SET
  reinforcement_exercise = '{
    "id": "q_lesson_math_foundation_02_practice",
    "courseId": "course_math_01",
    "skillId": "skill_math_multiplication",
    "text": "Har birida 4 ta qalam bo‘lgan 3 ta qutida jami nechta qalam bor?",
    "options": ["7", "9", "12"],
    "correctIndex": 2,
    "difficulty": "easy",
    "explanation": "4 + 4 + 4 = 12, ya’ni 3 × 4 = 12."
  }'::pg_catalog.jsonb,
  updated_at = pg_catalog.now()
WHERE id = 'lesson_math_foundation_02'
  AND course_id = 'course_math_01';

COMMIT;
