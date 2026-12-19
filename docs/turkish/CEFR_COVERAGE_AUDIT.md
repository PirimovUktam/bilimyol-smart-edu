# BilimYo‘l Turkish (`course_turkish_01`) — CEFR A1–C2 & TYS B2–C1 Coverage Audit

**Audit Date:** 2026-12-19  
**Machine-Readable Companion:** `content/turkish/cefr-coverage.json`  
**Audited Sources:** `m01_a1.json`–`m07_tys.json`, `assessments.json`, `placement.json`, `tys_mock_full.json`, `flashcards.json`, `media-manifest.json`, `src/domain/personalization/TurkishCefrPlacement.ts`, `src/domain/assessment/tysScoring.ts`, `src/features/lesson/TurkishExperienceWidgets.tsx`, `mobile/lib/features/lesson/turkish_experience_widgets.dart`.  
**Benchmark Frameworks:** Council of Europe *CEFR Companion Volume (2020)* · Yunus Emre Enstitüsü (YEE) *TYS Uygulama Yönergesi (2026-11-23)* · YEE *Yedi İklim Türkçe (A1–C2)* · İÜ TÖMER *İstanbul (A1–C1)* · Ankara TÖMER *Yeni Hitit (A1–C1)*.

---

## 1. Executive Verdict (Brutal Honesty Summary)

> **CRITICAL HONESTY STATEMENT:** The current **43 lessons** (**36 teaching lessons + 6 level exit checkpoints + 1 full 180-minute TYS Mock**, totaling **737 estimated minutes / 12.28 hours** and **144 flashcards / 139 unique Turkish headwords**) do **NOT** constitute a complete standalone A1–C2 or C2 mastery programme.

BilimYo‘l Turkish is a **high-craft, Uzbek-contrastive micro-curriculum spine**:
- **A1–B2 (`tr_a1`–`tr_b2`)** provide well-structured, pedagogically thoughtful **core structural foundations** (20%–28% of each level's full CEFR scope).
- **C1 (`tr_c1`, 5 lessons)** is an **introductory academic & TYS bridge** (~12% standalone CEFR C1; ~16% when combined with `tr_tys` for TYS test-taking preparation).
- **C2 (`tr_c2`, 4 lessons)** is a **stylistics & discourse sampler** (~6% of true CEFR C2 mastery).
- **Overall weighted A1–C2 coverage estimate:** **~19%**.

Standard guided learning hours (GLH) from zero to CEFR C2 in Turkish require **1,000–1,200+ hours** and **10,000+ active lexical items**. BilimYo‘l currently delivers **~1.2%** of that guided instructional volume and **~1.4%** of that active flashcard lexicon. Marketing or treating this 43-lesson package as a standalone zero-to-C2 programme would be academically indefensible; positioning it honestly as an **Uzbek-contrastive A1–B2 core spine + C1/C2 introductory bridges + TYS B2–C1 mock simulator** with a concrete modular expansion roadmap is rigorous and credible.

### Level-by-Level Coverage Scorecard

| Level / Track | Module ID | Lessons (Teach + Exit) | Est. Time (Teach + Exit) | Benchmark GLH (Incremental / Cum.) | Flashcards (Level / Cum. Unique) | CEFR Vocab Benchmark | Teaching Reading Words | Teaching Listening Duration | Free Writing Prompts | Honest `coveragePercentEstimate` | Current Pedagogical Role |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| **A1** | `tr_a1` | 6 + 1 = **7** | 66 + 12 = **78m** (1.30h) | 80–120h / 80–120h | 24 / **24** | ~500 | 167w (+27w cp) | 152.6s (+20.0s cp) | **0** | **28%** | Starter Foundation Spine |
| **A2** | `tr_a2` | 6 + 1 = **7** | 74 + 12 = **86m** (1.43h) | 100–120h / 180–220h | 24 / **48** | ~1,000 | 232w (+24w cp) | 224.0s (+22.9s cp) | **0** | **26%** | Core Morphological Foundation |
| **B1** | `tr_b1` | 6 + 1 = **7** | 79 + 12 = **91m** (1.52h) | 150–180h / 350–400h | 24 / **72** | ~2,000 | 303w (+31w cp) | 234.4s (+25.1s cp) | **1** | **22%** | Intermediate Syntax Spine |
| **B2** | `tr_b2` | 6 + 1 = **7** | 84 + 12 = **96m** (1.60h) | 180–200h / 500–600h | 24 / **95** | ~3,500–4,000 | 289w (+38w cp) | 212.8s (+28.9s cp) | **2** | **20%** | Upper-Int Syntax & TYS B2 Foundation |
| **C1** | `tr_c1` | 5 + 1 = **6** | 76 + 12 = **88m** (1.47h) | 200–250h / 700–850h | 20 / **114** | ~6,000+ | 304w (+36w cp) | 194.6s (+27.0s cp) | **1** | **12%** *(16% w/ TYS)* | Introductory Academic & TYS Bridge |
| **C2** | `tr_c2` | 4 + 1 = **5** | 60 + 12 = **72m** (1.20h) | 250–350h / 1,000–1,200h | 16 / **129** | ~10,000+ | 282w (+31w cp) | 155.4s (+25.3s cp) | **1** | **6%** | Stylistics & Discourse Sampler |
| **TYS B2–C1** | `tr_tys` | 3 + 1 mock = **4** | 46 + 180 = **226m** (3.77h) | Exam Prep Track | 12 / **139** *(all 7 mods)* | B2–C1 | 183w (+1,769w mock) | 155.3s (+646.1s mock) | **1** (+2 mock) | **75%** format / **30%** bank | Strategy + 1 Full 180-Min Mock |
| **TOTAL** | **7 modules** | **36 + 6 + 1 = 43** | **485 + 72 + 180 = 737m** (**12.28h**) | **1,000–1,200+h** | **144 / 139 unique** | **10,000+** | **3,716w** *(all)* | **36.62 min** *(rendered)* | **6** (+2 mock) | **~19%** *(weighted A1–C2)* | Micro-Curriculum Spine + TYS Sim |

*All 55 listening clips (including all 10 multi-speaker TYS Mock clips `audio_tr_tys_l01.mp3..l10.mp3`, 646.13s / 10.77 min) are rendered in `media-manifest.json` (271 total MP3 files) and compiled into the 86-step / 180-minute `lesson_tr_tys_99` in `published.json`.*

---

## 2. Exact Computed Inventory (Zero Estimates, 100% Script-Verified)

All figures below were computed programmatically via Node directly from the source JSON files in `content/turkish/`:

| Metric Category | Exact Count | Verified Breakdown |
|---|---:|---|
| **Modules** | **7** | `tr_a1`, `tr_a2`, `tr_b1`, `tr_b2`, `tr_c1`, `tr_c2`, `tr_tys` |
| **Total Lessons** | **43** | 36 teaching lessons + 6 level exit checkpoints (`*_99`) + 1 full 180-min TYS Mock (`lesson_tr_tys_99`) |
| **Estimated Study Time** | **737 min (12.28h)** | 485m teaching + 72m checkpoints (6 × 12m) + 180m full TYS Mock |
| **Active Flashcards (`flashcards.json`)** | **144 total / 139 unique** | 4 per teaching lesson; 4 headwords duplicate across levels (`dilekçe` ×3 in B1/B2/TYS; `uyarmak` ×2 in B1/C1; `öte yandan` ×2 in B2/TYS; `nitekim` ×2 in C1/C2) |
| **False Friends (*Yalancı Eş Değerler*)** | **38 entries / 36 unique** | A1: 6 · A2: 7 · B1: 6 · B2: 6 · C1: 5 · C2: 5 · TYS: 3 (`uyarmak` & `anlatmak` recur) |
| **Combined Explicit Core Lexical Tokens** | **~283 unique** | Flashcards + false friends + carousel `vocab` chunks combined |
| **Carousel Cards / Grammar Labs** | **159 cards / 36 labs** | 1 Suffix Visualizer (`grammarLab`) + 1 mini-check per teaching lesson |
| **Reading Passages & Words** | **50 texts / 3,716 words** | 36 teaching (1,760w; avg 49w) + 6 checkpoint snippets (187w; avg 31w) + 8 TYS Mock passages (1,769w; avg 221w) |
| **Listening Clips & Words** | **55 authored / 55 rendered** | 36 teaching (2,119w, 1,329.01s) + 6 checkpoints (233w, 149.16s) + 3 placement (72.77s) + 10 TYS Mock clips (1,193w, **646.13s / 10.77 min**, all 10 rendered). Rendered listening total: **36.62 min** across 55 listening clips (271 total MP3 files incl. 36 slow + 36 speaking models + 144 flashcards) |
| **Speaking Practice & Prompts** | **36 studios + 8 mock + 9 MCQ** | 36 lesson Speaking Studios + 8 TYS Mock self-assessed tasks (1 independent + 7 interactive) + 6 checkpoint `conversation_completion` MCQs + 3 placement MCQs |
| **Writing Tasks** | **36 teach + 6 cp + 2 mock + 3 place** | Teaching: **30 controlled** (19 `fill_blank`, 11 `sentence_order`) + **6 free** `writing_prompt` (0 in A1, 0 in A2, 1 in B1, 2 in B2, 1 in C1, 1 in C2, 1 in TYS). Checkpoints: 3 `fill_blank`, 3 `error_correction`, **0 free**. TYS Mock: 2 `writing_prompt` (≥125w, ≥200w). Placement: 3 MCQs |
| **All Graded & Self-Assessed Items** | **375 course / 393 w/ place / 429 w/ labs** | Teaching: 252 (36 reading + 36 writing + 36 Uzbek traps [32 `error_correction`, 4 `word_match`] + 108 mastery [91 MCQ, 17 `conversation_completion`] + 36 reinforcement) · Checkpoints: 42 (36 core + 6 reinforcement) · TYS Mock: 81 (80 exam tasks + 1 reinforcement) · Placement: 18 MCQs · GrammarLab mini-checks: 36 |
| **Visual / Video Media (`media-manifest.json`)** | **14 images / 7 videos** | 14 text-free editorial scenes + 7 module intro MP4 videos with `.vtt` captions |

---

## 3. Cross-Cutting Systemic Audit Findings

### 3.1 Placement Test (`placement.json`) — Expert-Estimated, NOT Empirically Calibrated
- **Structure:** 18 deterministic 4-option MCQs (`A1: 3, A2: 3, B1: 3, B2: 3, C1: 6, C2: 0`; 3 per skill across 6 skills).
- **Audio Coverage:** Only **3 listening items** have audio (`audio_tr_place_01` [A1, 16.3s], `audio_tr_place_02` [B1, 26.1s], `audio_tr_place_03` [C1, 30.4s]); A2, B2, and C2 have **zero listening items**.
- **Productive Vacuum:** Speaking (3 items) and Writing (3 items) are tested solely via 4-option MCQs — **zero actual spoken or written production**.
- **Calibration Status:** `src/domain/personalization/TurkishCefrPlacement.ts` uses hardcoded heuristic cut-scores (`C1`: overall ≥ 88% & A1 ≥ 75% & B2 ≥ 65% & C1 ≥ 60%; `B2`: ≥ 75%; `B1`: ≥ 60%; `A2`: ≥ 40%). **These cut-scores are expert-estimated, NOT empirically calibrated** via IRT/Rasch modeling, anchor-item equating, or real learner norming pilots.
- **Hard C1 Ceiling:** `TurkishCefrPlacement.ts` maps C2 items into C1 and caps return type at `'A1' | 'A2' | 'B1' | 'B2' | 'C1'`. It **cannot place a learner into C2**.
- **Construct Misalignment:** Placement tests `-r ... -maz` at B1 (`q_tr_place_11`), `-maktan ziyade` at C1 (`q_tr_place_12`), and `geçmiş olsun` at A1 (`q_tr_place_01`) — none of which are explicitly taught in those respective modules.

### 3.2 Web & Flutter Speaking Capabilities (Platform Honesty)
- **Web (`TurkishExperienceWidgets.tsx`, `speechRecognitionSupport.ts`):** Uses browser `SpeechRecognition` (`tr-TR`), prioritizing on-device execution (`processLocally = true`) on Chromium 139+ and gating vendor cloud fallback behind an explicit `sessionStorage` consent dialog (`SPEAKING_PRIVACY.md`). Zero voice audio is recorded or stored on BilimYo‘l servers. **Crucially:** evaluation is **transcript keyword overlap only** — explicitly **NOT acoustic pronunciation, vowel-fronting (`ö/ü/ı`), stress, fluency, or spontaneous grammar assessment**. Firefox and unsupported WebViews have no microphone button at all.
- **Flutter Mobile (`turkish_experience_widgets.dart`, `mobile/pubspec.yaml`):** **No microphone or STT plugin is integrated** (`pubspec.yaml` includes `just_audio` only). Speaking Studio displays an honest disclosure notice and offers 1.0×/0.75× shadowing audio playback plus typed Turkish keyword comparison.
- **AI Speaking Partner:** Text-based 5-part coaching (`DemoAITutorService` / Yo‘lchi AI) — no live voice-to-voice spoken examiner.

### 3.3 Level Exit Checkpoints (`assessments.json`) — Productive Skill Deficit
All 6 level exit checkpoints (`lesson_tr_a1_99`–`lesson_tr_c2_99`) follow an identical 12-minute, 7-item template: 1 listening MCQ (29–46w clip), 1 reading MCQ (24–38w snippet), 1 grammar MCQ, 1 vocab MCQ, 1 "speaking" `conversation_completion` MCQ, 1 "writing" `fill_blank` (A1/B1/C1) or `error_correction` (A2/B2/C2), and 1 reinforcement MCQ. **Not a single level exit checkpoint requires free writing or spoken production** — making exit certification structurally unable to verify productive CEFR Can-Do mastery at any level.

### 3.4 Empirical Pipeline & Content-Integrity Findings
1. **RESOLVED — TYS Mock Listening Audio & Compiled Snapshot:** All 10 multi-speaker TYS Mock clips (`audio_tr_tys_l01.mp3`–`audio_tr_tys_l10.mp3`, 1,193 words, 646.13s / 10.77 min) have been synthesized and verified byte-identically across `media-manifest.json` (271 total MP3s), `public/lesson-media/turkish/`, and `mobile/assets/lesson_media/turkish/`, and `published.json` is freshly compiled with the full 86-step / 180-minute `lesson_tr_tys_99`.
2. **Unenforced `minWords` on Teaching Writing Prompts:** All 6 free `writing_prompt` items inside teaching lessons (`lesson_tr_b1_06`, `lesson_tr_b2_05`, `lesson_tr_b2_06`, `lesson_tr_c1_05`, `lesson_tr_c2_03`, `lesson_tr_tys_02`) mention target word counts in prose but omit the machine-enforced `minWords` JSON field (unlike `tys_mock_full.json`, which enforces `125` and `200`).
3. **Synthetic Voice Homogeneity:** All 271 rendered MP3 files across A1–C2 rely solely on 2 synthetic Microsoft Azure neural voices (`tr-TR-EmelNeural`, `tr-TR-AhmetNeural`) in clean acoustics — zero speaker diversity, zero regional accents, zero natural speech overlap or background noise.
4. **Flashcard Duplication:** 4 terms duplicate across levels (`dilekçe` ×3, `uyarmak` ×2, `öte yandan` ×2, `nitekim` ×2), trimming 144 cards to 139 unique headwords.

---

## 4. Level-by-Level 10-Dimension CEFR Audit (A1–C2)

---

### LEVEL A1 — Breakthrough (`tr_a1` / `m01_a1.json` + `lesson_tr_a1_99`)

- **Current Role:** Starter Foundation Spine (not a complete standalone A1 course)
- **Honest Coverage Estimate:** **`28%`**
- **Exact Counts:** 6 teaching lessons + 1 exit checkpoint = **7 lessons** · **78 min (1.30h)** vs 80–120 GLH · **24 flashcards** (24 unique) · **6 false friends** · **6 teaching readings (167w) + 1 checkpoint snippet (27w)** · **6 teaching dialogues (193w, 152.6s) + 1 checkpoint clip (29w, 19.97s)** · **6 Speaking Studios** · **6 controlled writing tasks (4 `fill_blank`, 2 `sentence_order`, 0 free)** · **42 teaching questions + 6 GrammarLab mini-checks + 7 checkpoint items**.

1. **CEFR Learning Outcomes (Can-Do Descriptors):**
   - *Covered:* Pronounce 29 Turkish letters (`ç, ğ, ı/İ, ö, ş, ü`); exchange greetings/hospitality pairs; give name, nationality, and student/job identity; tell clock time, days, and market prices; describe family/rooms with `var/yok` and `-da/-ta`; state daily routines in `-iyor`; order at cafés and ask yes/no availability questions.
   - *Missing:* Introduce third parties; give/record phone numbers, addresses, months, dates, and birthdays; fill out basic registration forms; describe appearance, clothing, colors, weather, and feelings; express likes (`-mayı sevmek`), wants (`-mak istemek`), and simple abilities (`-(y)abil-`); follow/give simple imperative instructions; handle basic public transit (`-a/-e`, `-dan/-den`, `ile`); communicate basic illness/pharmacy needs; write a short 40–60w personal bio/postcard independently.
2. **Prerequisite Knowledge:** Zero prior Turkish required; assumes Uzbek (Latin) or Russian (Cyrillic) literacy and audio playback. Uzbek L1 grants rapid cognate recognition and SOV comfort, but zero productive palatal/labial vowel harmony and high false-friend interference.
3. **Grammar Coverage:**
   - *Covered:* Alphabet/phonology (`ğ` lengthening, dotted `İ/i` vs dotless `I/ı`), 2-way harmony (`-lar/-ler` + 4 loanword exceptions), number + singular noun (`üç kitap`), `-lı/-li` origin, locative `-da/-de/-ta/-te` + `FıSTıKÇı ŞaHaP`, `var/yok`, time frames (`-ı geçiyor`, `-a var`), `-iyor` present continuous (vowel narrowing `bekliyor`, negative `-mıyor`), separate `mı/mi/mu/mü`.
   - *Missing Essential Turkish A1 Structures:* Full 6-person nominal copula (`ek-fiil`: `-ım/-sın/-Ø/-ız/-sınız/-lar`) & `değil` negation systematically; demonstratives (`bu/şu/o`, `bura/şura/ora`); full WH-question set (`kim, ne, nerede, nereye, nereden, ne zaman, hangi, niçin`); basic possessives (`benim/senin/onun` — pushed to A2); basic movement cases `-a/-e` and `-dan/-den` (pushed to A2); instrumental `ile / -(y)la` (used incidentally in audio, never taught); imperative (`emir kipi`: `gel/gelin/gelsin`); `-mak istemek`; ordinal & distributive numbers (`birinci`, `on beşer` — notably `on beşer` is tested in A1 checkpoint audio `audio_tr_a1_99` without being taught!); postpositions (`için, gibi, kadar, önce, sonra`); `-sız/-siz`; core conjunctions (`ve, ama, çünkü, ya da, de/da`).
4. **Active Vocabulary:** **24 flashcards** (24 unique) vs **~500 A1 benchmark (~4.8%)**.
   - *Missing Lexical Domains:* Months/seasons/weather, colors & basic descriptive adjectives, clothing, body parts & health/pharmacy, hobbies/sports, spatial prepositions (`yanında, üstünde, altında, arkasında`), school/office items, common professions, broad food/produce vocabulary, basic emotions, and ~80–100 high-frequency A1 core verbs.
5. **Reading Coverage & Gaps:** 6 tiny authentic micro-texts (21–44w, 167w total) + 27w checkpoint = **194 words total**. Only 1 MCQ each; lacks scanning timetables/menus, T/F/NG checks, and 80–150w simple personal profiles/postcards.
6. **Listening Coverage & Gaps:** 6 dialogues (152.6s) + 1 checkpoint (19.97s) = **2.88 minutes total** (plus normal/0.75× shadowing). Missing phonemic minimal-pair drills (`ı/i`, `o/ö`, `u/ü`, `c/ç`, `ğ`), number/spelling dictation, and station/shop announcements; checkpoint audio contains untaught `on beşer`.
7. **Speaking Coverage & Gaps:** 6 scripted single-turn studios + 1 checkpoint MCQ. Web offers privacy-gated `tr-TR` STT keyword overlap only (no acoustic feedback on Uzbek-critical `ö/ü/ı/ğ`); Flutter Mobile has **zero STT** (shadowing + typed text only). No multi-turn clarification/repair routines (`Tekrar eder misiniz?`) and no spoken exit test.
8. **Writing Coverage & Gaps:** **0 free writing tasks** (4 `fill_blank`, 2 `sentence_order`; checkpoint = 1 `fill_blank`). Missing form-filling, 40–50w bio/postcard writing, and systematic Turkish `İ/I` capitalization & proper-noun apostrophe drills.
9. **Real-Life Communication & Pragmatics (Uzbek L1):** Strong start on `Sen/Siz`, `Bey/Hanım` on first names, `Hoş geldiniz → Hoş bulduk`, `Kolay gelsin`, `abi/abla`, and 6 critical Uzbek false friends (`düşünmek`, `hazır`, `pazar`, `bekâr`, `çalışmak`, `merhamet`). Missing apologies (`Kusura bakmayın`), thanking responses (`Rica ederim`), clarification requests, holiday wishes, and Uzbek `menga yoqadi → hoşuma gidiyor` contrast.
10. **Assessment Coverage & Gaps:** 42 teaching items + 6 GrammarLab checks + 7 checkpoint items (`lesson_tr_a1_99`). Checkpoint has 1 item per skill with 0 free writing/speaking. Placement allocates 3 MCQs to A1 (1 audio-backed, 0 writing/reading/vocab at A1); cut-scores are **expert-estimated, NOT empirically calibrated**.

---

### LEVEL A2 — Waystage (`tr_a2` / `m02_a2.json` + `lesson_tr_a2_99`)

- **Current Role:** Core Morphological Foundation (not a complete standalone A2 course)
- **Honest Coverage Estimate:** **`26%`**
- **Exact Counts:** 6 teaching lessons + 1 exit checkpoint = **7 lessons** · **86 min (1.43h)** vs 100–120 incremental GLH (180–220h cum.) · **24 new flashcards (48 cum. unique)** · **7 false friends** · **6 teaching readings (232w) + 1 checkpoint snippet (24w)** · **6 teaching dialogues (340w, 224.0s) + 1 checkpoint clip (36w, 22.88s)** · **6 Speaking Studios** · **6 controlled writing tasks (4 `fill_blank`, 2 `sentence_order`, 0 free)** · **42 teaching questions + 6 GrammarLab mini-checks + 7 checkpoint items**.

1. **CEFR Learning Outcomes (Can-Do Descriptors):**
   - *Covered:* Ask/give metro & street directions with case inflection; describe home/possessions with noun compounds; narrate witnessed (`-dı`) vs hearsay/mirative (`-mış`) travel events; handle airport check-in & future plans (`-(y)acak`); compare goods (`daha/en`) and bargain politely; state habits, polite requests (`geniş zaman`), and basic opinions (`Bence`).
   - *Missing:* Express ability, possibility, and polite permission (`-(y)abil-` / `-(y)ama-`); describe past states and childhood (`ek-fiil idi/imiş`); manage doctor/hospital/pharmacy visits and everyday emergencies; make, accept, and decline invitations; describe job/school routines and personal timelines; write connected 60–100w personal emails, invitations, or past-trip narratives.
2. **Prerequisite Knowledge:** Solid command of A1 alphabet, 2-way/4-way harmony, `FıSTıKÇı ŞaHaP`, `-da`, `var/yok`, `-iyor`, `mı/mi`. *Continuity gap:* Because `m01_a1` omits basic possessives and `-a/-dan`, learners face an abrupt morphological jump in `lesson_tr_a2_01` and `lesson_tr_a2_02`.
3. **Grammar Coverage:**
   - *Covered:* Accusative (`-ı`), dative (`-a`), ablative (`-dan`), consonant softening (`p/ç/t/k → b/c/d/ğ`), verb-case traps (`sormak -a`, `binmek -a`, `inmek -dan`), `iyelik` + definite/indefinite/chained `isim tamlamaları` + mandatory buffer `-n-`, `-dı` vs `-mış`, `-(y)acak` (`k→ğ`), `daha/en`, `geniş zaman` (`-r/-ar/-ır`, 1st-person `-mam/-mem`).
   - *Missing Essential Turkish A2 Structures:* **`-(y)abil-` / `-(y)ama-` ability/possibility** (glaring omission — not systematically taught in ANY module A1–C2!); **nominal past & evidential copula (`ek-fiil -ydı/-ymiş`: `hastaydım, evdeydik, güzelmiş, yoktu, vardı`)**; basic temporal connectors (`-madan önce`, `-dıktan sonra`, `-a kadar`, `-dan beri`); locative/pronominal `-ki` (`masadaki, benimki, yarınki`); reflexive `kendi` & indefinites (`herkes, kimse, hiçbir, bazıları`); derivational `-cı/-lık/-lı/-sız`; postpositions (`gibi, kadar, göre, hakkında, yüzünden`); core conjunctions (`çünkü, hem...hem, ne...ne, ya...ya`); direct speech `diye/dedi`; vowel drop (`Ünlü Düşmesi`: `şehir→şehri, vakit→vakti, burun→burnu` — only appears once in C2 `hüküm→hükmü`!).
4. **Active Vocabulary:** **24 new / 48 cumulative unique flashcards** vs **~1,000 A2 cumulative benchmark (~4.8%)**.
   - *Missing Lexical Domains:* Healthcare/symptoms/pharmacy, invitations & Turkish holidays, jobs/workplaces, school/university subjects, personality & physical traits, sports/cinema/music, nature/geography, household appliances & repairs, everyday tech/apps, municipal/postal services.
5. **Reading Coverage & Gaps:** 6 short passages (29–52w, 232w total) + 24w checkpoint = **256 words total** (vs 100–200w per authentic A2 text). Single MCQ per text; no biographical sketches, event brochures, or multi-detail email comprehension.
6. **Listening Coverage & Gaps:** 6 dialogues (224.0s) + 1 checkpoint (22.88s) = **4.11 minutes total**. **0 A2 listening items in `placement.json`**. Lacks airport/train announcements, weather forecasts, and voicemail messages.
7. **Speaking Coverage & Gaps:** 6 single-turn studios + 1 checkpoint MCQ. Web = keyword overlap only (no pronunciation grading); Flutter = no STT (typed text only). Missing 1-minute past-weekend/hometown monologues and problem-solving transactional turns.
8. **Writing Coverage & Gaps:** **0 free writing tasks** across all 7 A2 lessons (4 `fill_blank`, 2 `sentence_order`; checkpoint = 1 `error_correction`). No A2 email, invitation, apology note, or short connected past narrative.
9. **Real-Life Communication & Pragmatics (Uzbek L1):** Rich coverage of `İstanbulkart`/esnaf norms, `Hayırlı olsun, güle güle oturun`, `İyi yolculuklar`, bazaar bargaining, `Rica ederim` vs `Rica etsem`, and 7 top Uzbek false friends (`düşmek/inmek`, `ocak`, `kızmak/ısınmak`, `varmak/gitmek`, `acayip/harika`, `nazik/kırılgan`, `sanmak/saymak`). Missing `geçmiş olsun` (tested in placement!), `başınız sağ olsun`, `tebrik ederim`, and systematic verb-case regime drills (`bakmak -a` vs `izlemek -ı`, `korkmak -dan`, `başlamak -a`).
10. **Assessment Coverage & Gaps:** 42 teaching items + 6 GrammarLab checks + 7 checkpoint items (`lesson_tr_a2_99`, 0 free writing/speaking). Placement includes 3 A2 MCQs (vocab, reading, writing; 0 listening/grammar/speaking) with **expert-estimated, non-calibrated** cut-scores.

---

### LEVEL B1 — Threshold (`tr_b1` / `m03_b1.json` + `lesson_tr_b1_99`)

- **Current Role:** Core Intermediate Syntax Spine (not a standalone B1 course)
- **Honest Coverage Estimate:** **`22%`**
- **Exact Counts:** 6 teaching lessons + 1 exit checkpoint = **7 lessons** · **91 min (1.52h)** vs 150–180 incremental GLH (350–400h cum.) · **24 new flashcards (72 cum. unique)** · **6 false friends** · **6 teaching readings (303w) + 1 checkpoint snippet (31w)** · **6 teaching dialogues (371w, 234.4s) + 1 checkpoint clip (37w, 25.11s)** · **6 Speaking Studios** · **6 writing tasks (3 `fill_blank`, 2 `sentence_order`, 1 free `writing_prompt`)** · **42 teaching questions + 6 GrammarLab mini-checks + 7 checkpoint items**.

1. **CEFR Learning Outcomes (Can-Do Descriptors):**
   - *Covered:* Link sequential/simultaneous actions using core converbs (`-(y)ip, -(y)arak, -madan, -(y)ınca, -ken`); state obligations (`-malı`, `-mam lazım`) and proposals (`-(y)alım`); express real/counterfactual conditions (`-sa/-saydı`, `Keşke`, `Yerinde olsam`); follow short news with `hikâye/rivayet` compound tenses; separate cause (`-dığı için`), result (`bu yüzden`), and contrast (`oysa/halbuki`, `-a rağmen`); conduct basic phone/bank/service inquiries and draft a short service email.
   - *Missing:* Follow extended 3–5 minute podcasts/interviews/lectures on familiar topics; read 250–450w articles/stories; describe film/book plots, dreams, and ambitions in sustained speech; resolve travel/consumer/medical complications; write connected multi-paragraph narratives, opinion essays, CVs, and complaints; use introductory relative clauses and passive voice in everyday B1 speech.
2. **Prerequisite Knowledge:** A1–A2 case/tense mastery. *Continuity gap:* Assumes `-(y)abil-` (e.g., `bulabilirsin` in `lesson_tr_b1_03` speaking) and nominal past `idi/imiş` which were never explicitly taught in `m02_a2`.
3. **Grammar Coverage:**
   - *Covered:* Converbs `-(y)ip`, `-(y)arak`, `-madan`, `-(y)ınca`, invariant `-ken`; necessity `-malı/-mam lazım` & optative `-(y)ayım/-(y)alım`; conditional `-sa/-ırsa/-saydı` + `Keşke`; compound `hikâye` (`-ıyordu, -mıştı`) & `rivayet` (`-ıyormuş, -acakmış`); verbal nouns (`-mak/-ma/-(y)ış`) + `-dığı için` vs `-mak için`, `oysa/halbuki`, `-a rağmen`; introductory causative (`açtırmak`).
   - *Missing Essential Turkish B1 Structures:* Additional converbs (`-r ... -maz` — **tested in placement `q_tr_place_11` despite being untaught!**, `-(y)alı beri`, `-dıkça`, `-ıncaya kadar`, `-(y)a ... -(y)a`); epistemic modality (`-mış olabilir`, `-yor olmalı`, `-dır` duration/certainty `üç yıldır`); introductory passive (`edilgen`) & subject participle (`-an/-en`, deferred entirely to B2); **descriptive compound verbs (`Kurallı Birleşik Fiiller`: `-ıvermek`, `-akalmak`, `-adurmak`, `-agelmek`, `-ayazmak`)**; reciprocal `birbir-`; systematic `diye` clauses; expanded connectors (`madem, gerçi, yoksa, üstelik, ayrıca, aksi hâlde, demek ki`).
4. **Active Vocabulary:** **24 new / 72 cumulative unique flashcards** vs **~2,000 B1 cumulative benchmark (~3.6%)**.
   - *Missing Lexical Domains:* Healthcare/mental well-being, environment/sustainability, Turkish culture/cinema/heritage, job hunting/CV/interviews, consumer rights & formal complaints, social media/digital safety, community/volunteering, and ~1,000 high-frequency B1 abstract nouns, verbs, and collocations.
5. **Reading Coverage & Gaps:** 6 short texts (40–64w; **51w average**, 303w total) + 31w checkpoint = **334 words total** — 4× to 7× shorter than standard CEFR B1 passages (200–350w). Single MCQ per text; no heading matching or multi-paragraph narrative tracking.
6. **Listening Coverage & Gaps:** 6 dialogues (234.4s) + 1 checkpoint (25.11s) = **4.33 minutes total** (plus 1 placement clip `audio_tr_place_02`). Lacks 2–4 minute interviews, radio panels, workplace meetings, and non-studio speaker variety.
7. **Speaking Coverage & Gaps:** 6 single-turn studios + 1 checkpoint MCQ. Web = keyword overlap only; Flutter = no STT. Missing 2-minute sustained personal/opinion monologues and multi-turn problem-solving roleplays.
8. **Writing Coverage & Gaps:** Only **1 free `writing_prompt`** (`lesson_tr_b1_06`: 4–5 sentence service email, self-assessed with 3 rubric checkboxes, **no enforced `minWords` in JSON**); checkpoint = 1 `fill_blank`. Missing personal narratives (120–150w), opinion paragraphs, reviews, CVs, and complaint letters.
9. **Real-Life Communication & Pragmatics (Uzbek L1):** Effective coverage of KYK dorms, `İyi çalışmalar`, empathetic advice, TRT/NTV listening habits, FAST banking notes, invariant `-ken` (never `*-kan`), `-dığı için` vs `-mak için`, and 6 Uzbek false friends (`yurt`, `uyarmak/uyandırmak`, `fark etmek`, `duymak/hissetmek`, `tartışmak`, `arıza/dilekçe`). Missing complaint diplomacy, job-interview pragmatics, conversational backchanneling (`Aynen, Haklısın, Öyle mi?`), and Uzbek auxiliary-verb equivalents of Turkish *kurallı birleşik fiiller*.
10. **Assessment Coverage & Gaps:** 42 teaching items + 6 GrammarLab checks + 7 checkpoint items (`lesson_tr_b1_99`, 0 free writing/speaking). Placement includes 3 B1 MCQs (1 audio-backed, plus untaught `-r ... -maz`); cut-scores are **expert-estimated, NOT empirically calibrated**.

---

### LEVEL B2 — Vantage (`tr_b2` / `m04_b2.json` + `lesson_tr_b2_99`)

- **Current Role:** Upper-Intermediate Syntax & TYS B2 Writing Foundation (not a standalone B2 programme)
- **Honest Coverage Estimate:** **`20%`**
- **Exact Counts:** 6 teaching lessons + 1 exit checkpoint = **7 lessons** · **96 min (1.60h)** vs 180–200 incremental GLH (500–600h cum.) · **24 new flashcards (95 cum. unique; `dilekçe` repeats from B1)** · **6 false friends** · **6 teaching readings (289w) + 1 checkpoint snippet (38w)** · **6 teaching dialogues (331w, 212.8s) + 1 checkpoint clip (45w, 28.90s)** · **6 Speaking Studios** · **6 writing tasks (3 `fill_blank`, 1 `sentence_order`, 2 free `writing_prompt`)** · **42 teaching questions + 6 GrammarLab mini-checks + 7 checkpoint items**.

1. **CEFR Learning Outcomes (Can-Do Descriptors):**
   - *Covered:* Distinguish subject (`-an/-en`) vs object/possessed (`-dık`, `-(y)acak`) relative participles; produce passive, reflexive, reciprocal, causative, and double-causative voices; report statements, promises, requests, and yes/no questions in formal indirect speech; interpret simple trend charts (`buna karşılık`, `öte yandan`) in 90–120w; draft a formal `dilekçe` and corporate email (`arz etmek` vs `rica etmek`).
   - *Missing:* Comprehend extended complex 400–700w technical/abstract texts; follow 5–10 minute lectures, panel debates, and news documentaries; sustain spontaneous multi-turn argumentation and negotiation with native speakers; write 180–250w for-and-against essays, problem-solution reports, and critical reviews; self-correct fossilized errors across registers.
2. **Prerequisite Knowledge:** Secure B1 syntax and vocabulary. *Density warning:* `m04_b2` compresses four huge Turkish grammatical systems (all participles, all 4 voices + double causative, full indirect speech, and formal writing) into just 6 lessons (84 minutes total), leaving minimal consolidation practice per system.
3. **Grammar Coverage:**
   - *Covered:* `-an/-en` vs `-dık + iyelik` / `-(y)acak + iyelik` (Uzbek `-gan` contrast), `edilgen` (`-ıl/-in/-n`, impersonal passive), `dönüşlü`, `işteş`, `ettirgen` (`-dır/-t/-ır` + agent `-a` + double `yaptırtmak`), `dolaylı anlatım` (`-dığını söyledi`, `-(y)acağını belirtti`, `-masını istedi`, `-(y)ıp -madığını`), comparative connectors, `dilekçe` formulaics.
   - *Missing Essential Turkish B2 Structures:* Adjectival/headless `-mış / -acak / -maz / -ası` participles (`çözülmüş sorun`, `yapılacak işler`); concessive clauses (`-dığı hâlde`, `-masına rağmen`, `-makla birlikte`, `ne kadar ... -sa da`); formal conditionals (`-dığı takdirde`, `-madığı sürece`, `-ması şartıyla`, `aksi takdirde`); purpose/result clauses (`-mak üzere`, `-ması amacıyla`, `o kadar ... ki`); manner/proportion clauses (`-dığı gibi`, `-dığı kadarıyla`, `-dığına göre`, `-mış gibi`, `-maktansa`); passive-causative stacking (`hazırlatılmak`, `incelettirilmek`); reported WH-questions (`nerede oturduğunu sordu`); systematic TDK orthography/punctuation (`de/da`, `ki`, `SOMBAHÇEMİ`, `â/î/û`, semicolon); academic nominalization chains (`-ması nedeniyle`, `-masının ardından`).
4. **Active Vocabulary:** **24 new / 95 cumulative unique flashcards** vs **~3,500–4,000 B2 benchmark (~2.5%)**.
   - *Missing Lexical Domains:* Economics/finance/labor market, science/AI/cybersecurity, climate/urban policy, media literacy/misinformation, psychology/education/sociology, civic/legal basics, arts/architecture/criticism, and core B2 verb-noun collocations (`önlem almak`, `yol açmak`, `katkıda bulunmak`, `göz önünde bulundurmak`, `sonuç doğurmak`).
5. **Reading Coverage & Gaps:** Teaching B2 passages average **48 words** (37–55w; 289w total) + 38w checkpoint = **327 words total** — severely under-length for CEFR B2 (350–600w/text). Substantive 205–248w B2–C1 passages exist ONLY in `tys_mock_full.json`.
6. **Listening Coverage & Gaps:** 6 dialogues (212.8s) + 1 checkpoint (28.90s) = **4.03 minutes total**. **0 B2 listening items in `placement.json`**. Missing extended news features, debates, and university mini-lectures.
7. **Speaking Coverage & Gaps:** 6 single-turn studios + 1 checkpoint MCQ. Web = keyword overlap only; Flutter = no STT. Missing 2–3 minute pros/cons defenses, spontaneous counter-questioning, and workplace negotiation simulations.
8. **Writing Coverage & Gaps:** **2 free self-assessed `writing_prompt` tasks** (`lesson_tr_b2_05` chart commentary 90–120w; `lesson_tr_b2_06` internship email 70–110w), both with 3 rubric checkboxes and **no enforced `minWords` in JSON**; checkpoint = 1 `error_correction`. Missing 180–220w argumentative essays, reports, and critical reviews.
9. **Real-Life Communication & Pragmatics (Uzbek L1):** Strong cultural notes on backward participle parsing, impersonal signage (`Girilmez`), service causatives (`saçımı kestirdim`), journalistic attribution, Turkish `%42` placement & `faiz` trap, `e-Devlet/EBYS` petitions, and 6 false friends (`anlatmak`, `saklamak/korumak`, `işletmek/kullanmak`, `aktarmak/aramak`, `karşılamak/karşı çıkmak`, `arz etmek/şikâyet etmek`). Missing workplace negotiation, disagreement escalation, and UZ↔TR professional mediation.
10. **Assessment Coverage & Gaps:** 42 teaching items + 6 GrammarLab checks + 7 checkpoint items (`lesson_tr_b2_99`, 0 free writing/speaking). Placement has 3 B2 MCQs (vocab, reading, writing; 0 listening/grammar/speaking) with **expert-estimated, non-calibrated** thresholds.

---

### LEVEL C1 — Effective Operational Proficiency (`tr_c1` / `m05_c1.json` + `lesson_tr_c1_99`)

- **Current Role:** Introductory C1 Academic & TYS Bridge (**5 selected lessons** — explicitly NOT a standalone C1 programme)
- **Honest Coverage Estimate:** **`12%`** standalone (`tr_c1`) · **`~16%`** combined with `tr_tys` + TYS Mock for exam-format readiness
- **Exact Counts:** 5 teaching lessons + 1 exit checkpoint = **6 lessons** · **88 min (1.47h)** vs 200–250 incremental GLH (700–850h cum.) · **20 new flashcards (114 cum. unique A1–C1; `uyarmak` repeats from B1)** · **5 false friends** · **5 teaching readings (304w) + 1 checkpoint snippet (36w)** · **5 teaching dialogues (322w, 194.6s) + 1 checkpoint clip (40w, 26.98s)** · **5 Speaking Studios** · **5 writing tasks (2 `fill_blank`, 2 `sentence_order`, 1 free `writing_prompt`)** · **35 teaching questions + 5 GrammarLab mini-checks + 7 checkpoint items**.

1. **CEFR Learning Outcomes (Can-Do Descriptors):**
   - *Covered:* Parse short Turkish research abstracts (*Öz*); recognize a curated handful of idioms (`gözden kaçırmak, ele almak, kulağına küpe olmak`) and 3 proverbs; decode institutional formulas (`-mış bulunmaktadır`, `-ması beklenmektedir`) and diplomatic hedging; deliver a short panel concession (`Her ne kadar ... -sa da`, `-makla birlikte`); follow a 4-paragraph 200+w TYS C1 essay template.
   - *Missing:* Comprehend long, demanding 700–1,500+w authentic texts across disciplines and detect implicit bias/stance; follow extended unscripted academic lectures and multi-speaker roundtables; deliver fluent 5–10 minute presentations with spontaneous probing Q&A; produce sustained 300–600w literature syntheses, policy briefs, and complex reports; command wide idiomatic, colloquial, and scholarly registers; mediate conflicting sources across languages.
2. **Prerequisite Knowledge:** Genuine operational B2 mastery (~3,500–4,000 words). *Continuity warning:* Completing BilimYo‘l A1–B2 alone (95 unique flashcards, ~4.9h) does **not** equip a learner with authentic B2 readiness before entering `m05_c1`.
3. **Grammar Coverage:**
   - *Covered:* Academic derivation (`-sal/-sel`), scholarly `-maktadır`, academic connectors (`bu bağlamda, nitekim, dolayısıyla, söz konusu`), `deyim` vs `atasözü` conjugation rules, institutional forms (`-mış bulunmaktadır`, `-ması beklenmektedir`, `-makta olup`, `itibarıyla`, `hususunda`), concessive counter-argumentation (`Her ne kadar ... -sa da`, `-makla birlikte`).
   - *Missing Essential Turkish C1 Structures:* Deep nominalization chains (`-ması nedeniyle`, `-masından ötürü`, `-ması bakımından`, `-ması açısından`); high-register converbs (`-maksızın/-meksizin`, `-dığı ölçüde`, `-casına/-cesine`, `-mışçasına`, **`-maktan ziyade` — tested in placement `q_tr_place_12` but untaught in `m05_c1`!**); formal correlatives & discourse markers (`gerek...gerekse`, `başta...olmak üzere`, `gelgelelim`, `kaldı ki`, `şu hâlde`, `binaenaleyh`); ellipsis & macro-level anaphora; nuanced modal layering (`-acak değildir`, `-ıyor olsa gerek`, `-mış olsa gerek`); nested participle-passive-causative periods; Ottoman-origin formal postpositions (`nezdinde, müteakip, mukabil, nazaran, binaen`).
4. **Active Vocabulary:** **20 new / 114 cumulative unique flashcards (123 incl. `tr_tys`)** vs **~6,000+ C1 benchmark (~1.9%–2.1%)**.
   - *Missing Lexical Domains:* Turkish Academic Word List (500+ scholarly lemmas), 300+ active idioms/proverbs (only 4 flashcards currently), disciplinary vocabularies (public policy, macroeconomics, sociology, STEM/AI ethics, ecology, history, literary criticism, law/diplomacy), register-graded synonym triads, and scholarly collocation networks.
5. **Reading Coverage & Gaps:** Teaching C1 passages average **61 words** (56–68w; 304w total) + 36w checkpoint = **340 words total** — roughly 1/10th authentic C1 text length (600–1,200+w). Longer B2–C1 reading (1,769w across 8 texts) appears only in `tys_mock_full.json`.
6. **Listening Coverage & Gaps:** 5 dialogues (194.6s) + 1 checkpoint (26.98s) = **3.69 minutes total** (plus 1 placement clip `audio_tr_place_03`). Zero 5–10 minute academic lectures, panel debates, idiomatic podcasts, or varied native voices.
7. **Speaking Coverage & Gaps:** 5 single-sentence studios + 1 checkpoint MCQ. Web STT keyword overlap cannot assess C1 fluency, cohesion, lexical precision, or prosody; Flutter has zero STT. Missing 5-minute presentations and spontaneous academic Q&A.
8. **Writing Coverage & Gaps:** Only **1 free self-assessed `writing_prompt`** (`lesson_tr_c1_05`: 200+w essay, 3 checkboxes, **no enforced `minWords` in JSON**); checkpoint = 1 `fill_blank`. Missing multi-source synthesis, literature reviews, policy briefs, and revision/paraphrasing workshops.
9. **Real-Life Communication & Pragmatics (Uzbek L1):** Valuable orientation to `DergiPark`, `YÖK Tez Merkezi`, `Resmî Gazete`, panel hedging, and 5 false friends (`gelişmek/anlaşmak`, `kandırmak/tatmin etmek`, `uyarmak` [repeated from B1], `sorgulamak`, `gerekçe`) + `eklenmek/katılmak` transfer. Missing conference Q&A pragmatics, peer-review correspondence, `Türkiye Bursları` grant interviews, and archaic-register traps for Uzbek speakers.
10. **Assessment Coverage & Gaps:** 35 teaching items + 5 GrammarLab checks + 7 checkpoint items (`lesson_tr_c1_99`, 0 essay/speaking). Placement devotes 6 MCQs to C1 (its hard maximum ceiling) with **expert-estimated, non-calibrated** cut-scores.

---

### LEVEL C2 — Mastery (`tr_c2` / `m06_c2.json` + `lesson_tr_c2_99`)

- **Current Role:** Introductory C2 Stylistics & Discourse Sampler (**4 selected lessons** — explicitly NOT a standalone C2 mastery programme)
- **Honest Coverage Estimate:** **`6%`**
- **Exact Counts:** 4 teaching lessons + 1 exit checkpoint = **5 lessons** · **72 min (1.20h)** vs 250–350 incremental GLH (1,000–1,200+h cum.) · **16 new flashcards (129 cum. unique A1–C2; 139 incl. TYS; `nitekim` repeats from C1)** · **5 false friends** · **4 teaching readings (282w) + 1 checkpoint snippet (31w)** · **4 teaching dialogues (283w, 155.4s) + 1 checkpoint clip (46w, 25.32s)** · **4 Speaking Studios** · **4 writing tasks (2 `fill_blank`, 1 `sentence_order`, 1 free `writing_prompt`)** · **28 teaching questions + 4 GrammarLab mini-checks + 7 checkpoint items**.

1. **CEFR Learning Outcomes (Can-Do Descriptors):**
   - *Covered:* Recognize 7 pragmatic/irony particles (`hani, sanki, meğer, nitekim, üstelik, bilakis, şöyle dursun`); analyze stylistic focus in `devrik cümle` and short philosophical tropes; read/draft a brief commercial contract memo (`işbu, mücbir sebep, saklı kalmak kaydıyla, fesih`); apply selected synthesis idioms (`buradan hareketle, ortak payda, şerh düşmek`).
   - *Missing:* Effortless comprehension of virtually everything heard or read across canonical/contemporary literature, scholarly monographs, legal statutes, satire, rapid overlapping debate, and regional dialects; coherent multi-source synthesis and critique; spontaneous, razor-precise expression of irony, nuance, understatement, and cultural allusion; publication-grade essays, legal/policy drafting, and Uzbek↔Turkish↔Russian cross-linguistic mediation; mastery of sociolinguistic/colloquial/regional variation.
2. **Prerequisite Knowledge:** Full operational C1 mastery (6,000+ active words, sustained scholarly fluency). Completing BilimYo‘l A1–C1 alone (114 unique flashcards, 6.75h) leaves an immense gap before C2; `m06_c2` serves honestly only as a conceptual C2 taster or refresher for already-advanced users.
3. **Grammar Coverage:**
   - *Covered:* Selected pragmatic particles (`meğer, nitekim, bilakis, üstelik, hani, sanki, şöyle dursun`), `kurallı` vs `devrik cümle` & rhetorical questions/ellipsis, legal contract clauses (`saklı kalmak kaydıyla, hâlinde, uyarınca`, `hüküm→hükmü`), nominalization paraphrase.
   - *Missing Essential Turkish C2 Structures:* Full pragmatic particle inventory (`sentence-final ki`, emphatic `ya`, `bari, işte, hele, sözde, güya, mademki, meğerki, artık, hatta, demek ki, yoksa, acaba, ne de olsa`); complete information-structure syntax (pre-verbal focus, clefts, scrambling, post-verbal backgrounding); fine evidential/mirative/ironic aspect layering (`-mış` admirative/ironic shifts, epistemic `-acak`, gnomic `-r`); Ottoman/literary prose syntax; comprehensive statutory/legal drafting syntax; fast-speech morphophonological reductions & regional/colloquial morphosyntax recognition; publication-grade editorial punctuation & rhythm.
4. **Active Vocabulary:** **16 new / 129 cumulative unique A1–C2 flashcards (139 incl. TYS)** vs **~10,000+ C2 benchmark (~1.3%–1.4%)**.
   - *Missing Lexical Domains:* Near-native connotative synonym sets across thousands of lemmas, canonical literary/philosophical/scientific/legal lexicons, 500+ idioms/proverbs/cultural allusions (Nasreddin Hoca, Yeşilçam, canonical Turkish literature), colloquial/satirical/regional idioms, and *öztürkçe* vs Arabic/Persian stylistic doublets (`yanıt/cevap`, `olanak/imkân`, `koşul/şart`, `saptamak/tespit etmek`, `erek/gaye`).
5. **Reading Coverage & Gaps:** **Total C2 reading is only 313 words** across the entire level (4 micro-excerpts of 64–75w + 31w checkpoint) — less than half a single page! Zero unadapted literary fiction/essays (1,000–2,500+w), legal statutes, satire, scholarly monographs, or multi-document synthesis.
6. **Listening Coverage & Gaps:** 4 dialogues (155.4s) + 1 checkpoint (25.32s) = **3.01 minutes total**, all clean studio synthetic `Emel`/`Ahmet` TTS. Zero rapid unscripted debate, overlapping turns, sarcasm prosody, comedy/satire, documentaries, or non-Istanbul dialects.
7. **Speaking Coverage & Gaps:** 4 single-sentence studios + 1 checkpoint MCQ. Web = keyword overlap only; Flutter = no STT. Zero spontaneous C2 moderation, negotiation defense, or live cross-linguistic interpreting/mediation.
8. **Writing Coverage & Gaps:** Only **1 free self-assessed `writing_prompt`** (`lesson_tr_c2_03`: 130–160w negotiation memo, 3 checkboxes, **no enforced `minWords` in JSON**); checkpoint = 1 `error_correction`. Zero 500–800w critical/scholarly essays, multi-source policy briefs, stylistic transpositions, or publication-grade translation/editing.
9. **Real-Life Communication & Pragmatics (Uzbek L1):** Thoughtful notes on subtle irony (*ince alay*), Nurullah Ataç's `devrik cümle` legacy, `güven ilişkisi` business culture, `şerh düşmek` dissent, and 5 false friends (`bilakis/belki`, `manidar/anlamlı`, `deneme/deney`, `dava/tedavi`, `isabetli`) + `kâr/kar`. Missing sociolinguistic code-switching, humor/wordplay pragmatics, deep cultural allusions, and UZ↔TR↔RU professional mediation.
10. **Assessment Coverage & Gaps:** 28 teaching items + 4 GrammarLab checks + 7 checkpoint items (`lesson_tr_c2_99`, 0 essay/speaking). **Placement has ZERO C2 items and `TurkishCefrPlacement.ts` caps output at `C1`.** No C2 mock exam, portfolio, or calibrated defense rubric exists.

---

## 5. Official TYS (B2–C1) Alignment Audit (`tr_tys` + `tys_mock_full.json`)

**Verified Against:** Yunus Emre Enstitüsü *TYS Uygulama Yönergesi (2026-11-23)* (3 sessions · 180 min · 80 tasks · 100 pts · B2 = 46–69 & all 4 minimums; C1 = 70–100 & all 4 minimums).  
**Format Fidelity Estimate (1 full playable mock form):** **`75%`** · **Overall TYS Exam-Bank Readiness Estimate:** **`30%`**

| Session & Section | Official YEE Spec | Current BilimYo‘l Implementation (`m07_tys` + `tys_mock_full.json`) | Verified Strengths | Critical Gaps |
|---|---|---|---|---|
| **1. Oturum · Okuma** | 40Q · 60m · 25 pts (min ≥ 8) | Strategy lesson `lesson_tr_tys_01` + **8 original passages (205–248w, 1,769w total) × 5 MCQ = 40Q** | Authentic B2–C1 academic/civic topics; exact 40Q count & min ≥ 8 enforced in `tysScoring.ts` | Only 1 mock form; avg 221w slightly shorter than longer 300–450w C1 texts; linear score (not MTT/Rasch) |
| **1. Oturum · Dinleme** | 30Q · 45m · 25 pts (min ≥ 6) | Strategy lesson `lesson_tr_tys_01` + **10 rendered multi-speaker neural Turkish clips (`audio_tr_tys_l01..l10`, 1,193w, 646.13s / 10.77 min) × 3 MCQ = 30Q** | Authentic academic/museum/radio/workplace scenarios; all 10 MP3s verified across Web & Flutter; exact 30Q count & min ≥ 6 enforced | 2 synthetic voices only (clean studio acoustics); only 1 mock form |
| **2. Oturum · Yazma** | 2 tasks (≥125w, ≥200w) · 60m · 25 pts (min ≥ 16) | Strategy lesson `lesson_tr_tys_02` + **Task 1 (≥125w dilekçe, 10 pts) + Task 2 (≥200w essay, 15 pts)** | Strict `minWords` zeroing rule in `tysScoring.ts`; 4-criterion rubrics; min ≥ 16 enforced | **100% self-assessed** (high self-inflation risk on 25 pts); `hasSampleAnswer = false` on both mock tasks; no Task 1 chart variant in mock |
| **3. Oturum · Konuşma** | 8 tasks (1 Indep ~5m + 7 Inter ~10m) · 15m · 25 pts (min ≥ 16) | Strategy lesson `lesson_tr_tys_03` + **1 independent (60s prep + 120s speak, 10 pts) + 7 progressive B2–C1 prompts (15/7 pts each)** | Exact 1+7 structure with sample answers & 4-criterion rubrics; min ≥ 16 enforced | **100% self-assessed** (50% of total exam self-scored combined with Writing); no Flutter STT & no Web pronunciation/fluency grading; independent window 3m vs official ~5m |

**Ethical Transparency Win:** `tysScoring.ts` and `m07_tys.json` clearly disclose that BilimYo‘l uses an internal linear approximate scale (**not** official MTT/Rasch scaling), that Writing and Speaking are self-assessed, and that BilimYo‘l does **not** issue official YEE certification.

---

## 6. Non-Breaking Modular Expansion Roadmap

### ID Preservation Contract
All existing **7 module IDs** (`tr_a1`–`tr_tys`), **43 lesson IDs** (`lesson_tr_*`), **144 flashcard IDs**, and roadmap node IDs remain **100% immutable**. All new modules append via suffixed module IDs (`tr_a1_b`, `tr_a1_c`, …, `tr_tys_c`) and additive lesson IDs (`lesson_tr_a1_07+`, etc.) inserted *before* each level's `*_99` exit checkpoint.

### Complete Proposed Module Matrix (+20 Modules · +146 Lessons · +7,440 Target Active Vocab)

| Priority | Level | Proposed Module ID | Module Title | Target Lessons | Target Vocab | Primary Gaps Closed |
|---|---|---|---:|---:|---:|---|
| **P0** | A1 | `tr_a1_b` | A1.2 · Shaxsiy Ma’lumotlar, Buyruq Mayli, Egalik va Shahar Harakati | 8 | 180 | Full `ek-fiil` & `değil`, `bu/şu/o`, WH-questions, imperative, basic possessives, `-a/-dan/ile`, weather/clothes/health, A1 form & 50w writing |
| **P1** | A1 | `tr_a1_c` | A1.3 · Qiziqishlar, Xohish (`-mak istemek`), Bo‘sh Vaqt va A1 Amaliyot | 8 | 220 | `-mak istemek`/`sevmek`, hobbies/sports, spatial prepositions, minimal-pair phonetics, dictation listening, 80–120w A1 reading & productive A1 exit |
| **P0** | A2 | `tr_a2_b` | A2.2 · Imkoniyat (`-(y)abil-`), O‘tgan Holat (`idi/imiş`), Sog‘liq va Xizmatlar | 8 | 240 | **`-(y)abil-` / `-(y)ama-`**, **nominal past `-ydı/-ymiş`**, doctor/pharmacy + `geçmiş olsun`, `ünlü düşmesi`, `-ki`/`kendi`, temporal clauses, 70–100w A2 email |
| **P1** | A2 | `tr_a2_c` | A2.3 · Kasb, Ta’lim, Media, Gumon Olmoshlari va A2 Integratsiya | 8 | 260 | Indefinites, postpositions/conjunctions, jobs/school/emotions/tech, 15 Uzbek verb-case contrasts, 120–180w readings & announcements, productive A2 exit |
| **P0** | B1 | `tr_b1_b` | B1.2 · Kengaytirilgan Ravishdoshlar, Kurallı Birleşik Fiiller va Muammolar | 8 | 280 | `-r...-maz`, `-(y)alı beri`, `-dıkça`, `kurallı birleşik fiiller`, epistemic modals, `diye`/`birbir-`, health/complaints, 200–300w readings, 120–150w essays |
| **P1** | B1 | `tr_b1_c` | B1.3 · Karyera, CV, Ekologiya, Turk Madaniyati va B1→B2 Ko‘prik | 8 | 320 | CV/interviews, introductory passive & `-an/-en`, ecology/culture/social media, backchanneling, 2-min monologues, productive B1 exit |
| **P2** | B1 | `tr_b1_d` | B1.4 · B1 Leksik Chuqurlashtirish va Ko‘p Ko‘nikmali Amaliyot Banki | 6 | 350 | B1 collocations, 20 new Uzbek false friends, unexpected problem-solving, summarizing, natural-speed note-taking |
| **P0** | B2 | `tr_b2_b` | B2.2 · Ziddiyat, Shart, Maqsad Ergash Gaplari va TDK Imlo Standartlari | 8 | 320 | `-dığı hâlde/-masına rağmen`, formal conditionals (`-dığı takdirde`), purpose/manner clauses, WH indirect questions, passive+causative, TDK spelling, 350–500w texts, 180–220w essays |
| **P1** | B2 | `tr_b2_c` | B2.3 · Iqtisodiyot, Texnologiya, Ekologiya va Jamoatchilik Munozaralari | 8 | 380 | Economy/AI/climate/sociology domains, B2 collocations, 3–5 min podcasts, 2–3 min opinion defense, reports/critiques, productive B2 exit |
| **P2** | B2 | `tr_b2_d` | B2.4 · Madaniyat, Huquqiy Asoslar va TYS B2 Tayyorgarlik Ko‘prigi | 6 | 350 | Civic/legal basics, arts criticism, 20 academic false friends, multi-source mediation, TYS B2 distractor drills & interim test |
| **P0** | C1 | `tr_c1_b` | C1.2 · Akademik Sintaksis, Nominalizatsiya va Ilmiy O‘qish | 8 | 400 | Deep nominalization chains, `-maksızın/-casına/-maktan ziyade`, formal correlatives, 500–800w DergiPark texts, 5-min lecture listening, 250–300w lit review |
| **P1** | C1 | `tr_c1_c` | C1.3 · Deyimlar, Atasözleri, Publitsistika va Madaniy-Ijtimoiy Diskurs | 8 | 450 | 80+ active thematic idioms, comparative proverbs, Turkish `köşe yazısı` columns (600–900w), register rewriting, multi-speaker radio talk shows |
| **P1** | C1 | `tr_c1_d` | C1.4 · Kasbiy-Diplomatik Muloqot, Taqdimotlar va Ko‘p Manbali Sintez | 8 | 450 | Formal postpositions (`nezdinde, müteakip`), grant/thesis defense, 5-min presentation + Q&A, 300+w policy synthesis, `yönetmelik` reading, productive C1 exit |
| **P2** | C1 | `tr_c1_e` | C1.5 · Sohaviy Akademik Lug‘at (AWL-TR) va O‘qish/Tinglash Antologiyasi | 6 | 500 | 800–1,200w disciplinary readings (social sciences, finance, STEM, history), rapid panel listening, editorial revision |
| **P1** | C2 | `tr_c2_b` | C2.2 · Pragmatik Yuklamalar, Axborot Strukturasi va Nozik Modallik | 8 | 500 | Full pragmatic particles (`ki, ya, bari, işte, hele, sözde, güya`), information structure/focus, ironic/mirative `-mış`, *öztürkçe*/Ottoman doublets, 500–700w essays |
| **P2** | C2 | `tr_c2_c` | C2.3 · Klassik va Zamonaviy Turk Adabiyoti, Falsafa va Intertekstuallik | 8 | 600 | 1,000–1,500+w unadapted literature & essays, cultural allusions, literary criticism, Istanbul/youth/regional sociolinguistics, stylistic transposition |
| **P2** | C2 | `tr_c2_d` | C2.4 · Huquq, Diplomatiya, Iqtisodiyot va O‘zbek–Turk–Rus Mediasiyasi | 8 | 600 | Legal statutes & arbitration, diplomatic notes, 3-source 500w synthesis, UZ↔TR↔RU professional mediation, copy-editing, C2 portfolio defense |
| **P3** | C2 | `tr_c2_e` | C2.5 · C2 Kengaytirilgan Leksika, Idiomatika va Mastery Banki | 6 | 800 | 300+ advanced idioms/proverbs, connotative synonyms, C2 placement expansion (+6 C2 items & C2 output tier), full C2 4-skill + mediation mock |
| **P0** | TYS | `tr_tys_b` | TYS Amaliyot To‘plami #2 · Grafik Tahlili, Uzun Matnlar va 2-Mock | 5 | 120 | 300–450w C1 Okuma, multi-speaker Dinleme, Task 1 chart model answers, timed 8-task Konuşma, **2nd Full 180-Min TYS Mock** |
| **P1** | TYS | `tr_tys_c` | TYS Amaliyot To‘plami #3 · B2→C1 O‘tish va 3-Mock | 5 | 120 | B2 vs C1 calibrated model comparisons, AI rubric check for Yazma/Konuşma, 25 Uzbek TYS traps, 105-min stamina test, **3rd Full 180-Min TYS Mock** |
| **TOTAL** | **All** | **+20 modules** | **Post-Expansion Programme: 27 modules · 189 lessons · 7,579 target active vocab** | **+146** | **+7,440** | Moves course from ~19% micro-spine to a credible standalone A1–C2 + multi-mock TYS suite |

### Execution Phasing
1. **Phase 0 — Immediate Remaining QA Polish (P0, zero curriculum rewrite):**
   - *(Completed in this hardening pass: rendered `audio_tr_tys_l01.mp3`–`audio_tr_tys_l10.mp3` via `clip.audioId || clip.id` and recompiled `published.json` with the full 86-step / 180-minute `lesson_tr_tys_99`.)*
   - Add machine-enforced `minWords` to all 6 teaching `writing_prompt` tasks and add model sample answers to `tys_mock_full.json`'s 2 writing tasks.
   - Deduplicate the 4 repeated flashcard headwords (`dilekçe`, `uyarmak`, `öte yandan`, `nitekim`) with level-distinct replacement terms.
2. **Phase 1 — Core Foundation Closure (P0: 6 modules, +45 lessons, +1,540 vocab):** Ship `tr_a1_b`, `tr_a2_b`, `tr_b1_b`, `tr_b2_b`, `tr_c1_b`, `tr_tys_b` to close the biggest structural omissions (`-(y)abil-`, `idi/imiş`, imperative/pronouns, concessive/formal conditionals, academic nominalization, free A1/A2 writing, longer texts, and TYS Mock #2).
3. **Phase 2 — Standalone A1–C1 Depth & Empirical Calibration (P1: 8 modules, +61 lessons, +2,700 vocab):** Ship `tr_a1_c`, `tr_a2_c`, `tr_b1_c`, `tr_b2_c`, `tr_c1_c`, `tr_c1_d`, `tr_c2_b`, `tr_tys_c`; upgrade all 6 exit checkpoints with mandatory productive writing & speaking tasks; add multi-voice Turkish audio; integrate AI rubric verification (and optional Flutter speech/recording); pilot IRT/Rasch empirical calibration on an expanded placement bank.
4. **Phase 3 — True Standalone C2 Mastery & Placement C2 Tier (P2–P3: 6 modules, +40 lessons, +3,200 vocab):** Ship `tr_b1_d`, `tr_b2_d`, `tr_c1_e`, `tr_c2_c`, `tr_c2_d`, `tr_c2_e`; add C2 items & `'C2'` placement output in `TurkishCefrPlacement.ts`; introduce 1,000–1,500+w unadapted literary/legal/scholarly reading and UZ↔TR↔RU mediation assessments.
