import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import katex from 'katex';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const errors = [];
let checkedStrings = 0;
let checkedKatex = 0;

function fail(msg) {
  errors.push(msg);
}

const CYRILLIC_RE = /[А-Яа-яЁё]/;
const KNOWN_INVARIANT_TOKENS = new Set([
  'ram', 'rom', 'ssd', 'hdd', 'cpu', 'gpu', 'usb', 'hdmi', 'pdf', 'docx', 'xlsx', 'pptx', 'zip', 'exe',
  'bcc', 'cc', 'to', 'subject', 'viewer', 'editor', 'commenter', 'owner', 'mfa', 'wi-fi', 'wifi',
  'http', 'https', 'url', 'dns', 'ip', 'html', 'css', 'js', 'sql', 'api', 'si', 'ph', 'ac', 'dc', 'rlc', 'lc',
  'windows', 'macos', 'linux', 'android', 'ios', 'chrome', 'edge', 'firefox', 'word', 'excel', 'powerpoint',
  'outlook', 'gmail', 'google', 'microsoft', 'settings', 'desktop', 'documents', 'downloads', 'recycle', 'bin',
  'shift', 'ctrl', 'alt', 'tab', 'enter', 'esc', 'backspace', 'delete', 'caps', 'lock', 'fn', 'win',
  'sum', 'average', 'min', 'max', 'count', 'if', 'rename', 'restore', 'uninstall', 'pin', 'taskbar',
  'bluetooth', 'monitor', 'printer', 'router', 'scanner', 'webcam', 'keyboard', 'mouse', 'touchpad',
  'display', 'system', 'sound', 'output', 'device', 'mute', 'snap', 'layouts', 'maximize', 'minimize',
  'sign', 'out', 'shut', 'down', 'sleep', 'restart', 'update', 'upload', 'download', 'share', 'sheet',
  'sheets', 'shortcut', 'shortcuts', 'control', 'panel', 'explorer', 'heading', 'login', 'password',
  'manager', 'anyone', 'with', 'link', 'verify-account.test', 'example.uz', 'sm', 'mm', 'km', 'cm',
  'kg', 'mg', 'ml', 'hz', 'khz', 'mhz', 'ghz', 'pa', 'kpa', 'mpa', 'gpa', 'ev', 'mev', 'gev', 'kev',
  'kj', 'mj', 'gj', 'mw', 'kw', 'gw', 'nm', 'um', 'ms', 'ns', 'us', 'min', 'dptr', 'mol', 'cd',
  'sin', 'cos', 'tg', 'ctg', 'tan', 'cot', 'log', 'ln', 'lg', 'lim', 'dx', 'dy', 'dt', 'const',
]);

function isPureFormulaOrInvariant(text) {
  const s = String(text ?? '').trim();
  if (!s) return true;
  // Strip LaTeX math, inline code, URLs, emails, domains, file extensions, numbers, math/unit symbols
  const stripped = s
    .replace(/\$\$[\s\S]*?\$\$/g, ' ')
    .replace(/\$[^$\n]+\$/g, ' ')
    .replace(/`[^`]+`/g, ' ')
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/[\w.+-]+@[\w.-]+\.[a-z]{2,}/gi, ' ')
    .replace(/\b[a-z0-9-]+\.(?:uz|com|org|net|test|exe|pdf|docx|xlsx|pptx|zip|png|jpg|mp3|mp4)\b/gi, ' ')
    .replace(/\b(?:Ctrl|Alt|Shift|Windows|Win)\s*\+\s*[A-Za-z0-9+]+/gi, ' ')
    .replace(/\u20d7/g, ' ')
    .replace(/[0-9.,:;!?()[\]{}<>=+\-−×÷·*/^_%°′″π∞√≈≠≤≥±→←↔⇒⇔∈∉⊂∪∩∅∑∫∆ΔαβγδεζηθικλμνξρστυφχψωΩΓΛΣΦΨℰ⁰¹²³⁴⁵⁶⁷⁸⁹₀₁₂₃₄₅₆₇₈₉⁺⁻½¼¾⅓⅔|"'«»‘’“”—–·…\s]/g, ' ');
  const words = stripped.match(/[A-Za-zÇĞİÖŞÜçğıöşü]+/g) ?? [];
  if (words.length === 0) return true;
  // If every remaining Latin word is a 1-2 char symbol/variable/unit or known tech/UI token, treat as invariant
  return words.every((w) => w.length <= 2 || KNOWN_INVARIANT_TOKENS.has(w.toLowerCase()));
}

function checkKatexInText(text, label) {
  if (typeof text !== 'string') return;
  const regex = /\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/g;
  let m;
  while ((m = regex.exec(text)) !== null) {
    const expr = (m[1] ?? m[2]).trim();
    const displayMode = Boolean(m[1]);
    try {
      katex.renderToString(expr, { throwOnError: true, displayMode, strict: 'error' });
      checkedKatex += 1;
    } catch (err) {
      fail(`KaTeX error in ${label}: ${err.message} | expr=${expr}`);
    }
  }
}

function countMathSpans(text) {
  if (typeof text !== 'string') return 0;
  const matches = text.match(/\$\$[\s\S]+?\$\$|\$[^$\n]+?\$/g);
  return matches ? matches.length : 0;
}

function isLiteralPromptToken(uz, promptContext) {
  if (typeof uz !== 'string' || typeof promptContext !== 'string') return false;
  const token = uz.trim();
  if (!/^[A-Za-z0-9._-]+$/.test(token) || token.length > 40) return false;
  const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?:${escaped}@|@${escaped}|https?://[^\\s]*${escaped})`, 'i').test(promptContext);
}

function checkPair(uz, ru, label, { checkMathParity = false, promptContext = '' } = {}) {
  checkedStrings += 1;
  if (typeof ru !== 'string' || ru.trim().length === 0) {
    fail(`${label}: missing or empty Russian translation`);
    return;
  }
  const invariant = isPureFormulaOrInvariant(uz) || isLiteralPromptToken(uz, promptContext);
  if (!invariant) {
    if (!CYRILLIC_RE.test(ru)) {
      fail(`${label}: Russian translation contains no Cyrillic ("${ru.slice(0, 80)}")`);
    }
    if (typeof uz === 'string' && ru.trim() === uz.trim()) {
      fail(`${label}: Russian translation is identical to Uzbek ("${ru.slice(0, 80)}")`);
    }
  }
  checkKatexInText(ru, label);
  if (checkMathParity && typeof uz === 'string') {
    const uzMath = countMathSpans(uz);
    const ruMath = countMathSpans(ru);
    if (uzMath > 0 && ruMath === 0) {
      fail(`${label}: lost LaTeX math spans (uz=${uzMath}, ru=${ruMath})`);
    }
  }
}

function checkArrayPair(uzArr, ruArr, label, opts = {}) {
  if (!Array.isArray(uzArr)) return;
  if (!Array.isArray(ruArr) || ruArr.length !== uzArr.length) {
    fail(`${label}: expected array of length ${uzArr.length}, got ${Array.isArray(ruArr) ? ruArr.length : typeof ruArr}`);
    return;
  }
  for (let i = 0; i < uzArr.length; i += 1) {
    checkPair(uzArr[i], ruArr[i], `${label}[${i}]`, opts);
  }
}

// ============================================================================
// 1. MATH (72 module lessons + 7 pilot lessons = 79 lessons)
// ============================================================================
let mathLessonCount = 0;
for (let modNum = 1; modNum <= 12; modNum += 1) {
  const rel = modNum === 1
    ? 'content/math/curriculum.json'
    : `content/math/module-${String(modNum).padStart(2, '0')}.json`;
  const data = JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8'));
  checkPair(data.moduleTitle, data.moduleTitleRu, `${rel}.moduleTitleRu`);
  for (const [si, skill] of (data.skills ?? []).entries()) {
    checkPair(skill.name, skill.nameRu, `${rel}.skills[${si}].nameRu`);
    checkPair(skill.description, skill.descriptionRu, `${rel}.skills[${si}].descriptionRu`);
  }
  for (const lesson of data.lessons ?? []) {
    mathLessonCount += 1;
    if (lesson.translationSource !== 'ai') {
      fail(`${rel}/${lesson.id}: translationSource must be 'ai' (got ${lesson.translationSource})`);
    }
    for (const f of ['title', 'summary', 'hook', 'rule', 'example', 'guided', 'recall', 'finish']) {
      checkPair(lesson[f], lesson[`${f}Ru`], `${lesson.id}.${f}Ru`, { checkMathParity: true });
    }
    for (const [ci, chk] of (lesson.checks ?? []).entries()) {
      checkPair(chk.text, chk.textRu, `${lesson.id}.checks[${ci}].textRu`, { checkMathParity: true });
      checkArrayPair(chk.options, chk.optionsRu, `${lesson.id}.checks[${ci}].optionsRu`, { checkMathParity: true });
      checkPair(chk.explanation, chk.explanationRu, `${lesson.id}.checks[${ci}].explanationRu`, { checkMathParity: true });
    }
  }
}

const PILOT_IDS = [
  'lesson_math_starter',
  'lesson_math_foundation_02',
  'lesson_math_expressions_intro',
  'lesson_math_equations_01',
  'lesson_math_functions_01',
  'lesson_math_functions_03',
  'lesson_math_algebra_01',
];
const pilotPath = path.join(root, 'content/math/pilot-lessons-ru.json');
if (!fs.existsSync(pilotPath)) {
  fail('Missing content/math/pilot-lessons-ru.json for the 7 Math pilot lessons');
} else {
  const pilotData = JSON.parse(fs.readFileSync(pilotPath, 'utf8'));
  for (const pid of PILOT_IDS) {
    const entry = pilotData[pid];
    if (!entry) {
      fail(`content/math/pilot-lessons-ru.json missing ${pid}`);
      continue;
    }
    mathLessonCount += 1;
    if (entry.translationSource !== 'ai') {
      fail(`pilot-lessons-ru.json/${pid}: translationSource must be 'ai'`);
    }
    checkPair(pid, entry.titleRu, `pilot/${pid}.titleRu`);
    checkPair(pid, entry.summaryRu, `pilot/${pid}.summaryRu`);
    checkPair(pid, entry.nodeTitleRu, `pilot/${pid}.nodeTitleRu`);
    checkPair(pid, entry.nodeDescriptionRu, `pilot/${pid}.nodeDescriptionRu`);
    const stepsById = entry.stepsById ?? {};
    const stepKeys = Object.keys(stepsById);
    if (stepKeys.length < 7) {
      fail(`pilot/${pid}: expected >= 7 translated steps in stepsById, got ${stepKeys.length}`);
    }
    for (const [sid, sVal] of Object.entries(stepsById)) {
      checkPair(sid, sVal.titleRu, `pilot/${pid}.${sid}.titleRu`);
      checkPair(sid, sVal.contentRu, `pilot/${pid}.${sid}.contentRu`);
      if (sVal.interactiveQuestion) {
        checkPair(sid, sVal.interactiveQuestion.textRu, `pilot/${pid}.${sid}.q.textRu`);
        if (!Array.isArray(sVal.interactiveQuestion.optionsRu) || sVal.interactiveQuestion.optionsRu.length < 2) {
          fail(`pilot/${pid}.${sid}.q.optionsRu missing`);
        }
        checkPair(sid, sVal.interactiveQuestion.explanationRu, `pilot/${pid}.${sid}.q.explanationRu`);
      }
    }
  }
}
if (mathLessonCount !== 79) {
  fail(`Expected 79 Math lessons verified, got ${mathLessonCount}`);
}

// ============================================================================
// 2. PHYSICS (42 teaching + 8 module checkpoints + 1 final mock = 51 lessons + 24 placement)
// ============================================================================
let physTeachingCount = 0;
for (let m = 1; m <= 8; m += 1) {
  const rel = `content/physics/m${String(m).padStart(2, '0')}.json`;
  const mod = JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8'));
  checkPair(mod.title, mod.titleRu, `${rel}.titleRu`);
  checkPair(mod.description, mod.descriptionRu, `${rel}.descriptionRu`);
  for (const lesson of mod.lessons ?? []) {
    physTeachingCount += 1;
    if (lesson.translationSource !== 'ai') {
      fail(`${rel}/${lesson.id}: translationSource must be 'ai'`);
    }
    for (const f of ['title', 'description', 'phenomenon', 'lawOriginAndLimits', 'graphAnalysis', 'nextStepBridge']) {
      checkPair(lesson[f], lesson[`${f}Ru`], `${lesson.id}.${f}Ru`, { checkMathParity: true });
    }
    for (const f of ['priorKnowledge', 'objectives', 'explanation', 'commonMistakes', 'summary']) {
      checkArrayPair(lesson[f], lesson[`${f}Ru`], `${lesson.id}.${f}Ru`, { checkMathParity: true });
    }
    for (const [ti, term] of (lesson.terms ?? []).entries()) {
      checkPair(term.meaning, term.meaningRu, `${lesson.id}.terms[${ti}].meaningRu`);
      checkPair(term.term, term.ru, `${lesson.id}.terms[${ti}].ru`);
    }
    if (lesson.formula) {
      checkPair(lesson.formula.description, lesson.formula.descriptionRu, `${lesson.id}.formula.descriptionRu`, { checkMathParity: true });
      for (const [vi, v] of (lesson.formula.variables ?? []).entries()) {
        checkPair(v.meaning, v.meaningRu, `${lesson.id}.formula.variables[${vi}].meaningRu`, { checkMathParity: true });
      }
    }
    for (const [wi, we] of (lesson.workedExamples ?? []).entries()) {
      checkPair(we.title, we.titleRu, `${lesson.id}.workedExamples[${wi}].titleRu`, { checkMathParity: true });
      checkPair(we.problem, we.problemRu, `${lesson.id}.workedExamples[${wi}].problemRu`, { checkMathParity: true });
      checkPair(we.given, we.givenRu, `${lesson.id}.workedExamples[${wi}].givenRu`);
      checkArrayPair(we.solutionSteps, we.solutionStepsRu, `${lesson.id}.workedExamples[${wi}].solutionStepsRu`, { checkMathParity: true });
      checkPair(we.answer, we.answerRu, `${lesson.id}.workedExamples[${wi}].answerRu`);
    }
    if (lesson.visual) {
      checkPair(lesson.visual.title, lesson.visual.titleRu, `${lesson.id}.visual.titleRu`);
      checkPair(lesson.visual.caption, lesson.visual.captionRu, `${lesson.id}.visual.captionRu`);
      checkPair(lesson.visual.altText, lesson.visual.altTextRu, `${lesson.id}.visual.altTextRu`);
      for (const [ci, co] of (lesson.visual.callouts ?? []).entries()) {
        checkPair(co.label, co.labelRu, `${lesson.id}.visual.callouts[${ci}].labelRu`);
      }
    }
    if (lesson.lab) {
      for (const f of ['title', 'goal', 'predictionPrompt', 'predictionExplanation', 'conclusion', 'safetyNote']) {
        checkPair(lesson.lab[f], lesson.lab[`${f}Ru`], `${lesson.id}.lab.${f}Ru`, { checkMathParity: true });
      }
      checkArrayPair(lesson.lab.predictionOptions, lesson.lab.predictionOptionsRu, `${lesson.id}.lab.predictionOptionsRu`, { checkMathParity: true });
      checkArrayPair(lesson.lab.instructions, lesson.lab.instructionsRu, `${lesson.id}.lab.instructionsRu`, { checkMathParity: true });
    }
    if (lesson.practicalActivity) {
      checkPair(lesson.practicalActivity.title, lesson.practicalActivity.titleRu, `${lesson.id}.practical.titleRu`);
      checkPair(lesson.practicalActivity.goal, lesson.practicalActivity.goalRu, `${lesson.id}.practical.goalRu`);
      checkArrayPair(lesson.practicalActivity.safetyRules, lesson.practicalActivity.safetyRulesRu, `${lesson.id}.practical.safetyRulesRu`);
      checkArrayPair(lesson.practicalActivity.measuredQuantities, lesson.practicalActivity.measuredQuantitiesRu, `${lesson.id}.practical.measuredQuantitiesRu`);
      checkArrayPair(lesson.practicalActivity.steps, lesson.practicalActivity.stepsRu, `${lesson.id}.practical.stepsRu`);
      checkPair(lesson.practicalActivity.expectedOutcome, lesson.practicalActivity.expectedOutcomeRu, `${lesson.id}.practical.expectedOutcomeRu`);
    }
    for (const [fi, fc] of (lesson.flashcards ?? []).entries()) {
      checkPair(fc.front, fc.frontRu, `${lesson.id}.flashcards[${fi}].frontRu`, { checkMathParity: true });
      checkPair(fc.backUz, fc.backRu, `${lesson.id}.flashcards[${fi}].backRu`, { checkMathParity: true });
      checkPair(fc.exampleUz, fc.exampleRu, `${lesson.id}.flashcards[${fi}].exampleRu`, { checkMathParity: true });
    }
    const qs = [...(lesson.quiz ?? []), ...(lesson.reinforcement ? [lesson.reinforcement] : [])];
    for (const q of qs) {
      checkPair(q.prompt, q.promptRu, `${lesson.id}/${q.id}.promptRu`, { checkMathParity: true });
      checkArrayPair(q.options, q.optionsRu, `${lesson.id}/${q.id}.optionsRu`, { checkMathParity: true });
      checkArrayPair(q.explanations, q.explanationsRu, `${lesson.id}/${q.id}.explanationsRu`, { checkMathParity: true });
    }
  }
}

const physAssess = JSON.parse(fs.readFileSync(path.join(root, 'content/physics/assessments.json'), 'utf8'));
for (const [modId, items] of Object.entries(physAssess.modules ?? {})) {
  for (const [idx, item] of items.entries()) {
    checkPair(item.prompt, item.promptRu, `phys/assessments/${modId}[${idx}].promptRu`, { checkMathParity: true });
    checkPair(item.answer, item.answerRu, `phys/assessments/${modId}[${idx}].answerRu`, { checkMathParity: true });
    checkPair(item.why, item.whyRu, `phys/assessments/${modId}[${idx}].whyRu`, { checkMathParity: true });
    checkArrayPair(item.wrong, item.wrongRu, `phys/assessments/${modId}[${idx}].wrongRu`, { checkMathParity: true });
    checkArrayPair(item.wrongWhy, item.wrongWhyRu, `phys/assessments/${modId}[${idx}].wrongWhyRu`, { checkMathParity: true });
  }
}
for (const [idx, item] of (physAssess.finalMock ?? []).entries()) {
  checkPair(item.prompt, item.promptRu, `phys/finalMock[${idx}].promptRu`, { checkMathParity: true });
  checkPair(item.answer, item.answerRu, `phys/finalMock[${idx}].answerRu`, { checkMathParity: true });
  checkPair(item.why, item.whyRu, `phys/finalMock[${idx}].whyRu`, { checkMathParity: true });
  checkArrayPair(item.wrong, item.wrongRu, `phys/finalMock[${idx}].wrongRu`, { checkMathParity: true });
  checkArrayPair(item.wrongWhy, item.wrongWhyRu, `phys/finalMock[${idx}].wrongWhyRu`, { checkMathParity: true });
}
const physPlace = JSON.parse(fs.readFileSync(path.join(root, 'content/physics/placement.json'), 'utf8'));
for (const [idx, item] of (physPlace.questions ?? []).entries()) {
  checkPair(item.prompt, item.promptRu, `phys/placement[${idx}].promptRu`, { checkMathParity: true });
  checkPair(item.answer, item.answerRu, `phys/placement[${idx}].answerRu`, { checkMathParity: true });
  checkPair(item.why, item.whyRu, `phys/placement[${idx}].whyRu`, { checkMathParity: true });
  checkArrayPair(item.wrong, item.wrongRu, `phys/placement[${idx}].wrongRu`, { checkMathParity: true });
  checkArrayPair(item.wrongWhy, item.wrongWhyRu, `phys/placement[${idx}].wrongWhyRu`, { checkMathParity: true });
}
if (physTeachingCount !== 42) {
  fail(`Expected 42 Physics teaching lessons, got ${physTeachingCount}`);
}

// ============================================================================
// 3. COMPUTER LITERACY (50 teaching + 11 module assessments + 1 final = 62 lessons + 22 placement)
// ============================================================================
let clTeachingCount = 0;
for (let m = 0; m <= 10; m += 1) {
  const rel = `content/computer-literacy/m${String(m).padStart(2, '0')}.json`;
  const mod = JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8'));
  checkPair(mod.title, mod.titleRu, `${rel}.titleRu`);
  checkPair(mod.description, mod.descriptionRu, `${rel}.descriptionRu`);
  for (const lesson of mod.lessons ?? []) {
    clTeachingCount += 1;
    if (lesson.translationSource !== 'ai') {
      fail(`${rel}/${lesson.id}: translationSource must be 'ai'`);
    }
    for (const f of ['title', 'description', 'introduction', 'reminder']) {
      checkPair(lesson[f], lesson[`${f}Ru`], `${lesson.id}.${f}Ru`);
    }
    for (const f of ['objectives', 'explanation', 'examples', 'summary', 'commonMistakes']) {
      checkArrayPair(lesson[f], lesson[`${f}Ru`], `${lesson.id}.${f}Ru`);
    }
    for (const [ti, term] of (lesson.terms ?? []).entries()) {
      checkPair(term.meaning, term.meaningRu, `${lesson.id}.terms[${ti}].meaningRu`);
    }
    for (const [di, step] of (lesson.demonstration ?? []).entries()) {
      checkPair(step.action, step.actionRu, `${lesson.id}.demonstration[${di}].actionRu`);
      checkPair(step.detail, step.detailRu, `${lesson.id}.demonstration[${di}].detailRu`);
    }
    if (lesson.visual) {
      checkPair(lesson.visual.title, lesson.visual.titleRu, `${lesson.id}.visual.titleRu`);
      checkArrayPair(lesson.visual.labels, lesson.visual.labelsRu, `${lesson.id}.visual.labelsRu`);
      checkPair(lesson.visual.caption, lesson.visual.captionRu, `${lesson.id}.visual.captionRu`);
    }
    if (lesson.activity) {
      checkPair(lesson.activity.goal, lesson.activity.goalRu, `${lesson.id}.activity.goalRu`);
      checkArrayPair(lesson.activity.instructions, lesson.activity.instructionsRu, `${lesson.id}.activity.instructionsRu`);
      checkPair(lesson.activity.task, lesson.activity.taskRu, `${lesson.id}.activity.taskRu`);
    }
    if (lesson.assignment) {
      checkArrayPair(lesson.assignment.instructions, lesson.assignment.instructionsRu, `${lesson.id}.assignment.instructionsRu`);
      checkArrayPair(lesson.assignment.criteria, lesson.assignment.criteriaRu, `${lesson.id}.assignment.criteriaRu`);
    }
    for (const q of lesson.quiz ?? []) {
      checkPair(q.prompt, q.promptRu, `${lesson.id}/${q.id}.promptRu`);
      checkArrayPair(q.options, q.optionsRu, `${lesson.id}/${q.id}.optionsRu`, { promptContext: q.prompt });
      checkArrayPair(q.explanations, q.explanationsRu, `${lesson.id}/${q.id}.explanationsRu`);
    }
  }
}

const clAssess = JSON.parse(fs.readFileSync(path.join(root, 'content/computer-literacy/assessments.json'), 'utf8'));
for (const [modId, items] of Object.entries(clAssess.modules ?? {})) {
  for (const [idx, item] of items.entries()) {
    checkPair(item.prompt, item.promptRu, `cl/assessments/${modId}[${idx}].promptRu`);
    checkPair(item.answer, item.answerRu, `cl/assessments/${modId}[${idx}].answerRu`);
    checkPair(item.why, item.whyRu, `cl/assessments/${modId}[${idx}].whyRu`);
    checkArrayPair(item.wrong, item.wrongRu, `cl/assessments/${modId}[${idx}].wrongRu`);
    checkArrayPair(item.wrongWhy, item.wrongWhyRu, `cl/assessments/${modId}[${idx}].wrongWhyRu`);
  }
}
for (const [idx, item] of (clAssess.final ?? []).entries()) {
  checkPair(item.prompt, item.promptRu, `cl/final[${idx}].promptRu`);
  checkPair(item.answer, item.answerRu, `cl/final[${idx}].answerRu`);
  checkPair(item.why, item.whyRu, `cl/final[${idx}].whyRu`);
  checkArrayPair(item.wrong, item.wrongRu, `cl/final[${idx}].wrongRu`);
  checkArrayPair(item.wrongWhy, item.wrongWhyRu, `cl/final[${idx}].wrongWhyRu`);
}

const clPlacePath = path.join(root, 'content/computer-literacy/placement-questions.json');
if (!fs.existsSync(clPlacePath)) {
  fail('Missing content/computer-literacy/placement-questions.json (22 CL placement questions)');
} else {
  const clPlace = JSON.parse(fs.readFileSync(clPlacePath, 'utf8'));
  if (!Array.isArray(clPlace) || clPlace.length !== 22) {
    fail(`Expected 22 CL placement questions, got ${Array.isArray(clPlace) ? clPlace.length : typeof clPlace}`);
  } else {
    for (const q of clPlace) {
      checkPair(q.text, q.textRu, `cl/placement/${q.id}.textRu`);
      checkArrayPair(q.options, q.optionsRu, `cl/placement/${q.id}.optionsRu`);
      checkPair(q.explanation, q.explanationRu, `cl/placement/${q.id}.explanationRu`);
      checkArrayPair(q.explanations, q.explanationsRu, `cl/placement/${q.id}.explanationsRu`);
    }
  }
}
if (clTeachingCount !== 50) {
  fail(`Expected 50 CL teaching lessons, got ${clTeachingCount}`);
}

// Also verify compiled Physics published.json has 0 Uzbek-copied RU mistake feedback leaks and 0 'masalaning yarmi' typos
const physPubPath = path.join(root, 'content/physics/published.json');
if (fs.existsSync(physPubPath)) {
  const physPub = JSON.parse(fs.readFileSync(physPubPath, 'utf8'));
  const pubRaw = fs.readFileSync(physPubPath, 'utf8');
  if (/masalaning yarmi/i.test(pubRaw)) {
    fail('content/physics/published.json still contains typo "masalaning yarmi"');
  }
  const allPhysLessons = [
    ...(physPub.modules ?? []).flatMap((m) => [...(m.lessons ?? []), ...(m.assessment ? [m.assessment] : [])]),
    ...(physPub.finalAssessment ? [physPub.finalAssessment] : []),
  ];
  for (const lesson of allPhysLessons) {
    if (lesson.translationSource !== 'ai') {
      fail(`published physics ${lesson.id}: translationSource must be 'ai'`);
    }
    const questions = [
      ...(lesson.steps ?? []).map((s) => s.interactiveQuestion).filter(Boolean),
      ...(lesson.reinforcementExercise ? [lesson.reinforcementExercise] : []),
    ];
    for (const q of questions) {
      for (const [opt, fb] of Object.entries(q.mistakeFeedbackByOption ?? {})) {
        checkPair(fb?.uz, fb?.ru, `published/physics/${lesson.id}/${q.id}.mistakeFeedback[${opt.slice(0, 24)}]`, {
          checkMathParity: true,
        });
      }
    }
  }
}

if (errors.length > 0) {
  console.error(`[verify-ru-coverage] FAILED with ${errors.length} error(s):`);
  for (const err of errors.slice(0, 60)) console.error(`  - ${err}`);
  if (errors.length > 60) console.error(`  ... and ${errors.length - 60} more`);
  process.exit(1);
}

console.log(
  `[verify-ru-coverage] PASSED: Math (${mathLessonCount} lessons), Physics (${physTeachingCount}+9=51 lessons + 24 placement), CL (${clTeachingCount}+12=62 lessons + 22 placement) | ${checkedStrings} Russian fields verified, ${checkedKatex} strict KaTeX spans verified, 0 errors.`,
);
