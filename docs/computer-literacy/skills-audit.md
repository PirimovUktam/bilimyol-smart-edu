# GitHub Agent Skills auditi va o‘rnatish

**Sana:** 2026-12-08  
**Tekshiruv snapshoti:** 17:04 UTC (22:04, Asia/Tashkent)  
**Scope:** skill izlash, tekshirish va loyiha ichiga o‘rnatish. Kurs modullari, mavjud ishlar va production muhitiga tegilmadi.

## Natija

Quyidagi 11 ta skill rasmiy Codex installer’i bilan, aniq commit SHA’lariga mahkamlanib, .agents/skills/ ichiga o‘rnatildi:

| Loyiha yo‘li | Manba va SHA | Qo‘llash |
| --- | --- | --- |
| .agents/skills/socratic-tutor/ | [Jane Street](https://github.com/janestreet/agent_skills), 45a7e47ad18b692e0df94df5619bc38b482f3d51 | Boshlang‘ich bilimni aniqlash, darajalarni xaritalash, oraliqli takrorlash va yakuniy baholash. Kursda aniq izoh va namoyishlar savollardan oldin turadi. |
| .agents/skills/anatomy/ | [Anatomy](https://github.com/wheresryan22/anatomy), 1482e8469b0a9e0d8cc18ea2740a01423d29ae80 | Kompyuter qismlarini izometrik SVG ko‘rgazmasi orqali tushuntirish. Skillning o‘zida Codex va Antigravity mosligi aytilgan. |
| .agents/skills/animate/ | [Emil Kowalski](https://github.com/emilkowalski/skills), f2a50de0df80919bea4a498af1c7d2b38bce5ebf | Animatsiya ta’limiy maqsadga xizmat qilsa, uning usuli va harakatini tanlash. |
| .agents/skills/review-animations/ | Shu repo va SHA | Animatsiyadagi tezlik, harakat, uzilish va accessibility’ni ko‘rib chiqish. Skill ichida avtomatik chaqirish o‘chirilgan; aniq audit vazifasida chaqirish kerak. |
| .agents/skills/improve-animations/ | Shu repo va SHA | Mavjud motion’ni o‘qib, ustuvor audit va bajariladigan reja tuzish; skill kodni o‘zi tahrirlamaydi. |
| .agents/skills/test-driven-development/ | [Addy Osmani](https://github.com/addyosmani/agent-skills), 57d90c8b288b6d87787e6451f24af6e095ef4488 | Yangi xatti-harakat va kod mantiqiga test-first jarayoni. Statik kontentning o‘zi uchun majburiy emas. |
| .agents/skills/incremental-implementation/ | Shu repo va SHA | Ko‘p faylli ishni kichik, tekshiriladigan bosqichlarga bo‘lish. Skilldagi commit talabi bu vazifada qo‘llanmaydi, chunki foydalanuvchi commit/push’ni taqiqlagan. |
| .agents/skills/code-review-and-quality/ | Shu repo va SHA | O‘zgarishni correctness, o‘qilishi, arxitektura, xavfsizlik va tezlik bo‘yicha tekshirish. |
| .agents/skills/strategic-compact/ | [Everything Claude Code](https://github.com/affaan-m/everything-claude-code), 4adeee6732a12d1540f49a4d50a38ce8c97f9a53 | Katta ishni bosqichlarga ajratganda kontekstni ixchamlashtirish va muhim holatni saqlash. Claude hook’lariga oid ko‘rsatmalar Codex’da qo‘llanmaydi. |
| .agents/skills/context-optimization/ | [Agent Skills for Context Engineering](https://github.com/Muratcankoylan/Agent-Skills-for-Context-Engineering), 9f062cad10b9d2d46c0aa4206b025be6bb5a85b1 | Kerakli kontekstni tanlash, eski tool chiqishini qisqartirish, vazifani agentlarga ajratish va optimizatsiyani o‘lchash. Ichidagi inglizcha 4-belgi/token taxmini o‘zbekcha matnga mos emas; tokenni aniq o‘lchash sifatida ishlatilmaydi. Python yordamchi skripti o‘qildi, bajarilmadi. |
| .agents/skills/humanizer/ | [blader/humanizer](https://github.com/blader/humanizer), a32f24407364c74c812b43c15926d638bee1e072 | O‘zbekcha matnda qolip ibora, soxta parallel tuzilma va keraksiz bezaklarni ko‘rish uchun o‘rnatildi. Faqat ma’noni buzmaydigan joylarda qo‘llanadi; tilga xos tahrirni metodist ko‘rib chiqadi. |

Skill papkalariga tegishli repo litsenziyasi nusxasi ham qo‘shildi. Anatomy skill papkasiga repo’dagi 173 ta fayl, jumladan kit, misollar, manbalar va tekshiruv materiallari kirdi. Uni faqat SKILL.md bilan cheklash yordamchi ko‘rsatmalarni yetishmasligiga olib kelardi.

## Nomzodlar tekshiruvi

Yulduzlar GitHub repo sahifasidan bir xil tekshiruv oynasida olindi. Ular vaqtga qarab o‘zgaradi; bu sonlar snapshotga tegishli.

| Repo | Stars | HEAD commit sanasi | Litsenziya | Qaror |
| --- | ---: | --- | --- | --- |
| [janestreet/agent_skills](https://github.com/janestreet/agent_skills) | 17,761 | 2026-11-30 | MIT | socratic-tutor o‘rnatildi. |
| [wheresryan22/anatomy](https://github.com/wheresryan22/anatomy) | 30,847 | 2026-10-19 | MIT | anatomy o‘rnatildi. Repo sahifasida v1.1.0 release bor. Tarixiy qayddagi 18-oktabr commit sanasi sahifada 19-oktabr deb ko‘rindi. |
| [emilkowalski/skills](https://github.com/emilkowalski/skills) | 63,731 | 2026-12-02 | MIT | So‘ralgan uchta skill yo‘li topildi va o‘rnatildi; release sahifasida chiqarilgan reliz ko‘rsatilmagan. |
| [addyosmani/agent-skills](https://github.com/addyosmani/agent-skills) | 123,508 | 2026-12-03 | MIT | TDD, incremental implementation va code review skill’lari topildi; latest release v0.6.19. |
| [blader/humanizer](https://github.com/blader/humanizer) | 78,327 | 2026-11-19 | MIT | Tekshirildi va loyiha ichiga o‘rnatildi; latest release v4.0.0. Qoidalar o‘zbekcha matnga to‘g‘ri keladigan holatlarda qo‘llanadi. |
| [affaan-m/everything-claude-code](https://github.com/affaan-m/everything-claude-code) | 319,269 | 2026-11-20 | MIT | Yaqinda yangilangan ro‘yxatdagi eng katta repo. strategic-compact o‘rnatildi; latest release v2.2.3. |
| [Muratcankoylan/Agent-Skills-for-Context-Engineering](https://github.com/Muratcankoylan/Agent-Skills-for-Context-Engineering) | 18,502 | 2026-11-27 | MIT | Kengroq kontekst samaradorligi uchun context-optimization o‘rnatildi; latest release v2.3.0. |
| [coleam00/context-engineering-intro](https://github.com/coleam00/context-engineering-intro) | 13,926 | 2026-03-16 | MIT | Tekshirildi, o‘rnatilmadi: mavjud skill agentlar jamoasini qurishga qaratilgan, oxirgi commit esa so‘ralgan davrdan oldin. |
| [rtk-ai/rtk](https://github.com/rtk-ai/rtk) | 89,161 | 2026-12-07 | Apache-2.0 | Tekshirildi, o‘rnatilmadi: rtk-tdd skill’i Rust TDD’ga xos. |

### Tekshiruv usuli va cheklovlar

GitHub public REST API token ishlatmasdan rate-limit bo‘yicha HTTP 403 qaytardi. Shuning uchun yulduzlar, default branch, commit tarixi va release’lar rasmiy GitHub repo/commit/release sahifalaridan, commit SHA va fayl yo‘llari esa public Git read-only checkout’laridan solishtirildi. Yulduzlar 17:04 UTC snapshotida qayd qilindi; pushed_at API maydoni ishlatilmadi. Skills SKILL.md fayllari o‘qildi, litsenziyalar ko‘rildi; ixtiyoriy scriptlar faqat tekshirildi, ishga tushirilmadi.

Codex’ning [rasmiy skill hujjati](https://developers.openai.com/codex/skills) repo ichidagi .agents/skills/ katalogini skanerlashini va yangi skill’larni avtomatik aniqlashini bildiradi. Google Antigravity’ning [rasmiy hujjati](https://antigravity.google/docs/skills) ham shu katalogni standart loyiha joyi sifatida tasdiqlaydi. Skill faylida Codex va Antigravity mosligi Anatomy’gagina aniq aytilgan; qolgan skill’lar Agent Skills standard SKILL.md formatida, vendor tomonidan alohida tekshirilgani tasdiqlanmagan.

## Holat

- O‘rnatilgan GitHub skill’larning SKILL.md blob ID’si repo’dagi tanlangan commit bilan tengligi tekshirildi; Anatomy repo to‘liq nusxalangan.
- O‘n bir GitHub skill katalogi .agents/skills/ ichida bor.
- O‘rnatishdan oldingi inventory’da tanlangan nomlar topilmadi; dublikat katalog yaratilmagan.
- Auditda browser hujjatlari uchun paydo bo‘lgan .playwright-mcp/ snapshotlari olib tashlandi. content/computer-literacy/, output/ va manba modullariga tegilmadi.
- Commit, push, migration, deploy yoki tashqi skill scriptlarini bajarish amalga oshirilmadi.
- Skills katalogi keyingi Codex/Antigravity turn’larida ko‘rinadi. Hozirgi sessiyada ko‘rinmasa, Codex hujjatidagi ko‘rsatmaga ko‘ra ilovani qayta ishga tushiring.

## 2026-12-09 qayta tekshiruv

- `Muratcankoylan/Agent-Skills-for-Context-Engineering` 18,503 yulduzga yetdi; `context-optimization` faylining GitHub’dagi oxirgi yangilanishi 2026-11-26 deb tekshirildi. U `.agents/skills/context-optimization/` ichida bor, qayta o‘rnatish kerak bo‘lmadi.
- `strategic-compact` skill’i ko‘proq yulduzli Everything Claude Code reposidan, ammo uning fayli 2026-10-30 da o‘zgargan; oxirgi 30 kun shartiga kirmaydi. Ikkala ko‘nikma ham qoldi: birinchisi yangilik va kontekst samaradorligi mezoniga, ikkinchisi bosqichlarni qisqa handoff qilishga xizmat qiladi.
