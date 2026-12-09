# Kompyuter savodxonligi: manbalar auditi

**Sana:** 2026-12-09  
**Tekshiruv:** 50 darsdagi 72 noyob URL; HTTP GET, redirect yakuni va sahifa sarlavhasi tekshirildi.

## Natija

- 70 URL `200` qaytardi.
- 2 URL bot tekshiruvi sabab `403` qaytardi: Kingston RAM maqolasi va UNESCO hujjati. Bularni buzilgan deb hisoblamadim.
- `404`, `410` yoki DNS xatosi qolmadi.
- Yettita eski GCFGlobal URL ishlaydi, lekin LearnFree’dagi umumiy kurs sahifasiga yo‘naltiradi. Ular aniq dars maqolasini ochmaydi.

## Tuzatilgan manbalar

- `lesson_computer_07_02`: `support.google.com/mail/answer/8158` sahifasi “Change the name on your Gmail account” deb ochildi va email yozish mavzusiga mos emas edi. U olib tashlandi. Qolgan Google manbasi “Send or unsend Gmail messages” sahifasiga olib boradi; unda To, Cc, Bcc va mavzu maydonlari ko‘rsatilgan.
- `lesson_computer_05_02` va `lesson_computer_09_04`: mavjud Windows Security havolasi 404 edi. O‘rnatish darsidan u olib tashlandi; xavfsizlik darsida Microsoft Learn’dagi Windows Security ilovasida Defender Antivirus bo‘yicha sahifaga almashtirildi.
- `lesson_computer_09_03`: mavjud Windows maxfiylik havolasi 404 edi. U Windows Privacy hujjatlariga almashtirildi. Google akkauntiga ulangan tashqi ilovalarni boshqarish manbasi saqlandi.

Manba yangilanishlari `m05.json`, `m07.json` va `m09.json` da bajarilib, `published.json`, `learner.json`, kurs katalogi, SQL seed va mobil kurs ma’lumoti qayta yaratildi.

## Qolgan cheklovlar

GCFGlobal’ning eski URL’lari hozir `Computer Basics`, `Basic Computer Skills` yoki `Word: Foundations` umumiy kurs sahifalariga boradi. Ular buzilmagan, ammo muayyan darsni bevosita qo‘llaydigan manba sifatida zaifroq.

Kingston va UNESCO sahifalarida `403` bot himoyasi sabab mazmunni avtomatik tasdiqlab bo‘lmadi. Kingston URL sarlavhasida RAM mavzusi aniq, lekin u `lesson_computer_01_04` dagi CPU, SSD/HDD va motherboard qismlarining barchasini qamramaydi.
