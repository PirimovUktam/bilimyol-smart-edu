---
name: bilimyol-turkish-qa
description: Use when auditing, validating, or testing BilimYo‘l Turkish lessons, Uzbek L1 contrastive blocks, interactive suffix visualizers, neural audio/video assets, flashcards, CEFR/TYS assessments, database migrations, or Web/Flutter parity for course_turkish_01 before completion.
---

# BilimYo‘l Turkish Language Content & Engineering QA (`course_turkish_01`)

## Overview

Every `course_turkish_01` module, lesson, interactive widget, media asset, AI Tutor prompt, and SQL migration must pass 10 deterministic QA gates before marking work ready. Never claim official YEE/TYS certification from internal platform scores, and never ship silent or placeholder audio/video files.

## 10 Mandatory QA Gates

| Gate | Scope | Hard Fail Condition |
|---|---|---|
| **G1: CEFR & Prerequisite Graph** | `cefrLevel`, `prerequisites[]`, 7 modules (`A1`..`C2` + `TYS`) | Dangling prerequisite ID, A1 lesson using unexplained C1 structures, or broken roadmap sequence |
| **G2: 9-Stage / 12-Step Integrity** | `SEE → LISTEN → UNDERSTAND → SPEAK → READ → WRITE → PRACTICE → REMEMBER → MASTER` | Missing `turkishCarousel`, `turkishGrammarLab`, `turkishSpeaking`, `flashcard` step, or `reinforcementExercise` in any teaching lesson |
| **G3: Turkish Orthography & UZ/RU Accuracy** | Authentic Turkish (`ç, ğ, ı, İ, ö, ş, ü`), UZ/RU translations & false friends | Artificial/mangled Turkish, missing Russian gloss, or `updatedUzbekSpelling` corrupting Turkish words |
| **G4: Question, Skill & Distractor Integrity** | Unique `id`, `question.skillId === lesson.skillId`, `skillDomain`, 4 unique MCQ options or valid `acceptedAnswers`/`matchPairs`/`orderedTokens`, per-option diagnostic feedback | Duplicate question ID or prompt, skill mismatch breaking `submit_answer_attempt`, or bare `"Wrong"` feedback |
| **G5: Anti-Spoiler & DB Sanitization** | Prompts, hints, `learner_lessons`, `sanitize_learner_content` | `correctIndex`, `acceptedAnswers`, `explanation`, or `provenance` leaked into `learner.json`, `turkish_curriculum.g.dart`, or `learner_lessons` view |
| **G6: Turkish `İ/I` Free-Text Parity** | Web `Question.ts`, Flutter `question.dart`, SQL `bilimyol_private.submit_answer_attempt` | `"İstanbul'da çalışıyorum"` fails to match `"istanbul'da çalışıyorum"` or `legacyUzbekSpelling` collides `ş`/`sh` |
| **G7: Non-Duplication** | In-lesson items vs `reinforcementExercise` vs level exits vs TYS Mock vs placement | Reused prompt or ID across practice, reinforcement, checkpoints, or placement |
| **G8: Neural Audio, MP4 Video & SVG/PNG Parity** | `/lesson-media/turkish/*` on Web (`public/`) and Flutter (`mobile/assets/`), `language: 'tr'`, `durationSeconds > 0`, `.vtt` captions, text-free SVGs | Missing file on Web or Flutter, byte mismatch, silent/empty `.mp3`/`.mp4`, `<text>`/`<tspan>` baked into SVG, or `durationSeconds <= 0` |
| **G9: Cross-Course Isolation & DB Safety** | Additive migration, staging smoke test, prod `get_advisors` | Any row modified in `course_math_01`/`course_eng_01`/`course_physics_01`/etc., `courses_data.dart` broken, or new security advisor ERROR |
| **G10: Originality & Honest Reporting** | Original dialogues/texts, TYS non-official disclaimer, SpeechRecognition privacy | Copied copyrighted textbook passages, unverified claims, or hidden incomplete features |

## Verification Commands

1. `node scripts/prepare-turkish-media.mjs --verify` (verifies all `.mp3`, `.mp4`, `.vtt`, `.png` assets, non-silence, durations, and Web/Flutter byte parity)
2. `node scripts/prepare-turkish.mjs && node scripts/verify-turkish-curriculum.mjs`
3. Web: `npm run typecheck && rtk bypass npm run lint && rtk bypass npm test && npm run build`
4. Flutter (`mobile/`): `flutter analyze --no-pub && flutter test --no-pub`
5. Staging SQL verification via `supabase_mcp` before applying migration to production.
