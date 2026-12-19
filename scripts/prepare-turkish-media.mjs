import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import { chromium } from 'playwright';

const execFileAsync = promisify(execFile);
const rootDir = process.cwd();
const contentDir = path.join(rootDir, 'content', 'turkish');
const svgDir = path.join(contentDir, 'svg');
const webDir = path.join(rootDir, 'public', 'lesson-media', 'turkish');
const flutterDir = path.join(rootDir, 'mobile', 'assets', 'lesson_media', 'turkish');
const manifestPath = path.join(contentDir, 'media-manifest.json');

const args = new Set(process.argv.slice(2));
const verifyOnly = args.has('--verify');
const forceAll = args.has('--force');
const pilotOnly = args.has('--pilot');

const MODULE_FILES = pilotOnly
  ? ['m01_a1.json']
  : [
      'm01_a1.json',
      'm02_a2.json',
      'm03_b1.json',
      'm04_b2.json',
      'm05_c1.json',
      'm06_c2.json',
      'm07_tys.json',
    ];

// 14 bespoke, text-free editorial scene illustrations (0 <text>/<tspan> elements)
const SCENE_SVGS = {
  scene_istanbul_ferry: {
    bg1: '#0EA5E9', bg2: '#38BDF8', accent: '#E11D48', warm: '#F59E0B',
    shapes: `
      <rect width="960" height="540" fill="url(#g_bg)"/>
      <circle cx="760" cy="120" r="56" fill="#FDE68A" opacity="0.95"/>
      <path d="M0 320 Q240 270 480 310 T960 295 L960 540 L0 540 Z" fill="#0369A1" opacity="0.55"/>
      <path d="M0 355 Q200 325 460 355 T960 340 L960 540 L0 540 Z" fill="#0284C7"/>
      <path d="M90 310 L90 230 Q140 165 190 230 L190 310 Z" fill="#1E293B" opacity="0.72"/>
      <rect x="65" y="155" width="12" height="155" rx="4" fill="#1E293B" opacity="0.72"/>
      <polygon points="65,155 71,128 77,155" fill="#1E293B" opacity="0.72"/>
      <rect x="205" y="165" width="12" height="145" rx="4" fill="#1E293B" opacity="0.72"/>
      <polygon points="205,165 211,140 217,165" fill="#1E293B" opacity="0.72"/>
      <path d="M310 385 L680 385 L650 435 L340 435 Z" fill="#FFFFFF"/>
      <rect x="345" y="340" width="290" height="45" rx="12" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="3"/>
      <rect x="375" y="352" width="42" height="20" rx="5" fill="#38BDF8"/>
      <rect x="430" y="352" width="42" height="20" rx="5" fill="#38BDF8"/>
      <rect x="485" y="352" width="42" height="20" rx="5" fill="#38BDF8"/>
      <rect x="540" y="352" width="42" height="20" rx="5" fill="#38BDF8"/>
      <rect x="465" y="295" width="38" height="45" rx="6" fill="#E11D48"/>
      <rect x="465" y="308" width="38" height="10" fill="#FDE047"/>
      <path d="M340 435 L650 435 L642 448 L348 448 Z" fill="#E11D48"/>
      <circle cx="410" cy="315" r="14" fill="#FDBA74"/>
      <path d="M394 340 Q410 324 426 340 Z" fill="#4F46E5"/>
      <circle cx="560" cy="315" r="14" fill="#FED7AA"/>
      <path d="M544 340 Q560 324 576 340 Z" fill="#059669"/>
      <path d="M0 448 Q120 435 240 448 T480 448 T720 448 T960 448 L960 540 L0 540 Z" fill="#0C4A6E" opacity="0.65"/>
    `,
  },
  scene_campus_intro: {
    bg1: '#EEF2FF', bg2: '#E0F2FE', accent: '#4F46E5', warm: '#F59E0B',
    shapes: `
      <rect width="960" height="540" fill="url(#g_bg)"/>
      <rect x="110" y="130" width="740" height="270" rx="24" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="4"/>
      <polygon points="90,140 480,55 870,140" fill="#4F46E5" opacity="0.9"/>
      <rect x="175" y="185" width="70" height="100" rx="10" fill="#BAE6FD"/>
      <rect x="285" y="185" width="70" height="100" rx="10" fill="#BAE6FD"/>
      <rect x="605" y="185" width="70" height="100" rx="10" fill="#BAE6FD"/>
      <rect x="715" y="185" width="70" height="100" rx="10" fill="#BAE6FD"/>
      <rect x="425" y="220" width="110" height="180" rx="55" fill="#E11D48" opacity="0.88"/>
      <rect x="0" y="400" width="960" height="140" fill="#10B981" opacity="0.22"/>
      <circle cx="310" cy="355" r="28" fill="#FDBA74"/>
      <rect x="278" y="388" width="64" height="88" rx="20" fill="#4F46E5"/>
      <circle cx="650" cy="355" r="28" fill="#FED7AA"/>
      <rect x="618" y="388" width="64" height="88" rx="20" fill="#E11D48"/>
      <rect x="375" y="315" width="120" height="44" rx="18" fill="#FFFFFF" stroke="#4F46E5" stroke-width="3"/>
      <rect x="465" y="370" width="120" height="44" rx="18" fill="#FFFFFF" stroke="#E11D48" stroke-width="3"/>
    `,
  },
  scene_bazaar_market: {
    bg1: '#FFFBEB', bg2: '#FEF3C7', accent: '#D97706', warm: '#E11D48',
    shapes: `
      <rect width="960" height="540" fill="url(#g_bg)"/>
      <path d="M80 90 L880 90 L850 185 L110 185 Z" fill="#E11D48"/>
      <path d="M160 90 L240 90 L230 185 L150 185 Z" fill="#FFFFFF"/>
      <path d="M320 90 L400 90 L395 185 L315 185 Z" fill="#FFFFFF"/>
      <path d="M480 90 L560 90 L560 185 L480 185 Z" fill="#FFFFFF"/>
      <path d="M640 90 L720 90 L725 185 L645 185 Z" fill="#FFFFFF"/>
      <rect x="120" y="310" width="720" height="175" rx="22" fill="#92400E"/>
      <rect x="145" y="270" width="150" height="70" rx="18" fill="#EF4444"/>
      <circle cx="195" cy="265" r="22" fill="#DC2626"/>
      <circle cx="235" cy="262" r="22" fill="#F87171"/>
      <rect x="325" y="270" width="150" height="70" rx="18" fill="#F59E0B"/>
      <circle cx="375" cy="265" r="22" fill="#FB923C"/>
      <circle cx="415" cy="262" r="22" fill="#FBBF24"/>
      <rect x="505" y="270" width="150" height="70" rx="18" fill="#10B981"/>
      <circle cx="555" cy="265" r="22" fill="#34D399"/>
      <circle cx="595" cy="262" r="22" fill="#059669"/>
      <rect x="685" y="270" width="130" height="70" rx="18" fill="#7C3AED"/>
      <circle cx="750" cy="262" r="24" fill="#A78BFA"/>
      <rect x="210" y="355" width="540" height="85" rx="14" fill="#FEF3C7" opacity="0.9"/>
    `,
  },
  scene_turkish_home: {
    bg1: '#FFF7ED', bg2: '#FEF2F2', accent: '#EA580C', warm: '#0D9488',
    shapes: `
      <rect width="960" height="540" fill="url(#g_bg)"/>
      <rect x="140" y="75" width="230" height="185" rx="16" fill="#BAE6FD" stroke="#FFFFFF" stroke-width="10"/>
      <line x1="255" y1="75" x2="255" y2="260" stroke="#FFFFFF" stroke-width="8"/>
      <line x1="140" y1="168" x2="370" y2="168" stroke="#FFFFFF" stroke-width="8"/>
      <rect x="560" y="100" width="260" height="150" rx="14" fill="#FEF3C7" stroke="#D97706" stroke-width="5"/>
      <circle cx="690" cy="175" r="42" fill="#0EA5E9" opacity="0.35"/>
      <ellipse cx="480" cy="395" rx="310" ry="72" fill="#D97706"/>
      <ellipse cx="480" cy="382" rx="295" ry="62" fill="#FEF3C7"/>
      <circle cx="350" cy="375" r="32" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="3"/>
      <circle cx="350" cy="375" r="18" fill="#FBBF24"/>
      <circle cx="480" cy="365" r="38" fill="#FFFFFF" stroke="#E2E8F0" stroke-width="3"/>
      <circle cx="468" cy="360" r="10" fill="#EF4444"/>
      <circle cx="492" cy="366" r="10" fill="#10B981"/>
      <path d="M585 335 Q600 355 592 388 L628 388 Q620 355 635 335 Z" fill="#B91C1C" opacity="0.88"/>
      <ellipse cx="610" cy="390" rx="28" ry="8" fill="#FFFFFF"/>
    `,
  },
  scene_daily_routine: {
    bg1: '#F0F9FF', bg2: '#EEF2FF', accent: '#0284C7', warm: '#F59E0B',
    shapes: `
      <rect width="960" height="540" fill="url(#g_bg)"/>
      <rect x="85" y="70" width="380" height="230" rx="22" fill="#38BDF8" opacity="0.25" stroke="#0284C7" stroke-width="4"/>
      <rect x="135" y="185" width="280" height="80" rx="18" fill="#E11D48"/>
      <rect x="160" y="202" width="55" height="32" rx="6" fill="#FFFFFF"/>
      <rect x="230" y="202" width="55" height="32" rx="6" fill="#FFFFFF"/>
      <rect x="300" y="202" width="55" height="32" rx="6" fill="#FFFFFF"/>
      <circle cx="715" cy="145" r="68" fill="#FFFFFF" stroke="#4F46E5" stroke-width="8"/>
      <line x1="715" y1="145" x2="715" y2="100" stroke="#0F172A" stroke-width="7" stroke-linecap="round"/>
      <line x1="715" y1="145" x2="752" y2="155" stroke="#E11D48" stroke-width="6" stroke-linecap="round"/>
      <rect x="120" y="340" width="720" height="145" rx="24" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="4"/>
      <rect x="220" y="300" width="260" height="150" rx="14" fill="#1E293B"/>
      <rect x="236" y="316" width="228" height="118" rx="8" fill="#38BDF8" opacity="0.85"/>
      <rect x="190" y="450" width="320" height="16" rx="8" fill="#64748B"/>
      <rect x="615" y="370" width="76" height="72" rx="16" fill="#F59E0B"/>
      <path d="M691 384 Q720 384 720 406 Q720 428 691 428" fill="none" stroke="#F59E0B" stroke-width="10"/>
    `,
  },
  scene_cafe_restaurant: {
    bg1: '#FFF1F2', bg2: '#FFFBEB', accent: '#E11D48', warm: '#D97706',
    shapes: `
      <rect width="960" height="540" fill="url(#g_bg)"/>
      <circle cx="480" cy="270" r="210" fill="#FFE4E6" opacity="0.6"/>
      <ellipse cx="480" cy="425" rx="330" ry="52" fill="#78350F" opacity="0.85"/>
      <circle cx="320" cy="340" r="78" fill="none" stroke="#D97706" stroke-width="32"/>
      <circle cx="320" cy="340" r="78" fill="none" stroke="#FEF3C7" stroke-width="5" stroke-dasharray="6 14"/>
      <path d="M510 215 Q535 275 516 372 L604 372 Q585 275 610 215 Z" fill="#B91C1C" opacity="0.9"/>
      <path d="M510 215 L610 215 L605 245 L515 245 Z" fill="#FFFFFF" opacity="0.45"/>
      <ellipse cx="560" cy="378" rx="76" ry="18" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="3"/>
      <rect x="690" y="295" width="90" height="75" rx="22" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="4"/>
      <ellipse cx="735" cy="300" rx="38" ry="10" fill="#78350F"/>
      <path d="M542 185 Q550 155 562 175 Q574 145 582 175" fill="none" stroke="#FB7185" stroke-width="5" stroke-linecap="round"/>
    `,
  },
  scene_city_metro: {
    bg1: '#F0F9FF', bg2: '#ECFDF5', accent: '#0284C7', warm: '#E11D48',
    shapes: `
      <rect width="960" height="540" fill="url(#g_bg)"/>
      <rect x="80" y="75" width="800" height="390" rx="28" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="4"/>
      <path d="M130 165 L420 165 L520 285 L830 285" fill="none" stroke="#E11D48" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M150 375 L380 375 L520 285 L680 140 L820 140" fill="none" stroke="#0284C7" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M260 115 L260 420" fill="none" stroke="#10B981" stroke-width="12" stroke-linecap="round"/>
      <circle cx="260" cy="165" r="16" fill="#FFFFFF" stroke="#0F172A" stroke-width="6"/>
      <circle cx="520" cy="285" r="20" fill="#F59E0B" stroke="#0F172A" stroke-width="6"/>
      <circle cx="680" cy="140" r="16" fill="#FFFFFF" stroke="#0284C7" stroke-width="6"/>
      <circle cx="760" cy="285" r="16" fill="#FFFFFF" stroke="#E11D48" stroke-width="6"/>
      <path d="M520 190 C492 190 472 212 472 238 C472 272 520 310 520 310 C520 310 568 272 568 238 C568 212 548 190 520 190 Z" fill="#E11D48"/>
      <circle cx="520" cy="236" r="18" fill="#FFFFFF"/>
    `,
  },
  scene_cappadocia_travel: {
    bg1: '#FED7AA', bg2: '#BAE6FD', accent: '#EA580C', warm: '#7C3AED',
    shapes: `
      <rect width="960" height="540" fill="url(#g_bg)"/>
      <circle cx="790" cy="120" r="52" fill="#FEF08A"/>
      <path d="M0 390 L130 310 L240 375 L390 295 L520 385 L690 305 L820 365 L960 320 L960 540 L0 540 Z" fill="#C2410C" opacity="0.65"/>
      <path d="M0 440 L180 380 L340 435 L540 370 L740 430 L960 390 L960 540 L0 540 Z" fill="#9A3412"/>
      <ellipse cx="260" cy="185" rx="64" ry="74" fill="#E11D48"/>
      <path d="M260 111 Q290 185 260 259 Q230 185 260 111 Z" fill="#FDE047"/>
      <rect x="242" y="272" width="36" height="26" rx="5" fill="#78350F"/>
      <ellipse cx="520" cy="150" rx="54" ry="62" fill="#0284C7"/>
      <path d="M520 88 Q544 150 520 212 Q496 150 520 88 Z" fill="#FFFFFF"/>
      <rect x="505" y="224" width="30" height="22" rx="5" fill="#78350F"/>
      <ellipse cx="670" cy="225" rx="40" ry="46" fill="#7C3AED"/>
      <rect x="658" y="280" width="24" height="18" rx="4" fill="#78350F"/>
    `,
  },
  scene_modern_office: {
    bg1: '#F8FAFC', bg2: '#EEF2FF', accent: '#4F46E5', warm: '#0EA5E9',
    shapes: `
      <rect width="960" height="540" fill="url(#g_bg)"/>
      <rect x="90" y="75" width="780" height="270" rx="22" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="4"/>
      <rect x="135" y="115" width="290" height="185" rx="16" fill="#EEF2FF"/>
      <rect x="165" y="235" width="36" height="45" rx="6" fill="#4F46E5"/>
      <rect x="218" y="195" width="36" height="85" rx="6" fill="#0EA5E9"/>
      <rect x="271" y="160" width="36" height="120" rx="6" fill="#10B981"/>
      <rect x="324" y="135" width="36" height="145" rx="6" fill="#E11D48"/>
      <rect x="465" y="115" width="360" height="50" rx="12" fill="#F1F5F9"/>
      <rect x="465" y="185" width="275" height="36" rx="10" fill="#E0E7FF"/>
      <rect x="465" y="240" width="320" height="36" rx="10" fill="#FCE7F3"/>
      <rect x="120" y="385" width="720" height="90" rx="24" fill="#0F172A"/>
      <circle cx="290" cy="360" r="30" fill="#FDBA74"/>
      <circle cx="480" cy="355" r="32" fill="#FED7AA"/>
      <circle cx="670" cy="360" r="30" fill="#FDBA74"/>
    `,
  },
  scene_problem_solution: {
    bg1: '#F5F3FF', bg2: '#ECFDF5', accent: '#7C3AED', warm: '#10B981',
    shapes: `
      <rect width="960" height="540" fill="url(#g_bg)"/>
      <circle cx="250" cy="270" r="115" fill="#7C3AED" opacity="0.16"/>
      <circle cx="710" cy="270" r="115" fill="#10B981" opacity="0.18"/>
      <rect x="145" y="195" width="210" height="150" rx="24" fill="#FFFFFF" stroke="#7C3AED" stroke-width="5"/>
      <circle cx="250" cy="255" r="34" fill="#7C3AED"/>
      <rect x="236" y="295" width="28" height="22" rx="6" fill="#F59E0B"/>
      <path d="M375 270 L565 270" stroke="#0F172A" stroke-width="10" stroke-linecap="round" stroke-dasharray="18 14"/>
      <polygon points="555,248 595,270 555,292" fill="#10B981"/>
      <rect x="605" y="195" width="210" height="150" rx="24" fill="#FFFFFF" stroke="#10B981" stroke-width="5"/>
      <circle cx="710" cy="270" r="46" fill="#10B981"/>
      <path d="M686 270 L703 288 L738 250" fill="none" stroke="#FFFFFF" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>
    `,
  },
  scene_news_studio: {
    bg1: '#0F172A', bg2: '#1E3A8A', accent: '#38BDF8', warm: '#F43F5E',
    shapes: `
      <rect width="960" height="540" fill="url(#g_bg)"/>
      <circle cx="480" cy="220" r="165" fill="#38BDF8" opacity="0.14"/>
      <rect x="130" y="95" width="700" height="245" rx="24" fill="#1E293B" stroke="#38BDF8" stroke-width="4"/>
      <rect x="170" y="135" width="220" height="165" rx="14" fill="#0EA5E9" opacity="0.35"/>
      <circle cx="280" cy="215" r="52" fill="none" stroke="#38BDF8" stroke-width="6"/>
      <ellipse cx="280" cy="215" rx="24" ry="52" fill="none" stroke="#38BDF8" stroke-width="4"/>
      <line x1="228" y1="215" x2="332" y2="215" stroke="#38BDF8" stroke-width="4"/>
      <rect x="425" y="145" width="365" height="32" rx="8" fill="#F43F5E"/>
      <rect x="425" y="195" width="310" height="24" rx="8" fill="#94A3B8" opacity="0.7"/>
      <rect x="425" y="235" width="260" height="24" rx="8" fill="#94A3B8" opacity="0.5"/>
      <path d="M180 390 L780 390 L820 475 L140 475 Z" fill="#F8FAFC"/>
      <rect x="435" y="345" width="90" height="45" rx="10" fill="#F43F5E"/>
    `,
  },
  scene_phone_service: {
    bg1: '#ECFEFF', bg2: '#EEF2FF', accent: '#0891B2', warm: '#4F46E5',
    shapes: `
      <rect width="960" height="540" fill="url(#g_bg)"/>
      <rect x="365" y="65" width="230" height="410" rx="36" fill="#0F172A"/>
      <rect x="383" y="95" width="194" height="345" rx="22" fill="#FFFFFF"/>
      <rect x="405" y="130" width="130" height="44" rx="16" fill="#E0F2FE"/>
      <rect x="425" y="192" width="130" height="44" rx="16" fill="#4F46E5"/>
      <rect x="405" y="254" width="140" height="44" rx="16" fill="#E0F2FE"/>
      <circle cx="480" cy="368" r="32" fill="#10B981"/>
      <circle cx="200" cy="230" r="64" fill="#0891B2" opacity="0.16"/>
      <circle cx="760" cy="300" r="72" fill="#4F46E5" opacity="0.14"/>
    `,
  },
  scene_academic_seminar: {
    bg1: '#F8FAFC', bg2: '#F5F3FF', accent: '#4F46E5', warm: '#D97706',
    shapes: `
      <rect width="960" height="540" fill="url(#g_bg)"/>
      <rect x="110" y="75" width="740" height="250" rx="22" fill="#1E293B"/>
      <rect x="145" y="110" width="290" height="180" rx="14" fill="#312E81"/>
      <path d="M180 245 Q235 155 290 215 T405 145" fill="none" stroke="#34D399" stroke-width="8" stroke-linecap="round"/>
      <rect x="475" y="120" width="330" height="28" rx="8" fill="#818CF8"/>
      <rect x="475" y="168" width="285" height="22" rx="8" fill="#94A3B8"/>
      <rect x="475" y="208" width="310" height="22" rx="8" fill="#94A3B8"/>
      <rect x="475" y="248" width="220" height="22" rx="8" fill="#FBBF24"/>
      <rect x="195" y="370" width="170" height="115" rx="16" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="4"/>
      <rect x="395" y="370" width="170" height="115" rx="16" fill="#FFFFFF" stroke="#4F46E5" stroke-width="4"/>
      <rect x="595" y="370" width="170" height="115" rx="16" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="4"/>
    `,
  },
  scene_tys_exam: {
    bg1: '#EEF2FF', bg2: '#FFF1F2', accent: '#312E81', warm: '#E11D48',
    shapes: `
      <rect width="960" height="540" fill="url(#g_bg)"/>
      <rect x="110" y="75" width="460" height="390" rx="26" fill="#FFFFFF" stroke="#4F46E5" stroke-width="5"/>
      <rect x="155" y="125" width="180" height="28" rx="10" fill="#E11D48"/>
      <rect x="155" y="178" width="365" height="18" rx="8" fill="#CBD5E1"/>
      <rect x="155" y="214" width="320" height="18" rx="8" fill="#CBD5E1"/>
      <circle cx="175" cy="280" r="14" fill="#10B981"/>
      <rect x="205" y="270" width="280" height="20" rx="8" fill="#D1FAE5"/>
      <circle cx="175" cy="332" r="14" fill="#E2E8F0"/>
      <rect x="205" y="322" width="260" height="20" rx="8" fill="#F1F5F9"/>
      <circle cx="175" cy="384" r="14" fill="#E2E8F0"/>
      <rect x="205" y="374" width="240" height="20" rx="8" fill="#F1F5F9"/>
      <circle cx="735" cy="215" r="105" fill="#FFFFFF" stroke="#312E81" stroke-width="10"/>
      <path d="M735 140 A75 75 0 1 1 668 250" fill="none" stroke="#E11D48" stroke-width="14" stroke-linecap="round"/>
      <circle cx="735" cy="215" r="12" fill="#312E81"/>
      <rect x="625" y="360" width="220" height="90" rx="22" fill="#312E81"/>
      <circle cx="675" cy="405" r="22" fill="#F59E0B"/>
      <rect x="715" y="388" width="100" height="14" rx="6" fill="#FFFFFF"/>
      <rect x="715" y="412" width="72" height="12" rx="6" fill="#94A3B8"/>
    `,
  },
};

function buildSvgMarkup(def) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 960 540" width="960" height="540">
  <defs>
    <linearGradient id="g_bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${def.bg1}"/>
      <stop offset="100%" stop-color="${def.bg2}"/>
    </linearGradient>
  </defs>
  ${def.shapes}
</svg>\n`;
}

function sha256File(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

function sha256String(value) {
  return crypto.createHash('sha256').update(String(value), 'utf8').digest('hex');
}

function computeDialogueTextSha256(lines) {
  const payload = (lines ?? []).map((l) => ({
    voice: l.voice || 'tr-TR-EmelNeural',
    rate: l.rate || '+0%',
    text: normalizeForTts(l.tr),
  }));
  return sha256String(JSON.stringify(payload));
}

function computeSingleTextSha256(voice, rate, text) {
  return sha256String(
    JSON.stringify({
      voice: voice || 'tr-TR-EmelNeural',
      rate: rate || '+0%',
      text: normalizeForTts(text),
    }),
  );
}

async function loadBaselineTextHashes(baseCommit = 'ffe63a9') {
  const hashes = new Map();
  const readGitJson = async (relPath) => {
    try {
      const { stdout } = await execFileAsync('git', ['show', `${baseCommit}:${relPath}`], {
        cwd: rootDir,
        maxBuffer: 16 * 1024 * 1024,
      });
      return JSON.parse(stdout);
    } catch {
      return null;
    }
  };

  for (const file of MODULE_FILES) {
    const mod = await readGitJson(`content/turkish/${file}`);
    if (!mod || !Array.isArray(mod.lessons)) continue;
    for (const lesson of mod.lessons) {
      if (lesson.dialogueAudioId && Array.isArray(lesson.dialogueLines) && lesson.dialogueLines.length > 0) {
        hashes.set(lesson.dialogueAudioId, computeDialogueTextSha256(lesson.dialogueLines));
      }
      if (lesson.speaking?.targetPhrase) {
        hashes.set(
          `${lesson.dialogueAudioId}_speak`,
          computeSingleTextSha256('tr-TR-EmelNeural', '+0%', lesson.speaking.targetPhrase),
        );
        hashes.set(
          `${lesson.dialogueAudioId}_slow`,
          computeSingleTextSha256('tr-TR-EmelNeural', '-25%', lesson.speaking.targetPhrase),
        );
      }
      for (const card of lesson.flashcards ?? []) {
        hashes.set(card.id, computeSingleTextSha256('tr-TR-EmelNeural', '-5%', card.front));
      }
    }
  }

  const assessments = await readGitJson('content/turkish/assessments.json');
  if (assessments) {
    const allChecks = [
      ...(assessments.moduleCheckpoints ?? []),
      ...(assessments.tysMockExam ? [assessments.tysMockExam] : []),
    ];
    for (const check of allChecks) {
      if (check.listeningAudioId && Array.isArray(check.listeningLines) && check.listeningLines.length > 0) {
        hashes.set(check.listeningAudioId, computeDialogueTextSha256(check.listeningLines));
      }
    }
  }

  const placement = await readGitJson('content/turkish/placement.json');
  if (Array.isArray(placement)) {
    for (const item of placement) {
      if (item.audioId && Array.isArray(item.audioLines) && item.audioLines.length > 0) {
        hashes.set(item.audioId, computeDialogueTextSha256(item.audioLines));
      }
    }
  }

  return hashes;
}

async function probeDurationSeconds(mediaPath) {
  const { stdout } = await execFileAsync('ffprobe', [
    '-v', 'error',
    '-show_entries', 'format=duration',
    '-of', 'default=noprint_wrappers=1:nokey=1',
    mediaPath,
  ]);
  const seconds = Number(stdout.trim());
  if (!Number.isFinite(seconds) || seconds <= 0.1) {
    throw new Error(`Invalid or empty duration (${stdout.trim()}) for ${mediaPath}`);
  }
  return Math.round(seconds * 1000) / 1000;
}

function normalizeForTts(raw) {
  const cleaned = String(raw || '')
    .replace(/\(([^)]+)\)/g, '$1')
    .replace(/\s*\/\s*/g, ', ')
    .replace(/[-–—]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || 'Türkçe';
}

async function synthesizeClip(voice, text, outMp3, rate = '+0%') {
  const tmpMp3 = `${outMp3}.raw.mp3`;
  const tmpTxt = `${outMp3}.txt`;
  fs.writeFileSync(tmpTxt, normalizeForTts(text), 'utf8');
  try {
    await execFileAsync('edge-tts', [
      '--voice', voice,
      `--rate=${rate}`,
      '--file', tmpTxt,
      '--write-media', tmpMp3,
    ]);
    await execFileAsync('ffmpeg', [
      '-y', '-v', 'error',
      '-i', tmpMp3,
      '-ac', '1', '-ar', '24000', '-b:a', '48k',
      outMp3,
    ]);
  } finally {
    fs.rmSync(tmpMp3, { force: true });
    fs.rmSync(tmpTxt, { force: true });
  }
}

async function synthesizeDialogue(lines, outMp3) {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'bilimyol-tr-dlg-'));
  try {
    const partFiles = [];
    const silencePath = path.join(tmpDir, 'pause.mp3');
    await execFileAsync('ffmpeg', [
      '-y', '-v', 'error',
      '-f', 'lavfi', '-i', 'anullsrc=r=24000:cl=mono',
      '-t', '0.35', '-c:a', 'libmp3lame', '-b:a', '48k',
      silencePath,
    ]);

    const turnDurations = [];
    for (let i = 0; i < lines.length; i += 1) {
      const line = lines[i];
      const partPath = path.join(tmpDir, `turn_${i}.mp3`);
      await synthesizeClip(line.voice || 'tr-TR-EmelNeural', line.tr, partPath, line.rate || '+0%');
      const dur = await probeDurationSeconds(partPath);
      turnDurations.push(dur);
      partFiles.push(partPath);
      if (i < lines.length - 1) partFiles.push(silencePath);
    }

    const listPath = path.join(tmpDir, 'concat.txt');
    fs.writeFileSync(
      listPath,
      partFiles.map((f) => `file '${f.replace(/\\/g, '/').replace(/'/g, "'\\''")}'`).join('\n'),
      'utf8',
    );
    await execFileAsync('ffmpeg', [
      '-y', '-v', 'error',
      '-f', 'concat', '-safe', '0', '-i', listPath,
      '-ac', '1', '-ar', '24000', '-b:a', '48k',
      outMp3,
    ]);
    const totalDuration = await probeDurationSeconds(outMp3);
    return { totalDuration, turnDurations };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

function formatVttTime(seconds) {
  const ms = Math.max(0, Math.round(seconds * 1000));
  const hrs = Math.floor(ms / 3_600_000);
  const mins = Math.floor((ms % 3_600_000) / 60_000);
  const secs = Math.floor((ms % 60_000) / 1000);
  const rem = ms % 1000;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(rem).padStart(3, '0')}`;
}

function buildWebVtt(lines, turnDurations) {
  let cursor = 0;
  const blocks = ['WEBVTT\n'];
  for (let i = 0; i < lines.length; i += 1) {
    const dur = turnDurations[i] ?? 2.5;
    const start = cursor;
    const end = cursor + dur;
    blocks.push(`${formatVttTime(start)} --> ${formatVttTime(end)}\n${lines[i].speaker}: ${lines[i].tr}\n`);
    cursor = end + 0.35;
  }
  return blocks.join('\n');
}

async function buildMicroVideo(posterPng, audioMp3, outMp4, durationSeconds) {
  const frames = Math.max(25, Math.ceil(durationSeconds * 15));
  await execFileAsync('ffmpeg', [
    '-y', '-v', 'error',
    '-loop', '1', '-i', posterPng,
    '-i', audioMp3,
    '-vf', `scale=640:360,zoompan=z='min(zoom+0.0005,1.08)':d=${frames}:x='iw/2-(iw/zoom/2)':y='ih/2-(ih/zoom/2)':s=640x360:fps=15`,
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '28', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-b:a', '64k', '-shortest', '-movflags', '+faststart',
    outMp4,
  ]);
  return probeDurationSeconds(outMp4);
}

async function runPool(items, concurrency, worker) {
  let next = 0;
  const runners = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (next < items.length) {
      const idx = next++;
      await worker(items[idx], idx);
    }
  });
  await Promise.all(runners);
}

function copyBoth(srcFile, filename) {
  const webPath = path.join(webDir, filename);
  const flutterPath = path.join(flutterDir, filename);
  if (srcFile !== webPath) fs.copyFileSync(srcFile, webPath);
  fs.copyFileSync(webPath, flutterPath);
}

async function rasterizeScenes() {
  fs.mkdirSync(svgDir, { recursive: true });
  const browser = await chromium.launch({ headless: true });
  const results = {};
  try {
    for (const [sceneId, def] of Object.entries(SCENE_SVGS)) {
      const svgFilename = `${sceneId}.svg`;
      const pngFilename = `${sceneId}.png`;
      const svgPath = path.join(svgDir, svgFilename);
      const markup = buildSvgMarkup(def);
      if (/<(text|tspan|textPath)[\s>]/i.test(markup)) {
        throw new Error(`Forbidden text element in ${svgFilename}`);
      }
      fs.writeFileSync(svgPath, markup, 'utf8');

      const webPng = path.join(webDir, pngFilename);
      const flutterPng = path.join(flutterDir, pngFilename);
      if (forceAll || !fs.existsSync(webPng) || !fs.existsSync(flutterPng)) {
        const page = await browser.newPage({ viewport: { width: 960, height: 540 }, deviceScaleFactor: 1 });
        await page.setContent(`<!DOCTYPE html><html><body style="margin:0;padding:0;overflow:hidden">${markup}</body></html>`);
        const pngBuf = await page.locator('svg').screenshot({ type: 'png' });
        await page.close();
        fs.writeFileSync(webPng, pngBuf);
        fs.writeFileSync(flutterPng, pngBuf);
      }
      results[sceneId] = {
        filename: pngFilename,
        source: `/lesson-media/turkish/${pngFilename}`,
        bytes: fs.statSync(webPng).size,
        sha256: sha256File(webPng),
      };
    }
  } finally {
    await browser.close();
  }
  return results;
}

function collectMediaTasks() {
  const dialogues = [];
  const singles = [];
  const videos = [];

  for (const file of MODULE_FILES) {
    const filePath = path.join(contentDir, file);
    if (!fs.existsSync(filePath)) continue;
    const mod = JSON.parse(fs.readFileSync(filePath, 'utf8'));
    mod.lessons.forEach((lesson, idx) => {
      if (lesson.dialogueAudioId && Array.isArray(lesson.dialogueLines) && lesson.dialogueLines.length > 0) {
        dialogues.push({
          id: lesson.dialogueAudioId,
          filename: `${lesson.dialogueAudioId}.mp3`,
          lines: lesson.dialogueLines,
        });
        if (idx === 0 && mod.videoAssetId) {
          videos.push({
            id: mod.videoAssetId,
            filename: `${mod.videoAssetId}.mp4`,
            captionsFilename: `${mod.videoAssetId}.vtt`,
            posterSceneId: lesson.sceneVisualId,
            dialogueAudioId: lesson.dialogueAudioId,
            lines: lesson.dialogueLines,
          });
        }
      }
      if (lesson.speaking?.targetPhrase) {
        const speakId = `${lesson.dialogueAudioId}_speak`;
        const slowId = `${lesson.dialogueAudioId}_slow`;
        singles.push({
          id: speakId,
          filename: `${speakId}.mp3`,
          voice: 'tr-TR-EmelNeural',
          rate: '+0%',
          text: lesson.speaking.targetPhrase,
        });
        singles.push({
          id: slowId,
          filename: `${slowId}.mp3`,
          voice: 'tr-TR-EmelNeural',
          rate: '-25%',
          text: lesson.speaking.targetPhrase,
        });
      }
      for (const card of lesson.flashcards ?? []) {
        singles.push({
          id: card.id,
          filename: `${card.id}.mp3`,
          voice: 'tr-TR-EmelNeural',
          rate: '-5%',
          text: card.front,
        });
      }
    });
  }

  const assessmentsPath = path.join(contentDir, 'assessments.json');
  if (!pilotOnly && fs.existsSync(assessmentsPath)) {
    const assessments = JSON.parse(fs.readFileSync(assessmentsPath, 'utf8'));
    const allChecks = [...(assessments.moduleCheckpoints ?? []), ...(assessments.tysMockExam ? [assessments.tysMockExam] : [])];
    for (const check of allChecks) {
      if (check.listeningAudioId && Array.isArray(check.listeningLines) && check.listeningLines.length > 0) {
        dialogues.push({
          id: check.listeningAudioId,
          filename: `${check.listeningAudioId}.mp3`,
          lines: check.listeningLines,
        });
      }
    }
  }

  const tysMockPath = path.join(contentDir, 'tys_mock_full.json');
  if (!pilotOnly && fs.existsSync(tysMockPath)) {
    const tysMock = JSON.parse(fs.readFileSync(tysMockPath, 'utf8'));
    for (const clip of tysMock.sections?.listening?.clips ?? []) {
      const clipId = clip.audioId || clip.id;
      if (clipId && Array.isArray(clip.lines) && clip.lines.length > 0) {
        dialogues.push({
          id: clipId,
          filename: `${clipId}.mp3`,
          lines: clip.lines,
        });
      }
    }
  }

  const placementPath = path.join(contentDir, 'placement.json');
  if (!pilotOnly && fs.existsSync(placementPath)) {
    const placement = JSON.parse(fs.readFileSync(placementPath, 'utf8'));
    for (const item of placement) {
      if (item.audioId && Array.isArray(item.audioLines) && item.audioLines.length > 0) {
        dialogues.push({
          id: item.audioId,
          filename: `${item.audioId}.mp3`,
          lines: item.audioLines,
        });
      }
    }
  }

  return { dialogues, singles, videos };
}

async function verifyManifest() {
  if (!fs.existsSync(manifestPath)) {
    throw new Error(`Missing media manifest: ${manifestPath}`);
  }
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  const checkAsset = (filename, expectedSha) => {
    const w = path.join(webDir, filename);
    const f = path.join(flutterDir, filename);
    if (!fs.existsSync(w)) throw new Error(`Missing Web asset: ${w}`);
    if (!fs.existsSync(f)) throw new Error(`Missing Flutter asset: ${f}`);
    const sw = sha256File(w);
    const sf = sha256File(f);
    if (sw !== sf) throw new Error(`Byte mismatch Web vs Flutter for ${filename}`);
    if (expectedSha && sw !== expectedSha) throw new Error(`Manifest hash mismatch for ${filename}`);
  };

  for (const img of Object.values(manifest.images ?? {})) {
    checkAsset(img.filename, img.sha256);
    const svgPath = path.join(svgDir, img.filename.replace(/\.png$/, '.svg'));
    if (fs.existsSync(svgPath)) {
      const svg = fs.readFileSync(svgPath, 'utf8');
      if (/<(text|tspan|textPath)[\s>]/i.test(svg)) {
        throw new Error(`SVG contains forbidden <text> element: ${svgPath}`);
      }
    }
  }
  const { dialogues, singles } = collectMediaTasks();
  const expectedTextHashById = new Map();
  for (const d of dialogues) {
    expectedTextHashById.set(d.id, computeDialogueTextSha256(d.lines));
  }
  for (const s of singles) {
    expectedTextHashById.set(s.id, computeSingleTextSha256(s.voice, s.rate, s.text));
  }

  for (const [id, expectedTextSha] of expectedTextHashById.entries()) {
    const aud = manifest.audio?.[id];
    if (!aud) {
      throw new Error(`Missing required audio entry in manifest: ${id}`);
    }
    if (!aud.textSha256) {
      throw new Error(`Missing textSha256 on manifest audio entry: ${id}`);
    }
    if (aud.textSha256 !== expectedTextSha) {
      throw new Error(`Stale audio textSha256 for ${id} — re-run prepare-turkish-media.mjs`);
    }
  }

  for (const aud of Object.values(manifest.audio ?? {})) {
    if (!Number.isFinite(aud.durationSeconds) || aud.durationSeconds <= 0) {
      throw new Error(`Invalid durationSeconds for audio ${aud.filename}`);
    }
    checkAsset(aud.filename, aud.sha256);
  }
  for (const vid of Object.values(manifest.videos ?? {})) {
    if (!Number.isFinite(vid.durationSeconds) || vid.durationSeconds <= 0) {
      throw new Error(`Invalid durationSeconds for video ${vid.filename}`);
    }
    checkAsset(vid.filename, vid.sha256);
    checkAsset(vid.captionsFilename, vid.captionsSha256);
  }
  console.log(
    `Turkish media verified: ${Object.keys(manifest.images).length} PNG scenes, ${Object.keys(manifest.audio).length} neural Turkish MP3 audio clips, ${Object.keys(manifest.videos).length} Reels MP4 micro-videos + WebVTT captions (100% Web/Flutter byte parity).`,
  );
}

async function main() {
  if (verifyOnly) {
    await verifyManifest();
    return;
  }

  fs.mkdirSync(webDir, { recursive: true });
  fs.mkdirSync(flutterDir, { recursive: true });

  const existingManifest = fs.existsSync(manifestPath)
    ? JSON.parse(fs.readFileSync(manifestPath, 'utf8'))
    : { images: {}, audio: {}, videos: {} };

  console.log('[turkish-media] Rasterizing 14 editorial scene SVGs -> PNG...');
  const images = await rasterizeScenes();

  const { dialogues, singles, videos } = collectMediaTasks();
  const baselineHashes = await loadBaselineTextHashes('ffe63a9');
  const prevAudio = existingManifest.audio ?? {};
  const audio = {};
  const dialogueTurnMap = new Map();
  const resynthesizedDialogueIds = new Set();

  const videoDialogueIds = new Set(videos.map((v) => v.dialogueAudioId));

  console.log(`[turkish-media] Synthesizing ${dialogues.length} multi-speaker neural Turkish dialogues...`);
  await runPool(dialogues, 4, async (item) => {
    const webOut = path.join(webDir, item.filename);
    const flutterOut = path.join(flutterDir, item.filename);
    const currentTextSha = computeDialogueTextSha256(item.lines);
    const previousTextSha = prevAudio[item.id]?.textSha256 ?? baselineHashes.get(item.id);
    const textChanged = !previousTextSha || previousTextSha !== currentTextSha;
    const needsTurnTimings = videoDialogueIds.has(item.id) && !prevAudio[item.id]?.turnDurations;
    let durationSeconds;
    if (forceAll || !fs.existsSync(webOut) || !fs.existsSync(flutterOut) || needsTurnTimings || textChanged) {
      if (textChanged && fs.existsSync(webOut)) {
        console.log(`[turkish-media] Text changed -> re-synthesizing dialogue ${item.id}`);
      }
      const res = await synthesizeDialogue(item.lines, webOut);
      copyBoth(webOut, item.filename);
      durationSeconds = res.totalDuration;
      dialogueTurnMap.set(item.id, res.turnDurations);
      resynthesizedDialogueIds.add(item.id);
    } else {
      durationSeconds = await probeDurationSeconds(webOut);
      dialogueTurnMap.set(item.id, prevAudio[item.id]?.turnDurations ?? []);
    }
    audio[item.id] = {
      id: item.id,
      filename: item.filename,
      source: `/lesson-media/turkish/${item.filename}`,
      durationSeconds,
      turnDurations: dialogueTurnMap.get(item.id),
      bytes: fs.statSync(webOut).size,
      sha256: sha256File(webOut),
      textSha256: currentTextSha,
    };
  });

  console.log(`[turkish-media] Synthesizing ${singles.length} speaking & flashcard neural Turkish clips...`);
  await runPool(singles, 6, async (item) => {
    const webOut = path.join(webDir, item.filename);
    const flutterOut = path.join(flutterDir, item.filename);
    const currentTextSha = computeSingleTextSha256(item.voice, item.rate, item.text);
    const previousTextSha = prevAudio[item.id]?.textSha256 ?? baselineHashes.get(item.id);
    const textChanged = !previousTextSha || previousTextSha !== currentTextSha;
    if (forceAll || !fs.existsSync(webOut) || !fs.existsSync(flutterOut) || textChanged) {
      if (textChanged && fs.existsSync(webOut)) {
        console.log(`[turkish-media] Text changed -> re-synthesizing clip ${item.id}`);
      }
      await synthesizeClip(item.voice, item.text, webOut, item.rate);
      copyBoth(webOut, item.filename);
    }
    const durationSeconds = await probeDurationSeconds(webOut);
    audio[item.id] = {
      id: item.id,
      filename: item.filename,
      source: `/lesson-media/turkish/${item.filename}`,
      durationSeconds,
      bytes: fs.statSync(webOut).size,
      sha256: sha256File(webOut),
      textSha256: currentTextSha,
    };
  });

  const videoEntries = { ...(existingManifest.videos ?? {}) };
  console.log(`[turkish-media] Rendering ${videos.length} Reels-style Turkish MP4 micro-videos + WebVTT...`);
  for (const vid of videos) {
    const posterPng = path.join(webDir, `${vid.posterSceneId}.png`);
    const dialogueMp3 = path.join(webDir, `${vid.dialogueAudioId}.mp3`);
    const webMp4 = path.join(webDir, vid.filename);
    const flutterMp4 = path.join(flutterDir, vid.filename);
    const webVtt = path.join(webDir, vid.captionsFilename);
    const audioMeta = audio[vid.dialogueAudioId];
    const vttText = buildWebVtt(vid.lines, audioMeta.turnDurations ?? []);
    fs.writeFileSync(webVtt, vttText, 'utf8');
    copyBoth(webVtt, vid.captionsFilename);

    const dialogueChanged = resynthesizedDialogueIds.has(vid.dialogueAudioId);
    if (forceAll || dialogueChanged || !fs.existsSync(webMp4) || !fs.existsSync(flutterMp4)) {
      if (dialogueChanged && fs.existsSync(webMp4)) {
        console.log(`[turkish-media] Dialogue updated -> re-rendering video ${vid.id}`);
      }
      await buildMicroVideo(posterPng, dialogueMp3, webMp4, audioMeta.durationSeconds);
      copyBoth(webMp4, vid.filename);
    }
    const durationSeconds = await probeDurationSeconds(webMp4);
    videoEntries[vid.id] = {
      id: vid.id,
      filename: vid.filename,
      source: `/lesson-media/turkish/${vid.filename}`,
      captionsFilename: vid.captionsFilename,
      captions: `/lesson-media/turkish/${vid.captionsFilename}`,
      posterImage: `/lesson-media/turkish/${vid.posterSceneId}.png`,
      durationSeconds,
      bytes: fs.statSync(webMp4).size,
      sha256: sha256File(webMp4),
      captionsSha256: sha256File(webVtt),
    };
  }

  const finalManifest = {
    generatedAt: new Date().toISOString(),
    voices: ['tr-TR-EmelNeural', 'tr-TR-AhmetNeural'],
    images,
    audio,
    videos: videoEntries,
  };
  fs.writeFileSync(manifestPath, `${JSON.stringify(finalManifest, null, 2)}\n`, 'utf8');
  console.log(
    `[turkish-media] Done! ${Object.keys(images).length} scenes, ${Object.keys(audio).length} neural audio clips, ${Object.keys(videoEntries).length} MP4 micro-videos.`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
