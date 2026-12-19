---
name: bilimyol-turkish-curriculum
description: Use when designing, authoring, expanding, or reviewing BilimYo‘l Turkish CEFR A1–C2 and TYS B2–C1 modules, lessons, Uzbek L1 contrastive blocks, interactive suffix visualizers, speaking studios, flashcards, or multimedia assets for course_turkish_01 across Web, Flutter, and Supabase.
---

# BilimYo‘l Turkish Language Curriculum & Experience (`course_turkish_01`)

## 1. Original 9-Stage Pedagogical Methodology

Every teaching lesson in `course_turkish_01` follows BilimYo‘l's unified communicative arc:

**`SEE → LISTEN → UNDERSTAND → SPEAK → READ → WRITE → PRACTICE → REMEMBER → MASTER`**

Never teach Turkish as a dry grammar reference. Speaking, listening, real Istanbul/Turkey dialogues, visual vocabulary, animated agglutination, and Uzbek L1 contrastive coaching sit at the center of every lesson.

## 2. Non-Negotiable Architecture & Isolation Boundaries

- **Course ID:** `course_turkish_01` (`Turk tili` / `Турецкий язык`), DB `subject = 'turkish'`, Web `Course.subject = 'other'` (with `SubjectSelector` override for `course_turkish_01` → `Languages` icon & `courses.foreign` badge), Flutter `SubjectType.turkish`.
- **Zero Cross-Course Contamination:** Never alter `course_math_01`, `course_eng_01`, `course_physics_01`, `course_computer_literacy_01`, or `course_logic`, and never edit `mobile/lib/data/datasources/courses_data.dart` (`seedCourses` is parsed by `EnglishCurriculumParity.test.ts` — register `turkishCourse` in repositories just like `physicsCourse`).
- **Orthography & Grading Protection:**
  - Keep `course_turkish_01` exempt from `updatedUzbekSpelling` in `src/core/locales/uzbekAlphabet.ts` and `mobile/lib/core/l10n/uzbek_alphabet.dart` so Turkish diacritics (`ç, ğ, ı, İ, ö, ş, ü, â, î, û`) are never altered.
  - Always grade Turkish free-text answers with Turkish `İ → i` / `I → ı` folding (`normalizeTurkishFreeText`) — never pass Turkish input through `legacyUzbekSpelling`.
- **Skill Alignment Invariant:** Every `interactiveQuestion` and `reinforcementExercise` inside a lesson must set `question.skillId === lesson.skillId` (required by `bilimyol_private.submit_answer_attempt` and `public.complete_lesson`), while `question.skillDomain` carries `'speaking' | 'listening' | 'vocab' | 'grammar' | 'reading' | 'writing' | 'tys'` for UI semantic coloring and TYS 4-skill breakdowns.
- **Canonical Parity:** Author canonical JSON under `content/turkish/` (`m01_a1.json`..`m07_tys.json`, `assessments.json`, `placement.json`, `media-manifest.json`), synthesize real neural audio/MP4/PNG via `scripts/prepare-turkish-media.mjs` (`edge-tts` `tr-TR-EmelNeural` & `tr-TR-AhmetNeural` + `ffmpeg` + Playwright), and compile deterministically via `scripts/prepare-turkish.mjs` into Web TS, Flutter Dart (`turkish_curriculum.g.dart`), and additive SQL migration.
- **Provenance Privacy:** Keep internal `provenance[]` solely in `content/turkish/`; strip from `learner.json`, `turkish_curriculum.g.dart`, and `learner_lessons` view.

## 3. Complete CEFR A1–C2 + TYS B2–C1 Map (7 Modules, 6 Skills, 43 Lessons)

- **6 Skills:** `skill_tr_speaking` (`TR-SPEAK`), `skill_tr_listening` (`TR-LIST`), `skill_tr_vocab` (`TR-VOCAB`), `skill_tr_grammar` (`TR-GRAM`), `skill_tr_reading` (`TR-READ`), `skill_tr_writing` (`TR-WRITE`).
- **Modules:**
  - `tr_a1` (`A1`): 6 lessons (`lesson_tr_a1_01`..`06`) + `lesson_tr_a1_99` exit
  - `tr_a2` (`A2`): 6 lessons (`lesson_tr_a2_01`..`06`) + `lesson_tr_a2_99` exit
  - `tr_b1` (`B1`): 6 lessons (`lesson_tr_b1_01`..`06`) + `lesson_tr_b1_99` exit
  - `tr_b2` (`B2`): 6 lessons (`lesson_tr_b2_01`..`06`) + `lesson_tr_b2_99` exit
  - `tr_c1` (`C1`): 5 lessons (`lesson_tr_c1_01`..`05`) + `lesson_tr_c1_99` exit
  - `tr_c2` (`C2`): 4 lessons (`lesson_tr_c2_01`..`04`) + `lesson_tr_c2_99` exit
  - `tr_tys` (`TYS B2–C1`): 3 strategy lessons (`lesson_tr_tys_01`..`03`) + `lesson_tr_tys_99` 4-Skill Mock (`46–69 = B2`, `70–100 = C1` estimate with explicit non-official YEE disclaimer)
- **Placement:** 18 calibrated A1–C1 questions across all 6 skills (`content/turkish/placement.json`), isolated from earned lesson mastery.

## 4. 12-Step Interactive Lesson Standard & 8-Domain Semantic Palette

Every teaching lesson contains 12 rich steps:
1. **SEE:** Story hook + editorial visual or Reels-style MP4 micro-video + CEFR Can-Do goal.
2. **LISTEN:** Multi-speaker neural Turkish dialogue (`language: 'tr'`) + speaker-labeled transcript.
3. **UNDERSTAND (Carousel):** `turkishCarousel` (5–6 colorful Bento cards incl. Uzbek L1 contrast & *Yalancı Eş Değer*).
4. **UNDERSTAND (Grammar Visualizer):** `turkishGrammarLab` (interactive animated suffix chain e.g. `ev → evler → evlerimiz → evlerimizden` + vowel-harmony/softening rule + mini quiz).
5. **SPEAK:** `turkishSpeaking` studio (1.0× normal + 0.75× slow shadowing audio, browser `tr-TR` intelligibility check, non-penalizing accent rules, zero audio upload) + communicative task.
6. **READ:** Graded authentic Turkish text + evidence-based comprehension item.
7. **WRITE:** Active Turkish production (`fill_blank`, `text_input`, `sentence_order`, or rubric `writing_prompt`).
8. **PRACTICE:** Uzbek-interference `error_correction` or `word_match` with diagnostic feedback.
9. **REMEMBER:** 4 contextual flashcards (`front`, `ipa`, `backUz`, `backRu`, `partOfSpeech`, `cefrLevel`, `example`, `exampleUz`, `exampleRu`, `audioSrc`, `imageSrc`) integrated with `FlashcardDeck` & Roadmap SRS Hub.
10–12. **MASTER:** 3 distinct multi-skill mastery items + distinct `reinforcementExercise`.

**Semantic Color Identity:** Vocabulary (`#D97706` Amber), Grammar (`#4F46E5` Indigo), Speaking (`#E11D48` Rose-Crimson), Listening (`#0284C7` Bosporus Cyan), Reading (`#059669` Emerald), Writing (`#7C3AED` Violet), Uzbek False Friend (`#EA580C` Orange), TYS/Assessment (`#312E81` Slate-Indigo).

## 5. AI Turkish Speaking Partner 5-Part Error Format

Whenever Yölçi AI corrects a Turkish learner utterance (live `yolchi-tutor` or deterministic demo fallback), structure feedback clearly:
1. **Siz aytgan gap**
2. **Töğri variant**
3. **Nima uçun xato bölganligi** (Uzbek–Turkish contrastive rule)
4. **Tabiiyroq turkça variant**
5. **Qayta maşq / Davom etamiz**

## 6. Required Sub-Skill
- Always run `bilimyol-turkish-qa` (`node scripts/prepare-turkish.mjs && node scripts/verify-turkish-curriculum.mjs`) before committing or publishing any Turkish content batch.
