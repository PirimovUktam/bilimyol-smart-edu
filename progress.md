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

---

## Rejalashtirilgan keyingi bosqichlar

- [x] **2-bosqich:** Web CEFR darajasi va modul bo‘yicha `lazy loading` + `code splitting`
- [x] **Batch 1 (A1–A2):** `tr_a1_c` (8L, 220V), `tr_a2_b` (8L, 240V), `tr_a2_c` (8L, 260V)
- [x] **Batch 2 (B1–B2):** `tr_b1_b` (8L, 280V), `tr_b1_c` (8L, 320V), `tr_b1_d` (6L, 350V), `tr_b2_b` (8L, 320V), `tr_b2_c` (8L, 380V), `tr_b2_d` (6L, 350V)
- [x] **Batch 3 (C1–C2):** `tr_c1_b` (8L, 400V), `tr_c1_c` (8L, 450V), `tr_c1_d` (8L, 450V), `tr_c1_e` (6L, 500V), `tr_c2_b` (8L, 500V), `tr_c2_c` (8L, 600V), `tr_c2_d` (8L, 600V), `tr_c2_e` (6L, 800V)
- [ ] **Batch 4 (TYS va baholash):** `tr_tys_b` (4L + Mock #2, 120V), `tr_tys_c` (4L + Mock #3, 120V), `placement.json` (18 → 36 savol, A1–C2), `assessments.json` produktiv topshiriqlar
- [ ] **5-bosqich:** Yakuniy CEFR qamrov auditi, `16/16` QA, Web/Playwright/Flutter testlar, to‘liq Staging tekshiruvi va Production chiqarish rejasi
