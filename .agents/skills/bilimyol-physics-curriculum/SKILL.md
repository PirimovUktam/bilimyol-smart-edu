---
name: bilimyol-physics-curriculum
description: Use when designing, authoring, expanding, or reviewing BilimYo‘l Physics modules, lessons, formulas, flashcards, worked examples, or Milliy Sertifikat A+ assessments for course_physics_01 across Web, Flutter, and Supabase.
---

# BilimYo‘l Physics Curriculum & Methodology (`course_physics_01`)

## 1. Original 8-Stage Pedagogical Methodology

Every Physics lesson in `course_physics_01` follows BilimYo‘l's unified inquiry arc:

**`PHENOMENON → PREDICT → EXPERIMENT → VISUALIZE → UNDERSTAND → MATHEMATIZE → PRACTICE → MASTER`**

Never teach physics as rote formula memorization. Every law and equation must emerge from observable physical reality, controlled experimentation, multiple linked representations (verbal, schematic/vector, graphical, mathematical), and rigorous dimensional verification.

## 2. Non-Negotiable Course Isolation Boundaries

- **Course ID**: `course_physics_01` (`Fizika` / `Физика`).
- **Zero Cross-Course Contamination**: Never mutate or reuse `course_math_01` (`usesMathMastery`, `get_math_progression`, `can_open_math_lesson`), `course_eng_01` (CEFR placement), `course_computer_literacy_01`, or `course_logic`.
- **Alphabet & LaTeX Protection**: Keep `course_physics_01` exempt from `updatedUzbekSpelling` in `uzbekAlphabet.ts` and `uzbek_alphabet.dart` so standard Uzbek Latin (`o‘`, `g‘`, `sh`, `ch`), KaTeX macros (`$...$`, `$$...$$`), SI symbols, and international scientific terms (`Kirchhoff`, `Archimedes`, `Charge`) remain intact.
- **Canonical Parity**: Author canonical JSON modules under `content/physics/` (`m01.json`..`m08.json`, `assessments.json`, `placement.json`) and compile deterministically via `scripts/prepare-physics.mjs` into:
  - `content/physics/published.json`, `learner.json`, `catalog.json`, `flashcards.json`, `placement-questions.json`
  - Web datasources (`src/data/datasources/physics.ts`, `physicsCatalog.ts`, `physicsPlacement.ts`)
  - Flutter datasources (`mobile/lib/data/datasources/physics_curriculum.dart`, `physics_curriculum.g.dart`)
  - Additive PostgreSQL migration (`supabase/migrations/20261212000100_physics_education_system.sql`).
- **Provenance Privacy**: Store internal pedagogical provenance (`provenance[]`) only in `content/physics/` for audit; never render external bibliography walls or URLs in the learner UI.

## 3. Complete 0 → Milliy Sertifikat A+ Curriculum Map (8 Modules, 42 Teaching Lessons, 42 Virtual Labs)

| Module | Skill ID (`Code`) | Lessons | Domain & Active UZBMB Specification Coverage |
|---|---|---|---|
| `phys_m01` | `skill_phys_01` (`PHYS-01`) | `01_01`..`01_05` (5) | Fizika asoslari va 0-daraja matematik tayanch: SI birliklari va $10^n$ darajalari, o‘lchash va xatoliklar, formuladan noma’lumni chiqarish, proporsiya, Pifagor va to‘g‘ri burchakli uchburchak trigonometriyasi ($\sin, \cos, \tan$), vektorlar, harakat grafiklari |
| `phys_m02` | `skill_phys_02` (`PHYS-02`) | `02_01`..`02_08` (8) | Mexanika: to‘g‘ri chiziqli kinematika, erkin tushish va burchak ostida harakat, Nyuton qonunlari, ish-energiya-quvvat, impuls va to‘qnashuvlar, **aylanma harakat va statika** (kuch momenti, richag, ko‘char/ko‘chmas bloklar), **gravitatsiya va Kepler qonunlari** ($g(h)$, kosmik tezliklar $v_1, v_2$), **suyuqlik va gazlar mexanikasi** (Paskal, tutash idishlar, Arximed, Bernulli) |
| `phys_m03` | `skill_phys_03` (`PHYS-03`) | `03_01`..`03_06` (6) | Molekulyar fizika va termodinamika: MKN asosiy tenglamasi, ideal gaz va izojarayonlar, **to‘yingan/to‘yinmagan bug‘, nisbiy namlik, sirt taranglik va Jurin kapillyarligi**, **qattiq jismlar mexanik kuchlanishi, Yung moduli va issiqlikdan kengayish**, kalorimetriya va fazaviy o‘tishlar, termodinamika I–II qonunlari va Karno FIKi |
| `phys_m04` | `skill_phys_04` (`PHYS-04`) | `04_01`..`04_08` (8) | Elektr va magnitizm: Kulon qonuni va elektr maydon, potensial va kondensatorlar, qism va to‘la zanjir uchun Om qonuni, ketma-ket/parallel ulash va Joul–Lens, **tarmoqlangan zanjirlar, Kirxgofning 1–2-qoidalari va Uitston ko‘prigi**, **5 muhitda elektr toki** (metall, elektrolit va Faradey qonunlari, gaz, vakuum, $n/p$ yarimo‘tkazgich va diod), **magnit maydon yopiq induksiya chiziqlari**, Amper/Lorens kuchlari va Faradey induksiyasi, **o‘zgaruvchan elektr toki (RLC impedansi, rezonans, $\cos\varphi$) va transformatorlar** |
| `phys_m05` | `skill_phys_05` (`PHYS-05`) | `05_01`..`05_04` (4) | Tebranishlar va to‘lqinlar: matematik (shu jumladan $a$ tezlanishli liftda $g_{\text{eff}} = g \pm a$) va prujinali mayatniklar, energiya aylanishi va rezonans, mexanik hamda tovush to‘lqinlari (Dopler effekti), Tomson LC konturi va elektromagnit to‘lqinlar |
| `phys_m06` | `skill_phys_06` (`PHYS-06`) | `06_01`..`06_05` (5) | Optika: qaytish va Snell sinish qonuni, to‘la ichki qaytish, **yassi va sferik (botiq/qavariq) ko‘zgular** ($F = R/2$), **yupqa linzalar va optik asboblar** (ko‘z, lupa, mikroskop, teleskop), interferensiya, difraksiya va dispersiya, qutblanish va Malyus qonuni |
| `phys_m07` | `skill_phys_07` (`PHYS-07`) | `07_01`..`07_02` (2) | Maxsus nisbiylik nazariyasi: Eynshteyn postulatlari, Lorens faktori $\gamma$, vaqt sekinlashishi va bo‘ylama uzunlik qisqarishi, relyativistik tezliklarni qo‘shish, impuls va $E^2 = E_0^2 + (pc)^2$ |
| `phys_m08` | `skill_phys_08` (`PHYS-08`) | `08_01`..`08_04` (4) | Kvant, atom va yadro fizikasi: fotonlar, Eynshteyn fotoeffekt tenglamasi, **yorug‘lik bosimi va Kompton effekti**, de Broyl to‘lqinlari, Rezerford–Bor atom modeli, massa defekti, bog‘lanish energiyasi va radioaktiv yemirilish, **yadro reaksiyalari, $^{235}\text{U}$ zanjir reaksiyasi va yadro reaktori, termoyadro sintezi hamda zarra-antizarra annigilyatsiyasi** |

## 4. Mandatory 15-Part Lesson Standard (Mapped to 17 Visible Steps)

Every teaching lesson must visibly present all 15 required components across 17 sequential steps:
1. **Step 1 — Phenomenon, Objectives & 0-Level Prior Knowledge** (`phenomenon`, `priorKnowledge[]`, `objectives[]`)
2. **Step 2 — Scientific Diagram / Apparatus Schematic** (`physicsVisual` with SVG/Canvas physical apparatus and callouts)
3. **Step 3 — Clear & Deep Conceptual Explanation** (`explanation[]` ≥ 3 paragraphs)
4. **Step 4 — Origin, Validity Limits & Trilingual Scientific Terms** (`lawOriginAndLimits`, `terms[]` with UZ/EN/RU & SI units)
5. **Step 5 — Formulas, Quantities & SI Units** (`formula` rendered via KaTeX)
6. **Step 6 — Step-by-Step Worked Examples (≥ 2)** (`workedExamples[]`: Standard + Milliy Sertifikat A+)
7. **Step 7 — Interactive Virtual Laboratory** (`physicsLab`: hypothesis prediction, sliders, Play/Pause/Reset, real-time animation, live measurements, dynamic graph, experiment table, gated scientific conclusion)
8. **Step 8 — Graphical Analysis & Safe Practical Activity** (`graphAnalysis`, `practicalActivity` with explicit `safe_home` / `virtual_only` safety rules)
9. **Step 9 — Typical Mistakes & Alternative Conceptions** (`commonMistakes[]` ≥ 3)
10. **Step 10 — Visible Consolidation Practice (`Mustahkamlash mashqlari`)** (`interactive_question` bound to `reinforcementExercise`, plus available in remedial modal)
11. **Step 11 — Spaced-Repetition Flashcards (3 per lesson)** (`flashcards[]` integrated with `FlashcardDeck` and Roadmap SRS Hub)
12. **Steps 12–16 — 5-Tier Topic Quiz with Per-Option Scientific Explanations** (`beginner`, `intermediate`, `advanced`, `national_certificate`, `aplus_challenge`)
13. **Step 17 — Final Summary, Diagnostic Error Analysis (`Xatolar tahlili`), Milliy Sertifikat Grade Band Estimate & 80% Completion Gate** (`summary[]`, `nextStepBridge`, plus 24-question multi-domain `lesson_phys_09_01` Mock Exam with 8-module strengths/weaknesses breakdown).

## 5. Required Sub-Skills

- Use `bilimyol-physics-virtual-lab` when implementing or extending interactive simulations and SVG/Canvas physics visualizations.
- Use `bilimyol-physics-qa` (`node scripts/prepare-physics.mjs && node scripts/verify-physics-calculations.mjs`) before marking any Physics batch, migration, or UI component ready.
