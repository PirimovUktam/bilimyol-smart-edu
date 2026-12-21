import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const contentDir = path.join(root, 'content', 'turkish');
const courseId = 'course_turkish_01';

// Level-ordered canonical module list; missing expansion files are skipped so pilot & batches compile cleanly.
const MODULE_FILES = [
  'm01_a1.json',
  'm01b_a1.json',
  'm01c_a1.json',
  'm02_a2.json',
  'm02b_a2.json',
  'm02c_a2.json',
  'm03_b1.json',
  'm03b_b1.json',
  'm03c_b1.json',
  'm03d_b1.json',
  'm04_b2.json',
  'm04b_b2.json',
  'm04c_b2.json',
  'm04d_b2.json',
  'm05_c1.json',
  'm05b_c1.json',
  'm05c_c1.json',
  'm05d_c1.json',
  'm05e_c1.json',
  'm06_c2.json',
  'm06b_c2.json',
  'm06c_c2.json',
  'm06d_c2.json',
  'm06e_c2.json',
  'm07_tys.json',
  'm07b_tys.json',
  'm07c_tys.json',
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
    const sampleResp = raw.sampleResponse || raw.sampleAnswer;
    if (typeof sampleResp !== 'string' || sampleResp.trim().length < 10) {
      fail(`${raw.id}: ${qType} requires sampleResponse (or sampleAnswer)`);
    }
  }

  const resolvedSampleResponse = raw.sampleResponse || raw.sampleAnswer;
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
    ...(resolvedSampleResponse ? { sampleResponse: resolvedSampleResponse } : {}),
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

const modules = MODULE_FILES
  .map((file) => {
    const full = path.join(contentDir, file);
    if (!fs.existsSync(full)) return null;
    return JSON.parse(fs.readFileSync(full, 'utf8'));
  })
  .filter(Boolean);

// Map each CEFR level (A1..C2) to the index of its LAST loaded non-TYS module so checkpoints attach after all modules of that level.
const lastModuleIdxByCefr = new Map();
modules.forEach((m, idx) => {
  if (!m.moduleId.startsWith('tr_tys') && m.cefrLevel && ['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].includes(m.cefrLevel)) {
    lastModuleIdxByCefr.set(m.cefrLevel, idx);
  }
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

function compileTysMock(mock, mod) {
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

  mockSteps.push({
    id: `${mock.id}_s${String(stepNum).padStart(2, '0')}_writing_intro`,
    stepNumber: stepNum++,
    type: 'concept',
    title: '3-bo‘lim · Yazma (Yozish — 2 topshiriq · 60 daqiqa)',
    titleRu: 'Раздел 3 · Yazma (Письмо — 2 задания · 60 минут)',
    content: mock.id === 'lesson_tr_tys_99'
      ? '1-topshiriq: kamida 125 so‘z (10 ball, rasmiy murojaat/dilekçe). 2-topshiriq: kamida 200 so‘z (15 ball, akademik esse). Minimal o‘tish chegarasi: 16 / 25 ball. So‘z soni minimumdan kam bo‘lsa topshiriq qabul qilinmaydi.'
      : '1-topshiriq: kamida 125 so‘z (10 ball, rasmiy murojaat/dilekçe yoki grafik tahlili). 2-topshiriq: kamida 200 so‘z (15 ball, akademik esse). Minimal o‘tish chegarasi: 16 / 25 ball. So‘z soni minimumdan kam bo‘lsa topshiriq qabul qilinmaydi.',
    contentRu: mock.id === 'lesson_tr_tys_99'
      ? 'Задание 1: минимум 125 слов (10 баллов, официальное обращение). Задание 2: минимум 200 слов (15 баллов, академическое эссе). Минимальный порог: 16 / 25 баллов.'
      : 'Задание 1: минимум 125 слов (10 баллов, официальное обращение или анализ графика). Задание 2: минимум 200 слов (15 баллов, академическое эссе). Минимальный порог: 16 / 25 баллов.',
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
}

modules.forEach((mod, modIdx) => {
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
    const vocabAudio = mediaManifest.audio?.[`${rawLesson.dialogueAudioId}_vocab`]?.source;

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

    const listenQ = rawLesson.listeningQuestion
      ? normalizeQuestion(rawLesson.listeningQuestion, {
          lessonSkillId: rawLesson.skillId,
          cefrLevel: rawLesson.cefrLevel,
          overrideSkillDomain: 'listening',
        })
      : null;
    const readingQ = normalizeQuestion(rawLesson.reading.question, { lessonSkillId: rawLesson.skillId, cefrLevel: rawLesson.cefrLevel });
    const readingFollowUps = Array.isArray(rawLesson.reading.followUpQuestions)
      ? rawLesson.reading.followUpQuestions.map((fq) =>
          normalizeQuestion(fq, {
            lessonSkillId: rawLesson.skillId,
            cefrLevel: rawLesson.cefrLevel,
            overrideSkillDomain: 'reading',
          }),
        )
      : [];
    const writingQ = normalizeQuestion(rawLesson.writing.question, { lessonSkillId: rawLesson.skillId, cefrLevel: rawLesson.cefrLevel });
    const writingFreeQ = rawLesson.writing.freePrompt
      ? normalizeQuestion(rawLesson.writing.freePrompt, {
          lessonSkillId: rawLesson.skillId,
          cefrLevel: rawLesson.cefrLevel,
          overrideSkillDomain: 'writing',
        })
      : null;
    const trapQ = normalizeQuestion(rawLesson.uzbekTrap.question, { lessonSkillId: rawLesson.skillId, cefrLevel: rawLesson.cefrLevel });
    const masteryQs = rawLesson.masteryQuestions.map((mq) =>
      normalizeQuestion(mq, { lessonSkillId: rawLesson.skillId, cefrLevel: rawLesson.cefrLevel }),
    );
    const reinfQ = normalizeQuestion(rawLesson.reinforcement, { lessonSkillId: rawLesson.skillId, cefrLevel: rawLesson.cefrLevel });

    const hasExpansionExtras = Boolean(
      listenQ || readingFollowUps.length > 0 || writingFreeQ || (Array.isArray(rawLesson.vocabBank) && rawLesson.vocabBank.length > 0),
    );

    const steps = [];
    const pushStep = (stepObj) => {
      const { id, ...rest } = stepObj;
      steps.push({ id, stepNumber: steps.length + 1, ...rest });
    };

    pushStep({
      id: `${rawLesson.id}_s01_see`,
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
    });

    pushStep({
      id: `${rawLesson.id}_s02_listen`,
      type: 'audio_simulation',
      title: '2. LISTEN · Jonli turkcha dialog va talaffuz',
      titleRu: '2. LISTEN · Живой турецкий диалог и произношение',
      subtitle: 'Tabiiy tezlikda tinglang va har bir qatorni solishtiring',
      subtitleRu: 'Слушайте в естественном темпе и сверяйте перевод',
      content: dialogueGlossUz,
      contentRu: dialogueGlossRu,
      media: dialogueAudio,
    });

    if (listenQ) {
      pushStep({
        id: `${rawLesson.id}_s02b_listen_check`,
        type: 'interactive_question',
        title: '2b. LISTEN · Tinglab tushunish tekshiruvi',
        titleRu: '2b. LISTEN · Проверка аудирования',
        content: 'Yuqoridagi dialog mazmuniga tayangan holda savolga javob bering.',
        contentRu: 'Ответьте на вопрос по содержанию прослушанного диалога.',
        interactiveQuestion: listenQ,
      });
    }

    pushStep({
      id: `${rawLesson.id}_s03_carousel`,
      type: 'concept',
      title: '3. UNDERSTAND · Rangli karusel kartalari',
      titleRu: '3. UNDERSTAND · Интерактивная карусель',
      subtitle: 'Lug‘at, 15 soniyalik qoida, O‘zbekcha qiyos va Yalancı Eş Değer',
      subtitleRu: 'Словарь, правило за 15 секунд и сравнение с узбекским',
      content: 'Kartochkalarni surib yoki tugmalar bilan o‘tib, har bir qoida va xato tuzoqlarini ko‘rib chiqing.',
      contentRu: 'Пролистайте карточки, чтобы разобрать слова, правила и ловушки переноса.',
      turkishCarousel: rawLesson.carousel,
    });

    pushStep({
      id: `${rawLesson.id}_s04_grammar_lab`,
      type: 'visual_example',
      title: '4. UNDERSTAND · Qo‘shimchalar vizualizatori',
      titleRu: '4. UNDERSTAND · Визуализатор аффиксов',
      subtitle: 'O‘zak + qo‘shimchalar zanjirini qadamma-qadam yig‘ing',
      subtitleRu: 'Соберите цепочку аффиксов шаг за шагом',
      content: 'Har bir qo‘shimchani bosib unlilar uyg‘unligi va ma’no o‘zgarishini jonli kuzating, so‘ng kichik mashqni bajaring.',
      contentRu: 'Нажимайте на аффиксы, чтобы наблюдать гармонию гласных, затем выполните мини-проверку.',
      turkishGrammarLab: rawLesson.grammarLab,
    });

    pushStep({
      id: `${rawLesson.id}_s05_speak`,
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
    });

    pushStep({
      id: `${rawLesson.id}_s06_read`,
      type: 'interactive_question',
      title: `6. READ · ${rawLesson.reading.title}`,
      titleRu: `6. READ · ${rawLesson.reading.titleRu || rawLesson.reading.title}`,
      content: rawLesson.reading.passageTr,
      contentRu: rawLesson.reading.passageTr,
      interactiveQuestion: readingQ,
    });

    readingFollowUps.forEach((fq, idx) => {
      const label = idx === 0 ? '6b' : `6${String.fromCharCode(98 + idx)}`;
      pushStep({
        id: `${rawLesson.id}_s0${label}_read`,
        type: 'interactive_question',
        title: `${label}. READ · ${rawLesson.reading.title} (${idx + 2}/${readingFollowUps.length + 1})`,
        titleRu: `${label}. READ · ${rawLesson.reading.titleRu || rawLesson.reading.title} (${idx + 2}/${readingFollowUps.length + 1})`,
        content: rawLesson.reading.passageTr,
        contentRu: rawLesson.reading.passageTr,
        interactiveQuestion: fq,
      });
    });

    pushStep({
      id: `${rawLesson.id}_s07_write`,
      type: 'interactive_question',
      title: '7. WRITE · Faol turkcha yozish mashqi',
      titleRu: '7. WRITE · Активная письменная практика',
      content: 'Turkcha harflar (ç, ğ, ı, İ, ö, ş, ü) va so‘z tartibiga e’tibor berib javob tuzing.',
      contentRu: 'Обратите внимание на турецкие буквы (ç, ğ, ı, İ, ö, ş, ü) и порядок слов.',
      interactiveQuestion: writingQ,
    });

    if (writingFreeQ) {
      pushStep({
        id: `${rawLesson.id}_s07b_write_free`,
        type: 'interactive_question',
        title: '7b. WRITE · Mustaqil turkcha yozuv',
        titleRu: '7b. WRITE · Самостоятельное письмо на турецком',
        content: 'Kamida talab qilingan so‘z sonida bog‘liq turkcha matn yozing va rubrika bo‘yicha tekshiring.',
        contentRu: 'Напишите связный текст на турецком не короче требуемого объёма и проверьте себя по рубрике.',
        interactiveQuestion: writingFreeQ,
      });
    }

    pushStep({
      id: `${rawLesson.id}_s08_practice`,
      type: 'interactive_question',
      title: '8. PRACTICE · O‘zbekcha L1 xatolarini tuzatish',
      titleRu: '8. PRACTICE · Работа с типичными ошибками переноса',
      content: 'O‘zbek tilidan ko‘chadigan tipik xato yoki yalancı eş değer tuzog‘ini aniqlang.',
      contentRu: 'Найдите и исправьте типичную ошибку переноса или ложного друга переводчика.',
      interactiveQuestion: trapQ,
    });

    pushStep({
      id: `${rawLesson.id}_s09_remember`,
      type: 'flashcard',
      title: '9. REMEMBER · Vizual va audio flashcardlar (SRS)',
      titleRu: '9. REMEMBER · Визуальные и аудио-карточки (SRS)',
      content: 'Har bir so‘zni eshiting, tarjimasini tekshiring va «Eslab qoldim» yoki «Yana mashq qilaman» bilan SRS jadvaliga kiriting.',
      contentRu: 'Прослушайте слова, проверьте значения и отметьте в системе интервального повторения.',
      flashcards,
    });

    if (Array.isArray(rawLesson.vocabBank) && rawLesson.vocabBank.length > 0) {
      pushStep({
        id: `${rawLesson.id}_s09b_vocab_bank`,
        type: 'concept',
        title: `9b. Lug‘at banki (${rawLesson.vocabBank.length} ta birlik)`,
        titleRu: `9b. Словарный банк (${rawLesson.vocabBank.length} единиц)`,
        subtitle: 'Mavzular bo‘yicha qidirish, misol gaplar va umumiy talaffuz audiosi',
        subtitleRu: 'Поиск по темам, примеры предложений и общее аудио произношения',
        content: 'Darsdagi barcha maqsadli so‘z va iboralarni qidiring, o‘zbekcha/ruscha ma’nolari va misol gaplarini ko‘ring.',
        contentRu: 'Ищите целевые слова и выражения урока, изучайте переводы и примеры употребления.',
        turkishVocabBank: {
          ...(vocabAudio ? { audioSrc: vocabAudio } : {}),
          items: rawLesson.vocabBank,
        },
      });
    }

    masteryQs.forEach((mq, idx) => {
      const displayNum = hasExpansionExtras ? steps.length + 1 : 10 + idx;
      pushStep({
        id: `${rawLesson.id}_s${10 + idx}_master`,
        type: 'interactive_question',
        title: `${displayNum}. MASTER · Yakuniy tekshiruv (${idx + 1}/${masteryQs.length})`,
        titleRu: `${displayNum}. MASTER · Итоговая проверка (${idx + 1}/${masteryQs.length})`,
        content: 'Dars davomida o‘rgangan muloqot, lug‘at va grammatikani mustaqil qo‘llang.',
        contentRu: 'Примените изученные диалоги, лексику и грамматику самостоятельно.',
        interactiveQuestion: mq,
      });
    });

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

  // Attach TYS full mocks after tr_tys (mock#1) or any expansion TYS module declaring mockFile (mock#2, mock#3)
  if (mod.moduleId === 'tr_tys') {
    compileTysMock(tysMockRaw, mod);
    return;
  }
  if (mod.mockFile) {
    const extraMockPath = path.join(contentDir, mod.mockFile);
    if (!fs.existsSync(extraMockPath)) {
      fail(`Module ${mod.moduleId} references missing mockFile: ${extraMockPath}`);
    }
    const extraMockRaw = JSON.parse(fs.readFileSync(extraMockPath, 'utf8'));
    compileTysMock(extraMockRaw, mod);
    return;
  }

  // Attach CEFR level exit checkpoint ONLY after the LAST loaded module of that CEFR level
  if (lastModuleIdxByCefr.get(mod.cefrLevel) !== modIdx) {
    return;
  }

  const checkpoint = (assessmentsRaw.moduleCheckpoints ?? []).find(
    (c) => c.cefrLevel === mod.cefrLevel || c.moduleId === mod.moduleId,
  );
  if (!checkpoint) fail(`Missing checkpoint for CEFR level ${mod.cefrLevel} (module ${mod.moduleId})`);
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
    moduleId: checkpoint.moduleId,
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
      moduleId: checkpoint.moduleId,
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
    moduleId: checkpoint.moduleId,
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
});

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

// Code-split Web chunks by CEFR level & module (keeps initial Roadmap load lightweight even at 189 lessons)
const chunksDir = path.join(contentDir, 'chunks');
fs.rmSync(chunksDir, { recursive: true, force: true });
fs.mkdirSync(chunksDir, { recursive: true });

const resolveChunkId = (lesson) => {
  if (lesson.turkishContent?.tysExam) return lesson.id.replace(/^lesson_/, '');
  if (lesson.id.endsWith('_99')) return `cp_${String(lesson.cefrLevel || 'a1').toLowerCase()}`;
  return lesson.moduleId || lesson.turkishContent?.moduleId || 'tr_misc';
};

const chunksById = new Map();
const lessonToChunk = {};
const skillFirstLesson = {};
const questionToChunk = {};

for (const lesson of allLessons) {
  const chunkId = resolveChunkId(lesson);
  lessonToChunk[lesson.id] = chunkId;
  if (!skillFirstLesson[lesson.skillId]) {
    skillFirstLesson[lesson.skillId] = lesson.id;
  }
  if (!chunksById.has(chunkId)) {
    chunksById.set(chunkId, {
      chunkId,
      moduleId: lesson.moduleId || lesson.turkishContent?.moduleId || chunkId,
      cefrLevel: lesson.cefrLevel || lesson.turkishContent?.cefrLevel || 'A1',
      lessons: [],
    });
  }
  chunksById.get(chunkId).lessons.push(lesson);

  for (const step of lesson.steps ?? []) {
    if (step.interactiveQuestion?.id) {
      questionToChunk[step.interactiveQuestion.id] = chunkId;
    }
  }
  if (lesson.reinforcementExercise?.id) {
    questionToChunk[lesson.reinforcementExercise.id] = chunkId;
  }
}

for (const [chunkId, chunkPayload] of chunksById.entries()) {
  fs.writeFileSync(
    path.join(chunksDir, `module_${chunkId}.json`),
    `${JSON.stringify(chunkPayload)}\n`,
    'utf8',
  );
}

const flashcardsByLevel = new Map(['A1', 'A2', 'B1', 'B2', 'C1', 'C2'].map((lvl) => [lvl, []]));
for (const entry of flashcardEntries) {
  const lvl = flashcardsByLevel.has(entry.cefrLevel) ? entry.cefrLevel : 'A1';
  flashcardsByLevel.get(lvl).push(entry);
}
for (const [lvl, entries] of flashcardsByLevel.entries()) {
  fs.writeFileSync(
    path.join(chunksDir, `flashcards_${lvl}.json`),
    `${JSON.stringify(entries)}\n`,
    'utf8',
  );
}

fs.writeFileSync(
  path.join(contentDir, 'roadmap-index.json'),
  `${JSON.stringify({ roadmap: roadmapNodes, lessonToChunk, skillFirstLesson })}\n`,
  'utf8',
);
fs.writeFileSync(
  path.join(contentDir, 'question-index.json'),
  `${JSON.stringify(questionToChunk)}\n`,
  'utf8',
);

// Flutter generated payload split into <= 2.5 MB part files (zero provenance)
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

const mobileDatasourcesDir = path.join(root, 'mobile', 'lib', 'data', 'datasources');
for (const existing of fs.readdirSync(mobileDatasourcesDir)) {
  if (/^turkish_curriculum_part\d+\.g\.dart$/.test(existing)) {
    fs.rmSync(path.join(mobileDatasourcesDir, existing), { force: true });
  }
}

const MAX_DART_PART_CHARS = 2_500_000;
const dartParts = [];
let cursor = 0;
while (cursor < mobilePayload.length) {
  let end = Math.min(cursor + MAX_DART_PART_CHARS, mobilePayload.length);
  // Never end a raw triple-quoted Dart literal on a single quote or split a surrogate pair
  while (end > cursor + 1 && (mobilePayload[end - 1] === "'" || (mobilePayload.charCodeAt(end - 1) >= 0xd800 && mobilePayload.charCodeAt(end - 1) <= 0xdbff))) {
    end -= 1;
  }
  dartParts.push(mobilePayload.slice(cursor, end));
  cursor = end;
}

dartParts.forEach((chunk, idx) => {
  const num = idx + 1;
  fs.writeFileSync(
    path.join(mobileDatasourcesDir, `turkish_curriculum_part${num}.g.dart`),
    `// Generated by scripts/prepare-turkish.mjs (part ${num}/${dartParts.length}). Do not edit manually.\nconst String turkishCurriculumJsonPart${num} = r'''${chunk}''';\n`,
    'utf8',
  );
});

const barrelLines = [
  '// Generated by scripts/prepare-turkish.mjs. Do not edit manually.',
  ...dartParts.map((_, idx) => `import 'turkish_curriculum_part${idx + 1}.g.dart';`),
  '',
  'final String turkishCurriculumJson = <String>[',
  ...dartParts.map((_, idx) => `  turkishCurriculumJsonPart${idx + 1},`),
  '].join();',
  '',
];
fs.writeFileSync(
  path.join(mobileDatasourcesDir, 'turkish_curriculum.g.dart'),
  barrelLines.join('\n'),
  'utf8',
);

// Additive, idempotent PostgreSQL migrations (split cleanly into <600KB parts)
const formatLessonRow = (l) =>
  `(${sqlLiteral(l.id)}, ${sqlLiteral(courseId)}, ${sqlLiteral(l.skillId)}, ${sqlLiteral(l.title)}, ${sqlLiteral(l.titleRu ?? null)}, ${sqlLiteral(l.summary)}, ${sqlLiteral(l.summaryRu ?? null)}, ${l.estimatedMinutes}, ${sqlJsonb(l.steps)}, ${sqlJsonb(l.reinforcementExercise)}, ${l.turkishContent ? sqlJsonb(l.turkishContent) : 'NULL'}, true, false)`;

const isCheckpointOrMockId = (lessonId) => lessonId.endsWith('_99') || lessonId.includes('tys_mock');

const roadmapRowsSql = roadmapNodes.map(
  (n) =>
    `(${sqlLiteral(n.id)}, ${sqlLiteral(courseId)}, ${sqlLiteral(n.skillId)}, ${sqlLiteral(n.title)}, ${sqlLiteral(n.titleRu ?? null)}, ${sqlLiteral(n.description)}, ${sqlLiteral(n.descriptionRu ?? null)}, ${sqlJsonb(n.prerequisites)}, ${n.requiredScore}, false, ${sqlLiteral(n.targetLessonId)}, ${n.estimatedMinutes}, ${n.order}, true, ${sqlLiteral(n.moduleId ?? null)}, ${sqlLiteral(n.moduleTitle ?? null)}, ${sqlLiteral(n.canDoObjective ?? null)}, ${sqlLiteral(isCheckpointOrMockId(n.targetLessonId) ? 'checkpoint' : 'lesson')}, ${isCheckpointOrMockId(n.targetLessonId) ? 'true' : 'false'})`,
).join(',\n  ');

const placementRowsSql = placementQuestions.map(
  (q) =>
    `(${sqlLiteral(q.id)}, ${sqlLiteral(courseId)}, ${sqlLiteral(q.skillId)}, ${sqlLiteral(q.text)}, ${sqlLiteral(q.contextSnippet ?? null)}, ${sqlJsonb(q.options)}, ${q.correctIndex ?? 0}, ${sqlLiteral(q.difficulty)}, ${sqlLiteral(q.explanation)}, NULL, ${sqlLiteral(q.media?.transcript ?? null)}, ${sqlLiteral(q.media ? 'Emel & Ahmet' : null)}, true)`,
).join(',\n  ');

const buildExpansionRpcsSql = () => `-- BilimYo‘l Turkish Curriculum Expansion — Additive RPC Update
-- Generalizes TYS Mock completion gate to any lesson where turkish_content ? 'tysExam'
-- and adds lesson_tr_c2_01 to Turkish placement bypass.
-- Frozen migrations (2026121912*, 20261219140000*, 202612191401*) are never modified.

CREATE OR REPLACE FUNCTION public.complete_lesson(p_lesson_id TEXT, p_course_id TEXT)
RETURNS JSONB LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_course TEXT;
  v_skill TEXT;
  v_questions TEXT[];
  v_is_tys_mock BOOLEAN := false;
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
    ), COALESCE((lesson.turkish_content ? 'tysExam'), false)
    INTO v_course, v_skill, v_questions, v_is_tys_mock
    FROM public.lessons lesson WHERE lesson.id = p_lesson_id
      AND lesson.course_id = p_course_id AND lesson.is_published AND NOT lesson.is_archived;
    IF v_course IS DISTINCT FROM p_course_id OR COALESCE(cardinality(v_questions), 0) = 0 THEN
      RAISE EXCEPTION 'Dars kursda topilmadi yoki savollari yo‘q.' USING ERRCODE = '22023';
    END IF;
    IF NOT (
      p_course_id = 'course_turkish_01'
      AND p_lesson_id IN ('lesson_tr_a2_01', 'lesson_tr_b1_01', 'lesson_tr_b2_01', 'lesson_tr_c1_01', 'lesson_tr_c2_01')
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
    IF v_is_tys_mock THEN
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

const buildExpansionBatchSql = (partNum, totalParts, slice, isLastPart = false) => `-- BilimYo‘l Turkish Curriculum Expansion — Idempotent Content Upsert
-- Batch ${partNum}/${totalParts} (${slice.length} new/updated lessons)
${slice.length > 0 ? `INSERT INTO public.lessons (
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
  updated_at = now();` : '-- No changed lesson rows in this metadata-only batch.'}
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

// Compute changed/new lessons vs frozen Production baseline 47692bb
let baselineLessonsById = new Map();
try {
  const baselineJson = execFileSync('git', ['show', '47692bb:content/turkish/published.json'], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
  });
  const baselinePublished = JSON.parse(baselineJson);
  for (const bl of baselinePublished.lessons ?? []) {
    baselineLessonsById.set(bl.id, JSON.stringify(bl));
  }
} catch {
  baselineLessonsById = new Map();
}

const changedOrNewLessons = allLessons.filter(
  (l) => baselineLessonsById.get(l.id) !== JSON.stringify(l),
);

// Emit ONLY NEW expansion migrations (20261220100000_* and 2026122010MMSS_turkish_expansion_partN.sql).
// NEVER touch already-applied 2026121912*, 20261219140000*, or 202612191401* migrations!
const migDir = path.join(root, 'supabase', 'migrations');
for (const existing of fs.readdirSync(migDir)) {
  if (/^2026122010\d{4}_turkish_expansion_part\d+\.sql$/.test(existing)) {
    fs.rmSync(path.join(migDir, existing), { force: true });
  }
}

fs.writeFileSync(
  path.join(migDir, '20261220100000_turkish_expansion_rpcs.sql'),
  buildExpansionRpcsSql(),
  'utf8',
);

// Split new/changed lessons dynamically by byte size so every migration stays strictly < 700 KB (target <= 520 KB)
const MAX_BATCH_BYTES = 520 * 1024;
const lessonBatches = [];
let currentBatch = [];
let currentBytes = 0;
for (const lesson of changedOrNewLessons) {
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

// Keep roadmap + placement metadata in a dedicated final batch if appending it to the last lesson batch would approach 700 KB
if (lessonBatches.length > 0) {
  const probeLastSql = buildExpansionBatchSql(
    lessonBatches.length,
    lessonBatches.length,
    lessonBatches[lessonBatches.length - 1],
    true,
  );
  if (Buffer.byteLength(probeLastSql, 'utf8') >= 650 * 1024) {
    lessonBatches.push([]);
  }
}

// Always emit at least 1 metadata/roadmap sync batch when there are new/changed lessons or roadmap/placement changes
if (lessonBatches.length > 0) {
  lessonBatches.forEach((slice, idx) => {
    const partNum = idx + 1;
    const isLast = idx === lessonBatches.length - 1;
    const mm = String(1 + Math.floor(idx / 60)).padStart(2, '0');
    const ss = String(idx % 60).padStart(2, '0');
    const stamp = `2026122010${mm}${ss}`;
    const filename = `${stamp}_turkish_expansion_part${partNum}.sql`;
    const sql = buildExpansionBatchSql(partNum, lessonBatches.length, slice, isLast);
    if (Buffer.byteLength(sql, 'utf8') >= 700 * 1024) {
      fail(`Generated migration ${filename} exceeds 700 KB (${Buffer.byteLength(sql, 'utf8')} bytes)`);
    }
    fs.writeFileSync(path.join(migDir, filename), sql, 'utf8');
  });
}

const assessmentCount = allLessons.filter((l) => isCheckpointOrMockId(l.id)).length;
console.log(
  `Turk tili tizimi kompilyatsiya qilindi: ${modules.length} modul, ${allLessons.length} ta dars (${allLessons.length - assessmentCount} o‘quv + ${assessmentCount} daraja/TYS sinovi), ${flashcardEntries.length} ta flashcard, ${placementQuestions.length} ta diagnostika savoli (jami ${seenQuestionIds.size} ta noyob savol), ${dartParts.length} ta Dart part, ${lessonBatches.length} ta expansion SQL batch (${changedOrNewLessons.length} ta yangi/yangilangan dars).`,
);
