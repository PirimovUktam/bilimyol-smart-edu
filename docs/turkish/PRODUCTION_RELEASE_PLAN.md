# BilimYo‘l Turk Tili (`course_turkish_01`) — Production Chiqarish va Xavfsiz Migratsiya Rejasi

**Holat:** **PRODUCTION'GA CHIQARILDI VA TO‘LIQ TASDIQLANDI (2026-12-21)**  
**Chiqarilgan kod commit SHA:** `ba4b00526c943d495e62d72b5e6d6ab2b66127be` (`ba4b005`, `origin/main` va `feat/turkish-curriculum-expansion` sinxron; `475aed5` + `47692bb` + `052ab64` + `vercel.json` `/lesson-media/*` tuzatishi birlashtirilgan)  
**Vercel Production deployment:** `dpl_EqRmq7UEqmxQ9P5LFbRHbv8o3o6h` (`Ready` — `https://bilimyol.uz` va `https://www.bilimyol.uz`)  
**Yakuniy hajm (Production'da faol):** **`27` modul / `189` dars / `7 579` unikal faol lug‘at (`7 440` kengaytma + `139` core) / `36` A1–C2 placement / `3` ta 180 daqiqalik TYS mock**.

---

## 0.1. Production (`https://bilimyol.uz` & `jlqbenwojcgbloamfyis`) Yakuniy Tasdiqlash Dalillari

| Tekshiruv yo‘nalishi | Production tasdiqlangan natija |
|---|---|
| **Git muvofiqlashtirish** | `origin/main` (`475aed5`, 5 ta Ziyo parvozi o‘yin commiti) va `feat/turkish-curriculum-expansion` (`052ab64`, bazaviy TYS hardening `47692bb`) konfliktsiz birlashtirildi (`b37482a`), `vercel.json` SPA rewrite `/lesson-media/*` tuzatishi qo‘shildi (`ba4b005`) |
| **Jonli CDN media auditi (`https://bilimyol.uz`)** | **`2 058 / 2 058` PASSED (`0` xato)**: `1 751 / 1 751` masofaviy MP3 + `271 / 271` core MP3 (`HTTP 200`, `audio/mpeg`, baytma-bayt mos), `22 / 22` PNG (`image/png`), `7 / 7` MP4 (`video/mp4`), `7 / 7` VTT (`text/vtt`), `15 / 15` binary magic-byte tekshiruvi, manfiy 404 tekshiruvi (`__nonexistent_check_2026__.mp3` → `HTTP 404 text/plain`) |
| **Migration ledger pariteti (Staging ↔ Production)** | Staging (`ncidqtwzykziwcgbeyaw`) va Production (`jlqbenwojcgbloamfyis`) da barcha **`62 / 62`** `20261220100000`..`20261220100200` migratsiya `supabase_migrations.schema_migrations` da bir martadan qayd etilgan (`0` qayta qo‘llash; `10` muzlatilgan `20261219*` migratsiya daxlsiz) |
| **Production DB inventari (`jlqbenwojcgbloamfyis`)** | `course_turkish_01`: **`27`** faol modul, **`189`** faol dars, **`189`** faol `roadmap_nodes`, **`7 440`** `turkishVocabBank` birligi (`+ 139` core = **`7 579`**), **`36`** placement (`6×6`), **`3`** `tysExam` (`lesson_tr_tys_99`, `lesson_tr_tys_mock_02`, `lesson_tr_tys_mock_03` — har biri `86` qadam), barcha `9` checkpoint/mock prerequisite aniq |
| **Xavfsizlik va RLS (Production)** | `public.learner_lessons` (`authenticated` roli bilan): `189` ko‘rinuvchi dars, **`0`** `correctIndex`, **`0`** `acceptedAnswers`, **`0`** `mistakeFeedbackByOption`, **`0`** `provenance` sizishi; `rowsecurity = true` (`9/9` jadval); `get_advisors(security)` **`0` yangi ogohlantirish** |
| **Boshqa fanlar va o‘quvchilar daxlsizligi (Production)** | `course_computer_literacy_01` (`62L/62N`), `course_eng_01` (`6L/4N/17P`), `course_it` (`0L/0N`), `course_logic` (`12L/12N/6P`), `course_math_01` (`79L/79N/42P`), `course_physics_01` (`51L/51N/24P`) hamda `profiles` (`16`), `lesson_progress` (`18`), `answer_attempts` (`112`), `placement_attempts` (`3`) — **100% saqlangan** |
| **Jonli `https://bilimyol.uz` o‘quvchi interfeysi (Playwright)** | Fanlar katalogida `0 / 189 dars`, Roadmap'da `27 modul · 189 dars` va `27` modul bo‘limi (`0` overflow `1440×900` & `390×844`); **3 ta jonli modul** ochildi va tekshirildi: **A1 (`tr_a1_b · lesson_tr_a1_07`)** (`module_tr_a1_b-DrL1Y3IL.js`, `Qadam 1 / 17`, `audio_tr_a1_07.mp3` `200 audio/mpeg`), **C2 (`tr_c2_b · lesson_tr_c2_05`)** (`module_tr_c2_b-DHx9sUjG.js`, `audio_tr_c2_05.mp3` `200 audio/mpeg`), **TYS Mock #2 (`tr_tys_b · lesson_tr_tys_mock_02`)** (`module_tr_tys_mock_02-CLOwzL2L.js`, `Qadam 1 / 86`, `Rasmiy sertifikat bermaydi`, `audio_tr_tys2_l01.mp3` `200 audio/mpeg`); barchasida `Ekspert tekshiruvi kutilmoqda`, **`0` page/console xato** |
| **Web va Flutter testlari (`ba4b005`)** | Web: `tsc -b` (`0`), `oxlint` (`0`), `vitest` (**`82/82` fayl · `573/573` test**), `vite build` (`10.93s`); Flutter: `flutter analyze --no-pub` (`No issues found!`), `flutter test --no-pub` (**`+588 ~2: All tests passed!`**) |
| **Inson ekspertizasi holati** | `189 / 189` `aiQaStatus: "passed"` (`1 106` topilma tuzatildi), **`189 / 189` `humanReviewStatus: "pending"`** (`humanApprovedCount: 0` — inson tasdig‘i sun’iy qo‘yilmagan) |

---

## 0. Staging (`ncidqtwzykziwcgbeyaw`) Yakuniy Tasdiqlash Dalillari

Production chiqarishdan oldin quyidagi barcha darvozalar real tekshiruvlardan `0` xato bilan o‘tkazildi:

| Tekshiruv yo‘nalishi | Tasdiqlangan natija |
|---|---|
| **Lug‘at reestri (`verify-turkish-vocab-registry.mjs`)** | `20` kengaytma moduli, `7 440` yangi + `139` core = **`7 579` unikal lemma**, **`0` dublikat** |
| **Media auditi (`prepare-turkish-media.mjs --verify`)** | **`2 058`** aktiv (`22` PNG, `2 022` MP3 [`271` bundled + `1 751` remote], `7` MP4 + `7` `.vtt`) |
| **16 QA darvozasi (`verify-turkish-curriculum.mjs`)** | **16 / 16 PASSED** (`27` modul, `189` dars, `2 169` savol, `1 296` flashcard, `36` placement) |
| **Muzlatilgan `20261219*` migratsiyalar** | `git diff 47692bb..HEAD -- supabase/migrations/20261219*` → **`0` o‘zgarish** |
| **Web to‘liq testlar va build** | `tsc -b` (`0`), `oxlint` (`0` xato), `vitest` (**`81/81` fayl · `566/566` test**), `vite build` (`7.29s`, `roadmap-index` `86.54 kB` gzip, monolit `turkish-*.js` yo‘q) |
| **Playwright E2E (4 viewport + Lazy Loading)** | `1440×900` va `390×844` (Light & Dark) **`0` overflow**, boshlang‘ich Roadmap yuklanishida faqat `1` modul chunki, C2 (`module_tr_c2_b`) va TYS Mock #2/#3 (`module_tr_tys_mock_02/03`) talab bo‘yicha yuklandi, `0` konsol/sahifa xatosi |
| **Flutter to‘liq tekshiruv** | `flutter analyze --no-pub` (**`No issues found!`**), `flutter test --no-pub` (**`+588 ~2: All tests passed!`**) |
| **Staging DB (`ncidqtwzykziwcgbeyaw`) 62 migratsiya** | `189` dars, `189` `roadmap_nodes`, `36` placement (`6×6`), `3` `tysExam` (`86` qadam), `learner_lessons` (`authenticated`) da **`0` javob kaliti/`provenance` sizishi**, `rowsecurity = true` (`9/9` jadval), `get_advisors(security)` **`0` yangi ogohlantirish**, rolled-back RPC (`minWords` `80/125/200w`, C2 placement bypass, `c2_99` `42501` darvozasi, TYS Mock #2/#3 `complete_lesson`) to‘liq o‘tdi |
| **Boshqa fanlar va o‘quvchilar daxlsizligi (Staging)** | `course_eng_01` (`6L/4N/17P`), `course_it` (`4L/2N/6P`), `course_logic` (`12L/12N/6P`), `course_math_01` (`79L/79N/42P`), `profiles` (`2`), `lesson_progress` (`2`), `answer_attempts` (`30`), `placement_attempts` (`1`) — **100% o‘zgarmadi** |

---

## 1. Chiqarishdan Oldingi Production (`jlqbenwojcgbloamfyis`) Zaxira va Nazorat Surati

Production bazasida birorta ham migratsiya bajarishdan **oldin**:

1. Supabase Dashboard (`jlqbenwojcgbloamfyis` → *Database → Backups*) orqali qo‘lda nuqtaviy zaxira (Manual Backup / Point-in-Time Recovery checkpoint) yarating yoki `pg_dump` oling.
2. Quyidagi read-only SQL so‘rovini Production'da ishga tushirib, chiqarishdan oldingi aniq qatorlar sonini (baseline snapshot) qayd etib oling:

```sql
SELECT
  c.id AS course_id,
  (SELECT count(*) FROM public.skills s WHERE s.course_id = c.id) AS skills_cnt,
  (SELECT count(*) FROM public.lessons l WHERE l.course_id = c.id AND l.is_published = true AND COALESCE(l.is_archived, false) = false) AS active_lessons,
  (SELECT count(*) FROM public.roadmap_nodes r WHERE r.course_id = c.id AND r.is_active = true) AS active_nodes,
  (SELECT count(*) FROM public.questions q WHERE q.course_id = c.id AND q.is_placement = true) AS placement_qs
FROM public.courses c
ORDER BY c.id;

SELECT
  (SELECT count(*) FROM public.profiles) AS profiles_cnt,
  (SELECT count(*) FROM public.lesson_progress) AS lesson_progress_cnt,
  (SELECT count(*) FROM public.answer_attempts) AS answer_attempts_cnt,
  (SELECT count(*) FROM public.placement_attempts) AS placement_attempts_cnt;
```

---

## 2. Majburiy Tartib — Avval Statik Media va Web CDN Deploy

> **MUHIM QOIDA:** Ma’lumotlar bazasi migratsiyalarini qo‘llashdan **OLDIN** barcha `1 751` ta masofaviy (`bundled: false`) MP3 audio fayllari hamda yangi lazy-loaded Web build `https://bilimyol.uz` ga joylashtirilishi shart. Aks holda yangi darslarni ochgan Web va Flutter o‘quvchilari audio uchun `HTTP 404` oladi.

1. `feat/turkish-curriculum-expansion` branchini `main` ga birlashtirishdan oldin yakuniy `npm run build` bajaring.
2. `public/lesson-media/turkish/` ichidagi barcha `2 058` ta media faylni (xususan `1 751` ta yangi masofaviy kengaytma MP3 fayllarini) CDN / Web hostingdagi `/lesson-media/turkish/` yo‘liga joylashtiring.
3. Quyidagi namuna URL'larda `HTTP 200` va `Content-Type: audio/mpeg` qaytayotganini `HEAD` so‘rovi bilan tasdiqlang:
   - `https://bilimyol.uz/lesson-media/turkish/audio_tr_a1_07.mp3`
   - `https://bilimyol.uz/lesson-media/turkish/audio_tr_c2_05.mp3`
   - `https://bilimyol.uz/lesson-media/turkish/audio_tr_tys2_l01.mp3`
   - `https://bilimyol.uz/lesson-media/turkish/audio_tr_tys3_l10.mp3`
   - `https://bilimyol.uz/lesson-media/turkish/audio_tr_place_06.mp3`

---

## 3. Production Bazaga `62` ta Qo‘shimcha (Additive) Migratsiyani Qo‘llash

Barcha `10` ta bazaviy `20261219*` migratsiya fayllari va barcha `47692bb` dars/tugun/savol ID'lari daxlsiz saqlanadi. Faqat quyidagi **`62` ta yangi `2026122010*.sql` fayl** (`< 700 KB` har biri, idempotent `ON CONFLICT DO UPDATE`) qat’iy ketma-ketlikda qo‘llanadi:

1. **RPC yangilanishi (1 fayl):**
   - `supabase/migrations/20261220100000_turkish_expansion_rpcs.sql`
   *(Umumlashgan `turkish_content ? 'tysExam'` TYS yakunlash sharti, majburiy `minWords` tekshiruvi va `lesson_tr_c2_01` placement bypass).*
2. **Kontent, Roadmap va 36-savollik Placement paketlari (61 fayl):**
   - `supabase/migrations/20261220100100_turkish_expansion_part1.sql` ... `20261220100159_turkish_expansion_part60.sql`
   - `supabase/migrations/20261220100200_turkish_expansion_part61.sql` *(Roadmap tugunlari + `q_tr_place_19..36` placement savollari).*

### Tavsiya etilgan PowerShell qo‘llash skripti (Production ruxsatidan so‘ng)

```powershell
Set-Location "D:\projects\Bilimyol-turkish-expansion"
Remove-Item Env:SUPABASE_ACCESS_TOKEN -ErrorAction SilentlyContinue

$rpc = Get-Item "supabase\migrations\20261220100000_turkish_expansion_rpcs.sql"
$parts = Get-ChildItem "supabase\migrations\2026122010*_turkish_expansion_part*.sql" |
  Sort-Object { [int]($_.Name -replace '.*_part(\d+)\.sql$', '$1') }
$files = @($rpc) + $parts

foreach ($f in $files) {
  Write-Host "Qo‘llanmoqda: $($f.Name)..."
  supabase db query --linked --project-ref jlqbenwojcgbloamfyis -f $f.FullName
  if ($LASTEXITCODE -ne 0) { throw "Xatolik yuz berdi: $($f.Name)" }
}
```

*(Eslatma: barcha 62 fayl Staging'da taxminan 13 daqiqada xatosiz bajarilgan; har bir fayl `ON CONFLICT` bilan qayta ishga tushirishga xavfsiz — idempotent).*

---

## 4. Production Post-Deploy Tekshiruv Ro‘yxati

Migratsiyadan darhol keyin quyidagi 5 tekshiruvni tasdiqlang:

1. **Kurs va o‘quvchi qatorlari:**
   - `course_turkish_01`: **`189`** faol dars, **`189`** faol `roadmap_nodes`, **`36`** `is_placement = true` savol (`6` ta har bir ko‘nikma bo‘yicha), **`3`** ta `turkish_content ? 'tysExam'` (`lesson_tr_tys_99`, `lesson_tr_tys_mock_02`, `lesson_tr_tys_mock_03`).
   - Boshqa barcha fanlar (`course_math_01`, `course_eng_01`, `course_physics_01`, `course_computer_literacy_01`, `course_it`, `course_logic`) hamda `profiles`, `lesson_progress`, `answer_attempts`, `placement_attempts` soni 1-bo‘limdagi snapshot bilan **100% bir xil** (yoki faqat tabiiy yangi foydalanuvchi faolligi bilan o‘sgan).
2. **Javob kalitlari xavfsizligi (`authenticated` roli bilan):**
   ```sql
   BEGIN;
   SET LOCAL ROLE authenticated;
   SELECT
     count(*) AS visible_turkish_lessons,
     count(*) FILTER (WHERE steps::text LIKE '%"correctIndex"%') AS leaked_correct_index,
     count(*) FILTER (WHERE steps::text LIKE '%"acceptedAnswers"%') AS leaked_accepted_answers,
     count(*) FILTER (WHERE steps::text LIKE '%"mistakeFeedbackByOption"%') AS leaked_mistake_fb,
     count(*) FILTER (WHERE turkish_content::text LIKE '%"provenance"%') AS leaked_provenance
   FROM public.learner_lessons
   WHERE course_id = 'course_turkish_01';
   ROLLBACK;
   ```
   Kutilgan natija: `189`, `0`, `0`, `0`, `0`.
3. **Security Advisor:** `get_advisors(project_id: "jlqbenwojcgbloamfyis", type: "security")` chiqarishdan oldingi holat bilan solishtirilganda **`0` ta yangi ogohlantirish/xato**.
4. **Jonli Web smoke-test (`https://bilimyol.uz`):**
   - Turk tili Roadmap `27 modul · 189 dars` sarlavhasi va `roadmap-index` lazy chunki bilan tez ochiladi;
   - A1.2 (`lesson_tr_a1_07`), C2 (`lesson_tr_c2_05`) va TYS Mock #2/#3 darslarida MP3 audio o‘ynaydi, `AI tekshiruvi ✓ · Ekspert tekshiruvi kutilmoqda` belgisi ko‘rinadi;
   - Matematika, Fizika va Ingliz tili darslari odatdagidek ochiladi.

---

## 5. Deterministik, Xavfsiz Rollback (Ortga Qaytarish) Rejasi

Agar Production'da kutilmagan muammo aniqlansa, **o‘quvchilar progressi (`lesson_progress`, `answer_attempts`, `profiles`) va boshqa barcha fanlarga TEGMASDAN** faqat Turk tilining qo‘shimcha `146` ta darsi, `146` ta tuguni va `q_tr_place_19..36` placement savollarini ortga qaytarish mumkin:

```sql
BEGIN;

-- 1. Bosqich nazorati tugunlarining prerequisite bog‘lanishlarini bazaviy 43-dars holatiga qaytarish
UPDATE public.roadmap_nodes SET prerequisites = '["node_tr_a1_06"]'::jsonb, order_index = 7  WHERE id = 'node_tr_a1_99' AND course_id = 'course_turkish_01';
UPDATE public.roadmap_nodes SET prerequisites = '["node_tr_a2_06"]'::jsonb, order_index = 14 WHERE id = 'node_tr_a2_99' AND course_id = 'course_turkish_01';
UPDATE public.roadmap_nodes SET prerequisites = '["node_tr_b1_06"]'::jsonb, order_index = 21 WHERE id = 'node_tr_b1_99' AND course_id = 'course_turkish_01';
UPDATE public.roadmap_nodes SET prerequisites = '["node_tr_b2_06"]'::jsonb, order_index = 28 WHERE id = 'node_tr_b2_99' AND course_id = 'course_turkish_01';
UPDATE public.roadmap_nodes SET prerequisites = '["node_tr_c1_05"]'::jsonb, order_index = 34 WHERE id = 'node_tr_c1_99' AND course_id = 'course_turkish_01';
UPDATE public.roadmap_nodes SET prerequisites = '["node_tr_c2_04"]'::jsonb, order_index = 39 WHERE id = 'node_tr_c2_99' AND course_id = 'course_turkish_01';

-- 2. Faqat qo‘shimcha 146 ta roadmap tugunini nofaol qilish (yoki o‘chirish)
UPDATE public.roadmap_nodes
SET is_active = false
WHERE course_id = 'course_turkish_01'
  AND module_id NOT IN ('tr_a1', 'tr_a2', 'tr_b1', 'tr_b2', 'tr_c1', 'tr_c2', 'tr_tys');

-- 3. Faqat qo‘shimcha 146 ta darsni arxivlash (o‘quvchi progress yozuvlarini o‘chirmaydi!)
UPDATE public.lessons
SET is_published = false, is_archived = true
WHERE course_id = 'course_turkish_01'
  AND id NOT IN (
    SELECT target_lesson_id FROM public.roadmap_nodes
    WHERE course_id = 'course_turkish_01' AND is_active = true
  );

-- 4. Qo‘shimcha placement savollarini (q_tr_place_19..36) olib tashlash (bazaviy 1..18 saqlanadi)
DELETE FROM public.questions
WHERE course_id = 'course_turkish_01'
  AND is_placement = true
  AND id ~ '^q_tr_place_(19|2[0-9]|3[0-6])$';

NOTIFY pgrst, 'reload schema';
COMMIT;
```

Shundan so‘ng Web hostingni `47692bb` buildiga qaytarsangiz, tizim nol ma’lumot yo‘qotish bilan bazaviy `43` dars holatiga qaytadi.

---

## 6. Inson Mutaxassisi Tekshiruvi va Flutter Mobil Reliz

1. **Inson eksperti tasdig‘i (`humanReviewStatus: "pending"`):**
   - Hozirda barcha **`189 / 189`** dars `aiQaStatus: "passed"` va **`humanReviewStatus: "pending"`** (`humanApprovedCount: 0`) holatida turibdi.
   - Haqiqiy native turk tili C1/C2 mutaxassislari darslarni tekshirib bo‘lgach, `content/turkish/review/expert-review-sheet.csv` faylidagi `humanReviewStatus`, `humanReviewer` va `humanReviewedAt` ustunlarini to‘ldiradi va quyidagi buyruqlar orqali rasmiy tasdiqni sinxronlaydi:
     ```bash
     node scripts/sync-turkish-editorial.mjs --from-csv
     node scripts/prepare-turkish.mjs
     node scripts/verify-turkish-curriculum.mjs
     ```
2. **Flutter mobil ilova relizi (Android & iOS):**
   - `mobile/lib/data/datasources/turkish_curriculum_part1..10.g.dart` barcha `189` dars va `36` placement savolini o‘z ichiga oladi.
   - `mobile/assets/lesson_media/turkish/` da faqat `307` ta bazaviy aktiv (`bundled: true`) qoldirilgan; qolgan `1 751` ta MP3 fayl `https://bilimyol.uz/lesson-media/turkish/` dan oqimli (`just_audio`) ijro etiladi — APK/IPA hajmi shishmaydi.
   - Mobil yangilanishni Web CDN media joylangandan so‘ng Google Play / App Store'ga chiqarish lozim.
