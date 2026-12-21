# Tafakkur Tarmog'i: O'yin dizayn hujjati (GDD)

**Loyiha:** BilimYo'l original o'yini (ikkinchi mustaqil o'yin)
**Janr:** Signal yo'naltirish / mantiqiy boshqotirma (grid puzzle)
**Yo'l:** `/tafakkur` (mustaqil sahifa) · Kirish: Dashboarddagi alohida karta
**Holat:** MVP tayyor, 12 ta qo'lda loyihalangan daraja

## 1. O'yin kimligi

Tafakkur Tarmog'i: buzuq "fikrlash tarmog'i"ni tiklash o'yini. O'yinchi
tarmoq kataklariga modullarni joylashtiradi, so'ng signalni ishga tushiradi.
Signal manbadan chiqib, chizilgan yo'l bo'ylab modullardan o'tib qiymatini
o'zgartiradi va manzil darvozasiga aniq qiymat bilan yetib borishi kerak.

- **Brend nomi:** Tafakkur Tarmog'i (RU: Сеть мышления)
- **Rang yo'nalishi:** BilimYo'l kosmik dizayn tizimi (to'q ko'k fon, binafsha
  va moviy signallar, oltin manzil), lekin o'ziga xos tarmoq vizuallari.
- **Qahramon emas, tarmoq:** o'yin markazida tizim va uning qoidalari turadi.

## 2. Asosiy o'yin sikli

1. Daraja brifingini o'qish (vazifa, manzil qiymati, ko'nikma).
2. Modulni tanlash → bo'sh katakni bosish (yoki modulni bosib qiymatini
   o'zgartirish/olib tashlash).
3. Signalni ishga tushirish (tugma yoki Enter).
4. Natijani o'qish: qiymat, qaysi shart bajarilmaganligi haqida izohli fikr.
5. Yechim topilganda yulduz (1-3), keyingi daraja va saqlangan natija.

Hech qanday taymer yo'q: qiyinlik faqat fikrlash chuqurligidan o'sadi.

## 3. Qoidalar

- Tarmoq to'rtburchak kataklardan iborat; har bir katak bo'sh, to'siq,
  manba yoki manzil bo'lishi mumkin.
- Signal **manbadan manzilga eng qisqa yo'l** bo'ylab yuradi (BFS). Yo'l
  faqat manba, manzil, modullar va ochiq kataklardan o'tadi.
- Har bir modul kiruvchi qiymatni o'zgartiradi (+n, −n, ×n, ÷n faqat bo'linsa,
  %n, juft/toq filtr, raqamlar yig'indisi, yuqori chegara, ishorani teskari).
- **Manzil sharti:** oxirgi qiymat daraja maqsadiga teng bo'lishi shart;
  ba'zi darajalarda qo'shimcha shart (masalan, juft son).
- **Nazorat nuqtalari:** yo'lda uchragan kataklarga kiruvchi qiymat shartni
  qanoatlantirishi kerak (juft/toq, kamida N, ko'pi bilan N, musbat).
- Qiymat 9999 chegarasidan oshsa yoki yo'l juda uzun bo'lsa, signal uziladi.
- Yechim: manzilga yetdi, qiymat mos, barcha nazorat nuqtalari o'tdi.

## 4. G'alaba, mag'lubiyat, qayta o'ynash

Mag'lubiyat yo'q: signal "yetib bormadi" xabarini olib, foydalanuvchi
davom etadi. Har bir urinish sanaladi; daraja istalgancha qayta yechiladi
(«Qayta boshlash»). Yechilgan daraja yulduzlar saqlanadi, eng yaxshi natija
yangilanadi.

## 5. Ko'rsatma va yordam (hint)

- Yulduz: par modul bilan 3, bittasi ortig'i bilan 2, aks holda 1.
- Urinish soni HUDda ko'rinadi.
- Har bir bob saboqlarni bosqichma-bosqich kiritadi (1-bob: arifmetika;
  2-bob: filtrlar va nazorat nuqtalari; 3-bob: strategik tanlov va
  optimallashtirish).
- Xato izohi javobni aytmaydi: «Manzil 10 ni kutadi, signal 8 keldi»,
  «Nazorat nuqtasi kamida 6 talab qiladi» kabi faqat qaysi qoida buzilganini
  ko'rsatadi.

## 6. Ballash va progressiya

- Yulduzlar jami ko'rsatkichi (36 maksimal) bosh sahifada ko'rinadi.
- Natija `localStorage`da versiyalangan yozuv sifatida
  (`bilimyol.tafakkur-tarmogi.v1`), buzilgan yozuv himoyalangan o'qish bilan
  e'tiborsiz qoldiriladi.
- Kelajakda backend adapteri bir xil read/save interfeysini amalga oshirishi
  mumkin: UI o'zgarmaydi.

## 7. Boblar va darajalar

| Bob | Daraja | Yangi tushuncha |
|-----|--------|-----------------|
| 1. Birinchi tarmoq | tt-01..tt-04 | modul, yo'l, manzil qiymati |
| 2. Mantiqiy filtrlar | tt-05..tt-08 | darvoza sharti, nazorat nuqtasi, filtrlar |
| 3. Strategik tarmoq | tt-09..tt-12 | ko'p katakli yo'l, to'siqlar, optimallashtirish |

Har bir daraja `src/features/tafakkur/levels.ts` da tipi bilan yozilgan va
`src/__tests__/TafakkurLevels.test.ts` tomonidan tekshiriladi: yechim manzilga
olib boradi, modulsiz yechilmaydi, noto'g'ri joylashuv rad etiladi.

## 8. Interfeys va texnik tuzilish

- Mantiq UIdan ajratilgan: `modules.ts` (modul funksiyalari),
  `networkEngine.ts` (taxta, yo'l, simulyatsiya), `levels.ts` (ma'lumot),
  `progress.ts` (saqlash adapteri), `TafakkurTarmogiView.tsx` (UI).
- Deterministik: bir xil taxta → bir xil natija (testlangan).
- Tegishli klaviatura: Enter: yuritish, Backspace: modulni olib tashlash,
  Escape: tanlovni bekor qilish. Barcha kataklar tugama-tugma fokuslanadi.
- `prefers-reduced-motion`, tor ekran (560px), planshet (900px) va katta
  ekran uchun moslashgan.

## 9. Kelajakdagi imkoniyatlar

BACKLOG.md da: yillik daraja to'plamlari, backend progress, o'qituvchi
kuzatuvi, kunlik boshqotirma va boshqalar.
