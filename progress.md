# BilimYo‘l — Turk Tili O‘quv Dasturini Kengaytirish Jarayoni (`feat/turkish-curriculum-expansion`)

- **Ishchi worktree:** `D:\projects\Bilimyol-turkish-expansion`
- **Production bazaviy commit:** `47692bb` (`7` modul, `43` dars, `139` unikal core flashcard)
- **Maqsadli yakuniy hajm:** `27` modul (`7` asosiy + `20` kengaytma), `189` dars (`180` o‘quv + `6` bosqich sinovi + `3` ta 180 daqiqalik TYS mock), `7 440` ta yangi unikal lug‘at birligi (`7 579` jami), `36` ta A1–C2 placement savoli.
- **Tahririyat qoidasi:** Barcha yangi va mavjud darslar mustaqil AI QA (`aiQaStatus: "passed"`) dan o‘tkaziladi, haqiqiy inson mutaxassisi tasdiqlamaguncha `humanReviewStatus: "pending"` saqlanadi.

---

## Bajarilgan bosqichlar

### 0. Infratuzilma va A1.2 Pilot Moduli (`tr_a1_b`) — YAKUNLANDI (`3afca57`, `ef8b94c`)
- **Kontent:** `m01b_a1.json` (`lesson_tr_a1_07..14`, `8` ta 17-qadamli dars, `88` savol, `64` flashcard, `180` unikal A1 lug‘at, `0` core takrorlanish).
- **Audit va media:** 2 bosqichli mustaqil AI audit (`47` topilma tuzatildi), `96` ta masofaviy (`bundled: false`) MP3 audio sintez qilindi va tasdiqlandi.
- **QA:** Barcha `16/16` QA darvozalari, Web (`typecheck`, `lint`, `vitest 563/563`, `build`), Playwright 4-viewport va Flutter (`analyze 0`, `test +588`) to‘liq o‘tdi.

### 1. Staging Bazasini Tekshirish (`ncidqtwzykziwcgbeyaw`) — YAKUNLANDI
- **Qo‘llangan migratsiyalar (faqat Staging; Production `jlqbenwojcgbloamfyis` ga tegilmadi):**
  - `20261220100000_turkish_expansion_rpcs.sql`
  - `20261220100100_turkish_expansion_part1.sql`
  - `20261220100101_turkish_expansion_part2.sql`
- **Yaxlitlik natijalari:** `course_turkish_01` → `51` ta faol dars (`43 → 51`), `51` ta faol `roadmap_nodes`, `18` ta placement savoli, `8/8` pilot darslarida `17` qadam va `180` ta `turkishVocabBank` birligi; `node_tr_a1_07` talabi `["node_tr_a1_06"]`, `node_tr_a1_99` talabi `["node_tr_a1_14"]`.
- **RLS va Xavfsizlik:** Barcha 8 ta asosiy jadvalda `rowsecurity = true`; `get_advisors(security)` qo‘llashdan oldin va keyin mutlaqo bir xil (`0` ta yangi ogohlantirish/xato).
- **Javob kalitlari xavfsizligi:** `authenticated` roli bilan `public.learner_lessons` dan barcha `51` ta dars tekshirildi — `0` ta javob kaliti (`correctIndex`, `acceptedAnswers`, `mistakeFeedbackByOption`) yoki `provenance` sizishi aniqlandi.
- **RPC sinovlari (qaytarilgan tranzaksiya ichida):**
  - `submit_answer_attempt`: `q_tr_a1_07_write_free` (`minWords: 30`) — qisqa matn `false`, uzun matn `true`; `q_tr_a1_14_write_free` (`minWords: 45`) — `34` so‘z `false`, `53` so‘z `true`.
  - `complete_lesson`: `lesson_tr_a1_07` `a1_06` yakunlanmaguncha `42501` bilan to‘sildi va shart bajarilgach o‘tdi; `lesson_tr_a1_99` `a1_14` yakunlanmaguncha `42501` bilan to‘sildi va shart bajarilgach o‘tdi; `lesson_tr_c2_01` placement bypass va `turkish_content ? 'tysExam'` umumlashgan sharti tasdiqlandi.
- **Rollback va Daxlsizlik:** Qaytarilgan tranzaksiya ichida `8` ta pilot dars va tugunni o‘chirib `node_tr_a1_99` ni `["node_tr_a1_06"]` ga qaytarish aniq `43` dars / `43` tugunga qaytishini isbotladi. Boshqa fanlar (`course_eng_01`, `course_it`, `course_logic`, `course_math_01`) hamda foydalanuvchi jadvallari (`profiles: 2`, `lesson_progress: 2`, `answer_attempts: 30`, `placement_attempts: 1`) 100% o‘zgarmadi.

### 2. Web Lazy Loading va Code Splitting — YAKUNLANDI
- `scripts/prepare-turkish.mjs` har kompilyatsiyada yengil `roadmap-index.json`, `question-index.json`, modul/checkpoint/TYS-mock kesimidagi `content/turkish/chunks/module_*.json` va CEFR darajasi bo‘yicha `content/turkish/chunks/flashcards_<LEVEL>.json` fayllarini chiqaradi.
- `src/data/datasources/turkishLazy.ts` (`import.meta.glob`) yaratildi; `InMemoryLessonRepository.ts`, `InMemoryLearnerRepository.ts` va `RoadmapView.tsx` monolit importlardan tozalandi.
- **Natija (`vite build` 3.69s):** Monolit `693.96 KiB` gzip `turkish-*.js` butunlay yo‘qoldi; `roadmap-index` `15.42 KiB` gzip, `flashcards_A1` `14.33 KiB` gzip (`A2`–`C2` `4–8 KiB` gzip), har bir modul alohida kichik chunkda yuklanadi.
- **Testlar:** `npm run typecheck`, `oxlint`, `vitest` (`81/81` fayl · `566/566` test, jumladan `TurkishLazyLoading.test.ts`), `16/16` QA darvozalari muvaffaqiyatli o‘tdi.

### 3. Batch 1 — A1–A2 Kengaytmasi (`tr_a1_c`, `tr_a2_b`, `tr_a2_c`) — YAKUNLANDI
- **Commitlar:** `1cef369` (`tr_a1_c`: 8 dars, 220 lug‘at), `89829f3` (`tr_a2_b`: 8 dars, 240 lug‘at), `798e9bd` (`tr_a2_c`: 8 dars, 260 lug‘at).
- **Joriy jami ko‘rsatkichlar:** `11` modul (`7` core + `4` kengaytma), `75` dars (`68` o‘quv + `7` sinov), `745` noyob savol (`141` rich), `400` flashcard, `900` yangi unikal kengaytma lug‘ati (`+ 139` core = `1 039`, `0` dublikat), `689` media fayl (`305` bundled + `384` masofaviy MP3), `75/75` `humanReviewStatus: "pending"` (`totalAiFindingsFixed: 451`).
- **Barqarorlik yaxshilanishi:** `prepare-turkish-media.mjs` ichidagi `synthesizeClip()` ga 5 urinishli eksponensial qayta urinish (retry) va 60s timeout qo‘shildi.
- **Batch 1 Yakuniy QA:** `16/16` QA darvozasi, Web (`typecheck`, `oxlint`, `vitest 81/81 · 566/566`, `vite build 4.58s`) va Flutter (`flutter analyze --no-pub` 0 xato, `flutter test --no-pub` `+588 ~2`) 100% muvaffaqiyatli o‘tdi.

### 4. Batch 2 — B1–B2 Kengaytmasi (`tr_b1_b`, `tr_b1_c`, `tr_b1_d`, `tr_b2_b`, `tr_b2_c`, `tr_b2_d`) — YAKUNLANDI
- **Commitlar:**
  - B1: `c2d9dcb` (`tr_b1_b`: 8 dars, 280 lug‘at), `74a68cc` (`tr_b1_c`: 8 dars, 320 lug‘at), `b9c5d60` (`tr_b1_d`: 6 dars, 350 lug‘at).
  - B2: `264ca35` (`tr_b2_b`: 8 dars, 320 lug‘at), `6941419` (`tr_b2_c`: 8 dars, 380 lug‘at), `1218e64` (`tr_b2_d`: 6 dars, 350 lug‘at).
- **Joriy jami ko‘rsatkichlar:** `17` modul (`7` core + `10` kengaytma), `119` dars (`112` o‘quv + `7` sinov), `1 229` noyob savol (`273` rich), `752` flashcard, `2 900` yangi unikal kengaytma lug‘ati (`+ 139` core = `3 039`, `0` dublikat), `1 219` media fayl (`307` bundled + `912` masofaviy MP3), `5` Dart part, `21` expansion SQL batch, `119/119` `humanReviewStatus: "pending"` (`totalAiFindingsFixed: 737`).
- **Batch 2 Yakuniy QA:** `16/16` QA darvozasi, Web (`typecheck`, `oxlint`, `vitest 81/81 · 566/566`, `vite build 6.40s`, `roadmap-index` `45.95 kB` gzip) va Flutter (`flutter analyze --no-pub` 0 xato, `flutter test --no-pub` `+588 ~2`) 100% muvaffaqiyatli o‘tdi.

### 5. Batch 3 — C1–C2 Kengaytmasi (`tr_c1_b..tr_c1_e`, `tr_c2_b..tr_c2_e`) — YAKUNLANDI
- **Commitlar:**
  - C1: `5672b57` (`tr_c1_b`: 8 dars, 400 lug‘at), `53d849a` (`tr_c1_c`: 8 dars, 450 lug‘at), `23d537e` (`tr_c1_d`: 8 dars, 450 lug‘at), `3cb4bed` (`tr_c1_e`: 6 dars, 500 lug‘at).
  - C2: `8c03d45` (`tr_c2_b`: 8 dars, 500 lug‘at), `cb49943` (`tr_c2_c`: 8 dars, 600 lug‘at), `f044dd1` (`tr_c2_d`: 8 dars, 600 lug‘at), `855dcfc` (`tr_c2_e`: 6 dars, 800 lug‘at).
- **Joriy jami ko‘rsatkichlar:** `25` modul (`7` core + `18` kengaytma), `179` dars (`172` o‘quv + `7` sinov), `1 889` noyob savol (`453` rich), `1 232` flashcard, `7 200` yangi unikal kengaytma lug‘ati (`+ 139` core = `7 339`, `0` dublikat), `1 939` media fayl (`307` bundled + `1 632` masofaviy MP3), `10` Dart part, `54` expansion SQL batch, `179/179` `humanReviewStatus: "pending"` (`totalAiFindingsFixed: 1 040`).
- **Batch 3 Yakuniy QA:** `16/16` QA darvozasi, Web (`typecheck`, `oxlint`, `vitest 81/81 · 566/566`, `vite build 15.51s`, `roadmap-index` `81.70 kB` gzip) va Flutter (`flutter analyze --no-pub` 0 xato, `flutter test --no-pub` barcha testlar o‘tdi) 100% muvaffaqiyatli tasdiqlandi.

### 6. Batch 4 — TYS Mock #2/#3, 36-Savollik A1–C2 Placement va Produktiv Bosqich Nazorati — YAKUNLANDI
- **Commitlar:**
  - `f41264a`: `tr_tys_b` (`4` strategiya darsi + `lesson_tr_tys_mock_02` 180 daqiqalik 2-TYS mock, `120` unikal lug‘at, grafik/jadval Task 1 + akademik esse, `10` ta ko‘p-spiker audio).
  - `b20e84f`: `tr_tys_c` (`4` strategiya darsi + `lesson_tr_tys_mock_03` 180 daqiqalik 3-TYS mock, `120` unikal lug‘at, B2 vs C1 chegara strategiyasi, `10` ta ko‘p-spiker audio).
  - `9c07af1`: `placement.json` (`18 → 36` savol, aniq `6` ko‘nikma × `6` CEFR daraja `A1–C2`, `audio_tr_place_04..06`), `assessments.json` (`12` ta produktiv `writing_prompt` + `speaking_prompt` topshirig‘i `a1_99..c2_99` da), `6` ta asosiy core `writing_prompt` darsida majburiy `minWords` (`80/120/140/180/220/125`), Web (`TurkishCefrPlacement.ts`) va Flutter (`skill_scoring_engine.dart`) da C2 chiqishi va `upToAcc` tier-dilution tuzatishi.
- **Yakuniy jamlanma ko‘rsatkichlar (`9c07af1`):** `27` modul (`7` core + `20` kengaytma), `189` dars (`180` o‘quv + `6` bosqich sinovi + `3` TYS mock), `2 169` noyob savol (`505` rich interaktiv), `1 296` flashcard, `7 440` yangi unikal kengaytma lug‘ati (`+ 139` core = `7 579`, `0` dublikat), `36` placement savoli, `2 058` media aktiv (`307` bundled + `1 751` masofaviy MP3), `10` Dart part, `62` ta `2026122010*.sql` kengaytma migratsiyasi (`< 700 KB`), `189/189` `humanReviewStatus: "pending"` (`totalAiFindingsFixed: 1 106`).

### 7. 5-bosqich — Yakuniy CEFR Auditi, To‘liq QA, Staging Migratsiya va Production Chiqarish Rejasi — YAKUNLANDI
- **CEFR qamrov qayta auditi:** `content/turkish/cefr-coverage.json` (`v2.0.0`) va `docs/turkish/CEFR_COVERAGE_AUDIT.md` (o‘zbek tilida) barcha `27` modul / `189` dars / `7 579` unikal lug‘at / `61 518` so‘z o‘qish / `573.68` daq asosiy tinglash / `162` ta `minWords` majburiy yozma vazifa / `3` ta 180 daqiqalik TYS mock / `36` ta A1–C2 placement asosida dasturiy qayta hisoblandi (`~19% → ~84%` tuzilgan mustaqil qamrov, barcha halol chegaralar va `189/189 humanReviewStatus: "pending"` ochiq qayd etilgan).
- **UI/Responsive tuzatishlar (`src/features/roadmap/RoadmapView.tsx`):** Eskirgan `"7 modul"` sarlavhasi `"27 modul · 189 dars · 3 ta to‘liq TYS Mock"` ga yangilandi hamda Playwright aniqlagan 390px mobil ekranidagi `42px` gorizontal toshish (`break-words [overflow-wrap:anywhere]`) bartaraf etildi.
- **Yakuniy avtomatlashtirilgan QA:**
  - `verify-turkish-vocab-registry.mjs`: `20` kengaytma moduli, `7 440` + `139` core = `7 579` unikal lemma, `0` dublikat.
  - `prepare-turkish-media.mjs --verify`: `2 058` media aktiv (`307` bundled + `1 751` masofaviy MP3).
  - `verify-turkish-curriculum.mjs`: **16 / 16 QA darvozasi PASSED**; muzlatilgan `20261219*` migratsiyalarda `0` o‘zgarish.
  - Web: `tsc -b` (`0`), `oxlint` (`0` xato), `vitest run` (`81/81` fayl · `566/566` test), `vite build` (`7.29s`, `roadmap-index` `86.54 kB` gzip).
  - Playwright E2E: `4` viewport (`1440×900` va `390×844` × Light/Dark) `0` overflow, lazy loading (`1` modul chunki), adaptiv Placement (`1 / 12` 36-savollik bankdan), C2 darsi (`module_tr_c2_b`), TYS Mock #2 (`module_tr_tys_mock_02`) va TYS Mock #3 (`module_tr_tys_mock_03`) talab bo‘yicha yuklandi, `0` konsol/sahifa xatosi.
  - Flutter: `flutter analyze --no-pub` (`No issues found!`), `flutter test --no-pub` (`+588 ~2: All tests passed!`).
- **To‘liq Staging bazasi tekshiruvi (`ncidqtwzykziwcgbeyaw` — Production `jlqbenwojcgbloamfyis` ga tegilmadi):**
  - Barcha `62` ta `2026122010*.sql` kengaytma migratsiyasi xatosiz qo‘llandi (`189` faol dars, `189` faol `roadmap_nodes`, `36` placement savoli [`6×6`], `3` ta `tysExam` [`86` qadam]).
  - `public.learner_lessons` (`authenticated` roli bilan): `189` ko‘rinuvchi dars, `0` javob kaliti (`correctIndex`, `acceptedAnswers`, `mistakeFeedbackByOption`) yoki `provenance` sizishi.
  - `rowsecurity = true` (`9/9` jadval); `get_advisors(security)`: `0` yangi xato/ogohlantirish (`4` oldindan mavjud lint).
  - Qaytarilgan tranzaksiya ichida `submit_answer_attempt` (`minWords` `80w` `b1_06`, `125w`/`200w` Mock #2/#3) va `complete_lesson` (C2 placement bypass `c2_01`, `c2_99` `42501` darvozasi, TYS Mock #2/#3 `tysExam` + `minWords` nazorati) to‘liq tasdiqlandi (`ALL_STAGING_LEARNER_VIEW_AND_RPC_TESTS_PASSED`).
  - Boshqa barcha fanlar (`course_eng_01: 6L/4N/17P`, `course_it: 4L/2N/6P`, `course_logic: 12L/12N/6P`, `course_math_01: 79L/79N/42P`) hamda foydalanuvchi jadvallari (`profiles: 2`, `lesson_progress: 2`, `answer_attempts: 30`, `placement_attempts: 1`) 100% o‘zgarmadi.
- **Production chiqarish rejasi:** `docs/turkish/PRODUCTION_RELEASE_PLAN.md` (o‘zbek tilida, CDN-first tartibi, `62` migratsiya, tekshiruv ro‘yxati va xavfsiz rollback SQL bilan) tayyorlandi.

### 8. Production Chiqarish va Yakuniy Muvofiqlashtirish — YAKUNLANDI (`ba4b005`)
- **Git va branchlar:** `origin/main` (`475aed5`, Ziyo parvozi o‘yin commitlari) hamda `feat/turkish-curriculum-expansion` (`052ab64`, bazaviy TYS hardening `47692bb`) konfliktsiz birlashtirildi (`b37482a`). `vercel.json` da `/lesson-media/*` SPA rewrite'dan ajratilib, `Cache-Control` qo‘shildi (`ba4b00526c943d495e62d72b5e6d6ab2b66127be`) va `origin/main` hamda `origin/feat/turkish-curriculum-expansion` ga push qilindi.
- **TYS 2026-11-23 va to‘liq testlar (`ba4b005`):** Barcha `3/3` TYS mock (`40` Okuma, `30` Dinleme, `2` Yazma `125/200w`, `7+1` Konuşma, `180` daq, `8/6/16/16`, `B2: 46–69`, `C1: 70–100`) JSON + Web (`tysScoring.ts`) + Flutter (`tys_scoring.dart`) bo‘yicha tasdiqlandi; Web (`tsc 0`, `oxlint 0`, `vitest 82/82 · 573/573`, `vite build 10.93s`, 4-viewport Playwright `0` xato) va Flutter (`analyze 0`, `test +588 ~2`) o‘tdi.
- **Staging & Production migration ledger pariteti:** Staging (`ncidqtwzykziwcgbeyaw`) va Production (`jlqbenwojcgbloamfyis`) da barcha `62/62` `20261220100000..20261220100200` migratsiyalar bir martadan `supabase_migrations.schema_migrations` da qayd etildi (`10` bazaviy `20261219*` daxlsiz).
- **Vercel Production deploy va CDN media auditi:** `dpl_EqRmq7UEqmxQ9P5LFbRHbv8o3o6h` (`https://bilimyol.uz`) da **`2 058 / 2 058`** media fayl (`1 751` masofaviy MP3 + `271` core MP3 + `22` PNG + `7` MP4 + `7` VTT) `0` xato bilan tasdiqlandi (`HTTP 200`, aniq MIME va bayt hajmi, `15/15` magic-byte, manfiy 404 tekshiruvi `HTTP 404 text/plain`).
- **Production DB (`jlqbenwojcgbloamfyis`) post-deploy tekshiruvi:** `course_turkish_01` → **`27`** modul, **`189`** dars, **`189`** tugun, **`7 440`** `turkishVocabBank` (`+ 139` core = `7 579`), **`36`** placement (`6×6`), **`3`** `tysExam` (`86` qadam); `learner_lessons` (`authenticated`) da `189` ko‘rinuvchi dars va **`0`** javob kaliti/`provenance` sizishi; `rowsecurity = true` (`9/9`); `get_advisors(security)` `0` yangi ogohlantirish; boshqa `6` ta fan (`computer_literacy: 62`, `eng: 6`, `it: 0`, `logic: 12`, `math: 79`, `physics: 51`) va o‘quvchi jadvallari (`profiles: 16`, `lesson_progress: 18`, `answer_attempts: 112`, `placement_attempts: 3`) 100% saqlangan.
- **Jonli `https://bilimyol.uz` o‘quvchi interfeysi (Playwright):** Katalogda `0 / 189 dars`, Roadmap'da `27 modul · 189 dars` (`27` bo‘lim, `0` overflow `1440×900` & `390×844`) hamda **3 ta jonli modul** — **A1 (`tr_a1_b · lesson_tr_a1_07`)**, **C2 (`tr_c2_b · lesson_tr_c2_05`)** va **TYS Mock #2 (`tr_tys_b · lesson_tr_tys_mock_02`)** — lazy chunklar, jonli `audio/mpeg` (`HTTP 200`), `Ekspert tekshiruvi kutilmoqda` belgisi va `0` page/console xato bilan tasdiqlandi.

---

## Rejalashtirilgan keyingi bosqichlar

- [x] **2-bosqich:** Web CEFR darajasi va modul bo‘yicha `lazy loading` + `code splitting`
- [x] **Batch 1 (A1–A2):** `tr_a1_c` (8L, 220V), `tr_a2_b` (8L, 240V), `tr_a2_c` (8L, 260V)
- [x] **Batch 2 (B1–B2):** `tr_b1_b` (8L, 280V), `tr_b1_c` (8L, 320V), `tr_b1_d` (6L, 350V), `tr_b2_b` (8L, 320V), `tr_b2_c` (8L, 380V), `tr_b2_d` (6L, 350V)
- [x] **Batch 3 (C1–C2):** `tr_c1_b` (8L, 400V), `tr_c1_c` (8L, 450V), `tr_c1_d` (8L, 450V), `tr_c1_e` (6L, 500V), `tr_c2_b` (8L, 500V), `tr_c2_c` (8L, 600V), `tr_c2_d` (8L, 600V), `tr_c2_e` (6L, 800V)
- [x] **Batch 4 (TYS va baholash):** `tr_tys_b` (4L + Mock #2, 120V), `tr_tys_c` (4L + Mock #3, 120V), `placement.json` (18 → 36 savol, A1–C2), `assessments.json` produktiv topshiriqlar
- [x] **5-bosqich:** Yakuniy CEFR qamrov auditi, `16/16` QA, Web/Playwright/Flutter testlar, to‘liq Staging tekshiruvi va Production chiqarish rejasi
- [x] **6-bosqich (Yakuniy chiqarish):** Git muvofiqlashtirish (`ba4b005`), Staging/Production `62/62` ledger pariteti, `2 058/2 058` CDN media auditi, Production DB migratsiya va jonli `https://bilimyol.uz` (27 modul / 189 dars / A1 + C2 + TYS Mock #2) tasdiqlash
