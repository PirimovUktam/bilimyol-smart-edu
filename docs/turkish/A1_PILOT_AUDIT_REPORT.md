# BilimYo‘l Turk Tili Kengaytmasi — A1.2 Pilot (`tr_a1_b`) Audit va Barqarorlashtirish Hisoboti

- **Sana:** 2026-12-19
- **Ishchi muhit:** `D:\projects\Bilimyol-turkish-expansion`
- **Branch:** `feat/turkish-curriculum-expansion`
- **Baza commit:** `47692bb` (Production’dagi tasdiqlangan 43 darsli versiya — barcha IDlar va 10 ta migratsiya muzlatilgan)
- **1-bosqich (infratuzilma) commit:** `3afca57` (`feat(turkish): expansion pipeline, vocab bank UI, remote media, C2 placement`)
- **Pilot moduli:** `tr_a1_b` (`content/turkish/m01b_a1.json`, `lesson_tr_a1_07` .. `lesson_tr_a1_14`)
- **Inson eksperti tasdig‘i holati:** `pending` (jami `51/51` darsda `humanReviewStatus: "pending"`, `humanApprovedCount: 0` — hech bir dars inson eksperti imzosisiz tasdiqlangan deb belgilanmagan)

---

## 1. Tiklangan Holat va Avvalgi `exit code 1` Xatosining Tahlili

Pilotni tiklash tekshiruvida quyidagilar aniqlandi:

1. **Git va fayl holati:** Branch `feat/turkish-curriculum-expansion`, HEAD `3afca57`. Oldingi barcha commitlar (`47692bb`, `3afca57`) buzilmagan.
2. **Avvalgi tahririy birlashtirish komandasi nega `exit code 1` bilan to‘xtagani:**
   - Windows PowerShell 5.1 qo‘shtirnoq ichidagi `node -e "... \" ..."` buyrug‘ida `\"` ketma-ketligini ekranlashtirish sifatida qabul qilmaydi (`ParserError: Missing argument in parameter list`, 1782-belgi).
   - Parser xatosi buyruq satri bajarilishidan oldin yuz bergani sababli `merge-turkish-expansion.mjs` qayta ishlamagan va `content/turkish/m01b_a1.json` 8 ta qoralamaning auditdan oldingi holatida qolgan edi.
3. **Tuzatish va idempotentlik kafolati:**
   - `scripts/sync-turkish-editorial.mjs` RFC-4180 standartidagi `parseCsvLine()` parseri bilan qayta yozildi (vergulli dars sarlavhalari va `""` qo‘shtirnoqlarni xatosiz o‘qiydi).
   - Qayta ishga tushirilganda (`rerun`) dublikat qator qo‘shmaydi, mavjud qatorning `cefrLevel`, `title`, `aiFindingsFixed` ustunlarini joyida yangilaydi, haqiqiy inson tasdig‘i bo‘lmasa `humanReviewStatus: "pending"` holatini majburiy saqlaydi.
   - `editorial-status.json` yig‘indisi (`totalAiFindingsFixed`) barcha dars topilmalari + `placementAiFindingsFixed` (`5`) + `moduleMetaAiFindingsFixed` (`14`) formulasida aniq hisoblanadi (`288 + 47 = 335`).
   - Ketma-ket 2 marta ishga tushirishda baytma-bayt bir xil SHA-256 (`07623B45BC9A`) tasdiqlandi (`totalLessons: 51`, `humanApprovedCount: 0`, `humanPendingCount: 51`, `csvRows: 51`).

---

## 2. A1.2 Pilot (`tr_a1_b`) — 8 ta Darsning To‘liq Inventari

Har bir pilot darsi 17 qadamli kengaytirilgan tuzilmaga ega (`1. SEE`, `2. LISTEN`, `2b. LISTEN tekshiruvi`, `3. UNDERSTAND karusel`, `4. UNDERSTAND qo‘shimchalar laboratoriyasi`, `5. SPEAK`, `6 / 6b / 6c. READ`, `7. WRITE nazoratli`, `7b. WRITE mustaqil`, `8. PRACTICE o‘zbekcha L1 tuzog‘i`, `9. REMEMBER 8 ta flashcard`, `9b. Lug‘at banki + umumiy audio`, `10–12. MASTER` + alohida mustahkamlash savoli).

| Dars ID | Ko‘nikma | Daqiqa | Dialog (qator / so‘z) | O‘qish matni (so‘z) | Mustaqil yozuv (`minWords` / namuna) | Lug‘at (`vocabBank`) | Flashcard | Savollar | Yopilgan asosiy CEFR A1 bo‘shliqlari |
|---|---|---:|---:|---:|---:|---:|---:|---:|---|
| `lesson_tr_a1_07` | `grammar` | 20 | 8 / 94 | 98 | 30 / 47 | 23 | 8 | 11 | 6 shaxsli to‘liq `ek-fiil`, `değil` inkori, `bu/şu/o`, `burada/şurada/orada`, kundalik kasblar |
| `lesson_tr_a1_08` | `listening` | 20 | 8 / 118 | 96 | 30 / 46 | 23 | 8 | 11 | To‘liq so‘roq so‘zlari (`kim, ne, nerede/nereye/nereden, ne zaman, hangi, niçin/neden, kaç, ne kadar, kimin`), telefon/manzil/tug‘ilgan kun, o‘quv jihozlari |
| `lesson_tr_a1_09` | `speaking` | 20 | 8 / 100 | 96 | 30 / 45 | 23 | 8 | 11 | Buyruq mayli (`Emir kipi: gel/gelme/gelin/gelmeyin/gelsin`), sinf va ko‘cha ko‘rsatmalari, tayanch A1 fe’llari |
| `lesson_tr_a1_10` | `vocab` | 20 | 7 / 102 | 97 | 30 / 42 | 23 | 8 | 11 | Asosiy egalik (`benim/senin/onun`), `-(s)ı` va `k → ğ`, oila va do‘stlarni tasvirlash |
| `lesson_tr_a1_11` | `grammar` | 22 | 7 / 70 | 91 | 30 / 35 | 22 | 8 | 11 | Harakat kelishiklari (`-a/-e`, `-dan/-den/-tan/-ten`), vosita (`ile / -(y)la`), jamoat transporti, makon ko‘makchilari |
| `lesson_tr_a1_12` | `reading` | 20 | 7 / 91 | 98 | 30 / 41 | 22 | 8 | 11 | Ranglar, qarama-qarshi sifatlar, kiyimlar, 4 fasl, 12 oy, sanalar va ob-havo |
| `lesson_tr_a1_13` | `speaking` | 22 | 8 / 98 | 109 | 30 / 43 | 22 | 8 | 11 | Tana a’zolari, og‘riq va isitma (`başım ağrıyor`, `ateşim var`), shifokor qabuli va dorixona (`ilaç`, `reçete`, `randevu`) |
| `lesson_tr_a1_14` | `writing` | 24 | 8 / 105 | 94 | 45 / 57 | 22 | 8 | 11 | Mehmonxona/kurs anketasini to‘ldirish va 45–60 so‘zlik mustaqil shaxsiy otkritka/xat |
| **Jami (`tr_a1_b`)** | **6 ko‘nikma** | **168** | **61 / 778** | **779** | **8 ta mustaqil topshiriq** | **180** | **64** | **88** | **A1.2 yo‘l xaritasi 100% qoplandi** |

---

## 3. Mustaqil Ikki Bosqichli Lingvistik Audit Natijalari

Jami **47 ta haqiqiy lingvistik, pedagogik va CEFR-A1 topilma** aniqlanib tuzatildi (`content/turkish/review/ai-audit-tr_a1_b.json`):

- **1-bosqich mustaqil AI auditor (41 ta topilma: 2 kritik, 21 o‘rta, 18 kichik):**
  - *Kritik (`lesson_tr_a1_08`):* `yaşındasın` morfologik tahlili xato berilgan edi (`yaş + -ın` 2-shaxs egalik deb); to‘g‘ri 3-shaxs egalik + `n` bog‘lovchisi (`yaş → yaşı → yaşında → yaşındasın`)ga tuzatildi.
  - *Kritik (`lesson_tr_a1_13`):* `nöbetçi eczane` haqidagi faktik ziddiyat («24 soat» vs «akşam yirmi dörde kadar») bartaraf etildi (`yirmi dört saat açıktır`) va kunduzgi dialog tabiiylashtirildi (`yandaki eczaneye`).
  - *O‘rta va kichik tuzatishlar:* `lesson_tr_a1_10` va `11` dagi `grammarLab` zanjirlari kumulyativ qo‘shimcha ketma-ketligiga o‘tkazildi (`çocuk → çocuğum → çocuğumuz`, `kart → kartı → kartıyla`); `lesson_tr_a1_12` da o‘zbekcha matndagi kirill `е` gomoglifi va `sıcak ayakkabı` kalkasi (`kışlık ayakkabı`) tozalandi; `lesson_tr_a1_08` `sentence_order` dagi `?` spoyleri olib tashlandi; urg‘u belgilari (`-yor`, `Emir kipi`, `-(y)la`) va TDK tinish belgilari (`ama`/`çünkü` oldida vergulsiz, `Ayşe teyze`, `Doktor Hanım`, `Şikâyetiniz`) tuzatildi.
- **2-bosqich CEFR-A1 soflik va L1 aniqlik auditi (6 ta topilma):**
  - `lesson_tr_a1_07`: A2 geniş zaman (`gideriz`) → sof A1 `gidiyoruz`; `07–09` flashcard bosh harflari `m01_a1` va `10–14` standarti bilan birxillashtirildi.
  - `lesson_tr_a1_09`: B1 `-(y)ayım/-(y)alım`, `-dığında` va A2 `Açtık`/`giderim` shakllari 100% sof A1 (`-iyor`, `mı/mi`, `Emir kipi`, `Dersten sonra`) bilan almashtirildi.
  - `lesson_tr_a1_12`: `grammarLab.chain[2].triggerVowel` dagi noto‘g‘ri `"r → d"` o‘rniga `"e (ince · r jarangli → -de)"` yozildi.
  - `lesson_tr_a1_13`: `ilaç ≠ iloj` yalancı eş değer yo‘nalishi haqiqiy o‘zbek L1 xatosiga (`başka ilacım yok` ❌ → `başka çarem yok` ✅) tuzatildi; `vb_tr_a1_13_014` dagi B1 `katılamıyor` → sof A1 `gelmiyor` qilinib `vocab/tr_a1_b.json` bilan sinxronlandi.
  - `lesson_tr_a1_14`: dialogdagi B1 `gönderebilirsiniz` → A1 buyruq mayli (`gönderin`), karuseldagi B2 majhul `yazılır` → sof A1 xato misoli bilan almashtirildi.
- **Lug‘at va savol tekshiruvi:** `180` ta noyob lemma (`[23,23,23,23,22,22,22,22]`), mavjud `139` ta core flashcard bilan `0` to‘qnashuv, `64/64` flashcard `vocabBank` dan olingan, `88/88` noyob savol ID va matn, `0` ta turk imlo xatosi, `0` ta kirill-lotin aralash xato.

---

## 4. Media, Kompilyator, QA Darvozalari va Platformalararo Tekshiruv Natijalari

Barcha tekshiruvlar real buyruqlar bilan bajarilib tasdiqlandi:

| Tekshiruv yo‘nalishi | Buyruq / Manba | Haqiqiy natija |
|---|---|---|
| **Media sintezi va verifikatsiya** | `node scripts/prepare-turkish-media.mjs --verify` | **O‘TDI:** `22` PNG sahna, `367` neyral turkcha MP3 (`271` bundled + `96` remote-streamed), `7` MP4 + WebVTT |
| **Remote media hajmi va Flutter izolyatsiyasi** | `media-manifest.json` va `mobile/assets/lesson_media/turkish/` | **O‘TDI:** `96` ta pilot MP3 jami **`5.336 MB`** (`< 6 MB` chegara), 8 ta 32 kbps lug‘at audio = `1,176.8 KB`, Flutter asset papkasida **0 ta** pilot MP3 |
| **Kurikulum kompilyatori** | `node scripts/prepare-turkish.mjs` | **O‘TDI:** `8` modul, `51` dars (`44` o‘quv + `7` nazorat/TYS), `208` flashcard, `481` noyob savol, `2` Dart part (`part1: 3.02 MB`, `part2: 134 KB`), `2` SQL batch (`462 KB` + `245 KB`, `< 700 KB`) |
| **16 ta QA darvozasi** | `node scripts/verify-turkish-curriculum.mjs` | **O‘TDI (16/16):** `51` dars, `481` savol (`69` boy interaktiv), `208` flashcard, `180` yangi lug‘at, `398` media (`302` bundled + `96` remote), `47692bb` ID va 10 muzlatilgan migratsiya 100% saqlangan |
| **Web ↔ Flutter ↔ SQL pariteti** | Node paritet skripti (`learner.json` ↔ `turkish_curriculum_part*.g.dart` ↔ `202612201001*.sql`) | **O‘TDI (0 xato):** 51 dars ID, 17 qadam/dars, 88 savol, 180 lug‘at, 64 flashcard, yo‘l xaritasi zanjiri (`node_tr_a1_06 → node_tr_a1_07..14 → node_tr_a1_99 → node_tr_a2_01`) 100% mos |
| **Web Typecheck & Lint** | `npm run typecheck` · `rtk bypass npm run lint` | **O‘TDI:** 0 TypeScript xato, 0 lint xato (turk fayllarida 0 ogohlantirish) |
| **Web Unit & Integration Tests** | `rtk bypass npm test` | **O‘TDI:** `80 passed (80)` fayl, **`563 passed (563)`** test (yangi A1.2 pilot paritet testi bilan) |
| **Web Production Build** | `npm run build` | **O‘TDI (`3.68s`):** `dist/assets/turkish-CRP9-xmu.js` = `3,020.33 KiB` raw / **`693.96 KiB`** gzip (`< 750 KB` chegarada) |
| **Playwright 4-Viewport Audit** | `desktop/mobile × light/dark` (`lesson_tr_a1_07`, `lesson_tr_a1_14`) | **O‘TDI (100%):** `steps07=17`, `steps14=17`, `vocab="23 / 23" -> "1 / 23"`, `minWords=30/45` bloklashi ishlaydi, `HEAD 200` barcha pilot audiolarda, 0 overflow, 0 console/page error, 2 skrinshot vizual tasdiqlandi |
| **Flutter Static Analysis** | `flutter analyze --no-pub` | **O‘TDI:** `No issues found!` (`146.4s`) |
| **Flutter Full Test Suite** | `flutter test --no-pub` | **O‘TDI:** `+588 ~2: All tests passed!` (`3m10s`, 2 ta avvaldan mavjud local-Supabase skip; yangi A1.2 pilot va remote media routing testi o‘tdi) |

### Masshtablash (19 modul oldidan) uchun muhim muhandislik kuzatuvlari
1. **Web `turkish-*.js` hajmi:** 8 ta pilot dars bilan `turkish-CRP9-xmu.js` gzip hajmi `558 KiB` dan `694 KiB` ga oshdi (`+136 KiB` / 8 dars). Qolgan 19 ta modul (138 ta dars) qo‘shilganda bitta JS bo‘lak `~3 MB` gzipga yetib qolmasligi uchun B1–B7 bosqichlaridan oldin Web tomonida daraja/modul bo‘yicha dinamik `import()` (lazy chunking) qo‘shish tavsiya etiladi.
2. **Flutter `turkish_curriculum_part*.g.dart`:** 2 ta bo‘lakka ajralish ishladi (`part1: 3.02 MB`, `part2: 134 KB`), Flutter test muddati oshmadi (`3m10s`).
3. **Remote audio byudjeti:** 8 ta pilot dars (`96` MP3) = `5.336 MB` (`~0.67 MB`/dars), bu 146 ta darsda `~98 MB` CDN trafik/xotirasiga to‘g‘ri keladi va Flutter APK hajmini `0` baytga oshiradi.

---

## 5. Bajarilgan va Qolgan Ishlar Ro‘yxati

### Bajarildi (ushbu checkpointda barqarorlashtirildi)
- A1.2 pilot (`tr_a1_b`: `lesson_tr_a1_07`..`lesson_tr_a1_14`) 8 ta dars, 180 ta noyob lug‘at, 64 ta flashcard, 88 ta savol, 96 ta oqimli MP3.
- Ikki bosqichli mustaqil lingvistik va CEFR-A1 audit (47 ta topilma tuzatildi).
- Idempotent `scripts/sync-turkish-editorial.mjs` (RFC-4180 CSV parser) va `editorial-status.json` / `expert-review-sheet.csv` sinxronizatsiyasi (`51/51 pending`).
- 16/16 QA darvozasi, Web, Playwright 4-viewport, Flutter va SQL pariteti to‘liq tasdiqlandi.

### Navbatdagi bosqichlarda qolgan ishlar (hali boshlanmagan)
1. **Staging (`ncidqtwzykziwcgbeyaw`) da `20261220100000` va `20261220100100..01` migratsiyalarini smoke-test qilish** (Production’ga hali chiqarilmaydi).
2. **Web lazy-chunking optimizatsiyasi** (`turkish-*.js` ni CEFR darajalari bo‘yicha bo‘lish — qolgan 19 modulga tayyorgarlik).
3. **Qolgan 19 ta kengaytma moduli (138 ta dars, 7 260 ta noyob lug‘at birligi):**
   - A1.3 (`tr_a1_c`: 8 dars, 220 lug‘at)
   - A2.2–A2.3 (`tr_a2_b`, `tr_a2_c`: 16 dars, 500 lug‘at)
   - B1.2–B1.4 (`tr_b1_b`, `tr_b1_c`, `tr_b1_d`: 24 dars, 950 lug‘at)
   - B2.2–B2.4 (`tr_b2_b`, `tr_b2_c`, `tr_b2_d`: 24 dars, 1 050 lug‘at)
   - C1.2–C1.5 (`tr_c1_b`..`tr_c1_e`: 32 dars, 1 800 lug‘at)
   - C2.2–C2.5 (`tr_c2_b`..`tr_c2_e`: 32 dars, 2 500 lug‘at)
   - TYS Mock #2 va #3 (`tr_tys_b`, `tr_tys_c`: 2 ta 180 daqiqalik to‘liq mock, 240 lug‘at + ko‘p spikerli ovoz variatsiyasi + Mock #1 yozma namunalar)
4. **Placement testini 18 → 36 savolga kengaytirish** (C2 darajasi + A2/B2/C2 audio), 6 ta daraja yakuniy nazoratiga mahsuldor topshiriqlar qo‘shish va eski 6 ta `writing_prompt` ga `minWords` kiritish.
5. **CEFR qamrovini qayta hisoblash** (`docs/turkish/CEFR_COVERAGE_AUDIT.md`, `content/turkish/cefr-coverage.json`), Staging final sinovi va faqat shundan so‘ng Production deploy.
6. **Ona tili eksperti (C1/C2 turk tili lingvisti) tomonidan qo‘lda tekshirish:** `51/51` dars `pending` holatida kutmoqda.
