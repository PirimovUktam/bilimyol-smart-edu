# MiroFish 2-hisobot: 18 foydalanuvchi ko'zi bilan BilimYol

Sana: 2026-12-12 · Agentlar: 18 ta · Raundlar: 5 · Platformalar: Twitter + Reddit
Simulyatsiya: `sim_8580869e` (proj_20261211_190401_28fee212)
Yig'ilgan ovozlar: 184 ta (92 Twitter post, 20 Reddit post, 72 Reddit izoh)

## Qisqa xulosa

18 ta turli profildagi agent (o'quvchi, ota-ona, o'qituvchi, direktor, dasturchi, xavfsizlik mutaxassisi, psixolog, UX dizayner, fintech tadbirkor va boshqalar) BilimYolni ko'rib chiqdi. Ular 20+ mavzuda kamchilik aytdi. Har birini kod bilan solishtirib tekshirdim:

- **7 ta mavzu allaqachon hal qilingan** (code splitting, PWA manifest, parol bilan kirish, demo tugmasi, streak grace, o'qituvchi/ota-ona monitoringi, AI javob baholash va ogohlantirish).
- **1 ta haqiqiy kamchilik shu sessiyada tuzatildi**: offline rejim (service worker app-shell kesh).
- **Qolganlari yo'l xaritasiga** yozildi: to'lov tizimi, maktab litsenziyasi, teacher panel, Excel eksport, FAQ/help markaz, 2FA, axe/RLS testlari.

## Topilgan kamchiliklar va holati

### Ishlash tezligi va offline
| Kamchilik (agentlar aytdi) | Holat |
|---|---|
| PWA/offline rejim yo'q, service worker yo'q | **TUZATILDI** — app-shell kesh `public/notifications-sw.js`da; productionda avtomatik ro'yxatdan o'tadi |
| Bundle 2.1MB, FCP 3.2s | Route bo'yicha code splitting allaqachon mavjud (`lazy` + `Suspense`). Eng katta chunk — `katex` (LearningText) statik import. Keyingi qadam: katex'ni dinamik yuklash |
| Lighthouse Performance 60 | Haqiqiy o'lchov joyida tekshirilishi kerak (yo'l xaritasi) |
| Kam trafik rejimi (2G) | Offline kesh bilan qisman hal; to'liq "lite rejim" yo'l xaritasi |

### Accessibility
| Kamchilik | Holat |
|---|---|
| ARIA label'lar yetishmaydi | Tekshirildi: 114 ta aria-label, `IconButton` label'ni majburiy talab qiladi, `focus-visible` uslublari global, skip-link bor, barcha `<img>`da alt bor |
| Kontrast 4.5:1 emas | Tekshirilmagan (dizayn tokenlari bilan hal qilinadi) |
| Klaviatura navigatsiyasi | `focus-visible` mavjud; to'liq audit yo'l xaritasi |
| Ekran o'quvchi testi, axe-core | Yo'l xaritasi (CI'ga axe qo'shish) |

### Auth va xavfsizlik
| Kamchilik | Holat |
|---|---|
| Faqat magic link, parol yo'q | **Allaqachon bor**: `signInWithPassword` va parol bilan `signUp` (`AuthContext`) |
| Magic link spam / brute force | Supabase rate limit'i server tomonida; 2FA yo'l xaritasi |
| RLS policy audit | RLS migratsiyalari mavjud; avtomatik RLS testlari yo'l xaritasi |
| CSRF/HttpOnly cookie | Supabase JWT bilan ishlaydi; xavfsizlik audit yo'l xaritasi |

### To'lov va narx
| Kamchilik | Holat |
|---|---|
| Payme/Click/Uzum, 3D Secure, obunani bekor qilish | Ilovada to'lov tizimi hali yo'q — yo'l xaritasi |
| Maktab litsenziyasi, guruh tarif, invoys | Yo'l xaritasi (B2B yo'nalishi) |

### O'qituvchi va maktab
| Kamchilik | Holat |
|---|---|
| O'qituvchi paneli, sinf jadvali | O'qituvchi/ota-ona monitoringi uchun DB migratsiyalari bor; UI panel yo'l xaritasi |
| Excel eksport | Yo'l xaritasi |
| Guruh boshqaruvi | Yo'l xaritasi |

### AI tutor (Yölçi)
| Kamchilik | Holat |
|---|---|
| Hallucination, ishonch darajasi | Ogohlantirish (`tutor.verify`) va `helpful/unhelpful` baholash allaqachon bor; manba ko'rsatish yo'l xaritasi |
| Qaysi model ishlatiladi | `GeminiAITutorService` (Gemini) |

### UX
| Kamchilik | Holat |
|---|---|
| Demo rejim ko'rinmaydi | **Allaqachon bor**: Welcome ekranida "Demo" tugmasi |
| Dark mode | **Allaqachon bor**: `prefers` + sozlama |
| Design tokenlar markazlashtirilmagan | Yo'l xaritasi |
| FAQ / yordam markazi yo'q | Yo'l xaritasi |
| Katta shrift sozlamasi | Yo'l xaritasi |
| Streak bosimi | **Grace allaqachon bor** (`20261211000001_streak_grace_recovery.sql`); streak freeze yo'l xaritasi |

### Mobil
| Kamchilik | Holat |
|---|---|
| Flutter ilova App Store/Play'da yo'q | `mobile/` papka mavjud; chop etish yo'l xaritasi |

## Bu sessiyada qilingan tuzatish

**Offline app-shell (PWA offline rejim)**

- `public/notifications-sw.js`: mavjud push service worker'ga kesh qatlami qo'shildi:
  - navigatsiya so'rovlari: avval tarmoq, offline bo'lsa keshdagi shell;
  - statik fayllar (script/style/font/image/manifest): keshandan beriladi, fonda yangilanadi;
  - boshqa origin (Supabase API), POST va media (video/audio) so'rovlari keshlanmaydi;
  - versiyalangan kesh (`bilimyol-app-v1`), eski keshlar `activate`da tozalanadi.
- `src/main.tsx`: service worker faqat productionda, `load`dan keyin ro'yxatdan o'tadi (dev/HMR'ga ta'sir qilmaydi). Push obunasi uchun ishlatiladigan o'sha registration'ga ulanadi, alohida worker yaratilmaydi.
- `src/__tests__/OfflineShell.test.ts`: 3 ta test — shell keshlash va offline fallback, statik asset stale-while-revalidate, cross-origin/POST/media'ni chetlab o'tish.

Natija: sayt birinchi tashrifdan keyin offline (yoki juda sekin internetda) qobiq bilan ochiladi.

## Tekshiruv natijalari

- `npm test` — 62 fayl, **369 test o'tdi** (3 tasi yangi).
- `npm run typecheck` — xatosiz.
- `npm run lint` (oxlint) — yangi ogohlantirishlar yo'q.
- `npm run build` — muvaffaqiyatli; `dist/notifications-sw.js` va `dist/manifest.webmanifest` chiqdi.

## Tavsiya etiladigan keyingi qadamlar (ustuvorlik bo'yicha)

1. `katex`ni dinamik import qilish (bundle eng katta yutug'i).
2. Axe-core'ni testlarga qo'shish, kontrast audit.
3. To'lov integratsiyasi (Payme/Click/Uzum) + obunani bekor qilish sahifasi.
4. O'qituvchi/maktab paneli va Excel eksport.
5. FAQ/yordam markazi va 2FA.

## 6-bosqich: tavsiya qilingan keyingi qadamlar (2026-12-12)

Bajarildi:

- katex lazy yuklanadi. Formula komponendi FormulaView.ga köçirildi va endi bundle'dan alohida chunk (gzip ~78 kB) bölib ajraladi: formula yöq darslarda u umuman yuklanmaydi.
- Kontrast auditi. Light rejimda path rangi #077590 ga töqaytirildi (canvas ustida 4.94, sand ustida 4.62). ThemeContrast testi ikkala tematadagi barça tekst juftliklarini 4.5:1 dan, UI chegarasini 3:1 dan past tushirmaydi.
- Yordam markazi (/help). 9 ta savol-javob uz va ru tillarida, profil sahifasidagi tugma orqali ochiladi. Javoblar faqat mavjud funksiyalar asosida yozilgan.
- Admin panelida CSV eksport. Darslar va savollar röyxati bitta tugma bilan yuklab olinadi (core/utils/csv, BOM bilan, Excel tögri oçishi uçun).

Bajarilmadi, chunki tashqi shartlar kerak:

- Payme/Click/Uzum integratsiyasi va obunani bekor qilish sahifasi: merchant akkaunti, imzolangan kalitlar va test tranzaksiyalari talab qilinadi. Sinab bolmaydigan to'lov kodini yozish xavfli.
- 2FA: Supabase MFA ni production loyihada yoqish dashboard ruxsatini talab qiladi.
- O'qituvchi va maktab paneli: rol sxemasida hozir faqat student va admin bor; teacher roli uchun migratsiya va alohida UI kerak.
