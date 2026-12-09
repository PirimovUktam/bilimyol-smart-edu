# Kompyuter savodxonligi kursi: yakuniy hisobot

**Holat:** 2026-12-09 dagi ishchi nusxada tekshirildi  
**Kurs ID:** `course_computer_literacy_01`  
**Branch:** `codex/profile-account-settings`

## COMPLETED

- Mavjud BilimYo‘l kurs, dars, baholash va progress arxitekturasiga ulanadigan o‘zbekcha kurs tayyorlandi; veb va Flutter ma’lumot oqimlari bir xil kurs manbasidan foydalanadi.
- Kursda 11 modul va 50 ta dars bor. Har darsda kirish, o‘lchanadigan maqsadlar, tushuntirish, terminlar, ko‘rsatma, misol, topshiriq, xulosa, manbalar va 5 ta tushunish savoli mavjud.
- Jami 250 ta dars savoli, 11 ta modul baholashi (har birida 5 savol) va 10 savolli yakuniy baholash bor.
- Har bir darsga mavzuga mos vizual biriktirilgan; 9 ta boshqariladigan motion ketma-ketligi yaratilgan. Kursda darsga qarab ishlaydigan 50 ta amaliy mashq, 18 xil mashq turi bor.
- Veb va mobil progress, mashqni qayta boshlash, baholash, xatoga izoh va navigatsiya oqimlariga integratsiya qilindi. SQL o‘zgarishi additive; xavfsizlik siyosatlari migration manbasida belgilangan.
- Klaviatura darslari alohida bajariladigan vazifalarga ajratildi: Space/Shift/Tab/kursor; saqlash/nusxa/oyna almashtirish/qulflash; takrorlangan so‘zni Backspace yoki Delete bilan tuzatish va to‘g‘ri jumlani nusxalash. Tugmalar bajarilmaguncha dars yakunlanmaydi. Windows+L faqat virtual qurilmani ko‘rsatadi.
- So‘ralgan 11 ta loyiha darajasidagi GitHub skill `.agents/skills/` ichiga o‘rnatilgan: Socratic Tutor, Anatomy, Animate, Review Animations, Improve Animations, TDD, Incremental Implementation, Code Review, Strategic Compact, Context Optimization va Humanizer. Tafsilot, SHA, litsenziya va yulduz snapshotlari [skills-audit.md](skills-audit.md) da.

## VERIFIED

- Kontent snapshotida 11 modul, 50 dars, 250 dars savoli, 11 modul baholashi, 10 yakuniy savol, 50 vizual va 9 animatsiya bor. Video fayli yo‘q; soxta yoki buzilgan video manbasi qo‘shilmagan.
- 72 noyob manba URL auditi: 70 ta HTTP 200, Kingston va UNESCO sahifalari bot himoyasi sabab HTTP 403, 404/410/DNS xatosi yo‘q. Yetti GCFGlobal URL umumiy kurs sahifalariga yo‘naltiradi. To‘liq qayd [source-audit.md](source-audit.md) da.
- Veb testlari: `npm test` — 61 fayl, 362 test o‘tdi.  
- Yangi klaviatura komponent testlari: 11 test o‘tdi.  
- Mobil practice testlari: 26 test o‘tdi; `flutter analyze --no-pub` muammosiz yakunlandi.  
- `npm run typecheck` va `npm run build` o‘tdi.  
- `npm run test:e2e` to‘liq o‘tdi: product tour 42 tekshiruv guruhi, 89 responsive/demonstratsiya tasdig‘i, kurs ro‘yxatdan o‘tishi va progress oqimi, uch klaviatura mashqi hamda pilot knowledge map.
- Hallmark komponent statik sweep’i: 0 FAIL, 0 REFLEX; `Sent / Отправленные` variantini email muvaffaqiyati deb noto‘g‘ri talqin qilgan bitta WARN mazmuni tekshirilib dismiss qilindi. Qayd [hallmark-audit.json](hallmark-audit.json) da.
- Izolyatsiyalangan PostgreSQL’da migration va progress/RLS tekshiruvlari oldingi ish bosqichida ikki marta o‘tkazilib o‘tgan. Joriy ishchi nusxada migration qayta qo‘llanmadi.

## NOT COMPLETED

- Dars videosi qo‘shilmadi; hozirgi muhitdagi video generatori yoki asl video talab qiladigan dars uchun dalil yo‘q edi. Tushuntirishlar vizual, animatsiya va interaktiv mashqlar bilan berilgan.
- Yangi migration production bazasiga qo‘llanmadi. Kurs deploy qilinmadi; hech qanday commit yoki push qilinmadi.
- Hallmark’ning `--render` bosqichi bajarilmadi: mashina yoki loyiha dependencies’ida `puppeteer-core` yo‘q. Brauzer E2E’lari alohida o‘tdi.

## REMAINING RISKS

- GCFGlobal’dagi yetti eski havola umumiy kurs sahifasiga olib boradi; Kingston va UNESCO sahifalarining mazmunini `403` sabab avtomatik tasdiqlab bo‘lmadi.
- Production migration holati bu vazifada o‘zgartirilmagan va qayta tekshirilmagan. Production’ga chiqarish oldidan odatiy release jarayonida migration va deploy alohida bajarilishi kerak.
- Vite build’da katta bundle va samarasiz dynamic import ogohlantirishlari bor. Lint muvaffaqiyatli chiqadi, lekin loyihaning boshqa qismlarida avvaldan mavjud warning’lar ko‘rsatadi.
- Git ishchi nusxasida vazifadan oldingi ko‘p uncommitted o‘zgarish saqlanib qolgan; ularni commit yoki push qilinmadi.
