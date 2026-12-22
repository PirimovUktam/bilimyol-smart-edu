# BilimYo‘l Turk Tili (`course_turkish_01`) — Kengaytirishdan Keyingi Yakuniy CEFR A1–C2 va TYS B2–C1 Qamrov Auditi

**Audit sanasi:** 2026-12-21  
**Mashina o‘qiydigan manba:** `content/turkish/cefr-coverage.json` (`schemaVersion: 2.0.0`)  
**Bazaviy Production versiyasi:** `47692bb` (`7` modul, `43` dars)  
**Audit qilingan kengaytirish versiyasi:** `9c07af1` (`27` modul, `189` dars)  
**Mezonlar:** Yevropa Kengashi *CEFR Companion Volume (2020)* · Yunus Emre Enstitüsü (YEE) *TYS Uygulama Yönergesi (2026-11-23)* · *Yedi İklim Türkçe (A1–C2)* · *İstanbul Yabancılar İçin Türkçe (A1–C1)* · *Yeni Hitit (A1–C1)*.

---

## 1. Yakuniy Xulosa (Halol Pedagogik Baho)

> **ASOSIY NATIJA:** Avvalgi `47692bb` auditida aniqlangan barcha **20 ta qo‘shimcha modul** va **146 ta yangi dars** (jami **`27` modul, `189` dars**, **`7 579` ta unikal faol lug‘at birligi**, **`3` ta to‘liq 180 daqiqalik TYS sinov imtihoni**, **`36` ta A1–C2 placement savoli**) to‘liq ishlab chiqildi, kompilyatsiya qilindi va `16/16` avtomatik QA darvozalaridan o‘tkazildi.

Bazaviy versiyadagi **`~19%`** og‘irlikdagi CEFR qamrovi kengaytirishdan so‘ng tuzilgan mustaqil o‘quv dasturi sifatida **`~84%`** darajaga ko‘tarildi. Barcha asosiy grammatik bo‘shliqlar (`-(y)abil-`, `ek-fiil idi/imiş`, to‘liq `emir kipi`, `kurallı birleşik fiiller`, rasmiy shart va to‘siqsizlik ergash gaplari, C1 nominalizatsiya zanjirlari, C2 pragmatik yuklamalar va O‘zbek–Turk–Rus mediasiyasi), matn uzunligi tanqisligi, produktiv bosqich nazorati va C2 placement cheklovi tizimli ravishda bartaraf etildi.

**Shu bilan birga, halol akademik chegaralar ochiq qayd etiladi:**
1. **Inson eksperti tasdig‘i kutilmoqda:** Barcha `189/189` dars mustaqil AI lingvistik auditidan o‘tgan (`aiQaStatus: "passed"`, `1 106` ta topilma tuzatilgan), ammo haqiqiy native turk tili mutaxassisi tasdiqlamaguncha **`humanReviewStatus: "pending"`** (`humanApprovedCount: 0`) holatida saqlanadi.
2. **Tuzilgan o‘qish vaqti vs jonli immersiya:** Kursning tuzilgan dars hajmi **`87.28 soat`** (`5 237 daqiqa`). Bu 1 000–1 200 soatlik jonli auditoriya/muhit immersiyasiga teng deb da’vo qilinmaydi — o‘quvchi C1/C2 amaliy ravonligiga yetishi uchun SRS flashcard takrorlashi, `shadowing`, AI Ustoz dialoglari va real suhbat amaliyoti bilan birga olib borishi kerak.
3. **Empirik kalibrlash yo‘q:** `36` savollik A1–C2 placement testi hamda TYS Okuma/Dinleme ball konvertatsiyasi ekspert baholashiga asoslangan (`expert_estimated_not_empirically_calibrated`), real o‘quvchi kogortasida IRT/Rasch normativ tekshiruvidan o‘tmagan.
4. **Rasmiy sertifikat emas:** TYS sinov imtihonlari 2026-11-23 YEE formati va `8 / 6 / 16 / 16` minimal chegaralariga qat’iy amal qiladi, lekin rasmiy YEE sertifikati bermaydi; Yazma va Konuşma bo‘limlari namunali javoblar bilan o‘z-o‘zini baholash rubrikalariga tayanadi.
5. **Nutq va audio chegaralari:** Web `SpeechRecognition` (`tr-TR`, on-device ustuvor, roziliksiz bulutga yubormaydi) faqat transkriptdagi kalit-so‘z mosligini tekshiradi (akustik talaffuz baholashi emas); Flutter mobil ilovasida mikrofon/STT plagini yo‘q (`just_audio` + yozma matn qiyoslash). Barcha `2 022` ta MP3 fayl `2` ta Microsoft neyral baza ovozi (`tr-TR-EmelNeural`, `tr-TR-AhmetNeural`) prosodik profillari asosida sintez qilingan.

---

## 2. Bazaviy (`47692bb`) vs Kengaytirilgan (`9c07af1`) Qiyosiy Jadval

| Ko‘rsatkich | Bazaviy (`47692bb`) | Kengaytirilgan (`9c07af1`) | O‘zgarish |
|---|---:|---:|---:|
| **Modullar** | 7 | **27** (`7` asosiy + `20` kengaytma) | **+20 modul** (`3.9×`) |
| **Jami darslar** | 43 (`36 + 6 + 1`) | **189** (`180` o‘quv + `6` bosqich sinovi + `3` TYS mock) | **+146 dars** (`4.4×`) |
| **Tuzilgan o‘qish vaqti** | 737 daq (`12.28 soat`) | **5 237 daq (`87.28 soat`)** | **+75.0 soat** (`7.1×`) |
| **Unikal faol lug‘at** | 139 core flashcard | **7 579** (`139` core + `7 440` kengaytma, `0` dublikat) | **+7 440 so‘z** (`54.5×`) |
| **SRS Flashcardlar** | 144 | **1 296** (`1 291` unikal termin, barchasi MP3 audioli) | **+1 152** (`9.0×`) |
| **Yalancı Eş Değerler (False Friends)** | 38 (`36` unikal) | **391** (`339` unikal turk-o‘zbek kontrast) | **10.3×** |
| **O‘qish matnlari va so‘z hajmi** | 50 matn · 3 716 so‘z | **210 matn · 61 518 so‘z** | **16.5×** |
| **Asosiy tinglash kliplari va davomiyligi** | 55 klip · 36.62 daq | **222 klip · 573.68 daq (`9.56 soat`)** | **15.7×** |
| **Jami media aktivlar** | 292 (`271` MP3) | **2 058** (`2 022` MP3 [`950.75 daq`], `22` rasm, `7` video+`.vtt`) | **7.0×** |
| **Majburiy `minWords` erkin yozma vazifalar** | 2 (faqat TYS mock #1) | **162** (`150` o‘quv + `6` bosqich + `6` TYS mock, **100% majburiy**) | **81×** |
| **Speaking Studios va og‘zaki topshiriqlar** | 36 studio + 8 TYS | **180 studio + 6 bosqich + 24 TYS mock** | **4.8×** |
| **Noyob savollar va topshiriqlar** | 393 | **2 169** (`2 133` kurs + `36` placement; `505` rich interaktiv) | **5.5×** |
| **Placement testi** | 18 MCQ (max C1, 3 audio) | **36 MCQ (`6 × 6` A1–C2, max C2, `6` audio A1–C2)** | **2.0× + C2** |
| **TYS 180-daqiqalik to‘liq mocklar** | 1 | **3** (`240` imtihon topshirig‘i, `30` ko‘p-spiker audio) | **3.0×** |

---

## 3. Darajalar Kesimida Aniq Hisoblangan Natijalar (100% Skript-Tasdiqlangan)

| Daraja / Yo‘nalish | Modullar | Darslar (O‘quv + Sinov) | Vaqt (daq / soat) | Yangi lug‘at (`vocabBank`) | Flashcard | O‘qish (jami so‘z / o‘rtacha / maks) | Asosiy tinglash (daq) | Erkin yozuv (`minWords`) | Bosqich sinovi (produktiv) | Avvalgi → Yangi Qamrov |
|---|---|---:|---:|---:|---:|---|---:|---:|---|---:|
| **A1** | `tr_a1`, `tr_a1_b`, `tr_a1_c` | 22 + 1 = **23** | 409m (`6.82h`) | 400 (+24 core) | 152 | 1 934w (o‘rt. 87w, maks 132w) | 21.55 daq | **16** (`30–45w`) | +`30w` yozuv + og‘zaki | 28% → **92%** |
| **A2** | `tr_a2`, `tr_a2_b`, `tr_a2_c` | 22 + 1 = **23** | 442m (`7.37h`) | 500 (+24 core) | 152 | 2 728w (o‘rt. 123w, maks 216w) | 29.04 daq | **16** (`50w`) | +`50w` yozuv + og‘zaki | 26% → **90%** |
| **B1** | `tr_b1`, `tr_b1_b..d` | 28 + 1 = **29** | 647m (`10.78h`) | 950 (+24 core) | 200 | 5 521w (o‘rt. 196w, maks 288w) | 51.39 daq | **23** (`80–120w`) | +`100w` yozuv + og‘zaki | 22% → **87%** |
| **B2** | `tr_b2`, `tr_b2_b..d` | 28 + 1 = **29** | 720m (`12.00h`) | 1 050 (+24 core) | 200 | 8 134w (o‘rt. 289w, maks 421w) | 88.29 daq | **24** (`120–160w`) | +`150w` yozuv + og‘zaki | 20% → **85%** |
| **C1** | `tr_c1`, `tr_c1_b..e` | 35 + 1 = **36** | 1 058m (`17.63h`) | 1 800 (+20 core) | 260 | 15 134w (o‘rt. 431w, maks 555w) | 144.40 daq | **31** (`200–220w`) | +`200w` yozuv + og‘zaki | 12% → **81%** |
| **C2** | `tr_c2`, `tr_c2_b..e` | 34 + 1 = **35** | 1 135m (`18.92h`) | 2 500 (+16 core) | 256 | 20 516w (o‘rt. 603w, maks 825w) | 164.87 daq | **31** (`220–280w`) | +`250w` yozuv + og‘zaki | 6% → **74%** |
| **TYS B2–C1** | `tr_tys`, `tr_tys_b`, `tr_tys_c` | 11 + 3 mock = **14** | 826m (`13.77h`) | 240 (+12 core) | 76 | 7 551w (`2 937` dars + `4 614` mock) | 70.57 daq | **9** + **6** mock (`125/200w`) | 3 ta 180-daq to‘liq mock | 30% → **84%** |
| **JAMI** | **27 modul** | **180 + 6 + 3 = 189** | **5 237m (`87.28h`)** | **7 440 (+139 = 7 579)** | **1 296** | **61 518 so‘z (`210` matn)** | **573.68 daq*** | **162** (`100%` majburiy) | **6 bosqich + 3 TYS** | **19% → ~84%** |

*\*573.68 daqiqa asosiy tinglash davomiyligiga placement testidagi 6 ta audio klip (`214.06 soniya / 3.57 daqiqa`) ham kiritilgan. Sekinlashtirilgan `0.75×` shadowing, Speaking model va `1 296` flashcard talaffuzlari bilan jami MP3 davomiyligi **`950.75 daqiqa (15.85 soat)`** ni tashkil etadi.*

---

## 4. TYS (B2–C1) Uchta To‘liq 180-Daqiqalik Sinov Imtihoni Auditi

Barcha 3 ta sinov imtihoni Yunus Emre Enstitüsü **2026-11-23** rasmiy formatiga mos tuzilgan (`60 daq` Okuma `40` savol · `45 daq` Dinleme `30` savol · `60 daq` Yazma `2` topshiriq `≥125w / ≥200w` · `15 daq` Konuşma `1` mustaqil + `7` interaktiv = `80` imtihon topshirig‘i + `1` mustahkamlovchi). Minimal chegaralar (`Okuma ≥ 8`, `Dinleme ≥ 6`, `Yazma ≥ 16`, `Konuşma ≥ 16`; `B2: 46–69`, `C1: 70–100`) `tysScoring.ts` va Flutter'da yagona qoida bilan tekshiriladi.

| Sinov Imtihoni | ID / Modul | Okuma (`40` savol) | Dinleme (`30` savol) | Yazma (`2` topshiriq) | Konuşma (`8` topshiriq) | Xususiyatlari |
|---|---|---:|---:|---|---|---|
| **TYS Mock #1** | `lesson_tr_tys_99` (`tr_tys`) | 8 matn · 1 771w (o‘rt. 221w) | 10 klip · 1 193w · 646.13s | `125w` + `200w`, model javoblar bor | 1 mustaqil + 7 interaktiv | Rasmiy dilekçe + argumentativ esse |
| **TYS Mock #2** | `lesson_tr_tys_mock_02` (`tr_tys_b`) | 8 matn · 1 378w (o‘rt. 172w) | 10 klip · 1 426w · 779.78s | `125w` + `200w`, model javoblar bor | 1 mustaqil + 7 interaktiv | Grafik/jadval sharhi (Task 1) + akademik esse |
| **TYS Mock #3** | `lesson_tr_tys_mock_03` (`tr_tys_c`) | 8 matn · 1 465w (o‘rt. 183w) | 10 klip · 1 423w · 777.92s | `125w` + `200w`, model javoblar bor | 1 mustaqil + 7 interaktiv | B2 vs C1 chegara o‘tish tahlili va qiyosiy modellar |
| **JAMI** | **3 ta to‘liq mock** | **24 matn · 4 614w · 120 savol** | **30 klip · 4 042w · 36.73 daq · 90 savol** | **6 topshiriq (`100% minWords` + model)** | **24 topshiriq (`3` + `21`)** | **240 imtihon topshirig‘i (`540 daqiqa`)** |

---

## 5. Placement Test (`placement.json`) — 18 → 36 Savol va C2 Ochilishi

- **Yangi struktura:** Aniq **`6` ko‘nikma × `6` CEFR daraja (`A1, A2, B1, B2, C1, C2`) = `36` ta savol**. Barcha avvalgi `q_tr_place_01..18` ID va savollari saqlab qolingan, ularga `q_tr_place_19..36` qo‘shilgan.
- **Audio qamrovi:** Avvalgi `3` ta audio klip (`A1, B1, C1`) ga **`A2, B2, C2`** tinglash kliplari (`audio_tr_place_04..06`) qo‘shilib, barcha `6` daraja to‘liq audio bilan ta’minlandi (`214.06 soniya`).
- **C2 joylashtirish va `upToAcc` tuzatishi:** Ham Web (`TurkishCefrPlacement.ts`), ham Flutter (`skill_scoring_engine.dart`) `C2` darajasini qaytaradi (`node_tr_c2_01`) va kumulyativ aniqlik (`upToAcc`) orqali C1 o‘quvchisining C2 savollaridagi xatosi tufayli B2 ga tushib ketishini oldini oladi.
- **Halol cheklov:** Chegara qiymatlari (`C2 >= 0.90 / C1 >= 0.85 ...`) ekspert baholashiga asoslangan (`expert_estimated_not_empirically_calibrated`), empirik IRT/Rasch kalibrlashidan o‘tmagan va speaking/writing produktiv baholashni emas, MCQ diagnostikasini bajaradi.

---

## 6. O‘zbek Tilida So‘zlashuvchilar Uchun Kontrastiv Qamrov va Tahririyat Holati

- **O‘zbek–Turk transfer himoyasi:** Barcha `27` modulda jami **`391` ta *Yalancı Eş Değerler* (339 unikal so‘z)**, **`180` ta interaktiv qo‘shimcha vizualizatori (`grammarLab`)** va har bir darsda maxsus **`uzbekTrap`** mashqlari (`error_correction` / `word_match`) mavjud.
- **Media optimizatsiyasi:** `307` ta bazaviy aktiv Flutter ilovasiga joylangan (`bundled: true`), `1 751` ta kengaytma MP3 audio esa masofadan oqimli (`bundled: false`) yuklanadi — ilova hajmi shishib ketishining oldi olindi.
- **Web tezligi:** Monolit `694 KiB` gzip `turkish-*.js` o‘rniga CEFR va modul kesimidagi `lazy loading` (`turkishLazy.ts`) joriy etildi.
- **Tahririyat boshqaruvi (`content/turkish/editorial-status.json`):**
  - `aiQaStatus: "passed"`: **`189 / 189`** dars (`1 106` ta AI audit topilmasi + `22` placement + `14` modul metadata tuzatilgan).
  - `humanReviewStatus: "pending"`: **`189 / 189`** dars (`humanApprovedCount: 0`). Inson ekspertlar tomonidan ko‘rib chiqish jarayoni `content/turkish/review/expert-review-sheet.csv` va `scripts/sync-turkish-editorial.mjs` orqali alohida yuritiladi.
