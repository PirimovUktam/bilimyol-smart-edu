# BilimYo‘l Smart Edu — Savol Takrorlanishi (Anti-Repetition) Audit Hujjati

**Sana:** 2026-12-22  
**Branch:** `feat/universal-variant-engine` (`origin/main` `290f8bb`)  
**Audit qamrovi:** Web (React/TS), Mobile (Flutter), Supabase PostgreSQL RPC/Trigger va Edge Functions (`yolchi-tutor`).

---

## 1. Muammoning isbotlangan asosiy sababi

Noto‘g‘ri javobdan keyin o‘quvchiga aynan o‘sha savol (bir xil sonlar, matn va variantlar bilan) qayta berilishi **to‘rt qatlamdagi bir-biriga bog‘langan cheklov** natijasidir:

### 1.1 Web UI (`InteractiveLessonView.tsx` va `ReinforcementModal.tsx`)
- `src/features/lesson/InteractiveLessonView.tsx:512-526` — `handleRetryExercise()` faqat `clearAnswerResult()` chaqiradi va lokal tanlov holatlarini (`pickedOption`, `matchedPairs`, `selectedMatchLeft`, `orderedTokenIndices`, `hasSubmittedCurrent`) tozalaydi. Joriy qadamning `interactiveQuestion` obyekti o‘zgarmaydi.
- `src/features/lesson/InteractiveLessonView.tsx:1405-1425` — noto‘g‘ri javob kartochkasi aynan shu savol bo‘yicha `lastAnswerResult.correctOption` (to‘g‘ri javob) va izohni ko‘rsatganidan so‘ng, qayta urinishda o‘quvchi oldingi javobni shunchaki belgilab o‘ta oladi.
- `src/features/reinforcement/ReinforcementModal.tsx:420-480` — mustahkamlash oynasida ham noto‘g‘ri javobdan keyin `feedbackState === 'incorrect'` holatida `failureFeedback.correctOption` ko‘rsatiladi, biroq foydalanuvchi o‘sha `question` ustida boshqa variantni bosib qayta `handleSubmit()` yubora oladi.

### 1.2 Web State Management (`useLessonStore.ts`)
- `src/app/store/useLessonStore.ts:1131-1133` — `clearAnswerResult()` faqat `lastAnswerResult`, `showAIPanel` va `error` maydonlarini `null`/`false` qiladi; hech qanday server variant so‘rovi yuborilmaydi.
- `src/app/store/useLessonStore.ts:1105-1129` — `switchToAlternateExercise()` faqat darsda statik `alternateExercise` maydoni mavjud bo‘lgan oz sonli nazorat (checkpoint) darslaridagina bir marta almashtirish imkonini beradi va tarixiy takrorlanmaslikni ta’minlamaydi.

### 1.3 Flutter Mobile (`providers.dart` va `interactive_lesson_screen.dart`)
- `mobile/lib/app/providers.dart:1755-1860` — `submitInteractiveQuiz()` noto‘g‘ri javobdan so‘ng `state.lesson` va joriy qadamning `interactiveQuestion` obyektini o‘zgarishsiz qoldiradi.
- `mobile/lib/features/lesson/interactive_lesson_screen.dart:1080-1085` — `final reveal = result != null && !result.isCorrect;` holatida xato feedback ko‘rsatilganidan keyin ham aynan o‘sha savol qayta tanlanishi va qayta yuborilishi mumkin.

### 1.4 Backend va PostgreSQL baholash/yakunlash qoidalari
Server darajasidagi yakunlash mexanizmi o‘zi bazaviy `question_id` ni qayta topshirishni talab qiladi:
- `supabase/migrations/20261222100010_ws1_grading_and_completion_fixes.sql:473-636` — `public.complete_lesson`:
  - **ELSE tarmog‘i** (Ingliz tili, Mantiq va boshqa kurslar, `L607-615`): har bir bazaviy qadam `question_id` bo‘yicha `public.answer_attempts` dagi eng oxirgi urinish `is_correct = true` bo‘lishini shart qiladi.
  - **Fizika / Kompyuter savodxonligi / Turk tili tarmog‘i** (`L572-586`): faqat bazaviy qadam `question_id` lari kesimida `latest.is_correct` sonini `roadmap_nodes.required_score` chegarasi bilan solishtiradi.
- `supabase/migrations/20261116000100_math_mastery_pilot.sql:237-260` — `bilimyol_private.math_progression`: faqat `bilimyol_private.math_pilot_items.question_id` bazaviy ID laridagi eng oxirgi urinishlarni hisoblaydi.
- `supabase/migrations/20261222100010_ws1_grading_and_completion_fixes.sql:114` — `bilimyol_private.submit_answer_attempt` standart `idempotency_key` sifatida `p_lesson_id || ':' || p_question_id || ':' || p_selected_index` ishlatadi, bu esa bir xil `question_id` ni boshqa indeks bilan erkin qayta topshirishga ruxsat beradi.
- `supabase/migrations/20261015000001_followup_security_persistence_hardening.sql:855-883` — `public.validate_answer_attempt_context()` triggeri `public.questions` da mavjud savollar uchun `NEW.course_id` va `NEW.skill_id` mosligini tekshiradi.

### 1.5 Ma’lumotlar modeli yetishmovchiligi
Platformada shu paytgacha quyidagi mexanizmlar umuman mavjud emas:
- `template_id`, `variant_id`, `variant_source_question_id`, `generation_seed`, `content_hash`, `variant_provenance`;
- har bir o‘quvchi va bazaviy savol kesimidagi berilgan variantlar tarixi (`question_variant_issues`);
- bir vaqtli (parallel) so‘rovlarni va sahifa yangilanishini boshqaruvchi idempotent server RPC oqimi;
- variantni to‘g‘ri yechganda bazaviy savolga baho o‘tkazuvchi (credit transfer) mexanizm.

---

## 2. Arxitektura yechimi xulosasi

1. **Ko‘p bosqichli universal variant zanjiri (barcha fanlar uchun):**
   - **1-bosqich (Parametrik deterministik):** Matematika (8 tur) va Fizika (10 tur) uchun solver orqali mustaqil tekshiriladigan parametrli generatorlar (TS, Dart va SQL da yagona Park–Miller PRNG + SHA-256 `content_hash` + golden vektorlar).
   - **2-bosqich (Kuratsiya qilingan ekvivalent havza):** bir xil `course_id`, `skill_id`, `difficulty`, javob rejimi oilasi va `cefrLevel` shartlari bilan takrorlanmaydigan (hash + Jaccard < 0.85) ekvivalent savollar (`reinforcement_exercise`, `alternate_exercise`, `public.questions WHERE NOT is_placement AND NOT is_variant`).
   - **3-bosqich (AI ko‘r-ko‘rona ikki bosqichli tekshiruv):** mavjud `yolchi-tutor` Edge Function orqali (nomatematik tanlov savollari uchun), generatsiya + variantlari aralashtirilgan mustaqil ikkinchi tekshiruv.
   - **4-bosqich (`exhausted`):** havza va AI imkoni tugasa, hech qachon eski savol yashirincha qaytarilmaydi — o‘quvchiga aniq xabar va qayta tekshirish tugmasi ko‘rsatiladi.
2. **Baho o‘tkazish (`credit_variant_attempt` triggeri):** `complete_lesson`, `math_progression` va `submit_answer_attempt` qayta yozilmasdan, variantga to‘g‘ri javob berilganda bazaviy `source_question_id` uchun `idempotency_key = 'variant-credit:' || issue_id` bilan hosila yozuv avtomatik qo‘shiladi.
3. **Javob kaliti xavfsizligi:** clientga yuboriladigan barcha variant payloadlari `public.sanitize_learner_content` orqali tozalanadi (`correctIndex`, `acceptedAnswers`, `explanation`, `mistakeFeedback*` uzatilmaydi).
