# BilimYo‘l Turkish — Human Expert Editorial Review Checklist

**Editorial Governance Policy:** Automated AI linguistic QA (`turkish-ai-qa-2026-12-19`) and human native-expert sign-off are strictly separated. Currently **0 / 43** lessons are human-approved (**43 / 43 pending**). No lesson may be marked `humanReviewStatus: "approved"` in `content/turkish/editorial-status.json` without a verified `humanReviewer` name/credential and ISO `humanReviewedAt` timestamp (enforced by `scripts/prepare-turkish.mjs` and `scripts/verify-turkish-curriculum.mjs`).

---

## 1. AI QA Baseline Summary (turkish-ai-qa-2026-12-19)
- **Total lessons audited by AI QA:** 43 (36 teaching + 6 CEFR level exits + 1 full 180-min TYS Mock) + 18 diagnostic placement items
- **Total AI findings fixed:** 288 (across lessons: 269, placement: 5, module metadata: 14)
- **Detailed machine-readable audit logs:**
  - `content/turkish/review/ai-audit-a1a2.json`
  - `content/turkish/review/ai-audit-b1b2.json`
  - `content/turkish/review/ai-audit-c1c2tys.json`
  - `content/turkish/review/ai-audit-assessments.json`
- **Tracking spreadsheet:** `content/turkish/review/expert-review-sheet.csv`

---

## 2. Per-Lesson Verification Protocol

### A. Native Turkish TFL / TÖMER / YEE Specialist Checklist
For every lesson (`lesson_tr_a1_01`..`lesson_tr_tys_99`):
1. **TDK Orthography & Punctuation:** Confirm `ç, ğ, ı, İ, ö, ş, ü`, circumflex (`hâlâ, tarihî, hikâye, kâr`), proper-noun vs institution apostrophes (*kurum adlarına kesme işareti gelmez*), separate vs compound words (`öz geçmiş`, `yer altı`, `dil bilgisi`, `söz dizimi`), and TDK clock dots (`10.30`).
2. **Natural Istanbul Register & Pragmatics:** Confirm dialogues sound like natural spoken Turkish at the stated CEFR level (no textbook stiffness, no calques from Uzbek/Russian, consistent `sen`/`siz` register within each dialogue).
3. **Phonetics & Stress Guides:** Verify pronunciation guides and neural audio (`EmelNeural` / `AhmetNeural`) stress placement (e.g., pre-`-yor`, negative `-ma-`, unstressed copula `-ım/-im`, place-name stress).
4. **Grammar Visualizer Accuracy:** Confirm every suffix chain (`root -> chain[]`), vowel harmony trigger, consonant softening/assimilation (`FıSTıKÇı ŞaHaP`, `p/ç/t/k -> b/c/d/ğ`), and challenge option/explanation is 100% sound.
5. **Assessment Psychometrics:** Confirm every MCQ has exactly one defensible answer, plausible non-spoiler distractors, and strict passage/clip grounding; confirm TYS Mock (`lesson_tr_tys_99`) difficulty aligns with YEE B2–C1.

### B. Uzbek–Turkish Contrastive Linguist Checklist
For every lesson:
1. **Uzbek Latin Orthography:** Confirm clean Uzbek Latin (`o‘`, `g‘`, `sh`, `ch`) free of Turkish-letter leakage (`ö, ş, ç, ğ`) or Cyrillic homoglyphs inside Uzbek fields.
2. **Contrastive Accuracy & False Friends (*Yalancı Eş Değerler*):** Verify all Uzbek–Turkish transfer rules (e.g., `arkadaşıma sordum`, `otobüsten inmek`, `hazır ≠ hozir`, `düşünmek ≠ tushunmoq`, `Haklısın = Haqsan`, `kâr ≠ kar`) are linguistically accurate and pedagogically clear.
3. **Russian (`ru`) Parallel Accuracy:** Spot-check Russian translations and grammar notes for register and linguistic terminology accuracy.

---

## 3. Specific Notes Flagged by AI QA for Human Expert Attention

1. Audio regeneration notice: Turkish text in dialogueLines[].tr or speaking.targetPhrase was edited for TDK correctness or naturalness in lesson_tr_a1_05 (oluyorum -> olurum), lesson_tr_a1_06 (Hemen getiriyorum -> Tabii, hemen getiriyorum...), lesson_tr_a2_01 (Afedersiniz -> Affedersiniz), lesson_tr_a2_03 (yeraltı -> yer altı), lesson_tr_a2_04 (10:30/11:45 -> 10.30/11.45), lesson_tr_a2_05 (çok harika -> gerçekten harika; kutumuza sarıyoruz -> özenle sarıp en sağlam kutumuza koyuyoruz), and lesson_tr_a2_06 (zihnim taze -> zihnim açık). Re-run TTS media generation before shipping so audio tracks match updated transcripts.
2. Russian-mode UX note for wrongUzbekTransfer: Several carousel[].wrongUzbekTransfer strings still include brief Uzbek parenthetical glosses (e.g., "(❌ Avtobusdan yiqildim)") which render identically in Russian UI mode; consider adding an optional wrongUzbekTransferRu field or keeping wrongUzbekTransfer strictly Turkish with explanations in uzExplanation/ruExplanation.
3. UI label leak outside assigned JSON scope: src/features/lesson/TurkishExperienceWidgets.tsx (lines 250 and 258) currently contains Uzbek labels with Turkish letters ("Özbekçadan köçadigan xato" and "Tabiiy turkça variant") — recommend fixing to "O‘zbekchadan ko‘chadigan xato" and "Tabiiy turkcha variant" in a UI pass.
4. Pedagogical pacing note (lesson_tr_a1_05): Dialogue line 4 now uses idiomatic "Saat yedide orada olurum." (aorist/geniş zaman), which is taught formally in lesson_tr_a2_06. Native Turkish teachers should confirm whether introducing "orada olurum" as a fixed formulaic A1 chunk (similar to "görüşürüz", "alabilir miyim") is preferred over rewriting the line to a near-future motion verb like "Saat yedide sinemada buluşuyoruz.".
5. Character-to-voice naming convention: Across all 12 lessons, dialogueLines use speaker="Ahmet" (TTS voice tr-TR-AhmetNeural) for the male learner character named "Sardor" inside the dialogue text, and some reading/mastery questions refer to him as "Sardor" even when his name does not appear in that specific dialogue (e.g. lesson_tr_a1_03 masteryQuestions[0]). Verify this does not confuse learners reading the dialogue transcript.
6. Proper-noun & place-name conventions to confirm with a TDK editor: "Kadıköy iskelesine" (generic pier vs capitalized "Kadıköy İskelesi'ne" in lesson_tr_a2_01 reading), "Galata Otel'e" (brand name vs possessive "Galata Oteli'ne" in lesson_tr_a1_06 reading), and colloquial "abicim" in lesson_tr_a1_03 hookUz (TDK written form "ağabeyciğim").
7. Pronunciation guide convention: The "ipa" and "pronunciationGuide" fields use learner-friendly syllable-stress notation (e.g., [MER-ha-ba], [ŞİM-di]) rather than strict IPA. A native Istanbul phonetician should review secondary stress and soft-g ([ğ]) lengthening conventions across all 12 lessons for uniformity.
8. Audio regeneration recommended for 3 B2 dialogue tracks where spoken Turkish text was fixed: audio_tr_b2_04 (sordun mu -> sordunuz mu for Siz register consistency), audio_tr_b2_05 (eksikliğini -> ihtiyacını for idiomatic collocation with karşılamak), and audio_tr_b2_06 (removed stray ungrammatical 'Kurum' in dialogueLines[2].tr). Orthographic-only edits in audio_tr_b1_04 ('Marmara Bölgesi'nde') and audio_tr_b2_06 ('Öz geçmişimi') do not alter spoken pronunciation.
9. Register nuance verified across B1-06 vs B2-06: 'rica ederim' in B1-06 (resident/customer emails to Site Yönetimi or an internet provider) is idiomatic and polite in Turkish customer correspondence, while 'arz ederim' in B2-06 is strictly required for formal 'dilekçe' petitions addressed upward to state or academic authorities (e.g., Fakülte Dekanlığına). Human TÖMER reviewers may optionally add a one-line cross-reference in B2-06 noting that everyday customer emails still permit 'rica ederim'.
10. All 12 lessons (6 B1 + 6 B2) preserve 100% of original lesson/question/flashcard/audio/visual/video IDs and reviewStatus='published'. All 84 quiz/lab/writing/mastery/reinforcement items were verified for unambiguous single-correct keys and aligned UZ/RU feedback.
11. Exact lesson distribution audited: m05_c1.json contains 5 lessons (lesson_tr_c1_01..05), m06_c2.json contains 4 lessons (lesson_tr_c2_01..04), and m07_tys.json contains 3 lessons (lesson_tr_tys_01..03) — 12 lessons total.
12. In m06_c2.json and m07_tys.json, 100% of multiple-choice questions currently author correctIndex = 0 (first option). Confirm that Web and Flutter quiz runners shuffle options deterministically at runtime, or vary authored option order during human expert review.
13. No IDs, reviewStatus ('published'), or dialogueAudioId mappings were modified. In lesson_tr_c2_02.dialogueLines[0].tr, 'sözdizimine' -> 'söz dizimine' has identical phonetic pronunciation and does not require TTS audio regeneration.
14. In m05_c1.json lesson_tr_c1_05, minor stylistic calques ('kristal gibi net' in dialogueLines[0].tr, 'bağımsız araştırma kaslarını' in reading.passageTr, and 'yapay zekâ araçları ... güçlü bir yöntemdir' in sampleResponse) were preserved to avoid unnecessary audio/rubric churn and are flagged for native Turkish stylist review.
15. Several long concessive clauses across m05_c1.json and m07_tys.json place a pause comma immediately after '-sa da,' (e.g., 'Her ne kadar ... olsa da, ...'). While common in contemporary Turkish academic prose, strict TDK punctuation rules omit commas after conditional '-sa/-se' and conjunction 'da/de'; confirm preferred house style with TÖMER/YEE experts.
16. No lesson was marked human-reviewed; all content remains AI-audited only and awaits native Turkish TÖMER/YEE & Uzbek pedagogical sign-off.
17. TTS audio regeneration required for ONLY two modified audio transcripts where spoken words changed: assessments.json -> lesson_tr_a2_99 (audio_tr_a2_99: listeningLines[1..2].tr) and lesson_tr_b1_99 (audio_tr_b1_99: listeningLines[0].tr, 'Sardor' -> 'Ahmet'). All other Turkish script fixes (tarihî, ana dal, Müzesinden, başrestoratörümüzün) are purely orthographic and do not alter spoken pronunciation.
18. Build pipeline rebuild needed after human sign-off: run prepare-turkish-media.mjs (for regenerated audio) and prepare-turkish.mjs to propagate fixes into published.json, learner.json, placement-questions.json, turkish_curriculum.g.dart, and SQL migrations.
19. Psychometric option-length bias & distractor plausibility review recommended before field piloting: correct options are >1.5x longer than average distractors on 14/39 MCQs in assessments.json (notably speaking/reading items q_tr_a2_99_05, q_tr_b1_99_05, q_tr_b2_99_02/05, q_tr_c1_99_02/05, q_tr_c2_99_02/05), 7/18 items in placement.json (especially C1 item q_tr_place_03 at 2.92x where distractors use A1/absurd phrasing that lower-level learners can eliminate without C1 mastery, plus q_tr_place_15 at 2.18x), and 14/71 MCQs in tys_mock_full.json (notably r25, r26, r31, r36, l11, l12, l18, l21, l29).
20. Answer-key verification passed 100% across all 128 objective MCQs (39 in assessments.json + 18 in placement.json + 40 Reading + 30 Listening + 1 TYS reinforcement in tys_mock_full.json) plus 3 fill_blank items in assessments.json: every MCQ has 1 unambiguously correct answer strictly supported by its passage/clip, aligned explanation/explanationRu/explanations[], and zero spoiler phrases.
21. Writing & Speaking verification in tys_mock_full.json passed 100%: q_tr_tys_99_w1 (minWords=125, points=10, authentic 164-word dilekçe sample, 4 bilingual rubrics), q_tr_tys_99_w2 (minWords=200, points=15, authentic 279-word 4-paragraph essay sample, 4 bilingual rubrics), q_tr_tys_99_s0 (points=10, 60s prep / 120s speak, 135-word sample, 4 bilingual rubrics), and q_tr_tys_99_s1..s7 (authentic B2-C1 prompts, 59-73 word samples, 4 bilingual rubrics each).
22. Honest non-TYS / non-calibrated wording check passed inside all three assigned JSON files (assessments.json level exits claim only module-level checks without awarding a TYS band or full C2 mastery; placement.json makes no empirical calibration claims). However, inspect scripts/prepare-turkish.mjs (outside this audit's edit scope) lines ~639-641 (generic checkpoint summary step referencing 'TYS B2–C1 tayyorgarlik darajangiz' on A1-C2 exits) and line ~685 (comment '18 calibrated A1-C1 items') to ensure downstream compiled outputs keep the same strict honesty.
23. No item has been marked human-reviewed. Native TFL/YEE TYS psychometric review and live learner piloting remain required before claiming empirical calibration on placement.json or equating on tys_mock_full.json.

---

## 4. Sign-Off Workflow
1. Record per-lesson review status and comments in `content/turkish/review/expert-review-sheet.csv`.
2. For each approved lesson, update `content/turkish/editorial-status.json`:
   - `"humanReviewStatus": "approved"`
   - `"humanReviewer": "<Full Name, Credential>"`
   - `"humanReviewedAt": "YYYY-MM-DDTHH:MM:SSZ"`
3. Re-run `node scripts/prepare-turkish.mjs` and `node scripts/verify-turkish-curriculum.mjs` to recompile learner payloads and verify editorial integrity.
