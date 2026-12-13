---
name: bilimyol-physics-qa
description: Use when auditing, validating, or testing BilimYo‘l Physics lessons, formulas, dimensional consistency, simulation equations, Milliy Sertifikat A+ questions, database migrations, or Web/Flutter parity before completion.
---

# BilimYo‘l Physics Mathematical, Physical, Pedagogical & Technical QA

## 10 Mandatory Physics QA Gates

| Gate | Scope | Hard Fail Condition |
|---|---|---|
| **P1: Physical & Dimensional Truth** | Formulas, SI units, worked examples, simulation outputs | Dimensional mismatch, wrong SI unit, division-by-zero, or contradictory constant ($g$ must be stated explicitly, e.g. $g = 10\text{ m/s}^2$) |
| **P2: Independent Calculation Audit** | Every numerical question & worked example | Re-computing from prompt data alone does not match `options[correctIndex]` or yields two valid options |
| **P3: 15-Part Lesson & 8-Stage Methodology** | All teaching lessons in `m01`..`m08` | Missing phenomenon, prediction, diagram, law limits, formula, ≥2 worked examples, virtual lab, graph analysis, misconceptions, ≥3 flashcards, or 5-tier quiz |
| **P4: Simulation Model Fidelity** | `physicsModels.ts` & Flutter lab models | Changing slider input fails to update dependent physical readouts/graph or violates limiting cases ($v=0$, $\alpha=0$, $h\nu < A_{\text{chiq}}$, $n_1\sin\alpha > n_2$) |
| **P5: 5-Tier Milliy Sertifikat A+ Assessment** | Lesson quizzes, module checkpoints, placement, A+ Mock Exam | Missing tier (`beginner`, `intermediate`, `advanced`, `national_certificate`, `aplus_challenge`), duplicate question ID/prompt, spoiler text in options, or missing per-option explanation |
| **P6: Safety Compliance** | Virtual labs & practical activities | Directing learners to perform hazardous experiments (mains 220V, flame, lasers, chemicals, radiation, high pressure) at home |
| **P7: Anti-Spoiler & DB Sanitizer** | `learner.json`, `public.learner_lessons`, `advance_placement` | `correctIndex`, `explanation`, `explanations`, or `mistakeFeedbackByOption` leaked to learner-facing view |
| **P8: Prerequisite & 80% Mastery Gating** | Roadmap DAG, `complete_lesson` RPC, demo gate | Broken prerequisite ID, cycle in DAG, or completing a lesson with `< 80%` correct quiz answers |
| **P9: Cross-Course Isolation** | `course_math_01`, `course_eng_01`, `course_computer_literacy_01`, `course_logic` | Any regression in existing courses' tests, scoring, alphabet rules, or state isolation |
| **P10: Web, Flutter & PostgreSQL Parity** | `content/physics/` ↔ Web ↔ Flutter ↔ SQL migration | Count, lesson ID, question ID, option order, or answer index mismatch across Web, Flutter, and SQL |

## Verification Protocol

1. Run `node scripts/prepare-physics.mjs` and `node scripts/verify-physics-calculations.mjs` to deterministically verify schema completeness, non-duplication, and independent mathematical formulas.
2. Run Web verification: `npm run typecheck`, `npm test`, `npm run build`, and Playwright E2E (`npm run test:e2e` + physics virtual lab & responsive `390px`/`1440px` checks).
3. Run isolated PostgreSQL 17 verification (`powershell -ExecutionPolicy Bypass -File tests/db/physics-migration.ps1`) testing idempotency (run twice), answer-key sanitization, 80% mastery enforcement, prerequisite locking, and user RLS isolation.
4. Run Flutter verification (`flutter analyze --no-pub` and `flutter test` in `mobile/`).
