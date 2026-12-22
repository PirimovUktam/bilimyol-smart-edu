# Kompyuter savodxonligi: chuqur pedagogik va vizual audit (Phase 2)

**Sana:** 2026-12-21
**Branch:** `claude/nervous-pike-2680c9`

## Qamrov

- 50 ta darsning matni boshidan oxirigacha o‘qildi: kirish, maqsadlar, izohlar, terminlar, ko‘rsatma, vizual, mashq, topshiriq, xulosa, manbalar.
- 250 ta dars savoli va 65 ta baholash savoli (11 modul baholashi va yakuniy) alohida-alohida tekshirildi: variantlar soni, to‘g‘ri javob indeksi, izohlar, xato variantlar uchun fikr-mulohaza, dublikat savol va variantlar.
- Vizual turlar va renderer (`ComputerLiteracyVisual.tsx`) solishtirildi: flow 24, hierarchy 7, diagram 7, comparison 5, keyboard 3, spreadsheet 3, anatomy 1.

## Tuzatilgan kamchiliklar

| Fayl | Muammo | Tuzatish |
|---|---|---|
| m01 | «Hardware: ushlash yoki ko‘rish mumkin bo‘lgan qismlari: monitor, ...» ikki nuqta ikki marta | ro‘yxat «masalan» bilan ajratildi |
| m04 | «Windows har doim bir xil adni ... taqiqlaydi» so‘z tartibi xato | «Windows butun kompyuterda bir xil nomni taqiqlaydi» |
| m04 | «Recycle Bin (Windows 11) yoki Recycle Bin (Windows 10)» ma’nosiz takror | «Recycle Bin (Savat)» |
| m04, m10 | O‘lchamlardagi son oraliqlari vergulga aylanib qolgan edi («5, 8 ta», «45, 60 daqiqa») | defis bilan tiklandi («5-8 ta», «45-60 daqiqa») |
| m04 | Uchta juda uzun jumla (31, 35, 39 so‘z) | qisqa jumlalarga bo‘lindi |
| m08 | AVERAGE izohi noaniq edi («hisobga boshqacha ta’sir qiladi») | aniq: bo‘sh va matnli kataklar hisobga olinmaydi, nol hisobga kiradi |
| m10 | Nuqta-vergul bilan bog‘langan ikki fikr | ikkita jumlaga bo‘lindi |
| assessments | «buyruği» turkcha ğ bilan | «buyrug‘i» |

## Tekshirildi, lekin o‘zgartirilmadi

- Savol `difficulty` maydoni `computerLiteracy.ts:79` da doim `easy` qilib qo‘yiladi. Kursda placement savollari yo‘q (guided onboarding ishlatiladi), adaptiv tanlovga ta’siri yo‘q, faqat UI/admin ko‘rinishiga tegishli.
- Assessment S1 (`login.example.uz.verify-account.test`): ro‘yxatdan o‘tgan domen haqiqatan `verify-account.test`, javob to‘g‘ri.
- «Backup» atamasi ba’zi darslarda «zaxira», ba’zilarida «zaxira nusxa» deb izohlangan: ma’no bir xil, bu past darajadagi uslub nomutanosibligi.

## Sinov natijalari

- `npm run typecheck`: o‘tdi.
- `npm run lint`: yangi xato yo‘q; 14 ta avvaldan mavjud ogohlantirish (fast refresh, unused vars, exhaustive-deps).
- `npm test`: 81 fayl, 569 test o‘tdi.
- `npm run build`: o‘tdi.
- `flutter analyze`: muammo topilmadi.
- `flutter test`: 588 test o‘tdi, 2 o‘tkazib yuborilgan. Avvaldan mavjud bitta test xatosi tuzatildi: mobil test barcha checkpointdan 80% kutardi, manba esa modul baholashiga 70%, yakuniyga 80% qo‘yadi.
- Playwright E2E (`npm run test:e2e`, offline): to‘liq o‘tdi, jumladan pilot knowledge map.

## Saqlanmagan / cheklovlar

- Supabase migration faqat qayta yaratildi; production bazasiga qo‘llanmadi va deploy qilinmadi (foydalanuvchi ko‘rsatmasiga muvofiq).
- Yangi kurs kontenti sahifa ko‘rinishida alohida ko‘rish orqali emas, E2E suitlar orqali tekshirildi.
