# BilimYo‘l Smart Edu — Universal Savol Variantlari Qamrov Hisoboti

**Sana:** 2026-12-22  
**Manba:** Staging Supabase (`ncidqtwzykziwcgbeyaw`, `public.lessons` + `public.questions` + `20261222700000`..`700700` migratsiyalari) va lokal `content/variants/` (`22` generator turi, `34` parametrik xarita, `108` ta tasdiqlangan ikki tilli amaliyot banki savoli).

---

## 1. Fanlar kesimida halol qamrov jadvali (6 ta nashr qilingan kurs — 0 `at_risk`)

Quyidagi jadval Staging bazasidagi real nashr qilingan qadam savollari (`lessons.steps[].interactiveQuestion`) bo‘yicha 1-bosqich (Parametrik) va 2-bosqich (Pog‘onali Havza + 108 ta kuratsiya banki, Ranks 1–10) qamrovini **hatto AI kalitisiz (oflayn/demo)** holatda ko‘rsatadi:

| Kurs (`course_id`) | Jami qadam savollari | O‘z-o‘zini baholash (`not_needed`) | 1-bosqich: Parametrik (`question-templates.json`) | 2-bosqich: Pog‘onali Havza + Bank (`Ranks 1–10`) | 3-bosqich: AI (`yolchi-tutor`, Production faol) | AIsiz tugash xavfi (`at_risk_without_ai`) |
|---|---:|---:|---:|---:|---:|---:|
| `course_math_01` | 395 | 0 | 20 *(17 Staging+lokal, 3 faqat SEED)* | **395 / 395** *(+64 tasdiqlangan bank savoli)* | 0 *(Matematikada AI taqiqlangan)* | **0** |
| `course_physics_01` | 316 | 0 | 14 *(14/14 Staging+lokal)* | **316 / 316** | 316 *(tanlov savollari)* | **0** |
| `course_eng_01` | 115 | 16 | 0 | **99 / 99** *(100% baholanadigan)* | 64 *(tanlov savollari)* | **0** |
| `course_computer_literacy_01` | 315 | 0 | 0 | **315 / 315** *(+44 tasdiqlangan bank savoli)* | 315 *(tanlov savollari)* | **0** |
| `course_logic` | 24 | 0 | 0 | **24 / 24** | 24 *(tanlov savollari)* | **0** |
| `course_turkish_01` | 1 944 | 192 | 0 | **1 752 / 1 752** *(100% baholanadigan)* | 1 439 *(tanlov savollari)* | **0** |
| **JAMI** | **3 109** | **208** | **34** | **2 901 / 2 901 (100%)** | **2 158** | **0** |

> **Muhim izohlar:**
> - **Kimyo, biologiya, tarix, geografiya va `course_it`:** platformada hozircha nashr qilingan darslar mavjud emas. Variant motori fan nomiga bog‘lanmagan (universal) bo‘lib, informatika (kod I/O), tarix va geografiya uchun fixture kataloglar bilan avtomatlashtirilgan testlarda (`T4`, `T5`) tasdiqlangan.
> - **Havza variantlari javob tartibini aralashtirish (`pool_shuffled`):** 2-bosqichdagi barcha standart `multiple_choice` havza va bank savollarida javob variantlari deterministik Park–Miller Fisher–Yates algoritmi bilan aralashtiriladi (`qv_ps_*`), to‘g‘ri javob joylashuvi oldingi urinishdagi `correct_position` dan farqli bo‘lishi kafolatlanadi. Pozitsiyaga bog‘liq variantlar (`"A va B"`, `"Yuqoridagilarning barchasi"`, `"Hech biri"` va h.k.) avtomatik himoya filtri bilan asl tartibida saqlanadi.
> - **Pog‘onali havza ustuvorligi (`Ranks 1–10`):**
>   - `Ranks 1–4`: bir xil sub-ko‘nikma + qiyinchilik + rejim oilasi + CEFR (joriy dars reinf/alt → modul → mavzu → bank);
>   - `Ranks 5–6`: bir xil sub-ko‘nikma + rejim oilasi, qo‘shni qiyinchilik (`±1`) va bo‘sh CEFR banki;
>   - `Ranks 7–9`: bir xil sub-ko‘nikma, matn/moslash/tartiblash savollari uchun kuratsiya qilingan muqobil rejim;
>   - `Rank 10`: integratsiyalashgan Ingliz tili darslarida bir xil `graded_skill` (`lesson.skill_id`) va bir xil CEFR bo‘yicha zaxira nomzod.
> - **AI bosqichi (3-bosqich):** Production Supabase (`jlqbenwojcgbloamfyis`) muhitida `AI_API_KEY`, `GEMINI_API_KEY` va `OPENCODE_API_KEY` sozlangan bo‘lib, `yolchi-tutor` nomatematik tanlov savollarida havza tugagach ko‘r-ko‘rona ikki bosqichli tekshiruv bilan yangi AI variant yaratadi.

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

## 3. Tasdiqlangan ikki tilli amaliyot banki (`content/variants/curated-variant-bank.json`)

- **108 ta mustaqil tekshirilgan ikki tilli (UZ + RU) savol** (`20261222700500_question_variant_bank_seed.sql`, `curatedBank.ts`, `variant_bank_data.dart`):
  - **64 ta Matematika bank savoli** — barcha 16 ta ko‘nikma uchun 4 tadan (`easy`, `medium`, `medium`, `hard`).
  - **44 ta Kompyuter savodxonligi bank savoli** — barcha 11 ta ko‘nikma (`skill_computer_00`..`10`) uchun 4 tadan (`easy`, `medium`, `medium`, `hard`).
- Barcha 108 savol pozitsion havolasiz (`shuffle-safe`), to‘g‘ri javob indekslari qat’iy muvozanatlangan (`27/27/27/27 = 25%`).

---

## 4. Mustahkamlash oynasi (`ReinforcementModal` / `ReinforcementSheet` — `reinf_*`)

`20261222700400_question_variant_reinforcement_and_pool_shuffle.sql` va `20261222700600_math_reinforcement_can_open_gate.sql` migratsiyalari orqali mustahkamlash tugunlari (`reinf_*`) endi to‘liq dinamik variant oqimini qo‘llab-quvvatlaydi:
- `resolve_variant_base`, `issue_question_variant`, `get_lesson_variant_state` va `can_open_math_lesson` `public.complete_reinforcement` bilan bir xil egalik va prerequisite qoidalari asosida `reinf_*` kontekstini tanib oladi.
- Noto‘g‘ri javobdan keyin Web (`ReinforcementModal.tsx`) va Flutter (`ReinforcementSheet`) eski variantlarni qulflaydi, Yo‘lchi eslatmasi va «Yangi misol bilan qayta urinish» tugmasini chiqaradi, qayta ochilganda faol variantni tiklaydi.
- Variant to‘g‘ri yechilganda `credit_variant_attempt` triggeri bazaviy savolga baho o‘tkazadi va `public.complete_reinforcement` serverda muvaffaqiyatli tasdiqlanadi.
