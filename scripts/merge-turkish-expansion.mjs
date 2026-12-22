import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const contentDir = path.join(root, 'content', 'turkish');
const draftsRoot = path.join(contentDir, 'expansion', 'drafts');

export const EXPANSION_MODULES = {
  tr_a1_b: {
    outputFile: 'm01b_a1.json',
    cefrLevel: 'A1',
    order: 2,
    expectedLessons: 8,
    title: 'A1.2 · Shaxsiy Ma’lumotlar, Buyruq Mayli, Egalik va Shahar Harakati',
    titleRu: 'A1.2 · Личные данные, повелительное наклонение, притяжательность и городской транспорт',
    description:
      'To‘liq ek-fiil va değil inkori, barcha so‘roq so‘zlari, buyruq mayli, egalik, harakat kelishiklari, kiyim va ob-havo, dorixona hamda A1 mustaqil yozuv.',
    descriptionRu:
      'Полная парадигма ek-fiil и отрицание değil, все вопросительные слова, повелительное наклонение, притяжательные аффиксы, городской транспорт, одежда и погода, аптека и самостоятельное письмо A1.',
    videoAssetId: null,
  },
  tr_a1_c: {
    outputFile: 'm01c_a1.json',
    cefrLevel: 'A1',
    order: 3,
    expectedLessons: 8,
    title: 'A1.3 · Kundalik Tartib, Xarid, Uy-Joy, Vosita Qo‘shimchasi va Bo‘sh Vaqt',
    titleRu: 'A1.3 · Распорядок дня, покупки, жильё, послелог ile и свободное время',
    description:
      'Chastota ravishlari, kiyim va bozor xaridi, uy jihozlari va makon so‘zlari, ile/-(y)la vosita qo‘shimchasi, e’lon va menyular o‘qish, bayram taklifnomasi, hobbilar va A1 integrativ amaliyot.',
    descriptionRu:
      'Наречия частоты, покупки и размеры, мебель и пространственные ориентиры, послелог ile/-(y)la, чтение объявлений и меню, поздравления, хобби и итоговая практика A1.',
    videoAssetId: null,
  },
  tr_a2_b: {
    outputFile: 'm02b_a2.json',
    cefrLevel: 'A2',
    order: 5,
    expectedLessons: 8,
    title: 'A2.2 · Imkoniyat (-(y)abil-), O‘tgan Holat (idi/imiş), Bo‘g‘in Tushishi va Xizmatlar',
    titleRu: 'A2.2 · Модальность -(y)abil-, прошедшее время имен (idi/imiş), выпадение гласных и сервисы',
    description:
      'Imkoniyat va ruxsat (-(y)abil-/-(y)ama-), ot kesimda idi/imiş, ünlü düşmesi va tana a’zolari, -ki qo‘shimchalari, payt/sabab-maqsad bog‘lamalari hamda bank, pochta va maishiy xizmatlar.',
    descriptionRu:
      'Возможность и просьба -(y)abil-, прошедшее время именных сказуемых idi/imiş, выпадение гласных, аффикс -ki, союзы времени/причины/цели, а также диалоги в банке, на почте и в бытовом сервисе.',
    videoAssetId: null,
  },
  tr_a2_c: {
    outputFile: 'm02c_a2.json',
    cefrLevel: 'A2',
    order: 6,
    expectedLessons: 8,
    title: 'A2.3 · Gumon Olmoshlari, Ko‘makchilar, Fe’l Boshqaruvi va Sayohat Amaliyoti',
    titleRu: 'A2.3 · Неопределённые местоимения, послелоги, управление глаголов и практика путешествий',
    description:
      'Gumon va jamlik olmoshlari, ko‘makchilar kelishik boshqaruvi, o‘zbekcha interferensiyaga moyil fe’l boshqaruvi, aeroport/vokzal e’lonlari, sayohat kundaligi, elektron xat, restoranda e’tiroz va A2 sintez.',
    descriptionRu:
      'Неопределённые местоимения, управление послелогов и глаголов с учётом интерференции, объявления на вокзале и в аэропорту, дневники путешествий, письма, вежливые жалобы и синтез A2.',
    videoAssetId: null,
  },
  tr_b1_b: {
    outputFile: 'm03b_b1.json',
    cefrLevel: 'B1',
    order: 8,
    expectedLessons: 8,
    title: 'B1.2 · Sifatdoshlar, Ravishdoshlar, Nisbatlar va O‘zlashtirma Gap',
    titleRu: 'B1.2 · Причастия, деепричастия, залоги глагола и косвенная речь',
    description:
      'Afzal ko‘rish va holat ravishdoshlari, to‘liq sifatdoshlar tizimi, -mak/-ma/-ış harakat nomlari, o‘zlik va birgalik nisbatlari, dolaylı anlatım, ta’lim va raqamli xavfsizlik.',
    descriptionRu:
      'Деепричастия предпочтения и образа действия, полная система причастий, отглагольные имена -mak/-ma/-ış, возвратный и взаимный залоги, косвенная речь, образование и цифровая безопасность.',
    videoAssetId: null,
  },
  tr_b1_c: {
    outputFile: 'm03c_b1.json',
    cefrLevel: 'B1',
    order: 9,
    expectedLessons: 8,
    title: 'B1.3 · Qo‘shma Zamonlar (Hikâye/Rivayet), Shart Mayli, Madaniyat va Karyera',
    titleRu: 'B1.3 · Сложные времена (Hikâye/Rivayet), условное наклонение, культура и карьера',
    description:
      'Hikâye va Rivayet qo‘shma zamonlari, real va noreal shart mayli, zarurat-taxmin modallari, ekologiya, kino/kitob taqrizi, ish suhbati va kundalik turkcha deyimlar.',
    descriptionRu:
      'Сложные времена Hikâye и Rivayet, реальное и нереальное условие, модальность долженствования и предположения, экология, рецензии, собеседование и повседневные идиомы.',
    videoAssetId: null,
  },
  tr_b1_d: {
    outputFile: 'm03d_b1.json',
    cefrLevel: 'B1',
    order: 10,
    expectedLessons: 6,
    title: 'B1.4 · Mehnat Bozori, Podkastlar, Qiyosiy Matnlar va B1 Yakuniy Sintez',
    titleRu: 'B1.4 · Рынок труда, подкасты, сопоставительное чтение и итоговый синтез B1',
    description:
      'Masofaviy ish leksikasi, ko‘p spikerli radio/podkast tinglash, ikki nuqtayi nazarli ijtimoiy matnlar, mijozlar xizmati, muammo–yechim maqolasi va B1 integrativ amaliyoti.',
    descriptionRu:
      'Лексика рынка труда, многоголосые подкасты и новости, тексты с двумя точками зрения, клиентский сервис, статьи «проблема–решение» и интегративный синтез B1.',
    videoAssetId: null,
  },
  tr_b2_b: {
    outputFile: 'm04b_b2.json',
    cefrLevel: 'B2',
    order: 12,
    expectedLessons: 8,
    title: 'B2.2 · Murakkab Nisbatlar, Epistemik Modallik, Iqtisodiyot va Rasmiy Yozishma',
    titleRu: 'B2.2 · Сложные залоги, эпистемическая модальность, экономика и деловая переписка',
    description:
      'Ikki karra orttirma va shaxssiz majhul nisbat, ichma-ich ergash gaplar, epistemik modallik, ziddiyat bog‘lovchilari, iqtisodiyot va moliya, rasmiy dilekçe hamda biznes muzokaralari.',
    descriptionRu:
      'Двойной понудительный и безлично-страдательный залоги, вложенные придаточные, эпистемическая модальность, уступительные союзы, экономика, официальные заявления и переговоры.',
    videoAssetId: null,
  },
  tr_b2_c: {
    outputFile: 'm04c_b2.json',
    cefrLevel: 'B2',
    order: 13,
    expectedLessons: 8,
    title: 'B2.3 · OAV Diskursi, Panel Munozaralari, Ilm-Fan va Argumentativ Esse',
    titleRu: 'B2.3 · Дискурс СМИ, панельные дискуссии, наука и аргументативное эссе',
    description:
      'Yuqori darajali shart-sabab bog‘lamalari, OAV tahririyati tahlili, 3–4 spikerli podkast bahslari, AI va bioetika, 160+ so‘zlik argumentativ esse, debat va B2 sintaktik kalkalarni tuzatish.',
    descriptionRu:
      'Союзы условия и следствия высокого регистра, анализ редакционных статей, многоголосые дебаты, ИИ и биоэтика, аргументативное эссе и устранение синтаксических калек B2.',
    videoAssetId: null,
  },
  tr_b2_d: {
    outputFile: 'm04d_b2.json',
    cefrLevel: 'B2',
    order: 14,
    expectedLessons: 6,
    title: 'B2.4 · Huquq, Psixologiya, Grafik Sharhi, Taqdimot va B2→C1 Ko‘prigi',
    titleRu: 'B2.4 · Право, психология, описание графиков, презентации и мост B2→C1',
    description:
      'Fuqarolik huquqi va shahar boshqaruvi, psixologiya ma’ruzasi, statistik tadqiqot matnlari, grafik va ulushlarni 150+ so‘zda sharhlash, taqdimot (sunum) hamda akademik C1 ga o‘tish.',
    descriptionRu:
      'Право и городское управление, лекции по психологии, статистические отчёты, письменный анализ графиков, выступления с презентацией и переход на академический уровень C1.',
    videoAssetId: null,
  },
  tr_c1_b: {
    outputFile: 'm05b_c1.json',
    cefrLevel: 'C1',
    order: 16,
    expectedLessons: 8,
    title: 'C1.2 · Akademik Sintaksis, Nominalizatsiya, Ilmiy Maqola va TDK Imlo',
    titleRu: 'C1.2 · Академический синтаксис, номинализация, научное чтение и орфография TDK',
    description:
      'Yuqori akademik bog‘lamalar, zich nominalizatsiya tahlili, simpozium ma’ruzalari, 450+ so‘zlik ilmiy maqolalar, tadqiqot metodologiyasi, akademik referat, seminar raddiyasi va TDK imlo nozikliklari.',
    descriptionRu:
      'Академические союзы, сложная номинализация, университетские симпозиумы, научные статьи 450+ слов, методология, рефераты, семинарские дискуссии и тонкости орфографии TDK.',
    videoAssetId: null,
  },
  tr_c1_c: {
    outputFile: 'm05c_c1.json',
    cefrLevel: 'C1',
    order: 17,
    expectedLessons: 8,
    title: 'C1.3 · Huquqiy-Ma’muriy Uslub, Makroiqtisodiyot, Diplomatiya va Publitsistika',
    titleRu: 'C1.3 · Официально-правовой стиль, макроэкономика, дипломатия и публицистика',
    description:
      'Rasmiy-huquqiy postpozitsiyalar, shartnoma va normativ matnlar, makroiqtisodiy podkast, korporativ strategiya, politika notu yozish, diplomatik hedging, publitsistik metafora va arab-fors o‘zlashmalar siljishi.',
    descriptionRu:
      'Административно-правовой регистр, договоры и регламенты, макроэкономический анализ, корпоративная стратегия, аналитические записки, дипломатический язык и семантические сдвиги заимствований.',
    videoAssetId: null,
  },
  tr_c1_d: {
    outputFile: 'm05d_c1.json',
    cefrLevel: 'C1',
    order: 18,
    expectedLessons: 8,
    title: 'C1.4 · Inversiya, Esselar, Maqollar, Impromptu Nutq va Murakkab Predikatlar',
    titleRu: 'C1.4 · Инверсия, эссеистика, пословицы, спонтанная речь и сложные предикаты',
    description:
      'Devrik cümle va tematik fokus, zamonaviy turk esselari, tezkor ko‘p spikerli intervyu, atasözleri tizimi, 220+ so‘zlik qiyosiy esse, impromptu 3 daqiqalik monolog, registr shkalasi va tasviriy fe’llar.',
    descriptionRu:
      'Инверсия и смысловой фокус, современная эссеистика, быстрые интервью, пословицы, сравнительное эссе, спонтанный монолог, шкала регистров и описательные глаголы.',
    videoAssetId: null,
  },
  tr_c1_e: {
    outputFile: 'm05e_c1.json',
    cefrLevel: 'C1',
    order: 19,
    expectedLessons: 6,
    title: 'C1.5 · Sohaviy Akademik Leksika, Diplomatiya, Apellyatsiya va C1 Yakuniy Sintez',
    titleRu: 'C1.5 · Отраслевая академическая лексика, дипломатия, апелляции и синтез C1',
    description:
      'Tibbiyot va neyrofan leksikasi, arxitektura va san’at tarixi matnlari, xalqaro munosabatlar brifingi, rasmiy apellyatsiya xati, ekspert davra suhbati moderatorligi va C1 integratsiyasi.',
    descriptionRu:
      'Лексика медицины и нейронаук, тексты об архитектуре и культуре, дипломатические брифинги, официальные апелляции, модерация экспертных панелей и итоговый синтез C1.',
    videoAssetId: null,
  },
  tr_c2_b: {
    outputFile: 'm06b_c2.json',
    cefrLevel: 'C2',
    order: 21,
    expectedLessons: 8,
    title: 'C2.2 · Badiiy Nasr, Pragmatika, Kinoya, Davriy Sintaksis va Ritorika',
    titleRu: 'C2.2 · Художественная проза, прагматика, ирония, периодический синтаксис и риторика',
    description:
      '600+ so‘zlik zamonaviy nasr va uslub tahlili, bilvosita nutq aktlari va kinoya, davriy gaplar, nozik sinonimik farqlar, adabiy tanqid, yuqori ritorika, tarixiy qatlamlar va 3 registrli qayta yozish.',
    descriptionRu:
      'Художественная проза 600+ слов, прагматика и ирония, периодический синтаксис, тонкие синонимические нюансы, литературная критика, риторика, исторические пласты и смена регистров.',
    videoAssetId: null,
  },
  tr_c2_c: {
    outputFile: 'm06c_c2.json',
    cefrLevel: 'C2',
    order: 22,
    expectedLessons: 8,
    title: 'C2.3 · Falsafa, Konstitutsiyaviy Huquq, Ilmiy Maqola va Akademik Tarjima',
    titleRu: 'C2.3 · Философия, конституционное право, научные статьи и академический перевод',
    description:
      'Til falsafasi va epistemologiya, huquqshunoslik matnlari, konferensiya Q&A tinglash, fanlararo terminologiya, ilmiy maqola kirishi (260+ so‘z), murakkab cheklov tuzilmalari, ekspert himoyasi va tarjima tahriri.',
    descriptionRu:
      'Философия языка и эпистемология, юриспруденция, дискуссии на конференциях, междисциплинарная терминология, научное письмо 260+ слов, сложные ограничительные конструкции и академический перевод.',
    videoAssetId: null,
  },
  tr_c2_d: {
    outputFile: 'm06d_c2.json',
    cefrLevel: 'C2',
    order: 23,
    expectedLessons: 8,
    title: 'C2.4 · Sotsiolingvistika, Tarixshunoslik, Frazeologiya va Madaniy Mediasiya',
    titleRu: 'C2.4 · Социолингвистика, историография, фразеология и межкультурная медиация',
    description:
      'Mintaqaviy va ijtimoiy registrlarni anglash, tarixiy arxiv ocherklari, noyob frazeologizmlar va ikilemeler, ellipsis va matn koheziyasi, köşe yazısı (260+ so‘z), madaniyatlararo mediasiya va safsatalarni fosh etish.',
    descriptionRu:
      'Социолингвистические регистры, историческая очеркистика, редкая фразеология и удвоения, эллипсис и когезия текста, публицистические колонки, медиация и выявление логических ошибок.',
    videoAssetId: null,
  },
  tr_c2_e: {
    outputFile: 'm06e_c2.json',
    cefrLevel: 'C2',
    order: 24,
    expectedLessons: 6,
    title: 'C2.5 · Yuqori Leksik Xazina, Ilmiy Sintez va C2 Mastery Capstone',
    titleRu: 'C2.5 · Высший лексический фонд, научный синтез и C2 Mastery Capstone',
    description:
      '800 ta yuksak C2 lug‘at birligi (kelajakshunoslik, estetika, falsafa), ko‘p spikerli ilmiy davra suhbati, 650+ so‘zlik paradigmalar sintezi, 280+ so‘zlik monografiya xulosasi va C2 Mastery Capstone.',
    descriptionRu:
      '800 лексических единиц уровня C2, многоголосые научные круглые столы, синтезирующее чтение 650+ слов, аналитическое письмо 280+ слов и выпускной модуль C2 Mastery Capstone.',
    videoAssetId: null,
  },
  tr_tys_b: {
    outputFile: 'm07b_tys.json',
    cefrLevel: 'C1',
    order: 26,
    expectedLessons: 4,
    mockFile: 'tys_mock_02.json',
    title: 'TYS Amaliyot To‘plami #2 · Grafik Tahlili, Ko‘p Spikerli Dinleme va 2-To‘liq Mock',
    titleRu: 'Практикум TYS #2 · Анализ графиков, многоголосое аудирование и 2-й полный пробный экзамен',
    description:
      'TYS Okuma distraktor tuzoqlari, ko‘p spikerli Dinleme fikr burilishlari, Yazma 1-topshiriq grafik/jadval tahlili (≥125 so‘z), Konuşma B2 vs C1 farqi va 2-to‘liq 180 daqiqalik TYS sinov imtihoni.',
    descriptionRu:
      'Стратегии TYS Okuma и Dinleme, мастерская Yazma (графики и таблицы ≥125 слов), сравнение ответов B2 и C1 в Konuşma и 2-й полный 180-минутный пробный экзамен TYS.',
    videoAssetId: null,
  },
  tr_tys_c: {
    outputFile: 'm07c_tys.json',
    cefrLevel: 'C1',
    order: 27,
    expectedLessons: 4,
    mockFile: 'tys_mock_03.json',
    title: 'TYS Amaliyot To‘plami #3 · C1 Esse, Xatolar Klinikasi va 3-To‘liq Mock',
    titleRu: 'Практикум TYS #3 · Академическое эссе C1, клиника ошибок и 3-й полный пробный экзамен',
    description:
      'TYS Yazma 2-topshiriq 200+ so‘zlik C1 esse, murakkab C1 Okuma, 180 daqiqalik imtihon vaqt boshqaruvi va minimal barajlar (8/6/16/16), B2→C1 xatolar klinikasi hamda 3-to‘liq 180 daqiqalik TYS Mock.',
    descriptionRu:
      'Академическое эссе TYS ≥200 слов, сложное чтение C1, тайм-менеджмент 180-минутного экзамена и минимальные пороги (8/6/16/16), клиника ошибок B2→C1 и 3-й полный пробный экзамен TYS.',
    videoAssetId: null,
  },
};

function parseLessonOrder(lessonId) {
  const m = String(lessonId || '').match(/(\d+)$/);
  return m ? Number(m[1]) : 9999;
}

const isCli = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isCli) {
  const args = process.argv.slice(2);
  const modIdx = args.indexOf('--module');
  const requestedModule = modIdx >= 0 ? args[modIdx + 1] : null;

  const targets = requestedModule
    ? [requestedModule]
    : Object.keys(EXPANSION_MODULES).filter((id) => fs.existsSync(path.join(draftsRoot, id)));

  if (targets.length === 0) {
    console.error('[merge-turkish-expansion] No expansion draft directories found.');
    process.exit(1);
  }

  for (const moduleId of targets) {
    const meta = EXPANSION_MODULES[moduleId];
    if (!meta) {
      console.error(`[merge-turkish-expansion] Unknown moduleId: ${moduleId}`);
      process.exit(1);
    }
    const dir = path.join(draftsRoot, moduleId);
    if (!fs.existsSync(dir)) {
      console.error(`[merge-turkish-expansion] Missing draft directory: ${dir}`);
      process.exit(1);
    }

    const files = fs
      .readdirSync(dir)
      .filter((f) => f.endsWith('.json'))
      .sort((a, b) => parseLessonOrder(a.replace(/\.json$/, '')) - parseLessonOrder(b.replace(/\.json$/, '')));

    if (files.length !== meta.expectedLessons) {
      console.error(
        `[merge-turkish-expansion] ${moduleId}: expected ${meta.expectedLessons} draft lesson files, found ${files.length} (${files.join(', ')})`,
      );
      process.exit(1);
    }

    const lessons = files.map((file) => {
      const full = path.join(dir, file);
      const parsed = JSON.parse(fs.readFileSync(full, 'utf8'));
      if (!parsed.id || `${parsed.id}.json` !== file) {
        throw new Error(`${moduleId}: filename ${file} does not match lesson.id "${parsed.id}"`);
      }
      return parsed;
    });

    lessons.sort((a, b) => parseLessonOrder(a.id) - parseLessonOrder(b.id));

    const outObj = {
      moduleId,
      cefrLevel: meta.cefrLevel,
      order: meta.order,
      title: meta.title,
      titleRu: meta.titleRu,
      description: meta.description,
      descriptionRu: meta.descriptionRu,
      videoAssetId: meta.videoAssetId,
      ...(meta.mockFile ? { mockFile: meta.mockFile } : {}),
      provenance: ['BilimYo‘l original content (AI-authored, pending native human review)'],
      lessons,
    };

    const outPath = path.join(contentDir, meta.outputFile);
    fs.writeFileSync(outPath, `${JSON.stringify(outObj, null, 2)}\n`, 'utf8');
    console.log(
      `[merge-turkish-expansion] Merged ${moduleId} -> ${meta.outputFile} (${lessons.length} lessons${meta.mockFile ? ` + mockFile:${meta.mockFile}` : ''}: ${lessons.map((l) => l.id).join(', ')})`,
    );
  }
}
