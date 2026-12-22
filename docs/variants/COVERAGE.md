# BilimYo‘l Smart Edu — Universal Savol Variantlari Qamrov Hisoboti

**Sana:** 2026-12-22  
**Manba:** Staging Supabase (`ncidqtwzykziwcgbeyaw`, `public.lessons` + `public.questions`) va lokal `content/variants/question-templates.json` (`22` generator turi, `34` aniq xarita yozuvi).

---

## 1. Fanlar kesimida halol qamrov jadvali

Quyidagi jadval har bir kursdagi nashr qilingan qadam savollari (`lessons.steps[].interactiveQuestion`) bo‘yicha qaysi ta’minot darajasi (Tier) ishlashini real baza ma’lumotlari asosida ko‘rsatadi:

| Kurs (`course_id`) | Jami qadam savollari | O‘z-o‘zini baholash (`not_needed`) | 1-bosqich: Parametrik (`question-templates.json`) | 2-bosqich: Havza (`pool_eligible`) | 3-bosqich: Faqat AI (`ai_only_choice`) | Tugash xavfi (`at_risk`: havzasiz va AIsiz) |
|---|---:|---:|---:|---:|---:|---:|
| `course_math_01` | 395 | 0 | 20 *(17 Staging+lokal, 3 faqat SEED)* | 35 | 0 *(Matematikada AI taqiqlangan)* | 343 *(parametrik bilan qoplanmagan)* |
| `course_physics_01` | 316 | 0 | 14 *(14/14 Staging+lokal)* | 154 | 162 *(14 tasidan boshqa tanlov savollari)* | 0 *(AI kaliti faol bo‘lsa)* |
| `course_eng_01` | 115 | 16 | 0 | 52 | 22 | 25 *(matn/moslash/tartiblash havzasiz)* |
| `course_computer_literacy_01` | 315 | 0 | 0 | 0 | 315 | 0 *(AI kaliti faol bo‘lsa)* |
| `course_logic` | 24 | 0 | 0 | 24 | 0 | 0 |
| `course_turkish_01` | 1 944 | 192 | 0 | 1 317 | 122 | 313 *(matn/moslash/tartiblash havzasiz)* |

> **Muhim izohlar:**
> - **Kimyo, biologiya, tarix, geografiya va dasturlash (`course_it` 0 ta dars):** platformada hozircha nashr qilingan darslar mavjud emas. Variant motori fan nomiga qattiq bog‘lanmagan (universal) bo‘lib, informatika (kod I/O), tarix va geografiya uchun fixture kataloglar bilan avtomatlashtirilgan testlarda (`T4`, `T5`) tasdiqlangan.
> - **Matematika 7 ta eski pilot darsi (`ID` tafovuti):** `20261116000100_math_mastery_pilot.sql` Staging bazasidagi 7 ta eski pilot darsini (`lesson_math_starter`, `lesson_math_foundation_02`, `lesson_math_expressions_intro`, `lesson_math_equations_01`, `lesson_math_functions_01`, `lesson_math_functions_03`, `lesson_math_algebra_01`) `q_pilot_lesson_math_*` ID lar bilan yangilagan, lokal `SEED_LESSONS` (`starterLessons.ts`, `lessons.ts`) esa eski `q_lesson_math_*` / `q_demo_math_*` ID larni saqlagan. Mapping qoidasiga binoan faqat lokal katalogda mavjud va `solve(kind, baseParams)` tengligidan 100% o‘tadigan savollar xaritaga kiritildi (72 ta modul darsidagi `q_pilot_lesson_math_*` Staging, Web va Flutter o‘rtasida 1:1 mos). Staging-only 7 ta pilot dars savollari havza yoki `exhausted` bosqichiga tushadi.
> - **AI bosqichi va `exhausted` holati:** `yolchi-tutor` Edge Function’da AI provider kaliti bo‘lmagan yoki provayder javob bermagan muhitda `ai_only_choice` savollari ham xavfsiz `exhausted` holatiga o‘tadi — eski savol hech qachon yashirincha qaytarilmaydi.

---

## 2. 22 ta deterministik parametrik generator turi (`content/variants/generator-kinds.json`)

### Matematika (8 tur — 20 ta xarita yozuvi)
1. `math_add_2digit` (2 savol): `a ∈ [21,89], b ∈ [12,79] → a + b`
2. `math_sub_2digit` (2 savol): `a ∈ [41,99], b ∈ [12,39] → a − b`
3. `math_mul_table` (3 savol): `a ∈ [3,9], b ∈ [4,9] → a · b`
4. `math_div_exact` (2 savol): `b ∈ [3,9], q ∈ [3,9], a = b·q → q`
5. `math_linear_eq` (3 savol): `ax + b = c → x`
6. `math_linear_fn_value` (4 savol): `f(x) = kx + m, f(x0) → k·x0 + m` (`allowNegative: true`)
7. `math_percent_of` (3 savol): `p ∈ {10,20,25,50,75}, n = 20·k → n·p/100`
8. `math_order_of_ops` (1 savol): `a + b × c`

### Fizika (14 tur — 14 ta xarita yozuvi, Milliy Sertifikat A+ darslariga 1:1 mos)
9. `phys_distance_si_kmh` (`q_phys_01_01_02`): km/soat va daqiqadan SI metr (`s = v·t`)
10. `phys_density_si_liter` (`q_phys_01_01_04`): g/sm³ va litrdan SI massa (`m = ρ·V`)
11. `phys_uniform_accel_distance` (`q_phys_02_01_02`): tinch holatdan tekis tezlanuvchan yo‘l (`s = a·t²/2`)
12. `phys_stopping_time` (`q_phys_02_01_reinf`): tormozlanish vaqti (`t = v₀/a`)
13. `phys_free_fall_time` (`q_phys_02_02_02`): erkin tushish vaqti (`t = √(2h/g)`)
14. `phys_net_force_accel` (`q_phys_02_03_reinf`): qarama-qarshi kuchlar natijaviysidan tezlanish (`a = (F₁−F₂)/m`)
15. `phys_elevator_weight` (`q_phys_02_03_03`): pastga tezlanayotgan liftdagi vazn (`P = m(g−a)`)
16. `phys_work_delta_ke` (`q_phys_02_04_02`): kinetik energiya teoremasi (`A = m(v₂²−v₁²)/2`)
17. `phys_centripetal_accel` (`q_phys_02_06_02`): markazga intilma tezlanish (`a_n = v²/R`)
18. `phys_hydraulic_press` (`q_phys_02_08_03`): gidravlik press (`F₂ = F₁·S₂/S₁`)
19. `phys_hydrostatic_pressure` (`q_phys_02_08_reinf`): gidrostatik bosim (`p = ρgh`, kPa)
20. `phys_celsius_kelvin` (`q_phys_03_01_reinf`): Selsiydan Kelvinga (`T = t + 273 K`)
21. `phys_moles_mass` (`q_phys_03_01_02`): modda miqdori (`ν = m/M`)
22. `phys_uniform_field_voltage` (`q_phys_04_02_reinf`): bir jinsli elektr maydon kuchlanishi (`U = E·d`)

---

## 3. Reinforcement modal — keyingi ish

`ReinforcementModal` (`src/features/reinforcement/ReinforcementModal.tsx`) mustahkamlash urinishlarini `SubmitReinforcementUseCase` orqali `lesson_id = reinf_*` (tugun identifikatori) bilan saqlaydi, chunki `public.complete_reinforcement` aynan `lesson_id = p_reinforcement_node_id` bo‘yicha tekshiradi. `issue_question_variant` esa faqat `public.lessons.id` darslari bilan ishlaydi.

- **Hozirgi xavfsiz xulq:** `ReinforcementModal` noto‘g‘ri javobdan so‘ng eski savol variantlarini/kiritish maydonini darhol qulflaydi va qayta topshirishni bloklaydi; foydalanuvchi yangi variant so‘raganda server yoki demo engine `not_needed` / `exhausted` qaytarsa, modal eski savolni yashirincha qayta bermaydi, balki halol `exhausted` ogohlantirishini ko‘rsatadi.
- **Keyingi bosqich:** `complete_reinforcement` va `issue_question_variant` o‘rtasida `reinforcement_node_id` kontekstini bog‘lovchi alohida kelajak migratsiyasi bilan mustahkamlash modalida ham to‘liq dinamik variant chiqarish yoqilishi mumkin.
