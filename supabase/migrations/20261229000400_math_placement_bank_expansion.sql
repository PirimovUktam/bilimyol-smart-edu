-- BilimYo‘l Wave 5 — Math Placement Bank Expansion across all 12 published Math modules
-- Strictly additive & idempotent (non-destructive).
-- 1. Enriches the 4 existing pilot placement items and 12 live algebra/equations/functions/graphs
--    placement items for course_math_01 with Russian translations (text_ru, options_ru, explanation_ru)
--    and formula_latex while preserving their original IDs, skills, difficulties, and answer indices.
-- 2. Seeds 34 additional bilingual (uz + ru) placement questions so every one of the 16 active
--    course_math_01 skills (spanning all 12 published math modules) has easy, medium, and hard
--    diagnostic items (50 total live bank questions; advance_placement asks 32 adaptive items = 16 x 2).
-- 3. Replaces bilimyol_private.placement_question_bank to remove the legacy 4-question math pilot cap
--    while continuing to exclude bilimyol_private.demo_placement_question_ids.

BEGIN;

INSERT INTO public.questions (
  id, course_id, skill_id, text, text_ru, options, options_ru,
  correct_index, difficulty, explanation, explanation_ru, formula_latex, is_placement
)
VALUES
  -- ============================================================================
  -- Module 1: Numbers & Place Value (skill_math_numbers) — 3 items
  -- ============================================================================
  (
    'q_live_math_num_place', 'course_math_01', 'skill_math_numbers',
    '4 725 sonida 7 raqami qaysi xonada turadi?',
    'В каком разряде стоит цифра 7 в числе 4 725?',
    '["Birlar","O‘nlar","Yuzlar","Minglar"]'::jsonb,
    '["Единицы","Десятки","Сотни","Тысячи"]'::jsonb,
    2, 'easy',
    'O‘ngdan chapga sanaymiz: 5 birlar, 2 o‘nlar, 7 yuzlar, 4 minglar xonasida turadi.',
    'Считаем справа налево: 5 — единицы, 2 — десятки, 7 — сотни, 4 — тысячи.',
    '4725 = 4 \cdot 1000 + 7 \cdot 100 + 2 \cdot 10 + 5',
    true
  ),
  (
    'q_live_math_num_decimal', 'course_math_01', 'skill_math_numbers',
    '0,75 o‘nlik kasri qaysi qisqarmas oddiy kasrga teng?',
    'Какой несократимой обыкновенной дроби равна десятичная дробь 0,75?',
    '["3/4","7/5","3/5","4/5"]'::jsonb,
    '["3/4","7/5","3/5","4/5"]'::jsonb,
    0, 'medium',
    '0,75 = 75/100. Surat va maxrajni 25 ga bo‘lsak, 3/4 hosil bo‘ladi.',
    '0,75 = 75/100. Разделив числитель и знаменатель на 25, получим 3/4.',
    '0.75 = \frac{75}{100} = \frac{3}{4}',
    true
  ),
  (
    'q_live_math_num_compare', 'course_math_01', 'skill_math_numbers',
    'Quyidagi sonlardan eng kattasi qaysi: 0,405; 0,45; 0,049; 0,449?',
    'Какое из следующих чисел наибольшее: 0,405; 0,45; 0,049; 0,449?',
    '["0,405","0,049","0,449","0,45"]'::jsonb,
    '["0,405","0,049","0,449","0,45"]'::jsonb,
    3, 'hard',
    'Mingdan birlar xonasigacha tenglashtiramiz: 0,450 > 0,449 > 0,405 > 0,049.',
    'Уравняем знаки до тысячных: 0,450 > 0,449 > 0,405 > 0,049.',
    '0.450 > 0.449 > 0.405 > 0.049',
    true
  ),

  -- ============================================================================
  -- Module 1: Fractions (skill_math_fractions) — 3 items
  -- ============================================================================
  (
    'q_live_math_frac_equiv', 'course_math_01', 'skill_math_fractions',
    '6/8 kasrini qisqartiring.',
    'Сократите дробь 6/8.',
    '["2/3","3/4","3/5","4/3"]'::jsonb,
    '["2/3","3/4","3/5","4/3"]'::jsonb,
    1, 'easy',
    'Surat va maxrajni 2 ga bo‘lamiz: (6 ÷ 2) / (8 ÷ 2) = 3/4.',
    'Разделим числитель и знаменатель на 2: (6 ÷ 2) / (8 ÷ 2) = 3/4.',
    '\frac{6}{8} = \frac{3}{4}',
    true
  ),
  (
    'q_live_math_frac_add', 'course_math_01', 'skill_math_fractions',
    '1/3 + 1/6 yig‘indisini hisoblang.',
    'Вычислите сумму 1/3 + 1/6.',
    '["2/9","1/9","1/2","2/3"]'::jsonb,
    '["2/9","1/9","1/2","2/3"]'::jsonb,
    2, 'medium',
    'Umumiy maxraj 6: 1/3 = 2/6, demak 2/6 + 1/6 = 3/6 = 1/2.',
    'Общий знаменатель 6: 1/3 = 2/6, значит 2/6 + 1/6 = 3/6 = 1/2.',
    '\frac{1}{3} + \frac{1}{6} = \frac{2}{6} + \frac{1}{6} = \frac{1}{2}',
    true
  ),
  (
    'q_live_math_frac_div', 'course_math_01', 'skill_math_fractions',
    '(3/4) ÷ (3/8) ifodaning qiymatini toping.',
    'Найдите значение выражения (3/4) ÷ (3/8).',
    '["2","1/2","9/32","4"]'::jsonb,
    '["2","1/2","9/32","4"]'::jsonb,
    0, 'hard',
    'Kasrga bo‘lish — uning teskarisiga ko‘paytirish: (3/4) × (8/3) = 8/4 = 2.',
    'Деление на дробь заменяется умножением на обратную: (3/4) × (8/3) = 8/4 = 2.',
    '\frac{3}{4} \div \frac{3}{8} = \frac{3}{4} \cdot \frac{8}{3} = 2',
    true
  ),

  -- ============================================================================
  -- Pilot + Module 1: Addition & Subtraction (skill_math_addition) — 4 items
  -- ============================================================================
  (
    'q_math_pilot_place_add_01', 'course_math_01', 'skill_math_addition',
    '2 ta daftar yoniga yana 3 ta daftar qo‘yildi. Jami nechta?',
    'К 2 тетрадям положили ещё 3 тетради. Сколько всего?',
    '["4","5","6"]'::jsonb,
    '["4","5","6"]'::jsonb,
    1, 'easy',
    '2 + 3 = 5.',
    '2 + 3 = 5.',
    '2 + 3 = 5',
    true
  ),
  (
    'q_math_pilot_place_add_02', 'course_math_01', 'skill_math_addition',
    '8 ta qalamdan 3 tasi olindi. Nechta qoldi?',
    'Из 8 карандашей взяли 3. Сколько осталось?',
    '["5","6","11"]'::jsonb,
    '["5","6","11"]'::jsonb,
    0, 'easy',
    '8 − 3 = 5.',
    '8 − 3 = 5.',
    '8 - 3 = 5',
    true
  ),
  (
    'q_live_math_add_medium', 'course_math_01', 'skill_math_addition',
    '38 + 47 − 29 ifodaning qiymati nechaga teng?',
    'Чему равно значение выражения 38 + 47 − 29?',
    '["54","56","58","66"]'::jsonb,
    '["54","56","58","66"]'::jsonb,
    1, 'medium',
    'Avval 38 + 47 = 85, so‘ng 85 − 29 = 56.',
    'Сначала 38 + 47 = 85, затем 85 − 29 = 56.',
    '38 + 47 - 29 = 56',
    true
  ),
  (
    'q_live_math_add_hard', 'course_math_01', 'skill_math_addition',
    'Ikki sonning yig‘indisi 94, ayirmasi esa 18 ga teng. Kattaroq sonni toping.',
    'Сумма двух чисел равна 94, а их разность — 18. Найдите большее число.',
    '["38","48","56","76"]'::jsonb,
    '["38","48","56","76"]'::jsonb,
    2, 'hard',
    'Kattaroq son = (94 + 18) ÷ 2 = 112 ÷ 2 = 56. Tekshirish: 56 + 38 = 94 va 56 − 38 = 18.',
    'Большее число = (94 + 18) ÷ 2 = 112 ÷ 2 = 56. Проверка: 56 + 38 = 94 и 56 − 38 = 18.',
    '\frac{94 + 18}{2} = 56',
    true
  ),

  -- ============================================================================
  -- Pilot + Module 1: Multiplication & Division (skill_math_multiplication) — 4 items
  -- ============================================================================
  (
    'q_math_pilot_place_mul_01', 'course_math_01', 'skill_math_multiplication',
    'Ikkita qutining har birida 3 tadan kubik bor. Jami nechta?',
    'В каждой из двух коробок по 3 кубика. Сколько всего?',
    '["5","9","6"]'::jsonb,
    '["5","9","6"]'::jsonb,
    2, 'easy',
    '3 + 3 = 6.',
    '3 + 3 = 6.',
    '2 \times 3 = 6',
    true
  ),
  (
    'q_math_pilot_place_mul_02', 'course_math_01', 'skill_math_multiplication',
    '4 + 4 + 4 yig‘indisi qaysi ifodaga teng?',
    'Какому выражению равна сумма 4 + 4 + 4?',
    '["3 × 4","3 + 4","4 × 4"]'::jsonb,
    '["3 × 4","3 + 4","4 × 4"]'::jsonb,
    0, 'easy',
    '4 soni 3 marta qo‘shilgan.',
    'Число 4 сложили 3 раза: 3 × 4.',
    '4 + 4 + 4 = 3 \times 4',
    true
  ),
  (
    'q_live_math_mul_medium', 'course_math_01', 'skill_math_multiplication',
    '7 ta qutining har birida 14 tadan qalam bor. Ulardan 18 tasi ishlatilsa, nechta qalam qoladi?',
    'В каждой из 7 коробок по 14 карандашей. Если использовали 18 карандашей, сколько осталось?',
    '["72","80","84","98"]'::jsonb,
    '["72","80","84","98"]'::jsonb,
    1, 'medium',
    'Jami qalamlar: 7 × 14 = 98. Qolgani: 98 − 18 = 80.',
    'Всего карандашей: 7 × 14 = 98. Осталось: 98 − 18 = 80.',
    '7 \times 14 - 18 = 80',
    true
  ),
  (
    'q_live_math_mul_hard', 'course_math_01', 'skill_math_multiplication',
    '89 ni 6 ga bo‘lganda qoldiq nechaga teng bo‘ladi?',
    'Чему равен остаток от деления 89 на 6?',
    '["1","3","4","5"]'::jsonb,
    '["1","3","4","5"]'::jsonb,
    3, 'hard',
    '6 × 14 = 84 va 89 − 84 = 5, demak qoldiq 5 ga teng.',
    '6 × 14 = 84 и 89 − 84 = 5, значит остаток равен 5.',
    '89 = 6 \times 14 + 5',
    true
  ),

  -- ============================================================================
  -- Module 2: Percentages (skill_math_percent) — 3 items
  -- ============================================================================
  (
    'q_live_math_pct_basic', 'course_math_01', 'skill_math_percent',
    '200 sonining 15% i nechaga teng?',
    'Чему равны 15% от числа 200?',
    '["15","25","30","35"]'::jsonb,
    '["15","25","30","35"]'::jsonb,
    2, 'easy',
    '200 ning 1% i 2 ga teng, demak 15% i 15 × 2 = 30.',
    '1% от 200 равен 2, значит 15% равны 15 × 2 = 30.',
    '200 \times 0.15 = 30',
    true
  ),
  (
    'q_live_math_pct_discount', 'course_math_01', 'skill_math_percent',
    '120 000 so‘mlik kitob 25% chegirma bilan necha so‘mga sotiladi?',
    'За сколько сумов продадут книгу стоимостью 120 000 сумов со скидкой 25%?',
    '["85 000 so‘m","90 000 so‘m","95 000 so‘m","100 000 so‘m"]'::jsonb,
    '["85 000 сумов","90 000 сумов","95 000 сумов","100 000 сумов"]'::jsonb,
    1, 'medium',
    '25% chegirma = 120 000 ÷ 4 = 30 000 so‘m. Yangi narx: 120 000 − 30 000 = 90 000 so‘m.',
    'Скидка 25% = 120 000 ÷ 4 = 30 000 сумов. Новая цена: 120 000 − 30 000 = 90 000 сумов.',
    '120\,000 \times (1 - 0.25) = 90\,000',
    true
  ),
  (
    'q_live_math_pct_reverse', 'course_math_01', 'skill_math_percent',
    'Mahsulot narxi avval 20% ga oshirilib, so‘ng yangi narxdan 20% chegirma qilindi. Dastlabki narxga nisbatan narx qanday o‘zgardi?',
    'Цену товара сначала повысили на 20%, а затем снизили новую цену на 20%. Как изменилась цена по сравнению с исходной?',
    '["4% ga kamaydi","O‘zgarmadi","4% ga oshdi","2% ga kamaydi"]'::jsonb,
    '["Уменьшилась на 4%","Не изменилась","Увеличилась на 4%","Уменьшилась на 2%"]'::jsonb,
    0, 'hard',
    '1,2 × 0,8 = 0,96. Demak yakuniy narx dastlabkisining 96% ini tashkil etadi — 4% ga kamaydi.',
    '1,2 × 0,8 = 0,96. Итоговая цена составляет 96% от исходной — она уменьшилась на 4%.',
    '1.2 \times 0.8 = 0.96',
    true
  ),

  -- ============================================================================
  -- Module 2: Ratio, Proportion & Scale (skill_math_ratio) — 3 items
  -- ============================================================================
  (
    'q_live_math_ratio_prop', 'course_math_01', 'skill_math_ratio',
    '3 / 5 = x / 20 proporsiyadan x ni toping.',
    'Найдите x из пропорции 3 / 5 = x / 20.',
    '["9","10","12","15"]'::jsonb,
    '["9","10","12","15"]'::jsonb,
    2, 'easy',
    'Proporsiyaning asosiy xossasi: 5x = 3 × 20 = 60, demak x = 12.',
    'По основному свойству пропорции: 5x = 3 × 20 = 60, значит x = 12.',
    '\frac{3}{5} = \frac{x}{20} \Rightarrow x = 12',
    true
  ),
  (
    'q_live_math_ratio_split', 'course_math_01', 'skill_math_ratio',
    '45 ta daftar 2 : 3 nisbatda bo‘lindi. Katta qismda nechta daftar bor?',
    '45 тетрадей разделили в отношении 2 : 3. Сколько тетрадей в большей части?',
    '["18","25","27","30"]'::jsonb,
    '["18","25","27","30"]'::jsonb,
    2, 'medium',
    'Jami 2 + 3 = 5 qism. Har bir qism 45 ÷ 5 = 9 ta daftar. Katta qism: 3 × 9 = 27 ta.',
    'Всего 2 + 3 = 5 частей. Одна часть — 45 ÷ 5 = 9 тетрадей. Большая часть: 3 × 9 = 27.',
    '3 \times \frac{45}{2 + 3} = 27',
    true
  ),
  (
    'q_live_math_ratio_scale', 'course_math_01', 'skill_math_ratio',
    'Masshtabi 1 : 50 000 bo‘lgan xaritada ikki qishloq orasidagi masofa 6 sm. Haqiqiy masofa necha kilometr?',
    'На карте масштаба 1 : 50 000 расстояние между двумя сёлами равно 6 см. Чему равно реальное расстояние в километрах?',
    '["0,3 km","3 km","30 km","300 km"]'::jsonb,
    '["0,3 км","3 км","30 км","300 км"]'::jsonb,
    1, 'hard',
    '6 sm × 50 000 = 300 000 sm = 3 000 m = 3 km.',
    '6 см × 50 000 = 300 000 см = 3 000 м = 3 км.',
    '6 \times 50\,000\text{ sm} = 3\text{ km}',
    true
  ),

  -- ============================================================================
  -- Modules 2, 3, 6: Algebra (skill_math_algebra) — 3 items (existing live enriched)
  -- ============================================================================
  (
    'q_live_math_alg_distribute', 'course_math_01', 'skill_math_algebra',
    '4(2x − 3) ni qavsdan chiqaring.',
    'Раскройте скобки: 4(2x − 3).',
    '["8x − 3","8x − 12","6x − 12","8x + 12"]'::jsonb,
    '["8x − 3","8x − 12","6x − 12","8x + 12"]'::jsonb,
    1, 'easy',
    '4 ni qavsdagi har bir hadga ko‘paytiramiz.',
    'Умножаем 4 на каждый член в скобках: 4·2x − 4·3 = 8x − 12.',
    '4(2x - 3) = 8x - 12',
    true
  ),
  (
    'q_live_math_alg_square', 'course_math_01', 'skill_math_algebra',
    '(2x + 3)² yoyilmasida x ning koeffitsiyenti nechaga teng?',
    'Чему равен коэффициент при x в разложении (2x + 3)²?',
    '["4","6","9","12"]'::jsonb,
    '["4","6","9","12"]'::jsonb,
    3, 'medium',
    'O‘rta had 2 × 2x × 3 = 12x.',
    'Средний член разложения равен 2 × 2x × 3 = 12x, поэтому коэффициент равен 12.',
    '(2x + 3)^2 = 4x^2 + 12x + 9',
    true
  ),
  (
    'q_live_math_alg_difference', 'course_math_01', 'skill_math_algebra',
    '(2a + b)² − (2a − b)² ifodani soddalashtiring.',
    'Упростите выражение (2a + b)² − (2a − b)².',
    '["8ab","4ab","4a²","2b²"]'::jsonb,
    '["8ab","4ab","4a²","2b²"]'::jsonb,
    0, 'hard',
    'Bir xil kvadrat hadlari qisqaradi. 4ab − (−4ab) = 8ab.',
    'Одинаковые квадратные члены взаимно уничтожаются: 4ab − (−4ab) = 8ab.',
    '(2a + b)^2 - (2a - b)^2 = 8ab',
    true
  ),

  -- ============================================================================
  -- Module 3: Powers (skill_math_powers) — 3 items
  -- ============================================================================
  (
    'q_live_math_pow_basic', 'course_math_01', 'skill_math_powers',
    '2⁵ ning qiymati nechaga teng?',
    'Чему равно значение 2⁵?',
    '["10","16","25","32"]'::jsonb,
    '["10","16","25","32"]'::jsonb,
    3, 'easy',
    '2⁵ = 2 × 2 × 2 × 2 × 2 = 32.',
    '2⁵ = 2 × 2 × 2 × 2 × 2 = 32.',
    '2^5 = 32',
    true
  ),
  (
    'q_live_math_pow_rules', 'course_math_01', 'skill_math_powers',
    '(3⁴ · 3²) / 3³ ifodani hisoblang.',
    'Вычислите значение выражения (3⁴ · 3²) / 3³.',
    '["9","27","81","3"]'::jsonb,
    '["9","27","81","3"]'::jsonb,
    1, 'medium',
    'Bir xil asosli darajalar qoidasi: 3⁴⁺²⁻³ = 3³ = 27.',
    'По свойствам степеней с одинаковым основанием: 3⁴⁺²⁻³ = 3³ = 27.',
    '\frac{3^4 \cdot 3^2}{3^3} = 3^3 = 27',
    true
  ),
  (
    'q_live_math_pow_neg', 'course_math_01', 'skill_math_powers',
    '(2³)² · 2⁻⁴ ifodaning qiymatini toping.',
    'Найдите значение выражения (2³)² · 2⁻⁴.',
    '["4","8","1/4","2"]'::jsonb,
    '["4","8","1/4","2"]'::jsonb,
    0, 'hard',
    '(2³)² = 2⁶. Keyin 2⁶ · 2⁻⁴ = 2⁶⁻⁴ = 2² = 4.',
    '(2³)² = 2⁶. Далее 2⁶ · 2⁻⁴ = 2⁶⁻⁴ = 2² = 4.',
    '(2^3)^2 \cdot 2^{-4} = 2^2 = 4',
    true
  ),

  -- ============================================================================
  -- Module 3: Square Roots (skill_math_roots) — 3 items
  -- ============================================================================
  (
    'q_live_math_root_basic', 'course_math_01', 'skill_math_roots',
    '√81 + √16 ifodaning qiymati nechaga teng?',
    'Чему равно значение выражения √81 + √16?',
    '["13","97","12","15"]'::jsonb,
    '["13","97","12","15"]'::jsonb,
    0, 'easy',
    '√81 = 9 va √16 = 4, demak 9 + 4 = 13.',
    '√81 = 9 и √16 = 4, поэтому 9 + 4 = 13.',
    '\sqrt{81} + \sqrt{16} = 9 + 4 = 13',
    true
  ),
  (
    'q_live_math_root_simplify', 'course_math_01', 'skill_math_roots',
    '√50 ifodani ko‘paytuvchini ildiz ostidan chiqarib soddalashtiring.',
    'Упростите выражение √50, вынеся множитель из-под знака корня.',
    '["2√5","5√2","25√2","10√5"]'::jsonb,
    '["2√5","5√2","25√2","10√5"]'::jsonb,
    1, 'medium',
    '√50 = √(25 · 2) = √25 · √2 = 5√2.',
    '√50 = √(25 · 2) = √25 · √2 = 5√2.',
    '\sqrt{50} = \sqrt{25 \cdot 2} = 5\sqrt{2}',
    true
  ),
  (
    'q_live_math_root_prod', 'course_math_01', 'skill_math_roots',
    '√12 · √27 − √36 ifodani hisoblang.',
    'Вычислите выражение √12 · √27 − √36.',
    '["6","12","18","24"]'::jsonb,
    '["6","12","18","24"]'::jsonb,
    1, 'hard',
    '√12 · √27 = √324 = 18 va √36 = 6, demak 18 − 6 = 12.',
    '√12 · √27 = √324 = 18 и √36 = 6, поэтому 18 − 6 = 12.',
    '\sqrt{12}\cdot\sqrt{27} - \sqrt{36} = 18 - 6 = 12',
    true
  ),

  -- ============================================================================
  -- Modules 4 & 5: Equations & Quadratics (skill_math_equations) — 3 items (existing live enriched)
  -- ============================================================================
  (
    'q_live_math_eq_balance', 'course_math_01', 'skill_math_equations',
    '5x − 4 = 21 tenglamani yeching.',
    'Решите уравнение 5x − 4 = 21.',
    '["4","6","5","25"]'::jsonb,
    '["4","6","5","25"]'::jsonb,
    2, 'easy',
    'Ikki tomonga 4 qo‘shib, 25 ni 5 ga bo‘lamiz.',
    'Прибавим 4 к обеим частям: 5x = 25, откуда x = 5.',
    '5x - 4 = 21 \Rightarrow x = 5',
    true
  ),
  (
    'q_live_math_eq_fraction', 'course_math_01', 'skill_math_equations',
    '(x + 2) / 3 = 4 bo‘lsa, x nechaga teng?',
    'Если (x + 2) / 3 = 4, чему равно x?',
    '["6","10","12","14"]'::jsonb,
    '["6","10","12","14"]'::jsonb,
    1, 'medium',
    'Ikki tomonni 3 ga ko‘paytiramiz. x + 2 = 12, demak x = 10.',
    'Умножим обе части на 3: x + 2 = 12, значит x = 10.',
    '\frac{x + 2}{3} = 4 \Rightarrow x = 10',
    true
  ),
  (
    'q_live_math_eq_roots', 'course_math_01', 'skill_math_equations',
    'x² − 7x + 10 = 0 tenglamaning ildizlari qaysi?',
    'Какие корни имеет уравнение x² − 7x + 10 = 0?',
    '["−2 va −5","−2 va 5","1 va 10","2 va 5"]'::jsonb,
    '["−2 и −5","−2 и 5","1 и 10","2 и 5"]'::jsonb,
    3, 'hard',
    '(x − 2)(x − 5) = 0 ko‘rinishidan ildizlar 2 va 5.',
    'Из разложения (x − 2)(x − 5) = 0 получаем корни 2 и 5.',
    'x^2 - 7x + 10 = (x - 2)(x - 5) = 0',
    true
  ),

  -- ============================================================================
  -- Modules 4, 5 & 11: Functions (skill_math_functions) — 3 items (existing live enriched)
  -- ============================================================================
  (
    'q_live_math_func_value', 'course_math_01', 'skill_math_functions',
    'g(x) = 3x − 2 bo‘lsa, g(4) nechaga teng?',
    'Если g(x) = 3x − 2, чему равно g(4)?',
    '["10","6","12","14"]'::jsonb,
    '["10","6","12","14"]'::jsonb,
    0, 'easy',
    '3 × 4 − 2 = 10.',
    'Подставим x = 4: 3 × 4 − 2 = 10.',
    'g(4) = 3(4) - 2 = 10',
    true
  ),
  (
    'q_live_math_func_compose', 'course_math_01', 'skill_math_functions',
    'f(x) = 2x + 1 bo‘lsa, f(f(2)) ni toping.',
    'Если f(x) = 2x + 1, найдите f(f(2)).',
    '["5","9","11","13"]'::jsonb,
    '["5","9","11","13"]'::jsonb,
    2, 'medium',
    'Avval f(2) = 5. So‘ng f(5) = 11.',
    'Сначала f(2) = 5, затем f(5) = 2·5 + 1 = 11.',
    'f(f(2)) = f(5) = 11',
    true
  ),
  (
    'q_live_math_func_change', 'course_math_01', 'skill_math_functions',
    'f(x) = x² + 2x bo‘lsa, f(a + 1) − f(a) nimaga teng?',
    'Если f(x) = x² + 2x, чему равно f(a + 1) − f(a)?',
    '["2a + 1","2a + 3","a² + 1","2a² + 3"]'::jsonb,
    '["2a + 1","2a + 3","a² + 1","2a² + 3"]'::jsonb,
    1, 'hard',
    'f(a + 1) = a² + 4a + 3. Undan a² + 2a ni ayiring.',
    'f(a + 1) = a² + 4a + 3. Вычтем a² + 2a и получим 2a + 3.',
    'f(a+1) - f(a) = 2a + 3',
    true
  ),

  -- ============================================================================
  -- Modules 4 & 10: Graphs & Analytic Geometry (skill_math_graphs) — 3 items (existing live enriched)
  -- ============================================================================
  (
    'q_live_math_graph_intercept', 'course_math_01', 'skill_math_graphs',
    'y = 2x − 1 grafigi y o‘qini qaysi nuqtada kesadi?',
    'В какой точке график y = 2x − 1 пересекает ось y?',
    '["(2, 0)","(−1, 0)","(0, 2)","(0, −1)"]'::jsonb,
    '["(2, 0)","(−1, 0)","(0, 2)","(0, −1)"]'::jsonb,
    3, 'easy',
    'y o‘qidagi nuqtalarda x = 0. y = −1.',
    'На оси y координата x = 0, поэтому y = −1, точка (0, −1).',
    'y(0) = 2(0) - 1 = -1',
    true
  ),
  (
    'q_live_math_graph_slope', 'course_math_01', 'skill_math_graphs',
    '(−2, 4) va (2, −4) nuqtalardan o‘tuvchi chiziqning qiyaligi qanday?',
    'Чему равен угловой коэффициент прямой, проходящей через точки (−2, 4) и (2, −4)?',
    '["−2","2","−4","0"]'::jsonb,
    '["−2","2","−4","0"]'::jsonb,
    0, 'medium',
    'y ning o‘zgarishi −8, x ning o‘zgarishi 4. Qiyalik −8 / 4 = −2.',
    'Изменение y равно −8, изменение x равно 4. Угловой коэффициент: −8 / 4 = −2.',
    'k = \frac{-4 - 4}{2 - (-2)} = -2',
    true
  ),
  (
    'q_live_math_graph_cross', 'course_math_01', 'skill_math_graphs',
    'y = 3x − 2 va y = −x + 6 chiziqlari qayerda kesishadi?',
    'В какой точке пересекаются прямые y = 3x − 2 и y = −x + 6?',
    '["(4, 2)","(2, 4)","(1, 5)","(3, 7)"]'::jsonb,
    '["(4, 2)","(2, 4)","(1, 5)","(3, 7)"]'::jsonb,
    1, 'hard',
    '3x − 2 = −x + 6 dan x = 2, y = 4.',
    'Из 3x − 2 = −x + 6 получаем 4x = 8, x = 2 и y = 4.',
    '3x - 2 = -x + 6 \Rightarrow (2, 4)',
    true
  ),

  -- ============================================================================
  -- Module 6: Probability, Combinatorics & Statistics (skill_math_probability) — 3 items
  -- ============================================================================
  (
    'q_live_math_prob_classic', 'course_math_01', 'skill_math_probability',
    'Oddiy 6 qirrali o‘yin kubi bir marta tashlandi. Juft son tushish ehtimoli nechaga teng?',
    'Обычный 6-гранный игральный кубик бросили один раз. Какова вероятность выпадения чётного числа?',
    '["1/6","1/3","1/2","2/3"]'::jsonb,
    '["1/6","1/3","1/2","2/3"]'::jsonb,
    2, 'easy',
    '6 ta natijadan 3 tasi juft (2, 4, 6), demak ehtimol 3/6 = 1/2.',
    'Из 6 равновозможных исходов чётных три (2, 4, 6), поэтому вероятность равна 3/6 = 1/2.',
    'P = \frac{3}{6} = \frac{1}{2}',
    true
  ),
  (
    'q_live_math_prob_stats', 'course_math_01', 'skill_math_probability',
    '4, 7, 9, 10, 15 sonlar qatorining o‘rta arifmetigi va medianasini toping.',
    'Найдите среднее арифметическое и медиану ряда чисел 4, 7, 9, 10, 15.',
    '["O‘rtacha 9; mediana 9","O‘rtacha 9; mediana 10","O‘rtacha 8; mediana 9","O‘rtacha 10; mediana 9"]'::jsonb,
    '["Среднее 9; медиана 9","Среднее 9; медиана 10","Среднее 8; медиана 9","Среднее 10; медиана 9"]'::jsonb,
    0, 'medium',
    'Yig‘indi 4 + 7 + 9 + 10 + 15 = 45, o‘rtacha 45 ÷ 5 = 9. Tartiblangan qatorning o‘rtadagi soni ham 9.',
    'Сумма равна 45, среднее 45 ÷ 5 = 9. Центральное число упорядоченного ряда также равно 9.',
    '\bar{x} = \frac{45}{5} = 9,\quad \text{Me} = 9',
    true
  ),
  (
    'q_live_math_prob_comb', 'course_math_01', 'skill_math_probability',
    '5 nafar o‘quvchidan 2 kishilik navbatchilar juftligini (tartib muhim emas) necha xil usulda tanlash mumkin?',
    'Сколькими способами из 5 учеников можно выбрать пару дежурных из 2 человек (порядок не важен)?',
    '["7","10","20","25"]'::jsonb,
    '["7","10","20","25"]'::jsonb,
    1, 'hard',
    'Kombinatsiyalar soni: C(5, 2) = (5 × 4) ÷ 2 = 10.',
    'Число сочетаний: C(5, 2) = (5 × 4) ÷ 2 = 10.',
    'C_5^2 = \frac{5 \times 4}{2} = 10',
    true
  ),

  -- ============================================================================
  -- Module 7: Geometry (skill_math_geometry) — 3 items
  -- ============================================================================
  (
    'q_live_math_geo_triangle', 'course_math_01', 'skill_math_geometry',
    'Uchburchakning ikki burchagi 45° va 65° ga teng. Uchinchi burchagini toping.',
    'Два угла треугольника равны 45° и 65°. Найдите третий угол.',
    '["60°","70°","80°","110°"]'::jsonb,
    '["60°","70°","80°","110°"]'::jsonb,
    1, 'easy',
    'Uchburchak ichki burchaklari yig‘indisi 180°: 180° − (45° + 65°) = 70°.',
    'Сумма углов треугольника равна 180°: 180° − (45° + 65°) = 70°.',
    '180^\circ - (45^\circ + 65^\circ) = 70^\circ',
    true
  ),
  (
    'q_live_math_geo_pythagoras', 'course_math_01', 'skill_math_geometry',
    'To‘g‘ri burchakli uchburchakning katetlari 6 sm va 8 sm. Gipotenuzasi nechaga teng?',
    'Катеты прямоугольного треугольника равны 6 см и 8 см. Чему равна гипотенуза?',
    '["10 sm","12 sm","14 sm","48 sm"]'::jsonb,
    '["10 см","12 см","14 см","48 см"]'::jsonb,
    0, 'medium',
    'Pifagor teoremasi: c = √(6² + 8²) = √(36 + 64) = √100 = 10 sm.',
    'По теореме Пифагора: c = √(6² + 8²) = √(36 + 64) = √100 = 10 см.',
    'c = \sqrt{6^2 + 8^2} = 10',
    true
  ),
  (
    'q_live_math_geo_circle', 'course_math_01', 'skill_math_geometry',
    'Aylana uzunligi C = 12π sm ga teng. Shu doiraning yuzasini toping.',
    'Длина окружности равна C = 12π см. Найдите площадь этого круга.',
    '["12π sm²","24π sm²","36π sm²","144π sm²"]'::jsonb,
    '["12π см²","24π см²","36π см²","144π см²"]'::jsonb,
    2, 'hard',
    'C = 2πr = 12π dan radius r = 6 sm. Doira yuzasi S = πr² = 36π sm².',
    'Из C = 2πr = 12π находим r = 6 см. Площадь круга S = πr² = 36π см².',
    '2\pi r = 12\pi \Rightarrow r = 6,\quad S = \pi r^2 = 36\pi',
    true
  ),

  -- ============================================================================
  -- Modules 8 & 9: Trigonometry (skill_math_trigonometry) — 3 items
  -- ============================================================================
  (
    'q_live_math_trig_special', 'course_math_01', 'skill_math_trigonometry',
    'sin 30° + cos 60° ifodaning aniq qiymati nechaga teng?',
    'Чему равно точное значение выражения sin 30° + cos 60°?',
    '["1/2","√3/2","1","√2"]'::jsonb,
    '["1/2","√3/2","1","√2"]'::jsonb,
    2, 'easy',
    'sin 30° = 1/2 va cos 60° = 1/2, demak 1/2 + 1/2 = 1.',
    'sin 30° = 1/2 и cos 60° = 1/2, следовательно 1/2 + 1/2 = 1.',
    '\sin 30^\circ + \cos 60^\circ = \frac{1}{2} + \frac{1}{2} = 1',
    true
  ),
  (
    'q_live_math_trig_identity', 'course_math_01', 'skill_math_trigonometry',
    'O‘tkir α burchak uchun sin α = 3/5 bo‘lsa, cos α nechaga teng?',
    'Для острого угла α известно, что sin α = 3/5. Чему равен cos α?',
    '["2/5","4/5","3/4","5/4"]'::jsonb,
    '["2/5","4/5","3/4","5/4"]'::jsonb,
    1, 'medium',
    'sin²α + cos²α = 1 ayniyatdan: cos α = √(1 − 9/25) = √(16/25) = 4/5.',
    'Из основного тождества sin²α + cos²α = 1: cos α = √(1 − 9/25) = 4/5.',
    '\cos\alpha = \sqrt{1 - \left(\frac{3}{5}\right)^2} = \frac{4}{5}',
    true
  ),
  (
    'q_live_math_trig_double', 'course_math_01', 'skill_math_trigonometry',
    'sin α = 3/5 va cos α = 4/5 bo‘lsa, sin 2α ning qiymatini toping.',
    'Если sin α = 3/5 и cos α = 4/5, найдите значение sin 2α.',
    '["6/5","12/25","24/25","7/25"]'::jsonb,
    '["6/5","12/25","24/25","7/25"]'::jsonb,
    2, 'hard',
    'Ikkilangan burchak formulasi: sin 2α = 2 sin α cos α = 2 · (3/5) · (4/5) = 24/25.',
    'По формуле двойного угла: sin 2α = 2 sin α cos α = 2 · (3/5) · (4/5) = 24/25.',
    '\sin 2\alpha = 2\sin\alpha\cos\alpha = \frac{24}{25}',
    true
  ),

  -- ============================================================================
  -- Module 12: Calculus / Mathematical Analysis (skill_math_analysis) — 3 items
  -- ============================================================================
  (
    'q_live_math_calc_deriv', 'course_math_01', 'skill_math_analysis',
    'f(x) = x³ − 4x + 7 funksiyaning hosilasi f′(x) ni toping.',
    'Найдите производную f′(x) функции f(x) = x³ − 4x + 7.',
    '["3x² − 4","3x² − 4x","x² − 4","3x² + 7"]'::jsonb,
    '["3x² − 4","3x² − 4x","x² − 4","3x² + 7"]'::jsonb,
    0, 'easy',
    'Quvvat qoidasi bo‘yicha (x³)′ = 3x², (−4x)′ = −4 va (7)′ = 0, demak f′(x) = 3x² − 4.',
    'По степенному правилу (x³)′ = 3x², (−4x)′ = −4 и (7)′ = 0, откуда f′(x) = 3x² − 4.',
    'f''(x) = (x^3 - 4x + 7)'' = 3x^2 - 4',
    true
  ),
  (
    'q_live_math_calc_extrema', 'course_math_01', 'skill_math_analysis',
    'f(x) = x² − 6x + 5 funksiyaning kritik nuqtasi (f′(x) = 0) qaysi?',
    'Чему равна критическая точка (f′(x) = 0) функции f(x) = x² − 6x + 5?',
    '["x = −3","x = 2","x = 3","x = 6"]'::jsonb,
    '["x = −3","x = 2","x = 3","x = 6"]'::jsonb,
    2, 'medium',
    'f′(x) = 2x − 6. 2x − 6 = 0 tenglamadan x = 3 topiladi.',
    'f′(x) = 2x − 6. Из уравнения 2x − 6 = 0 находим x = 3.',
    'f''(x) = 2x - 6 = 0 \Rightarrow x = 3',
    true
  ),
  (
    'q_live_math_calc_integral', 'course_math_01', 'skill_math_analysis',
    '∫₀² 3x² dx aniq integralning qiymatini hisoblang.',
    'Вычислите значение определённого интеграла ∫₀² 3x² dx.',
    '["4","6","8","12"]'::jsonb,
    '["4","6","8","12"]'::jsonb,
    2, 'hard',
    '3x² ning antiderivativi x³. Nyuton–Leybnits formulasi: [x³]₀² = 2³ − 0³ = 8.',
    'Первообразная для 3x² равна x³. По формуле Ньютона — Лейбница: [x³]₀² = 2³ − 0³ = 8.',
    '\int_0^2 3x^2\,dx = \left[x^3\right]_0^2 = 8',
    true
  )
ON CONFLICT (id) DO UPDATE SET
  skill_id = EXCLUDED.skill_id,
  text = EXCLUDED.text,
  text_ru = EXCLUDED.text_ru,
  options = EXCLUDED.options,
  options_ru = EXCLUDED.options_ru,
  correct_index = EXCLUDED.correct_index,
  difficulty = EXCLUDED.difficulty,
  explanation = EXCLUDED.explanation,
  explanation_ru = EXCLUDED.explanation_ru,
  formula_latex = EXCLUDED.formula_latex,
  is_placement = true
WHERE public.questions.course_id = 'course_math_01';

-- Open bilimyol_private.placement_question_bank to the full 16-skill, 12-module math placement bank
-- while keeping legacy demo question IDs excluded.
CREATE OR REPLACE VIEW bilimyol_private.placement_question_bank AS
SELECT q.* FROM public.questions q
WHERE q.is_placement AND NOT EXISTS (
  SELECT 1 FROM bilimyol_private.demo_placement_question_ids demo WHERE demo.question_id = q.id
);
REVOKE ALL ON bilimyol_private.placement_question_bank FROM PUBLIC, anon, authenticated;

-- Integrity guard: verify all 16 active course_math_01 skills (covering all 12 published math modules)
-- have easy/medium/hard items with valid bilingual text, options, explanations, and answer bounds.
DO $$
DECLARE
  v_bank_count INT;
  v_skill_count INT;
  v_missing_skills INT;
  v_bad_rows INT;
BEGIN
  SELECT count(*), count(DISTINCT skill_id)
  INTO v_bank_count, v_skill_count
  FROM bilimyol_private.placement_question_bank
  WHERE course_id = 'course_math_01';

  SELECT count(*)
  INTO v_missing_skills
  FROM public.skills s
  WHERE s.course_id = 'course_math_01'
    AND NOT EXISTS (
      SELECT 1
      FROM bilimyol_private.placement_question_bank b
      WHERE b.course_id = 'course_math_01'
        AND b.skill_id = s.id
        AND b.difficulty IN ('easy', 'medium', 'hard')
      GROUP BY b.skill_id
      HAVING count(DISTINCT b.difficulty) = 3
    );

  SELECT count(*)
  INTO v_bad_rows
  FROM bilimyol_private.placement_question_bank b
  WHERE b.course_id = 'course_math_01'
    AND (
      NULLIF(TRIM(b.text), '') IS NULL
      OR NULLIF(TRIM(b.text_ru), '') IS NULL
      OR NULLIF(TRIM(b.explanation), '') IS NULL
      OR NULLIF(TRIM(b.explanation_ru), '') IS NULL
      OR jsonb_typeof(b.options) <> 'array'
      OR jsonb_typeof(b.options_ru) <> 'array'
      OR jsonb_array_length(b.options) < 3
      OR jsonb_array_length(b.options_ru) <> jsonb_array_length(b.options)
      OR b.correct_index < 0
      OR b.correct_index >= jsonb_array_length(b.options)
    );

  IF v_bank_count < 48 OR v_skill_count < 16 OR v_missing_skills > 0 OR v_bad_rows > 0 THEN
    RAISE EXCEPTION
      'Math placement bank verification failed: count=%, skills=%, missing_skills=%, bad_rows=%',
      v_bank_count, v_skill_count, v_missing_skills, v_bad_rows;
  END IF;
END;
$$;

NOTIFY pgrst, 'reload schema';

COMMIT;
