# Ziyo Parvozi: bosqichli bilim va kognitiv mashq arxitekturasi

## Mahsulot maqsadi

Ziyo Parvozi BilimYo‘l foydalanuvchisiga 3–7 daqiqalik foydali tanaffus beradi. Har bir sessiya bitta kuzatiladigan kognitiv ko‘nikmani mashq qildiradi va kichik bilim bo‘lagini faol eslash orqali mustahkamlaydi.

Asosiy sikl:

~~~mermaid
flowchart LR
  A[Qisqa briefing] --> B[Harakat bilan o‘rganish]
  B --> C[Topshiriq yoki qaror]
  C --> D[Darhol izohli feedback]
  D --> E[Qisqa qayta eslash]
  E --> F[Keyingi bosqich unlock]
  F --> G[Dam olish yoki keyingi sessiya]
~~~

Har bir sessiya bitta asosiy maqsadga ega bo‘ladi. Tezlik, xotira, diqqat va bilimni bir vaqtda baholash foydalanuvchiga ortiqcha yuk beradi.

## Ta’lim dizayni qoidalari

1. Har bir bosqichda bitta o‘lchanadigan maqsad bo‘ladi.
2. Tushuntirishdan keyin darhol amaliy topshiriq keladi.
3. To‘g‘ri javob ball va sababni ko‘rsatadigan feedback bilan mustahkamlanadi.
4. Keyingi bosqich o‘ynash soniga emas, topshiriq sifatiga qarab ochiladi.
5. Xato foydalanuvchini jazolamaydi; keyingi urinish uchun yo‘l ko‘rsatadi.
6. Har bir asosiy tushuncha shu sessiyada boshqa ko‘rinishda yana qaytadi.
7. Ikki to‘liq urinishdan keyin tanaffus tavsiya qilinadi.

## Bosqichlar xaritasi

| Bosqich | Kognitiv maqsad | O‘yin mexanikasi | Unlock sharti |
|---|---|---|---|
| 1. Yorug‘lik signali | Vizual diqqat | To‘g‘ri rang yoki belgini tutish, chalg‘ituvchini chetlash | 70% aniqlik |
| 2. Xotira orbitasi | Qisqa muddatli xotira | 3–5 belgili ketma-ketlikni ko‘rib, qayta tuzish | 2 ketma-ketlikdan 1 tasi xatosiz |
| 3. Mantiq yo‘llari | Qoidani qo‘llash | Juft/toq, katta/kichik yoki sabab/natijaga mos yo‘lakni tanlash | 5 topshiriqdan 4 tasi to‘g‘ri |
| 4. Chalg‘ituvchi asteroidlar | Inhibitsiya va diqqat | Faqat maqsad obyektiga reaksiya qilish | 2 tadan ko‘p soxta javob bermaslik |
| 5. Bilim missiyasi | Bilimni vaziyatda qo‘llash | Qisqa bilim kartasi va 3 ta scenario qarori | 80% mazmun aniqligi |
| 6. Ziyo sardori | Aralash mastery va kechiktirilgan eslash | Oldingi bosqichlardan yangi kombinatsiya | 2 sessiyada 80% mastery |

Bosqichlar bir xil runner ko‘rinishida qoladi, lekin har biri boshqa fikrlash vazifasini beradi. Yangi daraja yangi qoida, qaror va ritmni his qildiradi.

## Har bir bosqichning ichki oqimi

~~~text
READY
  → BRIEFING (10–20 soniya, bitta qoida)
  → ROUND 1 (qoida bilan tanishish)
  → CHECKPOINT (darhol feedback)
  → ROUND 2 (shu qoidaning yangi ko‘rinishi)
  → CHALLENGE GATE (unlock uchun yakuniy topshiriq)
  → REVIEW (1–2 savol yoki qayta eslash)
  → COMPLETE / RETRY
~~~

Round ichida obyektlar, tezlik va chalg‘ituvchilar sozlanadi. Challenge Gate bosqichni yakunlaydi. Review keyingi bosqichga o‘tishdan oldin bilimni eslatadi.

## Kod arxitekturasi

Hozirgi gameEngine.ts ichidagi runner logikasi saqlanadi, bosqich qoidalari esa alohida modullarga chiqariladi.

~~~text
src/features/game/
  core/
    gameEngine.ts              # frame, collision, pause, deterministic seed
    gameState.ts               # state machine va transitionlar
    scoring.ts                 # score, accuracy, mastery alohida hisoblanadi
    progression.ts             # unlock va retry qoidalari
  challenges/
    attentionChallenge.ts
    memoryChallenge.ts
    logicChallenge.ts
    inhibitionChallenge.ts
    knowledgeMission.ts
  content/
    levelDefinitions.ts        # bosqich konfiguratsiyasi
    learningCards.ts           # qisqa bilim va feedback matnlari
  persistence/
    gameProgressStore.ts       # localStorage, keyinchalik Supabase sync
  presentation/
    CosmicRunnerView.tsx       # HUD, map, overlays
    LevelMapView.tsx
    ChallengeOverlay.tsx
    gameScene.ts
    gameAudio.ts
~~~

Rendering, scoring, progression va learning content bir-biriga qattiq bog‘lanmaydi. Shu bilan level qoidalarini UI yoki audio kodini buzmasdan almashtirish mumkin bo‘ladi.

## Asosiy ma’lumot modellari

~~~ts
type CognitiveSkill = "attention" | "memory" | "logic" | "inhibition" | "knowledge";

type LevelDefinition = {
  id: string;
  order: number;
  title: string;
  skill: CognitiveSkill;
  estimatedSeconds: number;
  prerequisiteLevelId: string | null;
  unlock: UnlockRule;
  rounds: RoundDefinition[];
  learningCards: LearningCard[];
};

type UnlockRule = {
  minAccuracy: number;
  minCompletedRounds: number;
  requireReview: boolean;
  maxMistakes?: number;
};

type GameSession = {
  id: string;
  levelId: string;
  seed: number;
  status: "briefing" | "running" | "checkpoint" | "review" | "complete" | "failed";
  startedAt: number;
  elapsedMs: number;
  score: number;
  accuracy: number;
  cognitiveSignals: {
    reactionMs?: number;
    recallLength?: number;
    falsePositiveCount?: number;
    ruleAccuracy?: number;
  };
};

type PlayerGameProgress = {
  version: 2;
  currentLevelId: string;
  unlockedLevelIds: string[];
  completedLevelIds: string[];
  masteryBySkill: Record<CognitiveSkill, number>;
  attempts: number;
  lastPlayedAt: number | null;
};
~~~

Score, accuracy va mastery uchta alohida qiymat bo‘ladi. Ball harakatni ko‘rsatadi; mastery topshiriqni to‘g‘ri bajarganlikni ko‘rsatadi. Unlock faqat mastery va topshiriq natijasiga tayanadi.

## Ball va feedback tizimi

- Yulduz: 5 ball.
- Accuracy: to‘g‘ri qarorlar / jami qarorlar.
- Mastery: bosqich qoidasi ikki xil ko‘rinishda to‘g‘ri qo‘llansa oshadi.
- Combo: vizual motivatsiya; unlock yoki mastery o‘rnini bosa olmaydi.
- Xato: jon yoki multiplierni kamaytirishi mumkin, progressni o‘chirib yubormaydi.

Har bir feedback natija, sabab va keyingi urinish uchun maslahatdan iborat bo‘ladi.

~~~text
To‘g‘ri: “Toq sonni tanladingiz.”
Sabab: “7 va 9 toq son, 8 esa juft son.”
Maslahat: “Keyingi safar oxirgi raqamni tekshiring.”
~~~

## Xotira va aqlni mashq qildirish mexanizmlari

1. Retrieval practice: bilim kartasi yopilgandan keyin javobni o‘zi chaqirish.
2. Progressive overload: ketma-ketlikni 3 belgidan 5–7 belgigacha oshirish.
3. Variable practice: bitta qoidani rang, son, yo‘nalish va vaziyatda takrorlash.
4. Distractor control: chalg‘ituvchi obyektlarni bosqichma-bosqich qo‘shish.
5. Spaced review: 3–7 kundan keyin oldingi ko‘nikmadan qisqa review taklif qilish.
6. Reflection: bosqich tugagach bitta “Nega?” savoliga javob berish.

## UX oqimi

Game sahifasida foydalanuvchi quyidagilarni ko‘radi:

1. Level Map: 6 ta bosqich, hozirgi bosqich, unlock sharti va mastery foizi.
2. Start Card: “Bugungi 4 daqiqalik mashq” va kognitiv maqsad.
3. Game HUD: score, accuracy, jon, sessiya vaqti, topshiriq progressi.
4. Checkpoint Card: darhol natija, sabab va keyingi qadam.
5. Review Card: 1–2 ta qayta eslash savoli.
6. Result Card: ochilgan bosqich, mastery o‘sishi va keyingi sessiya tavsiyasi.

Locked bosqichda kerakli shart aniq ko‘rsatiladi: “3-bosqichni ochish uchun 2-bosqichda 80% aniqlik”.

## Texnik xavfsizlik va saqlash

- Har bir sessiya seed bilan ishlaydi, test va xatoni qayta ishlab ko‘rish mumkin.
- Progress yozilishi debounce qilinadi; har frame’da storage yozilmaydi.
- PlayerGameProgress.version orqali eski localStorage ma’lumotlari migratsiya qilinadi.
- Guest progress localStorage’da qoladi; login qilganda conflict-safe merge qilinadi.
- Backend sync keyingi bosqichda qo‘shiladi, o‘yin offline ishlaydi.
- Accessibility: keyboard, touch, reduced motion, rangdan tashqari ikonka va matnli feedback.

## Ishga tushirish ketma-ketligi

### 1-faza: Foundation

- state machine va LevelDefinition modelini qo‘shish;
- progress store va migration yozish;
- Level Map va lock/unlock UX;
- mavjud runner sessiyasini 1-bosqichga ko‘chirish.

### 2-faza: Birinchi uch bosqich

- Yorug‘lik signali, Xotira orbitasi, Mantiq yo‘llari;
- challenge overlay va izohli feedback;
- unit va E2E testlar;
- 3–7 daqiqalik sessiya limiti.

### 3-faza: Diqqat va bilim missiyasi

- Chalg‘ituvchi asteroidlar;
- mavzuga mos bilim kartalari;
- knowledge mission uchun content schema;
- review va mastery hisoblash.

### 4-faza: Mastery va shaxsiylashtirish

- Ziyo sardori yakuniy bosqichi;
- zaif skill bo‘yicha tavsiya;
- 3–7 kunlik spaced review;
- login qilingan foydalanuvchi uchun sinxronizatsiya va leaderboard.

## Qabul mezonlari

- Foydalanuvchi qaysi bosqichda ekanini va keyingisi nima uchun yopiq ekanini bir qarashda tushunadi.
- Har bir bosqichda briefing, amaliy topshiriq, feedback va review bor.
- Kamida 3 xil kognitiv ko‘nikma alohida o‘lchanadi.
- Ikki bir xil sessiya faqat tezlikni emas, to‘g‘ri qarorni ham rag‘batlantiradi.
- Xato qilish qayta urinib ko‘rishga olib keladi, progress yo‘qolmaydi.
- Mobile va desktop oqimlarida keyboard/touch va reduced motion ishlaydi.
- Unit, E2E va migration testlari progressionni himoya qiladi.

