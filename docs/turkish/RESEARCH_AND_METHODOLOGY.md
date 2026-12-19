# BilimYo‘l — Turkish Language Experience (CEFR A1–C2 & TYS B2–C1)
## Deep Research, Textbook Gap Analysis & Original Pedagogical Methodology

*Internal Pedagogical & Provenance Audit Document — not displayed in learner UI.*

---

## 1. Critical Textbook & Digital Platform Audit (12 Criteria)

We audited the primary Turkish as a Foreign Language (TFL) textbooks, official certification specifications, and 2023–2026 digital/short-form language learning methodologies across 12 pedagogical dimensions.

| # | Criterion | YEE *Yedi İklim* (A1–C2) | İÜ TÖMER *İstanbul* (A1–C1) | Ankara TÖMER *Yeni Hitit* (A1–C1) | Apps & Social Media (Quizlet / Duolingo / Reels) | **BilimYo‘l Turkish Design Response** |
|---|---|---|---|---|---|---|
| 1 | **Grammar Clarity** | Systematic, cultural framing; somewhat textbook-dense at B1–C1 | Inductive, visual charts; light on deep morphological explanations | Strong analytical grammar; heavy metalanguage at A1 | Fragmented micro-tips; misses cohesive agglutination logic | **Interactive Agglutination Visualizer** (`ev → evler → evlerimiz → evlerimizden`) + concise 15-second rule cards + full CEFR progression |
| 2 | **Practical Vocabulary** | High cultural richness; moderate colloquial street lexicon | Strong everyday Istanbul lexicon & situational phrases | Strong academic/university lexicon; less modern daily tech/travel | High-frequency words, often disconnected from full dialogues | **Visual Bento Vocabulary** + 144+ contextual flashcards with audio, scene visuals, register tags & real dialogues |
| 3 | **Speaking Activation** | Classroom-dependent role-play prompts | Good pair-work tasks; assumes classroom teacher | Minimal self-study speaking drills | Short repeat-after-me prompts; weak free conversation | **Speaking Studio** (normal/0.75× shadowing + privacy-gated browser `tr-TR` on-device/session-consent STT with keyword-match text check — explicitly not acoustic pronunciation scoring; text-only practice on Flutter) + **AI Turkish Speaking Partner** across 10 real-life scenarios |
| 4 | **Listening Naturalness** | Studio recordings aligned to TYS; limited speed control | Lively everyday dialogues; classroom CD format | Formal academic listening; slower pace at lower levels | Fast native clips (Reels) without structured comprehension | Multi-speaker neural Turkish (`Emel` & `Ahmet`) normal + slow shadowing audio + speaker-labeled transcripts & Reels-style MP4 micro-videos with `.vtt` captions |
| 5 | **Pronunciation Teaching** | Early alphabet chart; sparse vowel-harmony audio drills | Basic phonetics in Unit 1 | Minimal explicit stress/softening training | Catchy pronunciation hooks; rarely systematic | Dedicated A1 phonetics (`ç, ğ, ı, İ, ö, ş, ü`), stress notes, `ğ` lengthening, and intelligibility-first speaking feedback (never penalizing regional accents) |
| 6 | **Everyday Dialogue Realism** | Culturally authentic, occasionally formal | Best everyday urban realism | Academic & classroom-oriented | Engaging hooks, sometimes gimmicky | Continuous episodic storyline (*Sardor* arriving in Istanbul → university → work → travel → TYS) across 10 practical scenarios |
| 7 | **Reading & Writing** | Excellent B2–C2 literary & TYS writing alignment | Good modern blog/magazine texts | Strong formal/academic writing | Weak long-form reading & structured writing | Graded authentic reading (chats → menus → news → reports → essays → literary/legal) + structured writing (`fill_blank`, `sentence_order`, `writing_prompt` with TYS rubrics) |
| 8 | **Visual & Multimedia Quality** | Print-first photography; static layout | Modern textbook visuals; non-interactive | Dated textbook layout | High visual hook density (Carousel/Reels/Stories) | Premium 8-domain semantic color system, swipeable Bento Carousels, custom text-free editorial illustrations, animated Suffix Visualizer, MP4 micro-videos |
| 9 | **Difficulty Progression** | Complete A1–C2 spiral; steeper jump B1→B2 | Smooth A1–B1; fewer C1/C2 academic scaffolds | Steep A1 entry; strong B2–C1 bridge | Gamified A1–A2; rarely reaches B2–C2 | Expert-estimated (not empirically calibrated) 7-module track: A1–B2 core foundation + C1–C2 introductory/bridge modules + dedicated TYS B2–C1 module, with an 18-item diagnostic placement test (43 total lessons; see `CEFR_COVERAGE_AUDIT.md` for expansion roadmap) |
| 10 | **Self-Study Autonomy** | Requires instructor feedback for writing/speaking | Classroom-centric exercises | Teacher-led classroom model | High self-study UX, shallow explanations | Self-contained 12-step micro-lessons with diagnostic per-option error feedback, rubric self-checks, and 5-part AI error coaching |
| 11 | **Uzbek L1 Adaptation** | Generic international audience (zero Uzbek contrast) | Generic international audience | Generic international audience | Zero Uzbek–Turkish L1 interference targeting | Built-in **Uzbek → Turkish Contrastive Engine** & dedicated *Yalancı Eş Değerler* (false friends) blocks in every module |
| 12 | **Retention & Spaced Repetition** | End-of-unit review only | Unit review pages only | Traditional workbook repetition | Strong SRS flashcards & streaks | Integrated `FlashcardDeck` + `flashcardSrsByCourse` SRS engine + Roadmap SRS Hub + distinct `reinforcementExercise` per lesson |

---

## 2. Official TYS (Türkçe Yeterlik Sınavı — Yunus Emre Enstitüsü) Alignment

Verified against Yunus Emre Enstitüsü's active **2026-11-23** TYS specification (*TYS Uygulama Yönergesi*, ALTE Q-Mark international certification):

| Session | Section | Tasks / Items | Time | Weight | Mandatory Min | BilimYo‘l Preparation Coverage |
|---|---|---|---|---|---|---|
| **1. Oturum** (Continuous) | **Okuma** (Reading) | 40 questions (8 passages) | 60 min | 25 pts | **≥ 8** | Full 40-question B2–C1 mock + strategy lessons (`lesson_tr_tys_01`, `lesson_tr_tys_99`) |
| **1. Oturum** (No break) | **Dinleme** (Listening) | 30 questions (10 multi-speaker clips) | 45 min | 25 pts | **≥ 6** | Full 30-question natural-speed neural audio mock (`lesson_tr_tys_01`, `lesson_tr_tys_99`) |
| **2. Oturum** (After 15m break) | **Yazma** (Writing) | 2 tasks (Task 1: ≥125w dilekçe/chart; Task 2: ≥200w essay) | 60 min | 25 pts | **≥ 16** | Enforced 125/200-word minimums + 4-criterion self-assessment rubrics (`lesson_tr_tys_02`, `lesson_tr_tys_99`) |
| **3. Oturum** | **Konuşma** (Speaking) | 8 tasks (1 *Bağımsız* ~5m + 7 *Karşılıklı* ~10m) | 15 min | 25 pts | **≥ 16** | Independent monologue + 7 progressive interview turns with self-assessment rubrics (`lesson_tr_tys_03`, `lesson_tr_tys_99`) |
| **Total** | **4 Skills** | **80 tasks** | **180 min** | **100 pts** | **All 4** | **B2 Band:** 46–69 pts **AND all 4 minimums** · **C1 Band:** 70–100 pts **AND all 4 minimums**. Failing ANY section minimum denies a band regardless of total score. BilimYo‘l uses an internal linear approximate scale (**not** official MTT/Rasch calibration) and does not grant official YEE certification. |

---

## 3. BilimYo‘l Original 9-Stage Turkish Methodology

**`SEE → LISTEN → UNDERSTAND → SPEAK → READ → WRITE → PRACTICE → REMEMBER → MASTER`**

1. **SEE:** Real-life Istanbul/Turkey story hook, contextual visual/micro-video, and one concrete CEFR Can-Do objective.
2. **LISTEN:** Native-level multi-speaker neural Turkish audio (`Emel` & `Ahmet`) with toggleable speaker-labeled transcript and normal/slow shadowing playback.
3. **UNDERSTAND (Carousel + Grammar Visualizer):** Swipeable colorful micro-cards (visual vocab, 15s rule, Uzbek contrast, false-friend warning) + animated Agglutination & Vowel-Harmony Visualizer (`ev → evler → evlerimiz → evlerimizden`).
4. **SPEAK:** Role-play & shadowing studio with live browser `tr-TR` intelligibility feedback (or offline self-check rubric) + AI Turkish Speaking Partner.
5. **READ:** Graded authentic Turkish text (messages, menus, timetables, articles, essays, literary excerpts) + evidence-based comprehension check.
6. **WRITE:** Active production (`fill_blank`, `text_input`, `sentence_order`, or rubric-guided `writing_prompt`) with Turkish-accurate `İ/I` normalization.
7. **PRACTICE:** Targeted Uzbek-interference error correction & vocabulary matching with diagnostic per-option explanations.
8. **REMEMBER:** Contextual visual+audio flashcards fed directly into BilimYo‘l's Spaced-Repetition (`SRS`) review queue.
9. **MASTER:** Non-duplicate multi-skill mastery questions (`>= 80%` server-verified completion gate) + distinct `reinforcementExercise` + level exit assessments & TYS Mock.

### Progressive L1 → L2 Immersion Curve
- **A1–A2:** Explanations & tips in clear Uzbek (`uz`) and Russian (`ru`) with immediate natural Turkish audio, phrases, and dialogues.
- **B1:** Bilingual scaffolding transitions toward Turkish prompts and natural multi-turn exchanges.
- **B2–C2 & TYS:** Prompts, readings, and speaking tasks operate predominantly in authentic/academic Turkish with concise Uzbek/Russian contrastive notes.

---

## 4. Uzbek → Turkish Contrastive Linguistics Matrix

Because Uzbek and Turkish belong to the Turkic language family, Uzbek speakers enjoy rapid initial lexical recognition—but suffer systematic **L1 negative transfer** unless explicitly trained:

1. **Ünlü Uyumu (Vowel Harmony):** Standard modern Uzbek lost palatal/labial vowel harmony, causing learners to attach invariant suffixes (`*evlar`, `*kitobda`, `*gelyor`). BilimYo‘l drills both **2-way** (`a,ı,o,u → a`; `e,i,ö,ü → e`) and **4-way** (`a,ı → ı`; `e,i → i`; `o,u → u`; `ö,ü → ü`) harmony visually in every early lesson.
2. **Ünsüz Yumuşaması & Benzeşmesi:** Stem-final `p, ç, t, k → b, c, d, ğ` before vowels (`kitap → kitabı`, `ağaç → ağacı`, `sokak → sokağa`) and `FıSTıKÇı ŞaHaP` voiceless assimilation (`iş + da → işte`, `mutfak + dan → mutfaktan`, `git + di → gitti`).
3. **Kaynaştırma Harfleri (`y, ş, s, n`):** Preventing vowel hiatus (`araba + ı → arabası`, `oda + a → odaya`, `altı + ar → altışar`, `kapı + ın → kapının`).
4. **Case Government (*Fiil–Hal Eki Rejimi*):**
   - UZ *"do‘stimdan so‘radim"* → TR **`arkadaşıma sordum`** (`-e`, not `-den`)
   - UZ *"menga yoqadi"* → TR **`hoşuma gidiyor` / `bunu seviyorum`**
   - UZ *"televizorni ko‘rdim / qaradim"* → TR **`televizyon izledim` / `tabloya baktım`**
   - UZ *"qorong‘idan qo‘rqaman"* → TR **`karanlıktan korkuyorum`** (`-dan`)
   - UZ *"ishni boshladim"* → TR **`işe başladım`** (`-e`, not `-i`)
5. **Tense, Aspect & Evidentiality:** `-iyor` (progressive) vs `-ar/-er/-ır` (aorist/habits/polite requests); `-dı` (witnessed past) vs `-mış` (indirect/inferred/mirative past); compound `-ıyordu` (hikâye) & `-ıyormuş` (rivayet); `-malı/-meli` (gereklilik); `-sa/-se` (şart).
6. **Voice (*Çatı*) & Subordination (*Fiilimsiler*):** Replacing Uzbek universal `-gan` with Turkish's subject-participle `-an/-en` (`gelen öğrenci`) vs object/possessed-participle `-dık + iyelik` (`okuduğum kitap`) and future `-(y)acak + iyelik` (`gideceğimiz şehir`).
7. **25+ Uzbek–Turkish *Yalancı Eş Değerler* (False Friends) Embedded Across A1–C2:**
   - `çalışmak` (TR: work/study) vs `işlemek` (TR: process/commit/function) ← UZ `ishlamoq`
   - `düşünmek` (TR: think) vs `anlamak` (TR: understand) ← UZ `tushunmoq`
   - `acayip` (TR: strange/weird) vs `harika` (TR: wonderful) ← UZ `ajoyib`
   - `merhamet` (TR: mercy) vs `buyurun / lütfen` (TR: here you go / please) ← UZ `marhamat`
   - `bekâr` (TR: single/unmarried) vs `boş / iptal` ← UZ `bekor`
   - `nazik` (TR: polite/gentle) vs `ince / hassas` ← UZ `nozik`
   - `açıkgöz` (TR: cunning/sly) vs `samimi / açık sözlü` ← UZ `ochiqko‘ngil`
   - `sıkılmak` (TR: get bored/embarrassed) vs `sıkmak` ← UZ `siqilmoq`
   - `kafa` (TR: head, informal) vs `baş` · `yüz` (TR: face/100/swim)
   - `hazır` (TR: ready) vs `şimdi` (TR: now) ← UZ `hozir`! (CRITICAL #1 A1 false friend!)
   - `daha` (TR: more/yet) vs `yana` ← UZ `yana` / `daha`
   - `kalmak` (TR: stay/remain) · `almak` (TR: buy/take) · `bakmak` (TR: look/care for)
   - `geçmiş` (TR: past; `geçmiş olsun` = get well soon) · `yaramaz` (TR: naughty) vs UZ `yaramas` (useless/bad)
   - `yavaş` (TR: slow) · `çabuk` (TR: quick) · `ucuz` (TR: cheap) vs `pahalı` (TR: expensive)
   - `sınav` (TR: exam) · `ders çalışmak` (TR: study) vs `okumak` (TR: read / attend university)
   - `kızmak` (TR: get angry) vs `ısınmak` (TR: warm up) ← UZ `qizimoq`!
   - `düşmek` (TR: fall) vs `inmek` (TR: get off a bus/go down) ← UZ `tushmoq` (*avtobusdan tushmoq* → `otobüsten inmek`, NOT `düşmek`!)
   - `sormak` (TR: ask) vs `emmek` ← UZ `so‘ramoq` (`-e` government)
   - `gerek` / `lazım` · `imkân` · `fırsat` · `söz` (TR: promise/word) · `anlatmak` (TR: explain/narrate) vs `tushuntirmoq`.

---

## 5. Provenance & Intellectual Property Policy
- All BilimYo‘l Turkish lessons, episodic dialogues, grammar explanations, visual scenes, MP4 micro-videos, neural audio tracks, flashcards, placement questions, and TYS mock tasks are **100% originally authored for BilimYo‘l**.
- External pedagogical benchmarks (CEFR Companion Volume, YEE TYS specification, Yedi İklim / İstanbul / Yeni Hitit structural comparisons) are recorded internally in `content/turkish/` `provenance[]` fields and stripped by `scripts/prepare-turkish.mjs` and `public.sanitize_learner_content()` before reaching learner interfaces.
