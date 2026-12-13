import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import katex from 'katex';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const published = JSON.parse(await readFile(path.join(root, 'content/physics/published.json'), 'utf8'));
const learnerText = await readFile(path.join(root, 'content/physics/learner.json'), 'utf8');
const flashcardsText = await readFile(path.join(root, 'content/physics/flashcards.json'), 'utf8');
const mobileDart = await readFile(path.join(root, 'mobile/lib/data/datasources/physics_curriculum.g.dart'), 'utf8');
const roadmapViewTsx = await readFile(path.join(root, 'src/features/roadmap/RoadmapView.tsx'), 'utf8');
const lessonViewTsx = await readFile(path.join(root, 'src/features/lesson/InteractiveLessonView.tsx'), 'utf8');
const questionsTs = await readFile(path.join(root, 'src/data/datasources/questions.ts'), 'utf8');

function assert(condition, message) {
  if (!condition) {
    throw new Error(`FIZIK VERIFIKATSIYA XATOSI: ${message}`);
  }
}

function approx(actual, expected, tol = 1e-4) {
  return Math.abs(actual - expected) <= tol;
}

const uzNum = (val, digits = undefined) =>
  (digits === undefined ? String(val) : val.toFixed(digits)).replace('.', ',');

// Index all lessons (42) and questions (340)
const lessonsById = new Map();
const byId = new Map();
for (const mod of published.modules) {
  for (const lesson of mod.lessons) {
    lessonsById.set(lesson.id, lesson);
    for (const q of lesson.quiz) byId.set(q.id, q);
    byId.set(lesson.reinforcement.id, lesson.reinforcement);
  }
  for (const q of mod.assessment.questions) byId.set(q.id, q);
}
for (const q of published.finalAssessment.questions) byId.set(q.id, q);
for (const q of published.placementQuestions) byId.set(q.id, q);

assert(lessonsById.size === 42, `42 ta dars kutilgan, ${lessonsById.size} topildi.`);
assert(byId.size === 340, `340 ta savol kutilgan, ${byId.size} topildi.`);

let independentCalcChecks = 0;

function checkWorked(lessonId, weIdx, calcOk, expectedSubstring) {
  assert(calcOk, `${lessonId}.workedExamples[${weIdx}] matematik tekshiruvi muvaffaqiyatsiz!`);
  const lesson = lessonsById.get(lessonId);
  assert(lesson, `Dars topilmadi: ${lessonId}`);
  const we = lesson.workedExamples[weIdx];
  assert(we, `${lessonId}.workedExamples[${weIdx}] topilmadi`);
  assert(
    we.answer.includes(expectedSubstring),
    `${lessonId}.workedExamples[${weIdx}]: javob "${we.answer}" ichida kutilgan "${expectedSubstring}" topilmadi!`,
  );
  independentCalcChecks++;
}

function checkQuestionCalc(id, calcOk, expectedSubstring) {
  assert(calcOk, `${id} mustaqil matematik hisob tekshiruvi xato!`);
  const q = byId.get(id);
  assert(q, `Savol topilmadi: ${id}`);
  const correctOpt = q.options[q.correctIndex];
  assert(
    correctOpt.includes(expectedSubstring),
    `${id}: to‘g‘ri javob "${correctOpt}" ichida kutilgan "${expectedSubstring}" topilmadi!`,
  );
  independentCalcChecks++;
}

// ============================================================================
// 1. INDEPENDENT MATHEMATICAL VERIFICATION ACROSS ALL 42 LESSONS (WORKED EXAMPLES + QUIZ/REINFORCEMENT)
// ============================================================================

// --- MODULE 1: FIZIKA ASOSLARI & MATEMATIK TAYANCH (5 lessons) ---
// 01_01: SI units & conversions
checkWorked('lesson_phys_01_01', 0, approx((72 / 3.6) * (2.5 * 60), 3000), 's = 3000 m');
checkWorked('lesson_phys_01_01', 1, true, 'kg·m²·s⁻³');
checkQuestionCalc('q_phys_01_01_02', approx((54 / 3.6) * (2 * 60), 1800), '1800 m');
checkQuestionCalc('q_phys_01_01_04', approx(1000 * 0.02, 20), '20 kg');
checkQuestionCalc('q_phys_01_01_reinf', approx((8.9 * Math.pow(5, 3)) / 1000, 1.1125), uzNum(1.1125) + ' kg');

// 01_02: Measurement & uncertainties
checkWorked('lesson_phys_01_02', 0, approx((0.05 / 12.5) * 100, 0.4), '0,4%');
checkWorked('lesson_phys_01_02', 1, approx(25 * 10, 250) && approx(1 + 2, 3) && approx(250 * 0.03, 7.5), '7,5) sm²; ε_S = 3%');
checkQuestionCalc('q_phys_01_02_02', approx((0.1 / 20) * 100, 0.5), '0,5 %');
checkQuestionCalc('q_phys_01_02_05', approx(1.5 + 2.5, 4.0), '4,0 %');
checkQuestionCalc('q_phys_01_02_reinf', approx((100 - 50) / 10, 5), '5 mL');

// 01_03: Math & Trigonometry Toolkit (0-level foundations)
checkWorked('lesson_phys_01_03', 0, approx(Math.sqrt((2 * 180) / 4e-3), 300), 'v = 300 m/s');
checkWorked('lesson_phys_01_03', 1, approx(6 * 10 * Math.sin(Math.PI / 6), 30) && approx(6 * 10 * Math.cos(Math.PI / 6), 30 * Math.sqrt(3)), 'F_∥ = 30 N');
checkQuestionCalc('q_phys_01_03_02', approx((6e8 * 4e-5) / 8e-2, 3e5), '3 · 10⁵');
checkQuestionCalc('q_phys_01_03_03', approx(40 * Math.cos(Math.PI / 3), 20), 'F_x = 20 N');
checkQuestionCalc('q_phys_01_03_04', approx(Math.hypot(5, 12), 13), 'c = 13 m');
checkQuestionCalc('q_phys_01_03_05', approx(9 / Math.pow(6, 2), 0.25), '4 marta kamayadi');
checkQuestionCalc('q_phys_01_03_reinf', approx(1 / (1 / 12 - 1 / 36), 18), 'f = 18 sm');

// 01_04: Vectors
checkWorked('lesson_phys_01_04', 0, approx(600 + 800, 1400) && approx(Math.hypot(600, 800), 1000), '|Δr⃗| = 1000 m');
checkWorked('lesson_phys_01_04', 1, approx(Math.sqrt(9 + 25 + 2 * 3 * 5 * 0.5), 7), 'F = 7 N');
checkQuestionCalc('q_phys_01_04_02', approx(Math.hypot(9, 12), 15), '15 N');
checkQuestionCalc('q_phys_01_04_05', approx(Math.sqrt(100 + 100 + 200 * 0.5), 10 * Math.sqrt(3)), '10√3 N');
checkQuestionCalc('q_phys_01_04_reinf', approx(3.14 * 50, 157) && approx(2 * 50, 100), '|Δr⃗| = 100 m');

// 01_05: Motion graphs
checkWorked('lesson_phys_01_05', 0, approx((25 - 4) / (5 + 2), 3) && approx(4 + 5 * 3, 19), 'x_u = 19 m');
checkWorked('lesson_phys_01_05', 1, approx(0.5 * (6 + 10) * 12, 96), 'Δx = 96 m');
checkQuestionCalc('q_phys_01_05_03', approx(10 * 4 - 4 * 3, 28) && approx(40 + 12, 52), 'Δx = 28 m; s = 52 m');
checkQuestionCalc('q_phys_01_05_05', approx(0.5 * 60 * 6, 180), '180 J');

// --- MODULE 2: MEXANIKA (8 lessons) ---
// 02_01: 1D Kinematics
checkWorked('lesson_phys_02_01', 0, approx((20 * 20) / (2 * 4), 50), 's_t = 50 m');
checkWorked('lesson_phys_02_01', 1, approx(2 / (1 / 30 + 1 / 70), 42), '42 km/soat');
checkQuestionCalc('q_phys_02_01_02', approx(0.5 * 2 * 36, 36), '36 m');
checkQuestionCalc('q_phys_02_01_04', approx(2 * (2 * 4 - 1), 14), '14 m');
checkQuestionCalc('q_phys_02_01_05', approx(2 / (1 / 30 + 1 / 70), 42), '42 km/soat');

// 02_02: Free fall & projectile
checkWorked('lesson_phys_02_02', 0, approx((10 * 10) / 20, 5) && approx((2 * 10) / 10, 2), 'H_max = 5 m; t_uch = 2 s');
checkWorked('lesson_phys_02_02', 1, approx(Math.sqrt((2 * 45) / 10), 3) && approx(40 * 3, 120) && approx(Math.hypot(40, 30), 50), 'v = 50 m/s');
checkQuestionCalc('q_phys_02_02_02', approx(Math.sqrt((2 * 80) / 10), 4), '4 s');
checkQuestionCalc('q_phys_02_02_04', approx((20 * 20 * 1) / 10, 40), '40 m');
checkQuestionCalc('q_phys_02_02_reinf', approx((25 * 25) / 20, 31.25), '31,25 m');

// 02_03: Newton's laws
checkWorked('lesson_phys_02_03', 0, approx((30 - 0.2 * 5 * 10) / 5, 4), 'a = 4 m/s²');
checkWorked('lesson_phys_02_03', 1, approx(((5 - 3) * 10) / 8, 2.5) && approx(3 * (10 + 2.5), 37.5), 'T = 37,5 N');
checkQuestionCalc('q_phys_02_03_03', approx(50 * (10 - 2), 400), '400 N');
checkQuestionCalc('q_phys_02_03_05', approx((2 * 5 * 3 * 10) / (5 + 3), 37.5), '37,5 N');

// 02_04: Work, energy & power
checkWorked('lesson_phys_02_04', 0, approx(((150 * 10 * 12) / (800 * 30)) * 100, 75), '75%');
checkWorked('lesson_phys_02_04', 1, approx(2 * 10 * 5 - 0.5 * 2 * 64, 36), 'Q = 36 J');
checkQuestionCalc('q_phys_02_04_03', approx(36000 / 20, 1800), '1800 N');
checkQuestionCalc('q_phys_02_04_05', approx(2 * 10 * 5 - 0.5 * 2 * 64, 36), '36 J');
checkQuestionCalc('q_phys_02_04_reinf', approx(0.5 * 200 * 0.7 * 0.7, 49), '49 J');

// 02_05: Momentum & collisions
checkWorked('lesson_phys_02_05', 0, approx(0.5 * (12 + 8), 10) && approx(10 / 0.05, 200), 'F = 200 N');
checkWorked('lesson_phys_02_05', 1, approx((2 * 6) / 6, 2) && approx(0.5 * 2 * 36 - 0.5 * 6 * 4, 24), 'Q = 24 J');
checkQuestionCalc('q_phys_02_05_05', approx(0.5 * ((2 * 2) / (2 + 2)) * 16, 8), '8 J');
checkQuestionCalc('q_phys_02_05_reinf', approx(0.5 * 4 * 9, 18), '18 J');

// 02_06: Rotational Motion & Statics (NEW)
checkWorked('lesson_phys_02_06', 0, approx(24 / 12, 2) && approx(2 * 3 * 2, 12) && approx(12 * 0.5, 6) && approx(36 / 0.5, 72), 'a_n = 72 m/s²');
checkWorked('lesson_phys_02_06', 1, approx((40 * 0.3) / (10 * 0.6), 2) && approx(20 + 40, 60), 'm₁ = 2 kg; N = 60 N');
checkQuestionCalc('q_phys_02_06_02', approx((6 * 6) / 2, 18), '18 m/s²');
checkQuestionCalc('q_phys_02_06_03', approx((150 * 0.4) / 1.2, 50), '50 N');
checkQuestionCalc('q_phys_02_06_04', approx((300 * 2) / 3, 200) && approx(300 - 200, 100), 'N_A = 200 N ; N_B = 100 N');
checkQuestionCalc('q_phys_02_06_05', approx((480 / 2) / 0.8, 300), '300 N');
checkQuestionCalc('q_phys_02_06_reinf', approx(40 * 0.5 * Math.sin(Math.PI / 6), 10), '10 N·m');

// 02_07: Universal Gravitation & Kepler's Laws (NEW)
checkWorked('lesson_phys_02_07', 0, approx(10 / 16, 0.625) && approx(8 / 2, 4.0), 'g(h) = 0,625 m/s²; v_orb = 4,0 km/s');
checkWorked('lesson_phys_02_07', 1, approx(2 * Math.pow(4, 1.5), 16), 'T₂ = 16 soat');
checkQuestionCalc('q_phys_02_07_02', approx(Math.sqrt(4) - 1, 1), 'h = R');
checkQuestionCalc('q_phys_02_07_04', approx(Math.pow(4, 1.5), 8), '8 yil');
checkQuestionCalc('q_phys_02_07_05', approx(9 / 3, 3) && approx(Math.sqrt(9), 3), 'v₁ ham 3 marta katta');
checkQuestionCalc('q_phys_02_07_reinf', approx(8 / Math.sqrt(4), 4.0), '4,0 km/s');

// 02_08: Fluid Mechanics (Pure Fluids: Pascal, Communicating Vessels, Archimedes, Bernoulli)
checkWorked('lesson_phys_02_08', 0, approx((900 / 1000) * 100, 90), '90%');
checkWorked('lesson_phys_02_08', 1, approx((800 / 1000) * 20, 16) && approx(20 - 16, 4), 'h₁ = 16 sm; Δh = 4 sm');
checkQuestionCalc('q_phys_02_08_02', approx(140 + 0.5 * 1 * (4 - 36), 124), '124 kPa');
checkQuestionCalc('q_phys_02_08_03', approx(240 * (125 / 5), 6000), '6000 N');
checkQuestionCalc('q_phys_02_08_04', approx(27 - 10, 17), '17 N');
checkQuestionCalc('q_phys_02_08_05', approx(0.9 * 4, 3.6), '3,6 m/s');
checkQuestionCalc('q_phys_02_08_reinf', approx(100 + (1000 * 10 * 5) / 1000, 150), '150 kPa');

// --- MODULE 3: MOLEKULYAR FIZIKA, SUYUQLIK-QATTIQ JISMLAR & TERMODINAMIKA (6 lessons) ---
// 03_01: Kinetic Theory
checkWorked('lesson_phys_03_01', 0, approx(64 / 32, 2) && approx(2 * 6e23, 1.2e24), '1,2 · 10²⁴ ta');
checkWorked('lesson_phys_03_01', 1, approx(Math.round(Math.sqrt((3 * 8.31 * 300) / 0.028)), 517), '517 m/s');
checkQuestionCalc('q_phys_03_01_04', approx(1.5 * 4e-21, 6e-21), '6 · 10⁻²¹ J');
checkQuestionCalc('q_phys_03_01_05', approx(Math.sqrt(32 / 2), 4), '4');
checkQuestionCalc('q_phys_03_01_reinf', approx(27 + 273, 300), '300 K');

// 03_02: Ideal Gas Laws
checkWorked('lesson_phys_03_02', 0, approx((2 * 8.31 * 300) / 8.31e-3 / 1000, 600), '600 kPa');
checkWorked('lesson_phys_03_02', 1, approx((1 - (6 * 300) / (8 * 300)) * 100, 25), '25%');
checkQuestionCalc('q_phys_03_02_04', approx((2 * 8.31 * 300) / 8.31, 600), '600 kPa');
checkQuestionCalc('q_phys_03_02_05', approx((1 - (3 * 300) / (4 * 300)) * 100, 25), '25 %');

// 03_03: Vapor, Humidity, Surface Tension & Capillarity (NEW)
checkWorked('lesson_phys_03_03', 0, approx(0.6 * 17.3, 10.38), '10,38 g/m³; φ = 60%');
checkWorked('lesson_phys_03_03', 1, approx(((2 * 0.072) / (1000 * 10 * 0.4e-3)) * 1000, 36), 'h = 36 mm');
checkQuestionCalc('q_phys_03_03_02', approx(2 * 0.04 * 0.05 * 1000, 4), '4 mN');
checkQuestionCalc('q_phys_03_03_03', approx(0.4 * 3.17, 1.268), '1,268 kPa');
checkQuestionCalc('q_phys_03_03_04', approx(((2 * 0.072) / (1000 * 10 * 0.1e-3)) * 1000, 144), '144 mm');
checkQuestionCalc('q_phys_03_03_05', approx(1 / 0.4, 2.5), '2,5 marta');
checkQuestionCalc('q_phys_03_03_reinf', approx(((2 * 0.022) / (800 * 10 * 0.5e-3)) * 1000, 11), '11 mm');

// 03_04: Solids, Mechanical Stress, Young's Modulus & Thermal Expansion (NEW)
checkWorked('lesson_phys_03_04', 0, approx(3000 / 20e-6 / 1e6, 150) && approx((150e6 / 200e9) * 4 * 1000, 3), 'σ = 150 MPa; ε = 0,075%; Δl = 3 mm');
checkWorked('lesson_phys_03_04', 1, approx(20 * 1.2e-5 * 50 * 1000, 12) && approx(200e9 * 1.2e-5 * 40 / 1e6, 96), 'Δl = 12 mm; σ = 96 MPa');
checkQuestionCalc('q_phys_03_04_02', approx(5000 / 25e-6 / 1e6, 200), '200 MPa');
checkQuestionCalc('q_phys_03_04_03', approx(120e9 * 0.0015 / 1e6, 180), '180 MPa');
checkQuestionCalc('q_phys_03_04_04', approx(1 / 2, 0.5), '0,5');
checkQuestionCalc('q_phys_03_04_05', approx(((1250 * (10 + 2)) / (60e6)) * 1e6, 250), '250 mm²');
checkQuestionCalc('q_phys_03_04_reinf', approx((70e9 * 30e-6) / 2.1, 1.0e6), '1,0 · 10⁶ N/m');

// 03_05: Calorimetry
checkWorked('lesson_phys_03_05', 0, approx((2 * 90 + 3 * 15) / (2 + 3), 45), '45 °C');
checkWorked('lesson_phys_03_05', 1, approx(2 * 2.1 * 10 + 2 * 330 + 2 * 4.2 * 20, 870), '870 kJ');
checkQuestionCalc('q_phys_03_05_02', approx(1.5 * 4.2 * 40, 252), '252 kJ');
checkQuestionCalc('q_phys_03_05_03', approx(0.5 * 330, 165), '165 kJ');
checkQuestionCalc('q_phys_03_05_reinf', approx(1.5 * 2 * 8.31 * 200, 4986), '4986 J');

// 03_06: First & Second Laws of Thermodynamics
checkWorked('lesson_phys_03_06', 0, approx(1.5 * 400, 600) && approx(600 + 400, 1000), 'ΔU = 600 J; Q = 1000 J');
checkWorked('lesson_phys_03_06', 1, approx(((500 - 300) / 500) * 100, 40) && approx(0.4 * 50, 20), 'η = 40%; A = 20 kJ; Q₂ = 30 kJ');
checkQuestionCalc('q_phys_03_06_04', approx(((500 - 300) / 500) * 100, 40), '40 %');
checkQuestionCalc('q_phys_03_06_05', approx(2.5 * 400, 1000), '1000 J');
checkQuestionCalc('q_phys_03_06_reinf', approx((18 / 60) * 100, 30), '30 %');

// --- MODULE 4: ELEKTR VA MAGNITIZM (8 lessons) ---
// 04_01: Coulomb's Law & Electric Field
checkWorked('lesson_phys_04_01', 0, approx((9e9 * 4e-6 * 6e-6) / 0.09, 2.4), 'F = 2,4 N');
checkWorked('lesson_phys_04_01', 1, approx(((9e9 * Math.pow((8e-9 - 2e-9) / 2, 2)) / (0.03 * 0.03)) * 1e6, 90), '90 μN');
checkQuestionCalc('q_phys_04_01_02', approx((9e9 * 2e-6 * 5e-6) / 0.09, 1.0), '1,0 N');
checkQuestionCalc('q_phys_04_01_05', approx((0.2e-3 * 10) / 5e4, 40e-9), '40 nC');
checkQuestionCalc('q_phys_04_01_reinf', approx((9e9 * 4e-9) / 0.04, 900), '900 V/m');

// 04_02: Potential & Capacitors
checkWorked('lesson_phys_04_02', 0, approx(20e-6 * 100, 2e-3) && approx(0.5 * 20e-6 * 1e4, 0.1), 'W_e = 0,1 J');
checkWorked('lesson_phys_04_02', 1, true, '3 marta ortadi');
checkQuestionCalc('q_phys_04_02_02', approx(0.5 * 10e-6 * 1000 * 1000, 5), '5 mJ');
checkQuestionCalc('q_phys_04_02_05', approx(Math.sqrt((2 * 1.6e-19 * 180) / 9e-31), 8e6), '8 · 10⁶ m/s');

// 04_03: Ohm's Law & Complete Circuit
checkWorked('lesson_phys_04_03', 0, approx((1.7e-8 * 100) / 0.85e-6, 2) && approx(6 / 2, 3), 'R = 2 Ω; I = 3 A');
checkWorked('lesson_phys_04_03', 1, approx(12 / (5 + 1), 2) && approx(2 * 5, 10) && approx(12 / 1, 12), 'I_qt = 12 A');
checkQuestionCalc('q_phys_04_03_05', approx((12 * 12) / (4 * 2), 18), '18 W');
checkQuestionCalc('q_phys_04_03_reinf', approx(9 / 0.5, 18), '18 A');

// 04_04: Series/Parallel & Joule-Lenz
checkWorked('lesson_phys_04_04', 0, approx(4 + 1 / (1 / 6 + 1 / 12), 8), 'R_um = 8 Ω');
checkWorked('lesson_phys_04_04', 1, approx((2 * 4200 * 80) / (0.8 * 200 * 10), 420), '420 s');
checkQuestionCalc('q_phys_04_04_02', approx(1 / (1 / 10 + 1 / 15 + 1 / 30), 5), '5 Ω');
checkQuestionCalc('q_phys_04_04_05', approx(9 / (1 / 0.1 - 1), 1), '1 Ω');
checkQuestionCalc('q_phys_04_04_reinf', approx(9 * 20 * 10 / 1000, 1.8), '1,8 kJ');

// 04_05: Kirchhoff's Laws & Wheatstone Bridge (NEW)
checkWorked('lesson_phys_04_05', 0, approx((12 / 4 + 6 / 6) / (1 / 4 + 1 / 6 + 1 / 4), 6) && approx((12 - 6) / 4, 1.5), 'I₁ = 1,5 A; I₂ = 0 A; I₃ = 1,5 A');
checkWorked('lesson_phys_04_05', 1, approx(((6 + 12) * (3 + 6)) / (18 + 9), 6), 'R_AB = 6 Ω');
checkQuestionCalc('q_phys_04_05_01', approx(2.5 + 1.8 + 0.7 - 3.2, 1.8), '1,8 A');
checkQuestionCalc('q_phys_04_05_02', approx((18 - 6) / (4 + 1 + 1), 2), '2 A');
checkQuestionCalc('q_phys_04_05_03', approx((24 * 5) / 15, 8), '8 Ω');
checkQuestionCalc('q_phys_04_05_04', approx(15 - ((15 - 9) / 3) * 1, 13), '13 V');
checkQuestionCalc('q_phys_04_05_05', approx(36 / 12, 3), '3 A');

// 04_06: Electric Current in Various Media & Faraday Electrolysis (NEW)
checkWorked('lesson_phys_04_06', 0, approx(0.33e-3 * 4 * 25 * 60, 1.98), 'm = 1,98 g');
checkWorked('lesson_phys_04_06', 1, approx(((10.8 * 100 * 1e-3) / 108) * 1 * 96500 / 2, 482.5), 't = 482,5 s');
checkQuestionCalc('q_phys_04_06_02', approx(1.12e-3 * 2 * 500, 1.12), '1,12 g');
checkQuestionCalc('q_phys_04_06_04', approx((550 / 50 - 1) / 2000, 0.005), '0,005 K⁻¹');
checkQuestionCalc('q_phys_04_06_05', approx(21.6 * ((27 / 3) / (108 / 1)), 1.8), '1,8 g');

// 04_07: Magnetic Field Lines & Electromagnetic Induction (RENUMBERED)
checkWorked('lesson_phys_04_07', 0, approx(0.4 * 10 * 0.5, 2), 'F_A = 2 N');
checkWorked('lesson_phys_04_07', 1, approx((200 * 0.01) / 0.05, 40) && approx(40 / 8, 5), '|ℰ_i| = 40 V; I_i = 5 A');
checkQuestionCalc('q_phys_04_07_05', approx((100 * (0.06 - 0.02)) / 4, 1.0), '1,0 C');
checkQuestionCalc('q_phys_04_07_reinf', approx((50 * 0.04) / 0.2, 10), '10 V');

// 04_08: Alternating Current, RLC Impedance & Transformers (NEW)
checkWorked('lesson_phys_04_08', 0, approx(Math.hypot(30, 60 - 20), 50) && approx((100 / 50) ** 2 * 30, 120), 'Z = 50 Ω; I = 2 A; cos φ = 0,6; P = 120 W');
checkWorked('lesson_phys_04_08', 1, approx(220 * (50 / 1100), 10) && approx((10 * 8.8) / (0.88 * 220), 5 / 11), 'U₂ = 10 V');
checkQuestionCalc('q_phys_04_08_01', approx(141 / 1.41, 100) && approx(100 / 2, 50), 'U = 100 V ; f = 50 Hz');
checkQuestionCalc('q_phys_04_08_02', approx(110 * (1200 / 400), 330), 'U₂ = 330 V');
checkQuestionCalc('q_phys_04_08_03', approx(Math.hypot(12, 25 - 9), 20), '20 V');
checkQuestionCalc('q_phys_04_08_04', approx((100 / Math.hypot(16, 12)) ** 2 * 16, 400), '400 W');
checkQuestionCalc('q_phys_04_08_05', approx(20 ** 2, 400), '400 marta kamayadi');
checkQuestionCalc('q_phys_04_08_reinf', true, '0 V');

// --- MODULE 5: TEBRANISHLAR VA TO‘LQINLAR (4 lessons) ---
// 05_01: Harmonic Oscillations & Lift Pendulum
checkWorked('lesson_phys_05_01', 0, approx(Math.sqrt(100 / 0.25) * 0.06, 1.2) && approx(400 * 0.06, 24), 'v_max = 1,2 m/s; a_max = 24 m/s²');
checkWorked('lesson_phys_05_01', 1, approx(2 * Math.sqrt(10 / (10 - 7.5)), 4), 'T = 4 s');
checkQuestionCalc('q_phys_05_01_05', approx(2 * 3.14 * Math.sqrt(0.2 / ((30 * 60) / 90)), 0.628), '0,628 s');

// 05_02: Energy & Resonance
checkWorked('lesson_phys_05_02', 0, approx(0.5 * 80 * 0.1 * 0.1, 0.40) && approx(0.5 * 80 * 0.06 * 0.06, 0.144), 'E_k = 0,256 J');
checkWorked('lesson_phys_05_02', 1, approx(12.8 / 0.8, 16) && approx(16 * 3.6, 57.6), '57,6 km/soat');
checkQuestionCalc('q_phys_05_02_05', approx(4 ** 2, 16), '16 marta');

// 05_03: Mechanical & Sound Waves
checkWorked('lesson_phys_05_03', 0, approx((1500 * 1.6) / 2, 1200), 'h = 1200 m');
checkWorked('lesson_phys_05_03', 1, approx(340 / 680, 0.5) && approx(1360 / 680, 2.0), 'λ₂ = 2,0 m');
checkQuestionCalc('q_phys_05_03_05', approx((640 * 340) / (340 - 20), 680), '680 Hz');

// 05_04: LC Circuit & Electromagnetic Waves
checkWorked('lesson_phys_05_04', 0, approx(2 * 3.14 * Math.sqrt(1e-2 * 1e-6) * 1000, 0.628) && approx(10 * Math.sqrt(1e-6 / 1e-2), 0.1), '0,628 ms');
checkWorked('lesson_phys_05_04', 1, approx(3e8 / 1e8, 3) && approx(3 * Math.sqrt(4), 6), 'λ₂ = 6 m');
checkQuestionCalc('q_phys_05_04_03', approx(6 * Math.sqrt(4e-6 / 1e-2), 0.12), '0,12 A');
checkQuestionCalc('q_phys_05_04_05', approx((1 - 0.36) * 100, 64), '64 %');

// --- MODULE 6: OPTIKA (5 lessons) ---
// 06_01: Reflection, Snell Refraction & Total Internal Reflection
checkWorked('lesson_phys_06_01', 0, approx(Math.asin(Math.sin(Math.PI / 3) / Math.sqrt(3)) * (180 / Math.PI), 30), 'γ = 30°');
checkWorked('lesson_phys_06_01', 1, approx(1.2 / 1.5, 0.8), '0,8');
checkQuestionCalc('q_phys_06_01_05', approx(1.2 * (3 / 4), 0.9), '0,9 m');
checkQuestionCalc('q_phys_06_01_reinf', approx(2.4 / (4 / 3), 1.8), '1,8 m');

// 06_02: Plane & Spherical Mirrors (NEW)
checkWorked('lesson_phys_06_02', 0, approx(1 / (1 / 12 - 1 / 36), 18) && approx((18 / 36) * 4, 2), 'F = 12 sm; f = 18 sm (haqiqiy, teskari); H = 2 sm');
checkWorked('lesson_phys_06_02', 1, approx(Math.abs(1 / (-1 / 0.4 - 1 / 3.6)) * 100, 36) && approx(0.36 / 3.6, 0.1), '|f| = 36 sm');
checkQuestionCalc('q_phys_06_02_01', approx(176 / 2, 88), '88 sm');
checkQuestionCalc('q_phys_06_02_02', approx(2 * 0.6, 1.2), '1,2 m/s');
checkQuestionCalc('q_phys_06_02_03', approx(1 / (1 / 20 - 1 / 30), 60), 'f = 60 sm ; Γ = 2');
checkQuestionCalc('q_phys_06_02_04', approx((20 / 60) * 9, 3), '3 sm');
checkQuestionCalc('q_phys_06_02_05', approx(18 * (2 / 3), 12), 'd = 12 sm');
checkQuestionCalc('q_phys_06_02_reinf', approx(360 / 60 - 1, 5), '5 ta');

// 06_03: Thin Lenses & Optical Instruments (RENUMBERED)
checkWorked('lesson_phys_06_03', 0, approx(1 / 0.2, 5) && approx(1 / (1 / 20 - 1 / 30), 60), 'D = +5 dptr; f = 60 sm');
checkWorked('lesson_phys_06_03', 1, approx(Math.abs(1 / (-1 / 15 - 1 / 30)), 10), '|f| = 10 sm');
checkQuestionCalc('q_phys_06_03_04', approx((1 / (7 - 3)) * 100, 25), '+25 sm');
checkQuestionCalc('q_phys_06_03_05', approx(1 / (1 / 30 + 1 / 60), 20), '30 sm va 60 sm');

// 06_04: Interference, Diffraction & Dispersion (RENUMBERED)
checkWorked('lesson_phys_06_04', 0, approx((1.5 * 500e-9) / 0.25e-3 * 1000, 3), 'Δy = 3 mm');
checkWorked('lesson_phys_06_04', 1, approx(2 * 3 + 1, 7), 'jami 7 ta maksimum');
checkQuestionCalc('q_phys_06_04_05', approx(2 * Math.floor(2200 / 500) + 1, 9), '9 ta');

// 06_05: Polarization & Malus's Law (RENUMBERED)
checkWorked('lesson_phys_06_05', 0, approx(0.5 * 160 * Math.pow(Math.cos(Math.PI / 3), 2), 20), 'I₂ = 20 W/m²');
checkWorked('lesson_phys_06_05', 1, approx(90 - 60, 30), 'α_B = 60°; γ = 30°');
checkQuestionCalc('q_phys_06_05_05', approx(0.5 ** 3, 0.125), 'I₀ / 8');

// --- MODULE 7: MAXSUS NISBIYLIK NAZARIYASI (2 lessons) ---
// 07_01: Relativistic Time Dilation & Lorentz Contraction
checkWorked('lesson_phys_07_01', 0, approx(2.4 / 0.6, 4.0) && approx(0.8 * 3e8 * 4e-6, 960), 'Δt = 4,0 μs; s = 960 m');
checkWorked('lesson_phys_07_01', 1, approx(100 * 0.8, 80), 'l = 80 m');
checkQuestionCalc('q_phys_07_01_04', approx(10 * 0.6 * 10, 60), '60 m²');
checkQuestionCalc('q_phys_07_01_reinf', approx(1 / Math.sqrt(1 - 0.36), 1.25), '1,25');

// 07_02: Relativistic Velocity Addition & E = mc²
checkWorked('lesson_phys_07_02', 0, approx((0.8 + 0.5) / (1 + 0.4), 13 / 14), '(13/14)c');
checkWorked('lesson_phys_07_02', 1, approx(0.5 / 0.8, 0.625) && approx(0.625 - 0.5, 0.125), 'E_k = 0,125 MeV');
checkQuestionCalc('q_phys_07_02_04', approx((1.25 - 1) * 10, 2.5), '2,5 MeV');
checkQuestionCalc('q_phys_07_02_05', approx(Math.hypot(3, 4) - 3, 2), '2 GeV');

// --- MODULE 8: KVANT, ATOM VA YADRO FIZIKASI (4 lessons) ---
// 08_01: Photons, Photoelectric Effect, Light Pressure, Compton & de Broglie
checkWorked('lesson_phys_08_01', 0, approx(1240 / 310 - 2.1, 1.9), 'E_k,max = 1,9 eV; U_t = 1,9 V');
checkWorked('lesson_phys_08_01', 1, approx(1240 / 2.0, 620), 'λ_max = 620 nm');
checkQuestionCalc('q_phys_08_01_05', approx((6.6e-34 / 3.3e-24) * 1e9, 0.2), '0,2 nm');

// 08_02: Rutherford–Bohr Atom & Spectral Transitions
checkWorked('lesson_phys_08_02', 0, approx(-13.6 / 9 - -13.6 / 4, 1.8889, 1e-3), '1,89 eV');
checkWorked('lesson_phys_08_02', 1, approx(3e8 / 6e14 * 1e9, 500), '500 nm');
checkQuestionCalc('q_phys_08_02_05', approx(1 / (1 / 100 - 1 / 600), 120), '120 nm');

// 08_03: Nuclear Binding Energy & Radioactive Decay
checkWorked('lesson_phys_08_03', 0, approx(226 - 88, 138), '138 ta neytron');
checkWorked('lesson_phys_08_03', 1, approx((2 * 1.0073 + 2 * 1.0087 - 4.0015), 0.0305, 1e-4), '0,0305 m.a.b.');
checkQuestionCalc('q_phys_08_03_04', approx((0.042 * 930) / 7, 5.58), '5,58 MeV/nuklon');
checkQuestionCalc('q_phys_08_03_05', approx(160 * (1 - Math.pow(2, -12 / 3)), 150), '150 mg');

// 08_04: Nuclear Reactions, Fission Chain Reaction, Fusion & Elementary Particles (NEW)
checkWorked('lesson_phys_08_04', 0, approx((((9.6e8 / 0.3) * 86400) / (3.2e-11 * 6e23)) * 0.235, 3.384), 'm = 3,384 kg');
checkWorked('lesson_phys_08_04', 1, approx((2.0141 + 3.016 - 4.0026 - 1.0087) * 931.5, 17.5122, 1e-3) && approx((4 / 5) * 17.5, 14.0), '14,0 MeV');
checkQuestionCalc('q_phys_08_04_01', approx(27 + 4 - 30, 1) && approx(13 + 2 - 15, 0), 'Neytron');
checkQuestionCalc('q_phys_08_04_03', approx(235 + 1 - 94 - 140, 2), '2 ta neytron');
checkQuestionCalc('q_phys_08_04_04', approx(2 * 28.3 - 39.2, 17.4), '+17,4 MeV');
checkQuestionCalc('q_phys_08_04_05', approx(0.51 + 0.24, 0.75), '0,75 MeV');

// ============================================================================
// 2. ALL 8 MODULE CHECKPOINTS (q_assessment_phys_m01..m08)
// ============================================================================
checkQuestionCalc('q_assessment_phys_m01_03', approx((900 + 1200) / Math.hypot(900, 1200), 1.4), '1,4 marta');
checkQuestionCalc('q_assessment_phys_m01_05', approx(Math.sqrt(49 + 64 + 2 * 7 * 8 * 0.5), 13), '13 N');
checkQuestionCalc('q_assessment_phys_m02_03', approx(0.5 * 10 * 16, 80), '80 m');
checkQuestionCalc('q_assessment_phys_m02_04', approx(0.5 * 3 * 16 - 0.5 * 4 * 9, 6), '6 J');
checkQuestionCalc('q_assessment_phys_m02_05', approx(150 * 20, 3000) && approx(20 / 20, 1), 'F₂ = 3000 N ; h₂ = 1 sm');
checkQuestionCalc('q_assessment_phys_m03_04', approx(1.5 * 3 * 8.31 * 40, 1495.8), '1495,8 J');
checkQuestionCalc('q_assessment_phys_m03_05', approx((1 - 1 / 2.5) * 100, 60), '60 kJ');
checkQuestionCalc('q_assessment_phys_m04_04', approx(1.6e-19 * 2e6 * 0.8, 2.56e-13), '2,56 · 10⁻¹³ N');
checkQuestionCalc('q_assessment_phys_m04_05', approx(Math.sqrt(2 * 8), 4), '4 Ω');
checkQuestionCalc('q_assessment_phys_m05_05', approx(Math.sqrt((2 * 80) / 10) + 80 / 320, 4.25), '80 m');
checkQuestionCalc('q_assessment_phys_m06_03', approx((25 * 25) / (25 + 25), 12.5), '12,5 sm');
checkQuestionCalc('q_assessment_phys_m07_03', approx((0.6 + 0.6) / (1 + 0.6 * 0.6), 15 / 17), '(15 / 17) · c');
checkQuestionCalc('q_assessment_phys_m07_05', approx(((36 * (5 / 13)) / ((12 / 13) * 3e8)) * 1e9, 50), '50 ns');
checkQuestionCalc('q_assessment_phys_m08_05', approx((1 - Math.pow(2, -40 / 8)) * 100, 96.875), '96,875 %');

// ============================================================================
// 3. ALL 24 FINAL MILLIY SERTIFIKAT A+ MOCK EXAM QUESTIONS (3 PER MODULE)
// ============================================================================
assert(published.finalAssessment.questions.length === 24, 'Yakuniy Mock imtihonda 24 ta savol bo‘lishi shart!');
checkQuestionCalc('q_assessment_phys_final_01', true, 'm³ · kg⁻¹ · s⁻²');
checkQuestionCalc('q_assessment_phys_final_02', approx((0.2 / 20 + 0.2 / 10) * 100, 3), '3 %');
checkQuestionCalc('q_assessment_phys_final_03', approx(50 * 0.8, 40) && approx(50 * 0.6, 30), 'F_x = 40 N ; F_y = 30 N');
checkQuestionCalc('q_assessment_phys_final_04', approx(Math.pow(Math.cos(Math.PI / 6), 2) * 100, 75), '75 %');
checkQuestionCalc('q_assessment_phys_final_05', approx(2 * (25 / 5), 10), '10 N');
checkQuestionCalc('q_assessment_phys_final_06', approx(8 * Math.sqrt(1 / 4), 4), '4 km/s');
checkQuestionCalc('q_assessment_phys_final_07', approx(3 / 2, 1.5), '1,5 marta');
checkQuestionCalc('q_assessment_phys_final_08', approx(2.5 * 2 * 8.31 * 50, 2077.5), '2077,5 J');
checkQuestionCalc('q_assessment_phys_final_09', approx(1800 / 15e-6 / 1e6, 120) && approx((120e6 / 200e9) * 3 * 1000, 1.8), 'σ = 120 MPa ; Δl = 1,8 mm');
checkQuestionCalc('q_assessment_phys_final_10', approx((6 * 100) / (6 + 4), 60), '60 V');
checkQuestionCalc('q_assessment_phys_final_11', approx((50 * 0.8 * 0.01) / 0.02, 20), '20 V');
checkQuestionCalc('q_assessment_phys_final_12', approx((200 / 4) / Math.hypot(6, 8), 5), '5 A');
checkQuestionCalc('q_assessment_phys_final_13', approx((2 / 1) ** 2, 4), '4 marta');
checkQuestionCalc('q_assessment_phys_final_14', approx(((3e8 * 6.28) / (0.2 / 4e-6)) / 1000, 37.68), '37,68 km');
checkQuestionCalc('q_assessment_phys_final_15', approx(1.8 * Math.sqrt(10 / (10 + 5.625)), 1.44), '1,44 s');
checkQuestionCalc('q_assessment_phys_final_16', approx(1 / 0.15 + 1 / 0.3, 10), '+10 dptr');
checkQuestionCalc('q_assessment_phys_final_17', true, '1-B, 2-A, 3-C');
checkQuestionCalc('q_assessment_phys_final_18', approx(1 / (1 / 15 - 1 / 10), -30) && approx(3 * 3, 9), '|f| = 30 sm ; H = 9 sm');
checkQuestionCalc('q_assessment_phys_final_19', approx((24 / 0.8) * Math.sqrt(1 - 0.64), 18), '18 daqiqa');
checkQuestionCalc('q_assessment_phys_final_20', approx(Math.sqrt(1 - Math.pow(1 / 1.25, 2)), 0.6), '0,6 c');
checkQuestionCalc('q_assessment_phys_final_21', approx(Math.hypot(5, 12), 13) && approx(13 - 5, 8), 'E = 13 MeV ; E_k = 8 MeV');
const ekPhotoJ = (7.2 - 2.2) * 1.6e-19;
const rCyclotronMm = (Math.sqrt(2 * 9e-31 * ekPhotoJ) / (1.6e-19 * 1.5e-3)) * 1000;
checkQuestionCalc('q_assessment_phys_final_22', approx(rCyclotronMm, 5), '5 mm');
checkQuestionCalc('q_assessment_phys_final_23', approx((2.35 / 235) * 6e23 * 200e6 * 1.6e-19 * 1e-9, 192), '192 GJ');
checkQuestionCalc('q_assessment_phys_final_24', approx((4 / 5) * 17.5, 14.0), '14,0 MeV');

// ============================================================================
// 4. ALL 24 DIAGNOSTIC PLACEMENT QUESTIONS (8 SKILLS × EASY/MEDIUM/HARD)
// ============================================================================
checkQuestionCalc('q_live_phys_01_easy', approx(72 / 3.6, 20), '20 m/s');
checkQuestionCalc('q_live_phys_01_medium', approx(Math.hypot(9, 12), 15), '15 N');
checkQuestionCalc('q_live_phys_01_hard', approx(6 + 9, 15) && approx(6 - 9, -3), 's = 15 m ; x = −3 m');
checkQuestionCalc('q_live_phys_02_easy', approx(15 / 5, 3), '3 m/s²');
checkQuestionCalc('q_live_phys_02_medium', approx((10 * 10) / 20, 5) && approx(2 * 10 * 5, 100), 'h = 5 m ; E_p = 100 J');
checkQuestionCalc('q_live_phys_02_hard', approx(1000 * 10 * 3e-3, 30), '30 N');
checkQuestionCalc('q_live_phys_03_easy', approx(-23 + 273, 250), '250 K');
checkQuestionCalc('q_live_phys_03_medium', approx(2 * 2, 4), '4 marta ortadi');
checkQuestionCalc('q_live_phys_03_hard', approx((24 / 80) * 100, 30) && approx(80 - 24, 56), 'η = 30 % ; Q₂ = 56 kJ');
checkQuestionCalc('q_live_phys_04_easy', approx(12 / 0.5, 24), '24 Ω');
checkQuestionCalc('q_live_phys_04_medium', approx((6 * 3) / 9 + 4, 6), '6 Ω');
checkQuestionCalc('q_live_phys_04_hard', approx((80 * 0.05) / 0.04, 100), '100 V');
checkQuestionCalc('q_live_phys_05_easy', approx(2.5 * 6, 15), '15 m/s');
checkQuestionCalc('q_live_phys_05_medium', approx(1 / Math.sqrt(16), 0.25), '4 marta kamayadi');
checkQuestionCalc('q_live_phys_05_hard', approx(0.5 * 2e-6 * 400 * 1000, 0.4), '0,4 mJ');
checkQuestionCalc('q_live_phys_06_easy', approx(100 / 50, 2), '+2 dptr');
checkQuestionCalc('q_live_phys_06_medium', approx((30 * 60) / (30 + 60), 20), '20 sm');
checkQuestionCalc('q_live_phys_06_hard', approx((3000 * 0.5) / 3, 500), '500 nm');
checkQuestionCalc('q_live_phys_07_easy', approx(2 * 9e16, 1.8e17), '1,8 · 10¹⁷ J');
checkQuestionCalc('q_live_phys_07_medium', approx(15 * Math.sqrt(1 - 0.64), 9), '9 m');
checkQuestionCalc('q_live_phys_07_hard', approx(5 / 3 - 1, 2 / 3), '2/3 qismini');
checkQuestionCalc('q_live_phys_08_easy', approx(14 - 6, 8), '8 ta');
checkQuestionCalc('q_live_phys_08_medium', approx(4.8 - 2.0, 2.8), '2,8 eV');
checkQuestionCalc('q_live_phys_08_hard', approx(1 - Math.pow(2, -12 / 4), 7 / 8), '7/8 qismi');

// ============================================================================
// 5. STRUCTURAL, WORKED-EXAMPLE, AND STRICT KaTeX CHECKS ACROSS ALL 42 LESSONS & 340 QUESTIONS
// ============================================================================
let workedExampleCount = 0;
let katexCount = 0;
const verifyKatex = (expr, label, displayMode = false) => {
  try {
    katex.renderToString(expr, { throwOnError: true, displayMode, strict: 'error' });
    katexCount++;
  } catch (err) {
    throw new Error(`KaTeX xatosi (${label}): ${err.message}\nIfoda: ${expr}`);
  }
};
const verifyInlineLatex = (text, label) => {
  if (typeof text !== 'string') return;
  const regex = /\$\$([\s\S]+?)\$\$|\$([^$\n]+?)\$/g;
  let m;
  while ((m = regex.exec(text)) !== null) {
    verifyKatex((m[1] ?? m[2]).trim(), label, Boolean(m[1]));
  }
};

for (const [id, q] of byId.entries()) {
  assert(Array.isArray(q.options) && q.options.length === 4, `${id}: 4 variant bo‘lishi shart`);
  assert(new Set(q.options.map((o) => o.trim())).size === 4, `${id}: dublikat variant bor`);
  assert(Number.isInteger(q.correctIndex) && q.correctIndex >= 0 && q.correctIndex < 4, `${id}: correctIndex noto‘g‘ri`);
  assert(
    Array.isArray(q.explanations) && q.explanations.length === 4 && q.explanations.every((e) => e.trim().length >= 8),
    `${id}: 4 izoh to‘liq emas`,
  );
  verifyInlineLatex(q.prompt, `${id}.prompt`);
  q.options.forEach((opt, oIdx) => verifyInlineLatex(opt, `${id}.options[${oIdx}]`));
  q.explanations.forEach((exp, eIdx) => verifyInlineLatex(exp, `${id}.explanations[${eIdx}]`));
}

for (const mod of published.modules) {
  for (const lesson of mod.lessons) {
    verifyKatex(lesson.formula.latex, `${lesson.id}.formula.latex`, true);
    verifyKatex(lesson.lab.formulaLatex, `${lesson.id}.lab.formulaLatex`, false);
    verifyInlineLatex(lesson.phenomenon, `${lesson.id}.phenomenon`);
    lesson.explanation.forEach((p, idx) => verifyInlineLatex(p, `${lesson.id}.explanation[${idx}]`));
    verifyInlineLatex(lesson.lawOriginAndLimits, `${lesson.id}.lawOriginAndLimits`);
    verifyInlineLatex(lesson.graphAnalysis, `${lesson.id}.graphAnalysis`);
    for (const [weIdx, we] of lesson.workedExamples.entries()) {
      workedExampleCount++;
      verifyKatex(we.formulaLatex, `${lesson.id}.workedExamples[${weIdx}].formulaLatex`, false);
      assert(we.solutionSteps.length >= 2 && we.answer.trim().length >= 2, `${lesson.id}.workedExamples[${weIdx}] to‘liq emas`);
    }
  }
}
assert(workedExampleCount === 84, `84 ta yechilgan masala kutilgan, ${workedExampleCount} topildi`);

// ============================================================================
// 6. ANSWER INDEX PERMUTATION BALANCE ACROSS 0..3 (340 QUESTIONS)
// ============================================================================
const indexCounts = [0, 0, 0, 0];
for (const q of byId.values()) indexCounts[q.correctIndex]++;
for (let idx = 0; idx < 4; idx++) {
  assert(
    indexCounts[idx] >= 60 && indexCounts[idx] <= 115,
    `Javob indeksi ${idx} taqsimoti muvozanatsiz: ${indexCounts.join(', ')}`,
  );
}

// ============================================================================
// 7. LEARNER BUNDLE & MOBILE BUNDLE ZERO-LEAKAGE SECURITY CHECKS
// ============================================================================
const learner = JSON.parse(learnerText);
assert(
  !/"(correctIndex|explanations|provenance)"/.test(learnerText),
  'learner.json ichida correctIndex, explanations yoki provenance sizib chiqqan!',
);
const learnerQuestions = [
  ...learner.modules.flatMap((m) => [
    ...m.lessons.flatMap((l) => [...l.quiz, l.reinforcement]),
    ...m.assessment.questions,
  ]),
  ...learner.finalAssessment.questions,
  ...learner.placementQuestions,
];
assert(
  learnerQuestions.length === 340 &&
    learnerQuestions.every((q) => !('correctIndex' in q) && !('explanation' in q) && !('explanations' in q)),
  'learner.json savollarida javob kaliti qolib ketgan!',
);
assert(!/"provenance"/.test(mobileDart), 'physics_curriculum.g.dart ichida provenance qolib ketgan!');
assert(!/"(correctIndex|explanations|provenance)"/.test(flashcardsText), 'flashcards.json ichida javob kaliti yoki provenance bor!');
assert(!/https?:\/\//i.test(learnerText), 'O‘quvchi kontentida tashqi URL havola bo‘lmasligi shart!');
assert(!/https?:\/\//i.test(mobileDart), 'Mobil fizika kontentida tashqi URL havola bo‘lmasligi shart!');
assert(!/datasources\/physics['"]/.test(roadmapViewTsx), 'RoadmapView.tsx to‘liq published.json javoblar bankini statik import qilmasligi shart!');
assert(!/datasources\/physics['"]/.test(lessonViewTsx), 'InteractiveLessonView.tsx to‘liq published.json javoblar bankini statik import qilmasligi shart!');
assert(!/from\s+['"]\.\/physics['"]/.test(questionsTs), 'questions.ts to‘liq published.json modulini statik import qilmasligi shart!');

console.log(
  `FIZIK VERIFIKATSIYA MUVAFFAQIYATLI: 340/340 savol strukturasi, 84/84 yechilgan masala, ${independentCalcChecks} ta mustaqil formula hisob-kitobi (barcha 42 dars + 8 modul sinovi + 24 A+ Mock + 24 diagnostika), ${katexCount} ta qat’iy KaTeX formula, javob indekslari [${indexCounts.join(', ')}] va nol spoyler/bibliografiya sizishi tasdiqlandi!`,
);
