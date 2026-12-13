# BilimYo‘l Fizika Ta’lim Tizimi — Antigravity Skills Auditi

**Sana:** 2026-12-12  
**Ishchi tarmoq (worktree):** `physics_education_rebuild`

## 1. Mavjud Workspace va Global Skills Tekshiruvi

Loyiha (`.agents/skills/`, `.agents/rules/edtech-ui.md`) va global Antigravity muhitidagi mavjud skilllar audit qilindi hamda fizika ta’lim tizimini qurishda bevosita qo‘llandi:

| Skill | Joylashuv | Fizika tizimidagi vazifasi |
|---|---|---|
| `anatomy` | `.agents/skills/anatomy/` | Fizik asboblar, optik stendlar, elektr zanjirlari va mexanik qurilmalarni aniq matematik modelga bog‘langan SVG chizmalar orqali tasvirlash |
| `animate` / `review-animations` / `improve-animations` | `.agents/skills/` | Silliq, GPU-tejamkor va `prefers-reduced-motion` talabiga mos laboratoriya hamda UI animatsiyalari |
| `socratic-tutor` | `.agents/skills/socratic-tutor/` | Diagnostika, bosqichma-bosqich darajalash (0 → A+), oraliqli takrorlash (SRS flashcardlar) va yakuniy sinov |
| `edtech-redesign` + `edtech-ui.md` | `.agents/skills/edtech-redesign/` | Zamonaviy EdTech kartochkalari, tipografik urg‘ular, progress va mikro-interaksiyalar |
| `test-driven-development` / `incremental-implementation` / `code-review-and-quality` | `.agents/skills/` | Har bir fizik model, komponent va ma’lumot qatlamini testlar bilan bosqichma-bosqich tekshirish |
| `supabase` / `supabase-postgres-best-practices` | Global Supabase plugin | RLS xavfsizligi, `sanitize_learner_content`, `SECURITY DEFINER` qidiruv yo‘li (`search_path`) va idempotent migratsiya |
| `flutter-*` / `dart-*` | Global Flutter plugin | Flutter mobil ilovasida responsive maket, `CustomPainter` vizualizatsiya va widget testlari |
| `bilimyol-journey-qa` | `.agents/skills/bilimyol-journey-qa/` | Web, izolyatsiyalangan PostgreSQL va Flutter bo‘yicha o‘quvchi oqimini end-to-end tekshirish |

## 2. Tashqi `skills.sh` Qidiruvi va Sifat Saralashi

`npx skills find` orqali `physics`, `simulation`, `visualization` yo‘nalishlari tekshirildi:
- Topilgan ko‘pchilik paketlar o‘yin dvigatellariga (`godot-physics`, `unity-physics`, `roblox-physics`, `phaser-arcade-physics`, `ue-physics-collision`) yoki Python oflayn grafik kutubxonalariga (`manim`, `matplotlib`, `seaborn`, `sympy`) xos bo‘lib, BilimYo‘lning React + TypeScript + KaTeX + SVG/Canvas va Flutter stackiga mos emas.
- Kam o‘rnatilgan (<350 install) uchinchi tomon paketlari (`omer-metin/skills-for-antigravity@physics-simulation`, `wentorai/research-plugins@physics-skills`) xavfsizlik va ishonchlilik mezoniga ko‘ra o‘rnatilmadi.

## 3. Loyiha Uchun Maxsus Yaratilgan Antigravity Fizika Skilllari

Antigravity `SKILL.md` standartiga muvofiq BilimYo‘l fizika tizimi uchun 3 ta ixtisoslashgan loyiha skill yaratildi:

1. **`.agents/skills/bilimyol-physics-curriculum/SKILL.md`** — `PHENOMENON → PREDICT → EXPERIMENT → VISUALIZE → UNDERSTAND → MATHEMATIZE → PRACTICE → MASTER` metodikasi, 0 dan Milliy sertifikat A+ gacha 8 modulli curriculum, 15 qismli dars standarti va kurs izolyatsiyasi qoidalari.
2. **`.agents/skills/bilimyol-physics-virtual-lab/SKILL.md`** — Deterministik fizik matematik modellar, real vaqtli SVG/Canvas virtual laboratoriyalar, dinamik grafiklar, tajriba jadvallari, xavfsizlik tasnifi (`safe_home` vs `virtual_only`) va accessibility qoidalari.
3. **`.agents/skills/bilimyol-physics-qa/SKILL.md`** — O‘lchamliklar va SI birliklari tekshiruvi, masalalarni mustaqil qayta yechish, 5 darajali Milliy sertifikat A+ baholash nazorati hamda Web/Flutter/PostgreSQL paritet auditi.
