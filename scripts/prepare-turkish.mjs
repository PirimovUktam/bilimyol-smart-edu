import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const contentDir = path.join(root, 'content', 'turkish');
const courseId = 'course_turkish_01';

const MODULE_FILES = [
  'm01_a1.json',
  'm02_a2.json',
  'm03_b1.json',
  'm04_b2.json',
  'm05_c1.json',
  'm06_c2.json',
  'm07_tys.json',
];

const SKILLS = [
  {
    id: 'skill_tr_speaking',
    courseId,
    name: 'Konuşma va Jonli Muloqot',
    code: 'TR-SPEAK',
    description: 'Kundalik vaziyatlar, shadowing talaffuz va TYS og‘zaki muloqot ko‘nikmalari.',
    order: 1,
    iconName: 'Mic',
  },
  {
    id: 'skill_tr_listening',
    courseId,
    name: 'Dinleme va Talaffuz',
    code: 'TR-LIST',
    description: 'Tabiiy turkcha dialoglar, urg‘u, unli uyg‘unligi va TYS tinglab tushunish.',
    order: 2,
    iconName: 'Headphones',
  },
  {
    id: 'skill_tr_vocab',
    courseId,
    name: 'Vizual Lug‘at va Yalancı Eş Değerler',
    code: 'TR-VOCAB',
    description: 'Kontekstual so‘z boyligi, o‘zbekcha–turkcha soxta do‘stlar va idiomalar.',
    order: 3,
    iconName: 'Sparkles',
  },
  {
    id: 'skill_tr_grammar',
    courseId,
    name: 'Interaktiv Grammatika va Qo‘shimchalar',
    code: 'TR-GRAM',
    description: 'Ünlü Uyumu, kelishiklar, zamonlar, fiilimsiler va çatı tizimi.',
    order: 4,
    iconName: 'Layers',
  },
  {
    id: 'skill_tr_reading',
    courseId,
    name: 'Okuma va Matn Tahlili',
    code: 'TR-READ',
    description: 'A1 yozishmalardan C2 ilmiy-badiiy matnlar va TYS Okuma savollarigacha.',
    order: 5,
    iconName: 'BookOpen',
  },
  {
    id: 'skill_tr_writing',
    courseId,
    name: 'Yazma va TYS Akademik Ifoda',
    code: 'TR-WRITE',
    description: 'Aniq imlo, rasmiy dilekçe, grafik sharhi va 200+ so‘zlik TYS esse yozish.',
    order: 6,
    iconName: 'PenTool',
  },
];

const VALID_SKILL_IDS = new Set(SKILLS.map((s) => s.id));
const FORBIDDEN_SPOILERS = [
  /to['‘`]?g['‘`]?ri\s*javob/i,
  /noto['‘`]?g['‘`]?ri\s*variant/i,
  /correct\s*answer/i,
];

function fail(msg) {
  throw new Error(`[prepare-turkish] ${msg}`);
}

function stableHash(value) {
  let h = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    h ^= value.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function permuteMcq(q) {
  if (!Array.isArray(q.options) || q.options.length !== 4 || typeof q.correctIndex !== 'number') {
    return q;
  }
  const indices = [0, 1, 2, 3];
  let seed = stableHash(q.id);
  for (let i = indices.length - 1; i > 0; i -= 1) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const j = seed % (i + 1);
    const tmp = indices[i];
    indices[i] = indices[j];
    indices[j] = tmp;
  }
  const newOptions = indices.map((idx) => q.options[idx]);
  const newCorrect = indices.indexOf(q.correctIndex);
  const newExplanations = Array.isArray(q.explanations) && q.explanations.length === 4
    ? indices.map((idx) => q.explanations[idx])
    : undefined;
  const mistakeFeedbackByOption = newExplanations
    ? Object.fromEntries(
        newOptions.map((opt, idx) => [
          opt,
          { uz: newExplanations[idx], ru: q.explanationRu || newExplanations[idx] },
        ]),
      )
    : q.mistakeFeedbackByOption;

  return {
    ...q,
    options: newOptions,
    correctIndex: newCorrect,
    ...(newExplanations ? { explanations: newExplanations } : {}),
    ...(mistakeFeedbackByOption ? { mistakeFeedbackByOption } : {}),
  };
}

function sqlLiteral(val) {
  if (val === null || val === undefined) return 'NULL';
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  return `'${String(val).replace(/'/g, "''")}'`;
}

function sqlJsonb(val) {
  return `${sqlLiteral(JSON.stringify(val))}::jsonb`;
}

function stripSecrets(value) {
  if (Array.isArray(value)) return value.map(stripSecrets);
  if (value && typeof value === 'object') {
    const out = {};
    for (const [k, v] of Object.entries(value)) {
      if (
        [
          'correctIndex', 'correct_index', 'acceptedAnswers', 'accepted_answers',
          'explanation', 'explanationRu', 'explanations', 'mistakeFeedbackByOption', 'provenance',
        ].includes(k)
      ) {
        continue;
      }
      out[k] = stripSecrets(v);
    }
    return out;
  }
  return value;
}

const seenQuestionIds = new Set();
const seenPrompts = new Set();
const seenFlashcardIds = new Set();
const seenLessonIds = new Set();

function normalizeQuestion(raw, { lessonSkillId, cefrLevel, defaultDifficulty = 'medium', isPlacement = false, media = undefined, overrideSkillDomain = undefined, overrideContextSnippet = undefined }) {
  if (!raw || typeof raw.id !== 'string' || raw.id.trim().length < 4) fail('Question missing id');
  if (seenQuestionIds.has(raw.id)) fail(`Duplicate question id: ${raw.id}`);
  seenQuestionIds.add(raw.id);

  const qType = raw.questionType || 'multiple_choice';
  const promptKey = `${qType}:${String(raw.text || '').trim().toLowerCase()}:${String(raw.sentenceWithError || raw.blankTemplate || '').trim().toLowerCase()}`;
  if (seenPrompts.has(promptKey)) fail(`Duplicate question prompt for ${raw.id}: ${raw.text}`);
  seenPrompts.add(promptKey);

  const skillId = isPlacement ? raw.skillId : lessonSkillId;
  if (!VALID_SKILL_IDS.has(skillId)) fail(`${raw.id}: invalid skillId ${skillId}`);

  const isMcqLike = qType === 'multiple_choice' || qType === 'error_correction' || qType === 'conversation_completion';
  if (isMcqLike) {
    if (!Array.isArray(raw.options) || raw.options.length !== 4) {
      fail(`${raw.id}: MCQ must have exactly 4 options`);
    }
    if (new Set(raw.options.map((o) => o.trim())).size !== 4) {
      fail(`${raw.id}: duplicate MCQ options`);
    }
    for (const opt of raw.options) {
      for (const pat of FORBIDDEN_SPOILERS) {
        if (pat.test(opt)) fail(`${raw.id}: forbidden spoiler in option "${opt}"`);
      }
    }
    if (!Number.isInteger(raw.correctIndex) || raw.correctIndex < 0 || raw.correctIndex > 3) {
      fail(`${raw.id}: invalid correctIndex ${raw.correctIndex}`);
    }
  } else if (qType === 'fill_blank' || qType === 'text_input') {
    if (!Array.isArray(raw.acceptedAnswers) || raw.acceptedAnswers.length === 0) {
      fail(`${raw.id}: ${qType} requires acceptedAnswers[]`);
    }
  } else if (qType === 'word_match') {
    if (!Array.isArray(raw.matchPairs) || raw.matchPairs.length < 3) {
      fail(`${raw.id}: word_match requires >= 3 matchPairs`);
    }
  } else if (qType === 'sentence_order') {
    if (!Array.isArray(raw.orderedTokens) || raw.orderedTokens.length < 3) {
      fail(`${raw.id}: sentence_order requires >= 3 orderedTokens`);
    }
  } else if (qType === 'speaking_prompt' || qType === 'writing_prompt') {
    if (typeof raw.sampleResponse !== 'string' || raw.sampleResponse.trim().length < 10) {
      fail(`${raw.id}: ${qType} requires sampleResponse`);
    }
  }

  const resolvedContextSnippet = overrideContextSnippet ?? raw.contextSnippet;

  const base = {
    id: raw.id,
    courseId,
    skillId,
    skillDomain: overrideSkillDomain || raw.skillDomain || 'grammar',
    cefrLevel: raw.cefrLevel || cefrLevel,
    ...(raw.topic ? { topic: raw.topic } : {}),
    ...(isPlacement ? { isPlacement: true } : {}),
    text: raw.text,
    ...(raw.textRu ? { textRu: raw.textRu } : {}),
    ...(resolvedContextSnippet ? { contextSnippet: resolvedContextSnippet } : {}),
    questionType: qType,
    evaluationMode: qType === 'speaking_prompt' || qType === 'writing_prompt' ? 'self_assessed' : 'deterministic',
    options: Array.isArray(raw.options) ? raw.options : [],
    ...(typeof raw.correctIndex === 'number' ? { correctIndex: raw.correctIndex } : {}),
    ...(Array.isArray(raw.acceptedAnswers) ? { acceptedAnswers: raw.acceptedAnswers } : {}),
    ...(raw.blankTemplate ? { blankTemplate: raw.blankTemplate } : {}),
    ...(raw.sentenceWithError ? { sentenceWithError: raw.sentenceWithError } : {}),
    ...(Array.isArray(raw.dialogueContext) ? { dialogueContext: raw.dialogueContext } : {}),
    ...(Array.isArray(raw.matchPairs) ? { matchPairs: raw.matchPairs } : {}),
    ...(Array.isArray(raw.orderedTokens) ? { orderedTokens: raw.orderedTokens } : {}),
    ...(raw.sampleResponse ? { sampleResponse: raw.sampleResponse } : {}),
    ...(typeof raw.minWords === 'number' ? { minWords: raw.minWords } : {}),
    ...(typeof raw.points === 'number' ? { points: raw.points } : {}),
    ...(Array.isArray(raw.rubricCriteria) ? { rubricCriteria: raw.rubricCriteria } : {}),
    ...(qType === 'speaking_prompt' || qType === 'writing_prompt'
      ? {
          selfAssessmentNoticeUz:
            'Mustaqil mashq va o‘zini baholash rubrikasi. Rasmiy TYS/CEFR sertifikatini bermaydi.',
          selfAssessmentNoticeRu:
            'Самостоятельная практика с критериями самооценки. Не заменяет официальный сертификат TYS/CEFR.',
        }
      : {}),
    difficulty: raw.difficulty || defaultDifficulty,
    explanation: raw.explanation || 'To‘g‘ri javob tasdiqlandi.',
    explanationRu: raw.explanationRu || raw.explanation || 'Правильный ответ подтверждён.',
    ...(raw.wrongFeedback ? { wrongFeedback: raw.wrongFeedback } : {}),
    ...(raw.wrongFeedbackRu ? { wrongFeedbackRu: raw.wrongFeedbackRu } : {}),
    ...(Array.isArray(raw.explanations) ? { explanations: raw.explanations } : {}),
    ...(media ? { media } : {}),
  };

  return isMcqLike ? permuteMcq(base) : base;
}

const mediaManifestPath = path.join(contentDir, 'media-manifest.json');
if (!fs.existsSync(mediaManifestPath)) {
  fail('Run `node scripts/prepare-turkish-media.mjs` before `scripts/prepare-turkish.mjs`!');
}
const mediaManifest = JSON.parse(fs.readFileSync(mediaManifestPath, 'utf8'));

function getAudioMedia(audioId, title, titleRu, lines, posterSceneId, posterAlt) {
  const entry = mediaManifest.audio?.[audioId];
  if (!entry) fail(`Missing audio asset in media-manifest.json: ${audioId}`);
  const transcript = lines.map((l) => `${l.speaker}: ${l.tr}`).join('\n');
  return {
    id: audioId,
    kind: 'audio',
    language: 'tr',
    title,
    titleUz: title,
    titleRu,
    source: entry.source,
    transcript,
    durationSeconds: entry.durationSeconds,
    ...(posterSceneId && mediaManifest.images?.[posterSceneId]
      ? { posterImage: mediaManifest.images[posterSceneId].source, posterAlt }
      : {}),
    reviewStatus: 'approved',
  };
}

function getVideoMedia(videoId, title, titleRu, lines, posterAlt) {
  const entry = mediaManifest.videos?.[videoId];
  if (!entry) return undefined;
  const transcript = lines.map((l) => `${l.speaker}: ${l.tr}`).join('\n');
  return {
    id: videoId,
    kind: 'video',
    language: 'tr',
    title,
    titleUz: title,
    titleRu,
    source: entry.source,
    captions: entry.captions,
    posterImage: entry.posterImage,
    posterAlt,
    transcript,
    durationSeconds: entry.durationSeconds,
    reviewStatus: 'approved',
  };
}

function getImageMedia(sceneId, title, titleRu, altUz, altRu) {
  const entry = mediaManifest.images?.[sceneId];
  if (!entry) fail(`Missing scene image in media-manifest.json: ${sceneId}`);
  return {
    id: sceneId,
    kind: 'image',
    language: 'tr',
    title,
    titleUz: title,
    titleRu,
    source: entry.source,
    alt: altUz,
    altRu,
    reviewStatus: 'approved',
  };
}

const modules = MODULE_FILES.map((file) => {
  const full = path.join(contentDir, file);
  if (!fs.existsSync(full)) fail(`Missing module file: ${full}`);
  return JSON.parse(fs.readFileSync(full, 'utf8'));
});

const assessmentsRaw = JSON.parse(fs.readFileSync(path.join(contentDir, 'assessments.json'), 'utf8'));
const placementRaw = JSON.parse(fs.readFileSync(path.join(contentDir, 'placement.json'), 'utf8'));
const tysMockPath = path.join(contentDir, 'tys_mock_full.json');
if (!fs.existsSync(tysMockPath)) {
  fail(`Missing full TYS mock file: ${tysMockPath}`);
}
const tysMockRaw = JSON.parse(fs.readFileSync(tysMockPath, 'utf8'));

const editorialStatusPath = path.join(contentDir, 'editorial-status.json');
if (!fs.existsSync(editorialStatusPath)) {
  fail(`Missing editorial status file: ${editorialStatusPath}`);
}
const editorialStatusRaw = JSON.parse(fs.readFileSync(editorialStatusPath, 'utf8'));
const editorialByLesson = editorialStatusRaw.lessons ?? {};

function resolveEditorial(lessonId) {
  const entry = editorialByLesson[lessonId];
  if (!entry || typeof entry !== 'object') {
    fail(`Missing editorial-status.json entry for ${lessonId}`);
  }
  if (entry.humanReviewStatus === 'approved') {
    if (!entry.humanReviewer || typeof entry.humanReviewer !== 'string' || !entry.humanReviewer.trim()) {
      fail(`Editorial integrity error on ${lessonId}: humanReviewStatus='approved' requires non-empty humanReviewer`);
    }
    if (!entry.humanReviewedAt || typeof entry.humanReviewedAt !== 'string' || !entry.humanReviewedAt.trim()) {
      fail(`Editorial integrity error on ${lessonId}: humanReviewStatus='approved' requires non-empty humanReviewedAt`);
    }
  }
  const editorial = {
    aiQaStatus: entry.aiQaStatus || 'passed',
    aiQaVersion: entry.aiQaVersion || editorialStatusRaw.aiQaVersion || 'turkish-ai-qa-2026-12-19',
    aiFindingsFixed: Number.isFinite(entry.aiFindingsFixed) ? entry.aiFindingsFixed : 0,
    humanReviewStatus: entry.humanReviewStatus || 'pending',
    humanReviewer: entry.humanReviewer ?? null,
    humanReviewedAt: entry.humanReviewedAt ?? null,
  };
  const publicationStatus =
    editorial.humanReviewStatus === 'approved' ? 'human_approved' : 'ai_verified_pending_human';
  return { editorial, publicationStatus };
}

const allLessons = [];
const roadmapNodes = [];
const flashcardEntries = [];
let nodeOrder = 1;
let prevNodeId = null;

for (const mod of modules) {
  mod.lessons.forEach((rawLesson, lessonIdx) => {
    if (rawLesson.reviewStatus !== 'published') {
      fail(`Lesson ${rawLesson.id} reviewStatus must be 'published' (got ${rawLesson.reviewStatus})`);
    }
    if (seenLessonIds.has(rawLesson.id)) fail(`Duplicate lesson id: ${rawLesson.id}`);
    seenLessonIds.add(rawLesson.id);
    if (!VALID_SKILL_IDS.has(rawLesson.skillId)) fail(`${rawLesson.id}: invalid skillId ${rawLesson.skillId}`);

    const sceneImg = getImageMedia(
      rawLesson.sceneVisualId,
      rawLesson.episodeTitle,
      rawLesson.titleRu,
      rawLesson.sceneVisualAltUz,
      rawLesson.sceneVisualAltRu,
    );
    const moduleVideo = lessonIdx === 0 && mod.videoAssetId
      ? getVideoMedia(
          mod.videoAssetId,
          `${rawLesson.cefrLevel} Mikro-Video: ${rawLesson.title}`,
          `${rawLesson.cefrLevel} Микро-видео: ${rawLesson.titleRu}`,
          rawLesson.dialogueLines,
          rawLesson.sceneVisualAltUz,
        )
      : undefined;
    const dialogueAudio = getAudioMedia(
      rawLesson.dialogueAudioId,
      `Jonli dialog: ${rawLesson.title}`,
      `Живой диалог: ${rawLesson.titleRu}`,
      rawLesson.dialogueLines,
      rawLesson.sceneVisualId,
      rawLesson.sceneVisualAltUz,
    );

    const speakAudio = mediaManifest.audio?.[`${rawLesson.dialogueAudioId}_speak`]?.source;
    const slowAudio = mediaManifest.audio?.[`${rawLesson.dialogueAudioId}_slow`]?.source;

    const dialogueGlossUz = rawLesson.dialogueLines.map((l) => `${l.speaker}: ${l.tr} — ${l.uz}`).join('\n');
    const dialogueGlossRu = rawLesson.dialogueLines.map((l) => `${l.speaker}: ${l.tr} — ${l.ru}`).join('\n');

    const flashcards = rawLesson.flashcards.map((fc) => {
      if (seenFlashcardIds.has(fc.id)) fail(`Duplicate flashcard id: ${fc.id}`);
      seenFlashcardIds.add(fc.id);
      const cardAudio = mediaManifest.audio?.[fc.id]?.source;
      const cardImage = mediaManifest.images?.[rawLesson.sceneVisualId]?.source;
      const cardObj = {
        id: fc.id,
        front: fc.front,
        backUz: fc.backUz,
        backRu: fc.backRu,
        ipa: fc.ipa,
        partOfSpeech: fc.partOfSpeech,
        cefrLevel: rawLesson.cefrLevel,
        example: fc.example,
        exampleUz: fc.exampleUz,
        exampleRu: fc.exampleRu,
        ...(cardAudio ? { audioSrc: cardAudio } : {}),
        ...(cardImage ? { imageSrc: cardImage, alt: rawLesson.sceneVisualAltUz, altRu: rawLesson.sceneVisualAltRu } : {}),
        srsDefaults: { initialBucket: 0, intervalsDays: [1, 3, 7, 14, 30] },
      };
      flashcardEntries.push({ lessonId: rawLesson.id, moduleId: mod.moduleId, cefrLevel: rawLesson.cefrLevel, card: cardObj });
      return cardObj;
    });

    const readingQ = normalizeQuestion(rawLesson.reading.question, { lessonSkillId: rawLesson.skillId, cefrLevel: rawLesson.cefrLevel });
    const writingQ = normalizeQuestion(rawLesson.writing.question, { lessonSkillId: rawLesson.skillId, cefrLevel: rawLesson.cefrLevel });
    const trapQ = normalizeQuestion(rawLesson.uzbekTrap.question, { lessonSkillId: rawLesson.skillId, cefrLevel: rawLesson.cefrLevel });
    const masteryQs = rawLesson.masteryQuestions.map((mq) =>
      normalizeQuestion(mq, { lessonSkillId: rawLesson.skillId, cefrLevel: rawLesson.cefrLevel }),
    );
    const reinfQ = normalizeQuestion(rawLesson.reinforcement, { lessonSkillId: rawLesson.skillId, cefrLevel: rawLesson.cefrLevel });

    const steps = [
      {
        id: `${rawLesson.id}_s01_see`,
        stepNumber: 1,
        type: 'visual_example',
        title: `1. SEE · ${rawLesson.episodeTitle}`,
        titleRu: `1. SEE · ${rawLesson.titleRu}`,
        subtitle: `CEFR ${rawLesson.cefrLevel} · Maqsad`,
        subtitleRu: `CEFR ${rawLesson.cefrLevel} · Цель`,
        content: `${rawLesson.hookUz}\n\n🎯 Dars maqsadi: ${rawLesson.canDoUz}`,
        contentRu: `${rawLesson.hookRu}\n\n🎯 Цель урока: ${rawLesson.canDoRu}`,
        highlightNotes: [rawLesson.canDoUz, rawLesson.culturalNoteUz],
        highlightNotesRu: [rawLesson.canDoRu, rawLesson.culturalNoteRu],
        media: moduleVideo || sceneImg,
      },
      {
        id: `${rawLesson.id}_s02_listen`,
        stepNumber: 2,
        type: 'audio_simulation',
        title: '2. LISTEN · Jonli turkcha dialog va talaffuz',
        titleRu: '2. LISTEN · Живой турецкий диалог и произношение',
        subtitle: 'Tabiiy tezlikda tinglang va har bir qatorni solishtiring',
        subtitleRu: 'Слушайте в естественном темпе и сверяйте перевод',
        content: dialogueGlossUz,
        contentRu: dialogueGlossRu,
        media: dialogueAudio,
      },
      {
        id: `${rawLesson.id}_s03_carousel`,
        stepNumber: 3,
        type: 'concept',
        title: '3. UNDERSTAND · Rangli karusel kartalari',
        titleRu: '3. UNDERSTAND · Интерактивная карусель',
        subtitle: 'Lug‘at, 15 soniyalik qoida, O‘zbekcha qiyos va Yalancı Eş Değer',
        subtitleRu: 'Словарь, правило за 15 секунд и сравнение с узбекским',
        content: 'Kartochkalarni surib yoki tugmalar bilan o‘tib, har bir qoida va xato tuzoqlarini ko‘rib chiqing.',
        contentRu: 'Пролистайте карточки, чтобы разобрать слова, правила и ловушки переноса.',
        turkishCarousel: rawLesson.carousel,
      },
      {
        id: `${rawLesson.id}_s04_grammar_lab`,
        stepNumber: 4,
        type: 'visual_example',
        title: '4. UNDERSTAND · Qo‘shimchalar vizualizatori',
        titleRu: '4. UNDERSTAND · Визуализатор аффиксов',
        subtitle: 'O‘zak + qo‘shimchalar zanjirini qadamma-qadam yig‘ing',
        subtitleRu: 'Соберите цепочку аффиксов шаг за шагом',
        content: 'Har bir qo‘shimchani bosib unlilar uyg‘unligi va ma’no o‘zgarishini jonli kuzating, so‘ng kichik mashqni bajaring.',
        contentRu: 'Нажимайте на аффиксы, чтобы наблюдать гармонию гласных, затем выполните мини-проверку.',
        turkishGrammarLab: rawLesson.grammarLab,
      },
      {
        id: `${rawLesson.id}_s05_speak`,
        stepNumber: 5,
        type: 'concept',
        title: '5. SPEAK · Gapirish va Shadowing studiyasi',
        titleRu: '5. SPEAK · Студия речи и шадоуинга',
        subtitle: rawLesson.speaking.scenario,
        subtitleRu: rawLesson.speaking.scenarioRu || rawLesson.speaking.scenario,
        content: 'Avval 1.0× va 0.75× tezlikda tinglab ovoz chiqarib takrorlang, so‘ng suhbatdoshga turkcha javob bering.',
        contentRu: 'Прослушайте в темпе 1.0× и 0.75×, повторите вслух и ответьте собеседнику по-турецки.',
        turkishSpeaking: {
          ...rawLesson.speaking,
          ...(speakAudio ? { audioSrc: speakAudio } : {}),
          ...(slowAudio ? { slowAudioSrc: slowAudio } : {}),
        },
      },
      {
        id: `${rawLesson.id}_s06_read`,
        stepNumber: 6,
        type: 'interactive_question',
        title: `6. READ · ${rawLesson.reading.title}`,
        titleRu: `6. READ · ${rawLesson.reading.titleRu || rawLesson.reading.title}`,
        content: rawLesson.reading.passageTr,
        contentRu: rawLesson.reading.passageTr,
        interactiveQuestion: readingQ,
      },
      {
        id: `${rawLesson.id}_s07_write`,
        stepNumber: 7,
        type: 'interactive_question',
        title: '7. WRITE · Faol turkcha yozish mashqi',
        titleRu: '7. WRITE · Активная письменная практика',
        content: 'Turkcha harflar (ç, ğ, ı, İ, ö, ş, ü) va so‘z tartibiga e’tibor berib javob tuzing.',
        contentRu: 'Обратите внимание на турецкие буквы (ç, ğ, ı, İ, ö, ş, ü) и порядок слов.',
        interactiveQuestion: writingQ,
      },
      {
        id: `${rawLesson.id}_s08_practice`,
        stepNumber: 8,
        type: 'interactive_question',
        title: '8. PRACTICE · O‘zbekcha L1 xatolarini tuzatish',
        titleRu: '8. PRACTICE · Работа с типичными ошибками переноса',
        content: 'O‘zbek tilidan ko‘chadigan tipik xato yoki yalancı eş değer tuzog‘ini aniqlang.',
        contentRu: 'Найдите и исправьте типичную ошибку переноса или ложного друга переводчика.',
        interactiveQuestion: trapQ,
      },
      {
        id: `${rawLesson.id}_s09_remember`,
        stepNumber: 9,
        type: 'flashcard',
        title: '9. REMEMBER · Vizual va audio flashcardlar (SRS)',
        titleRu: '9. REMEMBER · Визуальные и аудио-карточки (SRS)',
        content: 'Har bir so‘zni eshiting, tarjimasini tekshiring va «Eslab qoldim» yoki «Yana mashq qilaman» bilan SRS jadvaliga kiriting.',
        contentRu: 'Прослушайте слова, проверьте значения и отметьте в системе интервального повторения.',
        flashcards,
      },
      ...masteryQs.map((mq, idx) => ({
        id: `${rawLesson.id}_s${10 + idx}_master`,
        stepNumber: 10 + idx,
        type: 'interactive_question',
        title: `${10 + idx}. MASTER · Yakuniy tekshiruv (${idx + 1}/${masteryQs.length})`,
        titleRu: `${10 + idx}. MASTER · Итоговая проверка (${idx + 1}/${masteryQs.length})`,
        content: 'Dars davomida o‘rgangan muloqot, lug‘at va grammatikani mustaqil qo‘llang.',
        contentRu: 'Примените изученные диалоги, лексику и грамматику самостоятельно.',
        interactiveQuestion: mq,
      })),
    ];

    const lessonObj = {
      id: rawLesson.id,
      courseId,
      skillId: rawLesson.skillId,
      skillDomain: rawLesson.skillDomain,
      cefrLevel: rawLesson.cefrLevel,
      moduleId: mod.moduleId,
      canDoObjective: rawLesson.canDoUz,
      canDoObjectiveRu: rawLesson.canDoRu,
      prerequisites: prevNodeId ? [prevNodeId] : [],
      title: rawLesson.title,
      titleRu: rawLesson.titleRu,
      estimatedMinutes: rawLesson.estimatedMinutes || 11,
      summary: rawLesson.summary,
      summaryRu: rawLesson.summaryRu,
      officialCefrDisclaimerUz:
        'BilimYo‘l ichki CEFR/TYS tayyorgarlik tizimi rasmiy Yunus Emre Enstitüsü sertifikatini bermaydi.',
      officialCefrDisclaimerRu:
        'Внутренняя система подготовки BilimYo‘l не заменяет официальный сертификат TYS (Yunus Emre Enstitüsü).',
      steps,
      reinforcementExercise: reinfQ,
      requiresMastery: false,
      turkishContent: {
        cefrLevel: rawLesson.cefrLevel,
        moduleId: mod.moduleId,
        moduleTitle: mod.title,
        moduleTitleRu: mod.titleRu,
        episodeTitle: rawLesson.episodeTitle,
        canDoUz: rawLesson.canDoUz,
        canDoRu: rawLesson.canDoRu,
        falseFriends: rawLesson.falseFriends ?? [],
        culturalNoteUz: rawLesson.culturalNoteUz,
        culturalNoteRu: rawLesson.culturalNoteRu,
        reviewStatus: 'published',
        ...resolveEditorial(rawLesson.id),
      },
    };
    allLessons.push(lessonObj);

    const nodeId = `node_${rawLesson.id.replace(/^lesson_/, '')}`;
    roadmapNodes.push({
      id: nodeId,
      courseId,
      skillId: rawLesson.skillId,
      skillDomain: rawLesson.skillDomain,
      cefrLevel: rawLesson.cefrLevel,
      moduleId: mod.moduleId,
      moduleTitle: mod.title,
      moduleTitleRu: mod.titleRu,
      title: rawLesson.title,
      titleRu: rawLesson.titleRu,
      description: rawLesson.summary,
      descriptionRu: rawLesson.summaryRu,
      canDoObjective: rawLesson.canDoUz,
      prerequisites: prevNodeId ? [prevNodeId] : [],
      requiredScore: 80,
      status: prevNodeId ? 'locked' : 'available',
      isReinforcement: false,
      targetLessonId: rawLesson.id,
      estimatedMinutes: rawLesson.estimatedMinutes || 11,
      order: nodeOrder++,
    });
    prevNodeId = nodeId;
  });

  // Attach this module's level exit assessment or full 180-min TYS Mock right after its lessons
  if (mod.moduleId === 'tr_tys') {
    const mock = tysMockRaw;
    if (seenLessonIds.has(mock.id)) fail(`Duplicate TYS mock id: ${mock.id}`);
    seenLessonIds.add(mock.id);
    const mockSkillId = mock.skillId || 'skill_tr_speaking';
    if (!VALID_SKILL_IDS.has(mockSkillId)) fail(`${mock.id}: invalid skillId ${mockSkillId}`);

    const mockSceneImg = getImageMedia(
      mock.sceneVisualId || 'scene_tys_exam',
      mock.title,
      mock.titleRu,
      'TYS B2–C1 imtihon zaliga tayyorgarlik',
      'Подготовка к экзамену TYS B2–C1',
    );

    const mockSteps = [];
    let stepNum = 1;

    // 1. Exam overview step with official 2026-11-23 structure & thresholds
    mockSteps.push({
      id: `${mock.id}_s${String(stepNum).padStart(2, '0')}_intro`,
      stepNumber: stepNum++,
      type: 'visual_example',
      title: '1. Rasmiy TYS (2026-11-23) tuzilmasi va baholash qoidalari',
      titleRu: '1. Официальная структура TYS (2026-11-23) и правила оценивания',
      subtitle: 'Jami 180 daqiqa · 80 topshiriq · 4 bo‘lim × 25 ball',
      subtitleRu: 'Всего 180 минут · 80 заданий · 4 раздела × 25 баллов',
      content: [
        mock.summary,
        '',
        'Rasmiy Yunus Emre Enstitüsü (2026-11-23) bo‘lim tuzilmasi va minimal chegaralar:',
        '• Okuma (O‘qish): 40 savol · 60 daqiqa · 25 ball · minimal baraj ≥ 8',
        '• Dinleme (Tinglash): 30 savol · 45 daqiqa · 25 ball · minimal baraj ≥ 6',
        '• Yazma (Yozish): 2 topshiriq (≥125 so‘z va ≥200 so‘z) · 60 daqiqa · 25 ball · minimal baraj ≥ 16',
        '• Konuşma (Gapirish): 1 mustaqil + 7 interaktiv savol · 15 daqiqa · 25 ball · minimal baraj ≥ 16',
        '',
        'Sertifikat chegaralari: B2 = 46–69 ball VA barcha 4 minimal chegara bajarilgan; C1 = 70–100 ball VA barcha 4 minimal chegara bajarilgan. Istalgan bo‘lim minimumdan past bo‘lsa, umumiy balldan qat’i nazar TYS darajasi berilmaydi.',
        'Muhim eslatma: BilimYo‘l chiziqli taxminiy shkala ishlatadi (rasmiy MTT/Rasch kalibrlash emas); Yazma va Konuşma o‘zini baholash asosida hisoblanadi.',
      ].join('\n'),
      contentRu: [
        mock.summaryRu,
        '',
        'Официальная структура разделов TYS (Yunus Emre Enstitüsü, 2026-11-23) и минимальные пороги:',
        '• Okuma (Чтение): 40 вопросов · 60 минут · 25 баллов · минимум ≥ 8',
        '• Dinleme (Аудирование): 30 вопросов · 45 минут · 25 баллов · минимум ≥ 6',
        '• Yazma (Письмо): 2 задания (≥125 и ≥200 слов) · 60 минут · 25 баллов · минимум ≥ 16',
        '• Konuşma (Говорение): 1 самостоятельное + 7 интерактивных · 15 минут · 25 баллов · минимум ≥ 16',
        '',
        'Уровни: B2 = 46–69 баллов И выполнение всех 4 минимумов; C1 = 70–100 баллов И выполнение всех 4 минимумов. Если хотя бы один навык ниже минимума, уровень TYS не присваивается независимо от общей суммы.',
        'Примечание: BilimYo‘l использует линейную оценочную шкалу (не официальную калибровку MTT/Rasch); Yazma и Konuşma рассчитываются по самооценке.',
      ].join('\n'),
      media: mockSceneImg,
    });

    // 2. Reading Section (40 questions across 8 passages)
    mockSteps.push({
      id: `${mock.id}_s${String(stepNum).padStart(2, '0')}_reading_intro`,
      stepNumber: stepNum++,
      type: 'concept',
      title: '1-bo‘lim · Okuma (O‘qib tushunish — 40 savol · 60 daqiqa)',
      titleRu: 'Раздел 1 · Okuma (Чтение — 40 вопросов · 60 минут)',
      content: '8 ta original B2–C1 matn va har bir matn bo‘yicha 5 tadan jami 40 ta savol. Minimal o‘tish chegarasi: 8 / 25 ball.',
      contentRu: '8 оригинальных текстов B2–C1 и по 5 вопросов к каждому (всего 40 вопросов). Минимальный порог: 8 / 25 баллов.',
    });
    let rIndex = 1;
    for (const passage of mock.sections.reading.passages) {
      const snippet = `${passage.titleTr}\n\n${passage.textTr}`;
      for (const rawQ of passage.questions) {
        const q = normalizeQuestion(rawQ, {
          lessonSkillId: mockSkillId,
          cefrLevel: rawQ.cefrLevel || 'B2',
          overrideSkillDomain: 'reading',
          overrideContextSnippet: snippet,
        });
        mockSteps.push({
          id: `${mock.id}_s${String(stepNum).padStart(2, '0')}_r${String(rIndex).padStart(2, '0')}`,
          stepNumber: stepNum++,
          type: 'interactive_question',
          title: `Okuma ${rIndex}/40 · ${passage.titleTr}`,
          titleRu: `Okuma ${rIndex}/40 · ${passage.titleTr}`,
          content: 'Matnni diqqat bilan o‘qing va savolga eng aniq javobni tanlang.',
          contentRu: 'Внимательно прочитайте текст и выберите наиболее точный ответ.',
          interactiveQuestion: q,
        });
        rIndex += 1;
      }
    }

    // 3. Listening Section (30 questions across 10 multi-speaker clips)
    mockSteps.push({
      id: `${mock.id}_s${String(stepNum).padStart(2, '0')}_listening_intro`,
      stepNumber: stepNum++,
      type: 'concept',
      title: '2-bo‘lim · Dinleme (Tinglab tushunish — 30 savol · 45 daqiqa)',
      titleRu: 'Раздел 2 · Dinleme (Аудирование — 30 вопросов · 45 минут)',
      content: '10 ta tabiiy turkcha audio yozuv va jami 30 ta savol. Minimal o‘tish chegarasi: 6 / 25 ball.',
      contentRu: '10 естественных аудиозаписей на турецком и всего 30 вопросов. Минимальный порог: 6 / 25 баллов.',
    });
    let lIndex = 1;
    for (const clip of mock.sections.listening.clips) {
      const clipId = clip.audioId || clip.id;
      const clipMedia = getAudioMedia(
        clipId,
        `Dinleme · ${clip.titleTr}`,
        `Аудирование · ${clip.titleRu || clip.titleTr}`,
        clip.lines,
        'scene_tys_exam',
        clip.titleTr,
      );
      for (const rawQ of clip.questions) {
        const q = normalizeQuestion(rawQ, {
          lessonSkillId: mockSkillId,
          cefrLevel: rawQ.cefrLevel || 'B2',
          overrideSkillDomain: 'listening',
          media: clipMedia,
        });
        mockSteps.push({
          id: `${mock.id}_s${String(stepNum).padStart(2, '0')}_l${String(lIndex).padStart(2, '0')}`,
          stepNumber: stepNum++,
          type: 'interactive_question',
          title: `Dinleme ${lIndex}/30 · ${clip.titleTr}`,
          titleRu: `Dinleme ${lIndex}/30 · ${clip.titleRu || clip.titleTr}`,
          content: 'Audio yozuvni tinglang va eshitgan ma’lumotga tayangan holda to‘g‘ri variantni belgilang.',
          contentRu: 'Прослушайте аудиозапись и выберите правильный вариант на основе услышанного.',
          interactiveQuestion: q,
        });
        lIndex += 1;
      }
    }

    // 4. Writing Section (2 tasks: >=125w / 10pt & >=200w / 15pt)
    mockSteps.push({
      id: `${mock.id}_s${String(stepNum).padStart(2, '0')}_writing_intro`,
      stepNumber: stepNum++,
      type: 'concept',
      title: '3-bo‘lim · Yazma (Yozish — 2 topshiriq · 60 daqiqa)',
      titleRu: 'Раздел 3 · Yazma (Письмо — 2 задания · 60 минут)',
      content: '1-topshiriq: kamida 125 so‘z (10 ball, rasmiy murojaat/dilekçe). 2-topshiriq: kamida 200 so‘z (15 ball, akademik esse). Minimal o‘tish chegarasi: 16 / 25 ball. So‘z soni minimumdan kam bo‘lsa topshiriq qabul qilinmaydi.',
      contentRu: 'Задание 1: минимум 125 слов (10 баллов, официальное обращение). Задание 2: минимум 200 слов (15 баллов, академическое эссе). Минимальный порог: 16 / 25 баллов.',
    });
    mock.sections.writing.tasks.forEach((rawTask, idx) => {
      const q = normalizeQuestion(rawTask, {
        lessonSkillId: mockSkillId,
        cefrLevel: rawTask.cefrLevel || (idx === 0 ? 'B2' : 'C1'),
        overrideSkillDomain: 'writing',
      });
      mockSteps.push({
        id: `${mock.id}_s${String(stepNum).padStart(2, '0')}_w${idx + 1}`,
        stepNumber: stepNum++,
        type: 'interactive_question',
        title: `Yazma ${idx + 1}/2 · Kamida ${q.minWords} so‘z (${q.points} ball)`,
        titleRu: `Yazma ${idx + 1}/2 · Минимум ${q.minWords} слов (${q.points} баллов)`,
        content: 'Turk tilida to‘liq va izchil matn yozing, so‘ng namuna javob va rubrika mezonlari bilan solishtiring.',
        contentRu: 'Напишите связный текст на турецком языке, затем сравните с образцом и отметьте критерии рубрики.',
        interactiveQuestion: q,
      });
    });

    // 5. Speaking Section (1 Independent + 7 Interactive)
    mockSteps.push({
      id: `${mock.id}_s${String(stepNum).padStart(2, '0')}_speaking_intro`,
      stepNumber: stepNum++,
      type: 'concept',
      title: '4-bo‘lim · Konuşma (Gapirish — 1 mustaqil + 7 interaktiv · 15 daqiqa)',
      titleRu: 'Раздел 4 · Konuşma (Говорение — 1 самостоятельное + 7 интерактивных · 15 минут)',
      content: 'Avval 1 ta mustaqil monolog (Bağımsız konuşma, 10 ball), so‘ng 7 ta interaktiv suhbat savoli (Karşılıklı konuşma, 15 ball). Minimal o‘tish chegarasi: 16 / 25 ball.',
      contentRu: 'Сначала 1 самостоятельный монолог (Bağımsız konuşma, 10 баллов), затем 7 интерактивных вопросов (Karşılıklı konuşma, 15 баллов). Минимальный порог: 16 / 25 баллов.',
    });
    const speakingTasks = [mock.sections.speaking.independent, ...mock.sections.speaking.interactive];
    speakingTasks.forEach((rawTask, idx) => {
      const q = normalizeQuestion(rawTask, {
        lessonSkillId: mockSkillId,
        cefrLevel: rawTask.cefrLevel || (idx === 0 ? 'C1' : 'B2'),
        overrideSkillDomain: 'speaking',
      });
      mockSteps.push({
        id: `${mock.id}_s${String(stepNum).padStart(2, '0')}_sp${idx}`,
        stepNumber: stepNum++,
        type: 'interactive_question',
        title: idx === 0
          ? 'Konuşma · Bağımsız konuşma (Mustaqil monolog · 10 ball)'
          : `Konuşma · Karşılıklı konuşma (${idx}/7)`,
        titleRu: idx === 0
          ? 'Konuşma · Bağımsız konuşma (Самостоятельный монолог · 10 баллов)'
          : `Konuşma · Karşılıklı konuşma (${idx}/7)`,
        content: 'Avval ovoz chiqarib turkcha gapiring, so‘ng asosiy javobingizni yozib rubrika bo‘yicha tekshiring.',
        contentRu: 'Сначала произнесите ответ вслух по-турецки, затем запишите его и проверьте по критериям рубрики.',
        interactiveQuestion: q,
      });
    });

    // 6. Final TYS summary step
    mockSteps.push({
      id: `${mock.id}_s${String(stepNum).padStart(2, '0')}_summary`,
      stepNumber: stepNum++,
      type: 'concept',
      title: 'Yakuniy natija · TYS (2026-11-23) 4 ko‘nikma tahlili',
      titleRu: 'Итоги · Диагностика TYS (2026-11-23) по 4 навыкам',
      content: 'Quyida har bir bo‘lim bo‘yicha natijangiz (Okuma, Dinleme, Yazma, Konuşma) va minimal chegaralar tekshiruvi keltirilgan.',
      contentRu: 'Ниже представлены ваши результаты по всем 4 разделам (Okuma, Dinleme, Yazma, Konuşma) и проверка минимальных порогов.',
    });

    const mockReinf = normalizeQuestion(mock.reinforcement, {
      lessonSkillId: mockSkillId,
      cefrLevel: 'C1',
      overrideSkillDomain: 'tys',
    });

    allLessons.push({
      id: mock.id,
      courseId,
      skillId: mockSkillId,
      skillDomain: 'tys',
      cefrLevel: 'C1',
      moduleId: mod.moduleId,
      prerequisites: prevNodeId ? [prevNodeId] : [],
      title: mock.title,
      titleRu: mock.titleRu,
      estimatedMinutes: 180,
      summary: mock.summary,
      summaryRu: mock.summaryRu,
      officialCefrDisclaimerUz:
        'Chiziqli taxminiy shkala (rasmiy MTT/Rasch kalibrlash emas). Yunus Emre Enstitüsü rasmiy TYS sertifikatini bermaydi.',
      officialCefrDisclaimerRu:
        'Линейная оценочная шкала (не официальная калибровка MTT/Rasch). Не заменяет официальный сертификат TYS (Yunus Emre Enstitüsü).',
      steps: mockSteps,
      reinforcementExercise: mockReinf,
      requiresMastery: false,
      turkishContent: {
        cefrLevel: 'C1',
        moduleId: mod.moduleId,
        moduleTitle: mod.title,
        moduleTitleRu: mod.titleRu,
        reviewStatus: 'published',
        ...resolveEditorial(mock.id),
        tysExam: {
          officialFormatDate: '2026-11-23',
          totalMinutes: 180,
        },
      },
    });

    const cpNodeId = `node_${mock.id.replace(/^lesson_/, '')}`;
    roadmapNodes.push({
      id: cpNodeId,
      courseId,
      skillId: mockSkillId,
      skillDomain: 'tys',
      cefrLevel: 'C1',
      moduleId: mod.moduleId,
      moduleTitle: mod.title,
      moduleTitleRu: mod.titleRu,
      title: mock.title,
      titleRu: mock.titleRu,
      description: mock.summary,
      descriptionRu: mock.summaryRu,
      prerequisites: prevNodeId ? [prevNodeId] : [],
      requiredScore: 80,
      status: 'locked',
      isReinforcement: false,
      targetLessonId: mock.id,
      estimatedMinutes: 180,
      order: nodeOrder++,
    });
    prevNodeId = cpNodeId;
    continue;
  }

  const checkpoint = (assessmentsRaw.moduleCheckpoints ?? []).find((c) => c.moduleId === mod.moduleId);
  if (!checkpoint) fail(`Missing checkpoint for module ${mod.moduleId}`);
  if (seenLessonIds.has(checkpoint.id)) fail(`Duplicate checkpoint id: ${checkpoint.id}`);
  seenLessonIds.add(checkpoint.id);

  const checkAudio = getAudioMedia(
    checkpoint.listeningAudioId,
    `Dinleme · ${checkpoint.title}`,
    `Аудирование · ${checkpoint.titleRu}`,
    checkpoint.listeningLines,
    checkpoint.sceneVisualId,
    checkpoint.title,
  );
  const checkQuestions = checkpoint.questions.map((q, idx) =>
    normalizeQuestion(q, {
      lessonSkillId: checkpoint.skillId,
      cefrLevel: checkpoint.cefrLevel,
      media: idx === 0 ? checkAudio : undefined,
    }),
  );
  const checkReinf = normalizeQuestion(checkpoint.reinforcement, {
    lessonSkillId: checkpoint.skillId,
    cefrLevel: checkpoint.cefrLevel,
  });

  const checkSteps = [
    {
      id: `${checkpoint.id}_s01_intro`,
      stepNumber: 1,
      type: 'audio_simulation',
      title: `1. Kirish va Tinglab tushunish · ${checkpoint.title}`,
      titleRu: `1. Введение и аудирование · ${checkpoint.titleRu}`,
      content: `${checkpoint.summary}\n\nKamida 80% savolga to‘g‘ri javob berib keyingi bosqichni oching.`,
      contentRu: `${checkpoint.summaryRu}\n\nОтветьте правильно минимум на 80% заданий, чтобы открыть следующий этап.`,
      media: checkAudio,
    },
    ...checkQuestions.map((q, idx) => ({
      id: `${checkpoint.id}_s${String(idx + 2).padStart(2, '0')}_q`,
      stepNumber: idx + 2,
      type: 'interactive_question',
      title: `${idx + 2}. Sinov savoli (${idx + 1}/${checkQuestions.length})`,
      titleRu: `${idx + 2}. Задание (${idx + 1}/${checkQuestions.length})`,
      content: q.text,
      contentRu: q.textRu || q.text,
      interactiveQuestion: q,
    })),
    {
      id: `${checkpoint.id}_s99_summary`,
      stepNumber: checkQuestions.length + 2,
      type: 'concept',
      title: `${checkQuestions.length + 2}. CEFR ${checkpoint.cefrLevel} bosqich yakuni`,
      titleRu: `${checkQuestions.length + 2}. Итоги этапа CEFR ${checkpoint.cefrLevel}`,
      content: `Quyida CEFR ${checkpoint.cefrLevel} bosqichi bo‘yicha ko‘nikmalar kesimidagi natijangiz ko‘rsatilgan. Bu ichki bosqich tekshiruvi bo‘lib, TYS sertifikat darajasini anglatmaydi.`,
      contentRu: `Ниже показана статистика по навыкам за этап CEFR ${checkpoint.cefrLevel}. Это внутренняя проверка этапа (не оценка сертификата TYS).`,
    },
  ];

  allLessons.push({
    id: checkpoint.id,
    courseId,
    skillId: checkpoint.skillId,
    skillDomain: 'reading',
    cefrLevel: checkpoint.cefrLevel,
    moduleId: mod.moduleId,
    prerequisites: prevNodeId ? [prevNodeId] : [],
    title: checkpoint.title,
    titleRu: checkpoint.titleRu,
    estimatedMinutes: checkpoint.estimatedMinutes || 15,
    summary: checkpoint.summary,
    summaryRu: checkpoint.summaryRu,
    officialCefrDisclaimerUz:
      'Bu natija BilimYo‘l ichki bosqich tekshiruvi bo‘lib, rasmiy CEFR yoki TYS sertifikatini bermaydi.',
    officialCefrDisclaimerRu:
      'Это внутренняя проверка этапа BilimYo‘l; она не заменяет официальный сертификат CEFR или TYS.',
    steps: checkSteps,
    reinforcementExercise: checkReinf,
    requiresMastery: false,
    turkishContent: {
      cefrLevel: checkpoint.cefrLevel,
      moduleId: mod.moduleId,
      moduleTitle: mod.title,
      moduleTitleRu: mod.titleRu,
      reviewStatus: 'published',
      ...resolveEditorial(checkpoint.id),
    },
  });

  const cpNodeId = `node_${checkpoint.id.replace(/^lesson_/, '')}`;
  roadmapNodes.push({
    id: cpNodeId,
    courseId,
    skillId: checkpoint.skillId,
    skillDomain: 'reading',
    cefrLevel: checkpoint.cefrLevel,
    moduleId: mod.moduleId,
    moduleTitle: mod.title,
    moduleTitleRu: mod.titleRu,
    title: checkpoint.title,
    titleRu: checkpoint.titleRu,
    description: checkpoint.summary,
    descriptionRu: checkpoint.summaryRu,
    prerequisites: prevNodeId ? [prevNodeId] : [],
    requiredScore: 80,
    status: 'locked',
    isReinforcement: false,
    targetLessonId: checkpoint.id,
    estimatedMinutes: checkpoint.estimatedMinutes || 15,
    order: nodeOrder++,
  });
  prevNodeId = cpNodeId;
}

// Placement Questions (18 expert-estimated A1–C1 items across all 6 skills; not empirically calibrated)
const placementQuestions = placementRaw.map((raw) => {
  const media = raw.audioId && Array.isArray(raw.audioLines)
    ? getAudioMedia(raw.audioId, 'Diagnostika · Dinleme', 'Диагностика · Аудирование', raw.audioLines)
    : undefined;
  return normalizeQuestion(raw, {
    lessonSkillId: raw.skillId,
    cefrLevel: raw.cefrLevel || 'A1',
    isPlacement: true,
    media,
  });
});

const courseMeta = {
  id: courseId,
  title: 'Turk tili',
  titleRu: 'Турецкий язык',
  subject: 'other',
  dbSubject: 'turkish',
  description: 'Turk tili: A1–B2 asosiy kurs, C1–C2 kirish modullari va to‘liq 180 daqiqalik TYS B2–C1 mock imtihon — jonli dialoglar, neyral audio, karusel, qo‘shimchalar vizualizatori va AI Suhbatdosh bilan.',
  descriptionRu: 'Турецкий язык: базовый курс A1–B2, вводные модули C1–C2 и полный 180-минутный пробный экзамен TYS B2–C1 — живые диалоги, нейронное аудио, карусели, визуализатор аффиксов и ИИ-собеседник.',
  iconName: 'Languages',
  primaryColor: '#E11D48',
  secondaryColor: '#0284C7',
  skills: SKILLS.map((s) => s.id),
  lessons: allLessons.map((l) => l.id),
  starterLessonId: 'lesson_tr_a1_01',
  foundationLessonIds: ['lesson_tr_a1_01', 'lesson_tr_a1_02'],
  totalStudentsEstimate: 0,
};

const published = {
  course: courseMeta,
  skills: SKILLS,
  modules: modules.map((m) => ({
    moduleId: m.moduleId,
    cefrLevel: m.cefrLevel,
    order: m.order,
    title: m.title,
    titleRu: m.titleRu,
    description: m.description,
    descriptionRu: m.descriptionRu,
    provenance: m.provenance,
  })),
  lessons: allLessons,
  roadmap: roadmapNodes,
  flashcards: flashcardEntries,
  placementQuestions,
};

const learnerSafe = {
  course: courseMeta,
  skills: SKILLS,
  lessons: stripSecrets(allLessons),
  roadmap: roadmapNodes,
  flashcards: flashcardEntries,
};

fs.writeFileSync(path.join(contentDir, 'published.json'), `${JSON.stringify(published, null, 2)}\n`, 'utf8');
fs.writeFileSync(path.join(contentDir, 'learner.json'), `${JSON.stringify(learnerSafe, null, 2)}\n`, 'utf8');
fs.writeFileSync(
  path.join(contentDir, 'catalog.json'),
  `${JSON.stringify({ ...courseMeta, skillsMeta: SKILLS, moduleCount: modules.length }, null, 2)}\n`,
  'utf8',
);
fs.writeFileSync(path.join(contentDir, 'flashcards.json'), `${JSON.stringify(flashcardEntries, null, 2)}\n`, 'utf8');
fs.writeFileSync(path.join(contentDir, 'placement-questions.json'), `${JSON.stringify(placementQuestions, null, 2)}\n`, 'utf8');

// Flutter generated payload (zero provenance, full offline playability)
const mobilePayload = JSON.stringify({
  course: courseMeta,
  skills: SKILLS,
  lessons: allLessons,
  roadmap: roadmapNodes,
  flashcards: flashcardEntries,
  placementQuestions,
});
if (mobilePayload.includes("'''") || mobilePayload.includes('\r') || mobilePayload.includes('\n')) {
  fail('Mobile Dart raw string contains disallowed delimiter characters');
}
fs.writeFileSync(
  path.join(root, 'mobile', 'lib', 'data', 'datasources', 'turkish_curriculum.g.dart'),
  `// Generated by scripts/prepare-turkish.mjs. Do not edit manually.\nconst turkishCurriculumJson = r'''${mobilePayload}''';\n`,
  'utf8',
);

// Additive, idempotent PostgreSQL migrations (split cleanly into <600KB parts)
const skillRowsSql = SKILLS.map(
  (s) =>
    `(${sqlLiteral(s.id)}, ${sqlLiteral(courseId)}, ${sqlLiteral(s.name)}, ${sqlLiteral(s.code)}, ${sqlLiteral(s.description)}, ${s.order}, ${sqlLiteral(s.iconName)})`,
).join(',\n  ');

const formatLessonRow = (l) =>
  `(${sqlLiteral(l.id)}, ${sqlLiteral(courseId)}, ${sqlLiteral(l.skillId)}, ${sqlLiteral(l.title)}, ${sqlLiteral(l.titleRu ?? null)}, ${sqlLiteral(l.summary)}, ${sqlLiteral(l.summaryRu ?? null)}, ${l.estimatedMinutes}, ${sqlJsonb(l.steps)}, ${sqlJsonb(l.reinforcementExercise)}, ${l.turkishContent ? sqlJsonb(l.turkishContent) : 'NULL'}, true, false)`;

const roadmapRowsSql = roadmapNodes.map(
  (n) =>
    `(${sqlLiteral(n.id)}, ${sqlLiteral(courseId)}, ${sqlLiteral(n.skillId)}, ${sqlLiteral(n.title)}, ${sqlLiteral(n.titleRu ?? null)}, ${sqlLiteral(n.description)}, ${sqlLiteral(n.descriptionRu ?? null)}, ${sqlJsonb(n.prerequisites)}, ${n.requiredScore}, false, ${sqlLiteral(n.targetLessonId)}, ${n.estimatedMinutes}, ${n.order}, true, ${sqlLiteral(n.moduleId ?? null)}, ${sqlLiteral(n.moduleTitle ?? null)}, ${sqlLiteral(n.canDoObjective ?? null)}, ${sqlLiteral(n.targetLessonId.endsWith('_99') ? 'checkpoint' : 'lesson')}, ${n.targetLessonId.endsWith('_99') ? 'true' : 'false'})`,
).join(',\n  ');

const placementRowsSql = placementQuestions.map(
  (q) =>
    `(${sqlLiteral(q.id)}, ${sqlLiteral(courseId)}, ${sqlLiteral(q.skillId)}, ${sqlLiteral(q.text)}, ${sqlLiteral(q.contextSnippet ?? null)}, ${sqlJsonb(q.options)}, ${q.correctIndex ?? 0}, ${sqlLiteral(q.difficulty)}, ${sqlLiteral(q.explanation)}, NULL, ${sqlLiteral(q.media?.transcript ?? null)}, ${sqlLiteral(q.media ? 'Emel & Ahmet' : null)}, true)`,
).join(',\n  ');

const schemaAndRpcsSql = `-- BilimYo‘l Turkish Language Experience (CEFR A1–C2 + TYS B2–C1)
-- Part 1/4: Additive schema, course/skills/placement metadata, learner_lessons view & RPCs.
-- Preserves all existing courses, learner profiles, and progress.

ALTER TABLE public.lessons
  ADD COLUMN IF NOT EXISTS computer_content JSONB,
  ADD COLUMN IF NOT EXISTS physics_content JSONB,
  ADD COLUMN IF NOT EXISTS turkish_content JSONB;

ALTER TABLE public.roadmap_nodes
  ADD COLUMN IF NOT EXISTS module_id TEXT,
  ADD COLUMN IF NOT EXISTS module_title TEXT,
  ADD COLUMN IF NOT EXISTS can_do_objective TEXT,
  ADD COLUMN IF NOT EXISTS node_kind TEXT,
  ADD COLUMN IF NOT EXISTS is_checkpoint BOOLEAN DEFAULT false;

INSERT INTO public.courses (
  id, title, subject, description, icon_name, primary_color_hex, secondary_color_hex,
  total_students_estimate, is_active, starter_lesson_id, foundation_lesson_ids
) VALUES (
  ${sqlLiteral(courseId)},
  ${sqlLiteral(courseMeta.title)},
  'turkish',
  ${sqlLiteral(courseMeta.description)},
  'languages',
  ${sqlLiteral(courseMeta.primaryColor)},
  ${sqlLiteral(courseMeta.secondaryColor)},
  0,
  true,
  NULL,
  ARRAY['lesson_tr_a1_01', 'lesson_tr_a1_02']::text[]
)
ON CONFLICT (id) DO UPDATE SET
  title = EXCLUDED.title,
  subject = EXCLUDED.subject,
  description = EXCLUDED.description,
  icon_name = EXCLUDED.icon_name,
  primary_color_hex = EXCLUDED.primary_color_hex,
  secondary_color_hex = EXCLUDED.secondary_color_hex,
  is_active = true,
  foundation_lesson_ids = EXCLUDED.foundation_lesson_ids;

INSERT INTO public.skills (id, course_id, name, code, description, order_index, icon_name)
VALUES
  ${skillRowsSql}
ON CONFLICT (id) DO UPDATE SET
  course_id = EXCLUDED.course_id,
  name = EXCLUDED.name,
  code = EXCLUDED.code,
  description = EXCLUDED.description,
  order_index = EXCLUDED.order_index,
  icon_name = EXCLUDED.icon_name;

INSERT INTO public.questions (
  id, course_id, skill_id, text, context_snippet, options, correct_index,
  difficulty, explanation, formula_latex, audio_sim_text, audio_sim_speaker, is_placement
)
VALUES
  ${placementRowsSql}
ON CONFLICT (id) DO UPDATE SET
  course_id = EXCLUDED.course_id,
  skill_id = EXCLUDED.skill_id,
  text = EXCLUDED.text,
  context_snippet = EXCLUDED.context_snippet,
  options = EXCLUDED.options,
  correct_index = EXCLUDED.correct_index,
  difficulty = EXCLUDED.difficulty,
  explanation = EXCLUDED.explanation,
  audio_sim_text = EXCLUDED.audio_sim_text,
  audio_sim_speaker = EXCLUDED.audio_sim_speaker,
  is_placement = true;

-- Strip acceptedAnswers alongside existing answer keys in learner-visible JSON
CREATE OR REPLACE FUNCTION public.sanitize_learner_content(p_value jsonb)
RETURNS jsonb
LANGUAGE plpgsql
IMMUTABLE
SET search_path TO 'public', 'pg_temp'
AS $$
BEGIN
  IF jsonb_typeof(p_value) = 'object' THEN
    RETURN COALESCE((SELECT jsonb_object_agg(key, public.sanitize_learner_content(value))
      FROM jsonb_each(p_value)
      WHERE key NOT IN (
        'correct_index', 'correctIndex', 'correct_option', 'correctOption',
        'correct_option_id', 'correctOptionId', 'correct_answer', 'correctAnswer',
        'answer_index', 'answerIndex', 'answer',
        'acceptedAnswers', 'accepted_answers',
        'explanation', 'explanationRu', 'explanation_ru',
        'explanations', 'explanationsRu', 'explanations_ru',
        'mistakeFeedbackByOption', 'mistake_feedback_by_option', 'provenance'
      )), '{}'::jsonb);
  ELSIF jsonb_typeof(p_value) = 'array' THEN
    RETURN COALESCE((SELECT jsonb_agg(public.sanitize_learner_content(value) ORDER BY ordinal)
      FROM jsonb_array_elements(p_value) WITH ORDINALITY AS item(value, ordinal)), '[]'::jsonb);
  END IF;
  RETURN p_value;
END;
$$;

-- Append turkish_content as column 18 preserving columns 1..17 identically
CREATE OR REPLACE VIEW public.learner_lessons AS
SELECT l.id, l.course_id, l.skill_id, l.title, l.summary, l.estimated_minutes,
  CASE WHEN gate.is_locked THEN '[]'::jsonb ELSE public.sanitize_learner_content(l.steps) END AS steps,
  CASE WHEN NOT gate.is_locked THEN public.sanitize_learner_content(l.reinforcement_exercise) END AS reinforcement_exercise,
  l.is_published, l.is_archived, l.created_at, l.updated_at, gate.is_locked, l.title_ru, l.summary_ru,
  CASE WHEN NOT gate.is_locked THEN public.sanitize_learner_content(l.computer_content) END AS computer_content,
  CASE WHEN NOT gate.is_locked THEN public.sanitize_learner_content(l.physics_content) END AS physics_content,
  CASE WHEN NOT gate.is_locked THEN public.sanitize_learner_content(l.turkish_content) END AS turkish_content
FROM public.lessons l
CROSS JOIN LATERAL (SELECT l.course_id = 'course_math_01' AND NOT public.can_open_math_lesson(l.id) AS is_locked OFFSET 0) gate
WHERE l.is_published AND NOT l.is_archived;

-- Helper for Turkish-aware text normalization (İ -> i, I -> ı)
CREATE OR REPLACE FUNCTION bilimyol_private.normalize_answer_text(p_text text, p_course_id text)
RETURNS text
LANGUAGE plpgsql
IMMUTABLE
SET search_path = ''
AS $$
DECLARE
  v text := COALESCE(p_text, '');
BEGIN
  v := btrim(v);
  v := replace(v, ',', ' ');
  v := translate(v, E'\\u2019\\u2018\\u0060\\u00B4\\u02BB\\u02BC', repeat('''', 6));
  IF p_course_id = 'course_turkish_01' THEN
    v := replace(replace(v, 'İ', 'i'), 'I', 'ı');
  END IF;
  v := lower(v);
  v := replace(v, E'\\u0307', '');
  v := regexp_replace(v, '\\s+', ' ', 'g');
  v := regexp_replace(v, '[\\s.,!?;]+$', '', 'g');
  RETURN btrim(v);
END;
$$;

-- Extend server-side answer grading for rich lesson question types (fill_blank, text_input, word_match, sentence_order, speaking_prompt, writing_prompt)
CREATE OR REPLACE FUNCTION bilimyol_private.submit_answer_attempt(
  p_user_id uuid,
  p_course_id text,
  p_skill_id text,
  p_lesson_id text,
  p_question_id text,
  p_selected_index integer,
  p_selected_text text,
  p_idempotency_key text DEFAULT NULL::text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $$
DECLARE
  v_caller_uid UUID;
  v_existing_id UUID;
  v_existing_is_correct BOOLEAN;
  v_question_course TEXT;
  v_question_skill TEXT;
  v_correct_index INT;
  v_explanation TEXT;
  v_options JSONB;
  v_question_json JSONB;
  v_qtype TEXT;
  v_eval_mode TEXT;
  v_norm_input TEXT;
  v_parsed_json JSONB;
  v_is_correct BOOLEAN := false;
  v_unique_total INT;
  v_unique_correct INT;
  v_new_skill_score INT;
  v_overall_score INT := 0;
  v_mastery_level TEXT;
  v_xp_delta INT := 0;
  v_total_xp INT := 0;
  v_award JSONB;
  v_eff_idempotency TEXT;
  v_today DATE;
BEGIN
  v_caller_uid := auth.uid();
  IF v_caller_uid IS NULL THEN
    RAISE EXCEPTION 'Xavfsizlik qoidasi: javob topshirish uchun autentifikatsiya talab qilinadi.'
      USING ERRCODE = '42501';
  END IF;

  IF p_user_id IS DISTINCT FROM v_caller_uid THEN
    RAISE EXCEPTION 'Xavfsizlik qoidasi: boshqa foydalanuvchi nomidan javob topshirish taqiqlanadi.'
      USING ERRCODE = '42501';
  END IF;

  v_today := (now() AT TIME ZONE 'Asia/Tashkent')::date;
  IF NULLIF(btrim(p_course_id), '') IS NULL OR NULLIF(btrim(p_skill_id), '') IS NULL
     OR NULLIF(btrim(p_lesson_id), '') IS NULL OR NULLIF(btrim(p_question_id), '') IS NULL
     OR p_selected_index IS NULL OR p_selected_index < 0 THEN
    RAISE EXCEPTION 'Javob konteksti yoki indeksi noto‘g‘ri.' USING ERRCODE = '22023';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtextextended('learning:' || p_user_id::TEXT, 0));
  v_eff_idempotency := COALESCE(p_idempotency_key, p_lesson_id || ':' || p_question_id || ':' || p_selected_index::text);
  PERFORM pg_advisory_xact_lock(hashtextextended(p_user_id::TEXT || ':' || v_eff_idempotency, 0));

  SELECT id, is_correct
  INTO v_existing_id, v_existing_is_correct
  FROM public.answer_attempts
  WHERE user_id = p_user_id AND idempotency_key = v_eff_idempotency
  LIMIT 1;

  IF v_existing_id IS NOT NULL THEN
    IF EXISTS (
      SELECT 1 FROM public.answer_attempts WHERE id = v_existing_id
        AND (course_id IS DISTINCT FROM p_course_id OR skill_id IS DISTINCT FROM p_skill_id
          OR lesson_id IS DISTINCT FROM p_lesson_id OR question_id IS DISTINCT FROM p_question_id
          OR selected_index IS DISTINCT FROM p_selected_index)
    ) THEN
      RAISE EXCEPTION 'Idempotency kaliti boshqa javob uchun ishlatilgan.' USING ERRCODE = '22023';
    END IF;
    SELECT COALESCE(score, 50) INTO v_new_skill_score
    FROM public.learner_skill_scores
    WHERE user_id = p_user_id AND course_id = p_course_id AND skill_id = p_skill_id;

    SELECT COALESCE(ROUND(AVG(score)), 50) INTO v_overall_score
    FROM public.learner_skill_scores
    WHERE user_id = p_user_id AND course_id = p_course_id;

    SELECT COALESCE(xp, 0) INTO v_total_xp
    FROM public.gamification_profiles
    WHERE user_id = p_user_id;

    SELECT explanation INTO v_explanation
    FROM public.questions WHERE id = p_question_id;

    RETURN jsonb_build_object(
      'is_correct', v_existing_is_correct,
      'explanation', COALESCE(v_explanation, 'Javob avval qayd etilgan.'),
      'new_skill_score', COALESCE(v_new_skill_score, 50),
      'overall_score', COALESCE(v_overall_score, 50),
      'xp_awarded', 0,
      'total_xp', v_total_xp,
      'already_processed', true
    );
  END IF;

  -- Authoritative lookup
  SELECT course_id, skill_id, correct_index, explanation, options
  INTO v_question_course, v_question_skill, v_correct_index, v_explanation, v_options
  FROM public.questions
  WHERE id = p_question_id;

  IF v_question_course IS NULL THEN
    SELECT gl.course_id, gl.skill_id,
           COALESCE(elem->>'correct_index', elem->>'correctIndex')::INT,
           elem->>'explanation',
           elem->'options',
           elem
    INTO v_question_course, v_question_skill, v_correct_index, v_explanation, v_options, v_question_json
    FROM public.generated_lessons gl,
         jsonb_array_elements(
           CASE WHEN jsonb_typeof(gl.questions) = 'array' THEN gl.questions ELSE '[]'::jsonb END
         ) AS elem
    WHERE elem->>'id' = p_question_id
    LIMIT 1;
  END IF;

  IF v_question_course IS NULL THEN
    SELECT l.course_id, l.skill_id,
           COALESCE(nested.question_elem->>'correct_index', nested.question_elem->>'correctIndex')::INT,
           nested.question_elem->>'explanation',
           nested.question_elem->'options',
           nested.question_elem
    INTO v_question_course, v_question_skill, v_correct_index, v_explanation, v_options, v_question_json
    FROM public.lessons l,
         jsonb_array_elements(
           CASE WHEN jsonb_typeof(l.steps) = 'array' THEN l.steps ELSE '[]'::jsonb END
         ) AS step_elem,
         LATERAL (
           SELECT COALESCE(step_elem->'interactiveQuestion', step_elem->'interactive_question') AS question_elem
         ) nested
    WHERE jsonb_typeof(nested.question_elem) = 'object'
      AND nested.question_elem->>'id' = p_question_id
    LIMIT 1;
  END IF;

  IF v_question_course IS NULL THEN
    SELECT l.course_id, l.skill_id,
           COALESCE(l.reinforcement_exercise->>'correct_index', l.reinforcement_exercise->>'correctIndex')::INT,
           l.reinforcement_exercise->>'explanation',
           l.reinforcement_exercise->'options',
           l.reinforcement_exercise
    INTO v_question_course, v_question_skill, v_correct_index, v_explanation, v_options, v_question_json
    FROM public.lessons l
    WHERE jsonb_typeof(l.reinforcement_exercise) = 'object'
      AND l.reinforcement_exercise->>'id' = p_question_id
    LIMIT 1;
  END IF;

  v_qtype := COALESCE(v_question_json->>'questionType', v_question_json->>'question_type', 'multiple_choice');
  v_eval_mode := COALESCE(v_question_json->>'evaluationMode', v_question_json->>'evaluation_mode', 'deterministic');

  IF v_question_course IS NULL THEN
    v_is_correct := false;
    v_explanation := 'Savol server bazasida topilmadi. Xavfsizlik yuzasidan noto‘g‘ri deb belgilandi.';
  ELSIF v_question_course <> p_course_id OR v_question_skill <> p_skill_id THEN
    RAISE EXCEPTION 'Savol kurs yoki ko‘nikma kontekstiga mos emas.' USING ERRCODE = '22023';
  ELSIF v_correct_index IS NOT NULL THEN
    IF v_options IS NULL
       OR p_selected_index IS NULL
       OR p_selected_index < 0
       OR p_selected_index >= jsonb_array_length(v_options) THEN
      RAISE EXCEPTION 'Tanlangan javob indeksi noto‘g‘ri.' USING ERRCODE = '22023';
    END IF;
    v_is_correct := (p_selected_index = v_correct_index);
  ELSIF v_qtype IN ('fill_blank', 'text_input') AND jsonb_typeof(COALESCE(v_question_json->'acceptedAnswers', v_question_json->'accepted_answers')) = 'array' THEN
    v_norm_input := bilimyol_private.normalize_answer_text(p_selected_text, p_course_id);
    v_is_correct := v_norm_input <> '' AND EXISTS (
      SELECT 1
      FROM jsonb_array_elements_text(COALESCE(v_question_json->'acceptedAnswers', v_question_json->'accepted_answers')) AS cand(val)
      WHERE bilimyol_private.normalize_answer_text(cand.val, p_course_id) = v_norm_input
    );
  ELSIF v_qtype = 'word_match' AND jsonb_typeof(COALESCE(v_question_json->'matchPairs', v_question_json->'match_pairs')) = 'array' THEN
    BEGIN
      v_parsed_json := p_selected_text::jsonb;
    EXCEPTION WHEN others THEN
      v_parsed_json := '{}'::jsonb;
    END;
    v_is_correct := jsonb_typeof(v_parsed_json) = 'object' AND NOT EXISTS (
      SELECT 1
      FROM jsonb_array_elements(COALESCE(v_question_json->'matchPairs', v_question_json->'match_pairs')) AS pair(elem)
      WHERE COALESCE(v_parsed_json->>(pair.elem->>'id'), '') <> (pair.elem->>'id')
        AND bilimyol_private.normalize_answer_text(v_parsed_json->>(pair.elem->>'id'), p_course_id)
            IS DISTINCT FROM bilimyol_private.normalize_answer_text(pair.elem->>'right', p_course_id)
    );
  ELSIF v_qtype = 'sentence_order' AND jsonb_typeof(COALESCE(v_question_json->'orderedTokens', v_question_json->'ordered_tokens')) = 'array' THEN
    BEGIN
      v_parsed_json := p_selected_text::jsonb;
    EXCEPTION WHEN others THEN
      v_parsed_json := '[]'::jsonb;
    END;
    IF jsonb_typeof(v_parsed_json) = 'array' THEN
      SELECT bilimyol_private.normalize_answer_text(string_agg(val, ' ' ORDER BY ord), p_course_id)
      INTO v_norm_input
      FROM jsonb_array_elements_text(v_parsed_json) WITH ORDINALITY AS t(val, ord);
    ELSE
      v_norm_input := bilimyol_private.normalize_answer_text(p_selected_text, p_course_id);
    END IF;
    v_is_correct := v_norm_input <> '' AND (
      v_norm_input = (
        SELECT bilimyol_private.normalize_answer_text(string_agg(val, ' ' ORDER BY ord), p_course_id)
        FROM jsonb_array_elements_text(COALESCE(v_question_json->'orderedTokens', v_question_json->'ordered_tokens')) WITH ORDINALITY AS t(val, ord)
      )
      OR (
        jsonb_typeof(COALESCE(v_question_json->'acceptedAnswers', v_question_json->'accepted_answers')) = 'array'
        AND EXISTS (
          SELECT 1
          FROM jsonb_array_elements_text(COALESCE(v_question_json->'acceptedAnswers', v_question_json->'accepted_answers')) AS cand(val)
          WHERE bilimyol_private.normalize_answer_text(cand.val, p_course_id) = v_norm_input
        )
      )
    );
  ELSIF v_eval_mode = 'self_assessed' OR v_qtype IN ('speaking_prompt', 'writing_prompt') THEN
    DECLARE
      v_resp_text TEXT;
      v_min_words INT := COALESCE((v_question_json->>'minWords')::INT, (v_question_json->>'min_words')::INT, 0);
      v_word_count INT := 0;
    BEGIN
      BEGIN
        v_parsed_json := p_selected_text::jsonb;
        v_resp_text := COALESCE(v_parsed_json->>'response', p_selected_text, '');
      EXCEPTION WHEN others THEN
        v_resp_text := COALESCE(p_selected_text, '');
      END;
      IF v_min_words > 0 THEN
        SELECT COUNT(*) INTO v_word_count
        FROM regexp_split_to_table(btrim(v_resp_text), '\\s+') AS tok
        WHERE tok ~ '[[:alnum:]]';
        v_is_correct := (v_word_count >= v_min_words);
      ELSE
        v_is_correct := length(btrim(v_resp_text)) >= 3;
      END IF;
    END;
  ELSE
    v_is_correct := false;
    v_explanation := 'Savol server bazasida noto‘g‘ri sozlangan.';
  END IF;

  INSERT INTO public.answer_attempts (
    user_id, course_id, skill_id, lesson_id, question_id,
    selected_index, selected_answer, is_correct, idempotency_key, created_at
  )
  VALUES (
    p_user_id, p_course_id, p_skill_id, p_lesson_id, p_question_id,
    p_selected_index, p_selected_text, v_is_correct, v_eff_idempotency, now()
  );

  SELECT COUNT(*), COUNT(*) FILTER (WHERE is_correct = true)
  INTO v_unique_total, v_unique_correct
  FROM (
    SELECT DISTINCT ON (question_id) question_id, is_correct
    FROM public.answer_attempts
    WHERE user_id = p_user_id AND course_id = p_course_id AND skill_id = p_skill_id
    ORDER BY question_id, created_at DESC, id DESC
  ) latest;

  IF v_unique_total > 0 THEN
    v_new_skill_score := ROUND((v_unique_correct::NUMERIC / v_unique_total::NUMERIC) * 100);
  ELSE
    v_new_skill_score := CASE WHEN v_is_correct THEN 100 ELSE 0 END;
  END IF;

  v_new_skill_score := GREATEST(0, LEAST(100, v_new_skill_score));

  SELECT GREATEST(v_new_skill_score, COALESCE(MAX(after_score), 0))
  INTO v_new_skill_score FROM public.reinforcement_attempts
  WHERE user_id = p_user_id AND course_id = p_course_id AND skill_id = p_skill_id AND is_correct;

  IF v_new_skill_score < 40 THEN
    v_mastery_level := 'needs_remediation';
  ELSIF v_new_skill_score < 60 THEN
    v_mastery_level := 'developing';
  ELSIF v_new_skill_score < 80 THEN
    v_mastery_level := 'proficient';
  ELSE
    v_mastery_level := 'mastered';
  END IF;

  INSERT INTO public.learner_skill_scores (
    user_id, course_id, skill_id, score, mastery_level, attempt_count, last_updated
  )
  VALUES (
    p_user_id, p_course_id, p_skill_id, v_new_skill_score, v_mastery_level, v_unique_total, now()
  )
  ON CONFLICT (user_id, course_id, skill_id) DO UPDATE SET
    score = EXCLUDED.score,
    mastery_level = EXCLUDED.mastery_level,
    attempt_count = EXCLUDED.attempt_count,
    last_updated = now();

  SELECT COALESCE(ROUND(AVG(score)), v_new_skill_score)
  INTO v_overall_score
  FROM public.learner_skill_scores
  WHERE user_id = p_user_id AND course_id = p_course_id;

  IF v_is_correct THEN
    v_award := public.award_xp(2, 'answer_correct_' || p_question_id);
    v_xp_delta := CASE WHEN (v_award->>'awarded')::BOOLEAN THEN 2 ELSE 0 END;
  ELSE
    v_xp_delta := 0;
  END IF;

  INSERT INTO public.gamification_profiles (user_id, xp, streak_days, last_activity_date, updated_at)
  VALUES (p_user_id, 0, 1, v_today, now())
  ON CONFLICT (user_id) DO UPDATE SET
    streak_days = CASE
      WHEN gamification_profiles.last_activity_date = v_today
        THEN GREATEST(gamification_profiles.streak_days, 1)
      WHEN gamification_profiles.last_activity_date = (v_today - INTERVAL '1 day')
        THEN gamification_profiles.streak_days + 1
      ELSE 1
    END,
    last_activity_date = v_today,
    updated_at = now();

  SELECT xp INTO v_total_xp
  FROM public.gamification_profiles
  WHERE user_id = p_user_id;

  INSERT INTO public.daily_learning_stats (
    user_id, activity_date, questions_answered, correct_answers,
    accuracy_percent, xp_earned, overall_score, updated_at
  )
  VALUES (
    p_user_id, v_today, 1,
    (CASE WHEN v_is_correct THEN 1 ELSE 0 END),
    (CASE WHEN v_is_correct THEN 100 ELSE 0 END),
    v_xp_delta, v_overall_score, now()
  )
  ON CONFLICT (user_id, activity_date) DO UPDATE SET
    questions_answered = daily_learning_stats.questions_answered + 1,
    correct_answers = daily_learning_stats.correct_answers + (CASE WHEN v_is_correct THEN 1 ELSE 0 END),
    accuracy_percent = ROUND(((daily_learning_stats.correct_answers + (CASE WHEN v_is_correct THEN 1 ELSE 0 END))::NUMERIC / (daily_learning_stats.questions_answered + 1)::NUMERIC) * 100),
    xp_earned = daily_learning_stats.xp_earned + v_xp_delta,
    overall_score = v_overall_score,
    updated_at = now();

  RETURN jsonb_build_object(
    'is_correct', v_is_correct,
    'explanation', COALESCE(v_explanation, 'To‘g‘ri yechim.'),
    'new_skill_score', v_new_skill_score,
    'overall_score', v_overall_score,
    'xp_awarded', v_xp_delta,
    'total_xp', v_total_xp,
    'total_attempts', v_unique_total,
    'correct_attempts', v_unique_correct,
    'already_processed', false
  );
END;
$$;

-- Include course_turkish_01 in the prerequisite + 80% accuracy completion gate
CREATE OR REPLACE FUNCTION public.complete_lesson(p_lesson_id TEXT, p_course_id TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_course TEXT;
  v_skill TEXT;
  v_questions TEXT[];
  v_question TEXT;
  v_total INT;
  v_correct INT;
  v_award JSONB;
BEGIN
  IF v_uid IS NULL THEN RAISE EXCEPTION 'Autentifikatsiya talab qilinadi.' USING ERRCODE = '42501'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('learning:' || v_uid::TEXT, 0));
  IF p_course_id = 'course_math_01' THEN
    SELECT n.course_id INTO v_course FROM bilimyol_private.math_progression(v_uid) n
    WHERE n.target_lesson_id = p_lesson_id AND n.status = 'completed';
    IF v_course IS NULL THEN
      IF public.can_open_math_lesson(p_lesson_id) THEN
        RAISE EXCEPTION 'Darsni yakunlash uchun ikkala tekshiruvdagi mashqlarni bajaring va ishlangan misolni qayta ko‘ring.' USING ERRCODE = '42501';
      END IF;
      RAISE EXCEPTION 'Avval tayanch mavzularni o‘zlashtiring.' USING ERRCODE = '42501';
    END IF;
  ELSIF p_course_id IN ('course_computer_literacy_01', 'course_physics_01', 'course_turkish_01') THEN
    SELECT lesson.course_id, lesson.skill_id, ARRAY(
      SELECT COALESCE(step->'interactiveQuestion', step->'interactive_question')->>'id'
      FROM jsonb_array_elements(lesson.steps) AS item(step)
      WHERE NULLIF(COALESCE(step->'interactiveQuestion', step->'interactive_question')->>'id', '') IS NOT NULL
    ) INTO v_course, v_skill, v_questions
    FROM public.lessons lesson WHERE lesson.id = p_lesson_id
      AND lesson.course_id = p_course_id AND lesson.is_published AND NOT lesson.is_archived;
    IF v_course IS DISTINCT FROM p_course_id OR COALESCE(cardinality(v_questions), 0) = 0 THEN
      RAISE EXCEPTION 'Dars kursda topilmadi yoki savollari yo‘q.' USING ERRCODE = '22023';
    END IF;
    IF NOT (
      p_course_id = 'course_turkish_01'
      AND p_lesson_id IN ('lesson_tr_a2_01', 'lesson_tr_b1_01', 'lesson_tr_b2_01', 'lesson_tr_c1_01')
      AND EXISTS (
        SELECT 1 FROM public.placement_attempts pa
        WHERE pa.user_id = v_uid AND pa.course_id = 'course_turkish_01'
      )
    ) AND NOT EXISTS (
      SELECT 1 FROM public.roadmap_nodes node
      WHERE node.course_id = v_course AND node.target_lesson_id = p_lesson_id AND node.is_active
        AND NOT EXISTS (
          SELECT 1 FROM jsonb_array_elements_text(COALESCE(node.prerequisites, '[]'::jsonb)) AS required(node_id)
          WHERE NOT EXISTS (
            SELECT 1 FROM public.roadmap_nodes prerequisite
            JOIN public.lesson_progress progress ON progress.lesson_id = prerequisite.target_lesson_id
              AND progress.user_id = v_uid AND progress.course_id = v_course AND progress.status = 'completed'
            WHERE prerequisite.id = required.node_id AND prerequisite.course_id = v_course
          )
        )
    ) THEN RAISE EXCEPTION 'Avval oldingi darslarni yakunlang.' USING ERRCODE = '42501'; END IF;
    IF p_lesson_id = 'lesson_tr_tys_99' THEN
      -- Full 180-min TYS Mock completes once every interactive question has been attempted
      -- (even if objective MCQs were missed so learners see their full 4-section TYS breakdown)
      -- AND every writing/speaking task with minWords has a passing latest attempt.
      IF EXISTS (
        SELECT 1
        FROM unnest(v_questions) AS required(question_id)
        WHERE NOT EXISTS (
          SELECT 1 FROM public.answer_attempts attempt
          WHERE attempt.user_id = v_uid AND attempt.course_id = v_course AND attempt.skill_id = v_skill
            AND attempt.lesson_id = p_lesson_id AND attempt.question_id = required.question_id
        )
      ) THEN
        RAISE EXCEPTION 'TYS mock imtihonini yakunlash uchun barcha savollarga javob bering.' USING ERRCODE = '42501';
      END IF;
      IF EXISTS (
        SELECT 1
        FROM public.lessons lesson,
             jsonb_array_elements(lesson.steps) AS item(step),
             LATERAL (SELECT COALESCE(step->'interactiveQuestion', step->'interactive_question') AS q) nested
        WHERE lesson.id = p_lesson_id
          AND COALESCE((nested.q->>'minWords')::INT, (nested.q->>'min_words')::INT, 0) > 0
          AND NOT COALESCE((
            SELECT attempt.is_correct FROM public.answer_attempts attempt
            WHERE attempt.user_id = v_uid AND attempt.course_id = v_course AND attempt.skill_id = v_skill
              AND attempt.lesson_id = p_lesson_id AND attempt.question_id = nested.q->>'id'
            ORDER BY attempt.created_at DESC, attempt.id DESC LIMIT 1
          ), false)
      ) THEN
        RAISE EXCEPTION 'Yozma topshiriqlarda minimal so‘z talabi (125 / 200 so‘z) bajarilmagan.' USING ERRCODE = '42501';
      END IF;
    ELSE
      SELECT cardinality(v_questions), COUNT(*) FILTER (WHERE latest.is_correct)
        INTO v_total, v_correct
      FROM unnest(v_questions) AS required(question_id)
      LEFT JOIN LATERAL (
        SELECT attempt.is_correct FROM public.answer_attempts attempt
        WHERE attempt.user_id = v_uid AND attempt.course_id = v_course AND attempt.skill_id = v_skill
          AND attempt.lesson_id = p_lesson_id AND attempt.question_id = required.question_id
        ORDER BY attempt.created_at DESC, attempt.id DESC LIMIT 1
      ) latest ON true;
      IF v_total IS NULL OR v_total = 0 OR v_correct < CEIL(v_total * 0.8)::INT THEN
        RAISE EXCEPTION 'Darsni yakunlash uchun kamida 80 foiz savolga to‘g‘ri javob bering.' USING ERRCODE = '42501';
      END IF;
    END IF;
  ELSE
    SELECT l.course_id, l.skill_id, ARRAY(
      SELECT COALESCE(step->'interactiveQuestion', step->'interactive_question')->>'id'
      FROM jsonb_array_elements(l.steps) AS item(step)
      WHERE NULLIF(COALESCE(step->'interactiveQuestion', step->'interactive_question')->>'id', '') IS NOT NULL
    ) INTO v_course, v_skill, v_questions
    FROM public.lessons l WHERE l.id = p_lesson_id AND l.is_published AND NOT l.is_archived;
    IF v_course IS NOT NULL AND COALESCE(cardinality(v_questions), 0) = 0 THEN
      SELECT ARRAY[l.reinforcement_exercise->>'id'] INTO v_questions FROM public.lessons l
      WHERE l.id = p_lesson_id AND NULLIF(l.reinforcement_exercise->>'id', '') IS NOT NULL;
    END IF;
    IF v_course IS NULL THEN
      SELECT course_id, skill_id, ARRAY[questions->0->>'id'] INTO v_course, v_skill, v_questions
      FROM public.generated_lessons WHERE id = p_lesson_id;
    END IF;
    IF v_course IS NULL OR v_course IS DISTINCT FROM p_course_id THEN RAISE EXCEPTION 'Dars kursda topilmadi.' USING ERRCODE = '22023'; END IF;
    IF COALESCE(cardinality(v_questions), 0) = 0 THEN RAISE EXCEPTION 'Darsning baholanadigan savollari topilmadi.' USING ERRCODE = '22023'; END IF;
    FOREACH v_question IN ARRAY v_questions LOOP
      IF v_question IS NULL OR NOT COALESCE((SELECT is_correct FROM public.answer_attempts
        WHERE user_id = v_uid AND course_id = v_course AND skill_id = v_skill
          AND lesson_id = p_lesson_id AND question_id = v_question
        ORDER BY created_at DESC, id DESC LIMIT 1), false) THEN
        RAISE EXCEPTION 'Dars javoblari serverda tasdiqlanmagan.' USING ERRCODE = '42501';
      END IF;
    END LOOP;
  END IF;
  INSERT INTO public.lesson_progress (user_id, lesson_id, course_id, status, progress_percent, completed_at, updated_at)
  VALUES (v_uid, p_lesson_id, v_course, 'completed', 100, now(), now())
  ON CONFLICT (user_id, lesson_id) DO UPDATE SET status = 'completed', progress_percent = 100,
    completed_at = COALESCE(public.lesson_progress.completed_at, now()), updated_at = now();
  v_award := public.award_xp(20, 'lesson_completed_' || p_lesson_id);
  PERFORM public.record_learning_activity();
  RETURN jsonb_build_object('completed', true,
    'xp_awarded', CASE WHEN (v_award->>'awarded')::BOOLEAN THEN 20 ELSE 0 END);
END;
$$;
REVOKE ALL ON FUNCTION public.complete_lesson(TEXT, TEXT) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.complete_lesson(TEXT, TEXT) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';
`;

const buildQualityRpcsSql = () => {
  // Extract only the two updated RPC functions + REVOKE/GRANT + NOTIFY from schemaAndRpcsSql
  const startMarker = '-- Extend server-side answer grading';
  const startIdx = schemaAndRpcsSql.indexOf(startMarker);
  if (startIdx < 0) fail('Could not locate RPC definitions in prepare-turkish.mjs');
  return `-- BilimYo‘l Turkish Quality Hardening — Additive RPC Updates
-- Updates submit_answer_attempt (minWords enforcement on self-assessed writing/speaking)
-- and complete_lesson (full 180-min lesson_tr_tys_99 completion gate).
-- Never modifies already-applied 20261219120000..120300 migrations.

${schemaAndRpcsSql.slice(startIdx)}`;
};

const buildContentV2BatchSql = (partNum, totalParts, slice, isLastPart = false) => `-- BilimYo‘l Turkish Quality Hardening — Content Refresh v2
-- Lesson upsert batch ${partNum}/${totalParts} (${slice.length} lessons)
INSERT INTO public.lessons (
  id, course_id, skill_id, title, title_ru, summary, summary_ru, estimated_minutes,
  steps, reinforcement_exercise, turkish_content, is_published, is_archived
)
VALUES
  ${slice.map(formatLessonRow).join(',\n  ')}
ON CONFLICT (id) DO UPDATE SET
  course_id = EXCLUDED.course_id,
  skill_id = EXCLUDED.skill_id,
  title = EXCLUDED.title,
  title_ru = EXCLUDED.title_ru,
  summary = EXCLUDED.summary,
  summary_ru = EXCLUDED.summary_ru,
  estimated_minutes = EXCLUDED.estimated_minutes,
  steps = EXCLUDED.steps,
  reinforcement_exercise = EXCLUDED.reinforcement_exercise,
  turkish_content = EXCLUDED.turkish_content,
  is_published = true,
  is_archived = false,
  updated_at = now();
${isLastPart ? `
UPDATE public.courses
SET
  description = ${sqlLiteral(courseMeta.description)},
  starter_lesson_id = 'lesson_tr_a1_01'
WHERE id = ${sqlLiteral(courseId)};

INSERT INTO public.questions (
  id, course_id, skill_id, text, context_snippet, options, correct_index,
  difficulty, explanation, formula_latex, audio_sim_text, audio_sim_speaker, is_placement
)
VALUES
  ${placementRowsSql}
ON CONFLICT (id) DO UPDATE SET
  course_id = EXCLUDED.course_id,
  skill_id = EXCLUDED.skill_id,
  text = EXCLUDED.text,
  context_snippet = EXCLUDED.context_snippet,
  options = EXCLUDED.options,
  correct_index = EXCLUDED.correct_index,
  difficulty = EXCLUDED.difficulty,
  explanation = EXCLUDED.explanation,
  audio_sim_text = EXCLUDED.audio_sim_text,
  audio_sim_speaker = EXCLUDED.audio_sim_speaker,
  is_placement = true;

INSERT INTO public.roadmap_nodes (
  id, course_id, skill_id, title, title_ru, description, description_ru,
  prerequisites, required_score, is_reinforcement, target_lesson_id,
  estimated_minutes, order_index, is_active, module_id, module_title,
  can_do_objective, node_kind, is_checkpoint
)
VALUES
  ${roadmapRowsSql}
ON CONFLICT (id) DO UPDATE SET
  course_id = EXCLUDED.course_id,
  skill_id = EXCLUDED.skill_id,
  title = EXCLUDED.title,
  title_ru = EXCLUDED.title_ru,
  description = EXCLUDED.description,
  description_ru = EXCLUDED.description_ru,
  prerequisites = EXCLUDED.prerequisites,
  required_score = EXCLUDED.required_score,
  target_lesson_id = EXCLUDED.target_lesson_id,
  estimated_minutes = EXCLUDED.estimated_minutes,
  order_index = EXCLUDED.order_index,
  is_active = true,
  module_id = EXCLUDED.module_id,
  module_title = EXCLUDED.module_title,
  can_do_objective = EXCLUDED.can_do_objective,
  node_kind = EXCLUDED.node_kind,
  is_checkpoint = EXCLUDED.is_checkpoint;

NOTIFY pgrst, 'reload schema';
` : ''}`;

// Emit ONLY NEW additive migrations (20261219140000_* and 2026121914010N_*); NEVER touch 2026121912*
const migDir = path.join(root, 'supabase', 'migrations');
for (const existing of fs.readdirSync(migDir)) {
  if (/^202612191401\d\d_turkish_content_v2_part\d+\.sql$/.test(existing)) {
    fs.rmSync(path.join(migDir, existing), { force: true });
  }
}

fs.writeFileSync(
  path.join(migDir, '20261219140000_turkish_quality_rpcs.sql'),
  buildQualityRpcsSql(),
  'utf8',
);

// Split lessons dynamically by byte size so every migration stays strictly < 700 KB (target <= 520 KB)
const MAX_BATCH_BYTES = 520 * 1024;
const lessonBatches = [];
let currentBatch = [];
let currentBytes = 0;
for (const lesson of allLessons) {
  const rowBytes = Buffer.byteLength(formatLessonRow(lesson), 'utf8');
  if (currentBatch.length > 0 && currentBytes + rowBytes > MAX_BATCH_BYTES) {
    lessonBatches.push(currentBatch);
    currentBatch = [];
    currentBytes = 0;
  }
  currentBatch.push(lesson);
  currentBytes += rowBytes;
}
if (currentBatch.length > 0) lessonBatches.push(currentBatch);

lessonBatches.forEach((slice, idx) => {
  const partNum = idx + 1;
  const isLast = idx === lessonBatches.length - 1;
  const stamp = `202612191401${String(idx).padStart(2, '0')}`;
  const filename = `${stamp}_turkish_content_v2_part${partNum}.sql`;
  const sql = buildContentV2BatchSql(partNum, lessonBatches.length, slice, isLast);
  if (Buffer.byteLength(sql, 'utf8') >= 700 * 1024) {
    fail(`Generated migration ${filename} exceeds 700 KB (${Buffer.byteLength(sql, 'utf8')} bytes)`);
  }
  fs.writeFileSync(path.join(migDir, filename), sql, 'utf8');
});

console.log(
  `Turk tili tizimi kompilyatsiya qilindi: ${modules.length} modul, ${allLessons.length} ta dars (${allLessons.length - 7} o‘quv + 7 daraja/TYS sinovi), ${flashcardEntries.length} ta flashcard, ${placementQuestions.length} ta diagnostika savoli (jami ${seenQuestionIds.size} ta noyob savol), ${lessonBatches.length} ta v2 SQL batch.`,
);
